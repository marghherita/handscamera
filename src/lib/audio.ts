// The sound of a harp string, built by adding up pure tones.
//
// A real string does not vibrate at one frequency: it sings its note plus a
// stack of quieter, higher "overtones" (2x, 3x, 4x the frequency...). The
// high ones die away quickly and the low ones linger, which is why a pluck
// starts bright and ends round. Here each overtone is a sine wave with its
// own loudness and its own fade, and there is no noise at all, so the result
// is soft rather than buzzy.

import { MASTER_VOLUME } from './config'

/** How many overtones are added. More = brighter. */
const OVERTONES = 7
/** How quickly overtones get quieter as they go up. Higher = rounder, duller. */
const ROLLOFF = 1.9
/** The pluck's attack, in seconds. Longer = softer start. */
const ATTACK_SECONDS = 0.012
/** How long a middle A (220 Hz) rings, in seconds. Lower notes ring longer. */
const RING_SECONDS = 1.3
/** Frequencies above this are filtered out, to take the edge off. */
const BRIGHTNESS_LIMIT_HZ = 3200

export class StringSynth {
  private context: AudioContext | null = null
  private output: AudioNode | null = null
  private notes = new Map<number, AudioBuffer>()

  /** Browsers only allow sound after a click or key press, so this is called from one. */
  enable() {
    if (!this.context) {
      const context = new AudioContext()
      const master = context.createGain()
      master.gain.value = MASTER_VOLUME

      // A gentle filter that removes the harshest highs.
      const softener = context.createBiquadFilter()
      softener.type = 'lowpass'
      softener.frequency.value = BRIGHTNESS_LIMIT_HZ
      softener.Q.value = 0.5
      softener.connect(master)
      master.connect(context.destination)

      // A quiet, short echo, just enough to give the notes some air.
      const delay = context.createDelay()
      delay.delayTime.value = 0.23
      const feedback = context.createGain()
      feedback.gain.value = 0.18
      const echoLevel = context.createGain()
      echoLevel.gain.value = 0.1
      master.connect(delay)
      delay.connect(feedback)
      feedback.connect(delay)
      delay.connect(echoLevel)
      echoLevel.connect(context.destination)

      this.context = context
      this.output = softener
    }
    void this.context.resume()
  }

  get isEnabled() {
    return this.context?.state === 'running'
  }

  /** Builds the full recording of one note. Each pitch is built once and reused. */
  createNote(frequency: number): AudioBuffer | null {
    const context = this.context
    if (!context) return null
    const key = Math.round(frequency * 10)
    const cached = this.notes.get(key)
    if (cached) return cached

    const sampleRate = context.sampleRate
    // Low notes ring longer than high ones, as on a real harp.
    const ring = Math.min(3, Math.max(0.7, RING_SECONDS * (220 / frequency) ** 0.45))
    const buffer = context.createBuffer(1, Math.round(sampleRate * ring * 2.4), sampleRate)
    const samples = buffer.getChannelData(0)

    for (let overtone = 1; overtone <= OVERTONES; overtone++) {
      const overtoneFrequency = frequency * overtone
      if (overtoneFrequency > sampleRate / 2.2) break // too high for the sound card to play
      const loudness = 1 / overtone ** ROLLOFF
      const fade = ring / overtone ** 0.85 // higher overtones fade sooner
      const step = (2 * Math.PI * overtoneFrequency) / sampleRate
      for (let i = 0; i < samples.length; i++) {
        samples[i] += loudness * Math.sin(step * i) * Math.exp(-i / sampleRate / fade)
      }
    }

    // Soft start, a tail that reaches true silence (an abrupt end would click),
    // and the loudest point brought to a safe, constant level.
    const fadeOutStart = samples.length * 0.7
    let peak = 0
    for (let i = 0; i < samples.length; i++) {
      samples[i] *= Math.min(1, i / (ATTACK_SECONDS * sampleRate))
      if (i > fadeOutStart) samples[i] *= (samples.length - i) / (samples.length - fadeOutStart)
      peak = Math.max(peak, Math.abs(samples[i]))
    }
    for (let i = 0; i < samples.length; i++) samples[i] *= 0.7 / peak

    this.notes.set(key, buffer)
    return buffer
  }

  /**
   * Plays a note. strength goes from 0 (barely touched) to 1 (hard flick).
   * delaySeconds lets several notes be lined up one after another, as in a strum.
   */
  play(note: AudioBuffer | null, strength: number, delaySeconds = 0) {
    if (!this.context || !this.output || !note) return
    const source = this.context.createBufferSource()
    source.buffer = note
    const level = this.context.createGain()
    level.gain.value = 0.35 + 0.65 * Math.min(1, Math.max(0, strength))
    source.connect(level)
    level.connect(this.output)
    source.start(this.context.currentTime + delaySeconds)
  }

  close() {
    void this.context?.close()
    this.context = null
    this.output = null
    this.notes.clear()
  }
}
