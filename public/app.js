import { PATTERNS, PALETTES, SLIDERS, defaultState, sanitize, randomState } from "./params.js";

// ---------- Shader ----------

const VERT = `#version 300 es
void main() {
  vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2);
  gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0);
}`;

const FRAG = `#version 300 es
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

// liefert (Farbindex, Helligkeit)
vec2 pattern(int id, vec2 p, float t) {
  int N = int(uDetail);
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

void main() {
  float m = min(uRes.x, uRes.y);
  vec2 uv = gl_FragCoord.xy / uRes;
  vec2 p = (gl_FragCoord.xy - 0.5 * uRes) / m;
  float t = uTime;

  p *= uZoom;
  float r = length(p);
  p *= rot(uTwist * (1.5 - r) + t * 0.1 * uTwist);
  p += uWarp * 0.3 * vec2(sin(p.y * 3.0 + t), cos(p.x * 3.0 - t * 0.8));
  p = fold(p, uSym);

  vec2 v = mix(pattern(uPatA, p, t), pattern(uPatB, p, t), uMix);

  vec3 col = uPa + uPb * cos(TAU * (uPc * (v.x + uHue + uClock * uColorSpeed * 0.1) + uPd));
  col *= v.y;
  col = (col - 0.5) * uContrast + 0.5;
  float l = dot(col, vec3(0.299, 0.587, 0.114));
  col = mix(vec3(l), col, uSat);
  col *= 1.0 + uPulse * 0.5 * sin(uClock * 4.0);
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

// ---------- WebGL ----------

const canvas = document.getElementById("c");
const gl = canvas.getContext("webgl2", { antialias: false, preserveDrawingBuffer: false });
if (!gl) {
  document.body.innerHTML = "<p style='padding:2em'>WebGL2 wird von diesem Browser nicht unterstützt.</p>";
  throw new Error("no webgl2");
}

function compile(type, src) {
  const s = gl.createShader(type);
  gl.shaderSource(s, src);
  gl.compileShader(s);
  if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
  return s;
}
function program(fs) {
  const p = gl.createProgram();
  gl.attachShader(p, compile(gl.VERTEX_SHADER, VERT));
  gl.attachShader(p, compile(gl.FRAGMENT_SHADER, fs));
  gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
  const u = {};
  const n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
  for (let i = 0; i < n; i++) {
    const name = gl.getActiveUniform(p, i).name;
    u[name] = gl.getUniformLocation(p, name);
  }
  return { p, u };
}

const scene = program(FRAG);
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
  const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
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
  sliderBox.appendChild(wrap);
  const input = wrap.querySelector("input");
  input.addEventListener("input", () => {
    target[key] = Number(input.value);
    shown[key] = target[key];
    $(`o-${key}`).textContent = fmt(target[key], d);
  });
  inputs[key] = input;
}

function fillSelect(id, values) {
  const sel = $(id);
  for (const v of values) sel.add(new Option(v, v));
  sel.addEventListener("change", () => { target[id] = sel.value; shown[id] = sel.value; });
}
fillSelect("patternA", PATTERNS);
fillSelect("patternB", PATTERNS);
fillSelect("palette", Object.keys(PALETTES));

const fmt = (v, d) => (d.step === 1 ? String(v) : v.toFixed(2));

function syncUI() {
  for (const [key, d] of Object.entries(SLIDERS)) {
    inputs[key].value = target[key];
    $(`o-${key}`).textContent = fmt(target[key], d);
  }
  $("patternA").value = target.patternA;
  $("patternB").value = target.patternB;
  $("palette").value = target.palette;
}
syncUI();

const status = $("status");
function setStatus(msg, err = false) {
  status.textContent = msg;
  status.className = err ? "err" : "";
}

async function describe() {
  const text = $("prompt").value.trim();
  if (!text) return;
  const btn = $("describe");
  btn.disabled = true;
  setStatus("Claude denkt …");
  try {
    const res = await fetch("api/describe", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text, state: target }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
    setState(data.state, true);
    setStatus(data.comment || "Übernommen.");
  } catch (e) {
    setStatus("Fehler: " + e.message, true);
  } finally {
    btn.disabled = false;
  }
}

$("describe").addEventListener("click", describe);
$("prompt").addEventListener("keydown", (e) => {
  if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) describe();
});
$("random").addEventListener("click", () => setState(randomState(), true));
$("reset").addEventListener("click", () => setState(defaultState(), true));
$("fullscreen").addEventListener("click", toggleFullscreen);
$("toggle").addEventListener("click", () => $("panel").classList.toggle("hidden"));

function toggleFullscreen() {
  if (document.fullscreenElement) document.exitFullscreen();
  else document.documentElement.requestFullscreen?.();
}

addEventListener("keydown", (e) => {
  if (e.target.matches("textarea, input, select")) return;
  const k = e.key.toLowerCase();
  if (k === "h") $("panel").classList.toggle("hidden");
  else if (k === "f") toggleFullscreen();
  else if (k === "r") setState(randomState(), true);
});

// ---------- Renderloop ----------

let time = 0;
let last = performance.now();
let frame = 0;

function step(now) {
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now;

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
  }

  time += dt * shown.speed;
  render(now / 1000);
  requestAnimationFrame(step);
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
