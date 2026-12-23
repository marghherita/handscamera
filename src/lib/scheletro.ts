// Disegna lo "scheletro" delle mani: i 21 punti che MediaPipe trova su ogni
// mano, uniti da linee sottili. Sta su un canvas trasparente sopra a tutto.

import { HandLandmarker } from '@mediapipe/tasks-vision'
import type { Punto } from './mani'

const BIANCO = '#f5f2ea'

export function disegnaScheletro(canvas: HTMLCanvasElement, mani: Punto[][]) {
  const densita = Math.min(window.devicePixelRatio || 1, 2)
  const l = Math.round(canvas.clientWidth * densita)
  const a = Math.round(canvas.clientHeight * densita)
  if (canvas.width !== l || canvas.height !== a) {
    canvas.width = l
    canvas.height = a
  }
  const ctx = canvas.getContext('2d')!
  ctx.setTransform(densita, 0, 0, densita, 0, 0)
  ctx.clearRect(0, 0, canvas.clientWidth, canvas.clientHeight)

  ctx.strokeStyle = BIANCO
  ctx.fillStyle = BIANCO
  ctx.lineWidth = 1.25
  ctx.lineCap = 'round'

  for (const mano of mani) {
    // le linee: MediaPipe sa già quali punti vanno uniti (ossa delle dita e palmo)
    ctx.beginPath()
    for (const { start, end } of HandLandmarker.HAND_CONNECTIONS) {
      ctx.moveTo(mano[start].x, mano[start].y)
      ctx.lineTo(mano[end].x, mano[end].y)
    }
    ctx.stroke()

    // i punti: le punte delle dita (4, 8, 12, 16, 20) un po' più grandi
    mano.forEach((p, i) => {
      ctx.beginPath()
      ctx.arc(p.x, p.y, i % 4 === 0 && i > 0 ? 3.5 : 2.2, 0, Math.PI * 2)
      ctx.fill()
    })
  }
}
