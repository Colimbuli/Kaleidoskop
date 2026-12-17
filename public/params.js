// Gemeinsame Logik für Browser, Server und Tests:
// Parameter, Paletten, Validierung, KI-Prompts, Antwort-Parser, GLSL-Prüfung.
// Keine Abhängigkeiten, kein DOM. Wird für Perchance in perchance/app.html eingebaut.

export const PATTERNS = ["fraktal", "tunnel", "plasma", "spirale", "julia", "wellen", "eigenes", "bild", "linien"];
export const BILDPROMPT_MAX = 500;

// Laser-Ebene: liegt über jedem Muster (Bildschirmkoordinaten, nicht gespiegelt)
export const LASER_MODI = {
  faecher: "Lasershow: Strahlenfächer von unten, schwenkend und sich kreuzend",
  scanner: "wandernde, sich kreuzende Lichtlinien quer über das Bild",
  kranz: "Strahlenkranz: Strahlen schießen aus der Mitte nach außen",
};
export const LASER_FARBEN = ["gruen", "rot", "blau", "weiss", "regenbogen", "palette"];

// Kosinus-Paletten nach Inigo Quilez: color(t) = a + b * cos(2π(c*t + d))
export const PALETTES = {
  neon:      { a: [0.5, 0.5, 0.5], b: [0.5, 0.5, 0.5], c: [1.0, 1.0, 1.0], d: [0.00, 0.33, 0.67] },
  acid:      { a: [0.5, 0.5, 0.5], b: [0.5, 0.5, 0.5], c: [2.0, 1.0, 0.0], d: [0.50, 0.20, 0.25] },
  sunset:    { a: [0.8, 0.5, 0.4], b: [0.2, 0.4, 0.2], c: [2.0, 1.0, 1.0], d: [0.00, 0.25, 0.25] },
  ozean:     { a: [0.2, 0.5, 0.6], b: [0.2, 0.4, 0.4], c: [1.0, 1.0, 1.0], d: [0.30, 0.20, 0.20] },
  feuer:     { a: [0.6, 0.3, 0.1], b: [0.5, 0.4, 0.1], c: [1.0, 1.0, 1.0], d: [0.00, 0.10, 0.20] },
  lila:      { a: [0.5, 0.3, 0.6], b: [0.5, 0.3, 0.4], c: [1.0, 1.0, 1.0], d: [0.80, 0.90, 0.30] },
  toxisch:   { a: [0.4, 0.6, 0.2], b: [0.4, 0.4, 0.3], c: [1.0, 2.0, 1.0], d: [0.30, 0.00, 0.60] },
  mono:      { a: [0.5, 0.5, 0.5], b: [0.5, 0.5, 0.5], c: [1.0, 1.0, 1.0], d: [0.00, 0.00, 0.00] },
  // Farben aus dem aktuellen Bild (Verlauf als Textur); ohne Bild wie neon
  bild:      { a: [0.5, 0.5, 0.5], b: [0.5, 0.5, 0.5], c: [1.0, 1.0, 1.0], d: [0.00, 0.33, 0.67] },
};

// Numerische Parameter: Bereich, Schritt, Default, Bedeutung (die Bedeutung geht auch an die KI).
export const SLIDERS = {
  speed:      { label: "Geschwindigkeit", min: 0,    max: 3,    step: 0.01, def: 0.6,  desc: "Animationstempo" },
  zoom:       { label: "Zoom",            min: 0.2,  max: 5,    step: 0.01, def: 1.0,  desc: "Vergrößerung; größer = feinere Strukturen" },
  symmetry:   { label: "Symmetrie",       min: 1,    max: 16,   step: 1,    def: 6,    desc: "Kaleidoskop-Segmente (Ganzzahl), 1 = keine Spiegelung" },
  warp:       { label: "Verzerrung",      min: 0,    max: 2,    step: 0.01, def: 0.4,  desc: "Fließende Verbiegung des Raums" },
  twist:      { label: "Drall",           min: 0,    max: 3,    step: 0.01, def: 0.5,  desc: "Verdrehung zum Zentrum hin, Strudel-Effekt" },
  detail:     { label: "Detailgrad",      min: 1,    max: 12,   step: 1,    def: 6,    desc: "Iterationen/Frequenzen (Ganzzahl), höher = komplexer" },
  mix:        { label: "Überblendung A→B",min: 0,    max: 1,    step: 0.01, def: 0.0,  desc: "0 = nur Muster A, 1 = nur Muster B" },
  hueShift:   { label: "Farbverschiebung",min: 0,    max: 1,    step: 0.01, def: 0.0,  desc: "Verschiebt die Palette" },
  colorSpeed: { label: "Farbtempo",       min: 0,    max: 2,    step: 0.01, def: 0.2,  desc: "Wie schnell die Farben durchlaufen" },
  saturation: { label: "Sättigung",       min: 0,    max: 1.5,  step: 0.01, def: 1.0,  desc: "0 = grau, >1 = übersättigt" },
  contrast:   { label: "Kontrast",        min: 0.5,  max: 2.5,  step: 0.01, def: 1.2,  desc: "Härte der Übergänge" },
  pulse:      { label: "Pulsieren",       min: 0,    max: 1,    step: 0.01, def: 0.2,  desc: "Rhythmisches Helligkeitspulsieren" },
  feedback:   { label: "Nachleuchten",    min: 0,    max: 0.97, step: 0.01, def: 0.6,  desc: "Spuren vorheriger Frames, Sog nach innen" },
  laser:       { label: "Laser",          min: 0,    max: 1.5,  step: 0.01, def: 0,    desc: "Helligkeit der Laser-Ebene, 0 = aus", gruppe: "laser" },
  laserAnzahl: { label: "Strahlen",       min: 1,    max: 24,   step: 1,    def: 8,    desc: "Anzahl der Laserstrahlen (Ganzzahl)", gruppe: "laser" },
  laserBreite: { label: "Strahlbreite",   min: 0,    max: 1,    step: 0.01, def: 0.3,  desc: "0 = haarfein, 1 = breit", gruppe: "laser" },
  laserTempo:  { label: "Schwenktempo",   min: 0,    max: 3,    step: 0.01, def: 0.6,  desc: "Wie schnell die Strahlen schwenken und wandern", gruppe: "laser" },
  laserDunst:  { label: "Dunst",          min: 0,    max: 1,    step: 0.01, def: 0.5,  desc: "Nebel, durch den die Strahlen sichtbar werden; 0 = klare Linien", gruppe: "laser" },
  laserDunkel: { label: "Abdunkeln",      min: 0,    max: 1,    step: 0.01, def: 0.5,  desc: "Dunkelt das Muster unter den Lasern ab, damit die Strahlen leuchten; 1 = schwarzer Hintergrund", gruppe: "laser" },
};

export function defaultState() {
  const s = { patternA: "fraktal", patternB: "tunnel", palette: "neon", laserModus: "faecher", laserFarbe: "gruen" };
  for (const [k, d] of Object.entries(SLIDERS)) s[k] = d.def;
  return s;
}

// Klemmt und bereinigt einen (teilweise) gelieferten Zustand. Unbekannte Werte fallen auf `base` zurück.
export function sanitize(input, base = defaultState()) {
  const out = { ...base };
  if (!input || typeof input !== "object") return out;
  for (const [k, d] of Object.entries(SLIDERS)) {
    const v = Number(input[k]);
    if (input[k] !== null && input[k] !== "" && Number.isFinite(v)) {
      let c = Math.min(d.max, Math.max(d.min, v));
      if (d.step === 1) c = Math.round(c);
      out[k] = c;
    }
  }
  if (PATTERNS.includes(input.patternA)) out.patternA = input.patternA;
  if (PATTERNS.includes(input.patternB)) out.patternB = input.patternB;
  if (Object.hasOwn(PALETTES, input.palette)) out.palette = input.palette;
  if (Object.hasOwn(LASER_MODI, input.laserModus)) out.laserModus = input.laserModus;
  if (LASER_FARBEN.includes(input.laserFarbe)) out.laserFarbe = input.laserFarbe;
  return out;
}

export function randomState() {
  const pick = (a) => a[Math.floor(Math.random() * a.length)];
  // "bild" und die Bildpalette nur, wenn der Nutzer sie wählt: ohne Bild zeigen sie nur Ersatzrauschen
  const muster = PATTERNS.filter((m) => m !== "bild");
  const s = {
    patternA: pick(muster),
    patternB: pick(muster),
    palette: pick(Object.keys(PALETTES).filter((k) => k !== "bild")),
    laserModus: pick(Object.keys(LASER_MODI)),
    laserFarbe: pick(LASER_FARBEN),
  };
  for (const [k, d] of Object.entries(SLIDERS)) {
    s[k] = d.min + Math.random() * (d.max - d.min);
  }
  s.speed = Math.min(s.speed, 1.5);
  if (Math.random() < 0.7) s.laser = 0;     // Laser nur manchmal
  s.feedback = Math.min(s.feedback, 0.85);
  return sanitize(s);
}

// ---------- Eigenes Muster (GLSL) ----------

export const GLSL_MAX_ZEICHEN = 4000;
export const GLSL_MAX_SCHLEIFE = 64;    // Obergrenze je for-Schleife
export const GLSL_MAX_KOSTEN = 512;     // Iterationen pro Pixel, verschachtelte Schleifen multipliziert
export const REGLER_MAX = 4;

// Teure Bausteine zählen bei der Kostenprüfung wie so viele Schleifendurchläufe.
const BAUSTEIN_KOSTEN = { fbm: 8, voronoi: 9 };

export const GLSL_STANDARD = `vec2 eigenes(vec2 p, float t) {
  float r = length(p);
  float a = atan(p.y, p.x);
  float v = sin(10.0 * r - t * 2.0) * cos(5.0 * a + t);
  return vec2(r * 0.5 + v * 0.2, 0.6 + 0.4 * v);
}`;

// Bausteine, die jedem eigenen Muster zur Verfügung stehen. Steht im Shader vor dem KI-Code,
// nach den Uniforms (uPa..uPd, uHue, uClock, uColorSpeed, uDetail) und rot()/fold()/TAU.
// Hashes nach Dave Hoskins ("Hash without Sine", MIT): ohne sin(), daher auch auf Handy-GPUs stabil.
export const GLSL_BAUSTEINE = `const float PI = 3.14159265;
uniform float regler1, regler2, regler3, regler4;
uniform sampler2D uBild0, uBild1, uPalTex;
uniform float uBildMix, uBildDa, uPalBild;

vec3 palette(float x) {
  x += uHue + uClock * uColorSpeed * 0.1;
  if (uPalBild > 0.5) return texture(uPalTex, vec2(fract(x), 0.5)).rgb;
  return uPa + uPb * cos(TAU * (uPc * x + uPd));
}
vec3 hsv2rgb(vec3 c) {
  vec3 k = clamp(abs(mod(c.x * 6.0 + vec3(0.0, 4.0, 2.0), 6.0) - 3.0) - 1.0, 0.0, 1.0);
  return c.z * mix(vec3(1.0), k, c.y);
}
float hash21(vec2 p) {
  vec3 q = fract(vec3(p.xyx) * 0.1031);
  q += dot(q, q.yzx + 33.33);
  return fract((q.x + q.y) * q.z);
}
vec2 hash22(vec2 p) {
  vec3 q = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973));
  q += dot(q, q.yzx + 33.33);
  return fract((q.xx + q.yz) * q.zy);
}
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash21(i), hash21(i + vec2(1.0, 0.0)), u.x),
             mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), u.x), u.y);
}
float fbm(vec2 p, int oktaven) {
  float v = 0.0, a = 0.5, s = 0.0;
  for (int i = 0; i < 8; i++) {
    if (i >= oktaven) break;
    v += a * noise(p); s += a;
    p = rot(0.5) * p * 2.03 + vec2(1.7, 9.2);
    a *= 0.5;
  }
  return v / max(s, 1e-4);
}
float fbm(vec2 p, float oktaven) { return fbm(p, int(oktaven)); }
float fbm(vec2 p) { return fbm(p, 5); }
vec3 voronoi(vec2 p) {
  vec2 n = floor(p), f = fract(p);
  float d1 = 8.0, d2 = 8.0, id = 0.0;
  for (int j = -1; j <= 1; j++) {
    for (int i = -1; i <= 1; i++) {
      vec2 g = vec2(float(i), float(j));
      float d = length(g + hash22(n + g) - f);
      if (d < d1) { d2 = d1; d1 = d; id = hash21(n + g + 0.37); }
      else if (d < d2) { d2 = d; }
    }
  }
  return vec3(d1, d2 - d1, id);
}
vec2 polar(vec2 p) { return vec2(length(p), atan(p.y, p.x)); }
vec2 tile(vec2 p, float n) { return fract(p * n) - 0.5; }
float sdCircle(vec2 p, float r) { return length(p) - r; }
float sdBox(vec2 p, vec2 b) { vec2 d = abs(p) - b; return length(max(d, 0.0)) + min(max(d.x, d.y), 0.0); }
float sdSegment(vec2 p, vec2 a, vec2 b) {
  vec2 pa = p - a, ba = b - a;
  return length(pa - ba * clamp(dot(pa, ba) / dot(ba, ba), 0.0, 1.0));
}
float sdStar(vec2 p, float r, float n, float tiefe) {
  float a = atan(p.y, p.x);
  return length(p) - r * (1.0 - tiefe * abs(sin(a * n * 0.5)));
}
float band(float d, float breite) { return 1.0 - smoothstep(0.0, breite, abs(d)); }
float glow(float d, float staerke) { return staerke / (abs(d) + staerke); }
// Aktuelles Bild: p etwa -1..1 deckt das Bild ab, außerhalb gespiegelt. Ohne Bild weiches Farbrauschen.
vec3 bild(vec2 p) {
  vec2 uv = p * 0.5 + 0.5;
  if (uBildDa < 0.5) return palette(fbm(p * 1.5, 4) * 1.5) * 0.8;
  vec3 a = texture(uBild0, uv).rgb;
  return uBildMix > 0.001 ? mix(a, texture(uBild1, uv).rgb, uBildMix) : a;
}
float bildHell(vec2 p) { return dot(bild(p), vec3(0.299, 0.587, 0.114)); }
`;

// Beispiele für den Prompt. Jedes ist getestet (Prüfung + WebGL-Kompilat) und nutzt eine andere Technik.
export const BEISPIELE = [
  {
    titel: "organisch: Rauschen verbiegt Rauschen (Rauch, Marmor)",
    regler: [{ name: "Verwirbelung", min: 0, max: 4, wert: 2, ganz: false }, { name: "Körnung", min: 1, max: 6, wert: 2.5, ganz: false }],
    code: `vec2 eigenes(vec2 p, float t) {
  vec2 s = p * regler2;
  vec2 q = vec2(fbm(s + t * 0.1, 5), fbm(s - t * 0.12 + 3.1, 5));
  float f = fbm(s + q * regler1 + t * 0.05, 6);
  float adern = band(f - 0.5, 0.04);
  return vec2(f * 1.5 + q.x * 0.6, 0.15 + 0.7 * smoothstep(0.3, 0.9, f) + 0.5 * adern);
}`,
  },
  {
    titel: "zellulär: Voronoi mit leuchtenden Kanten (Gewebe, Waben)",
    regler: [{ name: "Zellen", min: 2, max: 14, wert: 6, ganz: false }, { name: "Kantenstärke", min: 0.01, max: 0.2, wert: 0.05, ganz: false }],
    code: `vec2 eigenes(vec2 p, float t) {
  vec3 v = voronoi(p * regler1 + vec2(t * 0.3, sin(t * 0.2)));
  float kante = band(v.y, regler2);
  float kern = 1.0 - smoothstep(0.0, 0.35, v.x);
  float puls = 0.5 + 0.5 * sin(t * 2.0 + v.z * TAU);
  return vec2(v.z + t * 0.03, kante + 0.6 * kern * puls);
}`,
  },
  {
    titel: "Neon-Lagen in eigenen Farben: Sterne mit glow (Farbvariante)",
    regler: [{ name: "Zacken", min: 3, max: 12, wert: 5, ganz: true }, { name: "Lagen", min: 2, max: 8, wert: 6, ganz: true }],
    code: `vec3 eigenesFarbe(vec2 p, float t) {
  vec3 col = vec3(0.0);
  for (int i = 0; i < 8; i++) {
    float fi = float(i);
    if (fi >= regler2) break;
    vec2 q = rot(t * (0.1 + fi * 0.04) * (mod(fi, 2.0) - 0.5)) * p;
    float d = sdStar(q, 0.15 + fi * 0.11, regler1, 0.45);
    col += palette(fi / regler2 + t * 0.05) * glow(d, 0.006) * 0.8;
  }
  return col;
}`,
  },
  {
    titel: "Tunnel aus Kacheln: Polarkoordinaten + tile + sdBox",
    regler: [{ name: "Segmente", min: 3, max: 24, wert: 10, ganz: true }, { name: "Sog", min: 0, max: 2, wert: 0.6, ganz: false }],
    code: `vec2 eigenes(vec2 p, float t) {
  vec2 pr = polar(p);
  vec2 uv = vec2(0.3 / pr.x + t * regler2, pr.y / TAU * regler1);
  vec2 g = tile(uv, 1.0);
  float zufall = hash21(floor(uv));
  float d = sdBox(rot(t + zufall * TAU) * g, vec2(0.25 + 0.1 * zufall));
  float licht = band(d, 0.04) + 0.6 * glow(d, 0.03);
  return vec2(zufall + floor(uv.x) * 0.1, clamp(licht, 0.0, 1.0) * smoothstep(0.02, 0.3, pr.x));
}`,
  },
];

// Anregungen, damit nicht jedes Muster gleich aussieht. Die App wählt pro Anfrage eine zufällig.
export const ANREGUNGEN = [
  "Domain-Warping: fbm verbiegt die Koordinaten für ein zweites fbm, fließend wie Rauch, Öl oder Marmor",
  "Voronoi-Zellen mit leuchtenden Kanten, jede Zelle mit eigener Farbe (v.z) und eigenem Puls",
  "Polarkoordinaten mit tile: ein Tunnel oder Ring aus wiederholten Formen",
  "viele überlagerte Ringe oder Sterne mit glow, jede Lage eigene Drehrichtung und Farbe",
  "Kachelmuster mit tile, in jeder Kachel eine Form, deren Größe und Drehung von hash21(Kachelnummer) abhängt",
  "Linien mit sdSegment zwischen wandernden Punkten: ein sich bewegendes Netz oder Sternbild",
  "konzentrische Wellen, deren Radius mit fbm gestört wird, wie Wasser oder Holzmaserung",
  "Moiré: zwei feine Streifen- oder Ringmuster, leicht gegeneinander verdreht, überlagert",
  "iteriertes Falten in einer Schleife (abs, rot, Skalieren) für kristalline Fraktale",
  "Farbvariante eigenesFarbe mit hsv2rgb: mehrere Ebenen in verschiedenen Farben, additiv gemischt",
  "Blüte aus mehreren sdStar-Lagen mit vielen Blättern, die mit der Zeit atmen und sich gegeneinander drehen",
  "leuchtende Partikel: in einer Schleife viele kleine Kreise auf Kreis- oder Spiralbahnen (hash21 für Startwerte), mit glow",
];
export function zufallsAnregung() {
  return ANREGUNGEN[Math.floor(Math.random() * ANREGUNGEN.length)];
}

const BAUSTEIN_DOKU = `vec3 palette(float x)                 aktuelle Palette, Periode 1.0
vec3 hsv2rgb(vec3 hsv)                Farbton/Sättigung/Helligkeit 0..1
float hash21(vec2 p), vec2 hash22(vec2 p)   Zufallswerte 0..1, z. B. pro Kachel: hash21(floor(p * 5.0))
float noise(vec2 p)                   weiches Rauschen 0..1
float fbm(vec2 p, int oktaven)        geschichtetes Rauschen 0..1, oktaven 1..8 (auch fbm(p) = 5 Oktaven)
vec3 voronoi(vec2 p)                  Zellen: x = Abstand zum Zellpunkt, y = Abstand zur Zellkante, z = Zufallswert der Zelle 0..1
vec2 polar(vec2 p)                    (Radius, Winkel -PI..PI)
vec2 tile(vec2 p, float n)            Wiederholung: fract(p * n) - 0.5; Kachelnummer mit floor(p * n)
float sdCircle(vec2 p, float r)       Abstandsfunktionen: < 0 innen, 0 auf dem Rand, > 0 außen
float sdBox(vec2 p, vec2 halbeGroesse)
float sdSegment(vec2 p, vec2 a, vec2 b)
float sdStar(vec2 p, float r, float zacken, float tiefe)   tiefe 0..1
float band(float d, float breite)     scharfe Linie entlang d = 0 (1 auf der Linie, 0 daneben)
float glow(float d, float staerke)    weiches Leuchten um d = 0, staerke 0.002..0.05
vec3 bild(vec2 p)                     Farbe des aktuellen Bildes; p -1..1 deckt das Bild ab, außerhalb gespiegelt. Ohne Bild weiches Farbrauschen.
float bildHell(vec2 p)                Helligkeit des Bildes 0..1, z. B. als Maske oder zum Verbiegen: bild(p + 0.1 * vec2(fbm(p * 3.0 + t * 0.2)))
mat2 rot(float winkel), vec2 fold(vec2 p, float n), Konstanten PI und TAU, float uDetail (Detailgrad 1..12)
Ring: abs(sdCircle(p, r)) - dicke. Umriss statt Fläche: band(d, 0.02) statt d < 0.0.`;

const GLSL_VERTRAG = `EIGENES MUSTER (GLSL ES 3.0)

WANN: Bei jeder neuen Szene oder Stimmung programmierst du ein neues eigenes Muster und setzt patternA auf "eigenes" und mix auf 0. Keinen neuen Code bei reinen Anpassungen am Bestehenden ("schneller", "mehr Rot", "mehr Blätter"): dann nur Parameter oder Musterregler ändern und glsl leer lassen. Die eingebauten Muster nur, wenn der Nutzer sie nennt.

ZWEI FORMEN (genau eine davon schreiben):
1. vec2 eigenes(vec2 p, float t)      Rückgabe vec2(farbindex, helligkeit). farbindex läuft durch die Palette (Periode 1.0), helligkeit 0..1. Palette, Farbverschiebung und Farbtempo wirken.
2. vec3 eigenesFarbe(vec2 p, float t) Rückgabe RGB 0..1, du bestimmst die Farben selbst (gerne mit palette() oder hsv2rgb()).
p: Bildkoordinate etwa -1..1, bereits gezoomt, verdreht und kaleidoskopisch gespiegelt. t: Zeit in Sekunden, schon mit Geschwindigkeit skaliert.

BAUSTEINE (schon definiert, einfach aufrufen, nicht neu schreiben):
${BAUSTEIN_DOKU}

MUSTERREGLER: Bis zu ${REGLER_MAX} eigene Schieberegler pro Muster. Im Code heißen sie regler1 bis regler4 (float, schon deklariert, nicht selbst deklarieren). Im JSON-Feld "regler" beschreibst du sie in derselben Reihenfolge: {"name": kurzer deutscher Name, "min": Zahl, "max": Zahl, "wert": Startwert, "ganz": true für Anzahlen}. Gib Regler für die prägenden Eigenschaften (Anzahl Blätter, Zellgröße, Linienstärke, Verwirbelung …). Bei Folgewünschen wie "mehr Blätter" änderst du nur "wert" im Feld "regler". Ohne eigenes Muster: "regler": [].

GESTALTUNG (wichtig, sonst sieht alles gleich aus):
- Kein Muster nur aus ein paar sin/cos-Wellen. Kombiniere mindestens zwei Techniken aus den Bausteinen (Formen + Rauschen, Kacheln + Glow, Voronoi + Polarkoordinaten …).
- Detail auf mehreren Größen: grobe Struktur plus feine Textur oder Linien.
- Kontrast: dunkle Bereiche zulassen. Leuchtende Linien, Kanten und Formen auf dunklem Grund wirken am stärksten. Helligkeit nicht überall nahe 1.
- Bewegung über t, nicht alles gleich schnell: langsame Grundbewegung, schnellere Details.
- Farbindex räumlich variieren (Radius, Zelle, Ebene), damit mehrere Farben der Palette sichtbar werden.
- Jedes neue Muster anders als das aktuelle: andere Technik, andere Formen.
- Zum eigenen Muster passen meist warp und twist unter 0.4 und feedback 0.3 bis 0.7; symmetry passend zum Motiv (1 = keine Spiegelung).

REGELN FÜR DEN CODE:
- Eigene Hilfsfunktionen sind erlaubt, wenn sie vor der Hauptfunktion stehen und anders heißen als die Bausteine.
- Verboten: while, do, uniform, texture, main, #-Direktiven, gl_-Variablen.
- for-Schleifen nur in der Form for (int i = 0; i < 32; i++) mit fester Zahl als Grenze, höchstens ${GLSL_MAX_SCHLEIFE}. Verschachtelte Schleifen zusammen höchstens ${GLSL_MAX_KOSTEN} Durchläufe; fbm zählt als 8, voronoi als 9 Durchläufe. Eine variable Anzahl: feste Grenze plus if (float(i) >= regler1) break;
- Floats immer mit Punkt schreiben: 1.0 statt 1. Keine impliziten int/float-Umwandlungen: float(i) benutzen.
- Höchstens ${GLSL_MAX_ZEICHEN} Zeichen.

BEISPIELE (nicht kopieren, sondern als Maßstab für Qualität nehmen):
${BEISPIELE.map((b, i) => `--- ${i + 1}. ${b.titel}\n"regler": ${JSON.stringify(b.regler)}\n${b.code}`).join("\n")}`;

// Klemmt die Musterregler der KI. Liefert ein Array mit höchstens REGLER_MAX Einträgen
// { name, min, max, wert, ganz } oder null, wenn gar keine Liste geliefert wurde.
export function sanitizeRegler(liste) {
  if (!Array.isArray(liste)) return null;
  const aus = [];
  for (let i = 0; i < Math.min(liste.length, REGLER_MAX); i++) {
    const r = liste[i] && typeof liste[i] === "object" ? liste[i] : {};
    const zahl = (v, def) => {
      const n = Number(v);
      return v !== null && v !== "" && Number.isFinite(n) ? Math.max(-1000, Math.min(1000, n)) : def;
    };
    const ganz = r.ganz === true || r.ganz === "true";
    let min = zahl(r.min, 0);
    let max = zahl(r.max, 1);
    if (min > max) [min, max] = [max, min];
    if (ganz) { min = Math.round(min); max = Math.round(max); }
    if (max - min < 1e-6) max = min + 1;
    let wert = Math.min(max, Math.max(min, zahl(r.wert, (min + max) / 2)));
    if (ganz) wert = Math.round(wert);
    const name = String(typeof r.name === "string" ? r.name : "").replace(/\s+/g, " ").trim().slice(0, 24) || `Regler ${i + 1}`;
    aus.push({ name, min, max, wert, ganz });
  }
  return aus;
}

export function sanitizeBildprompt(v) {
  return typeof v === "string" ? v.replace(/\s+/g, " ").trim().slice(0, BILDPROMPT_MAX) : "";
}

// Welche regler1..4 der Code benutzt (Indizes 0..3).
export function benutzteRegler(code) {
  const s = new Set();
  for (const m of String(code ?? "").matchAll(/\bregler([1-4])\b/g)) s.add(Number(m[1]) - 1);
  return [...s].sort();
}

function grundPrompt() {
  return `Du steuerst einen psychedelischen Visualisierer (WebGL, ähnlich Winamp/MilkDrop) und bist ein erfahrener Shader-Künstler.
Übersetze die Beschreibung des Nutzers in Parameterwerte und programmiere bei neuen Szenen ein eigenes Muster.

Eingebaute Muster (patternA und patternB, überblendet mit "mix"):
- fraktal: Kaleidoskop-Fraktal, kristallin, organisch verästelt
- tunnel: Flug durch einen Tunnel, Sog, Tiefe
- plasma: weiche, wabernde Farbflächen, Lavalampe
- spirale: Spiralarme, Hypnose, Strudel
- julia: Julia-Menge, filigrane Fraktalränder
- wellen: Interferenzringe, Wasser, Schwingungen
- eigenes: dein eigenes GLSL-Muster (siehe unten)
- linien: Linienspiel wie ein klassischer Bildschirmschoner: zwei Vierecke aus leuchtenden Linien prallen über den Schirm und ziehen versetzte Kopien als Spur hinter sich her (detail = Spurlänge). Klassisch mit symmetry 1, warp 0, twist 0, feedback unter 0.4; mit höherer symmetry wird ein Kaleidoskop daraus
- bild: das aktuelle Bild als Kaleidoskop, langsam treibend (nur wenn ein Bild da ist oder du einen bildprompt lieferst)

Paletten: ${Object.keys(PALETTES).join(", ")} ("bild" = Farben aus dem aktuellen Bild)

BILD: Ein Bildgenerator kann ein Standbild malen, das als Material dient (Muster "bild", Palette "bild", Baustein bild() im eigenen Muster). Die Bewegung kommt immer aus dem Shader.
- "bildprompt": englischer Prompt für den Bildgenerator, sonst "". Nur liefern, wenn der Nutzer ein Bild oder Motiv will oder es ausdrücklich verlangt wird.
- Gute Bildprompts für Kaleidoskope: flächig, detailreich, kräftige Farben, kein Text, keine einzelne Figur vor leerem Hintergrund. Zum Beispiel: "intricate stained glass mandala, vivid colors, seamless texture, highly detailed, no text".
- Mit neuem Bild meist patternA "bild" oder ein eigenes Muster, das bild() benutzt; palette "bild" passt oft gut.

LASER-EBENE (liegt über jedem Muster, auch über Bildern):
- laser: Helligkeit, 0 = aus. Nur einschalten, wenn Laser, Strahlen, Lasershow, Scheinwerfer o. ä. gewünscht sind; sonst den aktuellen Wert beibehalten.
- laserModus: ${Object.entries(LASER_MODI).map(([k, d]) => `${k} (${d})`).join(", ")}
- laserFarbe: ${LASER_FARBEN.join(", ")} ("palette" = Farben der aktuellen Palette)
- laserAnzahl, laserBreite, laserTempo, laserDunst, laserDunkel: siehe unten. Laser wirken auf dunklem Grund am stärksten (laserDunkel hoch oder dunkle Palette). Mit Nachleuchten (feedback) ziehen die Strahlen Spuren.

Numerische Parameter (Bereich, Bedeutung):
${Object.entries(SLIDERS).map(([k, d]) => `- ${k}: ${d.min} bis ${d.max}${d.step === 1 ? " (Ganzzahl)" : ""}, ${d.desc}`).join("\n")}

Regeln:
- Du bekommst den aktuellen Zustand. Relative Wünsche ("schneller", "mehr Rot", "ruhiger") verändern ihn gezielt; nicht genannte Werte bleiben ungefähr gleich.
- Eine vollständig neue Szenenbeschreibung darf alle Werte neu setzen.
- Bleib in den Bereichen. Hohe Geschwindigkeit plus hohes Pulsieren kann flackern; vermeide das, wenn nicht ausdrücklich verlangt.
- "comment": ein kurzer deutscher Satz, was du eingestellt oder programmiert hast.

${GLSL_VERTRAG}`;
}

const FELDER = ["patternA", "patternB", "palette", "laserModus", "laserFarbe", ...Object.keys(SLIDERS), "comment", "bildprompt"];
const ZAUN = "```";

// kanal: "claude" (Structured Output, glsl als JSON-Feld) oder "perchance" (Freitext mit Codeblöcken)
export function systemPrompt(kanal) {
  if (kanal === "claude") {
    return grundPrompt() + `

Antworte nur mit dem JSON-Objekt. Das Feld "glsl" enthält den kompletten Code des eigenen Musters oder "" ohne neuen Code. Das Feld "regler" enthält die Musterregler, "bildprompt" den Bildprompt oder "".`;
  }
  return grundPrompt() + `

ANTWORTFORMAT (genau so, ohne weiteren Text davor oder danach):
${ZAUN}json
{ ${FELDER.map((f) => `"${f}": ...`).join(", ")}, "regler": [ {"name": "...", "min": 0, "max": 1, "wert": 0.5, "ganz": false} ] }
${ZAUN}
${ZAUN}glsl
vec2 eigenes(vec2 p, float t) { ... }   (oder vec3 eigenesFarbe(vec2 p, float t) { ... })
${ZAUN}
Den glsl-Block nur schreiben, wenn du ein neues Muster programmierst. Alle JSON-Felder immer angeben, Zahlen als Zahlen.`;
}

export function nutzerPrompt({ state, text, neuesMuster = false, eigenerCode = "", reparatur = null, regler = null, anregung = "", bildDa = false, bildPrompt = "", mitBild = false }) {
  const teile = [`Aktueller Zustand:\n${JSON.stringify(state)}`];
  teile.push(bildDa ? `Aktuelles Bild: ${bildPrompt ? `"${String(bildPrompt).slice(0, BILDPROMPT_MAX)}"` : "vorhanden (vom Nutzer)"}` : "Aktuelles Bild: keins");
  const eigenesAktiv = state && (state.patternA === "eigenes" || state.patternB === "eigenes");
  if (eigenerCode && (eigenesAktiv || reparatur)) {
    teile.push(`Aktueller Code des eigenen Musters:\n${eigenerCode}`);
    if (Array.isArray(regler) && regler.length) teile.push(`Aktuelle Musterregler:\n${JSON.stringify(regler)}`);
  }
  if (reparatur) {
    teile.push(
      `Dein GLSL-Code ist fehlerhaft:\n${reparatur.fehler}\n\nFehlerhafter Code:\n${reparatur.code}\n\n` +
      `Korrigiere den Code nach den Regeln. Behalte alle Parameter und Musterregler bei. Liefere wieder die vollständige Antwort im verlangten Format.`,
    );
  }
  if (text) teile.push(`Beschreibung:\n${text}`);
  if (anregung && !reparatur) {
    teile.push(`Anregung für ein neues Muster (nur wenn du neuen Code schreibst und sie zur Beschreibung passt): ${anregung}.`);
  }
  if (neuesMuster && !reparatur) {
    teile.push(`Programmiere unbedingt ein neues eigenes Muster passend zur Beschreibung und setze patternA auf "eigenes".`);
  }
  if (mitBild && !reparatur) {
    teile.push(`Liefere unbedingt einen neuen "bildprompt" passend zur Beschreibung und nutze das Bild (Muster "bild" oder bild() im eigenen Muster).`);
  }
  return teile.join("\n\n");
}

// Sucht ab Position `start` ein ausbalanciertes {...}, Zeichenketten werden übersprungen.
function balanciertesObjekt(text, start) {
  let tiefe = 0, inStr = false, esc = false;
  for (let i = start; i < text.length; i++) {
    const c = text[i];
    if (inStr) {
      if (esc) esc = false;
      else if (c === "\\") esc = true;
      else if (c === '"') inStr = false;
    } else if (c === '"') inStr = true;
    else if (c === "{") tiefe++;
    else if (c === "}" && --tiefe === 0) return text.slice(start, i + 1);
  }
  return null;
}

function jsonLesen(roh) {
  if (!roh) return null;
  const versuche = [roh, roh.replace(/,\s*([}\]])/g, "$1")];
  for (const v of versuche) {
    try {
      const o = JSON.parse(v);
      if (o && typeof o === "object" && !Array.isArray(o)) return o;
    } catch { /* nächster Versuch */ }
  }
  return null;
}

// Liest eine KI-Antwort im Perchance-Format (oder reines JSON). Liefert { daten, glsl }.
export function parseKiAntwort(text) {
  const s = String(text ?? "");
  let daten = null;
  let glsl = "";

  const bloecke = [...s.matchAll(/```([a-zA-Z]*)[ \t]*\r?\n([\s\S]*?)```/g)].map((m) => ({
    sprache: m[1].toLowerCase(),
    inhalt: m[2].trim(),
  }));

  for (const b of bloecke) {
    if (!daten && (b.sprache === "json" || b.inhalt.startsWith("{"))) daten = jsonLesen(b.inhalt);
  }
  if (!daten) {
    for (let i = s.indexOf("{"); i >= 0 && !daten; i = s.indexOf("{", i + 1)) {
      const kandidat = balanciertesObjekt(s, i);
      if (kandidat && /"\w+"\s*:/.test(kandidat)) daten = jsonLesen(kandidat);
    }
  }

  const glslBlock =
    bloecke.find((b) => ["glsl", "c", "cpp", "hlsl", "frag"].includes(b.sprache)) ||
    bloecke.find((b) => /vec2\s+eigenes\s*\(/.test(b.inhalt));
  if (glslBlock) glsl = glslBlock.inhalt;
  else if (daten && typeof daten.glsl === "string") glsl = daten.glsl.trim();

  return { daten, glsl };
}

function ohneKommentare(code) {
  return code.replace(/\/\*[\s\S]*?\*\//g, " ").replace(/\/\/[^\n]*/g, "");
}

// Ende des Schleifenkörpers ab Position i (nach der schließenden Klammer des Kopfes).
function koerperEnde(code, i) {
  while (i < code.length && /\s/.test(code[i])) i++;
  if (code[i] === "{") {
    let tiefe = 0;
    for (let j = i; j < code.length; j++) {
      if (code[j] === "{") tiefe++;
      else if (code[j] === "}" && --tiefe === 0) return { start: i + 1, ende: j };
    }
    return null;
  }
  const semi = code.indexOf(";", i);
  return semi < 0 ? null : { start: i, ende: semi };
}

// Kosten eines Bereichs = 1 + Summe über Schleifen (Grenze × Kosten des Körpers).
function schleifenKosten(code, von, bis) {
  let kosten = 1;
  let pos = von;
  const bausteine = (a, b) => {
    for (const m of code.slice(a, b).matchAll(/\b(fbm|voronoi)\s*\(/g)) kosten += BAUSTEIN_KOSTEN[m[1]];
  };
  const re = /\bfor\s*\(/g;
  re.lastIndex = von;
  let m;
  while ((m = re.exec(code)) && m.index < bis) {
    bausteine(pos, m.index);
    const kopfStart = m.index + m[0].length;
    let tiefe = 1, j = kopfStart;
    for (; j < code.length && tiefe > 0; j++) {
      if (code[j] === "(") tiefe++;
      else if (code[j] === ")") tiefe--;
    }
    if (tiefe !== 0) throw new Error("for-Schleife ohne schließende Klammer");
    const kopf = code.slice(kopfStart, j - 1).split(";");
    if (kopf.length !== 3) throw new Error("for-Schleife mit unerwartetem Kopf: for (" + kopf.join(";") + ")");
    const bed = kopf[1].match(/^\s*([A-Za-z_]\w*)\s*(<=?)\s*(\d+)(?:\.0*)?\s*$/);
    if (!bed) throw new Error(`for-Schleife braucht eine feste Zahl als Grenze, z. B. i < 32 (gefunden: "${kopf[1].trim()}")`);
    const inc = kopf[2].trim();
    const v = bed[1];
    const incOk = new RegExp(`^(\\+\\+\\s*${v}|${v}\\s*\\+\\+|${v}\\s*\\+=\\s*([1-9]\\d*(\\.\\d*)?|0?\\.\\d*[1-9]\\d*))$`).test(inc);
    if (!incOk) throw new Error(`for-Schleife muss die Zählvariable erhöhen, z. B. ${v}++ (gefunden: "${inc}")`);
    const grenze = Number(bed[3]) + (bed[2] === "<=" ? 1 : 0);
    if (grenze > GLSL_MAX_SCHLEIFE) throw new Error(`for-Schleife mit Grenze ${grenze}, erlaubt sind höchstens ${GLSL_MAX_SCHLEIFE}`);
    const k = koerperEnde(code, j);
    if (!k) throw new Error("for-Schleife ohne Körper");
    kosten += grenze * schleifenKosten(code, k.start, k.ende);
    re.lastIndex = k.ende + 1;
    pos = k.ende + 1;
  }
  bausteine(pos, bis);
  return kosten;
}

// Prüft KI-Code vor dem Kompilieren. Liefert { ok, code, fehler }.
// Der zurückgegebene Code ist ohne Kommentare und enthält garantiert eigenes() oder eigenesFarbe();
// art ist "index" (vec2 eigenes) oder "farbe" (vec3 eigenesFarbe).
export function pruefeGlsl(roh) {
  let code = String(roh ?? "")
    .replace(/^\s*```[a-zA-Z]*\s*\n?/, "")
    .replace(/\n?```\s*$/, "")
    .trim();
  if (!code) return { ok: false, code, fehler: "Kein Code geliefert." };
  if (code.length > GLSL_MAX_ZEICHEN) {
    return { ok: false, code, fehler: `Code zu lang (${code.length} Zeichen, erlaubt ${GLSL_MAX_ZEICHEN}).` };
  }
  code = ohneKommentare(code).trim();

  const verboten = code.match(/\b(while|do|uniform|texture\w*|texelFetch\w*|main|precision|layout)\b|#|\bgl_\w+/);
  if (verboten) return { ok: false, code, fehler: `Nicht erlaubt: "${verboten[0]}".` };

  const SIG = (typ, name) => new RegExp(`\\b${typ}\\s+${name}\\s*\\(\\s*vec2\\s+\\w+\\s*,\\s*float\\s+\\w+\\s*\\)`);
  let art = SIG("vec3", "eigenesFarbe").test(code) ? "farbe" : SIG("vec2", "eigenes").test(code) ? "index" : "";
  if (!art) {
    if (/\breturn\b/.test(code) && !/\b(vec2|vec3|vec4|float|int|void)\s+\w+\s*\([^)]*\)\s*\{/.test(code)) {
      art = /\breturn\s+vec3\b/.test(code) ? "farbe" : "index";
      code = art === "farbe" ? `vec3 eigenesFarbe(vec2 p, float t) {\n${code}\n}` : `vec2 eigenes(vec2 p, float t) {\n${code}\n}`;
    } else {
      return { ok: false, code, fehler: "Funktion vec2 eigenes(vec2 p, float t) oder vec3 eigenesFarbe(vec2 p, float t) fehlt." };
    }
  }
  const neuDeklariert = code.match(/\bfloat\s+(regler[1-4])\b/);
  if (neuDeklariert) return { ok: false, code, fehler: `${neuDeklariert[1]} ist schon deklariert, nicht neu anlegen.` };

  try {
    const kosten = schleifenKosten(code, 0, code.length);
    if (kosten > GLSL_MAX_KOSTEN + 1) {
      return { ok: false, code, fehler: `Schleifen zu teuer (${kosten - 1} Durchläufe pro Pixel, erlaubt ${GLSL_MAX_KOSTEN}).` };
    }
  } catch (e) {
    return { ok: false, code, fehler: e.message };
  }
  return { ok: true, code, fehler: "", art };
}
