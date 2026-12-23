// The strings of the air harp: how they are made, how they vibrate when
// plucked, the sparks they throw, and how they are drawn.

import { BREAK_FADE_MS, BREAK_STRUM_MS, MAX_FREQUENCY, MIN_FREQUENCY, PITCH_CONSTANT, SCALE } from './config'
import type { Point } from './hands'

export type HarpString = {
  start: Point
  end: Point
  /** Length in CSS pixels. */
  length: number
  /** Pitch in Hz: longer strings play lower notes. */
  frequency: number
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
}

/** How many overtones are added up to shape the vibration. */
const HARMONICS = 5
/** How long the visible vibration takes to fade, in seconds. */
const VIBRATION_DECAY = 0.9
/** How long the bright pulses take to run from the pluck point to the ends, in seconds. */
const PULSE_TRAVEL = 0.28
/** Points used to draw one string. More = smoother curve. */
const SEGMENTS = 48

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

/** Longer strings play lower notes; the result always lands on the scale. */
export function frequencyForLength(length: number) {
  const raw = Math.min(MAX_FREQUENCY, Math.max(MIN_FREQUENCY, PITCH_CONSTANT / length))
  return snapToScale(raw)
}

/** Low notes glow warm amber, high notes cool blue. */
export function colorForFrequency(frequency: number, alpha = 1) {
  const position = Math.log(frequency / MIN_FREQUENCY) / Math.log(MAX_FREQUENCY / MIN_FREQUENCY)
  const hue = 38 + position * 170
  return `hsla(${hue.toFixed(0)}, 95%, 72%, ${alpha})`
}

export function createString(start: Point, end: Point, now: number): HarpString {
  const length = Math.hypot(end.x - start.x, end.y - start.y)
  return { start, end, length, frequency: frequencyForLength(length), note: null, createdAt: now, pluck: null }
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
        color: colorForFrequency(string.frequency),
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
    // "lighter" adds colors together, so overlapping light gets brighter, like real glow.
    ctx.globalCompositeOperation = 'lighter'
    ctx.lineCap = 'round'
    ctx.lineJoin = 'round'
    for (const string of this.brokenStrings) {
      // A broken string fades out while it rings its last note.
      ctx.globalAlpha = 1 - Math.min(1, Math.max(0, (now - string.brokenAt!) / BREAK_FADE_MS))
      this.drawString(ctx, string, now)
    }
    ctx.globalAlpha = 1
    for (const string of this.strings) this.drawString(ctx, string, now)
    if (stringBeingDrawn) this.drawString(ctx, stringBeingDrawn, now)
    this.drawSparks(ctx, now)
    ctx.restore()
  }

  private drawString(ctx: CanvasRenderingContext2D, string: HarpString, now: number) {
    const { start, end, length } = string
    // The direction at right angles to the string: vibration moves along it.
    const normalX = -(end.y - start.y) / length
    const normalY = (end.x - start.x) / length

    ctx.beginPath()
    for (let i = 0; i <= SEGMENTS; i++) {
      const position = i / SEGMENTS
      const push = displacement(string, position, now)
      const x = start.x + (end.x - start.x) * position + normalX * push
      const y = start.y + (end.y - start.y) * position + normalY * push
      if (i === 0) ctx.moveTo(x, y)
      else ctx.lineTo(x, y)
    }

    // A recently plucked string burns brighter.
    const sincePluck = string.pluck && now >= string.pluck.at ? (now - string.pluck.at) / 1000 : Infinity
    const excitement = Math.exp(-sincePluck / 0.5)

    // Wide soft halo first, then a thin bright core on top.
    ctx.shadowColor = colorForFrequency(string.frequency)
    ctx.shadowBlur = 14 + 22 * excitement
    ctx.strokeStyle = colorForFrequency(string.frequency, 0.55 + 0.35 * excitement)
    ctx.lineWidth = 2.2 + 2 * excitement
    ctx.stroke()
    ctx.shadowBlur = 0
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.9)'
    ctx.lineWidth = 1
    ctx.stroke()

    // The two ends, like the pegs holding the string.
    ctx.fillStyle = 'rgba(255, 255, 255, 0.95)'
    for (const point of [start, end]) {
      ctx.beginPath()
      ctx.arc(point.x, point.y, 3, 0, Math.PI * 2)
      ctx.fill()
    }

    // Two bright pulses run from the pluck point to the ends.
    if (string.pluck && sincePluck < PULSE_TRAVEL) {
      const travelled = sincePluck / PULSE_TRAVEL
      ctx.shadowColor = '#fff'
      ctx.shadowBlur = 18
      for (const target of [0, 1]) {
        const position = string.pluck.position + (target - string.pluck.position) * travelled
        const push = displacement(string, position, now)
        ctx.beginPath()
        ctx.arc(
          start.x + (end.x - start.x) * position + normalX * push,
          start.y + (end.y - start.y) * position + normalY * push,
          4 * (1 - travelled) + 1.5,
          0,
          Math.PI * 2,
        )
        ctx.fill()
      }
      ctx.shadowBlur = 0
    }
  }

  private drawSparks(ctx: CanvasRenderingContext2D, now: number) {
    ctx.lineWidth = 1.5
    for (const spark of this.sparks) {
      const life = 1 - (now - spark.bornAt) / spark.lifetime
      ctx.globalAlpha = Math.max(0, life)
      ctx.strokeStyle = spark.color
      // Each spark is a short streak pointing where it is going.
      ctx.beginPath()
      ctx.moveTo(spark.x, spark.y)
      ctx.lineTo(spark.x - spark.velocityX * 0.03, spark.y - spark.velocityY * 0.03)
      ctx.stroke()
    }
    ctx.globalAlpha = 1
  }
}
