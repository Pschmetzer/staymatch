# Mitmachen bei StayMatch

🇬🇧 [English](CONTRIBUTING.en.md) · 🇩🇪 Deutsch

Schön, dass du helfen willst! Was als Nächstes wichtig ist, steht in der [ROADMAP.md](ROADMAP.md), das Konzept in [KONZEPT.md](KONZEPT.md). Neue Ideen und Fehler gehören in die [Issues](https://github.com/Pschmetzer/staymatch/issues). Bitte beachte den [Verhaltenskodex](CODE_OF_CONDUCT.md).

## Stand je Idee

Ein erledigter oder abgelehnter Punkt wird nicht in den Ideen-Dateien abgehakt, sondern bekommt eine eigene Datei in [docs/ideen-stand/](docs/ideen-stand/README.md). So stoßen zwei Zweige nicht zusammen.

## Erzeugte Dateien und Merges

Welche Dateien erzeugt sind, steht in [.gitattributes](.gitattributes). Git setzt dort keine Konfliktmarken (`merge=union`), der Zwischenstand ist aber unbrauchbar. **Nach jedem Merge oder Rebase** deshalb `npm run neu` und das Ergebnis mit committen. Die Zusammenführung im Browser auf GitHub kennt diese Regel womöglich nicht: dann lokal mergen.

## Ideen-Dateien

Diese Dateien sind das Archiv des bisherigen Backlogs. Bestehende Nummern bleiben, neu nummeriert wird nicht. Die Nummern wiederholen sich zwischen den Dateien. Nenne sie deshalb mit Präfix, z. B. `R6-448`.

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

Du brauchst nur Node 22 oder neuer (oder öffnest den Ordner im Dev-Container, `.devcontainer/`). Für die DOM-Tests einmal `npm ci --prefix tests` (installiert nur die Test-Werkzeuge: jsdom, esbuild, axe-core, typescript, eslint), sonst kein `npm install`.

```bash
npm test          # Tests (node --test tests/*.test.js)
npm run lint      # Syntax und ESLint (nur Fehler-Regeln, eslint.config.mjs; kein Stil, kein Prettier)
npm run check     # Syntax, shared/-Kopien, HTML, Manifest-Domains, Größen, Städtedaten, Links, ZIP-Inhalt
npm run build     # Plugin-ZIP nach web/staymatch-plugin.zip
npm run dev       # Web-App auf http://localhost:8765 (Node-Server, setzt die Header aus web/vercel.json)
```

Weitere Skripte aus `package.json`: `npm run check:pages` (Stadtseiten, Übersichten und Sitemap sind aktuell), `npm run check:feed` und `npm run feed` (Atom-Feed aus dem CHANGELOG), `npm run build:web` und `npm run check:build` (minifiziertes `dist/`), `npm run data:reprocess` (Städtedaten ohne Abruf neu aufbereiten), `npm run check:size` (Größenbudgets, `.github/scripts/check-size.mjs`).

Tests liegen in `tests/*.test.js`, benannt nach Modul (`parse…`, `rank…`, `scoring…`, `data…`, `app-…`, `ext-…` für die Erweiterung); ältere Dateien heißen noch nach Runden (`r6-…` bis `r16-…`). Neue Tests in die Datei zum Modul. Wichtig für die Daten und Seiten: `city-data.test.js` (Format und Aufbereitung), `r10-areas-extra.test.js` (Ergänzungen, Filter, Datenreduktion), `r10-stadtseiten-ausbau.test.js` (Stadtseiten, Übersichten, Dataset-JSON-LD, Typ-Filter), `city-pages.test.js`, `dev-server.test.js` und `infra.test.js` (Header und Weiterleitungen aus `web/vercel.json`).

`npm run check:links` prüft lokale Links. Mit `node .github/scripts/check-links.mjs --online` werden auch externe Links geprüft. Die CI macht das nur wöchentlich und beim Start von Hand (Job `links` in `.github/workflows/ci.yml`), nicht im Pull Request; dort laufen keine Online-Prüfungen der Links.

## Einstieg für Externe

Offene Einstiegsaufgaben tragen die Labels [`good first issue`](https://github.com/Pschmetzer/staymatch/labels/good%20first%20issue) und [`help wanted`](https://github.com/Pschmetzer/staymatch/labels/help%20wanted). Anleitungen: [Land hinzufügen](docs/ADDING-A-COUNTRY.md), [Portal hinzufügen](docs/ADDING-A-PORTAL.md).

Ein gutes größeres Projekt ist der **Firefox-Port**: `extension/` als Firefox-Paket bauen (eigene Manifest-Angaben wie `browser_specific_settings`, Seitenleiste statt `sidePanel`), in einem echten Firefox ausprobieren und die Unterschiede dokumentieren. Vorher bitte in den offenen Pull Requests nachsehen, ob schon jemand daran arbeitet.

## Plugin ausprobieren

1. `chrome://extensions` öffnen, „Entwicklermodus“ einschalten.
2. „Entpackte Erweiterung laden“ → Ordner `extension/` wählen.
3. Eine Airbnb-Suchseite öffnen. Gespeicherte Airbnb-Seiten gehören **nicht** ins Repo (Urheberrecht, persönliche Daten).

Parser ohne Browser gegen echte Seiten prüfen: Such- oder Unterkunftsseite selbst speichern, als `.html` nach `tests/local/airbnb/` legen (steht in `.gitignore`) und `node --test tests/local-airbnb.test.js` starten. Der Test gibt nur Zahlen aus; ohne Dateien wird er übersprungen. Eine gespeicherte Unterkunftsseite enthält nur, was beim Speichern geladen war.

Prüfung gegen eine gespeicherte Seite (nur lokal): Suchseite als „nur HTML“ nach `tests/saved/` speichern (steht in `.gitignore`), dann `NODE_PATH="$(npm root -g)" npm run e2e:search`. Braucht ein global installiertes Playwright mit Chromium; die Seite läuft ohne Netz, ausgegeben werden nur Zahlen.

## Commit-Adresse

Autor-Adressen im öffentlichen Repo bleiben für immer sichtbar. Mit `npm run setup` aktivierst du einmalig den Hook. Er prüft Syntax, `shared/`-Kopien und Stadtseiten und stoppt Commits ohne noreply-Adresse (`git config user.email '<id>+<name>@users.noreply.github.com'`). Bewusste Ausnahme: `ALLOW_PERSONAL_EMAIL=1 git commit …`.

## Pull Requests

- Kleine, thematisch getrennte PRs. Bitte das Issue oder den Punkt der [ROADMAP.md](ROADMAP.md) nennen. Alte Ideen-Nummern mit Datei-Präfix ([Ideen-Dateien](#ideen-dateien)).
- Keine neuen Abhängigkeiten ohne guten Grund. Neue Fremdhosts nur zusammen mit Anpassung der CSP in `web/vercel.json` und `PRIVACY.md`.
- Keine persönlichen Daten in Code, Tests oder Beschreibungen.
- Mit dem Merge wird nichts veröffentlicht: Die Website wird nicht automatisch ausgeliefert, das erledigt die Projektinhaberin bzw. der Projektinhaber von Hand mit `scripts/deploy.sh`. Dafür musst du nichts tun.

## Gewichte ändern

Die Gewichte der Wertung (`WEIGHTS` in `extension/rank.js`) ändern sich nie nebenbei:

1. Zuerst ein öffentliches Issue mit der Vorlage „Gewichte ändern (Vorschlag)“, mit Begründung und Beispielen vorher und nachher: `node scripts/weights-compare.mjs rating=0.25 price=0.15`.
2. Erst wenn der Vorschlag offen lag und angenommen ist, folgt der Pull Request. Er verlinkt das Issue, nennt die Änderung im [CHANGELOG](CHANGELOG.md) und passt den festen Stand in `tests/r7-745-gewichte.test.js` sowie die Formel auf der Startseite (`web/index.html`, `web/en.html`) an.

Das gilt auch für die Sonderfälle in `weightsFor` (Gruppengröße, Wunsch „Luxus“).

## Gewichte je Reisetyp ändern

Die Zahlen (−1 bis 1 je Kategorie) stehen in `shared/weights.json`, auch die für „Ruhig“ (`quiet`). Kein Code nötig: Datei ändern, dann `node scripts/sync-core.mjs` (schreibt sie nach `shared/core.js` und in die Kopien) und `node scripts/build-city-pages.mjs` (Stadtseiten und Methodik rechnen damit). `npm run check` meldet, wenn einer der beiden Schritte fehlt.

## Schutz für `main` (für Betreuende)

`.github/rulesets/main.json` ist die Vorlage: PR Pflicht, `check (22)` und `check (24)` grün, kein Force-Push, kein Löschen. Die Datei allein schützt nichts. Aktivieren: **Settings → Rules → Rulesets → New ruleset → Import a ruleset**.

Erst aktivieren, wenn die CI auf Pull Requests wieder läuft und grün ist. Ohne Lauf wartet jeder PR ewig auf die Pflicht-Checks. Das gilt auch für den PR aus „Städtedaten auffrischen“: Mit `GITHUB_TOKEN` geöffnete PRs starten keine CI (PR schließen und von Hand wieder öffnen).

## Preview vor Produktion (für Betreuende)

Vor `scripts/deploy.sh` den Stand als Vercel-Preview prüfen. Auto-Deploy bleibt aus; ohne `--prod` ändert sich an staymatch.pro nichts.

1. `npm ci --prefix tests --ignore-scripts`, dann `npm run build && node scripts/build-web.mjs --check` (ZIP und `dist/`). Schlägt eine Grenze an, erst das klären: `deploy.sh` bricht an derselben Stelle ab.
2. `cd dist && deploys vercel deploy` (ohne `--prod`). Die Ausgabe nennt die Preview-Adresse.
3. Auf dieser Adresse im Browser (hinter dem Vercel-Zugriffsschutz mit Anmeldung): `/`, `/en`, `/app` (Suche „Rom“), `/en/app`, `/staedte/rom`, `/datenschutz`, `/impressum`, `/staymatch-plugin.zip`; dabei die Konsole auf CSP-Verstöße ansehen.
4. Passt alles: zurück im Repo-Ordner `./scripts/deploy.sh`.

## Städtedaten aktualisieren (für Betreuende)

Die Dateien in `web/data/` (ODbL, siehe [NOTICE](web/data/NOTICE.md)) kommen aus OpenStreetMap. Auffrischen höchstens alle paar Wochen; die Overpass-Server sind freiwillig betrieben, und jeder Lauf vergrößert die Git-Historie um ca. 2 MB.

1. Probelauf ohne Schreiben: `node scripts/prefetch-cities.mjs --dry-run Rom` (eine Stadt, zeigt den Änderungsbericht mit Brotli-Größe und der Summe gegen das Budget von 7000 KB).
   Jede Nacht holt der Workflow „Städtedaten auffrischen“ bis zu drei fällige Städte (erst die fehlenden aus `scripts/target-cities.json`, dann Daten älter als 60 Tage) in einen offenen PR; `scripts/sync-city-texts.mjs` zieht die Städtelisten in den Texten nach.
2. Echter Lauf: `node scripts/prefetch-cities.mjs` (alle Städte aus `scripts/cities.json`, eine nach der anderen mit Pausen) oder einzelne Städte als Argument. Neue Städte landen automatisch in `scripts/cities.json` (`name.de`, `name.en`, `country`, `aliases`); danach den englischen Namen und den Ländercode prüfen und `node scripts/build-city-pages.mjs` erneut ausführen. Der Lauf erzeugt Stadtseiten, Sitemap, Datalist, Kacheln und Zähler (DE/EN), 404-Liste und Datenschutztext selbst. Bei einem Timeout später denselben Befehl für die eine Stadt wiederholen; `--resume` macht nach einem Abbruch weiter.
3. Neue Städte werden ohne unbenannte Gärten gespeichert (Feld `reduced`, spart Brotli-Budget); `--no-reduce` schaltet das aus. Vorhandene Städte behalten ihr Format.
4. Viertel ergänzen oder entfernen: `scripts/areas-extra.json` (`add` mit Koordinate, `drop`, `maxKm` für Vororte). Das wirkt beim Abruf und ohne Abruf mit `node scripts/prefetch-cities.mjs --reprocess <stadt>`. Umland und Meer filtert `scripts/boundaries.json` (Stadt → Wikidata-Nummer der Gemeinde) weg, aber nur beim Abruf: Viertel nur innerhalb der Grenze, Orte bis 1 km davor. Nur Städte nennen, die eine Datei haben, sonst endet der Lauf mit Fehler. Nach dem Eintragen den neuen Namen in der Datei prüfen (der Test `r10-areas-extra` tut das).
5. Nur das Format geändert (Filter, Rundung in `scripts/city-data.mjs`)? Dann ohne Abruf: `npm run data:reprocess`. Liefert ein Abruf denselben Inhalt, bleibt die Datei samt Abrufzeit unverändert (bis die Abrufzeit 60 Tage alt ist).
6. `npm run cities` erledigt Schritt 2 und 6 in einem (einzelne Städte: `npm run cities -- Rom`). Von Hand: Stadtseiten (`web/staedte/`, `web/en/cities/`), Übersichten (`web/staedte.html`, `web/en/cities.html`) und `web/sitemap.xml` neu erzeugen: `node scripts/build-city-pages.mjs`. Neue Stadt: englischen Namen in `EN` (`scripts/build-city-pages.mjs`), Kachel in `web/index.html` und `web/en.html`, Alias in `web/404.html` und bei Bedarf Weiterleitungen in `web/vercel.json`.
7. `npm test && npm run check` (enthält `check:data`: Schema, Viertel-Typen, Alter, Brotli-Größe, und `check:pages`: Seiten sind aktuell).
8. PR mit dem Änderungsbericht aus Schritt 2 in der Beschreibung.

## Stadt-Patenschaften (für Betreuende)

Kommt ein Issue „Stadt-Patenschaft“ mit Einverständnis, den Eintrag in `scripts/city-patrons.json` ergänzen (Schlüssel = Dateiname in `web/data`), z. B. `{ "lissabon": { "name": "Alex", "since": "2027-01" } }`, dann `node scripts/build-city-pages.mjs`. Beendet jemand die Patenschaft, den Eintrag löschen und neu erzeugen.

## Releases (für Betreuende)

`node scripts/bump-version.mjs 0.5.1` setzt die Version in `package.json`, `extension/manifest.json`, `web/index.html` und `web/en.html` (`softwareVersion`, Download-Name) und macht in [CHANGELOG.md](CHANGELOG.md) aus „Unveröffentlicht“ die neue Version (samt `web/feed.xml`). CHANGELOG-Abschnitt prüfen, committen, dann Tag setzen (`git tag v0.5.1 && git push origin v0.5.1`). Der Release-Workflow baut das ZIP und legt ein Release als **Entwurf** an; veröffentlichen von Hand auf GitHub. Builds zwischen zwei Releases tragen im Manifest `version_name` mit Commit-Kurz-SHA. Der Tag muss zu allen Versionsangaben passen; prüfen mit `node .github/scripts/check-version.mjs v0.5.1`.

## Suchmaschinen-Verifizierung (für Betreuende)

Google Search Console und Bing Webmaster Tools zeigen Indexierungsfehler der Domain erst nach der Verifizierung. Einmalig, mit den eigenen Konten:

1. Google: in der Search Console die Property vom Typ **Domain** `staymatch.pro` anlegen und den angezeigten TXT-Eintrag beim DNS-Anbieter setzen. Kein Meta-Tag: DNS gilt für alle Unterseiten und Protokolle und bleibt bei Umbauten der Seite erhalten.
2. Bing: in den Webmaster Tools die Website aus der Search Console importieren (oder per DNS-Eintrag bestätigen).
3. In beiden `https://staymatch.pro/sitemap.xml` einreichen.

Den TXT-Eintrag im DNS stehen lassen, sonst verfällt die Verifizierung.

## Begriffe und Datenfluss

- **Viertel**: Stadtteil, den die App nach Orten in der Nähe (Cafés, Haltestellen, Parks …) bewertet.
- **Typ**: Art der Reise bzw. Gewichtung der Orte (z. B. Ruhe, Nachtleben).
- **Direkt-Modus**: Das Plugin bewertet Airbnb-Seiten allein anhand von Budget und Wunsch-Chips, ohne Viertel-Finder.
- **Pool**: Unterkünfte der Suchseiten, die du nacheinander öffnest; sie werden gemeinsam gerankt (`extension/pool.js`).

Datenfluss: Web-App → `bridge.js` (nur auf der StayMatch-Seite) → `chrome.storage.local` → `rank.js` im Plugin. Es gibt keinen Server dazwischen.

## Projektstruktur und Regeln für Mitwirkende

Kein Framework, keine Laufzeit-Abhängigkeiten, kein Server, kein Build-Schritt für Nutzer. Entwicklungs-Abhängigkeiten nur in `tests/`: `jsdom` für DOM-Tests, `axe-core` für die Barrierefreiheit, `esbuild` für den Web-Build, `typescript` für die Typprüfung, `eslint` für `npm run lint` (`npm ci --prefix tests`; ohne jsdom bricht `npm test` ab, `node --test` allein überspringt die DOM-Tests).

| Ordner | Inhalt |
|---|---|
| `shared/` | **Einzige Quelle** für gemeinsamen Code: `core.js` (Kategorien, Typen, Entfernung, Text-Normalisierung, Overpass-/Nominatim-Abfragen, Zeilen dekodieren, Viertel erkennen, Konstanten, Domains) `i18n.js` (Übersetzungs-Motor `t(key, vars)`; die deutschen und englischen Texte stehen in `extension/strings.js`) und `glossary.js` (Begriffe aus Inseraten, mehrsprachig). |
| `web/` | Statische Web-App (Vercel lädt nur diesen Ordner hoch). `scoring.js` = Viertel-Bewertung; Viertel-Finder in `app.js`. Eigene Übersetzungsdatei `web/i18n.js`. |
| `extension/` | Chrome-Erweiterung (MV3, entpackt ladbar). Content-Scripts in der Reihenfolge des Manifests: `core.js`, `i18n.js`, `strings.js`, `glossary.js`, `parse.js`, `rank.js`, `hints.js`, `ferien.js`, `fakecheck.js`, `extras.js`, `font.js`, `pool.js`, `reminders.js`, `dom.js`, `ai.js`, `translate.js`, `prompts/common.js`, `prompts/pros-cons.js`, `prompts/reason-sentence.js`, `prompts/description-points.js`, `prompts/note-tags.js`, `prompts/warn-words.js`, `prompts/review-summary.js`, `prompts/house-rules.js`, `prompts/ask-listing.js`, `prompts/photo-check.js`, `prompts/alt-text.js`, `prompts/contradictions.js`, `content-common.js`, `games.js`, `content-search.js`, `content-listing.js`; maßgeblich bleibt `extension/manifest.json`. `bridge.js` läuft getrennt nur auf der StayMatch-Seite. |
| `scripts/` | Bau-, Daten- und Prüfskripte, siehe [Skripte](#skripte). |
| `tests/` | `node --test tests/*.test.js` |

Regeln:

1. **Kern nur in `shared/` ändern.** `web/core.js`, `extension/core.js`, `extension/i18n.js` und `extension/glossary.js` sind generierte Kopien (Kopfzeile „GENERIERT … nicht bearbeiten“). Sie werden mitcommittet, weil MV3-Content-Scripts keine ES-Module können und Vercel nur `web/` hochlädt.
2. **Danach `node scripts/sync-core.mjs` ausführen** und die Kopien mitcommitten. Die CI prüft das mit `node scripts/sync-core.mjs --check`. Eine neue `shared/*.js` wird automatisch nach `web/` und `extension/` kopiert (Ausnahmen: `ONLY` im Skript).
3. **Klassische Skripte, Reihenfolge zählt.** Die Reihenfolge steht in `web/app.html` (`core.js` zuerst, `app.js` danach) und in `extension/manifest.json` (`core.js` zuerst, `content-listing.js` zuletzt, startet den Router). Alle Skripte teilen sich den globalen Bereich: jeden globalen Namen nur einmal deklarieren.
4. **Domains** (Airbnb-Seiten, StayMatch-Herkunft) in `shared/core.js` und `extension/manifest.json` gleich halten; ein Test prüft das.
5. Vor dem Pull Request: `npm test && npm run check` (enthält Syntax, `sync-core --check`, Städtedaten und den ZIP-Bau).
6. **Typen:** Die Datenformen (Unterkunft, Viertel, Reise) stehen in `types/staymatch.d.ts`, `parse.js`, `rank.js` und `bridge.js` verweisen per JSDoc darauf. `npm run check:types` prüft das, die CI auch.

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
| `scripts/vor-push.mjs` | Der Befehl vor dem Push (`npm run vor-push`): nur Prüfungen und Tests zu geänderten Dateien. |
| `scripts/check-airbnb-live.mjs` | Liest der Parser eine echte Suchseite noch? Von Hand, nicht in der CI. |
| `scripts/deploy.sh` | Auslieferung nach Vercel (nur Projektinhaberin bzw. -inhaber). |
| `scripts/og/` | Vorlage für das Vorschaubild beim Teilen. |
| `.github/scripts/check-html.mjs`, `check-domains.mjs`, `check-size.mjs`, `check-links.mjs` | HTML, Manifest-Domains, Größengrenzen, Links in Markdown. |
| `.github/scripts/check-zip.mjs`, `check-vendor.mjs` | Inhalt des Plugin-ZIPs; Version des gebündelten Leaflet (braucht Netz). |
| `.github/scripts/e2e-smoke.mjs`, `gh-annotate.mjs` | Browser-Rauchtest in der CI; Test-Reporter für GitHub-Annotationen. |
| `scripts/holidays.mjs`, `scripts/slope.mjs` | Ferien- und Feiertagsdaten sowie Steigungen je Viertel erzeugen. |
| `scripts/info-pages.mjs`, `scripts/sync-city-texts.mjs` | Texte der Infoseiten; Städtelisten in den Texten nachziehen. |
| `scripts/nightly-cities.mjs`, `scripts/target-cities.json` | Fällige Städte für den nächtlichen Abruf wählen. |
| `scripts/boundaries.json`, `scripts/city-patrons.json` | Gemeindegrenzen je Stadt; Stadt-Patenschaften. |
| `scripts/build-twins.mjs`, `scripts/weights-compare.mjs` | `web/twins.json` erzeugen; Gewichte vorher und nachher vergleichen. |
| `scripts/build-bookmarklet.mjs`, `scripts/build-userscript.mjs`, `scripts/build-firefox.sh` | Bookmarklet, Userscript und Firefox-Paket bauen. |
| `scripts/airbnb-prices.mjs` | Erzeugt `web/price-data.js`. |
| `scripts/release-check.mjs` | Prüfungen vor einem Release. |
| `scripts/store-images.mjs`, `scripts/store/`, `scripts/hero-video.mjs`, `scripts/handy/` | Bilder und Vorlagen für den Store, Startseiten-Video, Handy-Vorlagen. |
| `scripts/e2e-saved-search.mjs`, `scripts/e2e-firefox.mjs` | Browser-Prüfungen von Hand (`npm run e2e:search`, Firefox). |
| `.github/scripts/anchors.mjs`, `.github/scripts/check-version.mjs`, `.github/scripts/e2e-csv.mjs` | Weitere Prüfungen der CI. |
