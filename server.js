// Kleiner Server: liefert public/ aus und übersetzt Beschreibungen per Claude in Parameter.
// Start: npm install && npm start   (Zugang: `ant auth login` oder ANTHROPIC_API_KEY)

import http from "node:http";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import Anthropic from "@anthropic-ai/sdk";
import {
  PATTERNS, PALETTES, SLIDERS, LASER_MODI, LASER_FARBEN, GLSL_MAX_ZEICHEN, ANREGUNGEN, sanitize, sanitizeRegler, sanitizeBildprompt, systemPrompt, nutzerPrompt,
} from "./public/params.js";

const PORT = Number(process.env.PORT) || 8080;
const MODEL = process.env.KALEIDOSKOP_MODEL || "claude-opus-5-5";
const PUBLIC = path.join(path.dirname(fileURLToPath(import.meta.url)), "public");
const MAX_TEXT = 600;

const client = new Anthropic();

// ---------- Claude ----------

const schema = {
  type: "object",
  additionalProperties: false,
  required: ["patternA", "patternB", "palette", "laserModus", "laserFarbe", ...Object.keys(SLIDERS), "comment", "glsl", "regler", "bildprompt"],
  properties: {
    patternA: { type: "string", enum: PATTERNS },
    patternB: { type: "string", enum: PATTERNS },
    palette: { type: "string", enum: Object.keys(PALETTES) },
    laserModus: { type: "string", enum: Object.keys(LASER_MODI) },
    laserFarbe: { type: "string", enum: LASER_FARBEN },
    ...Object.fromEntries(
      Object.entries(SLIDERS).map(([k, d]) => [k, { type: d.step === 1 ? "integer" : "number" }]),
    ),
    comment: { type: "string" },
    glsl: { type: "string" },
    bildprompt: { type: "string" },
    regler: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["name", "min", "max", "wert", "ganz"],
        properties: {
          name: { type: "string" },
          min: { type: "number" },
          max: { type: "number" },
          wert: { type: "number" },
          ganz: { type: "boolean" },
        },
      },
    },
  },
};

async function describe(anfrage) {
  const msg = await client.beta.messages.create({
    model: MODEL,
    max_tokens: 16000,
    betas: ["server-side-fallback-2026-07-01"],
    fallbacks: "default",
    output_config: { effort: "medium", format: { type: "json_schema", schema } },
    system: systemPrompt("claude"),
    messages: [{ role: "user", content: nutzerPrompt(anfrage) }],
  });

  if (msg.stop_reason === "refusal") throw new UserError("Claude hat die Anfrage abgelehnt.");
  if (msg.stop_reason === "max_tokens") throw new UserError("Antwort abgeschnitten, bitte erneut versuchen.");
  const block = msg.content.find((b) => b.type === "text");
  if (!block) throw new UserError("Leere Antwort von Claude.");

  let parsed;
  try {
    parsed = JSON.parse(block.text);
  } catch {
    throw new UserError("Claude hat kein gültiges JSON geliefert.");
  }
  const comment = typeof parsed.comment === "string" ? parsed.comment.slice(0, 300) : "";
  const glsl = typeof parsed.glsl === "string" ? parsed.glsl.slice(0, GLSL_MAX_ZEICHEN + 500) : "";
  return { state: sanitize(parsed, anfrage.state), comment, glsl, regler: sanitizeRegler(parsed.regler) || [], bildprompt: sanitizeBildprompt(parsed.bildprompt), roh: block.text };
}

class UserError extends Error {}

// ---------- HTTP ----------

const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css" };

function send(res, status, body, type = "application/json; charset=utf-8") {
  res.writeHead(status, { "Content-Type": type, "Cache-Control": "no-store" });
  res.end(typeof body === "string" || Buffer.isBuffer(body) ? body : JSON.stringify(body));
}

async function readBody(req, limit = 65_536) {
  let size = 0;
  const chunks = [];
  for await (const c of req) {
    size += c.length;
    if (size > limit) throw new UserError("Anfrage zu groß.");
    chunks.push(c);
  }
  return Buffer.concat(chunks).toString("utf8");
}

async function handleDescribe(req, res) {
  let body;
  try {
    body = JSON.parse(await readBody(req));
  } catch (e) {
    return send(res, 400, { error: e instanceof UserError ? e.message : "Ungültiges JSON." });
  }
  const text = String(body.text ?? "").trim().slice(0, MAX_TEXT);
  const kurz = (v, n) => String(v ?? "").slice(0, n);
  const reparatur =
    body.reparatur && typeof body.reparatur === "object"
      ? { code: kurz(body.reparatur.code, GLSL_MAX_ZEICHEN + 500), fehler: kurz(body.reparatur.fehler, 1500) }
      : null;
  if (!text && !reparatur) return send(res, 400, { error: "Keine Beschreibung." });
  const anfrage = {
    state: sanitize(body.state),
    text,
    neuesMuster: body.neuesMuster === true,
    eigenerCode: kurz(body.eigenerCode, GLSL_MAX_ZEICHEN + 500),
    reparatur,
    regler: sanitizeRegler(body.regler) || [],
    anregung: ANREGUNGEN.includes(body.anregung) ? body.anregung : "",
    mitBild: body.mitBild === true,
    bildDa: body.bildDa === true,
    bildPrompt: sanitizeBildprompt(body.bildPrompt),
  };

  try {
    send(res, 200, await describe(anfrage));
  } catch (e) {
    if (e instanceof UserError) return send(res, 422, { error: e.message });
    if (e instanceof Anthropic.AuthenticationError) return send(res, 500, { error: "Keine gültigen API-Zugangsdaten auf dem Server." });
    if (e instanceof Anthropic.RateLimitError) return send(res, 429, { error: "Rate-Limit erreicht, kurz warten." });
    // APIConnectionError erbt von APIError, deshalb zuerst.
    if (e instanceof Anthropic.APIConnectionError) return send(res, 502, { error: "Claude-API nicht erreichbar." });
    if (e instanceof Anthropic.APIError) {
      console.error("API-Fehler", e.status, e.message);
      return send(res, 502, { error: `Claude-API-Fehler (${e.status}).` });
    }
    console.error(e);
    return send(res, 500, { error: "Interner Fehler." });
  }
}

async function handleStatic(req, res) {
  const url = new URL(req.url, "http://x");
  const rel = decodeURIComponent(url.pathname === "/" ? "/index.html" : url.pathname);
  const file = path.normalize(path.join(PUBLIC, rel));
  if (!file.startsWith(PUBLIC + path.sep)) return send(res, 403, "Forbidden", "text/plain");
  try {
    const data = await readFile(file);
    send(res, 200, data, TYPES[path.extname(file)] || "application/octet-stream");
  } catch {
    send(res, 404, "Not found", "text/plain");
  }
}

http
  .createServer((req, res) => {
    if (req.method === "POST" && req.url === "/api/describe") return handleDescribe(req, res);
    if (req.method === "GET") return handleStatic(req, res);
    send(res, 405, { error: "Method not allowed" });
  })
  .listen(PORT, () => console.log(`Kaleidoskop läuft auf http://localhost:${PORT}  (Modell: ${MODEL})`));
