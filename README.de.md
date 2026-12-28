# StayMatch

🇬🇧 [English](README.md) · 🇩🇪 Deutsch

[![CI](https://github.com/Pschmetzer/staymatch/actions/workflows/ci.yml/badge.svg)](https://github.com/Pschmetzer/staymatch/actions/workflows/ci.yml)
[![Lizenz: Code MIT, Kartendaten ODbL (siehe [THIRD_PARTY.md](THIRD_PARTY.md))](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)
[![Live demo](https://img.shields.io/badge/live-staymatch.pro-000000)](https://staymatch.pro)

**Live:** https://staymatch.pro · [Roadmap](ROADMAP.md) · [Konzept](KONZEPT.md)

![Demo: Eine Suche nach Barcelona öffnet sich, neben den Treffern erscheint das StayMatch-Panel und zeigt die Top 3 mit Wertung und Begründung](docs/media/ablauf.gif)

<sub>Das echte Plugin auf einer Beispiel-Suchseite mit erfundenen Unterkünften. Auch als <a href="web/media/demo/ablauf.mp4">Video</a>.</sub>

Dein Helfer, um schneller ein passendes Airbnb zu finden. Die Chrome-Erweiterung bewertet jede Unterkunft auf der Airbnb-Suchseite nach Budget, ehrlichen Sternen und deinen Wünschen (ganze Unterkunft, Superhost, ruhig …) und zeigt die **Top 3 mit Begründung**. Optional sucht der Viertel-Finder vorher das Viertel, das zu dir passt. Dazu kommen Verlauf, 👍/👎, Notizen und Bewertungs-Stichworte. Gruppen gehen auch: Dann zählt die am wenigsten zufriedene Person mit.

**Unser Versprechen:** Das Ranking bleibt kostenlos, ohne Werbung und ohne bezahlte Platzierung.

![Viertel-Finder mit Ergebnissen für Rom: links das Formular, Platz 1 mit Wertung und Begründung](docs/screenshot-app.de.png)
*Viertel-Finder, Rom. Kartendaten © OpenStreetMap-Mitwirkende (ODbL).*

## So funktioniert's
1. **Direkt:** Airbnb-Suche öffnen, im StayMatch-Panel Budget pro Nacht und Wünsche wählen (ganze Unterkunft, kein Gewerbe, Superhost, ab 20 Bewertungen, Luxus, ruhig/sauber/WLAN).
2. **Optional vorher:** Im Viertel-Finder Stadt, Zeitraum, Budget, Interessen und Wünsche eingeben → passende Viertel. „Unterkünfte hier ansehen“ öffnet die Suche mit Datum, Gästen, Preisgrenze und Kartenausschnitt; Wünsche und Budget gehen ans Plugin.
3. Das Plugin bewertet alle Unterkünfte auf der Seite (Sterne mit Bayes-Mittel, Preis vs. Budget, deine Wünsche, falls bekannt Viertel, bei Gruppen Betten) und zeigt die **Top 3 mit Begründung**. Auf der Unterkunftsseite warnt es, wenn Bewertungen deinen Wünschen widersprechen. Beim Blättern sammelt das Plugin die Unterkünfte aller Seiten, die Top 3 gelten für alles, was du gesehen hast; Vergleichstabelle und „Top 3 kopieren“ helfen bei der Entscheidung. Das Plugin gibt es nur für Chrome-Browser am Computer, der Viertel-Finder läuft auch auf dem Handy.

## Funktionen
- **Erweiterung:** Optionsseite (Panel-Seite, Import, Export, Löschen), Toolbar-Badge mit der Trefferzahl (oder den 👍 dieser Reise), „Seit deinem letzten Besuch“ (neue, günstigere und verschwundene Treffer), Erinnerung vor Ablauf der kostenlosen Stornierung mit `.ics`-Export, Panel verschiebbar und andockbar, Preisverlauf je Stadt aus deinen eigenen Suchen, Etiketten je Unterkunft („Plan A/B“), Vergleichstabelle für 2 bis 4 Unterkünfte, Wunschliste lesen, Top 3 als druckbare Seite.
- **Viertel-Finder:** 18 Städte vorab geladen (die Daten kommen aus OpenStreetMap), danach auch **offline** nutzbar (installierbare Web-App mit Service Worker). Deeplink `?t=party,chill&w=luxury` für Reisetypen und Wünsche, Konfidenz je Viertel, Hinweis, wie stabil Platz 1 ist, Ruhe-Typ, Gehzeit, Bildkarte zum Teilen.
- **Gruppen-Abstimmung:** Mitreisende schicken ihre Wünsche als Link (im `#p=`-Teil der Adresse); es gibt keinen Server, nichts wird hochgeladen.
- **Reiseplaner:** [staymatch.pro/planen](https://staymatch.pro/planen): Termin-Umfrage, wer schläft wo, Miete fair aufteilen, Kostenliste, Budget je Person, Treffpunkt, Aufgaben und Packliste. Bleibt im Browser, geteilt wird ein Link.
- **Städtevergleich:** [staymatch.pro/vergleich](https://staymatch.pro/vergleich) (englisch: `/en/compare`) rechnet alle vorab geladenen Städte mit deinen Wünschen und zeigt das beste Viertel je Stadt.
- **Stadtseiten:** [staymatch.pro/staedte](https://staymatch.pro/staedte) (englisch: `/en/cities`) mit Steckbrief, den besten Vierteln je Reisetyp und dem Rechenweg, ohne Tracking.
- **Widget für Reiseblogs:** Wertung eines Viertels zum Einbetten (nur vorab geladene Städte). `t` (z. B. `party`, `chill`, `quiet`), `lang=en` und `theme=dark` sind optional.
  ```html
  <iframe src="https://staymatch.pro/widget?c=Lissabon&a=Alfama" title="StayMatch" width="100%" height="440" style="border:0;max-width:420px" loading="lazy"></iframe>
  ```

## Web-App (`web/`)
Statisch, ohne Backend und ohne API-Keys.
```bash
npm run dev
```
Dann http://localhost:8765 öffnen (Landingpage) bzw. http://localhost:8765/app (Viertel-Finder). Der Server setzt dieselben Header wie `web/vercel.json`; ein einfacher `python3 -m http.server 8765 -d web` geht auch, kennt aber keine Kurz-Adressen wie `/app`. Seiten für Recht: `impressum.html` (Platzhalter, `TODO Nutzer`) und `datenschutz.html`. Prompts für die Fotos der Startseite: [LUMINA-PROMPTS.md](LUMINA-PROMPTS.md).

## Chrome-Erweiterung (`extension/`)
Download als ZIP: https://staymatch.pro/staymatch-plugin.zip (wird beim Deploy gebaut, lokal mit `./scripts/build-plugin-zip.sh`). ZIPs aus den [GitHub-Releases](https://github.com/Pschmetzer/staymatch/releases) lassen sich prüfen: [SECURITY.md](SECURITY.md#release-zip-prüfen).

1. `chrome://extensions` öffnen
2. Oben rechts den **Entwicklermodus** einschalten
3. **Entpackte Erweiterung laden** → Ordner `extension/` wählen

**Edge:** nimmt das Chrome-Paket unverändert. **Firefox (noch in keinem echten Firefox getestet):** `sh scripts/build-firefox.sh` baut `dist/staymatch-firefox.zip`.

**Safari (macOS, iPhone, iPad), experimentell:** `sh scripts/build-safari.sh` (macOS mit Xcode) erzeugt ein Xcode-Projekt in `dist/safari/`. Stand und offene Punkte: [docs/handy-browser.md](docs/handy-browser.md).

Der JSON-Export (`staymatch.json`) ist ein offenes Format für andere Werkzeuge und Skripte, beschrieben als JSON Schema in [extension/merkliste.schema.json](extension/merkliste.schema.json).

Alle Daten bleiben lokal in `chrome.storage.local`. Das Plugin liest nur Seiten, die du selbst öffnest: kein Abrufen von Airbnb-Seiten oder -Daten, kein Hintergrund-Crawling, kein Abfangen von Netzwerkdaten. Neben der wöchentlichen Versionsprüfung der ZIP-Installation (`staymatch.pro/version.json`, abschaltbar) einzige Netzwerkanfragen: die Vorschaubilder der Top 3 im Panel, geladen vom Bild-Server von Airbnb ohne Referrer.

## Daten und Hinweise
- Orte und Viertel: © [OpenStreetMap](https://www.openstreetmap.org/copyright)-Mitwirkende (ODbL), über Nominatim und Overpass. Vorab geladene Städtedaten und ihre Entstehung: [web/data/NOTICE.md](web/data/NOTICE.md).
- Kein offizielles Produkt und nicht mit Airbnb verbunden.

Lizenz: Code MIT, Kartendaten ODbL (siehe [THIRD_PARTY.md](THIRD_PARTY.md))

## Entwickeln
```bash
npm ci --prefix tests              # einmalig: Test-Werkzeuge (ohne jsdom bricht npm test ab)
npm test                             # Tests
npm run check                        # alle Prüfungen (Syntax, HTML, Größen, Städtedaten, Links, ZIP)
node scripts/sync-core.mjs           # shared/ nach web/ und extension/ kopieren (nach Änderungen am Kern)
./scripts/deploy.sh                  # ZIP bauen + nach Vercel hochladen (VERCEL_SCOPE=<team> optional); bricht ab, solange das Impressum „TODO Nutzer“ enthält
node scripts/prefetch-cities.mjs [Stadt ...]   # Stadtdaten vorab laden (web/data/), Ablauf in CONTRIBUTING.md
node scripts/build-city-pages.mjs    # Stadtseiten (DE/EN), Übersichten und Sitemap neu erzeugen
```
Alle Skripte (Prüfungen, Städtedaten, Builds): [CONTRIBUTING.md](CONTRIBUTING.md#skripte).

Mitmachen: [CONTRIBUTING.md](CONTRIBUTING.md) · Datenschutz: [PRIVACY.md](PRIVACY.md) · Chrome Web Store: [STORE.md](STORE.md) · Sicherheit: [SECURITY.md](SECURITY.md)
