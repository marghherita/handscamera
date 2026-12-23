import { useEffect, useRef, useState } from 'react'
import { inquadra, Pittore } from '@/lib/disegno'
import { caricaMani, cornice as trovaCornice, pizzico, qualeMano, type Cornice, type Punto } from '@/lib/mani'
import { disegnaScheletro } from '@/lib/scheletro'
import { COLORI, DURATA_MELTING, MELTING, SFONDI } from '@/lib/varianti'

export default function App() {
  const [errore, setErrore] = useState('')
  const [sfondo, setSfondo] = useState(0)
  const [colore, setColore] = useState(0)
  const [melting, setMelting] = useState<number | null>(null) // quale tipo è attivo, o null
  const [haVistoCornice, setHaVistoCornice] = useState(false)

  const video = useRef<HTMLVideoElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const scheletro = useRef<HTMLCanvasElement>(null)
  const etichetta = useRef<HTMLDivElement>(null)
  // servono anche dentro al ciclo di disegno, che non si riavvia a ogni cambio
  const sfondoOra = useRef(0)
  const coloreOra = useRef(0)
  // melting: quale tipo, se è attivo, e quando è partito
  const tipoOra = useRef(-1)
  const scioltoDa = useRef<number | null>(null)

  const prossimoSfondo = () => {
    sfondoOra.current = (sfondoOra.current + 1) % SFONDI.length
    setSfondo(sfondoOra.current)
  }
  const prossimoColore = () => {
    coloreOra.current = (coloreOra.current + 1) % COLORI.length
    setColore(coloreOra.current)
  }

  // Mano sinistra: a ogni tocco cambia il colore delle lettere; finiti i tre
  // colori passa allo sfondo dopo e ricomincia.
  const prossimaVariante = () => {
    if (coloreOra.current === COLORI.length - 1) prossimoSfondo()
    prossimoColore()
  }
  // Mano destra: se la cornice è intera la scioglie (ogni volta in un modo
  // diverso, a rotazione); se è sciolta la rimette a posto.
  const sciogli = (tipo?: number) => {
    if (scioltoDa.current !== null && tipo === undefined) {
      scioltoDa.current = null
      setMelting(null)
      return
    }
    tipoOra.current = tipo ?? (tipoOra.current + 1) % MELTING.length
    scioltoDa.current = performance.now()
    setMelting(tipoOra.current)
  }

  // Tastiera, per provare senza gesti: S = sfondo dopo, C = colore dopo,
  // M = sciogli / ricomponi, 1 2 3 4 = sciogli in quel modo preciso
  useEffect(() => {
    const tasto = (e: KeyboardEvent) => {
      if (e.key === 's' || e.key === 'S') prossimoSfondo()
      if (e.key === 'c' || e.key === 'C') prossimoColore()
      if (e.key === 'm' || e.key === 'M') sciogli()
      const n = Number(e.key)
      if (n >= 1 && n <= MELTING.length) sciogli(n - 1)
    }
    window.addEventListener('keydown', tasto)
    return () => window.removeEventListener('keydown', tasto)
  }, [])

  // Tutto parte da solo: webcam, riconoscimento delle mani, ciclo di disegno.
  useEffect(() => {
    const v = video.current!
    const c = canvas.current!
    let vivo = true
    let giro = 0
    let flusso: MediaStream | null = null
    let mani: Awaited<ReturnType<typeof caricaMani>> | null = null

    const sbaglio = (e: unknown) => {
      if (vivo) setErrore(e instanceof Error ? e.message : String(e))
    }

    let pittore: Pittore
    try {
      pittore = new Pittore(c)
    } catch (e) {
      sbaglio(e)
      return
    }

    navigator.mediaDevices
      .getUserMedia({
        video: { width: { ideal: 1280 }, height: { ideal: 720 }, facingMode: 'user' },
        audio: false,
      })
      .then((f) => {
        if (!vivo) {
          f.getTracks().forEach((t) => t.stop())
          return
        }
        flusso = f
        v.srcObject = f
        return v.play()
      })
      .catch(sbaglio)

    caricaMani()
      .then((m) => {
        if (vivo) mani = m
        else m.close()
      })
      .catch(sbaglio)

    let liscia: Cornice | null = null // la cornice "ammorbidita", per non tremare
    let apertura = 0
    let ultimoTempo = -1
    let ultimeMani: Punto[][] = []
    let sciolto = 0 // da 0 (intera) a 1 (del tutto sciolta)
    // per ogni mano: da quando è chiuso il pizzico (null = dita aperte)
    const pizzicoDa: Record<'destra' | 'sinistra', number | null> = { destra: null, sinistra: null }

    const passo = () => {
      if (!vivo) return
      giro = requestAnimationFrame(passo)
      if (v.readyState < 2) return
      const ora = performance.now()

      // 1. chiedi a MediaPipe dove sono le mani in questo fotogramma
      if (mani && v.currentTime !== ultimoTempo) {
        ultimoTempo = v.currentTime
        const q = inquadra(v, c.clientWidth, c.clientHeight)
        const esito = mani.detectForVideo(v, ora)
        const trovate: Punto[][] = esito.landmarks.map((mano) =>
          // da coordinate del video (0..1) a pixel dello schermo, specchiando
          mano.map((p) => ({ x: q.x + (1 - p.x) * q.larghezza, y: q.y + p.y * q.altezza })),
        )
        ultimeMani = trovate

        // 2. pizzico (pollice + indice), un tocco veloce:
        //    mano destra = scioglie la cornice (o la ricompone)
        //    mano sinistra = cambia colore delle lettere e sfondo
        //    Il cambio avviene quando riapri le dita.
        trovate.forEach((mano, i) => {
          const quale = qualeMano(esito.handedness[i]?.[0]?.categoryName)
          const stretta = pizzico(mano)
          if (stretta < 0.25 && pizzicoDa[quale] === null) {
            pizzicoDa[quale] = ora
          } else if (stretta > 0.4 && pizzicoDa[quale] !== null) {
            if (ora - pizzicoDa[quale]! < 700) {
              if (quale === 'destra') sciogli()
              else prossimaVariante()
            }
            pizzicoDa[quale] = null
          }
        })

        // 3. cornice tra le due mani
        const bersaglio = trovaCornice(trovate)
        if (bersaglio) {
          if (liscia) {
            // ogni angolo si avvicina a quello nuovo di metà strada: movimento morbido
            const prima = liscia
            liscia = bersaglio.map((p, i) => ({
              x: prima[i].x + (p.x - prima[i].x) * 0.5,
              y: prima[i].y + (p.y - prima[i].y) * 0.5,
            })) as Cornice
          } else {
            liscia = bersaglio
          }
          setHaVistoCornice(true)
        }
        apertura += ((bersaglio ? 1 : 0) - apertura) * 0.25
      }

      // 4. disegna: prima la webcam, poi la cornice con le lettere
      pittore.sfondo(v)
      //    Lo scioglimento avanza da solo fino in fondo e lì resta; quando
      //    viene annullato torna a zero in fretta.
      if (scioltoDa.current !== null) sciolto = Math.min(1, (ora - scioltoDa.current) / DURATA_MELTING)
      else sciolto = sciolto < 0.005 ? 0 : sciolto * 0.9
      // parte piano, accelera, rallenta alla fine
      const morbido = sciolto * sciolto * sciolto * (sciolto * (sciolto * 6 - 15) + 10)
      if (liscia) {
        pittore.cornice(
          liscia,
          apertura,
          sfondoOra.current,
          coloreOra.current,
          morbido,
          Math.max(0, tipoOra.current),
          ora / 1000,
        )
      }

      // lo scheletro delle mani, sopra a tutto
      if (scheletro.current) disegnaScheletro(scheletro.current, ultimeMani)

      // 5. l'etichetta segue l'angolo in alto a sinistra della cornice
      const e = etichetta.current
      if (e && liscia) {
        const [A, B] = liscia
        const angolo = Math.atan2(B.y - A.y, B.x - A.x)
        e.style.opacity = String(apertura)
        e.style.transform = `translate(${A.x}px, ${A.y}px) rotate(${angolo}rad) translateY(-140%)`
      }
    }
    giro = requestAnimationFrame(passo)

    return () => {
      vivo = false
      cancelAnimationFrame(giro)
      mani?.close()
      flusso?.getTracks().forEach((t) => t.stop())
    }
  }, [])

  return (
    <main className="relative h-full w-full overflow-hidden select-none">
      <video ref={video} playsInline muted className="hidden" />
      <canvas ref={canvas} className="absolute inset-0 h-full w-full" />
      <canvas ref={scheletro} className="pointer-events-none absolute inset-0 h-full w-full" />

      <div
        ref={etichetta}
        className="pointer-events-none absolute top-0 left-0 origin-top-left text-xs tracking-widest whitespace-nowrap text-carta uppercase opacity-0 mix-blend-difference"
      >
        sfondo {SFONDI[sfondo]} · lettere {COLORI[colore]}
        {melting !== null && ` · ${MELTING[melting]}`}
      </div>

      {!haVistoCornice && !errore && (
        <p className="pointer-events-none absolute inset-x-0 bottom-8 text-center text-xs tracking-widest text-carta uppercase mix-blend-difference">
          avvicina le mani: pollici e indici fanno la cornice
        </p>
      )}

      {errore && (
        <p className="absolute inset-0 grid place-items-center p-8 text-center text-sm text-carta">
          Qualcosa non va: {errore}. Controlla che il browser abbia il permesso di usare la webcam e
          ricarica la pagina.
        </p>
      )}
    </main>
  )
}
