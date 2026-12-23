// Tutto quello che riguarda le mani: carica MediaPipe, legge i punti delle
// dita, e li traduce in due cose semplici: una cornice e un pizzico.

import { FilesetResolver, HandLandmarker } from '@mediapipe/tasks-vision'

export type Punto = { x: number; y: number }
/** I quattro angoli della cornice, in ordine: alto-sx, alto-dx, basso-dx, basso-sx. */
export type Cornice = [Punto, Punto, Punto, Punto]

const VERSIONE = '1.5.0'
const WASM = `https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@${VERSIONE}/wasm`
const MODELLO =
  'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task'

// MediaPipe dà 21 punti per mano. A noi ne servono pochi.
const POLSO = 0
const POLLICE = 4
const INDICE = 8
const MEDIO = 12
const NOCCA_MEDIO = 9

export async function caricaMani(): Promise<HandLandmarker> {
  const files = await FilesetResolver.forVisionTasks(WASM)
  return HandLandmarker.createFromOptions(files, {
    baseOptions: { modelAssetPath: MODELLO, delegate: 'GPU' },
    runningMode: 'VIDEO',
    numHands: 2,
  })
}

const distanza = (a: Punto, b: Punto) => Math.hypot(a.x - b.x, a.y - b.y)

/**
 * Con due mani visibili, la cornice ha per angoli le punte di pollice e indice
 * di ciascuna mano. I 4 punti vengono messi in ordine girando in senso orario
 * attorno al loro centro, partendo da quello in alto a sinistra.
 */
export function cornice(mani: Punto[][]): Cornice | null {
  if (mani.length < 2) return null
  const punti = [mani[0][POLLICE], mani[0][INDICE], mani[1][POLLICE], mani[1][INDICE]]
  const cx = (punti[0].x + punti[1].x + punti[2].x + punti[3].x) / 4
  const cy = (punti[0].y + punti[1].y + punti[2].y + punti[3].y) / 4
  const giro = [...punti].sort(
    (a, b) => Math.atan2(a.y - cy, a.x - cx) - Math.atan2(b.y - cy, b.x - cx),
  )
  let primo = 0
  for (let i = 1; i < 4; i++) {
    if (giro[i].x + giro[i].y < giro[primo].x + giro[primo].y) primo = i
  }
  return [0, 1, 2, 3].map((i) => giro[(primo + i) % 4]) as Cornice
}

/**
 * Quanto è "chiuso" il pizzico di una mano: distanza pollice-indice divisa per
 * la grandezza della mano, così funziona uguale da vicino e da lontano.
 * Sotto 0.25 circa le dita si toccano.
 */
export function pizzico(mano: Punto[]): number {
  return distanza(mano[POLLICE], mano[INDICE]) / distanza(mano[POLSO], mano[NOCCA_MEDIO])
}

/** Come pizzico(), ma tra pollice e medio: è il gesto dello scatto. */
export function pizzicoMedio(mano: Punto[]): number {
  return distanza(mano[POLLICE], mano[MEDIO]) / distanza(mano[POLSO], mano[NOCCA_MEDIO])
}

/**
 * Quale dito sta toccando il pollice? Quando il pollice tocca il medio anche
 * l'indice è lì vicino, quindi vince il dito più vicino al pollice.
 */
export function tocco(mano: Punto[]): 'indice' | 'medio' | null {
  const i = pizzico(mano)
  const m = pizzicoMedio(mano)
  if (Math.min(i, m) > 0.25) return null
  return m < i ? 'medio' : 'indice'
}
