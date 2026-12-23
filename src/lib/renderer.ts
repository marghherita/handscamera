// The renderer: takes the webcam video and the frame, and hands them to the
// shader that paints the result on the canvas.

import { CELL_SIZE, PUDDLE_MELT } from './config'
import { createGlyphAtlas, GLYPHS } from './glyphs'
import type { Point, Quad } from './hands'
import { FRAGMENT_SHADER, VERTEX_SHADER } from './shader'

const MAX_PIXEL_RATIO = 2
/** How far below itself the frame may be stretched so melts can reach the screen bottom. */
const MAX_EXTENT = 12

export type VideoFit = {
  /** Size of the video on screen and where it starts, in CSS pixels. */
  width: number
  height: number
  x: number
  y: number
}

export type FrameOptions = {
  /** The four corners in CSS pixels. */
  quad: Quad
  /** 0 (invisible) to 1 (solid). */
  opacity: number
  /** Index into BACKGROUNDS. */
  background: number
  /** Index into LETTER_COLORS. */
  letterColor: number
  /** 0 (intact) to 1 (fully melted). */
  melt: number
  /** Index into MELT_TYPES. */
  meltType: number
  /** Seconds elapsed, used to make the liquid wobble. */
  time: number
}

/** How the video sits in the window: it covers it fully, cropping the overflow. */
export function fitVideo(video: HTMLVideoElement, windowWidth: number, windowHeight: number): VideoFit {
  const scale = Math.max(windowWidth / video.videoWidth, windowHeight / video.videoHeight)
  const width = video.videoWidth * scale
  const height = video.videoHeight * scale
  return { width, height, x: (windowWidth - width) / 2, y: (windowHeight - height) / 2 }
}

function compileShader(gl: WebGL2RenderingContext, type: number, source: string): WebGLShader {
  const shader = gl.createShader(type)!
  gl.shaderSource(shader, source)
  gl.compileShader(shader)
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    throw new Error('Shader error: ' + gl.getShaderInfoLog(shader))
  }
  return shader
}

function createTexture(gl: WebGL2RenderingContext): WebGLTexture {
  const texture = gl.createTexture()!
  gl.bindTexture(gl.TEXTURE_2D, texture)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
  return texture
}

export class Renderer {
  private gl: WebGL2RenderingContext
  private canvas: HTMLCanvasElement
  private program: WebGLProgram
  private videoTexture: WebGLTexture
  private uniformLocations = new Map<string, WebGLUniformLocation | null>()
  private pixelRatio = 1

  constructor(canvas: HTMLCanvasElement) {
    const gl = canvas.getContext('webgl2', { antialias: false, alpha: false })
    if (!gl) throw new Error('This browser does not support WebGL2.')
    this.gl = gl
    this.canvas = canvas

    const program = gl.createProgram()!
    gl.attachShader(program, compileShader(gl, gl.VERTEX_SHADER, VERTEX_SHADER))
    gl.attachShader(program, compileShader(gl, gl.FRAGMENT_SHADER, FRAGMENT_SHADER))
    gl.linkProgram(program)
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      throw new Error('Program error: ' + gl.getProgramInfoLog(program))
    }
    this.program = program
    gl.useProgram(program)

    // One rectangle covering the whole screen: the shader colors it pixel by pixel.
    const buffer = gl.createBuffer()
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer)
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW)
    const position = gl.getAttribLocation(program, 'a_position')
    gl.enableVertexAttribArray(position)
    gl.vertexAttribPointer(position, 2, gl.FLOAT, false, 0, 0)

    gl.activeTexture(gl.TEXTURE0)
    this.videoTexture = createTexture(gl)
    gl.activeTexture(gl.TEXTURE1)
    createTexture(gl)
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, createGlyphAtlas())

    gl.uniform1i(this.uniform('u_video'), 0)
    gl.uniform1i(this.uniform('u_glyphs'), 1)
    gl.uniform1f(this.uniform('u_glyphCount'), GLYPHS.length)
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA)
  }

  private uniform(name: string) {
    if (!this.uniformLocations.has(name)) {
      this.uniformLocations.set(name, this.gl.getUniformLocation(this.program, name))
    }
    return this.uniformLocations.get(name)!
  }

  /** First pass of every frame: uploads the webcam image and draws it full screen. */
  drawVideo(video: HTMLVideoElement) {
    const { gl, canvas } = this
    const pixelRatio = Math.min(window.devicePixelRatio || 1, MAX_PIXEL_RATIO)
    const width = Math.round(canvas.clientWidth * pixelRatio)
    const height = Math.round(canvas.clientHeight * pixelRatio)
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width
      canvas.height = height
    }
    this.pixelRatio = pixelRatio
    gl.viewport(0, 0, width, height)

    gl.activeTexture(gl.TEXTURE0)
    gl.bindTexture(gl.TEXTURE_2D, this.videoTexture)
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, video)

    const fit = fitVideo(video, canvas.clientWidth, canvas.clientHeight)
    gl.uniform2f(this.uniform('u_resolution'), width, height)
    gl.uniform2f(this.uniform('u_videoSize'), fit.width * pixelRatio, fit.height * pixelRatio)
    gl.uniform2f(this.uniform('u_videoOffset'), fit.x * pixelRatio, fit.y * pixelRatio)
    gl.uniform1f(this.uniform('u_borderWidth'), 1.5 * pixelRatio)

    gl.disable(gl.BLEND)
    gl.uniform1i(this.uniform('u_pass'), 0)
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4)
  }

  /** Second pass: draws the ASCII frame on top of the webcam. */
  drawFrame({ quad, opacity, background, letterColor, melt, meltType, time }: FrameOptions) {
    if (opacity <= 0.001) return
    const { gl, pixelRatio } = this
    const [topLeft, topRight, bottomRight, bottomLeft] = quad
    const sideLength = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y) * pixelRatio
    const width = (sideLength(topLeft, topRight) + sideLength(bottomLeft, bottomRight)) / 2
    const height = (sideLength(topLeft, bottomLeft) + sideLength(topRight, bottomRight)) / 2

    gl.enable(gl.BLEND)
    gl.uniform1i(this.uniform('u_pass'), 1)
    gl.uniform1i(this.uniform('u_background'), background)
    gl.uniform1i(this.uniform('u_letterColor'), letterColor)
    gl.uniform2f(this.uniform('u_topLeft'), topLeft.x * pixelRatio, topLeft.y * pixelRatio)
    gl.uniform2f(this.uniform('u_topRight'), topRight.x * pixelRatio, topRight.y * pixelRatio)
    gl.uniform2f(this.uniform('u_bottomRight'), bottomRight.x * pixelRatio, bottomRight.y * pixelRatio)
    gl.uniform2f(this.uniform('u_bottomLeft'), bottomLeft.x * pixelRatio, bottomLeft.y * pixelRatio)
    gl.uniform2f(this.uniform('u_frameSize'), width, height)
    gl.uniform2f(
      this.uniform('u_grid'),
      Math.max(1, width / (CELL_SIZE[0] * pixelRatio)),
      Math.max(1, height / (CELL_SIZE[1] * pixelRatio)),
    )
    gl.uniform1f(this.uniform('u_opacity'), opacity)
    gl.uniform1f(this.uniform('u_extent'), this.meltExtent(quad, melt, meltType))
    gl.uniform1f(this.uniform('u_melt'), melt)
    gl.uniform1i(this.uniform('u_meltType'), meltType)
    gl.uniform1f(this.uniform('u_time'), time)

    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4)
  }

  /**
   * While melting, the draw area stretches down to the bottom of the screen.
   * Returns how many times the frame must be lengthened to get there.
   * The puddle never leaves the frame, so it needs no extension.
   */
  private meltExtent([topLeft, topRight, bottomRight, bottomLeft]: Quad, melt: number, meltType: number) {
    if (melt <= 0 || meltType === PUDDLE_MELT) return 1
    const screenBottom = this.canvas.clientHeight
    const stretch = (top: Point, bottom: Point) =>
      bottom.y - top.y > 20 ? (screenBottom - top.y) / (bottom.y - top.y) : 1
    return Math.min(MAX_EXTENT, Math.max(1, stretch(topLeft, bottomLeft), stretch(topRight, bottomRight)))
  }
}
