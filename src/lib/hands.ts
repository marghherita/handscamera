// Everything about hands: loads MediaPipe and turns its finger points into
// two simple things: a frame and a pinch.

import { FilesetResolver, HandLandmarker } from '@mediapipe/tasks-vision'

export type Point = { x: number; y: number }
/** The four frame corners, in order: top-left, top-right, bottom-right, bottom-left. */
export type Quad = [Point, Point, Point, Point]
export type HandSide = 'left' | 'right'

const MEDIAPIPE_VERSION = '1.5.0'
const WASM_URL = `https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@${MEDIAPIPE_VERSION}/wasm`
const MODEL_URL =
  'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task'

// MediaPipe returns 21 landmarks per hand. We only need a few.
const WRIST = 0
const THUMB_TIP = 4
const INDEX_TIP = 8
const MIDDLE_KNUCKLE = 9

/**
 * MediaPipe labels hands "Left"/"Right" assuming the image is already mirrored.
 * We feed it the un-mirrored video, so the labels come out swapped: your right
 * hand is reported as "Left". If left and right feel swapped in practice, set
 * this to false.
 */
const LABELS_ARE_SWAPPED = true

export async function loadHandTracker(): Promise<HandLandmarker> {
  const files = await FilesetResolver.forVisionTasks(WASM_URL)
  return HandLandmarker.createFromOptions(files, {
    baseOptions: { modelAssetPath: MODEL_URL, delegate: 'GPU' },
    runningMode: 'VIDEO',
    numHands: 2,
  })
}

const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y)

/**
 * With two hands visible, the frame corners are the thumb and index tips of
 * each hand. The four points are sorted clockwise around their center,
 * starting from the top-left one.
 */
export function frameFromHands(hands: Point[][]): Quad | null {
  if (hands.length < 2) return null
  const points = [hands[0][THUMB_TIP], hands[0][INDEX_TIP], hands[1][THUMB_TIP], hands[1][INDEX_TIP]]
  const centerX = (points[0].x + points[1].x + points[2].x + points[3].x) / 4
  const centerY = (points[0].y + points[1].y + points[2].y + points[3].y) / 4
  const clockwise = [...points].sort(
    (a, b) => Math.atan2(a.y - centerY, a.x - centerX) - Math.atan2(b.y - centerY, b.x - centerX),
  )
  let first = 0
  for (let i = 1; i < 4; i++) {
    if (clockwise[i].x + clockwise[i].y < clockwise[first].x + clockwise[first].y) first = i
  }
  return [0, 1, 2, 3].map((i) => clockwise[(first + i) % 4]) as Quad
}

/**
 * How closed a pinch is: thumb-index distance divided by hand size, so it
 * behaves the same near and far from the camera. Below ~0.25 the fingers touch.
 */
export function pinchAmount(hand: Point[]): number {
  return distance(hand[THUMB_TIP], hand[INDEX_TIP]) / distance(hand[WRIST], hand[MIDDLE_KNUCKLE])
}

/** Translates MediaPipe's handedness label into the user's actual hand. */
export function handSide(label: string | undefined): HandSide {
  const labelledLeft = label === 'Left'
  return labelledLeft !== LABELS_ARE_SWAPPED ? 'left' : 'right'
}
