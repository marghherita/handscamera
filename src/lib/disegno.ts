// Il "pittore": prende il video della webcam e la cornice, e li passa allo
// shader che disegna il risultato sul canvas.

import { EFFETTI } from './effetti'
import { CARATTERI, creaStrisciaGlifi } from './glifi'
import type { Cornice } from './mani'
import { FRAMMENTO, VERTICE } from './shader'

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
    gl.uniform1i(this.u('u_sopra'), 2)
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA)
    gl.uniform1f(this.u('u_numGlifi'), CARATTERI.length)
  }

  private u(nome: string) {
    if (!this.dove.has(nome)) this.dove.set(nome, this.gl.getUniformLocation(this.programma, nome))
    return this.dove.get(nome)!
  }

  /** Primo passo di ogni fotogramma: carica l'immagine della webcam e la disegna a tutto schermo. */
  sfondo(video: HTMLVideoElement) {
    this.prepara(video)
    const gl = this.gl
    gl.disable(gl.BLEND)
    gl.uniform1i(this.u('u_foglio'), 0)
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4)
  }

  /**
   * Disegna un foglio stampato sopra a quello che c'è già.
   * cornice: i 4 angoli in pixel CSS
   * apertura: da 0 (invisibile) a 1 (pieno)
   * sopra: la grafica del poster, se c'è
   */
  foglio(cornice: Cornice, effetto: number, apertura: number, sopra: WebGLTexture | null = null) {
    if (apertura <= 0.001) return
    const gl = this.gl
    gl.enable(gl.BLEND)
    this.passata(cornice, effetto, apertura, sopra, false)
  }

  /** Trasforma un canvas 2D (la grafica di un poster) in una texture per lo shader. */
  creaSopra(grafica: HTMLCanvasElement): WebGLTexture {
    const gl = this.gl
    gl.activeTexture(gl.TEXTURE2)
    const texture = creaTexture(gl)
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, grafica)
    return texture
  }

  togliSopra(texture: WebGLTexture) {
    this.gl.deleteTexture(texture)
  }

  /**
   * Scatta una foto: ridisegna SOLO il contenuto della cornice, raddrizzato a
   * rettangolo, e lo copia su un canvas a parte. Se la cornice non c'è,
   * stampa tutta l'inquadratura.
   */
  scatta(video: HTMLVideoElement, cornice: Cornice | null, effetto: number): HTMLCanvasElement {
    const c = this.canvas
    const tutta: Cornice = [
      { x: 0, y: 0 },
      { x: c.clientWidth, y: 0 },
      { x: c.clientWidth, y: c.clientHeight },
      { x: 0, y: c.clientHeight },
    ]
    this.prepara(video)
    this.gl.disable(this.gl.BLEND)
    const [larghezza, altezza] = this.passata(cornice ?? tutta, effetto, 1, null, true)
    const proporzione = Math.min(1.8, Math.max(0.6, larghezza / altezza))
    const foto = document.createElement('canvas')
    foto.width = 640
    foto.height = Math.round(640 / proporzione)
    foto.getContext('2d')!.drawImage(c, 0, 0, foto.width, foto.height)
    return foto
  }

  private densita = 1
  private l = 0
  private a = 0

  /** Cose da fare una volta per fotogramma: misura del canvas e immagine della webcam. */
  private prepara(video: HTMLVideoElement) {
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
    this.l = l
    this.a = a
    gl.viewport(0, 0, l, a)

    gl.activeTexture(gl.TEXTURE0)
    gl.bindTexture(gl.TEXTURE_2D, this.video)
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, video)

    const q = inquadra(video, canvas.clientWidth, canvas.clientHeight)
    gl.uniform2f(this.u('u_schermo'), l, a)
    gl.uniform2f(this.u('u_videoDim'), q.larghezza * densita, q.altezza * densita)
    gl.uniform2f(this.u('u_videoPos'), q.x * densita, q.y * densita)
    gl.uniform1f(this.u('u_tratto'), 1.5 * densita)
  }

  /** Disegna un foglio. Restituisce larghezza e altezza della cornice in pixel. */
  private passata(
    cornice: Cornice,
    effetto: number,
    apertura: number,
    sopra: WebGLTexture | null,
    piatto: boolean,
  ): [number, number] {
    const gl = this.gl
    const { densita, l, a } = this
    const [A, B, C, D] = cornice
    const lato = (p: { x: number; y: number }, r: { x: number; y: number }) =>
      Math.hypot(p.x - r.x, p.y - r.y) * densita
    const larghezza = (lato(A, B) + lato(D, C)) / 2
    const altezza = (lato(A, D) + lato(B, C)) / 2
    const [cellaL, cellaA] = EFFETTI[effetto].cella
    const colonne = Math.max(1, larghezza / (cellaL * densita))
    const righe = Math.max(1, altezza / (cellaA * densita))

    gl.uniform1i(this.u('u_foglio'), 1)
    gl.uniform1i(this.u('u_effetto'), effetto)
    gl.uniform1i(this.u('u_piatto'), piatto ? 1 : 0)
    gl.uniform2f(this.u('u_a'), A.x * densita, A.y * densita)
    gl.uniform2f(this.u('u_b'), B.x * densita, B.y * densita)
    gl.uniform2f(this.u('u_c'), C.x * densita, C.y * densita)
    gl.uniform2f(this.u('u_d'), D.x * densita, D.y * densita)
    gl.uniform2f(this.u('u_griglia'), colonne, righe)
    if (piatto) {
      // nello scatto la cornice è grande quanto tutto il canvas
      gl.uniform2f(this.u('u_lati'), l, a)
      gl.uniform1f(this.u('u_cella'), Math.min(l / colonne, a / righe))
    } else {
      gl.uniform2f(this.u('u_lati'), larghezza, altezza)
      gl.uniform1f(this.u('u_cella'), Math.min(cellaL, cellaA) * densita)
    }
    gl.uniform1f(this.u('u_apertura'), apertura)

    gl.uniform1i(this.u('u_haSopra'), sopra ? 1 : 0)
    if (sopra) {
      gl.activeTexture(gl.TEXTURE2)
      gl.bindTexture(gl.TEXTURE_2D, sopra)
    }

    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4)
    return [larghezza, altezza]
  }
}
