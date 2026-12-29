# StayMatch

Viertel-Finder (statische Web-App, DE/EN) und Chrome-Erweiterung (MV3) für Airbnb. Node ≥ 22, keine Laufzeit-Abhängigkeiten, kein Server. Mehr: CONTRIBUTING.md.

## Aufbau

- `shared/`: einzige Quelle für gemeinsamen Code (`core.js`, `i18n.js`, `glossary.js`) und `weights.json`.
- `web/`: die Web-App. Viertel-Finder `app.html` + `app*.js`, Bewertung `scoring.js`, Städtedaten `data/`, Header/CSP `vercel.json`.
- `extension/`: das Plugin; Reihenfolge der Content-Scripts steht in `manifest.json`.
- `tests/`: `*.test.js` (`node --test`); Werkzeuge: `npm ci --prefix tests --ignore-scripts`.
- `scripts/`: Erzeugen, Daten, Prüfen, `deploy.sh`.
- `.github/scripts/`: Prüfungen hinter `npm run check:*` (HTML, Domains, Größen, Links, ZIP).

## Erzeugte Dateien (nie von Hand ändern)

| Datei | Skript |
|---|---|
| `web/staedte/`, `web/en/cities/`, beide Übersichten, Methodik, Infoseiten, `sitemap.xml`, `llms.txt` | `scripts/build-city-pages.mjs` (Infotexte: `info-pages.mjs`) |
| `web/feed.xml`, `web/neu.html` (aus `CHANGELOG.md`) | `scripts/build-feed.mjs` |
| `web/twins.json` | `scripts/build-twins.mjs` |
| `web/en/app.html` (aus `web/app.html`, `scripts/i18n-html-en.json`) | `scripts/build-app-en.mjs` |
| Kopien von `shared/` in `web/` und `extension/`, `extension/ferien.js` | `scripts/sync-core.mjs` |
| `web/data/*.json` | `scripts/prefetch-cities.mjs` (ruft OpenStreetMap ab) |
| `web/price-data.js` | `scripts/airbnb-prices.mjs` |

`build-city-pages.mjs` schreibt außerdem Teile von `index.html`, `en.html` (Städtekacheln, Zähler), `page404.js`, beiden Datenschutzseiten und `PRIVACY.md`.

`npm run neu` erzeugt alles außer `web/data` und `price-data.js`. Nach jedem Merge oder Rebase ausführen: `.gitattributes` setzt dort keine Konfliktmarken, der Zwischenstand ist unbrauchbar.

## Vor dem Push

`npm run vor-push`: Typprüfung (`parse.js`, `rank.js`, `bridge.js`), dazu Syntax, ESLint, Erzeugt-Prüfungen und Tests nur zu Dateien, die von `origin/main` abweichen. Grün: eine Zeile. Rot: höchstens 60 Zeilen.

Stand 29.12.2026 sind manche Tests und Prüfungen schon auf `main` rot (u. a. JS-Budget in `build-web`, `check:size`, `/og.png` in `check:html`, noindex-Header, `legal.css`-Version, CONTRIBUTING-Abgleich). Bei Rot zuerst mit `main` vergleichen; dort Rotes nur im PR nennen.

## Regeln

- Kern nur in `shared/` ändern, dann `node scripts/sync-core.mjs`.
- Klassische Skripte teilen sich den globalen Bereich: Reihenfolge in `app.html` und `manifest.json` zählt.
- Oberflächentexte DE und EN: Web `t('deutscher Text')` mit Eintrag in `web/i18n-en-*.js`, Plugin `extension/strings.js`.
- Keine neuen Abhängigkeiten ohne guten Grund. Neue Fremdhosts nur mit CSP (`web/vercel.json`) und `PRIVACY.md`.
- Gewichte der Wertung nie nebenbei ändern (CONTRIBUTING „Gewichte ändern“).
- Keine gespeicherten Airbnb-Seiten und keine persönlichen Daten ins Repo.
- Stand einer Idee in `docs/ideen-stand/` eintragen; die `IDEEN*.md` bleiben unverändert.
- Nutzersichtbare Änderungen in `CHANGELOG.md`, dann `npm run neu`.
- Commits mit noreply-Adresse (`npm run setup` aktiviert den Hook).
- Merge veröffentlicht nichts: Ausgeliefert wird `dist/` mit `scripts/deploy.sh`.
