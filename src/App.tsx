import { useEffect, useMemo, useRef, useState } from 'react'
import { SongBar } from '@/components/SongBar'
import { SongPanel } from '@/components/SongPanel'
import { Button } from '@/components/ui/button'
import { StringSynth } from '@/lib/audio'
import {
  BREAK_STRUM_MS,
  FIST_HOLD_MS,
  MAX_STRINGS,
  MIN_PLUCK_MOVE,
  MIN_STRING_LENGTH,
  NEW_STRING_QUIET_MS,
  PINCH_CLOSED,
  PINCH_OPEN,
  PLUCK_COOLDOWN_MS,
  RELEASE_GRACE_MS,
  SAME_HAND_LOCKOUT_MS,
} from '@/lib/config'
import {
  FINGERTIPS,
  handSide,
  isFist,
  loadHandTracker,
  pinchAmount,
  pinchPoint,
  type HandSide,
  type Point,
} from '@/lib/hands'
import { drawSkeleton } from '@/lib/skeleton'
import { parseSong } from '@/lib/song'
import { createString, crossingPosition, Harp, layoutStrings, type HarpString } from '@/lib/strings'
import { drawVideo, fitVideo, prepareCanvas } from '@/lib/video'

/** Where the typed notes are remembered between visits. */
const STORAGE_KEY = 'handscamera.song'

/** Browser storage can be unavailable (private windows, strict settings): then nothing is remembered. */
function loadSavedSong() {
  try {
    return localStorage.getItem(STORAGE_KEY) ?? ''
  } catch {
    return ''
  }
}
function saveSong(text: string) {
  try {
    localStorage.setItem(STORAGE_KEY, text)
  } catch {
    // not being able to save is fine
  }
}

type Command = 'undo' | 'clear' | 'layout'

/** A fingertip moving this many pixels in one video frame counts as a full-strength pluck. */
const FULL_STRENGTH_MOVE = 70

export default function App() {
  const [error, setError] = useState('')
  const [soundOn, setSoundOn] = useState(false)
  const [stringCount, setStringCount] = useState(0)
  // The song guide: the typed text, where we are in it, and which notes have a string.
  const [songText, setSongText] = useState(loadSavedSong)
  const [songIndex, setSongIndex] = useState(0)
  const [stringNotes, setStringNotes] = useState<number[]>([])
  const [panelOpen, setPanelOpen] = useState(false)
  // Focus: with a song loaded, show and play only the string whose turn it is.
  const [focus, setFocus] = useState(true)
  const focusRef = useRef(true)

  const song = useMemo(() => parseSong(songText), [songText])
  const hasSong = song.sequence.length > 0
  const missing = song.distinct.filter((note) => !stringNotes.includes(note))

  const videoRef = useRef<HTMLVideoElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  // Requests from the keyboard, picked up by the render loop.
  const pendingCommand = useRef<Command | null>(null)
  // The song and the position in it, readable from the render loop.
  const songRef = useRef(song)
  const songIndexRef = useRef(0)
  const synthRef = useRef<StringSynth | null>(null)

  const goToNote = (index: number) => {
    const length = songRef.current.sequence.length
    songIndexRef.current = length === 0 ? 0 : ((index % length) + length) % length
    setSongIndex(songIndexRef.current)
  }

  // Keep the loop's copy of the song current, and start over when the notes change.
  useEffect(() => {
    songRef.current = song
    goToNote(0)
    saveSong(songText)
  }, [song, songText])

  // Browsers only allow sound after a click or key press.
  // Keyboard: Z removes the last string, X removes them all (silently),
  // N opens the notes panel, R restarts the song, arrows step through it,
  // H switches between showing only the next string and showing them all.
  useEffect(() => {
    const synth = new StringSynth()
    synthRef.current = synth
    const enableSound = () => {
      synth.enable()
      setSoundOn(true)
    }
    const onKeyDown = (event: KeyboardEvent) => {
      enableSound()
      // While typing notes, letters are just letters.
      if (event.target instanceof HTMLTextAreaElement || event.target instanceof HTMLInputElement) return
      const key = event.key.toLowerCase()
      if (key === 'z') pendingCommand.current = 'undo'
      if (key === 'x') pendingCommand.current = 'clear'
      if (key === 'n') setPanelOpen((open) => !open)
      if (key === 'r') goToNote(0)
      if (key === 'h') {
        focusRef.current = !focusRef.current
        setFocus(focusRef.current)
      }
      if (key === 'arrowright') goToNote(songIndexRef.current + 1)
      if (key === 'arrowleft') goToNote(songIndexRef.current - 1)
    }
    window.addEventListener('pointerdown', enableSound)
    window.addEventListener('keydown', onKeyDown)
    return () => {
      window.removeEventListener('pointerdown', enableSound)
      window.removeEventListener('keydown', onKeyDown)
      synth.close()
      synthRef.current = null
    }
  }, [])

  // Everything else starts on its own: webcam, hand tracking, render loop.
  useEffect(() => {
    const video = videoRef.current!
    const canvas = canvasRef.current!
    let running = true
    let animationFrame = 0
    let stream: MediaStream | null = null
    let tracker: Awaited<ReturnType<typeof loadHandTracker>> | null = null

    const fail = (reason: unknown) => {
      if (running) setError(reason instanceof Error ? reason.message : String(reason))
    }

    navigator.mediaDevices
      .getUserMedia({
        video: { width: { ideal: 1280 }, height: { ideal: 720 }, facingMode: 'user' },
        audio: false,
      })
      .then((mediaStream) => {
        if (!running) {
          mediaStream.getTracks().forEach((track) => track.stop())
          return
        }
        stream = mediaStream
        video.srcObject = mediaStream
        return video.play()
      })
      .catch(fail)

    loadHandTracker()
      .then((loaded) => {
        if (running) tracker = loaded
        else loaded.close()
      })
      .catch(fail)

    const harp = new Harp()
    /** Tells the interface which strings exist now. */
    const reportStrings = () => {
      setStringCount(harp.strings.length)
      setStringNotes([...new Set(harp.strings.map((string) => string.midi))])
    }
    let hands: Point[][] = []
    let handSides: HandSide[] = []
    let lastVideoTime = -1
    let lastTick = performance.now()
    let lastGuideIndex = songIndexRef.current

    // The string currently stretched between two pinches, not yet let go.
    let stringBeingDrawn: HarpString | null = null
    let lastTwoHandPinch = 0
    // Where each fingertip was on the previous video frame, to see what it crossed.
    const previousTips = new Map<string, Point>()
    const lastPluck = new WeakMap<HarpString, number>()
    // For each string: when each hand last plucked it (one sweep = one note).
    const lastPluckByHand = new WeakMap<HarpString, Record<string, number>>()

    // Two fists: when they closed, and whether they already broke the strings.
    let fistsSince: number | null = null
    let fistsUsed = false

    /** Two fists held for a moment break every string, with one last strum. */
    const breakOnFists = (now: number) => {
      const bothFists = hands.length === 2 && hands.every(isFist)
      if (!bothFists) {
        fistsSince = null
        fistsUsed = false
        return
      }
      fistsSince ??= now
      if (fistsUsed || now - fistsSince < FIST_HOLD_MS || harp.strings.length === 0) return
      fistsUsed = true
      const broken = harp.breakAll(now)
      reportStrings()
      const synth = synthRef.current
      if (!synth?.isEnabled) return
      // Many notes at once add up, so each one is played more quietly.
      const strength = 0.75 / Math.sqrt(broken.length)
      broken.forEach((string, i) => {
        string.note ??= synth.createNote(string.frequency)
        synth.play(string.note, strength, (i * BREAK_STRUM_MS) / 1000)
      })
    }

    /** Both hands pinching = a string is stretched between the two pinches. */
    const stretchString = (now: number) => {
      // Once a string is being drawn, the pinch may loosen a little without breaking it.
      const limit = stringBeingDrawn ? PINCH_OPEN : PINCH_CLOSED
      // A fist also brings thumb and index together, so fists are ruled out.
      const pinching = hands.length === 2 && hands.every((hand) => pinchAmount(hand) < limit && !isFist(hand))
      if (pinching) {
        // With a song loaded, the string lands on the nearest of the song's notes.
        const songNotes = songRef.current.distinct
        stringBeingDrawn = createString(pinchPoint(hands[0]), pinchPoint(hands[1]), now, songNotes)
        lastTwoHandPinch = now
      }
    }

    /** When the fingers open, the string stays where it is. */
    const releaseString = (now: number) => {
      if (!stringBeingDrawn || now - lastTwoHandPinch <= RELEASE_GRACE_MS) return
      if (stringBeingDrawn.length >= MIN_STRING_LENGTH) {
        stringBeingDrawn.createdAt = now
        harp.strings.push(stringBeingDrawn)
        const limit = Math.max(MAX_STRINGS, songRef.current.distinct.length)
        if (harp.strings.length > limit) harp.strings.shift()
        reportStrings()
      }
      stringBeingDrawn = null
    }

    /** Any fingertip that crosses a string plucks it; faster movement = louder. */
    const pluckStrings = (sides: string[], now: number) => {
      const seen = new Set<string>()
      hands.forEach((hand, handIndex) => {
        // Hands busy stretching a new string do not pluck.
        const busy = stringBeingDrawn !== null
        for (const tip of FINGERTIPS) {
          const key = `${sides[handIndex]}-${tip}`
          seen.add(key)
          const current = hand[tip]
          const previous = previousTips.get(key)
          previousTips.set(key, current)
          if (!previous || busy) continue
          const moved = Math.hypot(current.x - previous.x, current.y - previous.y)
          if (moved < MIN_PLUCK_MOVE) continue

          for (const string of harp.strings) {
            // In focus mode hidden and faint strings cannot be played by accident.
            if (!harp.canPlay(string, now)) continue
            if (now - string.createdAt < NEW_STRING_QUIET_MS) continue
            if (now - (lastPluck.get(string) ?? 0) < PLUCK_COOLDOWN_MS) continue
            const byHand = lastPluckByHand.get(string) ?? {}
            if (now - (byHand[sides[handIndex]] ?? 0) < SAME_HAND_LOCKOUT_MS) continue
            const position = crossingPosition(string, previous, current)
            if (position === null) continue
            const strength = Math.min(1, moved / FULL_STRENGTH_MOVE)
            lastPluck.set(string, now)
            byHand[sides[handIndex]] = now
            lastPluckByHand.set(string, byHand)
            harp.pluck(string, position, strength, now)
            // The guide moves on when the string it asked for is played.
            if (string.midi === songRef.current.sequence[songIndexRef.current]) goToNote(songIndexRef.current + 1)
            const synth = synthRef.current
            if (synth?.isEnabled) {
              string.note ??= synth.createNote(string.frequency)
              synth.play(string.note, strength)
            }
          }
        }
      })
      // Forget fingertips of hands that left the picture, so they cannot "jump" across strings.
      for (const key of previousTips.keys()) if (!seen.has(key)) previousTips.delete(key)
    }

    /** Asks MediaPipe where the hands are and updates strings and plucks. */
    const trackHands = (now: number) => {
      if (!tracker || video.currentTime === lastVideoTime) return
      lastVideoTime = video.currentTime
      const fit = fitVideo(video, canvas.clientWidth, canvas.clientHeight)
      const result = tracker.detectForVideo(video, now)
      // From video coordinates (0..1) to screen pixels, mirrored.
      hands = result.landmarks.map((hand) =>
        hand.map((point) => ({ x: fit.x + (1 - point.x) * fit.width, y: fit.y + point.y * fit.height })),
      )
      const sides = hands.map((_, i) => handSide(result.handedness[i]?.[0]?.categoryName))
      handSides = sides

      breakOnFists(now)
      stretchString(now)
      pluckStrings(sides, now)
    }

    const runCommand = () => {
      const command = pendingCommand.current
      if (!command) return
      pendingCommand.current = null
      if (command === 'undo') harp.strings.pop()
      else if (command === 'clear') harp.strings.length = 0
      else {
        harp.strings = layoutStrings(
          songRef.current.distinct,
          canvas.clientWidth,
          canvas.clientHeight,
          performance.now(),
        )
      }
      reportStrings()
    }

    const tick = () => {
      if (!running) return
      animationFrame = requestAnimationFrame(tick)
      if (video.readyState < 2) return
      const now = performance.now()
      const deltaSeconds = Math.min(0.05, (now - lastTick) / 1000)
      lastTick = now

      trackHands(now)
      releaseString(now)
      runCommand()
      const { sequence } = songRef.current
      harp.nextNote = sequence[songIndexRef.current] ?? null
      harp.upcomingNote = sequence.length > 1 ? sequence[(songIndexRef.current + 1) % sequence.length] : null
      harp.focus = focusRef.current && sequence.length > 0
      // Each time the guide moves on, the new string needs a moment to light up.
      if (songIndexRef.current !== lastGuideIndex) {
        lastGuideIndex = songIndexRef.current
        harp.nextSince = now
      }
      harp.update(now, deltaSeconds)

      const ctx = prepareCanvas(canvas)
      drawVideo(ctx, video, fitVideo(video, canvas.clientWidth, canvas.clientHeight))
      harp.draw(ctx, now, stringBeingDrawn)
      drawSkeleton(ctx, hands, handSides)
    }
    animationFrame = requestAnimationFrame(tick)

    return () => {
      running = false
      cancelAnimationFrame(animationFrame)
      tracker?.close()
      stream?.getTracks().forEach((track) => track.stop())
    }
  }, [])

  return (
    <main className="relative h-full w-full overflow-hidden select-none">
      <video ref={videoRef} playsInline muted className="hidden" />
      <canvas ref={canvasRef} className="absolute inset-0 h-full w-full" />

      {!error && !hasSong && (
        <p className="pointer-events-none absolute inset-x-0 bottom-8 px-6 text-center text-xs tracking-widest text-paper uppercase">
          {!soundOn
            ? 'click anywhere to turn the sound on'
            : stringCount === 0
              ? 'pinch with both hands, pull apart, then open your fingers to leave a string'
              : stringCount === 1
                ? 'now pluck it with a fingertip'
                : ''}
        </p>
      )}

      {!error && hasSong && <SongBar song={song} index={songIndex} missing={missing} focus={focus} />}

      {!error &&
        (panelOpen ? (
          <SongPanel
            text={songText}
            song={song}
            missing={missing}
            onTextChange={setSongText}
            onAddStrings={() => {
              pendingCommand.current = 'layout'
              // The panel would cover the strings on the right, so it gets out of the way.
              setPanelOpen(false)
            }}
            onRestart={() => goToNote(0)}
            onClose={() => setPanelOpen(false)}
          />
        ) : (
          <Button className="absolute top-4 right-4" onClick={() => setPanelOpen(true)}>
            Notes
          </Button>
        ))}

      {error && (
        <p className="absolute inset-0 grid place-items-center p-8 text-center text-sm text-paper">
          Something went wrong: {error}. Check that the browser is allowed to use the webcam, then
          reload the page.
        </p>
      )}
    </main>
  )
}
