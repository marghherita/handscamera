// The strings of the air harp: how they are made, how they vibrate when
// plucked, the sparks they throw, and how they are drawn.

import {
  BREAK_FADE_MS,
  BREAK_STRUM_MS,
  FOCUS_FADE_MS,
  FOCUS_PREVIEW_ALPHA,
  GUIDE_ARM_MS,
  MAX_FREQUENCY,
  MIN_FREQUENCY,
  PITCH_CONSTANT,
  SCALE,
} from './config'
import type { Point } from './hands'
import { frequencyToMidi, midiToFrequency, midiToName } from './song'
import { BLACK, CYAN, drawLabel, drawSquare, drawTag, RED, WHITE, withAlpha } from './style'

export type HarpString = {
  start: Point
  end: Point
  /** Length in CSS pixels. */
  length: number
  /** Pitch in Hz: longer strings play lower notes. */
  frequency: number
  /** The same pitch as a MIDI note number (60 = middle C). */
  midi: number
  /** The pre-built sound of this string (null until sound is enabled). */
  note: AudioBuffer | null
  createdAt: number
  /** Last pluck, or null if the string has never been played. */
  pluck: { at: number; position: number; amplitude: number } | null
  /** Set when the string has been broken: it rings one last time from this moment, then dissolves. */
  brokenAt?: number
}

type Spark = {
  x: number
  y: number
  velocityX: number
  velocityY: number
  bornAt: number
  lifetime: number
  color: string
  size: number
}

/** How many overtones are added up to shape the vibration. */
const HARMONICS = 5
/** How long the visible vibration takes to fade, in seconds. */
const VIBRATION_DECAY = 0.9
/** How long the bright pulses take to run from the pluck point to the ends, in seconds. */
const PULSE_TRAVEL = 0.28
/** Points used to draw one string. More = smoother curve. */
const SEGMENTS = 48
/** Distance between the ruler ticks along a string, in pixels. */
const TICK_SPACING = 36
/** Fainter copies of a vibrating string, drawn slightly back in time, so it blurs like a real one. */
const GHOSTS = [0.012, 0.024, 0.036]

/** Frequency of middle C, the reference the scale is built on. */
const MIDDLE_C = 261.63

/** Moves a frequency to the nearest note of the scale, in any octave. */
export function snapToScale(frequency: number) {
  const semitones = 12 * Math.log2(frequency / MIDDLE_C)
  let nearest = 0
  let smallestGap = Infinity
  // Look at the notes of the scale in the octave below, the same and the one above.
  for (let octave = Math.floor(semitones / 12) - 1; octave <= Math.floor(semitones / 12) + 1; octave++) {
    for (const step of SCALE) {
      const candidate = octave * 12 + step
      const gap = Math.abs(candidate - semitones)
      if (gap < smallestGap) {
        smallestGap = gap
        nearest = candidate
      }
    }
  }
  return MIDDLE_C * 2 ** (nearest / 12)
}

/** "A3  220" — the note's name and frequency, for the label next to a string. */
export function noteLabel(string: HarpString) {
  return `${midiToName(string.midi)}  ${Math.round(string.frequency)}`
}

/**
 * Makes a string between two points. Its length picks a rough pitch, which
 * then lands on the nearest allowed note: the notes of the song if there is
 * one, otherwise the default scale.
 */
export function createString(start: Point, end: Point, now: number, songNotes: number[] | null = null): HarpString {
  const length = Math.hypot(end.x - start.x, end.y - start.y)
  const rough = Math.min(MAX_FREQUENCY, Math.max(MIN_FREQUENCY, PITCH_CONSTANT / length))
  let midi: number
  if (songNotes && songNotes.length > 0) {
    const target = frequencyToMidi(rough)
    midi = songNotes.reduce((best, note) => (Math.abs(note - target) < Math.abs(best - target) ? note : best))
  } else {
    midi = Math.round(frequencyToMidi(snapToScale(rough)))
  }
  return { start, end, length, frequency: midiToFrequency(midi), midi, note: null, createdAt: now, pluck: null }
}

/**
 * Lays out one ready-made string per note, side by side like a real harp:
 * low notes on the left and longer, high notes on the right and shorter.
 */
export function layoutStrings(notes: number[], width: number, height: number, now: number): HarpString[] {
  const ordered = [...notes].sort((a, b) => a - b)
  return ordered.map((midi, i) => {
    const frequency = midiToFrequency(midi)
    const x = (width * (i + 1)) / (ordered.length + 1)
    const length = Math.min(height * 0.78, Math.max(90, PITCH_CONSTANT / frequency))
    const top = (height - length) / 2
    return {
      start: { x, y: top },
      end: { x, y: top + length },
      length,
      frequency,
      midi,
      note: null,
      createdAt: now - 10_000, // old enough to be playable right away
      pluck: null,
    }
  })
}

/**
 * Did a fingertip moving from `from` to `to` cross this string?
 * Returns where along the string (0 = start, 1 = end), or null if it did not.
 */
export function crossingPosition(string: HarpString, from: Point, to: Point): number | null {
  const stringX = string.end.x - string.start.x
  const stringY = string.end.y - string.start.y
  const moveX = to.x - from.x
  const moveY = to.y - from.y
  const denominator = stringX * moveY - stringY * moveX
  if (Math.abs(denominator) < 1e-6) return null // moving parallel to the string
  const offsetX = from.x - string.start.x
  const offsetY = from.y - string.start.y
  const alongString = (offsetX * moveY - offsetY * moveX) / denominator
  const alongMove = (offsetX * stringY - offsetY * stringX) / denominator
  if (alongString < 0.02 || alongString > 0.98 || alongMove < 0 || alongMove > 1) return null
  return alongString
}

/** How far each point of the string is pushed sideways right now, in pixels. */
function displacement(string: HarpString, position: number, now: number) {
  const pluck = string.pluck
  if (!pluck) return 0
  const elapsed = (now - pluck.at) / 1000
  if (elapsed < 0) return 0 // this pluck is scheduled for a moment from now
  const fade = Math.exp(-elapsed / VIBRATION_DECAY)
  if (fade < 0.01) return 0
  // The real pitch is far too fast to see, so the picture vibrates much slower.
  const visibleFrequency = Math.min(26, Math.max(6, string.frequency / 22))
  let sum = 0
  for (let n = 1; n <= HARMONICS; n++) {
    // Where you pluck decides which overtones are strong, as on a real string.
    const weight = Math.sin(n * Math.PI * pluck.position) / (n * n)
    sum += weight * Math.sin(n * Math.PI * position) * Math.cos(2 * Math.PI * visibleFrequency * n * elapsed)
  }
  return pluck.amplitude * fade * sum
}

export class Harp {
  strings: HarpString[] = []
  /** Strings that have been broken and are still dissolving. */
  private brokenStrings: HarpString[] = []
  /** The note the guide wants next (MIDI number), or null when no song is loaded. */
  nextNote: number | null = null
  /** The note after that one, shown as a faint preview in focus mode. */
  upcomingNote: number | null = null
  /**
   * Focus mode: only the string to play next is shown (and can be played).
   * Otherwise, reaching for the right string would mean brushing all the others.
   */
  focus = false
  /** When the guide last moved on to a new note. */
  nextSince = -Infinity

  /** How far the next string has lit up, from 0 (just became next) to 1 (ready). */
  private armProgress(now: number) {
    return Math.min(1, Math.max(0, (now - this.nextSince) / GUIDE_ARM_MS))
  }

  /**
   * Can this string be played right now? In focus mode only the next string
   * can, and only once it is fully lit: a faint string never sounds.
   */
  canPlay(string: HarpString, now: number) {
    if (!this.focus) return true
    return string.midi === this.nextNote && this.armProgress(now) >= 1
  }
  private sparks: Spark[] = []

  /** Starts a vibration and throws sparks from the pluck point. strength: 0 to 1. */
  pluck(string: HarpString, position: number, strength: number, now: number) {
    const amplitude = Math.min(string.length * 0.07, 8 + 22 * strength)
    string.pluck = { at: now, position, amplitude }
    this.emitSparks(string, position, Math.round(10 + 18 * strength), now)
  }

  /**
   * Breaks every string: they are strummed from the lowest to the highest,
   * throw sparks along their whole length and dissolve.
   * Returns them in strum order, so the caller can play their notes.
   */
  breakAll(now: number): HarpString[] {
    const ordered = [...this.strings].sort((a, b) => a.frequency - b.frequency)
    ordered.forEach((string, i) => {
      const at = now + i * BREAK_STRUM_MS
      string.pluck = { at, position: 0.5, amplitude: Math.min(string.length * 0.1, 34) }
      string.brokenAt = at
      for (const position of [0.1, 0.3, 0.5, 0.7, 0.9]) this.emitSparks(string, position, 7, now)
    })
    this.brokenStrings.push(...ordered)
    this.strings = []
    return ordered
  }

  private emitSparks(string: HarpString, position: number, count: number, now: number) {
    const x = string.start.x + (string.end.x - string.start.x) * position
    const y = string.start.y + (string.end.y - string.start.y) * position
    const alongX = (string.end.x - string.start.x) / string.length
    const alongY = (string.end.y - string.start.y) / string.length
    for (let i = 0; i < count; i++) {
      // Most sparks shoot along the string, a few scatter sideways.
      const along = (Math.random() < 0.5 ? -1 : 1) * (120 + Math.random() * 420)
      const sideways = (Math.random() - 0.5) * 260
      this.sparks.push({
        x,
        y,
        velocityX: alongX * along - alongY * sideways,
        velocityY: alongY * along + alongX * sideways,
        bornAt: now,
        lifetime: 350 + Math.random() * 550,
        // mostly white, with the occasional accent
        color: Math.random() < 0.15 ? RED : Math.random() < 0.18 ? CYAN : WHITE,
        size: Math.random() < 0.3 ? 3 : 2,
      })
    }
  }

  /** Moves the sparks forward and removes the ones that have burnt out. */
  update(now: number, deltaSeconds: number) {
    this.sparks = this.sparks.filter((spark) => now - spark.bornAt < spark.lifetime)
    this.brokenStrings = this.brokenStrings.filter((string) => now - string.brokenAt! < BREAK_FADE_MS)
    for (const spark of this.sparks) {
      spark.x += spark.velocityX * deltaSeconds
      spark.y += spark.velocityY * deltaSeconds
      spark.velocityX *= 0.94
      spark.velocityY = spark.velocityY * 0.94 + 260 * deltaSeconds // a little gravity
    }
  }

  draw(ctx: CanvasRenderingContext2D, now: number, stringBeingDrawn: HarpString | null) {
    ctx.save()
    ctx.globalCompositeOperation = 'source-over'
    ctx.lineCap = 'butt'
    ctx.lineJoin = 'round'
    for (const string of this.brokenStrings) {
      // A broken string fades out while it rings its last note.
      ctx.globalAlpha = 1 - Math.min(1, Math.max(0, (now - string.brokenAt!) / BREAK_FADE_MS))
      this.drawString(ctx, string, now, false)
    }
    for (const string of this.strings) {
      ctx.globalAlpha = this.visibility(string, now)
      if (ctx.globalAlpha > 0) this.drawString(ctx, string, now, false)
    }
    ctx.globalAlpha = 1
    if (stringBeingDrawn) this.drawString(ctx, stringBeingDrawn, now, true)
    this.drawSparks(ctx, now)
    ctx.restore()
  }

  /** How visible a string is, from 0 to 1. Outside focus mode every string is fully visible. */
  private visibility(string: HarpString, now: number) {
    if (!this.focus) return 1
    // The next string grows from a faint preview to full brightness; only then can it be played.
    if (string.midi === this.nextNote) {
      return FOCUS_PREVIEW_ALPHA + (1 - FOCUS_PREVIEW_ALPHA) * this.armProgress(now)
    }
    // A string that was just played rings out and fades, instead of vanishing at once.
    const sincePluck = string.pluck ? now - string.pluck.at : Infinity
    const ringOut = sincePluck >= 0 && sincePluck < FOCUS_FADE_MS ? 1 - sincePluck / FOCUS_FADE_MS : 0
    const preview = string.midi === this.upcomingNote ? FOCUS_PREVIEW_ALPHA : 0
    return Math.max(ringOut, preview)
  }

  /** The string's shape at a given moment, as a list of points. */
  private curve(string: HarpString, at: number): Point[] {
    const { start, end, length } = string
    // The direction at right angles to the string: vibration moves along it.
    const normalX = -(end.y - start.y) / length
    const normalY = (end.x - start.x) / length
    const points: Point[] = []
    for (let i = 0; i <= SEGMENTS; i++) {
      const position = i / SEGMENTS
      const push = displacement(string, position, at)
      points.push({
        x: start.x + (end.x - start.x) * position + normalX * push,
        y: start.y + (end.y - start.y) * position + normalY * push,
      })
    }
    return points
  }

  private strokeCurve(ctx: CanvasRenderingContext2D, points: Point[]) {
    ctx.beginPath()
    points.forEach((point, i) => (i === 0 ? ctx.moveTo(point.x, point.y) : ctx.lineTo(point.x, point.y)))
    ctx.stroke()
  }

  private drawString(ctx: CanvasRenderingContext2D, string: HarpString, now: number, beingDrawn: boolean) {
    const { start, end, length } = string
    const normalX = -(end.y - start.y) / length
    const normalY = (end.x - start.x) / length
    const sincePluck = string.pluck && now >= string.pluck.at ? (now - string.pluck.at) / 1000 : Infinity
    // 1 right after a pluck, fading to 0: a plucked string is drawn bolder.
    const excitement = Math.exp(-sincePluck / 0.5)
    const ringing = excitement > 0.05
    // The guide's next string: cyan and gently pulsing.
    // It only turns cyan once it can actually be played.
    const isNext =
      !beingDrawn &&
      string.brokenAt === undefined &&
      string.midi === this.nextNote &&
      (!this.focus || this.armProgress(now) >= 1)
    const pulse = 0.65 + 0.35 * Math.sin(now / 170)

    // Ghosts first: the same string a few milliseconds ago, fainter each time.
    if (ringing) {
      ctx.lineWidth = 0.75
      GHOSTS.forEach((secondsAgo, i) => {
        ctx.strokeStyle = withAlpha(0.3 * excitement * (1 - i / GHOSTS.length))
        this.strokeCurve(ctx, this.curve(string, now - secondsAgo * 1000))
      })
    }

    // The string itself: a hairline, dashed while it is still being stretched.
    const points = this.curve(string, now)
    ctx.setLineDash(beingDrawn ? [5, 4] : [])
    if (isNext) {
      // a soft wide band behind the line, so it can be found at a glance
      ctx.strokeStyle = `rgba(53, 214, 230, ${0.28 * pulse})`
      ctx.lineWidth = 9
      this.strokeCurve(ctx, points)
    }
    ctx.strokeStyle = isNext ? CYAN : withAlpha(0.92)
    ctx.lineWidth = (isNext ? 2 : 1) + 0.6 * excitement
    this.strokeCurve(ctx, points)
    ctx.setLineDash([])

    // Ruler ticks along it, which ride the vibration.
    const tickCount = Math.floor(length / TICK_SPACING)
    ctx.strokeStyle = withAlpha(0.55)
    ctx.lineWidth = 0.75
    ctx.beginPath()
    for (let i = 1; i < tickCount; i++) {
      const point = points[Math.round((i / tickCount) * SEGMENTS)]
      const reach = i % 5 === 0 ? 5 : 2.5 // every fifth tick is longer
      ctx.moveTo(point.x - normalX * reach, point.y - normalY * reach)
      ctx.lineTo(point.x + normalX * reach, point.y + normalY * reach)
    }
    ctx.stroke()

    // The two ends: one solid black square, one solid white, like anchors.
    drawSquare(ctx, start.x, start.y, isNext ? 9 : 6, isNext ? CYAN : BLACK, isNext ? CYAN : WHITE)
    drawSquare(ctx, end.x, end.y, isNext ? 9 : 6, isNext ? CYAN : WHITE, isNext ? CYAN : WHITE)

    // The note it plays, next to its first end. Cyan while it rings.
    // It sits a little along the string and off to one side, so the line never runs through it.
    const alongX = (end.x - start.x) / length
    const alongY = (end.y - start.y) / length
    const side = normalY < 0 ? 1 : -1 // whichever side is "up" on screen
    drawLabel(
      ctx,
      noteLabel(string),
      start.x + alongX * 10 + normalX * side * 12,
      start.y + alongY * 10 + normalY * side * 12,
      ringing || isNext ? CYAN : WHITE,
    )

    // The string the guide is waiting for carries a tag, so it cannot be missed.
    if (isNext) {
      const upper = start.y <= end.y ? start : end
      drawTag(ctx, `NEXT  ${midiToName(string.midi)}`, upper.x, upper.y - 22 - 3 * pulse, CYAN)
    }

    if (!string.pluck || sincePluck === Infinity) return

    // Where it was plucked: a red square that fades.
    if (sincePluck < 0.45) {
      const index = Math.round(string.pluck.position * SEGMENTS)
      const alpha = ctx.globalAlpha
      ctx.globalAlpha = alpha * (1 - sincePluck / 0.45)
      drawSquare(ctx, points[index].x, points[index].y, 8, null, RED)
      drawSquare(ctx, points[index].x, points[index].y, 3, RED, null)
      ctx.globalAlpha = alpha
    }

    // Two white squares run from the pluck point to the ends.
    if (sincePluck < PULSE_TRAVEL) {
      const travelled = sincePluck / PULSE_TRAVEL
      for (const target of [0, 1]) {
        const position = string.pluck.position + (target - string.pluck.position) * travelled
        const point = points[Math.round(position * SEGMENTS)]
        drawSquare(ctx, point.x, point.y, 4, WHITE, null)
      }
    }
  }

  /** Sparks are tiny squares, in keeping with the rest. */
  private drawSparks(ctx: CanvasRenderingContext2D, now: number) {
    for (const spark of this.sparks) {
      const life = 1 - (now - spark.bornAt) / spark.lifetime
      ctx.globalAlpha = Math.max(0, life)
      ctx.fillStyle = spark.color
      ctx.fillRect(Math.round(spark.x), Math.round(spark.y), spark.size, spark.size)
    }
    ctx.globalAlpha = 1
  }
}
