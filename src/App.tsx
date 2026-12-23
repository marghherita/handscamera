import { useEffect, useRef, useState } from 'react'
import { Button } from '@/components/ui/button'
import { inquadra, Pittore } from '@/lib/disegno'
import { EFFETTI } from '@/lib/effetti'
import {
  caricaMani,
  cornice as trovaCornice,
  pizzico,
  pizzicoMedio,
  tocco,
  type Cornice,
  type Punto,
} from '@/lib/mani'
import { creaPoster } from '@/lib/poster'
import { componi, scarica } from '@/lib/striscia'

type Fase = 'attesa' | 'carico' | 'acceso' | 'errore'

const INCHIOSTRI = ['bg-nero', 'bg-rosso', 'bg-blu', 'bg-linear-to-r from-rosso to-blu']
const FOTO_PER_STRISCIA = 3
const MAX_FOGLI = 6

/** Un foglio staccato: resta fermo sullo schermo, con la sua stampa e il suo poster. */
type Foglio = { cornice: Cornice; effetto: number; sopra: WebGLTexture }

export default function App() {
  const [fase, setFase] = useState<Fase>('attesa')
  const [errore, setErrore] = useState('')
  const [effetto, setEffetto] = useState(0)
  const [haVistoCornice, setHaVistoCornice] = useState(false)
  const [conto, setConto] = useState<number | null>(null) // il 3-2-1 prima dello scatto
  const [lampo, setLampo] = useState(0) // cambia a ogni scatto, per il flash
  const [striscia, setStriscia] = useState<string | null>(null) // la striscia finita

  const video = useRef<HTMLVideoElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const etichetta = useRef<HTMLDivElement>(null)
  // queste servono dentro al ciclo di disegno, che non si riavvia a ogni cambio
  const effettoOra = useRef(0)
  const chiediStriscia = useRef(false)
  const chiediFogli = useRef<'annulla' | 'pulisci' | null>(null)

  const prossimo = () => {
    effettoOra.current = (effettoOra.current + 1) % EFFETTI.length
    setEffetto(effettoOra.current)
  }

  async function accendi() {
    setFase('carico')
    try {
      const flusso = await navigator.mediaDevices.getUserMedia({
        video: { width: { ideal: 1280 }, height: { ideal: 720 }, facingMode: 'user' },
        audio: false,
      })
      video.current!.srcObject = flusso
      await video.current!.play()
      setFase('acceso')
    } catch (e) {
      setErrore(e instanceof Error ? e.message : String(e))
      setFase('errore')
    }
  }

  // Tastiera: spazio o freccia destra = prossimo effetto, 1 2 3 4 = effetto
  // diretto, S = striscia di foto, Z = togli l'ultimo foglio, C = toglili tutti
  useEffect(() => {
    const tasto = (e: KeyboardEvent) => {
      if (e.key === ' ' || e.key === 'ArrowRight') prossimo()
      if (e.key === 's' || e.key === 'S') chiediStriscia.current = true
      if (e.key === 'z' || e.key === 'Z') chiediFogli.current = 'annulla'
      if (e.key === 'c' || e.key === 'C') chiediFogli.current = 'pulisci'
      const n = Number(e.key)
      if (n >= 1 && n <= EFFETTI.length) {
        effettoOra.current = n - 1
        setEffetto(n - 1)
      }
    }
    window.addEventListener('keydown', tasto)
    return () => window.removeEventListener('keydown', tasto)
  }, [])

  // La striscia finita resta sullo schermo qualche secondo, poi se ne va.
  useEffect(() => {
    if (!striscia) return
    const t = setTimeout(() => setStriscia(null), 7000)
    return () => clearTimeout(t)
  }, [striscia])

  // Il ciclo principale: parte quando la webcam è accesa.
  useEffect(() => {
    if (fase !== 'acceso') return
    const v = video.current!
    const c = canvas.current!
    let vivo = true
    let giro = 0

    let pittore: Pittore
    try {
      pittore = new Pittore(c)
    } catch (e) {
      setErrore(e instanceof Error ? e.message : String(e))
      setFase('errore')
      return
    }

    let mani: Awaited<ReturnType<typeof caricaMani>> | null = null
    caricaMani()
      .then((m) => {
        if (vivo) mani = m
        else m.close()
      })
      .catch((e) => {
        setErrore('Non riesco a caricare il riconoscimento delle mani. ' + String(e))
        setFase('errore')
      })

    let liscia: Cornice | null = null // la cornice "ammorbidita", per non tremare
    let apertura = 0
    let ultimoTempo = -1

    // pizzico: quando è iniziato, e se nel frattempo è diventato doppio
    let pizzicoDa: number | null = null
    let eraDoppio = false
    let eraMedio = false // il pollice ha toccato il medio: è uno scatto, non un cambio effetto
    let scattoChiesto = false

    // fogli staccati, e il riquadro che si sta disegnando adesso con le due mani
    const fogli: Foglio[] = []
    let fogliFatti = 0
    let riquadro: Cornice | null = null
    let ultimoDoppio = 0

    const stacca = (r: Cornice) => {
      const larghezza = r[1].x - r[0].x
      const altezza = r[3].y - r[0].y
      if (larghezza < 90 || altezza < 90) return // troppo piccolo: era uno sbaglio
      fogliFatti++
      // ogni foglio cade un po' storto, come appoggiato su un tavolo
      const angolo = ((Math.random() - 0.5) * 6 * Math.PI) / 180
      const cx = (r[0].x + r[2].x) / 2
      const cy = (r[0].y + r[2].y) / 2
      const cornice = r.map((p) => ({
        x: cx + (p.x - cx) * Math.cos(angolo) - (p.y - cy) * Math.sin(angolo),
        y: cy + (p.x - cx) * Math.sin(angolo) + (p.y - cy) * Math.cos(angolo),
      })) as Cornice
      const effetto = effettoOra.current
      const sopra = pittore.creaSopra(creaPoster(fogliFatti, larghezza, altezza, effetto))
      fogli.push({ cornice, effetto, sopra })
      if (fogli.length > MAX_FOGLI) pittore.togliSopra(fogli.shift()!.sopra)
    }

    // striscia: le foto fatte finora e il momento del prossimo scatto
    let foto: HTMLCanvasElement[] | null = null
    let prossimoScatto = 0
    let contoMostrato: number | null = null

    const iniziaStriscia = (ora: number) => {
      foto = []
      prossimoScatto = ora + 3000
      setStriscia(null)
    }

    const passo = () => {
      if (!vivo) return
      giro = requestAnimationFrame(passo)
      if (v.readyState < 2) return
      const ora = performance.now()

      // 1. chiedi a MediaPipe dove sono le mani in questo fotogramma
      if (mani && v.currentTime !== ultimoTempo) {
        ultimoTempo = v.currentTime
        const q = inquadra(v, c.clientWidth, c.clientHeight)
        const trovate: Punto[][] = mani
          .detectForVideo(v, ora)
          .landmarks.map((mano) =>
            // da coordinate del video (0..1) a pixel dello schermo, specchiando
            mano.map((p) => ({ x: q.x + (1 - p.x) * q.larghezza, y: q.y + p.y * q.altezza })),
          )

        // 2. pizzico
        //    - pollice + indice, tocco veloce con una mano: cambia effetto
        //      (succede quando riapri le dita)
        //    - pollice + indice con tutte e due le mani: stai disegnando un riquadro
        //    - pollice + medio: scatta una foto, subito
        const tocchi = trovate.map(tocco)
        const chiuse = trovate.filter((_, i) => tocchi[i] === 'indice')
        const colMedio = tocchi.includes('medio')
        const tutteAperte = trovate.every((m) => pizzico(m) > 0.4 && pizzicoMedio(m) > 0.4)
        if ((chiuse.length > 0 || colMedio) && pizzicoDa === null) {
          pizzicoDa = ora
          eraDoppio = false
          eraMedio = false
        }
        if (colMedio && !eraMedio) {
          eraMedio = true
          scattoChiesto = true
        }
        if (chiuse.length >= 2) {
          eraDoppio = true
          ultimoDoppio = ora
          // i due pizzichi sono gli angoli opposti del riquadro
          const [p, q2] = chiuse.map((m) => ({ x: (m[4].x + m[8].x) / 2, y: (m[4].y + m[8].y) / 2 }))
          const sx = Math.min(p.x, q2.x)
          const dx = Math.max(p.x, q2.x)
          const su = Math.min(p.y, q2.y)
          const giu = Math.max(p.y, q2.y)
          riquadro = [
            { x: sx, y: su },
            { x: dx, y: su },
            { x: dx, y: giu },
            { x: sx, y: giu },
          ]
        }
        if (tutteAperte && pizzicoDa !== null) {
          if (!eraDoppio && !eraMedio && ora - pizzicoDa < 700 && !foto) prossimo()
          pizzicoDa = null
        }

        // 3. cornice tra le due mani (non mentre si disegna un riquadro)
        const bersaglio = chiuse.length >= 2 ? null : trovaCornice(trovate)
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

      // il riquadro si stacca quando le dita si riaprono (con un attimo di
      // pazienza, perché ogni tanto MediaPipe perde una mano per un fotogramma)
      if (riquadro && ora - ultimoDoppio > 180) {
        stacca(riquadro)
        riquadro = null
        liscia = null
        apertura = 0
      }

      // tastiera: togli l'ultimo foglio o tutti
      if (chiediFogli.current) {
        const quanti = chiediFogli.current === 'pulisci' ? fogli.length : 1
        chiediFogli.current = null
        for (let i = 0; i < quanti; i++) {
          const f = fogli.pop()
          if (f) pittore.togliSopra(f.sopra)
        }
      }

      // scatto singolo (pollice + medio): fotografa la cornice se è aperta,
      // sennò tutta l'inquadratura, e scarica subito la foto
      if (scattoChiesto) {
        scattoChiesto = false
        if (!foto) {
          const stampa = componi([pittore.scatta(v, apertura > 0.5 ? liscia : null, effettoOra.current)])
          scarica(stampa)
          setLampo((n) => n + 1)
          setStriscia(stampa.toDataURL('image/png'))
        }
      }

      // 4. striscia di foto: conto alla rovescia e scatti
      if (chiediStriscia.current) {
        chiediStriscia.current = false
        if (!foto) iniziaStriscia(ora)
      }
      if (foto) {
        const mancano = Math.ceil((prossimoScatto - ora) / 1000)
        if (mancano !== contoMostrato) {
          contoMostrato = mancano
          setConto(mancano > 0 ? mancano : null)
        }
        if (ora >= prossimoScatto) {
          // se la cornice è aperta fotografa quella, sennò tutta l'inquadratura
          foto.push(pittore.scatta(v, apertura > 0.5 ? liscia : null, effettoOra.current))
          setLampo((n) => n + 1)
          if (foto.length < FOTO_PER_STRISCIA) {
            prossimoScatto = ora + 2000
          } else {
            const finita = componi(foto)
            scarica(finita)
            setStriscia(finita.toDataURL('image/png'))
            setConto(null)
            foto = null
            contoMostrato = null
          }
        }
      }

      // 5. disegna: prima la webcam, poi i fogli dal più vecchio al più nuovo,
      //    poi il riquadro in costruzione, infine la cornice che segue le mani
      pittore.sfondo(v)
      for (const f of fogli) pittore.foglio(f.cornice, f.effetto, 1, f.sopra)
      if (riquadro) pittore.foglio(riquadro, effettoOra.current, 1)
      else if (liscia) pittore.foglio(liscia, effettoOra.current, apertura)

      // 6. l'etichetta segue l'angolo in alto a sinistra della cornice
      const e = etichetta.current
      if (e && !liscia) e.style.opacity = '0'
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
      for (const f of fogli) pittore.togliSopra(f.sopra)
    }
  }, [fase])

  return (
    <main className="relative h-full w-full overflow-hidden select-none">
      <video ref={video} playsInline muted className="hidden" />
      <canvas ref={canvas} className="absolute inset-0 h-full w-full" />

      {fase === 'acceso' && (
        <>
          <div
            ref={etichetta}
            className="pointer-events-none absolute top-0 left-0 flex origin-top-left items-center gap-2 text-xs tracking-widest text-carta uppercase opacity-0 mix-blend-difference"
          >
            <span className={`inline-block h-2 ${effetto === 3 ? 'w-4' : 'w-2'} ${INCHIOSTRI[effetto]}`} />
            0{effetto + 1} {EFFETTI[effetto].nome}
          </div>

          {!haVistoCornice && conto === null && (
            <p className="pointer-events-none absolute inset-x-0 bottom-8 text-center text-xs tracking-widest text-carta uppercase mix-blend-difference">
              avvicina le mani: pollici e indici fanno la cornice
            </p>
          )}

          {conto !== null && (
            <div
              key={conto}
              className="conto pointer-events-none absolute inset-0 grid place-items-center text-[38vmin] leading-none font-semibold text-carta mix-blend-difference"
            >
              {conto}
            </div>
          )}

          {lampo > 0 && <div key={lampo} className="lampo pointer-events-none absolute inset-0 bg-carta" />}

          {striscia && (
            <img
              src={striscia}
              alt="La foto o la striscia appena scattata"
              onClick={() => setStriscia(null)}
              className="striscia absolute top-1/2 right-[4vw] max-h-[88vh] w-auto cursor-pointer shadow-2xl"
            />
          )}
        </>
      )}

      {fase !== 'acceso' && (
        <section className="absolute inset-0 flex flex-col justify-between overflow-auto bg-carta p-8 text-nero sm:p-14">
          <header className="flex items-start justify-between text-xs tracking-widest uppercase">
            <span>mani stampa</span>
            <span className="flex gap-1">
              <i className="size-3 bg-nero" />
              <i className="size-3 bg-rosso" />
              <i className="size-3 bg-blu" />
            </span>
          </header>

          <div className="py-10">
            <h1 className="max-w-3xl font-mono text-4xl leading-[1.05] font-semibold tracking-tight sm:text-6xl">
              Quattro modi di stampare quello che tieni tra le mani.
            </h1>
            <ol className="mt-10 grid max-w-5xl gap-6 text-sm sm:grid-cols-3 lg:grid-cols-5">
              <li>
                <b className="block text-xs tracking-widest uppercase">cornice</b>
                Avvicina le mani: le punte di pollici e indici sono i quattro angoli.
              </li>
              <li>
                <b className="block text-xs tracking-widest uppercase">pizzico</b>
                Un tocco veloce tra pollice e indice di una mano passa all'effetto dopo.
              </li>
              <li>
                <b className="block text-xs tracking-widest uppercase">foglio</b>
                Pizzica con tutte e due le mani e allargale: disegni un riquadro. Apri le dita e resta lì.
              </li>
              <li>
                <b className="block text-xs tracking-widest uppercase">scatto</b>
                Tocca il medio col pollice: una foto subito. Con S parte la striscia da tre.
              </li>
              <li>
                <b className="block text-xs tracking-widest uppercase">tastiera</b>
                Spazio cambia effetto, 1 2 3 4 lo scelgono. Z toglie l'ultimo foglio, C tutti.
              </li>
            </ol>
          </div>

          <footer className="flex flex-wrap items-center gap-6">
            <Button onClick={accendi} disabled={fase === 'carico'}>
              {fase === 'carico' ? 'Accendo…' : 'Accendi la webcam'}
            </Button>
            {fase === 'errore' && (
              <p className="max-w-md text-sm text-rosso">
                Qualcosa non va: {errore}. Controlla che il browser abbia il permesso di usare la
                webcam, poi riprova.
              </p>
            )}
          </footer>
        </section>
      )}
    </main>
  )
}
