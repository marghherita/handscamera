import { useEffect, useRef, useState } from 'react'
import {
  BACKGROUNDS,
  FRAME_FADE,
  FRAME_SMOOTHING,
  LETTER_COLORS,
  MELT_DURATION_MS,
  MELT_TYPES,
  PINCH_CLOSED,
  PINCH_OPEN,
  TAP_MAX_MS,
} from '@/lib/config'
import {
  frameFromHands,
  handSide,
  loadHandTracker,
  pinchAmount,
  type HandSide,
  type Point,
  type Quad,
} from '@/lib/hands'
import { fitVideo, Renderer } from '@/lib/renderer'
import { drawSkeleton } from '@/lib/skeleton'

/** Starts slowly, speeds up, slows down at the end. */
const easeInOut = (t: number) => t * t * t * (t * (t * 6 - 15) + 10)

/** Moves each corner part of the way toward its target, so the frame does not jitter. */
const smoothQuad = (from: Quad, to: Quad) =>
  to.map((target, i) => ({
    x: from[i].x + (target.x - from[i].x) * FRAME_SMOOTHING,
    y: from[i].y + (target.y - from[i].y) * FRAME_SMOOTHING,
  })) as Quad

export default function App() {
  const [error, setError] = useState('')
  const [background, setBackground] = useState(0)
  const [letterColor, setLetterColor] = useState(0)
  const [activeMelt, setActiveMelt] = useState<number | null>(null)
  const [hasSeenFrame, setHasSeenFrame] = useState(false)

  const videoRef = useRef<HTMLVideoElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const skeletonRef = useRef<HTMLCanvasElement>(null)
  const labelRef = useRef<HTMLDivElement>(null)

  // Mirrors of the state above, readable from the render loop (which never restarts).
  const backgroundRef = useRef(0)
  const letterColorRef = useRef(0)
  const meltTypeRef = useRef(-1)
  const meltStartRef = useRef<number | null>(null)

  const nextBackground = () => {
    backgroundRef.current = (backgroundRef.current + 1) % BACKGROUNDS.length
    setBackground(backgroundRef.current)
  }
  const nextLetterColor = () => {
    letterColorRef.current = (letterColorRef.current + 1) % LETTER_COLORS.length
    setLetterColor(letterColorRef.current)
  }
  /** Left hand: each tap changes the letter color; after the last color the background changes too. */
  const nextLook = () => {
    if (letterColorRef.current === LETTER_COLORS.length - 1) nextBackground()
    nextLetterColor()
  }
  /**
   * Right hand: melts an intact frame (a different way each time, in rotation)
   * or restores a melted one. Passing a type always starts that melt.
   */
  const toggleMelt = (type?: number) => {
    if (meltStartRef.current !== null && type === undefined) {
      meltStartRef.current = null
      setActiveMelt(null)
      return
    }
    meltTypeRef.current = type ?? (meltTypeRef.current + 1) % MELT_TYPES.length
    meltStartRef.current = performance.now()
    setActiveMelt(meltTypeRef.current)
  }

  // Keyboard, for trying things without gestures:
  // B = next background, C = next color, M = melt / restore, 1-4 = a specific melt.
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const key = event.key.toLowerCase()
      if (key === 'b') nextBackground()
      if (key === 'c') nextLetterColor()
      if (key === 'm') toggleMelt()
      const digit = Number(key)
      if (digit >= 1 && digit <= MELT_TYPES.length) toggleMelt(digit - 1)
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [])

  // Everything starts on its own: webcam, hand tracking, render loop.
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

    let renderer: Renderer
    try {
      renderer = new Renderer(canvas)
    } catch (reason) {
      fail(reason)
      return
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

    let frame: Quad | null = null // the smoothed frame
    let frameOpacity = 0
    let hands: Point[][] = []
    let lastVideoTime = -1
    let meltProgress = 0 // 0 (intact) to 1 (fully melted), linear
    // For each hand: when its pinch closed (null = fingers apart).
    const pinchStart: Record<HandSide, number | null> = { left: null, right: null }

    /** A quick pinch-and-release is a tap: right hand melts, left hand changes the look. */
    const handlePinch = (hand: Point[], side: HandSide, now: number) => {
      const amount = pinchAmount(hand)
      const startedAt = pinchStart[side]
      if (amount < PINCH_CLOSED && startedAt === null) {
        pinchStart[side] = now
      } else if (amount > PINCH_OPEN && startedAt !== null) {
        if (now - startedAt < TAP_MAX_MS) {
          if (side === 'right') toggleMelt()
          else nextLook()
        }
        pinchStart[side] = null
      }
    }

    /** Asks MediaPipe where the hands are and updates pinches and frame. */
    const trackHands = (now: number) => {
      if (!tracker || video.currentTime === lastVideoTime) return
      lastVideoTime = video.currentTime
      const fit = fitVideo(video, canvas.clientWidth, canvas.clientHeight)
      const result = tracker.detectForVideo(video, now)
      // From video coordinates (0..1) to screen pixels, mirrored.
      hands = result.landmarks.map((hand) =>
        hand.map((point) => ({ x: fit.x + (1 - point.x) * fit.width, y: fit.y + point.y * fit.height })),
      )

      hands.forEach((hand, i) => handlePinch(hand, handSide(result.handedness[i]?.[0]?.categoryName), now))

      const target = frameFromHands(hands)
      if (target) {
        frame = frame ? smoothQuad(frame, target) : target
        setHasSeenFrame(true)
      }
      frameOpacity += ((target ? 1 : 0) - frameOpacity) * FRAME_FADE
    }

    /** The melt runs to the end on its own and stays there; when cancelled it rewinds quickly. */
    const updateMelt = (now: number) => {
      if (meltStartRef.current !== null) {
        meltProgress = Math.min(1, (now - meltStartRef.current) / MELT_DURATION_MS)
      } else {
        meltProgress = meltProgress < 0.005 ? 0 : meltProgress * 0.9
      }
    }

    /** The label follows the frame's top-left corner. */
    const placeLabel = () => {
      const label = labelRef.current
      if (!label || !frame) return
      const [topLeft, topRight] = frame
      const angle = Math.atan2(topRight.y - topLeft.y, topRight.x - topLeft.x)
      label.style.opacity = String(frameOpacity)
      label.style.transform = `translate(${topLeft.x}px, ${topLeft.y}px) rotate(${angle}rad) translateY(-140%)`
    }

    const tick = () => {
      if (!running) return
      animationFrame = requestAnimationFrame(tick)
      if (video.readyState < 2) return
      const now = performance.now()

      trackHands(now)
      updateMelt(now)

      renderer.drawVideo(video)
      if (frame) {
        renderer.drawFrame({
          quad: frame,
          opacity: frameOpacity,
          background: backgroundRef.current,
          letterColor: letterColorRef.current,
          melt: easeInOut(meltProgress),
          meltType: Math.max(0, meltTypeRef.current),
          time: now / 1000,
        })
      }
      if (skeletonRef.current) drawSkeleton(skeletonRef.current, hands)
      placeLabel()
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
      <canvas ref={skeletonRef} className="pointer-events-none absolute inset-0 h-full w-full" />

      <div
        ref={labelRef}
        className="pointer-events-none absolute top-0 left-0 origin-top-left text-xs tracking-widest whitespace-nowrap text-paper uppercase opacity-0 mix-blend-difference"
      >
        {BACKGROUNDS[background]} · {LETTER_COLORS[letterColor]}
        {activeMelt !== null && ` · ${MELT_TYPES[activeMelt]}`}
      </div>

      {!hasSeenFrame && !error && (
        <p className="pointer-events-none absolute inset-x-0 bottom-8 text-center text-xs tracking-widest text-paper uppercase mix-blend-difference">
          bring your hands together: thumbs and index fingers make the frame
        </p>
      )}

      {error && (
        <p className="absolute inset-0 grid place-items-center p-8 text-center text-sm text-paper">
          Something went wrong: {error}. Check that the browser is allowed to use the webcam, then
          reload the page.
        </p>
      )}
    </main>
  )
}
