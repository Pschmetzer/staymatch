# Ein Land hinzufügen

„Land“ heißt hier: eine weitere Airbnb-Länderseite (`airbnb.xx`) samt Sprache. Für eine neue **Stadt** im Viertel-Finder siehe [CONTRIBUTING.md](../CONTRIBUTING.md#städtedaten-aktualisieren-für-betreuende) oder die Issue-Vorlage „Stadt vorschlagen“.

## 1. Domain eintragen

1. `AIRBNB_DOMAINS` in `shared/core.js` ergänzen (nur dort, nicht in den Kopien).
2. `node scripts/sync-core.mjs` ausführen.
3. In `extension/manifest.json` bei `content_scripts[].matches` dieselbe Adresse eintragen. Ein Test prüft, dass beide Listen gleich sind.

Eine neue Adresse ändert, auf welchen Seiten die Erweiterung läuft. Das gehört in die Beschreibung des Pull Requests, und [PRIVACY.md](../PRIVACY.md) sowie [STORE.md](../STORE.md) müssen dazu passen.

## 2. Wörter der Sprache (`extension/parse.js`)

| Konstante | wofür |
|---|---|
| `CUR` | Währungszeichen und -kürzel |
| `TOTAL_RE`, `NIGHT_RE`, `MONTH_RE` | „gesamt“, „pro Nacht“, „pro Monat“ |
| `REVIEW_WORD` | „Bewertungen“ neben der Anzahl |

Zahlenformate prüfen: `1.234,56`, `1,234.56`, `1 234` (geschütztes Leerzeichen).

## 3. Stichworte aus Bewertungen (`extension/hints.js`)

Die Muster je Sprache stehen in `EXTRA` und `MORE`, Verneinungen in `NEG`. Jede Sprache braucht Beispielsätze in einem Test (Vorbild: `tests/r5-177-hinweise.test.js`), auch die verneinte Form.

## 4. Test mit Beispielseite

Lege in `tests/fixtures/airbnb/` eine **selbst gebaute** Seite an (`<sprache>-<domain>-<datum>.html`, erfundene Unterkünfte). Gespeicherte echte Airbnb-Seiten gehören nicht ins Repo (Urheberrecht, persönliche Daten). Sag im Pull Request, ob du die echte Seite im Browser geprüft hast.

```bash
npm ci --prefix tests
npm test && npm run check
```
