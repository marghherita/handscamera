// Everything you might want to tweak lives here.

/** Pinch amount (thumb-index distance / hand size) below which fingers count as touching. */
export const PINCH_CLOSED = 0.25
/** Pinch amount above which fingers count as apart again. */
export const PINCH_OPEN = 0.4
/** A string is dropped this long after the two-hand pinch is lost (tracking can flicker). */
export const RELEASE_GRACE_MS = 180

/**
 * A finger counts as curled into the palm when its tip is closer to the wrist
 * than this many times the distance of its knuckle. A fist = all four curled.
 */
export const FIST_CURL = 1.1
/** Both fists must be held this long before the strings break, so a passing fist does nothing. */
export const FIST_HOLD_MS = 250
/** When all strings break they are strummed low to high, this far apart. */
export const BREAK_STRUM_MS = 45
/** How long a broken string takes to dissolve. */
export const BREAK_FADE_MS = 800

/** Strings shorter than this (CSS pixels) are treated as accidents and discarded. */
export const MIN_STRING_LENGTH = 70
/** When there are more strings than this, the oldest one disappears. */
export const MAX_STRINGS = 16
/** A new string cannot be plucked for this long, so letting go of it does not play it. */
export const NEW_STRING_QUIET_MS = 400
/** Minimum time between two plucks of the same string, whoever plucks it. */
export const PLUCK_COOLDOWN_MS = 150
/**
 * After a hand plucks a string, that same hand cannot pluck it again for this
 * long. One sweep of the hand drags five fingertips across the string: without
 * this it would fire a burst of five notes instead of one.
 */
export const SAME_HAND_LOCKOUT_MS = 650
/** A fingertip must move at least this far (CSS pixels) in one video frame to pluck. */
export const MIN_PLUCK_MOVE = 3

/**
 * Pitch: frequency (Hz) = PITCH_CONSTANT / string length (CSS pixels), then
 * snapped to the nearest note of SCALE. With 70400, an 80 px string is near
 * 880 Hz (A5) and a 640 px string near 110 Hz (A2).
 */
export const PITCH_CONSTANT = 70400
export const MIN_FREQUENCY = 110
export const MAX_FREQUENCY = 1047

/**
 * The notes strings are allowed to play, as semitones above C. This is the
 * major pentatonic scale (C D E G A): any combination of its notes sounds
 * pleasant together, so the harp cannot play a wrong chord.
 */
export const SCALE = [0, 2, 4, 7, 9]

/** With a song loaded and focus on, a string that was just played takes this long to fade away. */
export const FOCUS_FADE_MS = 650
/**
 * After a note is played, the following string takes this long to light up.
 * Until it is fully lit it cannot be played, so a hand that is still sweeping
 * past does not set it off by accident.
 */
export const GUIDE_ARM_MS = 280
/** How visible the string after the next one is, as a faint preview. 0 hides it. */
export const FOCUS_PREVIEW_ALPHA = 0.22

/** Overall loudness, 0 to 1. */
export const MASTER_VOLUME = 0.4
/** How much the webcam image is darkened so the strings stand out, 0 to 1. */
export const VIDEO_DIM = 0.35
