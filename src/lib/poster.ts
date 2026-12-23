// La grafica che va sopra a ogni foglio: margini di carta, titoli, segni da
// tipografia. Viene disegnata una volta sola su un canvas trasparente, quando
// il foglio nasce; lo shader poi la appoggia sopra alla stampa.
//
// Ci sono quattro impaginazioni, che si alternano. I testi sono qui sotto:
// cambiali liberamente.

const CARTA = '#f1ece2'
const NERO = '#121214'
const ROSSO = '#e8402a'
const BLU = '#1f3dd6'
// l'inchiostro "di accento" di ogni effetto: lettere, punti, linee, sovrastampa
const ACCENTI = [NERO, ROSSO, BLU, ROSSO]

const MONO = 'ui-monospace, "Cascadia Mono", "SF Mono", Consolas, monospace'
const GROSSO = '"Helvetica Neue", "Arial Black", Arial, sans-serif'

export const TESTI = {
  prova: 'PROVA DI STAMPA',
  titolo: ['TENERE', 'CON DUE MANI'],
  lato: 'NON PIEGARE',
  testata: 'QUELLO CHE RESTA',
  bollino: ['lato', 'A'],
}

const due = (n: number) => String(n).padStart(2, '0')

/** Scrive un testo riducendo il carattere finché non entra nella larghezza data. */
function scrivi(
  ctx: CanvasRenderingContext2D,
  testo: string,
  x: number,
  y: number,
  largMax: number,
  corpo: number,
  famiglia: string,
  peso = 700,
) {
  let c = corpo
  ctx.font = `${peso} ${c}px ${famiglia}`
  while (ctx.measureText(testo).width > largMax && c > 6) {
    c -= 1
    ctx.font = `${peso} ${c}px ${famiglia}`
  }
  ctx.fillText(testo, x, y)
  return c
}

/** Il margine di carta attorno alla stampa: alto, destro, basso, sinistro. */
function margini(ctx: CanvasRenderingContext2D, l: number, a: number, m: [number, number, number, number]) {
  const [su, dx, giu, sx] = m
  ctx.fillStyle = CARTA
  ctx.fillRect(0, 0, l, su)
  ctx.fillRect(0, a - giu, l, giu)
  ctx.fillRect(0, 0, sx, a)
  ctx.fillRect(l - dx, 0, dx, a)
}

/** Il crocino di registro: il segno che i tipografi usano per allineare i colori. */
function crocino(ctx: CanvasRenderingContext2D, x: number, y: number, r: number) {
  ctx.beginPath()
  ctx.arc(x, y, r * 0.55, 0, Math.PI * 2)
  ctx.moveTo(x - r, y)
  ctx.lineTo(x + r, y)
  ctx.moveTo(x, y - r)
  ctx.lineTo(x, y + r)
  ctx.stroke()
}

/**
 * numero: quanti fogli sono stati fatti finora (decide impaginazione e "N.")
 * larghezza, altezza: misure del foglio in pixel dello schermo
 * effetto: quale stampa c'è sotto (decide il colore di accento)
 */
export function creaPoster(numero: number, larghezza: number, altezza: number, effetto: number) {
  // disegno al doppio della misura, così il testo resta nitido
  const scala = Math.min(2, 1600 / Math.max(larghezza, altezza))
  const l = Math.round(larghezza * scala)
  const a = Math.round(altezza * scala)
  const canvas = document.createElement('canvas')
  canvas.width = l
  canvas.height = a
  const ctx = canvas.getContext('2d')!
  const accento = ACCENTI[effetto] ?? NERO
  const corto = Math.min(l, a)
  const m = Math.max(8, corto * 0.04) // margine base
  const data = new Date().toLocaleDateString('it-IT')
  ctx.textBaseline = 'middle'

  switch ((numero - 1) % 4) {
    case 0: {
      // 1. PROVA DI STAMPA — margine largo in basso, come una foto istantanea
      const piede = Math.max(m * 2.4, a * 0.15)
      margini(ctx, l, a, [m, m, piede, m])
      const y = a - piede / 2
      ctx.fillStyle = NERO
      ctx.textAlign = 'left'
      const corpo = scrivi(ctx, TESTI.prova, m, y, l * 0.6, piede * 0.3, MONO, 600)
      ctx.textAlign = 'right'
      scrivi(ctx, `N. ${due(numero)}`, l - m, y, l * 0.25, corpo, MONO, 600)
      break
    }
    case 1: {
      // 2. TITOLO GRANDE — fascia di colore in basso con il titolo sopra
      margini(ctx, l, a, [m, m, m, m])
      const fascia = a * 0.3
      const yFascia = a - m - fascia
      ctx.fillStyle = accento
      ctx.fillRect(m, yFascia, l - m * 2, fascia)
      ctx.fillStyle = CARTA
      ctx.textAlign = 'left'
      const riga = fascia * 0.4
      const largMax = l - m * 4
      scrivi(ctx, TESTI.titolo[0], m * 2, yFascia + fascia * 0.3, largMax, riga, GROSSO, 900)
      scrivi(ctx, TESTI.titolo[1], m * 2, yFascia + fascia * 0.71, largMax, riga, GROSSO, 900)
      // cartellino in alto a sinistra
      const etichettaA = Math.max(14, corto * 0.07)
      ctx.fillStyle = CARTA
      ctx.fillRect(m, m, l * 0.42, etichettaA)
      ctx.fillStyle = NERO
      scrivi(ctx, `MANI STAMPA / ${due(numero)}`, m * 1.3, m + etichettaA / 2, l * 0.4, etichettaA * 0.5, MONO, 600)
      break
    }
    case 2: {
      // 3. FOGLIO DI TIPOGRAFIA — crocini agli angoli, scritta in verticale a destra
      const lato = Math.max(m * 2.2, l * 0.11)
      margini(ctx, l, a, [m, lato, m, m])
      ctx.strokeStyle = NERO
      ctx.lineWidth = Math.max(1.5, corto * 0.004)
      const r = Math.max(6, corto * 0.03)
      const d = m + r * 2
      crocino(ctx, d, d, r)
      crocino(ctx, l - lato - r * 2, d, r)
      crocino(ctx, d, a - d, r)
      crocino(ctx, l - lato - r * 2, a - d, r)
      // barra dei colori in fondo al margine destro
      const q = lato * 0.34
      const x = l - lato / 2 - q / 2
      ;[NERO, ROSSO, BLU].forEach((colore, i) => {
        ctx.fillStyle = colore
        ctx.fillRect(x, a - m - q * (i + 1) - i * q * 0.25, q, q)
      })
      // scritta verticale
      ctx.save()
      ctx.translate(l - lato / 2, m * 1.5)
      ctx.rotate(Math.PI / 2)
      ctx.fillStyle = NERO
      ctx.textAlign = 'left'
      scrivi(ctx, `${TESTI.lato} — FOGLIO ${due(numero)} — ${data}`, 0, 0, a - m * 3 - q * 4, lato * 0.3, MONO, 600)
      ctx.restore()
      break
    }
    default: {
      // 4. TESTATA — fascia di carta in alto con il titolo, bollino colorato in basso
      const testa = Math.max(m * 2.6, a * 0.2)
      margini(ctx, l, a, [testa, m, m, m])
      ctx.fillStyle = NERO
      ctx.textAlign = 'left'
      scrivi(ctx, TESTI.testata, m, testa * 0.52, l - m * 2, testa * 0.62, GROSSO, 900)
      // filetto sotto la testata
      ctx.fillRect(m, testa - Math.max(2, corto * 0.006), l - m * 2, Math.max(2, corto * 0.006))
      // bollino
      const r = corto * 0.11
      const cx = l - m - r * 1.4
      const cy = a - m - r * 1.4
      ctx.fillStyle = accento
      ctx.beginPath()
      ctx.arc(cx, cy, r, 0, Math.PI * 2)
      ctx.fill()
      ctx.fillStyle = CARTA
      ctx.textAlign = 'center'
      scrivi(ctx, TESTI.bollino[0], cx, cy - r * 0.36, r * 1.4, r * 0.34, MONO, 600)
      scrivi(ctx, TESTI.bollino[1], cx, cy + r * 0.22, r * 1.4, r * 0.8, GROSSO, 900)
      break
    }
  }

  return canvas
}
