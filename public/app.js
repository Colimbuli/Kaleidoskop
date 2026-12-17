import {
  PATTERNS, PALETTES, SLIDERS, GLSL_STANDARD, GLSL_BAUSTEINE, REGLER_MAX, LASER_MODI, LASER_FARBEN,
  defaultState, sanitize, randomState, systemPrompt, nutzerPrompt, parseKiAntwort, pruefeGlsl,
  sanitizeRegler, benutzteRegler, zufallsAnregung, sanitizeBildprompt,
} from "./params.js";

// ---------- Shader ----------

const VERT = `#version 300 es
void main() {
  vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2);
  gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0);
}`;

const FRAG_KOPF = `#version 300 es
precision highp float;
uniform vec2 uRes;
uniform float uTime, uClock;
uniform sampler2D uPrev;
uniform int uPatA, uPatB;
uniform float uMix, uZoom, uSym, uWarp, uTwist, uDetail, uHue, uColorSpeed, uSat, uContrast, uPulse, uFeedback;
uniform vec3 uPa, uPb, uPc, uPd;
out vec4 outColor;

const float TAU = 6.2831853;

mat2 rot(float a) { float c = cos(a), s = sin(a); return mat2(c, -s, s, c); }

vec2 fold(vec2 p, float n) {
  if (n < 1.5) return p;
  float a = atan(p.y, p.x);
  float r = length(p);
  float seg = TAU / n;
  a = mod(a, seg);
  a = abs(a - seg * 0.5);
  return r * vec2(cos(a), sin(a));
}

${GLSL_BAUSTEINE}
`;

// Hier werden zwischen Kopf und Rumpf eigenes() bzw. eigenesFarbe() und der Kleber eigenesRGB() eingesetzt.
const FRAG_RUMPF = `
// Linienspiel: Eckpunkte aller Figuren und Spurkopien, pro Bild in JavaScript berechnet
// Index: figur * 64 + kopie * 4 + ecke
uniform vec2 uLinien[128];
uniform vec4 uLinienRahmen[32];   // je Kopie: min.xy, max.xy, Index figur * 16 + kopie

// eingebaute Muster, liefert (Farbindex, Helligkeit)
vec2 pattern(int id, vec2 p, float t) {
  int N = int(uDetail);
  if (id == 8) { // linien: zwei Vierecke mit Spur aus versetzten Kopien
    int E = 4 + N;
    float hell = 0.0, idx = 0.0;
    for (int f = 0; f < 2; f++) {
      for (int j = 0; j < 16; j++) {
        if (j >= E) break;
        float verblassen = pow(1.0 - float(j) / float(E), 1.5);
        int basis = f * 64 + j * 4;
        vec4 r = uLinienRahmen[f * 16 + j];
        if (any(lessThan(p, r.xy - 0.03)) || any(greaterThan(p, r.zw + 0.03))) continue;
        for (int k = 0; k < 4; k++) {
          float d = sdSegment(p, uLinien[basis + k], uLinien[basis + (k + 1) % 4]);
          float l = (smoothstep(0.007, 0.0, d) + 0.3 * glow(d, 0.004)) * verblassen;
          if (l > hell) { hell = l; idx = float(f) * 0.5 + float(j) * 0.015 + t * 0.03; }
        }
      }
    }
    return vec2(idx, clamp(hell, 0.0, 1.0));
  }
  if (id == 0) { // fraktal
    vec2 q = p; float acc = 0.0; float m = 1e3;
    for (int i = 0; i < 12; i++) {
      if (i >= N) break;
      q = abs(q) / clamp(dot(q, q), 0.05, 10.0) - vec2(0.7 + 0.2 * sin(t * 0.3), 0.5 + 0.2 * cos(t * 0.27));
      q *= rot(t * 0.05);
      acc += exp(-length(q) * 1.5);
      m = min(m, length(q));
    }
    return vec2(acc * 0.25 + m * 0.3, clamp(acc * 0.3 + 0.1, 0.0, 1.0));
  }
  if (id == 1) { // tunnel
    float r = length(p) + 1e-3; float a = atan(p.y, p.x);
    float z = 0.4 / r + t * 1.5;
    float s = sin(z * uDetail * 0.8) * sin(a * 3.0 + z * 0.5);
    return vec2(z * 0.15 + s * 0.2, clamp(r * 2.0, 0.0, 1.0) * (0.6 + 0.4 * s));
  }
  if (id == 2) { // plasma
    float v = 0.0;
    for (int i = 0; i < 12; i++) {
      if (i >= N) break;
      float fi = float(i) + 1.0;
      v += sin(p.x * fi * 1.3 + t * (0.7 + fi * 0.13)) + sin(p.y * fi * 1.1 - t * (0.5 + fi * 0.11)) + sin(length(p * fi) - t);
    }
    v /= float(N) * 3.0;
    return vec2(v * 0.5 + 0.5, 0.8 + 0.3 * sin(v * 6.0));
  }
  if (id == 3) { // spirale
    float r = length(p) + 1e-3; float a = atan(p.y, p.x);
    float arms = max(1.0, floor(uDetail * 0.5 + 1.0));
    float v = sin(a * arms + log(r) * (4.0 + uDetail) - t * 3.0);
    return vec2(log(r) * 0.3 + v * 0.15 - t * 0.1, smoothstep(-0.3, 1.0, v) * 0.8 + 0.3);
  }
  if (id == 4) { // julia
    vec2 c = 0.7885 * vec2(cos(t * 0.15 + 2.0), sin(t * 0.15 + 2.0));
    vec2 z = p * 1.4; float it = 0.0; int M = N * 8 + 8;
    for (int i = 0; i < 104; i++) {
      if (i >= M) break;
      z = vec2(z.x * z.x - z.y * z.y, 2.0 * z.x * z.y) + c;
      if (dot(z, z) > 16.0) break;
      it += 1.0;
    }
    float sm = it - log2(max(1.0, log2(max(dot(z, z), 1.0))));
    float v = sm / float(M);
    if (it >= float(M)) return vec2(length(z) * 0.5 + t * 0.05, 0.35);
    return vec2(v * 2.0, 1.0);
  }
  // wellen
  float v = 0.0;
  for (int i = 0; i < 12; i++) {
    if (i >= N) break;
    float fi = float(i);
    vec2 c = 0.8 * vec2(sin(t * 0.3 + fi * 1.7), cos(t * 0.37 + fi * 2.3));
    v += sin(length(p - c) * 10.0 - t * 2.0);
  }
  v /= float(N);
  return vec2(v * 0.5 + 0.5, 0.7 + 0.3 * v);
}

// Farbton drehen (YIQ), damit Farbverschiebung und Farbtempo auch auf Bilder wirken
vec3 farbton(vec3 c, float h) {
  const mat3 zuYIQ = mat3(0.299, 0.596, 0.211, 0.587, -0.274, -0.523, 0.114, -0.322, 0.312);
  const mat3 zuRGB = mat3(1.0, 1.0, 1.0, 0.956, -0.272, -1.106, 0.621, -0.647, 1.703);
  vec3 yiq = zuYIQ * c;
  yiq.yz = rot(-h * TAU) * yiq.yz;
  return zuRGB * yiq;
}

// Muster "bild": das Bild treibt langsam durch das Kaleidoskop
vec3 bildMuster(vec2 p, float t) {
  vec2 q = rot(t * 0.04) * p * 0.75 + 0.3 * vec2(sin(t * 0.07), cos(t * 0.05));
  vec3 c = bild(q);
  // nur die feste Farbverschiebung: ein Farbtempo würde die Bildfarben laufend verfälschen
  return uPalBild > 0.5 || uHue < 0.001 ? c : farbton(c, uHue);
}

// ---------- Laser-Ebene ----------
uniform float uLaser, uLaserN, uLaserBreite, uLaserTempo, uLaserDunst, uLaserDunkel;
uniform int uLaserModus, uLaserFarbe;

vec3 laserTon(float i, float n, float t) {
  if (uLaserFarbe == 0) return vec3(0.15, 1.0, 0.25);
  if (uLaserFarbe == 1) return vec3(1.0, 0.1, 0.08);
  if (uLaserFarbe == 2) return vec3(0.2, 0.4, 1.0);
  if (uLaserFarbe == 3) return vec3(0.9);
  if (uLaserFarbe == 4) return hsv2rgb(vec3(fract(i / n + t * 0.05), 0.9, 1.0));
  return palette(i / n);
}

// x = Abstand quer zum Strahl, l = Weg entlang des Strahls; liefert (Kern, Leuchthof)
vec2 strahlLicht(float x, float l, float w) {
  float b = w * (1.0 + 0.5 * max(l, 0.0));      // Strahl weitet sich leicht auf
  return vec2(exp(-x * x / (b * b)), 0.3 * (b * 3.0) / (x + b * 3.0) * 0.5);
}

// p in Bildschirmkoordinaten (nicht gezoomt/gespiegelt), rand = halbe Bildgröße, t = Uhrzeit
vec3 laserEbene(vec2 p, vec2 rand, float t) {
  float n = uLaserN;
  float w = mix(0.0015, 0.02, uLaserBreite);
  float tt = t * uLaserTempo;
  vec3 summe = vec3(0.0);
  for (int k = 0; k < 24; k++) {
    float i = float(k);
    if (i >= n) break;
    vec2 licht = vec2(0.0);
    if (uLaserModus == 0) {                  // Fächer aus drei Quellen am unteren Rand
      float q = mod(i, 3.0);
      vec2 o = vec2((q - 1.0) * rand.x * 0.75, -rand.y - 0.02);
      float proQuelle = ceil(n / 3.0);
      float f = proQuelle > 1.0 ? floor(i / 3.0) / (proQuelle - 1.0) * 2.0 - 1.0 : 0.0;
      float a = PI * 0.5 - (q - 1.0) * 0.35 + f * (0.3 + 0.2 * sin(tt * 0.7 + q * 2.1)) + 0.35 * sin(tt * 0.5 + q * 1.7);
      vec2 d = vec2(cos(a), sin(a));
      vec2 r = p - o;
      float l = dot(r, d);
      if (l > 0.0) licht = strahlLicht(abs(r.x * d.y - r.y * d.x), l, w);
    } else if (uLaserModus == 1) {           // Scanner: wandernde Linien
      float a = i * PI / n + 0.25 * sin(tt * 0.3 + i) + tt * 0.1 * (mod(i, 2.0) * 2.0 - 1.0);
      vec2 nrm = vec2(-sin(a), cos(a));
      float off = sin(tt * 0.6 + i * 1.7) * length(rand) * 0.8;
      licht = strahlLicht(abs(dot(p, nrm) - off), 0.0, w);
    } else {                                 // Strahlenkranz aus der Mitte
      float a = i * TAU / n + tt * 0.3 + 0.15 * sin(tt * 0.9 + i * 1.3);
      vec2 d = vec2(cos(a), sin(a));
      float l = dot(p, d);
      if (l > 0.0) licht = strahlLicht(abs(p.x * d.y - p.y * d.x), l * 2.0, w);
    }
    float flacker = 0.8 + 0.2 * sin(tt * 5.0 + i * 2.7);
    // farbiger Strahl mit fast weißem Kern
    summe += (laserTon(i, n, t) * (licht.x + licht.y) + vec3(licht.x * 0.35)) * flacker;
  }
  float dunst = mix(1.0, 0.3 + 1.2 * fbm(p * 2.5 + vec2(t * 0.15, t * 0.05), 4), uLaserDunst);
  return summe * dunst * uLaser;
}

vec3 farbe(int id, vec2 p, float t) {
  if (id == 6) return eigenesRGB(p, t);
  if (id == 7) return bildMuster(p, t);
  vec2 v = pattern(id, p, t);
  return palette(v.x) * v.y;
}

void main() {
  float m = min(uRes.x, uRes.y);
  vec2 uv = gl_FragCoord.xy / uRes;
  vec2 p = (gl_FragCoord.xy - 0.5 * uRes) / m;
  vec2 schirm = p;
  float t = uTime;

  p *= uZoom;
  float r = length(p);
  p *= rot(uTwist * (1.5 - r) + t * 0.1 * uTwist);
  p += uWarp * 0.3 * vec2(sin(p.y * 3.0 + t), cos(p.x * 3.0 - t * 0.8));
  p = fold(p, uSym);

  vec3 col;
  bool spezialA = uPatA == 6 || uPatA == 7, spezialB = uPatB == 6 || uPatB == 7;
  if (!spezialA && !spezialB) {
    // zwei eingebaute Muster: im Farbindex überblenden (läuft durch die Palette)
    vec2 v = uMix < 0.001 ? pattern(uPatA, p, t) : uMix > 0.999 ? pattern(uPatB, p, t) : mix(pattern(uPatA, p, t), pattern(uPatB, p, t), uMix);
    col = palette(v.x) * v.y;
  } else {
    col = uMix < 0.001 ? farbe(uPatA, p, t) : uMix > 0.999 ? farbe(uPatB, p, t) : mix(farbe(uPatA, p, t), farbe(uPatB, p, t), uMix);
  }
  col = (col - 0.5) * uContrast + 0.5;
  float l = dot(col, vec3(0.299, 0.587, 0.114));
  col = mix(vec3(l), col, uSat);
  col *= 1.0 + uPulse * 0.5 * sin(uClock * 4.0);
  if (uLaser > 0.001) {
    col *= 1.0 - uLaserDunkel * min(uLaser, 1.0);
    col += laserEbene(schirm, 0.5 * uRes / m, uClock);
  }
  col = clamp(col, 0.0, 1.0);

  // Nachleuchten: vorherigen Frame leicht vergrößert und gedreht einblenden (Sog nach innen)
  vec2 q = (uv - 0.5) * uRes / m;
  q = rot(0.003) * q / 1.012;
  vec3 prev = texture(uPrev, q * m / uRes + 0.5).rgb;
  col = max(col, prev * uFeedback);

  outColor = vec4(col, 1.0);
}`;

const COPY = `#version 300 es
precision highp float;
uniform sampler2D uTex;
uniform vec2 uRes;
out vec4 outColor;
void main() { outColor = texture(uTex, gl_FragCoord.xy / uRes); }`;

// Ohne viewport-Meta (z. B. in der Perchance-Ladeschale) rechnet das Handy mit ~980 px Breite
// und alles erscheint winzig. Dann eines ergänzen.
if (!document.querySelector('meta[name="viewport"]')) {
  const m = document.createElement("meta");
  m.name = "viewport";
  m.content = "width=device-width, initial-scale=1";
  document.head.appendChild(m);
}

// ---------- WebGL ----------

const canvas = document.getElementById("c");
const gl = canvas.getContext("webgl2", { antialias: false, preserveDrawingBuffer: false });
if (!gl) {
  document.body.innerHTML = "<p style='padding:2em'>WebGL2 wird von diesem Browser nicht unterstützt.</p>";
  throw new Error("no webgl2");
}

// Zeilen vor dem eingesetzten Code, damit Fehlermeldungen Zeilen des KI-Codes nennen.
const EIGEN_OFFSET = FRAG_KOPF.split("\n").length;
const KLEBER = {
  index: "vec3 eigenesRGB(vec2 p, float t) { vec2 v = eigenes(p, t); return palette(v.x) * clamp(v.y, 0.0, 1.5); }",
  farbe: "vec3 eigenesRGB(vec2 p, float t) { return eigenesFarbe(p, t); }",
};
const baueFrag = (code, art = "index") => FRAG_KOPF + "\n" + code + "\n" + KLEBER[art] + "\n" + FRAG_RUMPF;

function compile(type, src) {
  const s = gl.createShader(type);
  gl.shaderSource(s, src);
  gl.compileShader(s);
  if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
    const log = gl.getShaderInfoLog(s) || "unbekannter Fehler";
    gl.deleteShader(s);
    throw new Error(log);
  }
  return s;
}
function program(fs) {
  const p = gl.createProgram();
  const vs = compile(gl.VERTEX_SHADER, VERT);
  let f;
  try { f = compile(gl.FRAGMENT_SHADER, fs); } catch (e) { gl.deleteShader(vs); gl.deleteProgram(p); throw e; }
  gl.attachShader(p, vs);
  gl.attachShader(p, f);
  gl.linkProgram(p);
  gl.deleteShader(vs);
  gl.deleteShader(f);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) {
    const log = gl.getProgramInfoLog(p);
    gl.deleteProgram(p);
    throw new Error(log);
  }
  const u = {};
  const n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
  for (let i = 0; i < n; i++) {
    const name = gl.getActiveUniform(p, i).name;
    u[name] = gl.getUniformLocation(p, name);
  }
  return { p, u };
}

// Fehlerprotokoll auf die Zeilen des eingesetzten Codes umrechnen: "ERROR: 0:57: ..." → "Zeile 3: ..."
function fehlerAufCode(log) {
  return String(log)
    .split("\n")
    .map((z) => z.trim())
    .filter(Boolean)
    .map((z) => {
      const m = z.match(/^ERROR:\s*\d+:(\d+):\s*(.*)$/);
      if (!m) return z;
      const zeile = Number(m[1]) - EIGEN_OFFSET;
      return zeile >= 1 ? `Zeile ${zeile}: ${m[2]}` : m[2];
    })
    .slice(0, 8)
    .join("\n");
}

const K_GLSL = "kaleidoskop.glsl";
const K_REGLER = "kaleidoskop.regler";
const K_ABSTURZ = "kaleidoskop.absturz";
const speicher = {
  lies(k) { try { return localStorage.getItem(k); } catch { return null; } },
  schreib(k, v) { try { localStorage.setItem(k, v); } catch { /* privat/voll */ } },
  weg(k) { try { localStorage.removeItem(k); } catch { /* egal */ } },
};

let scene = program(baueFrag(GLSL_STANDARD));
let eigenerCode = GLSL_STANDARD;

// Musterregler: von der KI pro Muster festgelegt, im Shader regler1..regler4.
// defs[i] = { name, min, max, wert, ganz } oder undefined; ziel = Reglerstellung, wert = gerenderter (gleitender) Wert.
const regler = { defs: [], ziel: [0.5, 0.5, 0.5, 0.5], wert: [0.5, 0.5, 0.5, 0.5] };
const reglerDef = (i) => regler.defs[i] || { name: `Regler ${i + 1}`, min: 0, max: 1, wert: 0.5, ganz: false };
function setzeRegler(liste, sanft = false) {
  regler.defs = liste.slice(0, REGLER_MAX);
  for (let i = 0; i < REGLER_MAX; i++) {
    regler.ziel[i] = reglerDef(i).wert;
    if (!sanft) regler.wert[i] = regler.ziel[i];
  }
  speichereRegler();
  zeigeRegler();
}
// Liste für den Prompt: aktuelle Stellungen statt Startwerte
const reglerFuerKi = () => regler.defs.map((d, i) => ({ ...d, wert: regler.ziel[i] }));
function speichereRegler() {
  if (regler.defs.length) speicher.schreib(K_REGLER, JSON.stringify(reglerFuerKi()));
  else speicher.weg(K_REGLER);
}

// Prüft und kompiliert Code für eigenes(). Bei Erfolg wird er sofort aktiv. Liefert { ok, code, fehler }.
// ohneWache: Bildrate nicht prüfen (Nutzer will das Muster trotz Langsamkeit behalten).
function setzeEigenesMuster(roh, { ohneWache = false } = {}) {
  const pruefung = pruefeGlsl(roh);
  if (!pruefung.ok) return pruefung;
  let neu;
  try {
    neu = program(baueFrag(pruefung.code, pruefung.art));
  } catch (e) {
    return { ok: false, code: pruefung.code, fehler: fehlerAufCode(e.message) };
  }
  gl.deleteProgram(scene.p);
  scene = neu;
  eigenerCode = pruefung.code;
  if (eigenerCode === GLSL_STANDARD) speicher.weg(K_GLSL);
  else speicher.schreib(K_GLSL, eigenerCode);
  if (ohneWache) wache.aktiv = false;
  else {
    wache.start();
    const knopf = document.getElementById("wacheBehalten");
    if (knopf) knopf.hidden = true;
  }
  zeigeRegler();
  return pruefung;
}

// Ein zu teurer eigener Shader kann die GPU blockieren. Der Browser meldet das als
// "context lost"; dann den Code vergessen und neu laden, statt schwarz zu bleiben.
canvas.addEventListener("webglcontextlost", (e) => {
  e.preventDefault();
  if (eigenerCode !== GLSL_STANDARD) {
    speicher.weg(K_GLSL);
    speicher.schreib(K_ABSTURZ, "1");
  }
  setTimeout(() => location.reload(), 300);
});

// Wache: misst nach dem Aktivieren eines eigenen Musters die Bildrate. Die ersten Bilder enthalten
// das Kompilieren durch den Treiber (unter Windows oft Sekunden) und zählen nicht; gewertet wird der
// Median. Ist das Muster zu langsam (< 4 fps), wird erst die Auflösung gesenkt (75 %, 50 %) und erst
// danach das Muster ersetzt, mit der Möglichkeit, es trotzdem zu behalten.
const AUFLOESUNGEN = [1, 0.75, 0.5];
let aufloesung = 1;
function setzeAufloesung(f) {
  if (aufloesung === f) return;
  aufloesung = f;
  if (typeof resize === "function" && targets) resize();
}
const wache = {
  aktiv: false, n: 0, zeit: 0, dts: [], verworfen: null,
  start(aufloesungZurueck = true) {
    this.aktiv = true; this.n = 0; this.zeit = 0; this.dts = [];
    if (aufloesungZurueck) setzeAufloesung(1);
  },
  messe(dtRoh) {
    if (!this.aktiv) return;
    const sichtbar = (shown.patternA === "eigenes" && shown.mix < 0.99) || (shown.patternB === "eigenes" && shown.mix > 0.01);
    if (!sichtbar || document.hidden) return;
    if (++this.n <= 5) return;                 // Anlauf
    this.zeit += dtRoh;
    if (this.zeit < 0.5) return;
    this.dts.push(dtRoh);
    if (this.zeit < 2.5 || this.dts.length < 8) return;
    const sortiert = [...this.dts].sort((x, y) => x - y);
    const median = sortiert[Math.floor(sortiert.length / 2)];
    const fps = (1 / median).toFixed(1);
    this.aktiv = false;
    if (median <= 0.25 || eigenerCode === GLSL_STANDARD) return;
    const stufe = AUFLOESUNGEN.indexOf(aufloesung);
    if (stufe < AUFLOESUNGEN.length - 1) {
      setzeAufloesung(AUFLOESUNGEN[stufe + 1]);
      setStatus(`Aufwendiges Muster (${fps} fps): Auflösung auf ${Math.round(aufloesung * 100)} % gesenkt.`);
      this.start(false);
      return;
    }
    this.verworfen = eigenerCode;
    setzeEigenesMuster(GLSL_STANDARD);
    this.aktiv = false;
    editor.value = eigenerCode;
    setStatus(`Das eigene Muster lief auch bei 50 % Auflösung nur mit ${fps} fps und wurde durch den Standard ersetzt.` +
      (/intel|basic render|swiftshader|llvmpipe/i.test(gpuName) ? ` Grafik: ${gpuName}. Bei Laptops mit zweiter Grafikkarte den Browser in Windows auf „Hohe Leistung“ stellen.` : ""), true);
    $("wacheBehalten").hidden = false;
  },
};

// Name der Grafik für Hinweise und die fps-Anzeige
const gpuName = (() => {
  try {
    const ext = gl.getExtension("WEBGL_debug_renderer_info");
    return String(gl.getParameter(ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER) || "");
  } catch { return ""; }
})();

const copy = program(COPY);

// Ping-Pong-Framebuffer für das Nachleuchten
let targets = [];
function makeTarget(w, h) {
  const tex = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  const fb = gl.createFramebuffer();
  gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
  gl.clearColor(0, 0, 0, 1);
  gl.clear(gl.COLOR_BUFFER_BIT);
  return { tex, fb };
}
function resize() {
  const dpr = Math.min(window.devicePixelRatio || 1, 1.5) * aufloesung;
  const w = Math.max(1, Math.floor(innerWidth * dpr));
  const h = Math.max(1, Math.floor(innerHeight * dpr));
  if (canvas.width === w && canvas.height === h && targets.length) return;
  canvas.width = w;
  canvas.height = h;
  for (const t of targets) { gl.deleteTexture(t.tex); gl.deleteFramebuffer(t.fb); }
  targets = [makeTarget(w, h), makeTarget(w, h)];
}
addEventListener("resize", resize);
resize();

// ---------- Zustand ----------

let target = defaultState();   // was die Slider zeigen
let shown = { ...target };     // was gerade gerendert wird (gleitet zu target)
let tween = 0;                 // >0: weicher Übergang aktiv

function setState(s, smooth = false) {
  target = sanitize(s, target);
  if (!smooth) shown = { ...target };
  tween = smooth ? 1 : 0;
  syncUI();
}

// ---------- UI ----------

const $ = (id) => document.getElementById(id);
const sliderBox = $("sliders");
const inputs = {};

for (const [key, d] of Object.entries(SLIDERS)) {
  const wrap = document.createElement("div");
  wrap.className = "slider";
  wrap.innerHTML = `<label for="s-${key}" title="${d.desc}">${d.label}</label><output id="o-${key}"></output>
    <input type="range" id="s-${key}" min="${d.min}" max="${d.max}" step="${d.step}">`;
  (d.gruppe === "laser" ? $("laserSliders") : sliderBox).appendChild(wrap);
  const input = wrap.querySelector("input");
  input.addEventListener("input", () => {
    target[key] = Number(input.value);
    shown[key] = target[key];
    $(`o-${key}`).textContent = fmt(target[key], d);
  });
  inputs[key] = input;
}

function fillSelect(id, values, namen = {}) {
  const sel = $(id);
  for (const v of values) sel.add(new Option(namen[v] || v, v));
  sel.addEventListener("change", () => { target[id] = sel.value; shown[id] = sel.value; zeigeRegler(); });
}
fillSelect("patternA", PATTERNS);
fillSelect("patternB", PATTERNS);
fillSelect("palette", Object.keys(PALETTES));
fillSelect("laserModus", Object.keys(LASER_MODI), { faecher: "Fächer (Lasershow)", scanner: "Scanner-Linien", kranz: "Strahlenkranz" });
fillSelect("laserFarbe", LASER_FARBEN, { gruen: "Grün", rot: "Rot", blau: "Blau", weiss: "Weiß", regenbogen: "Regenbogen", palette: "wie Palette" });

const fmt = (v, d) => (d.step === 1 ? String(v) : v.toFixed(2));

function syncUI() {
  for (const [key, d] of Object.entries(SLIDERS)) {
    inputs[key].value = target[key];
    $(`o-${key}`).textContent = fmt(target[key], d);
  }
  $("patternA").value = target.patternA;
  $("patternB").value = target.patternB;
  $("palette").value = target.palette;
  $("laserModus").value = target.laserModus;
  $("laserFarbe").value = target.laserFarbe;
  zeigeRegler();
}

// Regler des eigenen Musters: nur die, die der Code benutzt, und nur, wenn das Muster gewählt ist.
function zeigeRegler() {
  const box = document.getElementById("musterRegler");
  if (!box) return;
  const aktiv = target.patternA === "eigenes" || target.patternB === "eigenes";
  const benutzt = aktiv ? benutzteRegler(eigenerCode) : [];
  box.hidden = !benutzt.length;
  const liste = box.querySelector(".liste");
  liste.textContent = "";
  for (const i of benutzt) {
    const d = reglerDef(i);
    const schritt = d.ganz ? 1 : (d.max - d.min) / 200;
    const zeigeWert = (v) => (d.ganz ? String(Math.round(v)) : Math.abs(v) >= 10 ? v.toFixed(1) : v.toFixed(2));
    const wrap = document.createElement("div");
    wrap.className = "slider";
    const label = document.createElement("label");
    label.htmlFor = `r-${i}`;
    label.textContent = d.name;           // Name kommt von der KI: nur als Text einsetzen
    label.title = `regler${i + 1}`;
    const out = document.createElement("output");
    out.textContent = zeigeWert(regler.ziel[i]);
    const input = document.createElement("input");
    Object.assign(input, { type: "range", id: `r-${i}`, min: d.min, max: d.max, step: schritt });
    input.value = regler.ziel[i];
    input.addEventListener("input", () => {
      regler.ziel[i] = regler.wert[i] = Number(input.value);
      out.textContent = zeigeWert(regler.ziel[i]);
    });
    input.addEventListener("change", speichereRegler);
    wrap.append(label, out, input);
    liste.appendChild(wrap);
  }
}
syncUI();

const status = $("status");
function setStatus(msg, err = false) {
  status.textContent = msg;
  status.className = err ? "err" : "";
}

// ---------- KI ----------
// Auf Perchance (geladen durch die Ladeschale) läuft das kostenlose ai()-Plugin,
// lokal der Claude-Server unter api/describe.
const AUF_PERCHANCE = typeof window.KALEIDOSKOP_LADER === "object";
const STANDARD_NAME = AUF_PERCHANCE ? "Perchance-KI" : "Claude-Server";

const warte = (ms) => new Promise((r) => setTimeout(r, ms));

function extrahiereText(x) {
  if (x == null) return "";
  if (typeof x === "string") return x;
  return x.fullText || x.text || x.output || "";
}
// Übernommen aus PROXIMA: Das Text-Plugin spricht über ein eigenes Iframe. Zu früh gerufen,
// meldet es "Cannot read properties of null (reading 'contentWindow')". Dann kurz warten.
function kiNochNichtBereit(e) {
  return /contentWindow|streamTextFromIframe|of null|not defined|keine Funktion/i.test(String(e?.message || e || ""));
}
function frageKIEinmal(prompt, timeoutMs) {
  return new Promise((resolve, reject) => {
    if (typeof window.ai !== "function") return reject(new Error("ai() ist keine Funktion – fehlt das Plugin im Listen-Bereich?"));
    let fertig = false;
    const timer = setTimeout(() => {
      if (!fertig) { fertig = true; reject(new Error(`KI-Timeout (${Math.round(timeoutMs / 1000)} s)`)); }
    }, timeoutMs);
    const done = (txt) => {
      if (fertig) return;
      fertig = true;
      clearTimeout(timer);
      resolve(String(txt || "").trim());
    };
    const objektForm = () => {
      try {
        window.ai({ instruction: prompt, onFinish: (data) => done(extrahiereText(data)) });
      } catch (e2) {
        if (!fertig) { fertig = true; clearTimeout(timer); reject(e2); }
      }
    };
    try {
      const r = window.ai(prompt);
      if (r && typeof r.then === "function") r.then((res) => done(extrahiereText(res))).catch(objektForm);
      else if (typeof r === "string" && r.length) done(r);
      else objektForm();
    } catch {
      objektForm();
    }
  });
}
async function frageKI(prompt, timeoutMs = 120000) {
  let letzter = null;
  for (let versuch = 0; versuch < 3; versuch++) {
    try {
      return await frageKIEinmal(prompt, timeoutMs);
    } catch (e) {
      letzter = e;
      if (!kiNochNichtBereit(e)) throw e;
      await warte(1200 * (versuch + 1));
    }
  }
  throw new Error(`Das Text-Plugin war nach drei Anläufen nicht bereit (${letzter?.message || "unbekannt"}). Seite neu laden hilft meist.`);
}

// ---------- Debug: Rohantworten ----------
// Hält die letzten Antworten der KI unverändert fest, um Prompt und Parser am echten
// Verhalten des Modells nachzuschärfen.
const K_DEBUG = "kaleidoskop.debug";
const rohProtokoll = [];
function merkeRoh(anfrage, text, name) {
  const zeit = new Date().toLocaleTimeString();
  const art = anfrage.reparatur ? "Reparatur" : "Anfrage";
  rohProtokoll.unshift(`── ${art} · ${name} · ${zeit} ──\nBeschreibung: ${anfrage.text || "–"}\n\n${text}`);
  rohProtokoll.length = Math.min(rohProtokoll.length, 6);
  $("debugText").textContent = rohProtokoll.join("\n\n");
}
function setzeDebug(an) {
  $("debug").checked = an;
  $("debugBox").hidden = !an;
  if (an) speicher.schreib(K_DEBUG, "1");
  else speicher.weg(K_DEBUG);
}
$("debug").addEventListener("change", (e) => setzeDebug(e.target.checked));
setzeDebug(speicher.lies(K_DEBUG) === "1");
$("debugLeeren").addEventListener("click", () => {
  rohProtokoll.length = 0;
  $("debugText").textContent = "";
});
$("debugKopieren").addEventListener("click", async () => {
  const text = $("debugText").textContent;
  if (!text) return;
  try {
    await navigator.clipboard.writeText(text);
    setStatus("Rohantwort kopiert.");
  } catch {
    // Fallback (z. B. im Iframe ohne Clipboard-Recht): Text markieren, Nutzer kopiert selbst.
    const r = document.createRange();
    r.selectNodeContents($("debugText"));
    const sel = getSelection();
    sel.removeAllRanges();
    sel.addRange(r);
    setStatus("Kopieren nicht erlaubt – Text ist markiert, bitte manuell kopieren.", true);
  }
});

// ---------- KI-Quelle: Standard oder eigenes Modell ----------
// Standard ist das Perchance-Plugin (bzw. lokal der Claude-Server). Ein eigenes Modell wird direkt
// aus dem Browser angesprochen; Einstellungen und Keys liegen nur im localStorage dieses Browsers.
const K_KI = "kaleidoskop.ki";
const ANTHROPIC_SDK_URL = "https://esm.sh/@anthropic-ai/sdk@1.20.0";
const KI_TIMEOUT_MS = 120000;

// typ: welche API; url: Basis-URL (leer bei Anthropic = api.anthropic.com); urlFrei: Nutzer darf sie ändern;
// keyNoetig: ohne Key keine Anfragen; listeOhneKey: Modellliste gibt es auch ohne Key.
const ANBIETER = {
  anthropic:  { name: "Claude (Anthropic)", typ: "anthropic", url: "", keyNoetig: true, keyHinweis: "sk-ant-… (platform.claude.com)" },
  gemini:     { name: "Google Gemini", typ: "openai", url: "https://generativelanguage.googleapis.com/v1beta/openai", keyNoetig: true, keyHinweis: "AIza… (aistudio.google.com)" },
  openrouter: { name: "OpenRouter", typ: "openai", url: "https://openrouter.ai/api/v1", keyNoetig: true, listeOhneKey: true, keyHinweis: "sk-or-… (openrouter.ai)" },
  groq:       { name: "Groq", typ: "openai", url: "https://api.groq.com/openai/v1", keyNoetig: true, keyHinweis: "gsk_… (console.groq.com)" },
  openai:     { name: "OpenAI", typ: "openai", url: "https://api.openai.com/v1", keyNoetig: true, keyHinweis: "sk-… (platform.openai.com)" },
  ollama:     { name: "Ollama (dieser Rechner)", typ: "openai", url: "http://localhost:11434/v1", urlFrei: true, keyNoetig: false, keyHinweis: "nicht nötig" },
  lmstudio:   { name: "LM Studio (dieser Rechner)", typ: "openai", url: "http://localhost:1234/v1", urlFrei: true, keyNoetig: false, keyHinweis: "nicht nötig" },
  andere:     { name: "Andere (OpenAI-kompatibel)", typ: "openai", url: "", urlFrei: true, keyNoetig: false, keyHinweis: "falls der Dienst einen verlangt" },
};

// Key, Modell und URL werden je Anbieter gemerkt, damit ein Wechsel nichts verliert.
const kiEinst = { quelle: "standard", anbieter: "anthropic", keys: {}, modelle: {}, urls: {} };
{
  let g = {};
  try { g = JSON.parse(speicher.lies(K_KI) || "{}") || {}; } catch { /* kaputte Einstellung ignorieren */ }
  if (g.quelle === "eigen") kiEinst.quelle = "eigen";
  if (Object.hasOwn(ANBIETER, g.anbieter)) kiEinst.anbieter = g.anbieter;
  for (const feld of ["keys", "modelle", "urls"]) {
    if (!g[feld] || typeof g[feld] !== "object") continue;
    for (const [k, v] of Object.entries(g[feld])) {
      if (Object.hasOwn(ANBIETER, k) && typeof v === "string") kiEinst[feld][k] = v;
    }
  }
  // Übernahme aus der früheren Fassung mit getrenntem API-Typ und Vorlage
  if (!g.anbieter && (g.typ || g.url)) {
    const url = String(g.url || "").trim();
    const a = g.typ === "anthropic"
      ? "anthropic"
      : Object.keys(ANBIETER).find((k) => ANBIETER[k].typ === "openai" && ANBIETER[k].url && ANBIETER[k].url === url) || "andere";
    kiEinst.anbieter = a;
    if (typeof g.key === "string" && g.key) kiEinst.keys[a] = g.key;
    if (typeof g.modell === "string" && g.modell) kiEinst.modelle[a] = g.modell;
    if (ANBIETER[a].urlFrei && url) kiEinst.urls[a] = url;
  }
}
const speichereKi = () => speicher.schreib(K_KI, JSON.stringify(kiEinst));

// Aktuelle Einstellungen des gewählten Anbieters, fertig zum Benutzen.
function akt() {
  const id = kiEinst.anbieter;
  const a = ANBIETER[id];
  return {
    id, ...a,
    url: String((a.urlFrei && kiEinst.urls[id]) || a.url).trim(),
    key: String(kiEinst.keys[id] || "").trim(),
    modell: String(kiEinst.modelle[id] || "").trim(),
  };
}

function kiName(quelle = kiEinst.quelle) {
  if (quelle !== "eigen") return STANDARD_NAME;
  const a = akt();
  return a.modell ? `${a.name}: ${a.modell}` : a.name;
}

// Liefert eine Fehlermeldung, wenn die Einstellungen unvollständig sind, sonst "".
function eigenesModellFehlt({ ohneModell = false } = {}) {
  const a = akt();
  if (a.typ === "openai" && !a.url) return "Für diesen Anbieter fehlt die Basis-URL (unter „KI-Quelle“).";
  if (a.url) {
    try { new URL(a.url); } catch { return "Die Basis-URL ist keine gültige Adresse."; }
  }
  if (a.keyNoetig && !a.key) return `Für ${a.name} fehlt der API-Key (unter „KI-Quelle“).`;
  if (!ohneModell && !a.modell) return "Kein Modell gewählt (unter „KI-Quelle“).";
  return "";
}

// OpenAI-kompatible API: GET /models, POST /chat/completions.
async function openAiAnfrage(pfad, body) {
  const a = akt();
  const url = a.url.replace(/\/+$/, "") + pfad;
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), KI_TIMEOUT_MS);
  const headers = {};
  if (body) headers["Content-Type"] = "application/json";
  if (a.key) headers.Authorization = `Bearer ${a.key}`;
  let res;
  try {
    res = await fetch(url, { method: body ? "POST" : "GET", signal: ctrl.signal, headers, body: body ? JSON.stringify(body) : undefined });
  } catch (e) {
    if (e.name === "AbortError") throw new Error(`Zeitüberschreitung (${KI_TIMEOUT_MS / 1000} s).`);
    const host = new URL(url).hostname;
    const lokal = /^(localhost|127\.|\[::1\]|192\.168\.|10\.)/.test(host);
    throw new Error(lokal
      ? `Keine Verbindung zu ${host}. Bei einem Modell auf diesem Rechner: Server gestartet? Herkunft erlaubt (Ollama: OLLAMA_ORIGINS=*)? Chrome blockiert Zugriffe von Webseiten auf lokale Adressen, bis man die Nachfrage „Geräte im lokalen Netzwerk“ erlaubt.`
      : `Keine Verbindung zu ${host}. Mögliche Gründe: Adresse falsch oder der Anbieter erlaubt keine Aufrufe direkt aus dem Browser (CORS).`);
  } finally {
    clearTimeout(timer);
  }
  let data = await res.json().catch(() => ({}));
  if (Array.isArray(data) && !res.ok) data = data[0] || {}; // Gemini liefert Fehler teils als Array
  if (!res.ok) {
    const grund = data?.error?.message || data?.message || res.statusText;
    if (res.status === 401 || res.status === 403) throw new Error(`Zugriff verweigert (${res.status}): ${grund}. API-Key prüfen.`);
    if (res.status === 404) throw new Error(`Nicht gefunden (404): ${grund}. Modell prüfen.`);
    if (res.status === 429) throw new Error(`Rate-Limit oder Guthaben erschöpft (429): ${grund}`);
    throw new Error(`Fehler ${res.status}: ${grund}`);
  }
  return data;
}

async function frageOpenAI(system, nutzer) {
  const data = await openAiAnfrage("/chat/completions", {
    model: akt().modell,
    messages: [{ role: "system", content: system }, { role: "user", content: nutzer }],
  });
  const text = data?.choices?.[0]?.message?.content;
  if (typeof text !== "string") throw new Error("Die Antwort enthält keinen Text (choices[0].message.content fehlt).");
  return text;
}

// Anthropic über das offizielle SDK, bei Bedarf von esm.sh geladen.
let AnthropicSdk = null;
async function anthropicClient() {
  if (!AnthropicSdk) {
    try {
      AnthropicSdk = (await import(ANTHROPIC_SDK_URL)).default;
    } catch {
      throw new Error("Das Anthropic-SDK ließ sich nicht von esm.sh laden (Netz oder Seite blockiert das).");
    }
  }
  const a = akt();
  return new AnthropicSdk({
    apiKey: a.key,
    baseURL: a.url || undefined,
    dangerouslyAllowBrowser: true, // gewollt: der Key gehört dem Nutzer und bleibt in seinem Browser
    timeout: KI_TIMEOUT_MS,
    maxRetries: 1,
  });
}
function anthropicFehler(e) {
  if (!AnthropicSdk) return e;
  if (e instanceof AnthropicSdk.AuthenticationError) return new Error("API-Key ungültig (401).");
  if (e instanceof AnthropicSdk.PermissionDeniedError) return new Error("Der API-Key hat keine Berechtigung (403).");
  if (e instanceof AnthropicSdk.NotFoundError) return new Error(`Modell „${akt().modell}“ nicht gefunden (404).`);
  if (e instanceof AnthropicSdk.RateLimitError) return new Error("Rate-Limit erreicht (429), kurz warten.");
  if (e instanceof AnthropicSdk.BadRequestError) return new Error(`Anfrage abgelehnt (400): ${e.message}`);
  // APIConnectionError erbt von APIError, deshalb zuerst.
  if (e instanceof AnthropicSdk.APIConnectionError) return new Error("Anthropic-API nicht erreichbar (Netz, Adresse oder CORS).");
  if (e instanceof AnthropicSdk.APIError) return new Error(`Anthropic-API meldet ${e.status ?? "Fehler"}: ${e.message}`);
  return e;
}
async function frageAnthropic(system, nutzer, maxTokens = 8192) {
  const client = await anthropicClient();
  let msg;
  try {
    msg = await client.messages.create({
      model: akt().modell,
      max_tokens: maxTokens,
      system,
      messages: [{ role: "user", content: nutzer }],
    });
  } catch (e) {
    throw anthropicFehler(e);
  }
  if (msg.stop_reason === "refusal") throw new Error("Das Modell hat die Anfrage abgelehnt.");
  const text = msg.content.filter((b) => b.type === "text").map((b) => b.text).join("\n");
  if (!text && msg.stop_reason === "max_tokens") throw new Error("Antwort abgeschnitten, bevor Text kam (max_tokens).");
  return text;
}

function frageEigenesModell(system, nutzer) {
  return akt().typ === "anthropic" ? frageAnthropic(system, nutzer) : frageOpenAI(system, nutzer);
}

// Modellliste des Anbieters. Offensichtliche Nicht-Chat-Modelle (Embeddings, Bild, Audio …) fliegen raus –
// eine Namens-Heuristik, keine Garantie.
const NICHT_CHAT = /embed|tts|whisper|dall-e|davinci|babbage|imagen|veo|moderation|transcri|audio|realtime|image|aqa|guard|lyria/i;
async function ladeModelle() {
  const a = akt();
  let liste = [];
  if (a.typ === "anthropic") {
    const client = await anthropicClient();
    try {
      for await (const m of client.models.list({ limit: 100 })) liste.push({ id: m.id, name: m.display_name || m.id, frei: false });
    } catch (e) {
      throw anthropicFehler(e);
    }
  } else {
    const data = await openAiAnfrage("/models");
    const roh = Array.isArray(data?.data) ? data.data : Array.isArray(data?.models) ? data.models : [];
    liste = roh
      .map((m) => {
        const id = String(m?.id || m?.name || "").replace(/^models\//, "");
        const p = m?.pricing;
        const frei = !!p && Number(p.prompt) === 0 && Number(p.completion) === 0;
        const name = typeof m?.name === "string" && m.name && m.name.replace(/^models\//, "") !== id ? m.name : id;
        return { id, name, frei };
      })
      .filter((m) => m.id);
  }
  const ids = new Set();
  return liste
    .filter((m) => !NICHT_CHAT.test(m.id) && !ids.has(m.id) && ids.add(m.id))
    .sort((x, y) => x.name.localeCompare(y.name, "de"));
}

function auswerten(antwort) {
  const { daten, glsl } = parseKiAntwort(antwort);
  if (!daten && !glsl) throw new Error("Die Antwort der KI war nicht lesbar. Bitte noch einmal versuchen (Details: „Rohantwort der KI anzeigen“).");
  return { daten, glsl, regler: sanitizeRegler(daten?.regler), bildprompt: sanitizeBildprompt(daten?.bildprompt), comment: typeof daten?.comment === "string" ? daten.comment.slice(0, 300) : "" };
}

// Eine KI-Runde. Liefert { daten, glsl, comment }.
async function ki(anfrage, quelle) {
  const name = kiName(quelle);
  if (quelle === "eigen") {
    const fehlt = eigenesModellFehlt();
    if (fehlt) throw new Error(fehlt);
    const antwort = await frageEigenesModell(systemPrompt("perchance"), nutzerPrompt(anfrage));
    merkeRoh(anfrage, antwort, name);
    return auswerten(antwort);
  }
  if (AUF_PERCHANCE) {
    const antwort = await frageKI(systemPrompt("perchance") + "\n\n" + nutzerPrompt(anfrage));
    merkeRoh(anfrage, antwort, name);
    return auswerten(antwort);
  }
  const res = await fetch("api/describe", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(anfrage),
  });
  const data = await res.json().catch(() => ({}));
  if (typeof data.roh === "string") merkeRoh(anfrage, data.roh, name);
  if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
  return { daten: data.state, glsl: data.glsl || "", regler: sanitizeRegler(data.regler), bildprompt: sanitizeBildprompt(data.bildprompt), comment: data.comment || "" };
}

async function describe(quelle = kiEinst.quelle) {
  const text = $("prompt").value.trim();
  if (!text) return;
  const neuesMuster = $("neuesMuster").checked;
  const name = kiName(quelle);
  const btn = $("describe");
  btn.disabled = true;
  $("kiAusweich").hidden = true;
  zeigeGlslFehler("");
  setStatus(`${name} denkt …`);
  try {
    const mitBild = $("mitBild").checked;
    const bildDa = bilder.da && !!bilder.liste[bilder.akt];
    const anfrage = {
      text, state: target, neuesMuster, eigenerCode, regler: reglerFuerKi(), anregung: zufallsAnregung(),
      mitBild, bildDa, bildPrompt: bildDa ? bilder.liste[bilder.akt].prompt : "",
    };
    const antwort = await ki(anfrage, quelle);
    const neu = sanitize(antwort.daten, target);
    let meldung = antwort.comment || "Übernommen.";

    if (antwort.glsl) {
      let neueRegler = antwort.regler || [];
      let r = setzeEigenesMuster(antwort.glsl);
      if (!r.ok) {
        setStatus(`Shader fehlerhaft, ${name} korrigiert …`);
        const zweit = await ki({ ...anfrage, state: neu, regler: neueRegler, reparatur: { code: r.code || antwort.glsl, fehler: r.fehler } }, quelle);
        if (zweit.glsl) r = setzeEigenesMuster(zweit.glsl);
        else r = { ok: false, fehler: "Keine Korrektur geliefert." };
        if (zweit.regler?.length) neueRegler = zweit.regler;
      }
      if (r.ok) {
        setzeRegler(neueRegler);
        editor.value = eigenerCode;
        zeigeGlslFehler("");
        if (neu.patternA !== "eigenes" && neu.patternB !== "eigenes") neu.patternA = "eigenes";
        meldung += " Neues Muster programmiert.";
      } else {
        zeigeGlslFehler(r.fehler);
        meldung += " Das eigene Muster ließ sich nicht kompilieren und wurde verworfen (Details unter „Eigener Shader-Code“).";
      }
    } else {
      // Folgewunsch ohne neuen Code: nur die Reglerstellungen übernehmen (gleitend)
      if (antwort.regler?.length && regler.defs.length) setzeRegler(antwort.regler, true);
      if (neuesMuster) meldung += ` ${name} hat keinen Shader-Code geliefert.`;
    }

    setState(neu, true);
    if (antwort.bildprompt) {
      $("bildPrompt").value = antwort.bildprompt;
      meldung += " Bild wird gezeichnet (siehe „Bilder“) …";
      zeichneBild(antwort.bildprompt).then((ok) => {
        if (status.textContent.endsWith("Bild wird gezeichnet (siehe „Bilder“) …")) {
          setStatus(status.textContent.replace(/ Bild wird gezeichnet.*$/, ok ? " Bild ist da." : ` Bild fehlgeschlagen: ${$("bildStatus").textContent}`), !ok);
        }
      });
    } else if (mitBild) {
      meldung += ` ${name} hat keinen Bildprompt geliefert.`;
    }
    setStatus(meldung);
  } catch (e) {
    setStatus(`Fehler (${name}): ${e.message}`, true);
    // Kein stilles Umschalten: Der Nutzer entscheidet, ob es mit der Standardquelle weitergeht.
    if (quelle === "eigen") {
      $("kiAusweich").textContent = `Mit ${STANDARD_NAME} versuchen`;
      $("kiAusweich").hidden = false;
    }
  } finally {
    btn.disabled = false;
  }
}
$("kiAusweich").addEventListener("click", () => describe("standard"));
$("wacheBehalten").addEventListener("click", () => {
  if (!wache.verworfen) return;
  const r = setzeEigenesMuster(wache.verworfen, { ohneWache: true });
  $("wacheBehalten").hidden = true;
  if (!r.ok) return setStatus(`Muster ließ sich nicht wiederherstellen: ${r.fehler}`, true);
  editor.value = eigenerCode;
  setzeAufloesung(0.5);
  wache.verworfen = null;
  setStatus("Muster behalten, bei 50 % Auflösung. Es kann ruckeln.");
});

// ---------- Panel „KI-Quelle“ ----------
{
  const MANUELL = "__manuell__";
  const SUCHE_AB = 30;
  const sel = $("kiAnbieter");
  const liste = $("kiModellListe");
  const suche = $("kiModellSuche");
  const manuell = $("kiModell");
  const info = $("kiModellInfo");
  $("kiStandardOption").textContent = `${STANDARD_NAME} (Standard)`;
  for (const [id, a] of Object.entries(ANBIETER)) sel.add(new Option(a.name, id));

  // geladene Liste gilt nur für die Kombination Anbieter|URL|Key, mit der sie geholt wurde
  const listenSchluessel = () => { const a = akt(); return `${a.id}|${a.url}|${a.key}`; };
  let geladen = { schluessel: "", modelle: [] };
  let versuchtFuer = "";
  let manuellAktiv = false;
  let ladeNr = 0;

  const anzeigeName = (m) =>
    (m.name === m.id ? m.id : `${m.name} — ${m.id}`) + (m.frei ? " (kostenlos)" : "");

  function listeZeichnen() {
    const a = akt();
    const f = suche.value.trim().toLowerCase();
    const treffer = geladen.modelle.filter((m) => !f || m.id.toLowerCase().includes(f) || m.name.toLowerCase().includes(f));
    liste.innerHTML = "";
    if (!a.modell) liste.add(new Option("– Modell wählen –", ""));
    else if (!treffer.some((m) => m.id === a.modell)) liste.add(new Option(`${a.modell} (gewählt)`, a.modell));
    for (const m of treffer) liste.add(new Option(anzeigeName(m), m.id));
    liste.add(new Option("Anderes Modell eingeben …", MANUELL));
    liste.value = a.modell || "";
  }

  function modellBereichZeigen() {
    const hatListe = geladen.modelle.length > 0 && geladen.schluessel === listenSchluessel();
    liste.hidden = !hatListe || manuellAktiv;
    suche.hidden = liste.hidden || geladen.modelle.length < SUCHE_AB;
    manuell.hidden = hatListe && !manuellAktiv;
    manuell.value = akt().modell;
    if (!liste.hidden) listeZeichnen();
  }

  async function modelleLaden() {
    const a = akt();
    const k = listenSchluessel();
    versuchtFuer = k;
    const fehlt = eigenesModellFehlt({ ohneModell: true });
    if (fehlt && !(a.listeOhneKey && !a.key && fehlt.includes("API-Key"))) {
      geladen = { schluessel: "", modelle: [] };
      info.textContent = a.keyNoetig && !a.key ? "API-Key eintragen, dann erscheint die Modellliste." : fehlt;
      modellBereichZeigen();
      return;
    }
    const nr = ++ladeNr;
    info.textContent = "lade Modelle …";
    try {
      const modelle = await ladeModelle();
      if (nr !== ladeNr) return; // inzwischen anderer Anbieter/Key
      geladen = { schluessel: k, modelle };
      manuellAktiv = false;
      const frei = modelle.filter((m) => m.frei).length;
      info.textContent = modelle.length
        ? `${modelle.length} Modelle${frei ? `, davon ${frei} kostenlos` : ""}.${modelle.length >= SUCHE_AB ? " Mit dem Suchfeld eingrenzen." : ""}`
        : "Der Anbieter hat keine Modelle geliefert – bitte von Hand eingeben.";
    } catch (e) {
      if (nr !== ladeNr) return;
      geladen = { schluessel: "", modelle: [] };
      info.textContent = `Modellliste nicht verfügbar: ${e.message} Modell bitte von Hand eingeben.`;
    }
    modellBereichZeigen();
  }

  function zeige() {
    const a = akt();
    $("kiQuelle").value = kiEinst.quelle;
    sel.value = a.id;
    $("kiEigen").hidden = kiEinst.quelle !== "eigen";
    $("kiUrlZeile").hidden = !a.urlFrei;
    $("kiUrl").value = a.url;
    $("kiUrl").placeholder = a.id === "andere" ? "z. B. https://api.mistral.ai/v1" : ANBIETER[a.id].url;
    $("kiKey").value = a.key;
    $("kiKey").placeholder = a.keyHinweis || "";
    manuell.placeholder = a.typ === "anthropic" ? "z. B. claude-sonnet-5-5" : "Modellname beim Anbieter";
    $("kiAnzeige").textContent = kiName();
    if (kiEinst.quelle === "eigen" && versuchtFuer !== listenSchluessel()) modelleLaden();
    else modellBereichZeigen();
  }

  const merke = () => { speichereKi(); $("kiTestErgebnis").textContent = ""; $("kiAnzeige").textContent = kiName(); };

  $("kiQuelle").addEventListener("change", (e) => { kiEinst.quelle = e.target.value; merke(); zeige(); });
  sel.addEventListener("change", (e) => {
    kiEinst.anbieter = e.target.value;
    manuellAktiv = false;
    suche.value = "";
    merke();
    zeige();
  });
  $("kiUrl").addEventListener("change", (e) => { kiEinst.urls[kiEinst.anbieter] = e.target.value.trim(); merke(); zeige(); });
  $("kiKey").addEventListener("change", (e) => { kiEinst.keys[kiEinst.anbieter] = e.target.value.trim(); merke(); zeige(); });
  $("kiKeyWeg").addEventListener("click", () => { kiEinst.keys[kiEinst.anbieter] = ""; merke(); zeige(); });
  liste.addEventListener("change", (e) => {
    if (e.target.value === MANUELL) {
      manuellAktiv = true;
      modellBereichZeigen();
      manuell.focus();
      return;
    }
    kiEinst.modelle[kiEinst.anbieter] = e.target.value;
    merke();
  });
  manuell.addEventListener("change", (e) => { kiEinst.modelle[kiEinst.anbieter] = e.target.value.trim(); merke(); });
  suche.addEventListener("input", listeZeichnen);
  $("kiModelleLaden").addEventListener("click", () => { manuellAktiv = false; modelleLaden(); });

  $("kiTesten").addEventListener("click", async () => {
    // Felder übernehmen, falls eines noch den Fokus hat (change kam noch nicht)
    const id = kiEinst.anbieter;
    if (!$("kiKey").hidden) kiEinst.keys[id] = $("kiKey").value.trim();
    if (!$("kiUrlZeile").hidden) kiEinst.urls[id] = $("kiUrl").value.trim();
    if (!manuell.hidden) kiEinst.modelle[id] = manuell.value.trim();
    merke();
    const aus = $("kiTestErgebnis");
    const fehlt = eigenesModellFehlt();
    if (fehlt) { aus.textContent = fehlt; aus.className = "err"; return; }
    aus.textContent = "teste …";
    aus.className = "";
    const t0 = performance.now();
    try {
      const sys = "Verbindungstest. Antworte nur mit dem Wort OK.";
      const antwort = akt().typ === "anthropic" ? await frageAnthropic(sys, "Test", 1024) : await frageOpenAI(sys, "Test");
      aus.textContent = `Verbindung steht (${Math.round(performance.now() - t0)} ms). Antwort: ${antwort.trim().slice(0, 80) || "(leer)"}`;
      aus.className = "ok";
    } catch (e) {
      aus.textContent = e.message;
      aus.className = "err";
    }
  });

  zeige();
}

// ---------- Editor für den eigenen Shader ----------
const editor = $("glsl");
function zeigeGlslFehler(text) {
  $("glslFehler").textContent = text;
}
$("kompilieren").addEventListener("click", () => {
  const r = setzeEigenesMuster(editor.value);
  if (r.ok) {
    editor.value = eigenerCode;
    zeigeGlslFehler("");
    if (target.patternA !== "eigenes" && target.patternB !== "eigenes") setState({ ...target, patternA: "eigenes" });
    setStatus("Eigenes Muster aktiv.");
  } else {
    zeigeGlslFehler(r.fehler);
  }
});
$("glslStandard").addEventListener("click", () => {
  setzeEigenesMuster(GLSL_STANDARD);
  setzeRegler([]);
  editor.value = eigenerCode;
  zeigeGlslFehler("");
});

// gespeichertes Muster vom letzten Besuch
{
  try {
    const r = sanitizeRegler(JSON.parse(speicher.lies(K_REGLER) || "null"));
    if (r) setzeRegler(r);
  } catch { speicher.weg(K_REGLER); }
  const gespeichert = speicher.lies(K_GLSL);
  if (gespeichert) {
    const r = setzeEigenesMuster(gespeichert);
    if (!r.ok) speicher.weg(K_GLSL);
  }
  editor.value = eigenerCode;
  if (speicher.lies(K_ABSTURZ)) {
    speicher.weg(K_ABSTURZ);
    setStatus("Das letzte eigene Muster hat die Grafik überlastet und wurde entfernt.", true);
  }
}

// ---------- Bilder ----------
// Generierte oder hochgeladene Standbilder dienen als Material: Muster "bild" (Kaleidoskop),
// Palette "bild" (Farben des Bildes) und Baustein bild() in eigenen Mustern.
// Zwei Texturen für weiches Überblenden, eine 256×1-Textur für die Bildpalette.
const K_BILDER = "kaleidoskop.bilder";
const K_BILDQUELLE = "kaleidoskop.bildquelle";
const BILD_MAX = 6;
const BILD_KANTE = 768;
const BILD_UEBERBLENDEN_S = 2.5;
const BILD_NEGATIV = "text, letters, watermark, signature, blurry, low quality";

function neueTextur(wrap) {
  const tex = gl.createTexture();
  gl.activeTexture(gl.TEXTURE4);
  gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([0, 0, 0, 255]));
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrap);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, wrap);
  gl.activeTexture(gl.TEXTURE0);
  return tex;
}

const bilder = {
  liste: [],          // { src (JPEG-data-URL), prompt }
  akt: -1,
  tex: [neueTextur(gl.MIRRORED_REPEAT), neueTextur(gl.MIRRORED_REPEAT)],
  palTex: neueTextur(gl.REPEAT),
  mix: 0,             // 0 = tex[0], 1 = tex[1]; während des Überblendens steigend
  blendet: false,
  da: false,
  wechselS: 0,
  seitWechsel: 0,
  zeichnet: false,
};

function texturAusCanvas(tex, quelle) {
  gl.activeTexture(gl.TEXTURE4);
  gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, quelle);
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
  gl.generateMipmap(gl.TEXTURE_2D);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
  gl.activeTexture(gl.TEXTURE0);
}

// Hauptfarben per k-means, nach Farbton geordnet, als geschlossener Verlauf (die Palette wiederholt sich).
// Stichprobe ohne Glättung, damit Kanten nicht zu Mischfarben verschwimmen; Startzentren möglichst
// verschieden (jeweils die Farbe, die am weitesten von den bisherigen entfernt ist).
function paletteAusBild(quelle) {
  const N = 64;
  const c = document.createElement("canvas");
  c.width = c.height = N;
  const g = c.getContext("2d", { willReadFrequently: true });
  g.imageSmoothingEnabled = false;
  g.drawImage(quelle, 0, 0, N, N);
  const d = g.getImageData(0, 0, N, N).data;
  const px = [];
  for (let i = 0; i < d.length; i += 4) px.push([d[i], d[i + 1], d[i + 2]]);
  const abstand = (a, b) => (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2;
  const buntheit = (p) => Math.max(...p) - Math.min(...p);
  const K = 6;
  let zentren = [px.reduce((a, b) => (buntheit(b) > buntheit(a) ? b : a)).slice()];
  while (zentren.length < K) {
    let best = px[0], bd = -1;
    for (const p of px) {
      const dd = Math.min(...zentren.map((z) => abstand(p, z)));
      if (dd > bd) { bd = dd; best = p; }
    }
    if (bd < 400) break;                 // keine deutlich neue Farbe mehr
    zentren.push(best.slice());
  }
  for (let runde = 0; runde < 10; runde++) {
    const summe = zentren.map(() => [0, 0, 0, 0]);
    for (const p of px) {
      let best = 0, bd = Infinity;
      zentren.forEach((z, k) => {
        const dd = (p[0] - z[0]) ** 2 + (p[1] - z[1]) ** 2 + (p[2] - z[2]) ** 2;
        if (dd < bd) { bd = dd; best = k; }
      });
      const s = summe[best];
      s[0] += p[0]; s[1] += p[1]; s[2] += p[2]; s[3]++;
    }
    zentren = summe.filter((s) => s[3] > 0).map((s) => [s[0] / s[3], s[1] / s[3], s[2] / s[3]]);
  }
  const farbton = (z) => Math.atan2(Math.sqrt(3) * (z[1] - z[2]), 2 * z[0] - z[1] - z[2]);
  zentren.sort((a, b) => farbton(a) - farbton(b));
  const W = 256;
  const daten = new Uint8Array(W * 4);
  for (let x = 0; x < W; x++) {
    const pos = (x / W) * zentren.length;
    const i = Math.floor(pos);
    const f = pos - i;
    const w = f * f * (3 - 2 * f);
    const a = zentren[i], b = zentren[(i + 1) % zentren.length];
    for (let k = 0; k < 3; k++) daten[x * 4 + k] = Math.round(a[k] + (b[k] - a[k]) * w);
    daten[x * 4 + 3] = 255;
  }
  gl.activeTexture(gl.TEXTURE4);
  gl.bindTexture(gl.TEXTURE_2D, bilder.palTex);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, W, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, daten);
  gl.activeTexture(gl.TEXTURE0);
}

// Beliebige Bildquelle → quadratisch beschnittenes Canvas (BILD_KANTE) + JPEG-data-URL zum Speichern.
function quadrat(quelle) {
  const w = quelle.width, h = quelle.height;
  const k = Math.min(w, h);
  const c = document.createElement("canvas");
  c.width = c.height = Math.min(BILD_KANTE, k);
  c.getContext("2d").drawImage(quelle, (w - k) / 2, (h - k) / 2, k, k, 0, 0, c.width, c.height);
  return { canvas: c, src: c.toDataURL("image/jpeg", 0.85) };
}

async function bitmapAus(src) {
  if (src instanceof Blob) return createImageBitmap(src);
  try {
    const r = await fetch(src);
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    return await createImageBitmap(await r.blob());
  } catch (e) {
    // Fremdadresse ohne fetch-Freigabe: als <img> mit CORS versuchen
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.src = src;
    await img.decode().catch(() => { throw new Error(`Bild ließ sich nicht laden (${e.message}).`); });
    return img;
  }
}

function speichereBilder() {
  const daten = () => JSON.stringify({ akt: bilder.akt, liste: bilder.liste });
  for (;;) {
    try { localStorage.setItem(K_BILDER, daten()); return; } catch { /* voll oder privat */ }
    if (bilder.liste.length <= 1) { speicher.weg(K_BILDER); return; }
    bilder.liste.shift();               // ältestes opfern, bis es passt
    bilder.akt = Math.max(0, bilder.akt - 1);
    zeigeBildListe();
  }
}

// Bild i anzeigen; mit sanft über BILD_UEBERBLENDEN_S überblenden.
async function zeigeBild(i, sanft = true) {
  const eintrag = bilder.liste[i];
  if (!eintrag) return;
  const quelle = await bitmapAus(eintrag.src);
  if (bilder.blendet) {                 // laufende Überblendung abschließen
    bilder.tex.reverse();
    bilder.blendet = false;
    bilder.mix = 0;
  }
  if (sanft && bilder.da) {
    texturAusCanvas(bilder.tex[1], quelle);
    bilder.mix = 0;
    bilder.blendet = true;
  } else {
    texturAusCanvas(bilder.tex[0], quelle);
    bilder.mix = 0;
  }
  paletteAusBild(quelle);
  bilder.da = true;
  bilder.akt = i;
  bilder.seitWechsel = 0;
  speichereBilder();
  zeigeBildListe();
}

function bildSchritt(dt) {
  if (bilder.blendet) {
    bilder.mix += dt / BILD_UEBERBLENDEN_S;
    if (bilder.mix >= 1) {
      bilder.tex.reverse();
      bilder.mix = 0;
      bilder.blendet = false;
    }
  }
  if (bilder.wechselS > 0 && bilder.liste.length > 1 && !document.hidden) {
    bilder.seitWechsel += dt;
    if (bilder.seitWechsel >= bilder.wechselS) {
      bilder.seitWechsel = 0;
      zeigeBild((bilder.akt + 1) % bilder.liste.length).catch((e) => setBildStatus(e.message, true));
    }
  }
}

async function bildHinzu(quelle, prompt) {
  const { src } = quadrat(quelle);
  bilder.liste.push({ src, prompt: prompt || "" });
  while (bilder.liste.length > BILD_MAX) bilder.liste.shift();
  await zeigeBild(bilder.liste.length - 1, true);
}

function bildEntfernen(i) {
  bilder.liste.splice(i, 1);
  if (!bilder.liste.length) {
    bilder.akt = -1;
    bilder.da = false;
    bilder.blendet = false;
    speicher.weg(K_BILDER);
    zeigeBildListe();
    return;
  }
  if (i === bilder.akt) zeigeBild(Math.min(i, bilder.liste.length - 1), true).catch((e) => setBildStatus(e.message, true));
  else {
    if (i < bilder.akt) bilder.akt--;
    speichereBilder();
    zeigeBildListe();
  }
}

function zeigeBildListe() {
  const box = $("bildListe");
  box.textContent = "";
  bilder.liste.forEach((b, i) => {
    const kachel = document.createElement("div");
    kachel.className = "bild" + (i === bilder.akt ? " akt" : "");
    kachel.title = b.prompt || "eigenes Foto";
    const img = document.createElement("img");
    img.src = b.src;
    img.alt = b.prompt || "Bild";
    const weg = document.createElement("button");
    weg.className = "weg";
    weg.textContent = "×";
    weg.title = "Bild entfernen";
    weg.addEventListener("click", (e) => { e.stopPropagation(); bildEntfernen(i); });
    kachel.addEventListener("click", () => zeigeBild(i, true).catch((e) => setBildStatus(e.message, true)));
    kachel.append(img, weg);
    box.appendChild(kachel);
  });
  const akt = bilder.liste[bilder.akt];
  $("bildAnzeige").textContent = bilder.liste.length ? `${bilder.akt + 1} von ${bilder.liste.length}` : "keins";
  if (akt && akt.prompt && document.activeElement !== $("bildPrompt")) $("bildPrompt").value = akt.prompt;
}

function setBildStatus(text, fehler = false) {
  $("bildStatus").textContent = text;
  $("bildStatus").className = fehler ? "hint err" : "hint";
}

const mitTimeout = (promise, ms, was) => Promise.race([
  promise,
  new Promise((_, rej) => setTimeout(() => rej(new Error(`${was}: keine Antwort nach ${Math.round(ms / 1000)} s.`)), ms)),
]);

const BILDQUELLEN = {
  perchance: {
    name: "Perchance (Standard)",
    nurPerchance: true,
    async zeichne(prompt) {
      if (typeof window.image !== "function") {
        throw new Error("Bild-Plugin fehlt. Linke Seite: Zeile „image = {import:text-to-image-plugin}“ ergänzen, rechte Seite durch die neue Ladeschale ersetzen.");
      }
      const seed = Math.floor(Math.random() * 1e9);
      // Zusatzwerte nimmt das Plugin in der Schreibweise (name:::wert) im Prompt entgegen (wie in PROXIMA).
      const r = await mitTimeout(Promise.resolve(window.image({ prompt: `${prompt} (negativePrompt:::${BILD_NEGATIV}) (seed:::${seed})` })), 180000, "Bild-Plugin");
      const src = typeof r === "string" ? r : r && (r.dataUrl || r.url || r.imageUrl || r.src);
      if (!src) throw new Error("Das Bild-Plugin lieferte keine Bilddaten.");
      return bitmapAus(src);
    },
  },
  pollinations: {
    name: "Pollinations (frei)",
    async zeichne(prompt) {
      const seed = Math.floor(Math.random() * 1e9);
      const url = `https://image.pollinations.ai/prompt/${encodeURIComponent(prompt.slice(0, 550))}?width=${BILD_KANTE}&height=${BILD_KANTE}&seed=${seed}&nologo=true`;
      const ab = new AbortController();
      const timer = setTimeout(() => ab.abort(), 120000);
      let r;
      try {
        r = await fetch(url, { signal: ab.signal });
      } catch (e) {
        throw new Error(e.name === "AbortError" ? "Pollinations: keine Antwort nach 120 s."
          : "Pollinations nicht erreichbar oder blockiert den Zugriff aus dem Browser (CORS).");
      } finally {
        clearTimeout(timer);
      }
      if (!r.ok) throw new Error(`Pollinations: HTTP ${r.status}. Anderen Prompt oder später nochmal versuchen.`);
      return createImageBitmap(await r.blob());
    },
  },
};

// Zeichnet ein Bild mit der gewählten Quelle und blendet es ein. Liefert true bei Erfolg.
async function zeichneBild(prompt) {
  prompt = sanitizeBildprompt(prompt);
  if (!prompt) { setBildStatus("Erst einen Bildprompt eintragen.", true); return false; }
  if (bilder.zeichnet) { setBildStatus("Es wird schon ein Bild gezeichnet …"); return false; }
  const quelle = BILDQUELLEN[$("bildQuelle").value] || BILDQUELLEN.pollinations;
  bilder.zeichnet = true;
  $("bildZeichnen").disabled = true;
  const start = performance.now();
  setBildStatus(`${quelle.name} zeichnet …`);
  try {
    const bmp = await quelle.zeichne(prompt);
    await bildHinzu(bmp, prompt);
    setBildStatus(`Bild fertig (${Math.round((performance.now() - start) / 1000)} s).`);
    return true;
  } catch (e) {
    setBildStatus(e.message, true);
    return false;
  } finally {
    bilder.zeichnet = false;
    $("bildZeichnen").disabled = false;
  }
}

{
  const sel = $("bildQuelle");
  for (const [id, q] of Object.entries(BILDQUELLEN)) {
    if (q.nurPerchance && !AUF_PERCHANCE) continue;
    sel.add(new Option(q.name, id));
  }
  const gemerkt = speicher.lies(K_BILDQUELLE);
  sel.value = gemerkt && [...sel.options].some((o) => o.value === gemerkt) ? gemerkt : sel.options[0].value;
  sel.addEventListener("change", () => speicher.schreib(K_BILDQUELLE, sel.value));

  $("bildZeichnen").addEventListener("click", () => zeichneBild($("bildPrompt").value));
  $("bildHochladen").addEventListener("click", () => $("bildDatei").click());
  $("bildDatei").addEventListener("change", async (e) => {
    const datei = e.target.files?.[0];
    e.target.value = "";
    if (!datei) return;
    try {
      await bildHinzu(await createImageBitmap(datei), "");
      setBildStatus("Foto übernommen.");
    } catch (err) {
      setBildStatus(`Foto ließ sich nicht lesen (${err.message}).`, true);
    }
  });
  $("bildWechsel").addEventListener("change", (e) => {
    bilder.wechselS = Number(e.target.value);
    bilder.seitWechsel = 0;
  });

  // gespeicherte Bilder vom letzten Besuch
  try {
    const g = JSON.parse(speicher.lies(K_BILDER) || "null");
    if (g && Array.isArray(g.liste)) {
      bilder.liste = g.liste.filter((b) => b && typeof b.src === "string" && b.src.startsWith("data:image/")).slice(-BILD_MAX)
        .map((b) => ({ src: b.src, prompt: sanitizeBildprompt(b.prompt) }));
      if (bilder.liste.length) {
        const i = Number.isInteger(g.akt) && g.akt >= 0 && g.akt < bilder.liste.length ? g.akt : bilder.liste.length - 1;
        zeigeBild(i, false).catch(() => {});
      }
    }
  } catch { speicher.weg(K_BILDER); }
  zeigeBildListe();
}

$("describe").addEventListener("click", () => describe());
$("prompt").addEventListener("keydown", (e) => {
  if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) describe();
});
$("random").addEventListener("click", () => setState(randomState(), true));
$("reset").addEventListener("click", () => setState(defaultState(), true));
$("fullscreen").addEventListener("click", toggleFullscreen);
$("einklappen").addEventListener("click", () => panelZeigen(false));
$("ausklappen").addEventListener("click", () => panelZeigen(true));

function panelZeigen(an) {
  $("panel").classList.toggle("hidden", !an);
  $("ausklappen").hidden = an;
}
const panelSichtbar = () => !$("panel").classList.contains("hidden");

async function toggleFullscreen() {
  const d = document;
  const el = d.documentElement;
  try {
    if (d.fullscreenElement || d.webkitFullscreenElement) {
      await (d.exitFullscreen || d.webkitExitFullscreen).call(d);
    } else if (el.requestFullscreen) {
      await el.requestFullscreen();
    } else if (el.webkitRequestFullscreen) {
      el.webkitRequestFullscreen();
    } else {
      setStatus("Vollbild unterstützt dieser Browser nicht. Auf dem iPhone: Teilen → „Zum Home-Bildschirm“.", true);
    }
  } catch {
    setStatus("Vollbild wurde verweigert (auf Perchance ggf. nur über die direkte Generator-Seite möglich).", true);
  }
}

addEventListener("keydown", (e) => {
  if (e.target.matches("textarea, input, select")) return;
  const k = e.key.toLowerCase();
  if (k === "h") panelZeigen(!panelSichtbar());
  else if (k === "f") toggleFullscreen();
  else if (k === "r") setState(randomState(), true);
});

// ---------- Renderloop ----------

// fps-Anzeige im Debug-Bereich (zweimal pro Sekunde)
const fpsZaehler = { bilder: 0, zeit: 0 };
function fpsMessen(dtRoh) {
  fpsZaehler.bilder++;
  fpsZaehler.zeit += dtRoh;
  if (fpsZaehler.zeit < 0.5) return;
  if (!$("debugBox").hidden) {
    $("fpsAnzeige").textContent = `${Math.round(fpsZaehler.bilder / fpsZaehler.zeit)} fps · Auflösung ${Math.round(aufloesung * 100)} % (${canvas.width}×${canvas.height})` +
      (gpuName ? ` · ${gpuName}` : "");
  }
  fpsZaehler.bilder = 0;
  fpsZaehler.zeit = 0;
}

let time = 0;
let last = performance.now();
let frame = 0;

function step(now) {
  const dtRoh = (now - last) / 1000;
  const dt = Math.min(0.1, dtRoh);
  wache.messe(dtRoh);
  last = now;

  bildSchritt(dt);
  fpsMessen(dtRoh);
  const kr = 1 - Math.pow(0.05, dt);
  for (let i = 0; i < REGLER_MAX; i++) regler.wert[i] += (regler.ziel[i] - regler.wert[i]) * kr;

  // weicher Übergang zu neuen Werten (~1,5 s)
  if (tween > 0) {
    tween = Math.max(0, tween - dt / 1.5);
    const k = 1 - Math.pow(0.02, dt);
    for (const [key, d] of Object.entries(SLIDERS)) {
      shown[key] = tween === 0 ? target[key] : shown[key] + (target[key] - shown[key]) * k;
      if (d.step === 1 && tween === 0) shown[key] = target[key];
    }
    shown.patternA = target.patternA;
    shown.patternB = target.patternB;
    shown.palette = target.palette;
    shown.laserModus = target.laserModus;
    shown.laserFarbe = target.laserFarbe;
  }

  time += dt * shown.speed;
  render(now / 1000);
  requestAnimationFrame(step);
}

// Linienspiel: Ecken prallen linear zwischen den Bildrändern hin und her (Dreieckswelle).
// Feste Startwerte und Tempi je Ecke, damit sich das Muster nach jedem Laden gleich verhält.
const LINIEN_ECKEN = Array.from({ length: 8 }, (_, i) => {
  const r = (n) => { const x = Math.sin(i * 12.9898 + n * 78.233) * 43758.5453; return x - Math.floor(x); };
  return { sx: r(1), sy: r(2), vx: 0.07 + 0.1 * r(3), vy: 0.07 + 0.1 * r(4) };
});
const linienPunkte = new Float32Array(256);
const linienRahmen = new Float32Array(128);
const zickzack = (x) => Math.abs((x - Math.floor(x)) * 2 - 1) * 2 - 1;
function berechneLinien(t, zoom, kopien) {
  const m = Math.min(canvas.width, canvas.height);
  const bx = 0.5 * canvas.width / m * zoom * 0.92;
  const by = 0.5 * canvas.height / m * zoom * 0.92;
  for (let f = 0; f < 2; f++) {
    for (let j = 0; j < kopien; j++) {
      const tj = t - j * 0.12;
      for (let k = 0; k < 4; k++) {
        const e = LINIEN_ECKEN[f * 4 + k];
        const i = (f * 64 + j * 4 + k) * 2;
        linienPunkte[i] = bx * zickzack(e.vx * tj + e.sx);
        linienPunkte[i + 1] = by * zickzack(e.vy * tj + e.sy);
      }
      const b = (f * 64 + j * 4) * 2;
      const xs = [linienPunkte[b], linienPunkte[b + 2], linienPunkte[b + 4], linienPunkte[b + 6]];
      const ys = [linienPunkte[b + 1], linienPunkte[b + 3], linienPunkte[b + 5], linienPunkte[b + 7]];
      linienRahmen.set([Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)], (f * 16 + j) * 4);
    }
  }
}

function render(clock) {
  const s = shown;
  const src = targets[frame % 2];
  const dst = targets[(frame + 1) % 2];
  frame++;

  gl.bindFramebuffer(gl.FRAMEBUFFER, dst.fb);
  gl.viewport(0, 0, canvas.width, canvas.height);
  gl.useProgram(scene.p);
  const u = scene.u;
  gl.activeTexture(gl.TEXTURE0);
  gl.bindTexture(gl.TEXTURE_2D, src.tex);
  gl.uniform1i(u.uPrev, 0);
  gl.uniform2f(u.uRes, canvas.width, canvas.height);
  gl.uniform1f(u.uTime, time);
  gl.uniform1f(u.uClock, clock);
  gl.uniform1i(u.uPatA, PATTERNS.indexOf(s.patternA));
  gl.uniform1i(u.uPatB, PATTERNS.indexOf(s.patternB));
  gl.uniform1f(u.uMix, s.mix);
  gl.uniform1f(u.uZoom, s.zoom);
  gl.uniform1f(u.uSym, Math.round(s.symmetry));
  gl.uniform1f(u.uWarp, s.warp);
  gl.uniform1f(u.uTwist, s.twist);
  gl.uniform1f(u.uDetail, Math.round(s.detail));
  gl.uniform1f(u.uHue, s.hueShift);
  gl.uniform1f(u.uColorSpeed, s.colorSpeed);
  gl.uniform1f(u.uSat, s.saturation);
  gl.uniform1f(u.uContrast, s.contrast);
  gl.uniform1f(u.uPulse, s.pulse);
  gl.uniform1f(u.uFeedback, s.feedback);
  for (let i = 0; i < REGLER_MAX; i++) if (u[`regler${i + 1}`]) gl.uniform1f(u[`regler${i + 1}`], regler.wert[i]);
  // Bilder auf Einheit 1/2, Bildpalette auf 3 (0 ist das Nachleuchten)
  [bilder.tex[0], bilder.tex[1], bilder.palTex].forEach((tex, i) => {
    gl.activeTexture(gl.TEXTURE1 + i);
    gl.bindTexture(gl.TEXTURE_2D, tex);
  });
  gl.activeTexture(gl.TEXTURE0);
  if (u.uBild0) gl.uniform1i(u.uBild0, 1);
  if (u.uBild1) gl.uniform1i(u.uBild1, 2);
  if (u.uPalTex) gl.uniform1i(u.uPalTex, 3);
  if (u.uBildMix) gl.uniform1f(u.uBildMix, bilder.blendet ? bilder.mix : 0);
  if (u.uBildDa) gl.uniform1f(u.uBildDa, bilder.da ? 1 : 0);
  if (u.uPalBild) gl.uniform1f(u.uPalBild, bilder.da && s.palette === "bild" ? 1 : 0);
  const linienSichtbar = (s.patternA === "linien" && s.mix < 0.999) || (s.patternB === "linien" && s.mix > 0.001);
  if (linienSichtbar && u["uLinien[0]"]) {
    berechneLinien(time, s.zoom, 4 + Math.round(s.detail));
    gl.uniform2fv(u["uLinien[0]"], linienPunkte);
    gl.uniform4fv(u["uLinienRahmen[0]"], linienRahmen);
  }
  gl.uniform1f(u.uLaser, s.laser);
  if (s.laser > 0.001) {
    gl.uniform1f(u.uLaserN, Math.round(s.laserAnzahl));
    gl.uniform1f(u.uLaserBreite, s.laserBreite);
    gl.uniform1f(u.uLaserTempo, s.laserTempo);
    gl.uniform1f(u.uLaserDunst, s.laserDunst);
    gl.uniform1f(u.uLaserDunkel, s.laserDunkel);
    gl.uniform1i(u.uLaserModus, Math.max(0, Object.keys(LASER_MODI).indexOf(s.laserModus)));
    gl.uniform1i(u.uLaserFarbe, Math.max(0, LASER_FARBEN.indexOf(s.laserFarbe)));
  }
  const pal = PALETTES[s.palette];
  gl.uniform3fv(u.uPa, pal.a);
  gl.uniform3fv(u.uPb, pal.b);
  gl.uniform3fv(u.uPc, pal.c);
  gl.uniform3fv(u.uPd, pal.d);
  gl.drawArrays(gl.TRIANGLES, 0, 3);

  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  gl.useProgram(copy.p);
  gl.bindTexture(gl.TEXTURE_2D, dst.tex);
  gl.uniform1i(copy.u.uTex, 0);
  gl.uniform2f(copy.u.uRes, canvas.width, canvas.height);
  gl.drawArrays(gl.TRIANGLES, 0, 3);
}

requestAnimationFrame(step);
