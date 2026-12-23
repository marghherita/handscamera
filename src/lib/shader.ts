// Lo shader è un piccolo programma che gira sulla scheda video e decide il
// colore di OGNI pixel, 60 volte al secondo. Qui dentro vivono gli effetti.

export const VERTICE = `#version 300 es
in vec2 a_pos;
void main() {
  gl_Position = vec4(a_pos, 0.0, 1.0);
}`

export const FRAMMENTO = `#version 300 es
precision highp float;

uniform sampler2D u_video;   // l'immagine della webcam
uniform sampler2D u_glifi;   // la striscia di caratteri
uniform vec2 u_schermo;      // grandezza del canvas in pixel
uniform vec2 u_videoDim;     // grandezza del video sullo schermo
uniform vec2 u_videoPos;     // dove inizia il video sullo schermo
uniform vec2 u_a, u_b, u_c, u_d; // angoli della cornice: alto-sx, alto-dx, basso-dx, basso-sx
uniform vec2 u_griglia;      // quante celle ci stanno nella cornice (colonne, righe)
uniform vec2 u_lati;         // larghezza e altezza della cornice in pixel
uniform float u_cella;       // lato corto di una cella in pixel
uniform float u_apertura;    // 0 = cornice spenta, 1 = accesa
uniform float u_numGlifi;
uniform float u_tratto;      // spessore del bordo in pixel
uniform int u_effetto;
uniform int u_foglio;       // 0 = disegna solo la webcam, 1 = disegna un foglio stampato
uniform sampler2D u_sopra;   // la grafica del poster (titoli, margini) da mettere sopra la stampa
uniform int u_haSopra;
uniform int u_piatto;       // 1 = scatto: la stampa riempie tutto il canvas, raddrizzata

out vec4 colore;

const vec3 CARTA = vec3(0.945, 0.925, 0.886);
const vec3 NERO = vec3(0.07, 0.07, 0.08);
const vec3 ROSSO = vec3(0.91, 0.25, 0.165);
const vec3 BLU = vec3(0.12, 0.24, 0.84);

// Colore della webcam in un punto dello schermo (specchiata, come un selfie).
vec3 webcam(vec2 p) {
  vec2 uv = (p - u_videoPos) / u_videoDim;
  uv.x = 1.0 - uv.x;
  return texture(u_video, uv).rgb;
}

// Quanto è scuro un punto: 0 = chiaro, 1 = scuro. È il numero che guida tutto.
float scuro(vec2 p) {
  float luce = dot(webcam(p), vec3(0.299, 0.587, 0.114));
  return 1.0 - smoothstep(0.08, 0.85, luce);
}

// Da posizione dentro la cornice (0..1, 0..1) a pixel dello schermo.
vec2 daCornice(vec2 uv) {
  return mix(mix(u_a, u_b, uv.x), mix(u_d, u_c, uv.x), uv.y);
}

float croce(vec2 a, vec2 b) {
  return a.x * b.y - a.y * b.x;
}

vec2 risolvi(float v, vec2 e, vec2 f, vec2 g, vec2 h) {
  vec2 den = e + g * v;
  float u = abs(den.x) > abs(den.y) ? (h.x - f.x * v) / den.x : (h.y - f.y * v) / den.y;
  return vec2(u, v);
}

// Il contrario: da pixel dello schermo a posizione dentro la cornice.
// Se il pixel è fuori dalla cornice restituisce un valore fuori da 0..1.
// (formula nota come "inverse bilinear", di Inigo Quilez)
vec2 inCornice(vec2 p) {
  vec2 e = u_b - u_a;
  vec2 f = u_d - u_a;
  vec2 g = u_a - u_b + u_c - u_d;
  vec2 h = p - u_a;
  float k2 = croce(g, f);
  float k1 = croce(e, f) + croce(h, g);
  float k0 = croce(h, e);
  if (abs(k2) < 0.001 * abs(k1) + 0.0001) {
    return risolvi(-k0 / k1, e, f, g, h);
  }
  float w = k1 * k1 - 4.0 * k0 * k2;
  if (w < 0.0) return vec2(-1.0);
  w = sqrt(w);
  // l'equazione ha due soluzioni: teniamo quella che cade dentro la cornice
  vec2 uv = risolvi((-k1 - w) / (2.0 * k2), e, f, g, h);
  if (uv.x < 0.0 || uv.x > 1.0 || uv.y < 0.0 || uv.y > 1.0) {
    uv = risolvi((-k1 + w) / (2.0 * k2), e, f, g, h);
  }
  return uv;
}

// Un retino di punti: un pallino per cella, più grande dove l'immagine è scura.
// Le righe dispari sono spostate di mezza cella.
// fuoriRegistro: di quanti pixel questo inchiostro "sbaglia" la posizione.
// da, a: quale fascia di scuri stampa (0..1 = tutti).
float punto(vec2 g, vec2 fuoriRegistro, float da, float a) {
  float riga = floor(g.y);
  float spinta = 0.5 * mod(riga, 2.0);
  g.x += spinta;
  vec2 cella = floor(g);
  vec2 dentro = fract(g) - 0.5;
  vec2 centro = vec2(cella.x + 0.5 - spinta, cella.y + 0.5) / u_griglia;
  float s = smoothstep(da, a, scuro(daCornice(clamp(centro, 0.0, 1.0)) + fuoriRegistro));
  float raggio = sqrt(s) * 0.64;
  float sfuma = 1.2 / u_cella;
  return (1.0 - smoothstep(raggio - sfuma, raggio + sfuma, length(dentro))) * step(0.04, s);
}

void main() {
  // pixel dello schermo, con lo zero in alto a sinistra
  vec2 p = vec2(gl_FragCoord.x, u_schermo.y - gl_FragCoord.y);

  // Primo giro: solo la webcam, a tutto schermo.
  if (u_foglio == 0) {
    colore = vec4(webcam(p), 1.0);
    return;
  }

  // Giri successivi: un foglio alla volta. Tutto ciò che è fuori dal foglio
  // viene scartato, così resta visibile quello che c'era sotto.
  {
    vec2 uv = u_piatto == 1 ? p / u_schermo : inCornice(p);
    if (uv.x < 0.0 || uv.x > 1.0 || uv.y < 0.0 || uv.y > 1.0) discard;
    {
      vec2 g = uv * u_griglia;   // posizione misurata in celle
      float sfuma = 1.2 / u_cella;
      vec3 stampa = CARTA;

      if (u_effetto == 0) {
        // LETTERE: ogni cella guarda quanto è scura l'immagine al suo centro
        // e si stampa il carattere corrispondente.
        vec2 cella = floor(g);
        vec2 dentro = fract(g);
        float s = scuro(daCornice((cella + 0.5) / u_griglia));
        float quale = floor(pow(s, 0.75) * (u_numGlifi - 0.001));
        float inchiostro = texture(u_glifi, vec2((quale + dentro.x) / u_numGlifi, dentro.y)).r;
        stampa = mix(CARTA, NERO, inchiostro);
      } else if (u_effetto == 1) {
        // PUNTI: il retino, in rosso.
        stampa = mix(CARTA, ROSSO, punto(g, vec2(0.0), 0.0, 1.0));
      } else if (u_effetto == 2) {
        // LINEE: righe orizzontali che si ingrossano dove l'immagine è scura,
        // come in un'incisione.
        float riga = floor(g.y);
        float dalCentro = abs(fract(g.y) - 0.5);
        float s = scuro(daCornice(vec2(uv.x, (riga + 0.5) / u_griglia.y)));
        float meta = s * 0.46;
        float inchiostro = (1.0 - smoothstep(meta - sfuma, meta + sfuma, dalCentro)) * step(0.04, s);
        stampa = mix(CARTA, BLU, inchiostro);
      } else {
        // SOVRASTAMPA: due retini uno sopra l'altro. Il rosso stampa tutto,
        // il blu solo le parti più scure, ed è un po' fuori registro (spostato),
        // come succede nelle stampe vere. Dove si sovrappongono i colori si
        // moltiplicano e diventano un viola scuro.
        float rosso = punto(g, vec2(0.0), 0.0, 0.85);
        float blu = punto(g + vec2(0.37, 0.29), u_tratto * vec2(4.0, -2.5), 0.3, 1.0);
        stampa = CARTA * mix(vec3(1.0), ROSSO, rosso) * mix(vec3(1.0), BLU, blu);
      }

      // bordo sottile della cornice
      vec2 dalBordo = min(uv, 1.0 - uv) * u_lati;
      float bordo = min(dalBordo.x, dalBordo.y);
      stampa = mix(NERO, stampa, smoothstep(u_tratto, u_tratto + 1.5, bordo));

      // la grafica del poster va sopra alla stampa
      if (u_haSopra == 1) {
        vec4 sopra = texture(u_sopra, uv);
        stampa = mix(stampa, sopra.rgb, sopra.a);
      }

      colore = vec4(stampa, u_apertura);
    }
  }
}`
