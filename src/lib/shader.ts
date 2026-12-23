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
uniform int u_sfondo;        // 0 nero, 1 video scurito, 2 video
uniform int u_colore;        // 0 bianche, 1 verdi, 2 colore del video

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

void main() {
  // pixel dello schermo, con lo zero in alto a sinistra
  vec2 p = vec2(gl_FragCoord.x, u_schermo.y - gl_FragCoord.y);

  // Primo giro: solo la webcam, a tutto schermo.
  if (u_cornice == 0) {
    colore = vec4(webcam(p), 1.0);
    return;
  }

  // Secondo giro: la cornice. Tutto ciò che è fuori viene scartato.
  vec2 uv = inCornice(p);
  if (uv.x < 0.0 || uv.x > 1.0 || uv.y < 0.0 || uv.y > 1.0) discard;

  // La cornice è divisa in celle. Ogni cella guarda il colore della webcam
  // al proprio centro: più è luminoso, più "pieno" è il carattere che stampa.
  vec2 g = uv * u_griglia;
  vec2 cella = floor(g);
  vec2 dentro = fract(g);
  vec3 campione = webcam(daCornice((cella + 0.5) / u_griglia));
  float luce = smoothstep(0.05, 0.9, dot(campione, vec3(0.299, 0.587, 0.114)));
  float quale = floor(luce * (u_numGlifi - 0.001));
  float lettera = texture(u_glifi, vec2((quale + dentro.x) / u_numGlifi, dentro.y)).r;

  // cosa c'è dietro alle lettere
  vec3 qui = webcam(p);
  vec3 fondo = vec3(0.02);
  if (u_sfondo == 1) fondo = qui * 0.22;
  if (u_sfondo == 2) fondo = qui;

  // di che colore sono le lettere
  vec3 tinta = BIANCO;
  if (u_colore == 1) tinta = VERDE;
  if (u_colore == 2) {
    // il colore del video, schiarito perché si stacchi dallo sfondo
    float massimo = max(max(campione.r, campione.g), max(campione.b, 0.05));
    tinta = mix(campione, campione / massimo, 0.75);
  }

  vec3 col = mix(fondo, tinta, lettera);

  // il contorno sottile, dello stesso colore delle lettere
  vec3 filo = u_colore == 1 ? VERDE : BIANCO;
  vec2 dalBordo = min(uv, 1.0 - uv) * u_lati;
  float bordo = min(dalBordo.x, dalBordo.y);
  col = mix(filo, col, smoothstep(u_tratto, u_tratto + 1.5, bordo));

  colore = vec4(col, u_apertura);
}`
