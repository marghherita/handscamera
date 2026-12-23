// The shared visual language: a "tracking overlay" look.
// Hairlines, small squares (some solid, some hollow), tiny numbers, and two
// accent colors used sparingly.

export const WHITE = '#ffffff'
export const BLACK = '#0a0a0a'
export const CYAN = '#35d6e6'
export const RED = '#ff3b30'

export const LABEL_FONT = '500 10px "DIN Condensed", "Roboto Condensed", "Arial Narrow", ui-monospace, monospace'

export const withAlpha = (alpha: number) => `rgba(255, 255, 255, ${alpha})`

/** A small square centered on a point. `fill` null = hollow. */
export function drawSquare(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  size: number,
  fill: string | null,
  stroke: string | null = WHITE,
) {
  const half = size / 2
  // Snapping to whole pixels keeps the edges crisp.
  const left = Math.round(x - half) + 0.5
  const top = Math.round(y - half) + 0.5
  if (fill) {
    ctx.fillStyle = fill
    ctx.fillRect(left, top, size, size)
  }
  if (stroke) {
    ctx.strokeStyle = stroke
    ctx.lineWidth = 1
    ctx.strokeRect(left, top, size, size)
  }
}

/** A small solid tag with dark text, centered on a point: used to flag the string to play next. */
export function drawTag(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, color: string) {
  ctx.font = LABEL_FONT
  const width = Math.ceil(ctx.measureText(text).width) + 10
  const left = Math.round(x - width / 2)
  const top = Math.round(y - 8)
  ctx.fillStyle = color
  ctx.fillRect(left, top, width, 16)
  ctx.textBaseline = 'middle'
  ctx.textAlign = 'center'
  ctx.fillStyle = BLACK
  ctx.fillText(text, left + width / 2, top + 8.5)
}

/** A tiny label next to a point. */
export function drawLabel(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, color = WHITE) {
  ctx.font = LABEL_FONT
  ctx.textBaseline = 'middle'
  ctx.textAlign = 'left'
  ctx.fillStyle = color
  ctx.fillText(text, Math.round(x), Math.round(y))
}
