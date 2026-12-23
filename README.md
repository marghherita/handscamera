# mani stampa

Un gioco con la webcam: tieni le mani a cornice e quello che c'è in mezzo viene
"stampato" in quattro modi — **lettere**, **punti**, **linee**, **sovrastampa**.
Con un gesto scatti una striscia di tre foto, come in un photobooth.

## Come si avvia

Serve Node.js. Nel terminale, dentro questa cartella:

```
npm install
npm run dev
```

Poi apri l'indirizzo che compare (di solito http://localhost:5173) e premi
"Accendi la webcam". La prima volta serve internet: il riconoscimento delle
mani viene scaricato dalla rete.

## Come si usa

- **Cornice**: avvicina le due mani. Le punte di pollici e indici sono i
  quattro angoli, e la stampa segue le mani.
- **Pizzico**: un tocco veloce tra pollice e indice di una mano passa
  all'effetto dopo (scatta quando riapri le dita).
- **Foglio**: pizzica con tutte e due le mani e allargale: i due pizzichi sono
  gli angoli opposti di un riquadro. Quando riapri le dita il riquadro si
  stacca e resta fermo sullo schermo, un po' storto, come un foglio appoggiato
  su un tavolo. Dentro continui a muoverti dal vivo. Ogni foglio prende
  l'effetto attivo in quel momento e una di quattro impaginazioni, a turno.
  Ne restano al massimo sei: il settimo fa sparire il più vecchio.
- **Scatto**: tocca il medio col pollice (una mano qualsiasi). Scatta subito
  una foto di quello che c'è in cornice, o di tutta l'inquadratura se la
  cornice non c'è, e la scarica in PNG.
- **Striscia**: premi S. Parte il conto 3, 2, 1 e vengono scattate tre foto di
  quello che tieni in cornice, a due secondi l'una dall'altra. Senza cornice
  viene stampata tutta l'inquadratura. La striscia si scarica da sola in PNG.
- **Tastiera**: spazio cambia effetto, 1 2 3 4 lo scelgono, S fa la striscia,
  Z toglie l'ultimo foglio, C li toglie tutti.

Per il reel: stringi la finestra del browser in verticale (il video si adatta)
e registra lo schermo.

## Come funziona, in quattro passi

1. **La webcam** — il browser dà un video (`getUserMedia`, in `src/App.tsx`).
2. **Le mani** — MediaPipe guarda ogni fotogramma e restituisce 21 punti per
   mano. A noi ne servono due per mano: punta del pollice e punta dell'indice
   (`src/lib/mani.ts`).
3. **La cornice** — quei 4 punti, messi in ordine, sono gli angoli. Vengono
   "ammorbiditi" tra un fotogramma e l'altro per non tremare (`src/App.tsx`).
4. **La stampa** — uno shader, cioè un programmino che gira sulla scheda video,
   decide il colore di ogni pixel: fuori dalla cornice mostra la webcam, dentro
   divide lo spazio in celle e per ogni cella guarda quanto è scura l'immagine.
   Da quel numero nasce tutto: quale carattere, quanto grande il punto, quanto
   spessa la linea (`src/lib/shader.ts`).

Le celle seguono la forma della cornice: per questo l'effetto si inclina e si
deforma insieme alle mani.

## Dove mettere le mani (nel codice)

| Voglio cambiare…                  | File                     |
| --------------------------------- | ------------------------ |
| grandezza delle celle, nomi       | `src/lib/effetti.ts`     |
| i caratteri usati                 | `src/lib/glifi.ts`       |
| colori e aspetto degli effetti    | `src/lib/shader.ts`      |
| quali dita fanno la cornice       | `src/lib/mani.ts`        |
| sensibilità di pizzico e scatto   | `src/lib/mani.ts` (0.25) |
| colori della pagina iniziale      | `src/index.css`          |
| aspetto della striscia di foto    | `src/lib/striscia.ts`    |
| testi e impaginazione dei fogli   | `src/lib/poster.ts`      |
| quante foto e ogni quanti secondi | `src/App.tsx`            |

Per aggiungere un effetto: una riga in `effetti.ts` e un nuovo `else if`
nello shader.

## La sovrastampa

È il quarto effetto: due retini di punti uno sopra l'altro. Il rosso stampa
tutta l'immagine, il blu solo le parti più scure ed è spostato di qualche
pixel ("fuori registro"), come capita nelle stampe vere a più passate. Dove i
due inchiostri si sovrappongono i colori si moltiplicano e diventano viola
scuro.

## I fogli

Lo schermo viene disegnato a strati, a ogni fotogramma: prima la webcam, poi
i fogli dal più vecchio al più nuovo, infine la cornice che segue le mani.
Ogni foglio è una finestra: lo shader stampa quello che la webcam vede in quel
punto. Titoli, margini e segni tipografici sono disegnati una volta sola su un
canvas trasparente (`src/lib/poster.ts`) e appoggiati sopra alla stampa.
