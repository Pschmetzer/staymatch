# Ideen Runde 8

Aus der Code-Prüfung von `origin/main` (Stand 6c76f4b, 2026-11-14) abgeleitet. Die Funde stammen aus dem Prüfauftrag und sind hier je Abschnitt festgehalten. Abgeglichen gegen [IDEEN-runde7.md](IDEEN-runde7.md).

Legende:
- **[BUG]**: echter Fehler oder Datenschutz-/Sicherheitsproblem mit Wirkung auf Nutzer oder Ergebnisse. [rejected: Zeile der Legende, keine Aufgabe] [dc-task:0536037057]
- **in Arbeit (PR folgt)**: Eine der parallelen Sessions bearbeitet den Punkt (Zuordnung nach Bereich, siehe Hinweis am Ende). [rejected: Zeile der Legende, keine Aufgabe] [dc-task:0307941743]
- **offen**: noch niemand zugeordnet. [rejected: Zeile der Legende, keine Aufgabe] [dc-task:1223193914]
- Datei:Zeile steht nur, wo der Prüfauftrag eine Angabe macht. Sonst ist es mit „—“ markiert. [rejected: Zeile der Legende, keine Aufgabe] [dc-task:2110313872]

## A. Neue Features für Nutzer

1. **A1** Panel verschiebbar und andockbar, dazu Top-5-Ansicht. Datei:Zeile —. Status: PR (Verschieben und Andocken waren schon auf main, Top-5-Umschalter im Panel neu).
2. **A2** „Seit deinem letzten Besuch“: neue Karten, gesunkene Preise, verschwundene Treffer aus dem Pool-Vergleich. Datei:Zeile —. [x] schon auf main (`sinceLastVisit`, Zeile im Panel in `content-search.js`, Test `ext-f3-since`). [dc-task:2766346459]
3. **A3** Preisverlauf je Stadt als Median mit Zeitstempel. Datei:Zeile —. Status: PR (Verlauf je Stadt mit Suchtag, Median je Nacht und Anreise unter „Mehr zu dieser Seite“; das Preis-Protokoll gab es schon, aber ohne Zeitstempel und Anzeige). [dc-task:3111865091]
4. **A4** Erinnerung vor Ablauf der kostenlosen Stornierung (`cancellation.until`, `chrome.alarms`) plus .ics-Export. Datei:Zeile —. [x] schon auf main (`reminders.js`, Wecker in `background.js`, Opt-in in den Optionen, `.ics` in Popup und Optionen, Test `ext-f4-reminders`). [dc-task:0390018330]
5. **A5** Tags und Etiketten je Unterkunft („Plan A/B“). Datei:Zeile —. [x] schon auf main (`cleanTags` in `import.js`, Chips auf der Unterkunftsseite, Filter im Popup, Test `ext-f6-tags`). [dc-task:4032101604]
6. **A6** Toolbar-Badge mit Zahl. Datei:Zeile —. [x] schon auf main (`badge.js`, `background.js`, abschaltbar in den Optionen, Test `ext-f2-badge`). [dc-task:2470730077]
7. **A7** Options-Seite (`options_ui`) für Import, Export, Löschen und Panel-Position. Datei:Zeile —. [x] schon auf main (`options_ui`, `options.html`/`options.js`: Import, Export, Löschen, Panel-Position; Test `ext-f1-options`, dessen veraltete Ladeliste hier repariert ist). [dc-task:3857588620]
8. **A8** Optionale Sync der Einstellungen per `chrome.storage.sync`. Datei:Zeile —. Status: PR (Schalter in den Optionen, `sync.js`, nur Anzeige-Einstellungen, Test `ext-a8-sync`; Abgleich zwischen echten Geräten nicht geprüft). [dc-task:0308838063]
9. **A9** Entfernung zum Viertelzentrum und Top-POI je Viertel im Panel. Die Bridge liefert nur total, min und minName. Datei:Zeile —. Status: PR (Abstand zum Viertelzentrum stand schon in Suchpanel und Vergleich, neu auch auf der Unterkunftsseite; je Viertel eine Sehenswürdigkeit über die Brücke, Test `ext-a9-viertel-poi`). [dc-task:1142893167]
10. **A10** Zufriedenheit je Mitreisendem statt nur der schlechtesten. Datei:Zeile —. Status: PR (scores je Viertel über die Brücke, Hinweis im Panel).
11. **A11** Währung des Reisebudgets aus der Seite übernehmen statt fest „€“. Datei:Zeile —. [x] schon auf main (`pageCurrency`, `budgetCurrency`, Test `ext-g2-waehrung`).
12. **A12** Datenlage am Passt-Wert anzeigen („auf 3 von 6 Teilen“). Datei:Zeile —. [x] schon auf main (`coverage` in `scoreListing`, Test `ext-g7-datenlage`). [dc-task:2254031423]
13. **A13** Preis manuell korrigieren. Datei:Zeile —. [x] schon auf main (`applyPriceFixes`, Test `ext-g6-preis`). [dc-task:3970221095]
14. **A14** Eigene Gewichte als Regler (`weightTweak`). Datei:Zeile —. [x] schon auf main (`cleanTweak`, Regler im Panel, Test `ext-g1-gewichte`). [dc-task:1736256455]
15. **A15** Gesamtpreis aus dem Nachtpreis berechnen, mit sichtbarer Annahme. Datei:Zeile —. [x] schon auf main (`assumption`, `stayEstimated` in `rank.js`, Test `ext-g3-gesamtpreis`). [dc-task:0695612749]
16. **A16** Vergleichstabelle um Bäder, Storno-Art, Viertelabstand und freie Auswahl von 2 bis 4 Unterkünften erweitern. Datei:Zeile —. [x] schon auf main (`compareRows`, Auswahl im Panel, Test `ext-g4-vergleich`); Einschränkung: zur Auswahl stehen nur die ersten 12 nicht abgelehnten Ergebnisse plus besuchte Unterkünfte (`compareCandidates`), unbesuchte ab Rang 13 lassen sich nicht wählen. [dc-task:0035426139]
17. **A17** „Warum nicht Platz 1?“ beim Anklicken. Datei:Zeile —. [x] schon auf main (`whyNotFirst` in `extras.js`, Klick auf die Plakette in `content-search.js`, Test `ext-g5-platz`). [dc-task:2953255931]
18. **A18** Panel-Statusfeld im Popup. Datei:Zeile —. [x] schon auf main (Statuszeile `#pageStatus` in `popup.js`, `pageStatus` in `parse.js`, Test `ext-h1-dom-tolerant`). [dc-task:3002635913]
19. **A19** Export der Top 3 als Bild oder druckbare Seite. Datei:Zeile —. [x] schon auf main (`printTop`, `print.html`/`print.js`, Test `ext-g8-export-wunschliste`). [dc-task:3698436977]
20. **A20** Notizvorlagen. Datei:Zeile —. [x] Vorlagen-Knöpfe unter der Notiz auf der Unterkunftsseite (`content-listing.js`, Test `ext-i1-notizvorlagen`). [dc-task:2797513354]
21. **A21** Wunschliste-Herz lesen und `/wishlists/<id>` unterstützen. Datei:Zeile —. [x] schon auf main (`heartOf` in `parse.js`, `/wishlists/<id>` in `content-common.js`, Test `ext-g8-export-wunschliste`). [dc-task:1019435525]
22. **A22** Top-3-Karten auf der Airbnb-Seite hervorheben und per Klick dorthin scrollen. Datei:Zeile —. [x] schon auf main (Rahmen um die Top-Karten, 📍-Knopf mit `showOnPage` in `content-search.js`, Test `ext-f5-panel`). [dc-task:3731224529]
23. **A23** „Schon angesehen“-Marker und Filter. Datei:Zeile —. [x] Marker 👁 war schon auf main; Filter „nur neue“ ergänzt (`content-search.js`, Test `ext-i2-nur-neue`). [dc-task:3617479861]
24. **A24** Bei Grenzlage „zwischen Gràcia (82) und Eixample (64)“ anzeigen. Datei:Zeile —. [x] beide Viertel mit Wert bei Grenzlage (`border` in `rank.js`, Suchpanel und Unterkunftsseite, Test `ext-i3-grenzlage`). [dc-task:0900308365]
25. **A25** „Platz 4 von 38“ auf der Unterkunftsseite. Datei:Zeile —. [x] schon auf main (`room.place` in `content-listing.js`, Test `ext-g5-platz`). [dc-task:0015976548]
26. **A26** Hinweis „aus 6 von 212 Bewertungen“. Datei:Zeile —. [x] schon auf main („Aus den Bewertungen (6 gelesen von 212)“, `room.fromReviewsReadOf`, Test `r8-popup-common`). [dc-task:2159136855]
27. **A27** Hinweise für FR, ES, IT, NL, PL. HINTS gibt es nur für DE und EN, obwohl 24 Domains unterstützt werden. Datei:Zeile —. [x] schon auf main (FR, ES, IT, NL, PL in `extension/hints.js`, Test `r9-hints-i18n`). [dc-task:2592990302]
28. **A28** JSON-LD `containsPlace` für Betten und Ausstattung nutzen. Datei:Zeile —. Status: PR (`containsPlace` füllt Betten, Schlafzimmer, Bäder, Gäste und Ausstattung nur dort, wo die Seite selbst nichts hergibt; ungeprüft live, ob Airbnb das Feld liefert). [dc-task:0281756136]
29. **A29** Parser-Rückfälle gegen Airbnb-DOM-Änderungen: `a[href*="/rooms/"]`, Titel aus den ersten Zeilen, `application/json`-Skripte. Datei:Zeile —. [x] schon auf main (`ROOM_LINKS`, `kindFallback`, `application/json`-Rückfall in `extension/parse.js`, Test `parse-fallback`). [dc-task:2102394348]

## B. Neue Features Web-App und Daten

1. **B1** Viertel als Polygone statt Kreise. Datei:Zeile —. [rejected: braucht Grenzflächen. Die Stadtdaten speichern je Zeile nur einen Mittelpunkt (`out center` in `overpassQuery`), Zählung und Wertung laufen über den Umkreis, und viele OSM-Viertel sind reine Punkte ohne Fläche. Polygone hießen neue Abfrage mit Geometrie, deutlich größere Daten und zwei Darstellungen nebeneinander (vgl. 991 in IDEEN-runde4).] [dc-task:3645497832]
2. **B2** Einbettbares Widget für Reiseblogs. Datei:Zeile —. Status: PR (`/widget?c=…&a=…`, nur vorab geladene Städte) [dc-task:2308533021]
3. **B3** Sensitivitätsanzeige „bleibt vorn, solange Party ≥ 0,4“. Datei:Zeile —. [x] schon auf main (`sensitivity`/`sensitivityText` in `web/scoring.js`, Zeile an Platz 1, Test `r10-viertel-features`). [dc-task:0550819234] [dc-task:3925162575]
4. **B4** Konfidenz je Viertel aus der Datendichte. Datei:Zeile —. [x] schon auf main (`confidence` in `web/scoring.js`, „Datenlage“ je Viertel, Test `r10-viertel-features`). [dc-task:2809005202]
5. **B5** Gehzeit-Näherung mit Faktor 1,3 und Warnung bei Flüssen und Bahntrassen. Datei:Zeile —. [x] schon auf main (`walkMin` mit Faktor 1,3; an jeder Karte der Hinweis „Flüsse und Bahntrassen nicht berücksichtigt“, Test `r10-viertel-features`). Eine Warnung je Strecke wird nicht gebaut: die Stadtdaten kennen keine Fluss- und Gleisverläufe. [dc-task:1246519097]
6. **B6** Share-Karte als Bild je Viertel. Datei:Zeile —. [x] schon auf main („Bild für den Gruppenchat“ je Viertel: `shareCardData` und `cardImage`, Test `r10-viertel-features`). [dc-task:2973149519]
7. **B7** Eigener Ruhe-Typ mit Lärmproxy (highway primary/trunk, railway, Bars bis 300 m). Datei:Zeile —. Status: PR (Typ „Ruhig“ gab es schon; neu zählen Bars und Clubs bis 300 m im Lärmproxy). Straßen und Gleise zählen über die auf main vorbereitete Spalte `noise`, die erst nach der nächsten Datenauffrischung gefüllt ist. [dc-task:2695311617]
8. **B8** Offline-App per Service Worker mit den 10 Datendateien und `manifest.webmanifest`. Datei:Zeile —. [x] schon auf main (`web/sw.js` legt alle Dateien aus `data/index.json` offline ab, `web/manifest.webmanifest`, Test `pwa`). [dc-task:2244849523]
9. [x] **B9** Stadt-Steckbrief als erzählender Absatz aus den Zahlen. Datei:Zeile —. Schon auf main: Abschnitt „Stadt im Überblick“ der Stadtseiten (`steckbrief()` in `scripts/build-city-pages.mjs`), DE und EN. [dc-task:2321672709]
10. [x] **B10** Daten-Transparenz je Stadt: Quelle, Abrufdatum, verworfene Zeilen. Datei:Zeile —. Status: PR – Tabelle je Stadtseite (DE/EN) mit Quelle, Abrufdatum, Zeilen, entfernten Dubletten; verworfene Zeilen hält `prefetch-cities.mjs` ab dem nächsten Abruf fest, bei den vorhandenen Dateien steht „nicht festgehalten“. [dc-task:0576295437]
11. [x] **B11** „Fehlt ein Viertel?“-Knopf mit Link zum OSM-Editor. Datei:Zeile —. Schon auf main: Knopf „Fehlt ein Viertel?“ im Viertel-Finder (`osmEditUrl` in `web/scoring.js`, `web/app-extra.js`). [dc-task:0706191413]
12. [x] **B12** Inside-Airbnb-Preisdaten für echte €/€€/€€€-Stufen. Datei:Zeile —. Status: PR – `scripts/airbnb-prices.mjs` rechnet aus `listings.csv` die Mediane je Viertel nach `web/price-data.js`, `web/prices.js` ersetzt damit die Schätzung. Die Datei ist noch leer: insideairbnb.com war aus der Cloud-Sitzung gesperrt. [dc-task:0248093911]
13. [x] **B13** Supermärkte, Apotheken und Bushaltestellen als Kategorien. Datei:Zeile —. Supermärkte und Apotheken stehen schon auf main: Kategorie „Alltag“ (R6-282). Bushaltestellen [rejected: liegen in Städten fast überall in Gehweite und trennen Viertel kaum (Einschätzung, nicht gemessen), machen Abfrage und Städtedaten aber deutlich größer] [dc-task:0649900874]
14. [x] **B14** Kirchen, Burgen und Paläste für Sightseeing (`place_of_worship`). Datei:Zeile —. Status: PR (Burgen zählten schon, neu Paläste sowie Gotteshäuser mit Wikidata-Eintrag; vorab geladene Städte erst nach dem nächsten Datenabruf). [dc-task:2329778509]
15. **B15** Zusatzviertel-Datei `scripts/areas-extra.json`. Datei:Zeile —. [x] schon auf main (`scripts/areas-extra.json` mit `add`, `drop`, `maxKm`; wirkt in `prefetch-cities.mjs` und `--reprocess`, Test `r10-areas-extra`). [dc-task:2692897686]

## C. Neue Städte

1. **C1** Neue Städte: Brüssel, Antwerpen, Zürich, Salzburg, Warschau, Bratislava, Ljubljana, Zagreb, Tallinn, Riga, Helsinki, Palma, Málaga, Nizza, Bologna, Dubrovnik/Split, Marrakesch. Datei:Zeile —. Status: PR – Brüssel, Antwerpen, Zürich, Salzburg, Warschau, Palma, Málaga und Bologna liegen schon in `web/data/`. Ljubljana, Zagreb, Tallinn, Riga, Helsinki und Nizza standen schon auf der Wunschliste (`scripts/target-cities.json`); Bratislava, Dubrovnik, Split und Marrakesch sind neu vorgemerkt. Die Daten dieser zehn holt der nächtliche Abruf. [dc-task:1138445677]
2. **C2** Hinweis zum Budget: Das Brotli-Budget liegt bei 1843 von 2500 KB. Es reicht für etwa 3 Städte. Danach ist R7-414 (Datenreduktion) nötig. Datei:Zeile —. [rejected: Zahl überholt. Das Budget liegt seit IDEEN 436 bei 7 000 000 Bytes (`scripts/check-data.mjs`), die 18 Städte belegen etwa 1,7 MB. Die Datenreduktion ist deshalb keine Voraussetzung für weitere Städte; reicht das Budget nicht, schreibt `prefetch-cities.mjs` die Datei nicht.] [dc-task:4010876845]

## D. Datenqualität

1. **D1** [BUG] Barcelona Eixample hat 5 Namen. Datei:Zeile —. [x] Der Bezirkseintrag „l'Eixample“ zählt nicht mehr, die Teilviertel bleiben. Status: PR [dc-task:1940920624]
2. **D2** [BUG] Barcelona Poblenou hat 5 Namen. Datei:Zeile —. [rejected: die fünf „Poblenou“-Namen sind eigene amtliche Viertel, keine Dubletten; geprüft in PR #296] [dc-task:1374075930]
3. **D3** [BUG] Paris mischt Arrondissements, Quartiers und Vororte. Datei:Zeile —. [x] Status: PR #296 (Arrondissements zählen nicht mehr als Viertel; Vororte fallen schon über maxKm weg). [dc-task:1235032224]
4. **D4** [BUG] Paris: Quartier Latin und Canal Saint-Martin fehlen. Datei:Zeile —. [x] Schon auf main: „Quartier latin“ (OSM) und „Canal Saint-Martin“ (scripts/areas-extra.json) stehen in web/data/paris.json. [dc-task:1482380281]
5. **D5** [BUG] Lissabon: Mikro-Freguesias. Datei:Zeile —. [x] 15 kleine alte Gemeinden (São Nicolau, Mártires, Sacramento u. a.) zählen nicht mehr als Viertel; Baixa, Chiado, Alfama, Mouraria bleiben. Status: PR [dc-task:1296767805]
6. **D6** [BUG] Lissabon: Príncipe Real, Belém und Alcântara fehlen. Datei:Zeile —. [x] Schon auf main: alle drei stehen über scripts/areas-extra.json in web/data/lissabon.json. [dc-task:1977752642]
7. **D7** [BUG] Budapest: 155 von 260 Vierteln sind `suburb`. Datei:Zeile —. [x] Status: PR #296 (Außenbezirke über 6 km und „Buda“/„Pest“ zählen nicht mehr; `suburb` ist in Budapest die amtliche Ebene und bleibt). [dc-task:4259963785]
8. **D8** [BUG] Budapest: Lakótelep-Siedlungen als Viertel. Datei:Zeile —. [x] Namen mit „lakótelep“, „lakópark“ und „lakókert“ zählen nicht mehr als Viertel (neu: `match` in scripts/areas-extra.json). Status: PR [dc-task:1581814617]
9. **D9** [BUG] Budapest: „Pest“ als ganze Ostseite. Datei:Zeile —. [x] Status: PR #296 (mit D7 erledigt: „Pest“ und „Buda“ sind kein Viertel mehr). [dc-task:1589569077]
10. **D10** [BUG] Amsterdam: Gebäudenamen als Viertel (Verdi, Gershwin, Mahler u. a.). Datei:Zeile —. [x] Zuidas-Gebäudenamen (Verdi, Gershwin, Mahler u. a.) und Studentenwohnanlagen zählen nicht mehr als Viertel. Status: PR [dc-task:0286514478]
11. **D11** [BUG] Wien: historische Mikro-Viertel. Datei:Zeile —. [x] Vorstädte, Siedlungen und Höfe zählen nicht mehr als Viertel (`drop` in `areas-extra.json`, 226 → 92 Viertelzeilen), gebräuchliche Grätzel bleiben. Status: PR [dc-task:3934259721]
12. **D12** [BUG] Rom: 149 Viertel inklusive Vororte. Datei:Zeile —. [x] Vororte über 6 km zählen nicht mehr (`maxKm` in `areas-extra.json`, 145 → 70 Viertelnamen). Status: PR [dc-task:1738343392]
13. **D13** [BUG] Rom: Rioni-Ebene fehlt. Datei:Zeile —. [x] schon erledigt: alle 22 Rioni stehen in `web/data/rom.json` (Test `r10-areas-extra`). [dc-task:2596102428]
14. **D14** [BUG] Amsterdam: 10.146 von 10.222 Gärten sind unbenannt. Datei:Zeile —. [x] Amsterdam ohne unbenannte Gärten (`reduce` in `areas-extra.json`, 18064 → 7918 Zeilen). Status: PR [dc-task:0121245057]
15. **D15** [BUG] Spielplätze sind überwiegend unbenannte Teilflächen. Datei:Zeile —. [x] Namenlose Spielplatz-Teilflächen im Umkreis von 50 m zählen einmal (`dedupePois`). Status: PR [dc-task:2592982750]
16. **D16** [BUG] Generische Namen wie „Gartenstadt“, „Centre-Ville“, „Bellevue“. Datei:Zeile —. [rejected: in den 18 Städtedateien gibt es weder „Centre-Ville“ noch „Bellevue“, „Gartenstadt“ (Berlin) ist der echte OSM-Name; die Airbnb-Links suchen über den Kartenausschnitt, nicht über den Namen] [dc-task:0079171045]
17. **D17** [BUG] Namen nur in der Ortssprache. Datei:Zeile —. in Arbeit (PR folgt)

## E. Sicherheit und Datenschutz

1. **E1** CSP mit `unsafe-inline` durch eine Hash-basierte CSP ersetzen, per Build-Skript erzeugt. Datei:Zeile —. [x] `style-src 'self'` ohne `unsafe-inline`: die Inline-Stile liegen jetzt in `site.css` und `404.css`, ein Hash-Skript ist dafür nicht nötig. Status: PR [dc-task:2288453217]
2. **E2** [BUG] Markdown-Export-Injection im Gruppenchat. Datei:Zeile —. [x] Der Gruppenchat-Export des Plugins maskiert Markdown schon; neu maskiert auch die Markdown-Tabelle der Web-App Namen und Stadt, Notizen bleiben einzeilig. Status: PR [dc-task:2246192312]
3. **E3** [BUG] Export „ohne Notizen“ gibt `hostId`, `priceHistory` und `booked` weiter. Datei:Zeile —. [x] schon auf main (`sanitizeListings` entfernt alle drei, Test `r8-popup-common` „Teilen-Export“). [dc-task:2477200686]
4. **E4** [BUG] Teilen-Link mit Namen in der Adresszeile. Datei:Zeile —. [x] „Teilen“ schreibt den Link nicht mehr in die Adresszeile. Status: PR [dc-task:3730580489]
5. **E5** [BUG] Manifest ohne Ausschluss für `/login`, `/signup`, `/account*`, `/reservation*`, `/trips*`. Datei:Zeile —. [x] schon auf main (`exclude_matches` in `manifest.json` deckt alle genannten Pfade, Test `ext-g9-manifest`). [dc-task:3320605752]
6. **E6** [BUG] Hinweis „Agentur oder Fake?“ unterstellt Betrug. Datei:Zeile —. [x] schon auf main: die Meldung heißt neutral „Neues Gastgeber-Konto mit n Unterkünften (… Bewertungen und Identität genau prüfen)“ (`extras.host.newMany`), ohne „Agentur oder Fake“. [dc-task:3719411658]
7. **E7** Tag-Release außerhalb von `main`. Datei:Zeile —. [x] schon auf main (`release.yml`, Schritt „Tag-Commit liegt in origin/main“). [dc-task:1512240206]

## F. Tests und CI

1. **F1** Playwright-Smoke mit CSP-Prüfung und axe-core. Datei:Zeile —. [x] schon auf main (`.github/scripts/e2e-smoke.mjs` mit CSP-Prüfung und axe-core, Job `e2e` in `ci.yml`, noch nicht blockierend). [dc-task:3240764341]
2. **F2** Snapshot-Test „Ruhe-Platz-1 ist nicht das lauteste Viertel“. Datei:Zeile —. [x] neu: Test `r8-f2-ruhe-platz1` prüft auf allen Städtedateien, dass „Ruhigste Lage“ nicht mit einem lauten Viertel beginnt (höchstens Median an Bars und Clubs). Status: PR [dc-task:2142290972]
3. **F3** Datenplausibilität in `check-data`. Datei:Zeile —. [x] schon auf main (`scripts/check-data.mjs`: unbenannte Gärten und Spielplätze, dünne Viertel, Namensdubletten). [dc-task:2868609884]

## Meine Top 15 (optionale Reihenfolge)

1. D1 bis D3 und D7 (Stadtdaten mit falschen Namen und Zuordnungen) [x] D1, D3, D7 gebaut, D2 verworfen (siehe Abschnitt D). Status: PR [dc-task:1940920624]
2. E2 und E3 (Injection und Datenabfluss) [x] schon in PR #276 (E2) und auf main (E3), kein eigener Code. [dc-task:4266374048]
3. E4 (Namen im Teilen-Link) [x] schon in PR #276, kein eigener Code. [dc-task:3245833748]
4. A4 (Erinnerung vor Ablauf der Stornierung) [x] schon auf main (siehe A4 oben), nur der veraltete Test lädt jetzt `retention.js`. [dc-task:2976641752]
5. A2 („Seit deinem letzten Besuch“) [x] schon auf main (siehe A2 oben: `sinceLastVisit` in `extras.js` für neue, günstigere und verschwundene Treffer, Zeile im Panel und an den Plaketten, Test `ext-f3-since`), kein eigener Code. [dc-task:3981294175]
6. A9 (Entfernung und Top-POI im Panel) [x] schon auf main (siehe A9 oben: `areaLines` in `content-common.js`, Test `ext-a9-viertel-poi`), kein eigener Code. [dc-task:1432867470]
7. A29 (Parser-Rückfälle gegen DOM-Änderungen) [x] schon auf main (siehe A29 oben: `ROOM_LINKS`, `kindFallback`, JSON-Rückfall in `parse.js`, Test `parse-fallback`), kein eigener Code. [dc-task:3129893215]
8. A27 (Hinweise für weitere Sprachen) [x] schon auf main (siehe A27 oben: FR, ES, IT, NL, PL in `extension/hints.js`, Test `r9-hints-i18n`), kein eigener Code. [dc-task:4286598087]
9. B8 (Offline-App) [x] schon auf main (siehe B8 oben: `web/sw.js`, `web/manifest.webmanifest`, Test `pwa`), kein eigener Code. [dc-task:2953894668]
10. B4 (Konfidenz je Viertel) [x] schon auf main (siehe B4 oben: `confidence` in `web/scoring.js`, Test `r10-viertel-features`), kein eigener Code. [dc-task:3175017272]
11. C1 (neue Städte, mit Hinweis aus C2) [x] Status: PR #390 (Städte geladen oder vorgemerkt, C2 dort als überholt verworfen; fehlende Daten holt nach dem Merge der nächtliche Abruf), kein eigener Code. [dc-task:3919387494]
12. E5 (Manifest-Ausschluss) [x] war bis auf `/account?…` schon auf main (siehe E5 oben); diese Lücke ist mit `https://*/account?*` geschlossen, Test `ext-g9-manifest`. [dc-task:1371380635]
13. F1 (Playwright-Smoke mit CSP) [x] schon auf main (siehe F1 oben: `.github/scripts/e2e-smoke.mjs`, Job `e2e` in `ci.yml`; Lauf lokal grün), kein eigener Code. [dc-task:2120330822]
14. A5 (Tags je Unterkunft) [x] schon auf main (siehe A5 oben: `cleanTags` in `extension/import.js`, Test `ext-f6-tags`), kein eigener Code. [dc-task:1024094609]
15. B3 (Sensitivitätsanzeige)

## Hinweis zur Zuordnung „in Arbeit“

Die Zuordnung leitet sich aus den Bereichen der parallelen Sessions ab (Core/Domain, extras.js, parse/rank/hints, Popup/Speicher, Web-App, Stadtseiten, Infra/CI, Landingpage). Ich habe die Bereiche auf die Punkte abgebildet, ohne die Code-Änderungen der Sessions zu sehen. Die Einordnung kann bei den Sessions abweichen.
