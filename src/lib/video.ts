// Draws the webcam on a 2D canvas: mirrored like a selfie, covering the whole
// window, and slightly darkened so the glowing strings stand out.

import { VIDEO_DIM } from './config'

export type VideoFit = {
  /** Size of the video on screen and where it starts, in CSS pixels. */
  width: number
  height: number
  x: number
  y: number
}

/** How the video sits in the window: it covers it fully, cropping the overflow. */
export function fitVideo(video: HTMLVideoElement, windowWidth: number, windowHeight: number): VideoFit {
  const scale = Math.max(windowWidth / video.videoWidth, windowHeight / video.videoHeight)
  const width = video.videoWidth * scale
  const height = video.videoHeight * scale
  return { width, height, x: (windowWidth - width) / 2, y: (windowHeight - height) / 2 }
}

/** Resizes the canvas to the window (sharp on high-density screens) and returns a context in CSS pixels. */
export function prepareCanvas(canvas: HTMLCanvasElement): CanvasRenderingContext2D {
  const pixelRatio = Math.min(window.devicePixelRatio || 1, 2)
  const width = Math.round(canvas.clientWidth * pixelRatio)
  const height = Math.round(canvas.clientHeight * pixelRatio)
  if (canvas.width !== width || canvas.height !== height) {
    canvas.width = width
    canvas.height = height
  }
  const ctx = canvas.getContext('2d')!
  ctx.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0)
  return ctx
}

export function drawVideo(ctx: CanvasRenderingContext2D, video: HTMLVideoElement, fit: VideoFit) {
  ctx.save()
  ctx.globalCompositeOperation = 'source-over'
  // Mirror horizontally: flip the x axis around the video's own center.
  ctx.translate(fit.x + fit.width, fit.y)
  ctx.scale(-1, 1)
  ctx.drawImage(video, 0, 0, fit.width, fit.height)
  ctx.restore()

  ctx.fillStyle = `rgba(0, 0, 0, ${VIDEO_DIM})`
  ctx.fillRect(0, 0, ctx.canvas.clientWidth, ctx.canvas.clientHeight)
}
