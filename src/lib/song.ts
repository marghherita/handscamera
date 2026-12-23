// Turns the notes you type into something the harp can follow.
//
// Notes are stored as MIDI numbers: one whole number per piano key, where
// 60 is middle C and each step of 1 is a semitone. It makes "which note is
// nearest" and "an octave up" simple arithmetic.

import { MAX_FREQUENCY, MIN_FREQUENCY } from './config'

export type Song = {
  /** The notes to play, in order, as MIDI numbers. */
  sequence: number[]
  /** Each different note once, lowest first: the strings the song needs. */
  distinct: number[]
  /** Words that could not be read as notes. */
  unknown: string[]
  /** How many notes were moved by whole octaves to fit the harp's range. */
  shifted: number
}

const NOTE_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B']

/** Semitones above C, for English (C D E) and Italian (Do Re Mi) names. */
const SEMITONES: Record<string, number> = {
  c: 0, d: 2, e: 4, f: 5, g: 7, a: 9, b: 11,
  do: 0, re: 2, mi: 4, fa: 5, sol: 7, la: 9, si: 11,
}

const NOTE_PATTERN = /^(do|re|mi|fa|sol|la|si|[a-g])([#♯b♭]?)(\d)?$/i
const DEFAULT_OCTAVE = 4

export const midiToFrequency = (midi: number) => 440 * 2 ** ((midi - 69) / 12)
export const frequencyToMidi = (frequency: number) => 69 + 12 * Math.log2(frequency / 440)

/** "A3", "C#5"... */
export function midiToName(midi: number) {
  return `${NOTE_NAMES[((midi % 12) + 12) % 12]}${Math.floor(midi / 12) - 1}`
}

/** The lowest and highest notes the harp can play. */
const LOWEST = Math.ceil(frequencyToMidi(MIN_FREQUENCY) - 0.01)
const HIGHEST = Math.floor(frequencyToMidi(MAX_FREQUENCY) + 0.01)

/**
 * Reads text such as "E4 G4 A4, F#4" or "Mi Sol La". Notes can be separated
 * by spaces, commas, bars or new lines. Without an octave number, 4 is assumed.
 */
export function parseSong(text: string): Song {
  const sequence: number[] = []
  const unknown: string[] = []
  let shifted = 0

  for (const word of text.split(/[\s,;|>–-]+/).filter(Boolean)) {
    const match = NOTE_PATTERN.exec(word)
    if (!match) {
      unknown.push(word)
      continue
    }
    const [, name, accidental, octave] = match
    let midi = SEMITONES[name.toLowerCase()] + 12 * ((octave ? Number(octave) : DEFAULT_OCTAVE) + 1)
    if (accidental === '#' || accidental === '♯') midi += 1
    if (accidental === 'b' || accidental === '♭') midi -= 1

    // Notes the harp cannot reach are moved by whole octaves until they fit.
    const original = midi
    while (midi < LOWEST) midi += 12
    while (midi > HIGHEST) midi -= 12
    if (midi !== original) shifted++
    sequence.push(midi)
  }

  const distinct = [...new Set(sequence)].sort((a, b) => a - b)
  return { sequence, distinct, unknown, shifted }
}
