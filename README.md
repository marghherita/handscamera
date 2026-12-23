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
  avanti da solo per circa 5 secondi e poi resta sciolto. Un altro tocco con
  la destra rimette tutto a posto; quello dopo scioglie in un altro modo.
- **Tastiera**: C cambia colore, S cambia sfondo, M scioglie o ricompone,
  1 2 3 4 fanno partire direttamente un tipo di melting.

Il cambio avviene quando riapri le dita.

## I quattro melting

In tutti le lettere non restano in griglia: si stirano, si piegano e
ondeggiano come un liquido. Il movimento parte piano, accelera e rallenta.

1. **Colata** — l'immagine cola come vernice densa ed esce dal bordo in lingue.
2. **Cera** — tutta la sagoma si affloscia: il bordo basso si allunga in gocce.
3. **Caduta** — le lettere si staccano a ondate, si allungano mentre cadono e
   arrivano in fondo allo schermo, dove l'immagine si ricompone.
4. **Pozza** — si scioglie solo dentro al riquadro: il liquido si raccoglie
   sul fondo, schiacciato, e sopra resta il vuoto nero.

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
| sfondi, colori e i melting            | `src/lib/shader.ts`   |
| durata del melting                    | `src/lib/varianti.ts` |
| destra e sinistra scambiate           | `src/lib/mani.ts`     |
| sensibilità del pizzico (0.25 / 0.4)  | `src/App.tsx`         |
| aspetto dello scheletro delle mani    | `src/lib/scheletro.ts`|
