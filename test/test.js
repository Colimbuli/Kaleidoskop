// Tests ohne Netz, ohne Browser, ohne Abhängigkeiten:  node --test
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import {
  PATTERNS, SLIDERS, GLSL_STANDARD, GLSL_MAX_ZEICHEN,
  sanitize, defaultState, randomState, parseKiAntwort, pruefeGlsl, systemPrompt, nutzerPrompt,
} from "../public/params.js";
import { bauen } from "../build.js";

const lies = (p) => readFileSync(new URL("../" + p, import.meta.url), "utf8");

// ---------- Parameter ----------

test("sanitize klemmt Bereiche, rundet Ganzzahlen, ignoriert Unsinn", () => {
  const s = sanitize({ speed: 99, zoom: -4, symmetry: 7.6, feedback: "0.5", warp: "abc", patternA: "gibtsnicht", palette: "__proto__" });
  assert.equal(s.speed, SLIDERS.speed.max);
  assert.equal(s.zoom, SLIDERS.zoom.min);
  assert.equal(s.symmetry, 8);
  assert.equal(s.feedback, 0.5);
  assert.equal(s.warp, defaultState().warp);
  assert.equal(s.patternA, defaultState().patternA);
  assert.equal(s.palette, defaultState().palette);
});

test("sanitize behält Basis für fehlende Felder und null", () => {
  const base = { ...defaultState(), speed: 2 };
  assert.equal(sanitize({ speed: null }, base).speed, 2);
  assert.equal(sanitize({}, base).speed, 2);
  assert.equal(sanitize({ patternB: "eigenes" }, base).patternB, "eigenes");
});

test("randomState liefert gültige Zustände", () => {
  for (let i = 0; i < 50; i++) {
    const s = randomState();
    assert.deepEqual(sanitize(s), s);
  }
});

// ---------- KI-Antworten ----------

test("parseKiAntwort: Perchance-Format mit json- und glsl-Block", () => {
  const t = 'Hier:\n```json\n{"patternA": "eigenes", "speed": 0.4, "comment": "ok",}\n```\n```glsl\nvec2 eigenes(vec2 p, float t) { return vec2(p.x, 1.0); }\n```\n';
  const r = parseKiAntwort(t);
  assert.equal(r.daten.patternA, "eigenes");
  assert.equal(r.daten.speed, 0.4);
  assert.match(r.glsl, /^vec2 eigenes/);
});

test("parseKiAntwort: JSON ohne Zaun mitten im Text, geschweifte Klammern in Strings", () => {
  const r = parseKiAntwort('Klar! {"comment": "Kreise {rund}", "zoom": 2} Viel Spaß');
  assert.equal(r.daten.zoom, 2);
  assert.equal(r.daten.comment, "Kreise {rund}");
  assert.equal(r.glsl, "");
});

test("parseKiAntwort: glsl als JSON-Feld (Claude-Format)", () => {
  const r = parseKiAntwort(JSON.stringify({ zoom: 1, glsl: "vec2 eigenes(vec2 p, float t) {\n return vec2(0.0);\n}" }));
  assert.match(r.glsl, /return vec2/);
});

test("parseKiAntwort: Codeblock ohne Sprachangabe wird als GLSL erkannt", () => {
  const r = parseKiAntwort('```\n{"zoom": 3}\n```\n```\nvec2 eigenes(vec2 p, float t) { return p; }\n```');
  assert.equal(r.daten.zoom, 3);
  assert.match(r.glsl, /eigenes/);
});

test("parseKiAntwort: Müll ergibt nichts", () => {
  assert.deepEqual(parseKiAntwort("Ich kann das leider nicht."), { daten: null, glsl: "" });
  assert.deepEqual(parseKiAntwort(undefined), { daten: null, glsl: "" });
});

// ---------- GLSL-Prüfung ----------

test("pruefeGlsl: Standard und einfache Schleifen sind erlaubt", () => {
  assert.equal(pruefeGlsl(GLSL_STANDARD).ok, true);
  const code = `vec2 eigenes(vec2 p, float t) {
    float v = 0.0;
    for (int i = 0; i < 16; i++) { for (int j = 0; j <= 15; ++j) v += 0.001; }
    for (int k = 0; k < 64; k += 2) v += 0.01;
    return vec2(v, 1.0);
  }`;
  const r = pruefeGlsl(code);
  assert.equal(r.ok, true, r.fehler);
});

test("pruefeGlsl: Hilfsfunktionen vor eigenes() erlaubt", () => {
  const r = pruefeGlsl("float h(float x) { return x * x; }\nvec2 eigenes(vec2 q, float zeit) { return vec2(h(q.x), 1.0); }");
  assert.equal(r.ok, true, r.fehler);
});

test("pruefeGlsl: nackter Funktionsrumpf wird eingepackt", () => {
  const r = pruefeGlsl("float r = length(p);\nreturn vec2(r, 1.0);");
  assert.equal(r.ok, true, r.fehler);
  assert.match(r.code, /^vec2 eigenes\(vec2 p, float t\) \{/);
});

test("pruefeGlsl: Codezaun wird entfernt, Kommentare stören nicht", () => {
  const r = pruefeGlsl("```glsl\n// while hier nur im Kommentar\nvec2 eigenes(vec2 p, float t) { /* do */ return p; }\n```");
  assert.equal(r.ok, true, r.fehler);
});

for (const [name, code, muster] of [
  ["while", "vec2 eigenes(vec2 p, float t) { while (true) {} return p; }", /while/],
  ["do", "vec2 eigenes(vec2 p, float t) { do { } while (false); return p; }", /do|while/],
  ["uniform", "uniform float x;\nvec2 eigenes(vec2 p, float t) { return p; }", /uniform/],
  ["texture", "vec2 eigenes(vec2 p, float t) { return texture(uPrev, p).xy; }", /texture/],
  ["main", "void main() {}\nvec2 eigenes(vec2 p, float t) { return p; }", /main/],
  ["Direktive", "#define X 1\nvec2 eigenes(vec2 p, float t) { return p; }", /#/],
  ["gl_", "vec2 eigenes(vec2 p, float t) { return gl_FragCoord.xy; }", /gl_/],
  ["Grenze zu hoch", "vec2 eigenes(vec2 p, float t) { for (int i = 0; i < 1000; i++) {} return p; }", /1000/],
  ["Grenze variabel", "vec2 eigenes(vec2 p, float t) { int n = 5; for (int i = 0; i < n; i++) {} return p; }", /feste Zahl/],
  ["Zähler läuft rückwärts", "vec2 eigenes(vec2 p, float t) { for (int i = 0; i < 10; i--) {} return p; }", /erhöhen/],
  ["verschachtelt zu teuer", "vec2 eigenes(vec2 p, float t) { for (int i = 0; i < 64; i++) { for (int j = 0; j < 64; j++) { p += 0.1; } } return p; }", /zu teuer/],
  ["Signatur fehlt", "float f(float x) { return x; }", /eigenes/],
  ["leer", "   ", /Kein Code/],
  ["zu lang", "vec2 eigenes(vec2 p, float t) { return p; }\n// " + "x".repeat(GLSL_MAX_ZEICHEN), /zu lang/],
]) {
  test(`pruefeGlsl lehnt ab: ${name}`, () => {
    const r = pruefeGlsl(code);
    assert.equal(r.ok, false);
    assert.match(r.fehler, muster);
  });
}

// ---------- Prompts ----------

test("Prompts nennen alle Muster und Parameter", () => {
  for (const kanal of ["claude", "perchance"]) {
    const p = systemPrompt(kanal);
    for (const m of PATTERNS) assert.ok(p.includes(m), `${kanal}: ${m}`);
    for (const k of Object.keys(SLIDERS)) assert.ok(p.includes(k), `${kanal}: ${k}`);
    assert.ok(p.includes("vec2 eigenes(vec2 p, float t)"));
  }
  assert.ok(systemPrompt("perchance").includes("```glsl"));
});

test("nutzerPrompt: eigener Code nur wenn aktiv oder bei Reparatur", () => {
  const state = defaultState();
  assert.ok(!nutzerPrompt({ state, text: "x", eigenerCode: "CODE" }).includes("CODE"));
  assert.ok(nutzerPrompt({ state: { ...state, patternB: "eigenes" }, text: "x", eigenerCode: "CODE" }).includes("CODE"));
  const rep = nutzerPrompt({ state, text: "x", reparatur: { code: "KAPUTT", fehler: "Zeile 2: Fehler" } });
  assert.ok(rep.includes("KAPUTT") && rep.includes("Zeile 2"));
  assert.ok(nutzerPrompt({ state, text: "x", neuesMuster: true }).includes("unbedingt"));
});

// ---------- Perchance-Bündel ----------

test("perchance/app.html ist aktuell (npm run build)", () => {
  assert.equal(lies("perchance/app.html"), bauen());
});

test("Bündel: Skript ist gültiges klassisches JavaScript ohne import/export", () => {
  const app = bauen();
  const skript = app.match(/<script>([\s\S]*?)<\/script>/)[1];
  assert.doesNotThrow(() => new vm.Script(skript));
  assert.doesNotMatch(skript, /^\s*(import|export)\b/m);
});

test("Bündel: genau ein style- und ein script-Block (Ladeschale teilt danach auf)", () => {
  const app = bauen();
  assert.equal((app.match(/<style[^>]*>/g) || []).length, 1);
  assert.equal((app.match(/<script[^>]*>/g) || []).length, 1);
});

// ---------- Ladeschale (Regeln aus PROXIMA) ----------

const schale = lies("perchance/schale.html");

test("Ladeschale: keine Klammern im Start-Markup, auch nicht als Entity", () => {
  // Perchance wertet den HTML-Bereich beim Laden als Vorlage aus. Nur <script> und <style> sind frei.
  const markup = schale.replace(/<script>[\s\S]*?<\/script>/g, "").replace(/<style>[\s\S]*?<\/style>/g, "");
  const dekodiert = markup
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCharCode(parseInt(n, 16)))
    .replace(/&lsqb;|&lbrack;/g, "[").replace(/&rsqb;|&rbrack;/g, "]");
  assert.deepEqual(dekodiert.match(/\[[^\]]*\]/g) || [], []);
  assert.deepEqual(dekodiert.match(/\{[^}]*\}/g) || [], []);
});

test("Ladeschale: keine nackten Wortfolgen in eckigen Klammern", () => {
  // Perchance liest Klammerinhalt auch im <script> als JS-Ausdruck.
  const nackt = (schale.match(/\[[^\]\n]*\]/g) || []).filter((k) =>
    /^\[\s*[A-Za-zÄÖÜäöüß_][A-Za-zÄÖÜäöüß0-9_]*(\s+[A-Za-zÄÖÜäöüß_][A-Za-zÄÖÜäöüß0-9_]*)+\s*\]$/.test(k));
  assert.deepEqual(nackt, []);
});

test("Ladeschale zeigt auf dieses Repository und perchance/app.html", () => {
  assert.ok(schale.includes("besitzer: 'Colimbuli'"));
  assert.ok(schale.includes("repo: 'Kaleidoskop'"));
  assert.ok(schale.includes("pfad: 'perchance/app.html'"));
  assert.ok(schale.includes("window.KALEIDOSKOP_LADER"), "app.js erkennt Perchance daran");
  assert.ok(lies("public/app.js").includes("window.KALEIDOSKOP_LADER"));
});

test("Ladeschale: Skript ist gültiges JavaScript", () => {
  const skript = schale.match(/<script>([\s\S]*?)<\/script>/)[1];
  assert.doesNotThrow(() => new vm.Script(skript));
});
