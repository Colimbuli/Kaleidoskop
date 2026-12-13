# Kaleidoskop

Psychedelischer WebGL-Visualisierer im Stil von Winamp/MilkDrop. Die Muster lassen sich über Slider steuern oder in natürlicher Sprache beschreiben. Claude übersetzt die Beschreibung in Parameterwerte.

## Start

```bash
npm install
ant auth login        # oder: export ANTHROPIC_API_KEY=...
npm start             # http://localhost:8080
```

Optional: `PORT=3000`, `KALEIDOSKOP_MODEL=claude-sonnet-5-5` (Standard: `claude-opus-5-5`).

Voraussetzungen: Node ≥ 20 und ein Browser mit WebGL2.

## Bedienung

- **Beschreibung**: Freitext eingeben, dann „Erzeugen“ oder Strg+Enter. Relative Wünsche wie „schneller“, „mehr Rot“ oder „ruhiger“ verändern den aktuellen Zustand, eine neue Szenenbeschreibung setzt alles neu. Die Slider gleiten sichtbar auf die neuen Werte und lassen sich danach von Hand nachjustieren.
- **Muster A/B + Überblendung**: Es gibt sechs Grundmuster: fraktal, tunnel, plasma, spirale, julia und wellen.
- **Tasten**: `H` blendet das Panel ein/aus, `F` schaltet Vollbild, `R` setzt Zufallswerte.

## Aufbau

| Datei | Zweck |
|---|---|
| `public/params.js` | Einzige Quelle für Parameter, Bereiche, Paletten und Validierung. Wird von Browser und Server genutzt. |
| `public/app.js` | WebGL2-Shader, Ping-Pong-Framebuffer für das Nachleuchten, UI |
| `public/index.html` | Panel und Layout |
| `server.js` | Liefert `public/` aus. `POST /api/describe` ruft Claude mit Structured Output (JSON-Schema) auf und begrenzt die Werte auf die erlaubten Bereiche. |

Claude liefert nur Parameterwerte, keinen Shader-Code. Der API-Key bleibt auf dem Server.

**Neuer Parameter**: Eintrag in `SLIDERS` (`params.js`), dann den Uniform in `app.js` setzen und im Shader verwenden. Prompt und Schema übernehmen ihn automatisch.
