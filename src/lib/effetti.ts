// Gli effetti: modi diversi di stampare un'immagine.
// "cella" è la grandezza (in pixel dello schermo) del mattoncino con cui
// l'immagine viene ridisegnata: larghezza x altezza.
// Per aggiungere un effetto: una riga qui + un ramo nello shader (disegno.ts).

export type Effetto = {
  nome: string
  cella: [number, number]
}

export const EFFETTI: Effetto[] = [
  { nome: 'lettere', cella: [11, 17] },
  { nome: 'punti', cella: [11, 11] },
  { nome: 'linee', cella: [9, 9] },
  { nome: 'sovrastampa', cella: [13, 13] },
]
