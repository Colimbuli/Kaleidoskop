# Kaleidoskop

Psychedelischer WebGL-Visualisierer im Stil von Winamp/MilkDrop. Muster lassen sich über Slider steuern oder in natürlicher Sprache beschreiben. Auf Wunsch programmiert die KI ein ganz neues Muster als GLSL-Shader.

Es gibt zwei Betriebsarten mit demselben Code:

| | KI | Wo |
|---|---|---|
| **Perchance** | kostenloses `ai-text-plugin` | [perchance.org/kaleidoskop](https://perchance.org/kaleidoskop) |
| **Lokal** | Claude über `server.js` | `npm start` → http://localhost:8080 |

## Perchance (wie bei PROXIMA)

Die Ladeschale holt `perchance/app.html` bei jedem Seitenaufruf aus `main`. **Ein Push nach `main` ist also nach etwa einer Minute live**, ohne erneutes Kopieren.

Einmalig einrichten:

1. **Rechte Seite (HTML-Bereich)**: Den kompletten Inhalt von [`perchance/schale.html`](perchance/schale.html) einfügen.
2. **Linke Seite (Listen-Bereich)**: Den Block unter „ZUM EINFÜGEN“ aus [`perchance/listen.txt`](perchance/listen.txt) einfügen. Entscheidend sind die Zeilen `ai = {import:ai-text-plugin}` und `image = {import:text-to-image-plugin}` (Bilder).

Hilfen in der Browserkonsole (übernommen aus PROXIMA):

- `KALEIDOSKOP_LADER.neu()`: lädt neu am Cache vorbei.
- `KALEIDOSKOP_LADER.plugins()`: zeigt, ob `ai()` gefunden wurde.
- `#kal-zweig=mein-zweig`: an die Adresse gehängt, lädt einen Testzweig; `#kal-zweig=standard` schaltet zurück.

**Wichtig:** `perchance/app.html` wird aus `public/` **gebaut** und nicht von Hand bearbeitet. Nach jeder Änderung in `public/` führst du `npm run build` aus und committest das Ergebnis. CI schlägt fehl, wenn das Bündel veraltet ist.

## Lokal mit Claude

```bash
npm install
ant auth login        # oder: export ANTHROPIC_API_KEY=...
npm start             # http://localhost:8080
```

Optional: `PORT=3000`, `KALEIDOSKOP_MODEL=claude-sonnet-5-5` (Standard: `claude-opus-5-5`). Voraussetzung ist Node ≥ 20.

## Bedienung

- **Beschreibung**: Freitext eingeben, dann „Erzeugen“ oder Strg+Enter. Relative Wünsche wie „schneller“, „mehr Rot“ oder „ruhiger“ verändern den aktuellen Zustand.
- **Neue Szene = neues Muster**: Bei einer neuen Szenenbeschreibung schreibt die KI eigenen Shader-Code; bei Anpassungen („schneller“, „mehr Blätter“) ändert sie nur Werte. Der Haken **„KI programmiert ein neues Muster“** erzwingt neuen Code.
- **Musterregler**: Zu jedem eigenen Muster legt die KI bis zu 4 eigene Regler an (z. B. „Zacken“, „Zellgröße“). Sie erscheinen unter „Musterregler“, solange das eigene Muster gewählt ist, und werden mit dem Muster gespeichert. Folgewünsche verstellt die KI über diese Regler, ohne neuen Code.
- **Muster A/B + Überblendung**: fraktal, tunnel, plasma, spirale, julia, wellen, **linien**, **bild** und **eigenes**.
- **Linienspiel („linien“)**: zwei Vierecke aus leuchtenden Linien prallen über den Schirm und ziehen versetzte Kopien als Spur nach, wie ein klassischer Bildschirmschoner. Detailgrad = Spurlänge. Klassisch mit Symmetrie 1, Verzerrung und Drall 0, wenig Nachleuchten; mit höherer Symmetrie wird ein Kaleidoskop daraus.
- **Eigener Shader-Code** (aufklappbar): Hier steht der aktuelle Code. Du kannst ihn bearbeiten und mit „Kompilieren“ übernehmen; „Standard“ setzt ihn zurück. Der letzte funktionierende Code bleibt im Browser gespeichert.
- **Panel**: ◀ oben im Panel schiebt es nach links weg, ▶ am linken Rand holt es zurück.
- **Knöpfe statt Tastatur** (fürs Handy): Zufall, Reset, Vollbild. Am Rechner gehen zusätzlich `H` (Panel), `F` (Vollbild) und `R` (Zufall).
- **Vollbild auf dem iPhone**: Safari erlaubt kein Vollbild für Webseiten. Ersatz: Teilen → „Zum Home-Bildschirm“.
- **„Rohantwort der KI anzeigen“**: zeigt die letzten 6 Antworten der KI unverändert, auch die Reparaturrunden, mit Kopieren-Knopf. Damit lassen sich Prompt und Parser am echten Verhalten des Gratis-Modells nachschärfen. Die Einstellung bleibt gespeichert.

## Laser

Eine **Laser-Ebene** liegt über jedem Muster und jedem Bild (Bildschirmkoordinaten, also nicht gespiegelt oder gezoomt). Regler „Laser“ = Helligkeit, 0 = aus.

- **Stile**: Fächer (Lasershow mit drei Quellen am unteren Rand), Scanner-Linien (wandernde, sich kreuzende Linien), Strahlenkranz (aus der Mitte).
- **Farben**: Grün, Rot, Blau, Weiß, Regenbogen oder wie die Palette.
- **Regler**: Strahlen (1–24), Strahlbreite, Schwenktempo, Dunst (Nebel, durch den die Strahlen sichtbar werden), Abdunkeln (dämpft das Muster darunter).
- Mit Nachleuchten ziehen die Strahlen Spuren. Die KI kann die Ebene steuern („grüne Lasershow“, „mehr Strahlen“).

## Bilder

Ein Bildgenerator malt Standbilder, die als **Material** dienen. Die Bewegung kommt immer aus dem Shader.

- **Quellen**: Perchance-Bild-Plugin (nur auf Perchance, ohne Schlüssel), Pollinations (frei, ohne Schlüssel) oder ein eigenes Foto. Bilder werden quadratisch auf 768 px zugeschnitten.
- **„KI malt ein Bild dazu“**: Die Text-KI schreibt zur Beschreibung einen englischen Bildprompt, danach wird das Bild gezeichnet (Perchance meist 5–20 s). Ohne Haken liefert sie nur dann einen, wenn die Beschreibung ein Bild oder Motiv verlangt.
- **Verwendung**: Muster **„bild“** treibt das Bild langsam durch das Kaleidoskop. Palette **„bild“** nimmt seine Hauptfarben (k-means, nach Farbton geordnet). Eigene Muster greifen mit `bild(p)` und `bildHell(p)` darauf zu, z. B. zum Verbiegen oder als Maske.
- **Mehrere Bilder**: Bis zu 6 Bilder bleiben im Browser gespeichert (als JPEG im localStorage, je ca. 100–200 KB). Antippen wechselt mit Überblendung, „Wechsel“ blendet automatisch alle 20 s bis 3 min weiter.
- Die Farbverschiebung dreht auch den Farbton des Bildes, das Farbtempo wirkt nicht darauf.
- **Pollinations** muss Bilder für den Browser freigeben (CORS). Ist das nicht der Fall, steht das in der Meldung; dann Perchance-Plugin oder Foto nutzen.

## Eigenes KI-Modell

Unter **„KI-Quelle“** im Panel lässt sich statt der Standardquelle ein eigenes Modell hinterlegen. Standard ist auf Perchance die Perchance-KI, lokal der Claude-Server.

Bei **„Anbieter“** stehen Claude (Anthropic), Google Gemini, OpenRouter, Groq, OpenAI, Ollama, LM Studio und „Andere (OpenAI-kompatibel)“. Basis-URL und Key werden pro Anbieter gemerkt.

- **Modellliste**: Nach Eingabe des Keys lädt die App die Modelle direkt beim Anbieter (`GET …/models`) und bietet sie als Auswahl an. OpenRouter liefert die Liste auch ohne Key und markiert kostenlose Modelle. Ab 30 Modellen erscheint ein Filterfeld. Embedding-, Bild- und Audiomodelle werden anhand des Namens ausgeblendet; das ist eine Heuristik, im Zweifel über „Anderes Modell eingeben …“ von Hand eintragen. Klappt das Laden nicht (Key falsch, CORS), erscheint ein Textfeld mit der Fehlermeldung.
- **Keys holen**: Claude unter platform.claude.com → API Keys, Gemini unter aistudio.google.com → „Get API key“, OpenRouter unter openrouter.ai/keys.
- **Technik**: Claude läuft über das offizielle Anthropic-SDK (bei Bedarf von esm.sh nachgeladen), alle anderen über `POST {URL}/chat/completions`.
- **Key**: Er liegt nur im localStorage dieses Browsers und geht direkt an den Anbieter, nicht ins Repo und nicht an Perchance-Server. Jedes Skript auf der Generator-Seite kann ihn aber lesen. Deshalb einen eigenen Key mit Ausgabenlimit verwenden.
- **„Verbindung testen“** schickt eine Mini-Anfrage und zeigt Antwortzeit oder einen verständlichen Fehler (Key, Modellname, CORS, Rate-Limit).
- **Schlägt das eigene Modell fehl**, erscheint ein Knopf „Mit Perchance-KI versuchen“. Es wird nicht stillschweigend umgeschaltet.
- **Modelle auf dem eigenen Rechner** (Ollama, LM Studio) brauchen die Herkunftsfreigabe (Ollama: `OLLAMA_ORIGINS=*`). Chrome erlaubt einer öffentlichen Seite den Zugriff auf `localhost` erst nach der Nachfrage „Geräte im lokalen Netzwerk“. Vom Handy aus geht das nicht.
- **Nicht jeder Anbieter** erlaubt Aufrufe direkt aus dem Browser (CORS). Der Verbindungstest zeigt das sofort.

## Eigene Muster: Absicherung

Die KI schreibt nur eine Funktion und keinen ganzen Shader: entweder `vec2 eigenes(vec2 p, float t)` (Farbindex + Helligkeit, die Palette färbt) oder `vec3 eigenesFarbe(vec2 p, float t)` (eigene Farben).

Damit die Muster nicht alle gleich aussehen, bekommt sie fertige Bausteine (`GLSL_BAUSTEINE` in `params.js`: Rauschen, fbm, Voronoi, Abstandsfunktionen für Kreis/Box/Linie/Stern, `tile`, `polar`, `glow`, `band`, `palette`, `hsv2rgb`), vier getestete Beispiele in verschiedenen Stilen, Gestaltungsregeln und pro Anfrage eine zufällige Technik-Anregung. Die Regler stehen im Code als `regler1` bis `regler4` bereit. Bevor der Code ins Bild kommt, durchläuft er diese Schritte:

1. **Prüfung** (`pruefeGlsl` in `params.js`):
   - Höchstens 4000 Zeichen.
   - Kein `while`/`do`/`uniform`/`texture`/`main`/`#`/`gl_`.
   - `for`-Schleifen nur mit fester Grenze bis 64.
   - Verschachtelte Schleifen zusammen höchstens 512 Durchläufe pro Pixel; `fbm` zählt als 8, `voronoi` als 9.
2. **Kompilieren** in einem separaten Programm. Die Fehlermeldungen werden auf die Zeilen des KI-Codes umgerechnet.
3. **Reparatur**: Scheitert Schritt 1 oder 2, geht die Fehlermeldung **einmal** an die KI zurück. Scheitert auch der zweite Versuch, wird der Code verworfen, und die übrigen Parameter gelten trotzdem.
4. **Wache**: Misst nach dem Aktivieren die Bildrate. Die ersten Bilder (enthalten unter Windows oft Sekunden Kompilierzeit des Treibers) zählen nicht, gewertet wird der Median. Unter 4 fps wird erst die Auflösung auf 75 % und 50 % gesenkt, erst danach das Muster durch den Standard ersetzt. Der Knopf „Muster trotzdem behalten“ holt es zurück (bei 50 % Auflösung). Verliert der Browser den WebGL-Kontext, wird der Code vergessen und die Seite neu geladen.
5. **fps-Anzeige**: Mit „Rohantwort der KI anzeigen“ stehen fps, Auflösungsstufe und der Name der Grafik im Debug-Bereich. Laptops mit zwei Grafikchips nutzen für den Browser oft den schwachen: Windows-Einstellungen → System → Anzeige → Grafik → Browser auf „Hohe Leistung“.

GLSL läuft nur auf der GPU, ohne Zugriff auf Seite, Netz oder Daten. Das verbleibende Risiko ist ein kurz hängender Grafiktreiber.

## Aufbau

| Datei | Zweck |
|---|---|
| `public/params.js` | Gemeinsame Logik für Browser, Server und Tests: Parameter, Paletten, Validierung, KI-Prompts, Antwort-Parser, GLSL-Prüfung |
| `public/app.js` | WebGL2-Shader, Nachleuchten (Ping-Pong-FBO), UI, beide KI-Wege |
| `public/index.html` | Panel und Layout |
| `server.js` | Lokal: liefert `public/` aus. `POST /api/describe` ruft Claude mit Structured Output auf. |
| `build.js` | Baut `perchance/app.html` aus `public/` (`npm run build`, `--check` für CI) |
| `perchance/schale.html` | Ladeschale für den HTML-Bereich (aus PROXIMA übernommen) |
| `perchance/listen.txt` | Plugin-Zeilen und Metadaten für den Listen-Bereich |
| `test/test.js` | `npm test`: Logik, GLSL-Prüfung, Bündel aktuell, Perchance-Regeln der Schale |

**Neuer Parameter**: Eintrag in `SLIDERS` (`params.js`), dann den Uniform in `app.js` setzen und im Shader verwenden. Prompt und Schema übernehmen ihn automatisch. Danach `npm run build`.
