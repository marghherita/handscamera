// Prepara una striscia di caratteri (dal più leggero al più pesante) disegnata
// su un canvas. Lo shader la usa come un timbro: per ogni cella sceglie il
// carattere in base a quanto è scura l'immagine in quel punto.

export const CARATTERI = ' .:-=+*#%@'

export function creaStrisciaGlifi(): HTMLCanvasElement {
  const w = 44
  const h = 68
  const canvas = document.createElement('canvas')
  canvas.width = w * CARATTERI.length
  canvas.height = h
  const ctx = canvas.getContext('2d')!
  ctx.fillStyle = '#000'
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  ctx.fillStyle = '#fff'
  ctx.font = `600 ${Math.round(h * 0.82)}px ui-monospace, "Cascadia Mono", Consolas, monospace`
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  for (let i = 0; i < CARATTERI.length; i++) {
    ctx.fillText(CARATTERI[i], i * w + w / 2, h / 2 + 2, w - 6)
  }
  return canvas
}
