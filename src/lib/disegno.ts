// Il "pittore": prende il video della webcam e la cornice, e li passa allo
// shader che disegna il risultato sul canvas.

import { CARATTERI, creaStrisciaGlifi } from './glifi'
import type { Cornice } from './mani'
import { FRAMMENTO, VERTICE } from './shader'
import { CELLA } from './varianti'

function compila(gl: WebGL2RenderingContext, tipo: number, codice: string): WebGLShader {
  const shader = gl.createShader(tipo)!
  gl.shaderSource(shader, codice)
  gl.compileShader(shader)
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    throw new Error('Errore nello shader: ' + gl.getShaderInfoLog(shader))
  }
  return shader
}

function creaTexture(gl: WebGL2RenderingContext): WebGLTexture {
  const texture = gl.createTexture()!
  gl.bindTexture(gl.TEXTURE_2D, texture)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
  return texture
}

export type Inquadratura = {
  /** grandezza del video sullo schermo e punto in cui inizia, in pixel CSS */
  larghezza: number
  altezza: number
  x: number
  y: number
}

/** Come sta il video nella finestra: la riempie tutta, tagliando ciò che avanza. */
export function inquadra(video: HTMLVideoElement, finestraL: number, finestraA: number): Inquadratura {
  const scala = Math.max(finestraL / video.videoWidth, finestraA / video.videoHeight)
  const larghezza = video.videoWidth * scala
  const altezza = video.videoHeight * scala
  return { larghezza, altezza, x: (finestraL - larghezza) / 2, y: (finestraA - altezza) / 2 }
}

export class Pittore {
  private gl: WebGL2RenderingContext
  private programma: WebGLProgram
  private video: WebGLTexture
  private dove = new Map<string, WebGLUniformLocation | null>()
  private canvas: HTMLCanvasElement

  constructor(canvas: HTMLCanvasElement) {
    const gl = canvas.getContext('webgl2', { antialias: false, alpha: false })
    if (!gl) throw new Error('Questo browser non supporta WebGL2.')
    this.gl = gl
    this.canvas = canvas

    const programma = gl.createProgram()!
    gl.attachShader(programma, compila(gl, gl.VERTEX_SHADER, VERTICE))
    gl.attachShader(programma, compila(gl, gl.FRAGMENT_SHADER, FRAMMENTO))
    gl.linkProgram(programma)
    if (!gl.getProgramParameter(programma, gl.LINK_STATUS)) {
      throw new Error('Errore nel programma: ' + gl.getProgramInfoLog(programma))
    }
    this.programma = programma
    gl.useProgram(programma)

    // un rettangolo grande quanto lo schermo: lo shader lo colora pixel per pixel
    const buffer = gl.createBuffer()
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer)
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW)
    const pos = gl.getAttribLocation(programma, 'a_pos')
    gl.enableVertexAttribArray(pos)
    gl.vertexAttribPointer(pos, 2, gl.FLOAT, false, 0, 0)

    gl.activeTexture(gl.TEXTURE0)
    this.video = creaTexture(gl)
    gl.activeTexture(gl.TEXTURE1)
    creaTexture(gl)
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, creaStrisciaGlifi())

    gl.uniform1i(this.u('u_video'), 0)
    gl.uniform1i(this.u('u_glifi'), 1)
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA)
    gl.uniform1f(this.u('u_numGlifi'), CARATTERI.length)
  }

  private u(nome: string) {
    if (!this.dove.has(nome)) this.dove.set(nome, this.gl.getUniformLocation(this.programma, nome))
    return this.dove.get(nome)!
  }

  /** Primo passo di ogni fotogramma: carica l'immagine della webcam e la disegna a tutto schermo. */
  sfondo(video: HTMLVideoElement) {
    const gl = this.gl
    const canvas = this.canvas
    const densita = Math.min(window.devicePixelRatio || 1, 2)
    const l = Math.round(canvas.clientWidth * densita)
    const a = Math.round(canvas.clientHeight * densita)
    if (canvas.width !== l || canvas.height !== a) {
      canvas.width = l
      canvas.height = a
    }
    this.densita = densita
    gl.viewport(0, 0, l, a)

    gl.activeTexture(gl.TEXTURE0)
    gl.bindTexture(gl.TEXTURE_2D, this.video)
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, video)

    const q = inquadra(video, canvas.clientWidth, canvas.clientHeight)
    gl.uniform2f(this.u('u_schermo'), l, a)
    gl.uniform2f(this.u('u_videoDim'), q.larghezza * densita, q.altezza * densita)
    gl.uniform2f(this.u('u_videoPos'), q.x * densita, q.y * densita)
    gl.uniform1f(this.u('u_tratto'), 1.5 * densita)

    gl.disable(gl.BLEND)
    gl.uniform1i(this.u('u_cornice'), 0)
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4)
  }

  /**
   * Secondo passo: disegna la cornice con le lettere sopra alla webcam.
   * cornice: i 4 angoli in pixel CSS
   * apertura: da 0 (invisibile) a 1 (piena)
   * sfondo, colore: quale variante (vedi varianti.ts)
   * sciolto: da 0 (intera) a 1 (del tutto sciolta); tipo: quale melting
   * tempo: secondi passati, per far ondeggiare il liquido
   */
  cornice(
    cornice: Cornice,
    apertura: number,
    sfondo: number,
    colore: number,
    sciolto = 0,
    tipo = 0,
    tempo = 0,
  ) {
    if (apertura <= 0.001) return
    const gl = this.gl
    const densita = this.densita
    const [A, B, C, D] = cornice
    const lato = (p: { x: number; y: number }, r: { x: number; y: number }) =>
      Math.hypot(p.x - r.x, p.y - r.y) * densita
    const larghezza = (lato(A, B) + lato(D, C)) / 2
    const altezza = (lato(A, D) + lato(B, C)) / 2

    gl.enable(gl.BLEND)
    gl.uniform1i(this.u('u_cornice'), 1)
    gl.uniform1i(this.u('u_sfondo'), sfondo)
    gl.uniform1i(this.u('u_colore'), colore)
    gl.uniform2f(this.u('u_a'), A.x * densita, A.y * densita)
    gl.uniform2f(this.u('u_b'), B.x * densita, B.y * densita)
    gl.uniform2f(this.u('u_c'), C.x * densita, C.y * densita)
    gl.uniform2f(this.u('u_d'), D.x * densita, D.y * densita)
    gl.uniform2f(this.u('u_lati'), larghezza, altezza)
    gl.uniform2f(
      this.u('u_griglia'),
      Math.max(1, larghezza / (CELLA[0] * densita)),
      Math.max(1, altezza / (CELLA[1] * densita)),
    )
    gl.uniform1f(this.u('u_apertura'), apertura)

    // Quando si scioglie, la zona di disegno si allunga fino in fondo allo
    // schermo: "estesa" dice di quante volte va allungata la cornice.
    let estesa = 1
    // (la pozza non esce mai dal riquadro, quindi non serve)
    if (sciolto > 0 && tipo !== 3) {
      const fondo = this.canvas.clientHeight
      const lungo = (su: { y: number }, giu: { y: number }) =>
        giu.y - su.y > 20 ? (fondo - su.y) / (giu.y - su.y) : 1
      estesa = Math.min(12, Math.max(1, lungo(A, D), lungo(B, C)))
    }
    gl.uniform1f(this.u('u_estesa'), estesa)
    gl.uniform1f(this.u('u_sciolto'), sciolto)
    gl.uniform1i(this.u('u_tipo'), tipo)
    gl.uniform1f(this.u('u_tempo'), tempo)

    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4)
  }

  private densita = 1
}
