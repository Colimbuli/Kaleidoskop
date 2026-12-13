// Kleiner Server: liefert public/ aus und übersetzt Beschreibungen per Claude in Parameter.
// Start: npm install && npm start   (Zugang: `ant auth login` oder ANTHROPIC_API_KEY)

import http from "node:http";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import Anthropic from "@anthropic-ai/sdk";
import { PATTERNS, PALETTES, SLIDERS, sanitize } from "./public/params.js";

const PORT = Number(process.env.PORT) || 8080;
const MODEL = process.env.KALEIDOSKOP_MODEL || "claude-opus-5-5";
const PUBLIC = path.join(path.dirname(fileURLToPath(import.meta.url)), "public");
const MAX_TEXT = 600;

const client = new Anthropic();

// ---------- Claude ----------

const schema = {
  type: "object",
  additionalProperties: false,
  required: ["patternA", "patternB", "palette", ...Object.keys(SLIDERS), "comment"],
  properties: {
    patternA: { type: "string", enum: PATTERNS },
    patternB: { type: "string", enum: PATTERNS },
    palette: { type: "string", enum: Object.keys(PALETTES) },
    ...Object.fromEntries(
      Object.entries(SLIDERS).map(([k, d]) => [k, { type: d.step === 1 ? "integer" : "number" }]),
    ),
    comment: { type: "string" },
  },
};

const SYSTEM = `Du steuerst einen psychedelischen Visualisierer (WebGL, ähnlich Winamp/MilkDrop).
Übersetze die Beschreibung des Nutzers in Parameterwerte. Antworte nur mit dem JSON-Objekt.

Muster (patternA und patternB, überblendet mit "mix"):
- fraktal: Kaleidoskop-Fraktal, kristallin, organisch verästelt
- tunnel: Flug durch einen Tunnel, Sog, Tiefe
- plasma: weiche, wabernde Farbflächen, Lavalampe
- spirale: Spiralarme, Hypnose, Strudel
- julia: Julia-Menge, filigrane Fraktalränder
- wellen: Interferenzringe, Wasser, Schwingungen

Paletten: ${Object.keys(PALETTES).join(", ")}

Numerische Parameter (Bereich, Bedeutung):
${Object.entries(SLIDERS).map(([k, d]) => `- ${k}: ${d.min} bis ${d.max}${d.step === 1 ? " (Ganzzahl)" : ""}, ${d.desc}`).join("\n")}

Regeln:
- Du bekommst den aktuellen Zustand. Relative Wünsche ("schneller", "mehr Rot", "ruhiger") verändern ihn gezielt; nicht genannte Werte bleiben ungefähr gleich.
- Eine vollständig neue Szenenbeschreibung darf alle Werte neu setzen.
- Bleib in den Bereichen. Hohe Geschwindigkeit plus hohes Pulsieren kann flackern; vermeide das, wenn nicht ausdrücklich verlangt.
- "comment": ein kurzer deutscher Satz, was du eingestellt hast.`;

async function describe(text, state) {
  const msg = await client.beta.messages.create({
    model: MODEL,
    max_tokens: 8000,
    betas: ["server-side-fallback-2026-07-01"],
    fallbacks: "default",
    output_config: { effort: "low", format: { type: "json_schema", schema } },
    system: SYSTEM,
    messages: [
      {
        role: "user",
        content: `Aktueller Zustand:\n${JSON.stringify(state)}\n\nBeschreibung:\n${text}`,
      },
    ],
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
  return { state: sanitize(parsed, state), comment };
}

class UserError extends Error {}

// ---------- HTTP ----------

const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css" };

function send(res, status, body, type = "application/json; charset=utf-8") {
  res.writeHead(status, { "Content-Type": type, "Cache-Control": "no-store" });
  res.end(typeof body === "string" || Buffer.isBuffer(body) ? body : JSON.stringify(body));
}

async function readBody(req, limit = 16_384) {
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
  if (!text) return send(res, 400, { error: "Keine Beschreibung." });
  const state = sanitize(body.state);

  try {
    send(res, 200, await describe(text, state));
  } catch (e) {
    if (e instanceof UserError) return send(res, 422, { error: e.message });
    if (e instanceof Anthropic.AuthenticationError) return send(res, 500, { error: "Keine gültigen API-Zugangsdaten auf dem Server." });
    if (e instanceof Anthropic.RateLimitError) return send(res, 429, { error: "Rate-Limit erreicht, kurz warten." });
    if (e instanceof Anthropic.APIStatusError) {
      console.error("API-Fehler", e.status, e.message);
      return send(res, 502, { error: `Claude-API-Fehler (${e.status}).` });
    }
    if (e instanceof Anthropic.APIConnectionError) return send(res, 502, { error: "Claude-API nicht erreichbar." });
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
