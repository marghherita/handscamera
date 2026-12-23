// Builds a strip of characters, lightest to heaviest, drawn on a canvas.
// The shader uses it like a stamp: for each cell it picks the character that
// matches how bright the image is at that spot.

export const GLYPHS = ' .:-=+*#%@'

export function createGlyphAtlas(): HTMLCanvasElement {
  const glyphWidth = 44
  const glyphHeight = 68
  const canvas = document.createElement('canvas')
  canvas.width = glyphWidth * GLYPHS.length
  canvas.height = glyphHeight
  const ctx = canvas.getContext('2d')!
  ctx.fillStyle = '#000'
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  ctx.fillStyle = '#fff'
  ctx.font = `600 ${Math.round(glyphHeight * 0.82)}px ui-monospace, "Cascadia Mono", Consolas, monospace`
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  for (let i = 0; i < GLYPHS.length; i++) {
    ctx.fillText(GLYPHS[i], i * glyphWidth + glyphWidth / 2, glyphHeight / 2 + 2, glyphWidth - 6)
  }
  return canvas
}
