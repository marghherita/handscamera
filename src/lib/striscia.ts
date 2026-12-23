// La striscia da photobooth: mette le foto una sotto l'altra su un foglio di
// carta, con una firma in fondo, e la fa scaricare come immagine PNG.

const CARTA = '#f1ece2'
const NERO = '#121214'
const INCHIOSTRI = [NERO, '#e8402a', '#1f3dd6']

export function componi(foto: HTMLCanvasElement[]): HTMLCanvasElement {
  const margine = 44
  const spazio = 22
  const piede = 96
  const larghezza = 640 + margine * 2
  const altezza =
    margine + foto.reduce((somma, f) => somma + f.height, 0) + spazio * (foto.length - 1) + piede

  const striscia = document.createElement('canvas')
  striscia.width = larghezza
  striscia.height = altezza
  const ctx = striscia.getContext('2d')!
  ctx.fillStyle = CARTA
  ctx.fillRect(0, 0, larghezza, altezza)

  let y = margine
  for (const f of foto) {
    ctx.drawImage(f, margine, y)
    y += f.height + spazio
  }

  // firma: nome a sinistra, data a destra, i tre inchiostri in mezzo
  const base = altezza - piede / 2 + 4
  ctx.fillStyle = NERO
  ctx.font = '600 20px ui-monospace, "Cascadia Mono", "SF Mono", Consolas, monospace'
  ctx.textBaseline = 'middle'
  ctx.textAlign = 'left'
  ctx.fillText('MANI STAMPA', margine, base)
  ctx.textAlign = 'right'
  ctx.fillText(new Date().toLocaleDateString('it-IT'), larghezza - margine, base)
  INCHIOSTRI.forEach((colore, i) => {
    ctx.fillStyle = colore
    ctx.fillRect(larghezza / 2 - 27 + i * 20, base - 7, 14, 14)
  })

  return striscia
}

export function scarica(striscia: HTMLCanvasElement) {
  striscia.toBlob((blob) => {
    if (!blob) return
    const link = document.createElement('a')
    link.href = URL.createObjectURL(blob)
    link.download = `mani-stampa-${Date.now()}.png`
    link.click()
    setTimeout(() => URL.revokeObjectURL(link.href), 5000)
  }, 'image/png')
}
