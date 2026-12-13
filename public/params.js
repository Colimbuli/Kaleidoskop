// Gemeinsame Logik für Browser, Server und Tests:
// Parameter, Paletten, Validierung, KI-Prompts, Antwort-Parser, GLSL-Prüfung.
// Keine Abhängigkeiten, kein DOM. Wird für Perchance in perchance/app.html eingebaut.

export const PATTERNS = ["fraktal", "tunnel", "plasma", "spirale", "julia", "wellen", "eigenes"];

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
};

export function defaultState() {
  const s = { patternA: "fraktal", patternB: "tunnel", palette: "neon" };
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
  return out;
}

export function randomState() {
  const pick = (a) => a[Math.floor(Math.random() * a.length)];
  const s = {
    patternA: pick(PATTERNS),
    patternB: pick(PATTERNS),
    palette: pick(Object.keys(PALETTES)),
  };
  for (const [k, d] of Object.entries(SLIDERS)) {
    s[k] = d.min + Math.random() * (d.max - d.min);
  }
  s.speed = Math.min(s.speed, 1.5);
  s.feedback = Math.min(s.feedback, 0.85);
  return sanitize(s);
}

// ---------- Eigenes Muster (GLSL) ----------

export const GLSL_MAX_ZEICHEN = 3000;
export const GLSL_MAX_SCHLEIFE = 64;    // Obergrenze je for-Schleife
export const GLSL_MAX_KOSTEN = 512;     // Iterationen pro Pixel, verschachtelte Schleifen multipliziert

export const GLSL_STANDARD = `vec2 eigenes(vec2 p, float t) {
  float r = length(p);
  float a = atan(p.y, p.x);
  float v = sin(10.0 * r - t * 2.0) * cos(5.0 * a + t);
  return vec2(r * 0.5 + v * 0.2, 0.6 + 0.4 * v);
}`;

const GLSL_VERTRAG = `EIGENES MUSTER (GLSL ES 3.0):
Wenn die Beschreibung ein Motiv verlangt, das die eingebauten Muster nicht treffen (z. B. Sterne, Gitter, Blüten, Augen, Zellen, Blitze), schreibe eine eigene Funktion und setze patternA auf "eigenes". Sonst lass den Code leer.
Vertrag:
- Signatur genau: vec2 eigenes(vec2 p, float t)
- p: Bildkoordinate, etwa -1..1, bereits gezoomt, verdreht und kaleidoskopisch gespiegelt. t: Zeit in Sekunden (bereits mit Geschwindigkeit skaliert).
- Rückgabe: vec2(farbindex, helligkeit). farbindex ist eine beliebige Zahl (die Palette wiederholt sich alle 1.0), helligkeit 0..1.
- Verfügbar: alle GLSL-Funktionen (sin, cos, atan, length, fract, mod, smoothstep, mix, ...), die Konstante TAU, mat2 rot(float winkel), float uDetail (Detailgrad 1..12).
- Eigene Hilfsfunktionen sind erlaubt, wenn sie vor eigenes() stehen.
- Verboten: while, do, uniform, texture, main, #-Direktiven, gl_-Variablen.
- for-Schleifen nur in der Form for (int i = 0; i < 32; i++) mit fester Zahl als Grenze, höchstens ${GLSL_MAX_SCHLEIFE}. Verschachtelte Schleifen zusammen höchstens ${GLSL_MAX_KOSTEN} Durchläufe.
- Floats immer mit Punkt schreiben: 1.0 statt 1. Keine impliziten int/float-Umwandlungen.
- Höchstens ${GLSL_MAX_ZEICHEN} Zeichen.
Beispiel:
vec2 eigenes(vec2 p, float t) {
  vec2 g = fract(p * 4.0) - 0.5;
  float d = length(g) - 0.3 * (0.5 + 0.5 * sin(t));
  return vec2(length(p) + t * 0.1, smoothstep(0.05, 0.0, abs(d)));
}`;

function grundPrompt() {
  return `Du steuerst einen psychedelischen Visualisierer (WebGL, ähnlich Winamp/MilkDrop).
Übersetze die Beschreibung des Nutzers in Parameterwerte.

Muster (patternA und patternB, überblendet mit "mix"):
- fraktal: Kaleidoskop-Fraktal, kristallin, organisch verästelt
- tunnel: Flug durch einen Tunnel, Sog, Tiefe
- plasma: weiche, wabernde Farbflächen, Lavalampe
- spirale: Spiralarme, Hypnose, Strudel
- julia: Julia-Menge, filigrane Fraktalränder
- wellen: Interferenzringe, Wasser, Schwingungen
- eigenes: das eigene GLSL-Muster (siehe unten)

Paletten: ${Object.keys(PALETTES).join(", ")}

Numerische Parameter (Bereich, Bedeutung):
${Object.entries(SLIDERS).map(([k, d]) => `- ${k}: ${d.min} bis ${d.max}${d.step === 1 ? " (Ganzzahl)" : ""}, ${d.desc}`).join("\n")}

Regeln:
- Du bekommst den aktuellen Zustand. Relative Wünsche ("schneller", "mehr Rot", "ruhiger") verändern ihn gezielt; nicht genannte Werte bleiben ungefähr gleich.
- Eine vollständig neue Szenenbeschreibung darf alle Werte neu setzen.
- Bleib in den Bereichen. Hohe Geschwindigkeit plus hohes Pulsieren kann flackern; vermeide das, wenn nicht ausdrücklich verlangt.
- "comment": ein kurzer deutscher Satz, was du eingestellt hast.

${GLSL_VERTRAG}`;
}

const FELDER = ["patternA", "patternB", "palette", ...Object.keys(SLIDERS), "comment"];
const ZAUN = "```";

// kanal: "claude" (Structured Output, glsl als JSON-Feld) oder "perchance" (Freitext mit Codeblöcken)
export function systemPrompt(kanal) {
  if (kanal === "claude") {
    return grundPrompt() + `

Antworte nur mit dem JSON-Objekt. Das Feld "glsl" enthält den kompletten Code des eigenen Musters oder "" ohne eigenes Muster.`;
  }
  return grundPrompt() + `

ANTWORTFORMAT (genau so, ohne weiteren Text davor oder danach):
${ZAUN}json
{ ${FELDER.map((f) => `"${f}": ...`).join(", ")} }
${ZAUN}
${ZAUN}glsl
vec2 eigenes(vec2 p, float t) { ... }
${ZAUN}
Den glsl-Block nur schreiben, wenn du ein eigenes Muster programmierst. Alle JSON-Felder immer angeben, Zahlen als Zahlen.`;
}

export function nutzerPrompt({ state, text, neuesMuster = false, eigenerCode = "", reparatur = null }) {
  const teile = [`Aktueller Zustand:\n${JSON.stringify(state)}`];
  const eigenesAktiv = state && (state.patternA === "eigenes" || state.patternB === "eigenes");
  if (eigenerCode && (eigenesAktiv || reparatur)) {
    teile.push(`Aktueller Code des eigenen Musters:\n${eigenerCode}`);
  }
  if (reparatur) {
    teile.push(
      `Dein GLSL-Code ist fehlerhaft:\n${reparatur.fehler}\n\nFehlerhafter Code:\n${reparatur.code}\n\n` +
      `Korrigiere den Code nach dem Vertrag. Behalte alle Parameter bei. Liefere wieder die vollständige Antwort im verlangten Format.`,
    );
  }
  if (text) teile.push(`Beschreibung:\n${text}`);
  if (neuesMuster && !reparatur) {
    teile.push(`Programmiere unbedingt ein neues eigenes Muster passend zur Beschreibung und setze patternA auf "eigenes".`);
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
  const re = /\bfor\s*\(/g;
  re.lastIndex = von;
  let m;
  while ((m = re.exec(code)) && m.index < bis) {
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
  }
  return kosten;
}

// Prüft KI-Code vor dem Kompilieren. Liefert { ok, code, fehler }.
// Der zurückgegebene Code ist ohne Kommentare und enthält garantiert eine eigenes()-Definition.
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

  if (!/\bvec2\s+eigenes\s*\(\s*vec2\s+\w+\s*,\s*float\s+\w+\s*\)/.test(code)) {
    if (/\breturn\b/.test(code) && !/\b(vec2|vec3|vec4|float|int|void)\s+\w+\s*\([^)]*\)\s*\{/.test(code)) {
      code = `vec2 eigenes(vec2 p, float t) {\n${code}\n}`;
    } else {
      return { ok: false, code, fehler: "Funktion vec2 eigenes(vec2 p, float t) fehlt." };
    }
  }

  try {
    const kosten = schleifenKosten(code, 0, code.length);
    if (kosten > GLSL_MAX_KOSTEN + 1) {
      return { ok: false, code, fehler: `Schleifen zu teuer (${kosten - 1} Durchläufe pro Pixel, erlaubt ${GLSL_MAX_KOSTEN}).` };
    }
  } catch (e) {
    return { ok: false, code, fehler: e.message };
  }
  return { ok: true, code, fehler: "" };
}
