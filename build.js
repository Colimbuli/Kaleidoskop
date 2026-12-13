// Baut perchance/app.html aus public/: eine Datei mit <style>, Markup und <script>,
// so wie die Ladeschale (perchance/schale.html) sie erwartet. ES-Module laufen dort
// nicht, deshalb werden params.js und app.js zu einem Skript zusammengefügt.
//
//   node build.js          schreibt perchance/app.html
//   node build.js --check  bricht ab, wenn perchance/app.html nicht aktuell ist

import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const WURZEL = path.dirname(fileURLToPath(import.meta.url));
export const ZIEL = path.join(WURZEL, "perchance", "app.html");

const lies = (p) => readFileSync(path.join(WURZEL, p), "utf8");

export function bauen() {
  const html = lies("public/index.html");
  const params = lies("public/params.js");
  const app = lies("public/app.js");

  const stil = html.match(/<style>([\s\S]*?)<\/style>/)?.[1];
  const body = html.match(/<body>([\s\S]*?)<\/body>/)?.[1];
  if (!stil || !body) throw new Error("index.html: <style> oder <body> nicht gefunden");
  const markup = body.replace(/<script\b[^>]*>[\s\S]*?<\/script>\s*/g, "").trim();

  const paramsSkript = params.replace(/^export\s+/gm, "");
  if (/\bexport\b\s*[{*]/.test(paramsSkript)) throw new Error("params.js: nicht unterstützte export-Form");

  const importBlock = /^import\s*\{[\s\S]*?\}\s*from\s*"\.\/params\.js";\s*\n/m;
  if (!importBlock.test(app)) throw new Error("app.js: Import aus params.js nicht gefunden");
  const appSkript = app.replace(importBlock, "");
  if (/^\s*(import|export)\b/m.test(appSkript)) throw new Error("app.js: weitere import/export-Anweisungen");

  for (const [name, inhalt] of [["params.js", paramsSkript], ["app.js", appSkript]]) {
    if (/<\/script|<style/i.test(inhalt)) throw new Error(`${name}: enthält </script oder <style, das bricht die Ladeschale`);
  }

  return `<!-- GENERIERT von build.js aus public/ – nicht von Hand bearbeiten. -->
<style>${stil}</style>

${markup}

<script>
(function () {
"use strict";

// ===== params.js =====
${paramsSkript}
// ===== app.js =====
${appSkript}
})();
</script>
`;
}

const direkt = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (direkt) {
  const neu = bauen();
  if (process.argv.includes("--check")) {
    let alt = "";
    try { alt = readFileSync(ZIEL, "utf8"); } catch { /* fehlt */ }
    if (alt !== neu) {
      console.error("perchance/app.html ist nicht aktuell. `npm run build` ausführen und committen.");
      process.exit(1);
    }
    console.log("perchance/app.html ist aktuell.");
  } else {
    writeFileSync(ZIEL, neu);
    console.log("geschrieben:", path.relative(WURZEL, ZIEL));
  }
}
