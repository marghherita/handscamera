// Draws the hand "skeleton": the 21 points MediaPipe finds on each hand,
// joined by thin lines. It lives on a transparent canvas above everything.

import { HandLandmarker } from '@mediapipe/tasks-vision'
import type { Point } from './hands'

const COLOR = '#f5f2ea'
const LINE_WIDTH = 1.25
const JOINT_RADIUS = 2.2
const FINGERTIP_RADIUS = 3.5

/** Landmarks 4, 8, 12, 16 and 20 are the fingertips. */
const isFingertip = (index: number) => index > 0 && index % 4 === 0

export function drawSkeleton(canvas: HTMLCanvasElement, hands: Point[][]) {
  const pixelRatio = Math.min(window.devicePixelRatio || 1, 2)
  const width = Math.round(canvas.clientWidth * pixelRatio)
  const height = Math.round(canvas.clientHeight * pixelRatio)
  if (canvas.width !== width || canvas.height !== height) {
    canvas.width = width
    canvas.height = height
  }
  const ctx = canvas.getContext('2d')!
  ctx.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0)
  ctx.clearRect(0, 0, canvas.clientWidth, canvas.clientHeight)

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
}
