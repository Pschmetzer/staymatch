# Mitmachen bei StayMatch

Schön, dass du helfen willst! Ideen und offene Punkte stehen in mehreren Dateien ([Übersicht](#ideen-dateien)), das Konzept in [KONZEPT.md](KONZEPT.md). Bitte beachte den [Verhaltenskodex](CODE_OF_CONDUCT.md).

## Ideen-Dateien

Die Nummern wiederholen sich zwischen den Dateien. Nenne sie deshalb mit Präfix, z. B. `R6-448`.

| Datei | Präfix |
|---|---|
| [IDEEN.md](IDEEN.md) | `I-` |
| [IDEEN-runde4-viertel-finder.md](IDEEN-runde4-viertel-finder.md) | `R4-` |
| [IDEEN-runde5.md](IDEEN-runde5.md) | `R5-` |
| [IDEEN-runde6.md](IDEEN-runde6.md) | `R6-` |
| [IDEEN-runde7.md](IDEEN-runde7.md) | `R7-` |
| [IDEEN-runde8.md](IDEEN-runde8.md) | `R8-` (z. B. `R8-A1`) |
| [IDEEN-startseite.md](IDEEN-startseite.md) | `S-` |

## Lokal testen

Du brauchst nur Node 22 oder neuer (oder öffnest den Ordner im Dev-Container, `.devcontainer/`). Für die DOM-Tests einmal `npm ci --prefix tests` (installiert nur die Test-Werkzeuge: jsdom, esbuild, axe-core), sonst kein `npm install`.

```bash
npm test          # Tests (node --test tests/*.test.js)
npm run check     # Syntax, shared/-Kopien, HTML, Manifest-Domains, Größen, Städtedaten, Links, ZIP-Inhalt
npm run build     # Plugin-ZIP nach web/staymatch-plugin.zip
npm run dev       # Web-App auf http://localhost:8765 (Node-Server, setzt die Header aus web/vercel.json)
```

Weitere Skripte aus `package.json`: `npm run check:pages` (Stadtseiten, Übersichten und Sitemap sind aktuell), `npm run check:feed` und `npm run feed` (Atom-Feed aus dem CHANGELOG), `npm run build:web` und `npm run check:build` (minifiziertes `dist/`), `npm run data:reprocess` (Städtedaten ohne Abruf neu aufbereiten), `npm run check:size` (Größenbudgets, `.github/scripts/check-size.mjs`).

Tests liegen in `tests/*.test.js`, benannt nach Thema oder Runde (`r8-…`, `r9-…`, `r10-…`, `ext-…` für die Erweiterung). Wichtig für die Daten und Seiten: `city-data.test.js` (Format und Aufbereitung), `r10-areas-extra.test.js` (Ergänzungen, Filter, Datenreduktion), `r10-stadtseiten-ausbau.test.js` (Stadtseiten, Übersichten, Dataset-JSON-LD, Typ-Filter), `r5-stadtseiten.test.js`, `dev-server.test.js` und `infra.test.js` (Header und Weiterleitungen aus `web/vercel.json`).

`npm run check:links` prüft lokale Links. Mit `node .github/scripts/check-links.mjs --online` werden auch externe Links geprüft. Die CI macht das nur wöchentlich und beim Start von Hand (Job `links` in `.github/workflows/ci.yml`), nicht im Pull Request; dort laufen keine Online-Prüfungen der Links.

## Plugin ausprobieren

1. `chrome://extensions` öffnen, „Entwicklermodus“ einschalten.
2. „Entpackte Erweiterung laden“ → Ordner `extension/` wählen.
3. Eine Airbnb-Suchseite öffnen. Gespeicherte Airbnb-Seiten gehören **nicht** ins Repo (Urheberrecht, persönliche Daten).

## Commit-Adresse

Autor-Adressen im öffentlichen Repo bleiben für immer sichtbar. Mit `npm run setup` aktivierst du einmalig den Hook. Er prüft Syntax, `shared/`-Kopien und Stadtseiten und stoppt Commits ohne noreply-Adresse (`git config user.email '<id>+<name>@users.noreply.github.com'`). Bewusste Ausnahme: `ALLOW_PERSONAL_EMAIL=1 git commit …`.

## Pull Requests

- Kleine, thematisch getrennte PRs. Bitte die Nummern der Ideen mit Datei-Präfix nennen ([Ideen-Dateien](#ideen-dateien)).
- Keine neuen Abhängigkeiten ohne guten Grund. Neue Fremdhosts nur zusammen mit Anpassung der CSP in `web/vercel.json` und `PRIVACY.md`.
- Keine persönlichen Daten in Code, Tests oder Beschreibungen.
- Mit dem Merge wird nichts veröffentlicht: Die Website wird nicht automatisch ausgeliefert, das erledigt die Projektinhaberin bzw. der Projektinhaber von Hand mit `scripts/deploy.sh`. Dafür musst du nichts tun.

## Städtedaten aktualisieren (für Betreuende)

Die Dateien in `web/data/` (ODbL, siehe [NOTICE](web/data/NOTICE.md)) kommen aus OpenStreetMap. Auffrischen höchstens alle paar Wochen; die Overpass-Server sind freiwillig betrieben, und jeder Lauf vergrößert die Git-Historie um ca. 2 MB.

1. Probelauf ohne Schreiben: `node scripts/prefetch-cities.mjs --dry-run Rom` (eine Stadt, zeigt den Änderungsbericht mit Brotli-Größe und der Summe gegen das Budget von 2500 KB).
2. Echter Lauf: `node scripts/prefetch-cities.mjs` (alle Städte aus `scripts/cities.json`, eine nach der anderen mit Pausen) oder einzelne Städte als Argument. Neue Städte landen automatisch in `scripts/cities.json`. Bei einem Timeout später denselben Befehl für die eine Stadt wiederholen; `--resume` macht nach einem Abbruch weiter.
3. Neue Städte werden ohne unbenannte Gärten gespeichert (Feld `reduced`, spart Brotli-Budget); `--no-reduce` schaltet das aus. Vorhandene Städte behalten ihr Format.
4. Viertel ergänzen oder entfernen: `scripts/areas-extra.json` (`add` mit Koordinate, `drop`, `maxKm` für Vororte). Das wirkt beim Abruf und ohne Abruf mit `node scripts/prefetch-cities.mjs --reprocess <stadt>`. Nur Städte nennen, die eine Datei haben, sonst endet der Lauf mit Fehler. Nach dem Eintragen den neuen Namen in der Datei prüfen (der Test `r10-areas-extra` tut das).
5. Nur das Format geändert (Filter, Rundung in `scripts/city-data.mjs`)? Dann ohne Abruf: `npm run data:reprocess`.
6. `npm run cities` erledigt Schritt 2 und 6 in einem (einzelne Städte: `npm run cities -- Rom`). Von Hand: Stadtseiten (`web/staedte/`, `web/en/cities/`), Übersichten (`web/staedte.html`, `web/en/cities.html`) und `web/sitemap.xml` neu erzeugen: `node scripts/build-city-pages.mjs`. Neue Stadt: englischen Namen in `EN` (`scripts/build-city-pages.mjs`), Kachel in `web/index.html` und `web/en.html`, Alias in `web/404.html` und bei Bedarf Weiterleitungen in `web/vercel.json`.
7. `npm test && npm run check` (enthält `check:data`: Schema, Viertel-Typen, Alter, Brotli-Größe, und `check:pages`: Seiten sind aktuell).
8. PR mit dem Änderungsbericht aus Schritt 2 in der Beschreibung.

## Releases (für Betreuende)

`node scripts/bump-version.mjs 0.5.1` setzt die Version in `package.json`, `extension/manifest.json`, `web/index.html` und `web/en.html` und macht in [CHANGELOG.md](CHANGELOG.md) aus „Unveröffentlicht“ die neue Version (samt `web/feed.xml`). CHANGELOG-Abschnitt prüfen, committen, dann Tag setzen (`git tag v0.5.1 && git push origin v0.5.1`). Der Release-Workflow baut das ZIP und legt ein Release als **Entwurf** an; veröffentlichen von Hand auf GitHub. Builds zwischen zwei Releases tragen im Manifest `version_name` mit Commit-Kurz-SHA. Der Tag muss zur Manifest-Version passen.

## Begriffe und Datenfluss

- **Viertel**: Stadtteil, den die App nach Orten in der Nähe (Cafés, Haltestellen, Parks …) bewertet.
- **Typ**: Art der Reise bzw. Gewichtung der Orte (z. B. Ruhe, Nachtleben).
- **Direkt-Modus**: Das Plugin bewertet Airbnb-Seiten allein anhand von Budget und Wunsch-Chips, ohne Viertel-Finder.
- **Pool**: Unterkünfte der Suchseiten, die du nacheinander öffnest; sie werden gemeinsam gerankt (`extension/pool.js`).

Datenfluss: Web-App → `bridge.js` (nur auf der StayMatch-Seite) → `chrome.storage.local` → `rank.js` im Plugin. Es gibt keinen Server dazwischen.

English summary: StayMatch is a static web app (`web/`) plus a Chrome extension (`extension/`); shared code lives only in `shared/` and is copied with `node scripts/sync-core.mjs`. Run `npm test` and `npm run check` before opening a pull request. Contributions in German or English are welcome.

## Projektstruktur und Regeln für Mitwirkende

Kein Framework, keine Laufzeit-Abhängigkeiten, kein Server, kein Build-Schritt für Nutzer. Entwicklungs-Abhängigkeiten nur in `tests/`: `jsdom` für DOM-Tests, `axe-core` für die Barrierefreiheit, `esbuild` für den Web-Build (`npm ci --prefix tests`; ohne jsdom bricht `npm test` ab, `node --test` allein überspringt die DOM-Tests).

| Ordner | Inhalt |
|---|---|
| `shared/` | **Einzige Quelle** für gemeinsamen Code: `core.js` (Kategorien, Typen, Entfernung, Text-Normalisierung, Overpass-/Nominatim-Abfragen, Zeilen dekodieren, Viertel erkennen, Konstanten, Domains) und `i18n.js` (`t(key, vars)`, deutsches Wörterbuch, noch ungenutzt, nur ins Plugin kopiert). |
| `web/` | Statische Web-App (Vercel lädt nur diesen Ordner hoch). `scoring.js` = Viertel-Bewertung; Viertel-Finder in `app.js`. |
| `extension/` | Chrome-Erweiterung (MV3, entpackt ladbar). Content-Scripts in der Reihenfolge des Manifests: `core.js` → `i18n.js` → `strings.js` → `parse.js` → `rank.js` → `hints.js` → `extras.js` → `pool.js` → `reminders.js` → `content-common.js` → `content-search.js` → `content-listing.js`; `bridge.js` läuft getrennt nur auf der StayMatch-Seite. |
| `scripts/` | Bau-, Daten- und Prüfskripte, siehe [Skripte](#skripte). |
| `tests/` | `node --test tests/*.test.js` |

Regeln:

1. **Kern nur in `shared/` ändern.** `web/core.js`, `extension/core.js` und `extension/i18n.js` sind generierte Kopien (Kopfzeile „GENERIERT … nicht bearbeiten“). Sie werden mitcommittet, weil MV3-Content-Scripts keine ES-Module können und Vercel nur `web/` hochlädt.
2. **Danach `node scripts/sync-core.mjs` ausführen** und die Kopien mitcommitten. Die CI prüft das mit `node scripts/sync-core.mjs --check`.
3. **Klassische Skripte, Reihenfolge zählt.** Die Reihenfolge steht in `web/app.html` (`core.js` zuerst, `app.js` zuletzt) und in `extension/manifest.json` (`core.js` zuerst, `content-listing.js` zuletzt, startet den Router). Alle Skripte teilen sich den globalen Bereich: jeden globalen Namen nur einmal deklarieren.
4. **Domains** (Airbnb-Seiten, StayMatch-Herkunft) in `shared/core.js` und `extension/manifest.json` gleich halten; ein Test prüft das.
5. Vor dem Pull Request: `npm test && npm run check` (enthält Syntax, `sync-core --check`, Städtedaten und den ZIP-Bau).

## Skripte

| Skript | Aufgabe |
|---|---|
| `scripts/dev-server.mjs` | Lokaler Server mit den Headern aus `web/vercel.json` (`npm run dev`). |
| `scripts/sync-core.mjs` | Kopiert `shared/` nach `web/` und `extension/`; `--check` prüft nur. |
| `scripts/prefetch-cities.mjs`, `scripts/city-data.mjs` | Städtedaten abrufen und aufbereiten. |
| `scripts/cities.json`, `scripts/areas-extra.json` | Liste der vorab geladenen Städte; Ergänzungen und Ausschlüsse je Viertel. |
| `scripts/check-data.mjs` | Städtedaten prüfen: Schema, Viertel-Typen, Alter, Größe (`npm run check:data`). |
| `scripts/build-city-pages.mjs` | Stadtseiten (DE/EN), Übersichten und Sitemap; `--check` = `npm run check:pages`. |
| `scripts/build-app-en.mjs`, `scripts/i18n-html-en.json` | Erzeugt `web/en/app.html` aus `web/app.html` (`npm run check:appen`). |
| `scripts/build-feed.mjs` | Atom-Feed aus dem CHANGELOG (`npm run feed`). |
| `scripts/build-web.mjs` | Minifiziertes `dist/` (`npm run build:web`). |
| `scripts/build-plugin-zip.sh`, `scripts/build-safari.sh` | Plugin-ZIP (`npm run build`); Safari-Projekt (nur macOS). |
| `scripts/check-syntax.mjs` | Syntax aller JavaScript-Dateien (`npm run check:js`). |
| `scripts/bump-version.mjs` | Neue Versionsnummer an allen Stellen setzen und den CHANGELOG-Kopf anlegen. |
| `scripts/check-test-deps.mjs` | Läuft vor `npm test`: bricht ab, wenn jsdom fehlt (sonst würden DOM-Tests still übersprungen). |
| `scripts/check-airbnb-live.mjs` | Liest der Parser eine echte Suchseite noch? Von Hand, nicht in der CI. |
| `scripts/deploy.sh` | Auslieferung nach Vercel (nur Projektinhaberin bzw. -inhaber). |
| `scripts/og/` | Vorlage für das Vorschaubild beim Teilen. |
| `.github/scripts/check-html.mjs`, `check-domains.mjs`, `check-size.mjs`, `check-links.mjs` | HTML, Manifest-Domains, Größengrenzen, Links in Markdown. |
| `.github/scripts/check-zip.mjs`, `check-vendor.mjs` | Inhalt des Plugin-ZIPs; Version des gebündelten Leaflet (braucht Netz). |
| `.github/scripts/e2e-smoke.mjs`, `gh-annotate.mjs` | Browser-Rauchtest in der CI; Test-Reporter für GitHub-Annotationen. |
