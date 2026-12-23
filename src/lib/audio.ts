// The sound of a plucked string, synthesized from scratch with the
// Karplus-Strong method: start with a burst of noise the length of one
// vibration, then keep replaying it while averaging neighbouring samples.
// The averaging removes high frequencies a little on every pass, exactly like
// a real string losing its brightness as it rings out.

import { MASTER_VOLUME } from './config'

const RING_SECONDS = 3.5
/** Closer to 1 = the note rings longer. */
const DAMPING = 0.996

export class StringSynth {
  private context: AudioContext | null = null
  private output: GainNode | null = null

  /** Browsers only allow sound after a click or key press, so this is called from one. */
  enable() {
    if (!this.context) {
      const context = new AudioContext()
      const master = context.createGain()
      master.gain.value = MASTER_VOLUME
      master.connect(context.destination)

      // A soft echo, to give the notes some air.
      const delay = context.createDelay()
      delay.delayTime.value = 0.19
      const feedback = context.createGain()
      feedback.gain.value = 0.3
      const echoLevel = context.createGain()
      echoLevel.gain.value = 0.22
      master.connect(delay)
      delay.connect(feedback)
      feedback.connect(delay)
      delay.connect(echoLevel)
      echoLevel.connect(context.destination)

      this.context = context
      this.output = master
    }
    void this.context.resume()
  }

  get isEnabled() {
    return this.context?.state === 'running'
  }

  /** Builds the full recording of one note. Done once per string, when it is created. */
  createNote(frequency: number): AudioBuffer | null {
    const context = this.context
    if (!context) return null
    const sampleRate = context.sampleRate
    const period = Math.max(2, Math.round(sampleRate / frequency))
    const buffer = context.createBuffer(1, Math.round(sampleRate * RING_SECONDS), sampleRate)
    const samples = buffer.getChannelData(0)

    // The initial "pluck": noise, smoothed once so it is less harsh.
    const ring = new Float32Array(period)
    let previous = 0
    for (let i = 0; i < period; i++) {
      const noise = Math.random() * 2 - 1
      ring[i] = (noise + previous) / 2
      previous = noise
    }

    let position = 0
    for (let i = 0; i < samples.length; i++) {
      const next = (position + 1) % period
      samples[i] = ring[position]
      ring[position] = (ring[position] + ring[next]) * 0.5 * DAMPING
      position = next
    }
    return buffer
  }

  /** Plays a note. strength goes from 0 (barely touched) to 1 (hard flick). */
  play(note: AudioBuffer | null, strength: number) {
    if (!this.context || !this.output || !note) return
    const source = this.context.createBufferSource()
    source.buffer = note
    const level = this.context.createGain()
    level.gain.value = 0.25 + 0.75 * Math.min(1, Math.max(0, strength))
    source.connect(level)
    level.connect(this.output)
    source.start()
  }

  close() {
    void this.context?.close()
    this.context = null
    this.output = null
  }
}
