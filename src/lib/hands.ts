// Everything about hands: loads MediaPipe and turns its finger points into
// simple things: pinches, pinch positions and fingertips.

import { FilesetResolver, HandLandmarker } from '@mediapipe/tasks-vision'
import { FIST_CURL } from './config'

export type Point = { x: number; y: number }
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

/** Landmark indices of the five fingertips: thumb, index, middle, ring, little. */
export const FINGERTIPS = [4, 8, 12, 16, 20]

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
 * How closed a pinch is: thumb-index distance divided by hand size, so it
 * behaves the same near and far from the camera. Below ~0.25 the fingers touch.
 */
export function pinchAmount(hand: Point[]): number {
  return distance(hand[THUMB_TIP], hand[INDEX_TIP]) / distance(hand[WRIST], hand[MIDDLE_KNUCKLE])
}

/** For index, middle, ring and little finger: [knuckle, tip] landmark indices. */
const FINGERS = [
  [5, 8],
  [9, 12],
  [13, 16],
  [17, 20],
]

/**
 * A fist: all four fingers folded into the palm, so each fingertip sits about
 * as close to the wrist as its own knuckle. In a pinch the index finger still
 * reaches forward, well past its knuckle, so the two are not confused.
 */
export function isFist(hand: Point[]): boolean {
  return FINGERS.every(
    ([knuckle, tip]) => distance(hand[tip], hand[WRIST]) < FIST_CURL * distance(hand[knuckle], hand[WRIST]),
  )
}

/** Where a pinch is: halfway between thumb tip and index tip. */
export function pinchPoint(hand: Point[]): Point {
  return {
    x: (hand[THUMB_TIP].x + hand[INDEX_TIP].x) / 2,
    y: (hand[THUMB_TIP].y + hand[INDEX_TIP].y) / 2,
  }
}

/** Translates MediaPipe's handedness label into the user's actual hand. */
export function handSide(label: string | undefined): HandSide {
  const labelledLeft = label === 'Left'
  return labelledLeft !== LABELS_ARE_SWAPPED ? 'left' : 'right'
}
