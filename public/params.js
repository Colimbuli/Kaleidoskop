// Gemeinsame Parameterdefinition für Browser (Slider, Shader) und Server (Claude-Prompt, Validierung).

export const PATTERNS = ["fraktal", "tunnel", "plasma", "spirale", "julia", "wellen"];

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

// Numerische Parameter: Bereich, Schritt, Default, Bedeutung (die Bedeutung geht auch an Claude).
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
    if (Number.isFinite(v)) {
      let c = Math.min(d.max, Math.max(d.min, v));
      if (d.step === 1) c = Math.round(c);
      out[k] = c;
    }
  }
  if (PATTERNS.includes(input.patternA)) out.patternA = input.patternA;
  if (PATTERNS.includes(input.patternB)) out.patternB = input.patternB;
  if (input.palette in PALETTES) out.palette = input.palette;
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
