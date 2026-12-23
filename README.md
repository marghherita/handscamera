# handscamera

Un gioco con la webcam: tieni le mani a cornice e quello che c'è in mezzo
viene ridisegnato con caratteri ASCII.

## Come si avvia

```
npm install
npm run dev
```

Poi apri l'indirizzo che compare (di solito http://localhost:5173). La pagina
chiede subito il permesso per la webcam. La prima volta serve internet: il
riconoscimento delle mani viene scaricato dalla rete.

## Come si usa

- **Cornice**: avvicina le due mani. Le punte di pollici e indici sono i
  quattro angoli.
- **Mano sinistra**, tocco veloce pollice + indice: cambia il colore delle
  lettere (bianche, verdi, colore del video). Finiti i tre colori cambia anche
  lo sfondo dentro la cornice (nero, video scurito) e ricomincia.
- **Mano destra**, tocco veloce pollice + indice: fa partire il melting. Va
  avanti da solo per circa 4 secondi e poi resta sciolto. Un altro tocco con
  la destra rimette tutto a posto; quello dopo scioglie in un altro modo.
- **Tastiera**: C cambia colore, S cambia sfondo, M scioglie o ricompone,
  1 2 3 fanno partire direttamente un tipo di melting.

Il cambio avviene quando riapri le dita.

## I tre melting

1. **Colata** — ogni colonna di lettere scivola giù con la sua velocità. Il
   riquadro resta fermo e le lettere gocciolano oltre il bordo.
2. **Cera** — tutta la sagoma si affloscia: il bordo basso si allunga in gocce
   e le lettere si stirano con lui.
3. **Caduta** — le lettere si staccano una a una, prima quelle in basso, e
   cadono fino in fondo allo schermo, dove l'immagine si ricompone.

Sulle mani si vede lo scheletro del tracciamento: i 21 punti di ogni mano
uniti da linee bianche.

## Come funziona

1. **La webcam** — il browser dà un video (`src/App.tsx`).
2. **Le mani** — MediaPipe guarda ogni fotogramma e restituisce 21 punti per
   mano, più l'etichetta destra/sinistra (`src/lib/mani.ts`).
3. **La cornice** — punta del pollice e punta dell'indice di ogni mano sono i
   quattro angoli, ammorbiditi tra un fotogramma e l'altro per non tremare.
4. **Le lettere** — uno shader, cioè un programmino che gira sulla scheda
   video, divide la cornice in celle; per ogni cella guarda quanto è luminosa
   la webcam in quel punto e stampa un carattere più o meno "pieno"
   (`src/lib/shader.ts`).

## Dove mettere le mani (nel codice)

| Voglio cambiare…                      | File                  |
| ------------------------------------- | --------------------- |
| quanto sono fitte le lettere          | `src/lib/varianti.ts` |
| i caratteri usati                     | `src/lib/glifi.ts`    |
| sfondi, colori e i tre melting        | `src/lib/shader.ts`   |
| durata del melting                    | `src/lib/varianti.ts` |
| destra e sinistra scambiate           | `src/lib/mani.ts`     |
| sensibilità del pizzico (0.25 / 0.4)  | `src/App.tsx`         |
| aspetto dello scheletro delle mani    | `src/lib/scheletro.ts`|
