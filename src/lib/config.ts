// Everything you might want to tweak lives here.

/** Pinch amount (thumb-index distance / hand size) below which fingers count as touching. */
export const PINCH_CLOSED = 0.25
/** Pinch amount above which fingers count as apart again. */
export const PINCH_OPEN = 0.4
/** A string is dropped this long after the two-hand pinch is lost (tracking can flicker). */
export const RELEASE_GRACE_MS = 180

/** Strings shorter than this (CSS pixels) are treated as accidents and discarded. */
export const MIN_STRING_LENGTH = 70
/** When there are more strings than this, the oldest one disappears. */
export const MAX_STRINGS = 12
/** A new string cannot be plucked for this long, so letting go of it does not play it. */
export const NEW_STRING_QUIET_MS = 400
/** Minimum time between two plucks of the same string. */
export const PLUCK_COOLDOWN_MS = 120
/** A fingertip must move at least this far (CSS pixels) in one video frame to pluck. */
export const MIN_PLUCK_MOVE = 3

/**
 * Pitch: frequency (Hz) = PITCH_CONSTANT / string length (CSS pixels).
 * With 70400, an 80 px string plays 880 Hz (A5) and an 800 px string 88 Hz (low F).
 */
export const PITCH_CONSTANT = 70400
export const MIN_FREQUENCY = 60
export const MAX_FREQUENCY = 1400

/** Overall loudness, 0 to 1. */
export const MASTER_VOLUME = 0.6
/** How much the webcam image is darkened so the strings stand out, 0 to 1. */
export const VIDEO_DIM = 0.35
