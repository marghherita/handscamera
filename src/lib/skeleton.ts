// Draws the hand tracking overlay: the 21 points MediaPipe finds on each hand
// joined by hairlines, with small square markers, tiny numbers and a box
// around each hand.

import { HandLandmarker } from '@mediapipe/tasks-vision'
import { PINCH_CLOSED } from './config'
import { isFist, pinchAmount, type HandSide, type Point } from './hands'
import { BLACK, CYAN, drawLabel, drawSquare, RED, WHITE, withAlpha } from './style'

const WRIST = 0
const THUMB_TIP = 4
const INDEX_TIP = 8
/** Landmarks 4, 8, 12, 16 and 20 are the fingertips. */
const isFingertip = (index: number) => index > 0 && index % 4 === 0

/** The number shown next to a point: its screen position, steadied so it does not flicker. */
const readout = (point: Point) => String(Math.round((point.x + point.y) / 2) * 2).padStart(4, '0')

/** Draws onto an already prepared context (CSS pixel coordinates). */
export function drawSkeleton(ctx: CanvasRenderingContext2D, hands: Point[][], sides: HandSide[]) {
  ctx.save()
  ctx.globalCompositeOperation = 'source-over'
  ctx.lineCap = 'butt'

  hands.forEach((hand, handIndex) => {
    const pinch = pinchAmount(hand)
    const fist = isFist(hand)
    const pinching = pinch < PINCH_CLOSED && !fist

    // Bones: MediaPipe already knows which points to join.
    ctx.strokeStyle = withAlpha(0.7)
    ctx.lineWidth = 0.75
    ctx.beginPath()
    for (const { start, end } of HandLandmarker.HAND_CONNECTIONS) {
      ctx.moveTo(hand[start].x, hand[start].y)
      ctx.lineTo(hand[end].x, hand[end].y)
    }
    ctx.stroke()

    // A box around the whole hand, with a short status line above it.
    const xs = hand.map((point) => point.x)
    const ys = hand.map((point) => point.y)
    const left = Math.round(Math.min(...xs) - 12) + 0.5
    const top = Math.round(Math.min(...ys) - 12) + 0.5
    const width = Math.round(Math.max(...xs) - Math.min(...xs) + 24)
    const height = Math.round(Math.max(...ys) - Math.min(...ys) + 24)
    ctx.strokeStyle = withAlpha(fist ? 0.9 : 0.35)
    ctx.lineWidth = 1
    ctx.strokeRect(left, top, width, height)
    const status = fist ? 'FIST' : pinching ? 'PINCH' : 'OPEN'
    drawLabel(
      ctx,
      `${sides[handIndex] === 'left' ? 'L' : 'R'}  ${status}  ${pinch.toFixed(2)}`,
      left,
      top - 8,
      fist || pinching ? RED : withAlpha(0.8),
    )

    // Markers. Knuckles and joints alternate solid black and hollow squares;
    // fingertips are larger and carry a number. The two pinching fingertips
    // turn red when they touch, and the wrist is the one cyan point.
    hand.forEach((point, index) => {
      if (index === WRIST) {
        drawSquare(ctx, point.x, point.y, 7, CYAN, null)
        drawLabel(ctx, readout(point), point.x + 8, point.y, CYAN)
      } else if (isFingertip(index)) {
        const touching = pinching && (index === THUMB_TIP || index === INDEX_TIP)
        drawSquare(ctx, point.x, point.y, 7, touching ? RED : WHITE, touching ? RED : WHITE)
        drawLabel(ctx, readout(point), point.x + 8, point.y - 1, touching ? RED : WHITE)
      } else {
        drawSquare(ctx, point.x, point.y, 4, index % 2 === 0 ? BLACK : null, WHITE)
      }
    })
  })

  ctx.restore()
}
