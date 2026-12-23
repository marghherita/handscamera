// Everything you might want to tweak lives here.

/** What sits behind the letters inside the frame. Order matches the shader. */
export const BACKGROUNDS = ['black', 'dimmed video'] as const

/** Letter colors. Order matches the shader. */
export const LETTER_COLORS = ['white', 'green', 'video color'] as const

/** The ways the frame can melt. Order matches the shader. */
export const MELT_TYPES = ['drip', 'wax', 'fall', 'puddle'] as const

/** Index of the melt that never leaves the frame (so the draw area is not extended). */
export const PUDDLE_MELT = 3

/** Size of one ASCII cell in CSS pixels: [width, height]. Smaller = denser. */
export const CELL_SIZE: [number, number] = [5, 8]

/** How long a melt takes, in milliseconds. */
export const MELT_DURATION_MS = 5500

/** Pinch amount (thumb-index distance / hand size) below which fingers count as touching. */
export const PINCH_CLOSED = 0.25
/** Pinch amount above which fingers count as apart again. */
export const PINCH_OPEN = 0.4
/** A pinch only counts as a "tap" if it is released within this time. */
export const TAP_MAX_MS = 700

/** How fast the frame corners chase the fingertips (0 = frozen, 1 = no smoothing). */
export const FRAME_SMOOTHING = 0.5
/** How fast the frame fades in and out. */
export const FRAME_FADE = 0.25
