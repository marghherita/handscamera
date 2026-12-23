// Le due cose che si possono cambiare al volo: cosa c'è dietro alle lettere
// e di che colore sono. L'ordine qui è lo stesso usato nello shader.

export const SFONDI = ['nero', 'video scurito']
export const COLORI = ['bianche', 'verdi', 'colore del video']

/** Grandezza di una cella (un carattere) in pixel dello schermo: larghezza, altezza. */
export const CELLA: [number, number] = [5, 8]

/** I modi in cui la cornice si scioglie. L'ordine è lo stesso usato nello shader. */
export const MELTING = ['colata', 'cera', 'caduta', 'pozza']

/** Quanti millisecondi dura lo scioglimento. */
export const DURATA_MELTING = 5500
