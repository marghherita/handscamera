// Draws the hand "skeleton": the 21 points MediaPipe finds on each hand,
// joined by thin lines.

import { HandLandmarker } from '@mediapipe/tasks-vision'
import type { Point } from './hands'

const COLOR = '#f5f2ea'
const LINE_WIDTH = 1.25
const JOINT_RADIUS = 2.2
const FINGERTIP_RADIUS = 3.5

/** Landmarks 4, 8, 12, 16 and 20 are the fingertips. */
const isFingertip = (index: number) => index > 0 && index % 4 === 0

/** Draws onto an already prepared context (CSS pixel coordinates). */
export function drawSkeleton(ctx: CanvasRenderingContext2D, hands: Point[][]) {
  ctx.save()
  ctx.globalCompositeOperation = 'source-over'
  ctx.globalAlpha = 0.75
  ctx.strokeStyle = COLOR
  ctx.fillStyle = COLOR
  ctx.lineWidth = LINE_WIDTH
  ctx.lineCap = 'round'

  for (const hand of hands) {
    // Lines: MediaPipe already knows which points to join (finger bones and palm).
    ctx.beginPath()
    for (const { start, end } of HandLandmarker.HAND_CONNECTIONS) {
      ctx.moveTo(hand[start].x, hand[start].y)
      ctx.lineTo(hand[end].x, hand[end].y)
    }
    ctx.stroke()

    hand.forEach((point, index) => {
      ctx.beginPath()
      ctx.arc(point.x, point.y, isFingertip(index) ? FINGERTIP_RADIUS : JOINT_RADIUS, 0, Math.PI * 2)
      ctx.fill()
    })
  }
  ctx.restore()
}
