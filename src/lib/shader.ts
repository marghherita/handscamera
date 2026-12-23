// Lo shader è un piccolo programma che gira sulla scheda video e decide il
// colore di OGNI pixel, 60 volte al secondo.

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
uniform float u_apertura;    // 0 = cornice spenta, 1 = accesa
uniform float u_numGlifi;
uniform float u_tratto;      // spessore del contorno in pixel
uniform int u_cornice;       // 0 = disegna solo la webcam, 1 = disegna la cornice
uniform int u_sfondo;        // 0 nero, 1 video scurito
uniform int u_colore;        // 0 bianche, 1 verdi, 2 colore del video
uniform float u_sciolto;     // 0 = cornice intera, 1 = del tutto sciolta
uniform int u_tipo;          // 0 colata, 1 cera, 2 caduta
uniform float u_estesa;      // di quante volte la cornice va allungata in basso per arrivare in fondo allo schermo

out vec4 colore;

const vec3 BIANCO = vec3(0.96, 0.95, 0.92);
const vec3 VERDE = vec3(0.25, 1.0, 0.45);

// Colore della webcam in un punto dello schermo (specchiata, come un selfie).
vec3 webcam(vec2 p) {
  vec2 uv = (p - u_videoPos) / u_videoDim;
  uv.x = 1.0 - uv.x;
  return texture(u_video, uv).rgb;
}

// Da posizione dentro la cornice (0..1, 0..1) a pixel dello schermo.
vec2 daCornice(vec2 uv) {
  return mix(mix(u_a, u_b, uv.x), mix(u_d, u_c, uv.x), uv.y);
}

// Numeri "a caso" ma sempre uguali per lo stesso ingresso: servono per dare a
// ogni colonna e a ogni lettera un comportamento suo.
float caso(float n) {
  return fract(sin(n * 127.1) * 43758.5453);
}
float caso2(vec2 n) {
  return fract(sin(dot(n, vec2(127.1, 311.7))) * 43758.5453);
}
// come caso(), ma che cambia dolcemente tra un numero e il successivo
float onda(float x) {
  float i = floor(x);
  float f = fract(x);
  f = f * f * (3.0 - 2.0 * f);
  return mix(caso(i), caso(i + 1.0), f);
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
vec2 inCornice(vec2 p, vec2 c, vec2 d) {
  vec2 e = u_b - u_a;
  vec2 f = d - u_a;
  vec2 g = u_a - u_b + c - d;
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

void main() {
  // pixel dello schermo, con lo zero in alto a sinistra
  vec2 p = vec2(gl_FragCoord.x, u_schermo.y - gl_FragCoord.y);

  // Primo giro: solo la webcam, a tutto schermo.
  if (u_cornice == 0) {
    colore = vec4(webcam(p), 1.0);
    return;
  }

  // Secondo giro: la cornice. Per far colare le lettere fuori dal bordo, la
  // zona in cui si disegna è la cornice allungata verso il basso (u_estesa volte).
  vec2 dLungo = u_a + (u_d - u_a) * u_estesa;
  vec2 cLungo = u_b + (u_c - u_b) * u_estesa;
  vec2 uv = inCornice(p, cLungo, dLungo);
  if (uv.x < 0.0 || uv.x > 1.0 || uv.y < 0.0 || uv.y > 1.0) discard;
  uv.y *= u_estesa; // ora y = 1 è il bordo basso della cornice vera, oltre 1 è "sotto"

  float t = u_sciolto;
  vec2 origine = uv;          // da quale punto della cornice arriva la lettera che sta qui
  bool vuoto = false;         // qui non c'è nessuna lettera
  bool dentro = uv.y <= 1.0;  // questo pixel è dentro la sagoma della cornice
  float colonna = floor(uv.x * u_griglia.x);
  float righe = u_griglia.y;

  if (t > 0.0) {
    if (u_tipo == 0) {
      // COLATA: ogni colonna di lettere scivola giù con la sua velocità.
      // Il riquadro resta fermo, le lettere gocciolano oltre il bordo.
      float profilo = mix(onda(colonna * 0.13), caso(colonna), 0.35);
      float giu = t * t * (0.06 + (u_estesa - 0.4) * profilo);
      origine.y = uv.y - giu;
      vuoto = origine.y < 0.0 || origine.y > 1.0;
    } else if (u_tipo == 1) {
      // CERA: tutta la sagoma si affloscia. Il bordo basso si allunga in
      // gocce e le lettere si stirano con lui. Chi sta in basso si allunga di più.
      float goccia = onda(uv.x * 5.0 + 3.0);
      float allunga = t * t * (3.0 - 2.0 * t) * (0.1 + (u_estesa - 0.7) * goccia * goccia * goccia);
      // cerchiamo y0 tale che  y0 + allunga * y0^3 = y  (qualche passo di Newton)
      float y0 = min(uv.y, 1.0);
      for (int i = 0; i < 6; i++) {
        y0 -= (y0 + allunga * y0 * y0 * y0 - uv.y) / (1.0 + 3.0 * allunga * y0 * y0);
      }
      if (y0 > 1.0) discard;
      origine.y = y0;
      dentro = true;
    } else {
      // CADUTA: ogni lettera si stacca per conto suo (prima quelle in basso)
      // e cade fino in fondo allo schermo. Per sapere quale lettera è arrivata
      // su questo pixel si provano, una a una, quelle della stessa colonna.
      float qui = uv.y * righe;                     // altezza di questo pixel, in righe
      float fondo = (u_estesa - 1.0) * righe;       // quanta strada c'è fino al pavimento
      float spinta = fondo / (0.25 * 0.25);         // gravità: 1/4 del tempo per arrivare giù
      vuoto = true;
      float r = min(floor(qui), righe - 1.0);
      for (int i = 0; i < 400; i++) {
        if (r < 0.0 || r + fondo + 1.0 <= qui) break;
        float parte = (1.0 - r / righe) * 0.45 + caso2(vec2(colonna, r)) * 0.3;
        float dt = max(0.0, t - parte);
        float caduta = min(dt * dt * spinta, fondo);
        if (r + caduta <= qui && qui < r + caduta + 1.0) {
          origine.y = (qui - caduta) / righe;
          vuoto = false;
          break;
        }
        r -= 1.0;
      }
    }
  }

  // La cornice è divisa in celle. Ogni cella guarda il colore della webcam
  // al proprio centro: più è luminoso, più "pieno" è il carattere che stampa.
  vec2 g = origine * u_griglia;
  vec2 cella = floor(g);
  vec2 nellaCella = fract(g);
  vec3 campione = webcam(daCornice((cella + 0.5) / u_griglia));
  float luce = smoothstep(0.05, 0.9, dot(campione, vec3(0.299, 0.587, 0.114)));
  float quale = floor(luce * (u_numGlifi - 0.001));
  float lettera = vuoto ? 0.0 : texture(u_glifi, vec2((quale + nellaCella.x) / u_numGlifi, nellaCella.y)).r;

  // di che colore sono le lettere
  vec3 tinta = BIANCO;
  if (u_colore == 1) tinta = VERDE;
  if (u_colore == 2) {
    // il colore del video, schiarito perché si stacchi dallo sfondo
    float massimo = max(max(campione.r, campione.g), max(campione.b, 0.05));
    tinta = mix(campione, campione / massimo, 0.75);
  }

  // Sotto la cornice non c'è sfondo: si vedono solo le lettere che colano.
  if (!dentro) {
    if (lettera < 0.02) discard;
    colore = vec4(tinta, lettera * u_apertura);
    return;
  }

  // cosa c'è dietro alle lettere: nero, oppure la webcam scurita
  vec3 fondo = u_sfondo == 1 ? webcam(p) * 0.22 : vec3(0.02);
  vec3 col = mix(fondo, tinta, lettera);

  // il contorno sottile, dello stesso colore delle lettere
  vec3 filo = u_colore == 1 ? VERDE : BIANCO;
  vec2 riferimento = u_tipo == 1 ? origine : uv; // nella cera il bordo segue la sagoma sciolta
  vec2 dalBordo = min(riferimento, 1.0 - riferimento) * u_lati;
  float bordo = min(dalBordo.x, dalBordo.y);
  col = mix(filo, col, smoothstep(u_tratto, u_tratto + 1.5, bordo));

  colore = vec4(col, u_apertura);
}`
