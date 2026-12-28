# Drittanbieter

StayMatch selbst steht unter der [MIT-Lizenz](LICENSE). Fremde Bestandteile und ihre Lizenztexte: Inter ([SIL OFL 1.1](web/fonts/OFL.txt)), Leaflet ([BSD-2-Clause](web/vendor/leaflet/LICENSE)), OpenStreetMap-Daten ([ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/)).

*StayMatch itself is [MIT licensed](LICENSE). Third-party parts: Inter (SIL OFL 1.1), Leaflet (BSD-2-Clause), OpenStreetMap data (ODbL 1.0).*

| Bestandteil | Lizenz / Regeln | Wo |
|---|---|---|
| Inter 4.001 (Schrift, Ausschnitte `latin` und `latin-ext`) | SIL Open Font License 1.1 | `web/fonts/` |
| Atkinson Hyperlegible (Schrift, Ausschnitte `latin` und `latin-ext`, aus @fontsource 6.0.0), Copyright Braille Institute of America | SIL Open Font License 1.1 ([Text](extension/font-OFL.txt)) | `extension/font.js` |
| Leaflet 1.9.4 (Karten-Bibliothek) | BSD-2-Clause | `web/vendor/` |
| OpenStreetMap-Daten | ODbL 1.0, © OpenStreetMap-Mitwirkende; Erzeugung und Share-Alike: [web/data/NOTICE.md](web/data/NOTICE.md) | `web/data/` (abgeleitete Datenbank), `web/staedte/*.html` (daraus erzeugte Werke mit eigener Quellenangabe), Live-Abfragen |
| Höhendaten (Terrain Tiles, AWS Open Data) | SRTM: gemeinfrei (NASA); EU-DEM: Copernicus, Namensnennung | Spalte `slope` in `web/data/` |
| OpenStreetMap-Kartenkacheln | [Tile Usage Policy](https://operations.osmfoundation.org/policies/tiles/) | `tile.openstreetmap.org` |
| Nominatim | [Nutzungsregeln](https://operations.osmfoundation.org/policies/nominatim/): höchstens 1 Anfrage pro Sekunde, Kennung per User-Agent oder Referer, Ergebnisse zwischenspeichern (Umsetzung siehe unten) | `nominatim.openstreetmap.org` |
| Overpass-API | Fair-Use der freiwilligen Server, Pausen zwischen Abfragen | `overpass-api.de` u. a. |
| KI-erzeugte Bilder (BytePlus Lumina, GPT Image 2.5) | [BytePlus ModelArk: Terms and Conditions](https://docs.byteplus.com/en/docs/ModelArk/Terms_and_Conditions); Herkunft je Bild: [web/media/NOTICE.md](web/media/NOTICE.md), Prompts: [LUMINA-PROMPTS.md](LUMINA-PROMPTS.md) | `web/media/` |
| Icons, Favicon und Vorschaubilder | Im Projekt selbst gestaltet (mit Claude Code), keine fremde Vorlage; MIT wie der Code. Die Schrift in den Vorschaubildern ist Inter (siehe oben). | `extension/icons/*.png` und `web/apple-touch-icon.png` (Zeichen aus `web/favicon.svg`), `web/og.jpg`, `web/og-en.jpg` (aus `scripts/og/*.html`) |
| jsdom (nur Tests) | MIT | `tests/package.json` |
| ESLint (nur Entwicklung) | MIT | `tests/package.json` |

## Weitergabe von Daten: was die ODbL verlangt
Maßgeblich ist der [Lizenztext](https://opendatacommons.org/licenses/odbl/1-0/); das hier ist die Zusammenfassung für dieses Projekt, keine Rechtsberatung.

| Was weitergegeben wird | Einordnung | Pflicht | Stand im Projekt |
|---|---|---|---|
| Dateien aus `web/data/` (auch verändert oder gefiltert) | abgeleitete Datenbank | OpenStreetMap nennen, auf die ODbL hinweisen, Änderungen wieder unter ODbL (Share-Alike); keine Sperren, die das verhindern (4.2, 4.4, 4.7) | Jede Datei trägt `license` und `attribution`; [NOTICE](web/data/NOTICE.md) beschreibt die Erzeugung (4.6) |
| Export der Viertel als GeoJSON oder KML | Auszug mit eigenen Wertungen | Quelle und Lizenz mitgeben; wer daraus eine eigene Datenbank baut und öffentlich nutzt: Share-Alike | `© OpenStreetMap contributors (ODbL)` steht in der Datei |
| Stadtseiten, Bilder zum Teilen, Widget, Karte | erzeugte Werke (Produced Works) | sichtbarer Hinweis auf OpenStreetMap und die ODbL bzw. die [Copyright-Seite](https://www.openstreetmap.org/copyright) (4.3) | Quellenangabe steht auf Seite, Bild und Widget |
| Teilen-Link (Teil hinter `#`) | eigene Eingaben, höchstens einzelne Viertelnamen | keine wesentliche Entnahme aus der Datenbank | nichts zu tun |

Wer das Projekt forkt oder die Daten in eine andere App übernimmt, muss diese Hinweise mit übernehmen. Die MIT-Lizenz gilt nur für den Code, nicht für die Daten.

## Nominatim: wie die Regeln eingehalten werden
| Regel | Viertel-Finder im Browser (`web/app.js`) | Vorab-Skript (`scripts/prefetch-cities.mjs`) |
|---|---|---|
| Kennung | Der Browser setzt den User-Agent selbst, die Seite kann ihn nicht wählen. Kenntlich wird sie über den `Referer`: `Referrer-Policy: strict-origin-when-cross-origin` (`web/vercel.json`) sendet die Herkunft `https://staymatch.pro/`. | eigener User-Agent `StayMatch-prefetch (+Repository-Adresse)` |
| Anfragerate | Anfragen nur nach einer Eingabe (Stadt oder Ankerpunkt); vorab geladene Städte fragen nicht an. Je geöffneter Seite höchstens 1 Anfrage pro Sekunde, keine Autovervollständigung; eine Drosselung über alle Besucher gibt es nicht. | Pausen zwischen Abfragen und Städten |
| Zwischenspeichern | Antworten der Ortssuche bleiben 30 Tage im Browser (`web/city-cache.js`, `sm_geo`, höchstens 40; Antworten über 60 000 Zeichen und leere Treffer nicht). Zusätzlich hält die Seite Treffer im Arbeitsspeicher, solange sie offen ist: dieselbe Eingabe fragt nicht erneut. Overpass-Daten hat ein eigener Tagesspeicher. | Ergebnisse liegen als Dateien in `web/data/` |

Lizenztexte: Inter in [`web/fonts/OFL.txt`](web/fonts/OFL.txt), Leaflet in [`web/vendor/leaflet/LICENSE`](web/vendor/leaflet/LICENSE), jsdom im npm-Paket. Dieses Projekt ist nicht mit Airbnb verbunden.

Die Bilder in `web/vendor/leaflet/images/` und die Ebenen-Steuerung sind Teil des unveränderten Leaflet-Pakets und bleiben im Repo, obwohl die App sie nicht nutzt (Marker sind eigene `divIcon`).
