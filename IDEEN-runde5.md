# Runde 5: Durchsicht des ganzen Repos (Web-App, Plugin, Tests/CI/Doku)

Stand: 10.11.2026, Basis `origin/main` (7e1a760). Drei Lesedurchgänge: `web/` + `scripts/`, `extension/` + `shared/`, `tests/` + `.github/` + Doku. Abgleich mit `IDEEN.md` und `IDEEN-runde4-viertel-finder.md` nur über Überschriften und Stichwortsuche, einzelne Dubletten sind möglich.

Nummern tragen den Präfix `R5-`, damit sie nicht mit den alten Nummern kollidieren.
Legende: 🔴 Fehler im Code gelesen · 🟠 Verbesserung · 🟢 neues Feature · 🔒 Sicherheit/Datenschutz · ♿ Zugänglichkeit.
**Nichts davon wurde gegen die echte Airbnb-Seite oder im Browser ausgeführt.** Stellen zu Airbnb-Selektoren, Labels und Domains sind aus dem Code abgeleitet. Fünf Punkte (R5-1, R5-2, R5-8, R5-26, R5-41) wurden zusätzlich per grep bestätigt.

Dateipfade: `ext/` = `extension/`.

---

## A. Sicherheit und Datenschutz 🔒

- [x] R5-1 🔒 `web/app.js:674,680,685,699`: `bindTooltip` bekommt OSM-Namen als HTML-String. Ein Name wie `<img onerror=…>` läuft, weil die CSP `unsafe-inline` erlaubt. Namen escapen oder als DOM-Text setzen. [dc-task:2248470722] Erledigt: alle bindTooltip-Aufrufe in web/app.js nutzen escapeHtml.
- [x] R5-2 🔒 `ext/popup.js:13`: `safeUrl` mit `[a-z.]+` lässt `https://www.airbnb.evil.com/rooms/1` zu. Gegen `AIRBNB_DOMAINS` aus `core.js` prüfen. [dc-task:2096332776] Erledigt: extension/popup.js prüft den Host exakt gegen AIRBNB_DOMAINS.
- [x] R5-3 🔒 `ext/popup.js:38,91-92`: Importierte `image`-URLs werden ungeprüft als `<img src>` gesetzt (Tracking-Pixel per Importdatei). Nur Airbnb-CDN zulassen, Typen und Längen prüfen. [dc-task:0954671910] Erledigt: isCdnImage (nur muscache.com) in import.js und popup.js.
- R5-4 ✅ (schon umgesetzt: `esc` in `extension/popup.js` setzt `'` vor `=+-@` und Tab/CR, BOM ist da) 🔒 `ext/popup.js:81-85`: CSV-Export ohne Schutz vor Formeln. Titel und Notizen, die mit `=`, `+`, `-`, `@` beginnen, bekommen ein `'` davor. UTF-8-BOM für Umlaute.
- R5-5 ✅ (schon umgesetzt über „Text ändern“: Popup-Text und `PRIVACY.md` nennen die Bilder vom Airbnb-CDN, ohne Referrer; Importe nur Airbnb-Bild-Adressen) 🔒 `ext/popup.js:38`: Das Popup lädt Bilder vom Airbnb-CDN. Das widerspricht `PRIVACY.md` („keine eigenen Anfragen an Airbnb“) und dem Popup-Text. Miniaturen beim Besuch lokal ablegen, oder Text ändern.
- R5-6 ✅ (schon umgesetzt: `clean()` in `extension/bridge.js` mit Positivliste, Längen und Zahlenbereichen) 🔒 `ext/bridge.js:6-7`: Die Bridge kopiert `sm_trip` komplett, auch Namen der Mitreisenden, ohne Schema- oder Größenprüfung. Felder whitelisten, Längen begrenzen, Zahlen prüfen.
- R5-7 ✅ (schon umgesetzt: `"incognito": "not_allowed"` in `extension/manifest.json`, die Erweiterung läuft nicht im Inkognito-Fenster) 🔒 `ext/manifest.json`: kein `incognito`-Eintrag. Im Inkognito-Fenster entsteht trotzdem ein Besuchsverlauf. Dort nichts speichern.
- R5-8 ✅ (schon umgesetzt: kein `unsafe-inline` in `script-src`, Skripte ausgelagert; `upgrade-insecure-requests`, `frame-src 'none'`, `worker-src`, `manifest-src` und COOP stehen in `web/vercel.json`; `style-src 'unsafe-inline'` bleibt, siehe R6-234) 🔒 `web/vercel.json:12`: `script-src 'unsafe-inline'` wegen zwei Inline-Skripten in `app.html`. Auslagern, dann streichen. Dazu `upgrade-insecure-requests`, `frame-src 'none'`, `worker-src`, `manifest-src`, `Cross-Origin-Opener-Policy`.
- R5-9 ✅ (Status: PR, Text nennt die vorab geladenen Städte, derzeit 18) 🔒 `web/datenschutz.html`, `PRIVACY.md`: „Vorab geladene Städte: noch nicht aktiv“ stimmt nicht mehr, `web/data/` hat 10 Städte. Für diese Städte entfallen Nominatim und Overpass.
- R5-10 ✅ (schon umgesetzt: Footer von `web/app.html` und `web/en/app.html` führt Impressum und Datenschutz auf `/impressum` und `/datenschutz`) 🔒 `web/app.html`: Footer der App ohne Datenschutz- und Impressum-Link, obwohl die App Dienste Dritter anfragt. Der Datenschutz-Link zeigt auf `PRIVACY.md` bei GitHub statt auf `/datenschutz`.
- R5-11 ✅ (Status: PR, Karte lädt Kacheln erst nach Klick auf „Kartenbild von OpenStreetMap laden“) 🔒 `web/app.js:630`: OSM-Kacheln laden bei der ersten Suche, die IP geht an die OSM-Stiftung. Karte erst nach Klick laden.
- R5-12 ✅ (schon umgesetzt: `PRIVACY.md` nennt `lastSearch`, `filters`, `quick`, `settings`, `min:*`, und die Pool-Frist beginnt bei jeder neu gesammelten Seite von vorn) 🔒 `PRIVACY.md`: Es fehlen `lastSearch` (volle Such-URL), `quick`, `filters`, `settings`, `min:*` in der Liste der gespeicherten Felder. Die Pool-Frist „bis 2 Stunden“ stimmt nicht, `at` wird bei jedem Merge erneuert (`ext/pool.js:27,38`).
- R5-13 ✅ (Status: PR, Knopf „Alle lokalen Daten löschen“ in `web/app.html`) [dc-task:4234433657] 🔒 `web/app.html`: Es gibt keinen Knopf „Alle lokalen Daten löschen“ (das Plugin hat einen). Im localStorage stehen Namen Dritter (`sm_people`, `sm_groups`, `sm_trip`).
- R5-14 ✅ (Status: PR, Option „Nur Initialen teilen“) [dc-task:2006525453] 🔒 `web/app.js:713-717`: Teilen-Link enthält Klarnamen. Option „nur Initialen“.
- R5-15 ✅ (Status: PR, `sm_trip` wird nach dem Abreisetag gelöscht; wird ohnehin nur mit Plugin gespeichert) [dc-task:2423797762] 🔒 `sm_trip` läuft nie ab. Nach dem Abreisedatum löschen.
- R5-16 ✅ (Status: PR, Option „Verlauf automatisch löschen“ nach 6/12 Monaten, Standard aus, `extension/retention.js`) [dc-task:1143779555] 🔒 Automatische Löschfrist für den Plugin-Verlauf (z. B. 6 oder 12 Monate nach `lastSeen`, 👍 ausgenommen).
- R5-17 ✅ (schon umgesetzt: `exportJson` im Popup und in den Optionen nimmt Notizen, Namen und Reise nur auf Wunsch mit, `sanitizeListings`/`sanitizeTrip`) [dc-task:0940559974] 🔒 `ext/popup.js:80`: JSON-Export enthält Notizen und die Reise samt Namen. Export-Dialog „ohne Namen/ohne Notizen“.
- R5-18 ✅ (schon umgesetzt: `web/.well-known/security.txt`, Header in `web/vercel.json`) [dc-task:2103778111] 🔒 `/.well-known/security.txt` fehlt trotz `SECURITY.md`.
- R5-19 ✅ (schon umgesetzt: `exclude_matches` für `/book/*`, `/account-settings/*`, `/hosting/*`, `/messaging/*` in `extension/manifest.json`) [dc-task:0530778311] 🔒 `ext/manifest.json`: `exclude_matches` für `/book/*`, `/account-settings/*`, `/hosting/*`, `/messaging/*`. Alle 8 Skripte laufen heute auf jeder Airbnb-Seite.
- R5-20 [rejected: braucht eine echte Kontaktadresse und verantwortliche Stelle vom Betreiber; `PRIVACY.md` sagt offen, dass nichts erfunden wird] [dc-task:1398398033] 🔒 `PRIVACY.md:29`: offenes „TODO Nutzer“ (E-Mail, verantwortliche Stelle). Der Store verlangt eine Kontaktadresse.
- R5-21 ✅ (Status: PR, Build und Release-Workflow schrieben `.sha256` und Provenance schon; neu: Link „SHA-256“ neben dem Download auf der Startseite) [dc-task:1847785414] 🔒 Die ZIP-Datei trägt keine Prüfsumme auf der Seite. SHA-256 neben dem Download und im Build mitschreiben, dazu Provenance-Attestierung im Release.
- R5-22 ✅ (schon umgesetzt: `REPORT_URL` in `extension/content-common.js` schreibt `Pschmetzer` wie PRIVACY und STORE) [dc-task:2468341501] 🔒 `ext/content-common.js:11` schreibt `pschmetzer`, PRIVACY und STORE schreiben `Pschmetzer`. Vereinheitlichen.

## B. Fehler: Web-App 🔴

- R5-23 ✅ (schon umgesetzt: `arr()` prüft `Array.isArray` und kappt auf 30, `cleanWishes` prüft ebenso) [dc-task:0058003786] 🔴 `web/app.js:15,202,413`: `store.get` prüft nicht auf Array. Steht in `sm_people` oder `sm_groups` ein Objekt, wirft `.map` beim Start und die App ist tot. Ohne Obergrenze friert eine manipulierte Liste mit 500 Personen die App ein. `Array.isArray` und `slice(0,30)`.
- R5-24 ✅ (schon umgesetzt: `keepOwnGroup` sichert die eigene Gruppe als „Vorherige Gruppe“, `offerUndo(…, true)` bietet Rückgängig für Gruppe, Wünsche und Formular) [dc-task:3776777240] 🔴 `web/app.js:735,752`: Öffnen eines Teilen-Links überschreibt per `save()` sofort Gruppe, Wünsche und Formular des Empfängers. Erst beim Suchen speichern oder Undo anbieten.
- R5-25 ✅ (schon umgesetzt: `clearResults` entfernt Kreise, Pins und POI-Punkte, sobald `ranked` leer ist) [dc-task:1183559692] 🔴 `web/app.js:447-453`: Bei leerer Ergebnisliste bleiben Kreise, Pins und POI-Punkte der letzten Rechnung auf der Karte.
- R5-26 ✅ (schon umgesetzt: `web/data/rom.json` liegt im Index; `prefetch-cities.mjs` setzt bei Fehlern `process.exitCode = 1`) [dc-task:1277295691] 🔴 `web/data/`: `rom.json` fehlt, obwohl Rom als Chip (`app.js:11`) und im Prefetch-`DEFAULT` steht. `scripts/prefetch-cities.mjs:59` meldet Fehler nur per `console.error`, Exit-Code bleibt 0. Rom lädt deshalb live bis zu 2 Minuten.
- R5-27 ✅ (schon umgesetzt: die JSON-Dateien tragen `center`, `StayMatch.fromFile` nimmt es als `geo.lat/lon`, nur ohne gültiges Zentrum die Mitte der Box) [dc-task:3085087878] 🔴 `web/app.js:352`: Bei vorab geladenen Städten ist `geo.lat/lon` die Mitte der Bounding-Box, nicht das Nominatim-Zentrum. Zentrumsabstand, „Nah am Zentrum“ und Preislage sind verschoben. `lat/lon` in die JSON schreiben.
- R5-28 🔴 `web/app.js:289`: Der Index-Treffer verlangt exakt `normCity`. „Barcelona, Spanien“ oder doppelte Leerzeichen laufen live statt aus `data/`. [dc-task:0829766976] Status: PR. Der Index-Treffer lief schon über `cityKeys` (Landeszusatz); jetzt zusätzlich mit zusammengezogenen Leerzeichen.
- R5-29 🔴 `web/app.js:229,405`: Die Auswahl „Paris, Texas“ aus `showChoices` landet nicht im Formular oder Teilen-Link, danach ist es wieder Paris, Frankreich. [dc-task:3390274947] Status: PR. Die Auswahl wird vor der Suche ins Stadtfeld geschrieben (Formular, Teilen-Link).
- R5-30 🔴 `web/app.js:266,301`: `cacheSet` speichert geparste Objekte statt des CSV-Texts, das 5-MB-Limit ist schnell voll. Rohtext cachen. Alter Cache (>24 h) wird auch bei Serverausfall ignoriert. Besser: alte Daten mit Hinweis zeigen. [dc-task:3482935999] Status: PR. Der Cache speichert schon kompakte Arrays statt Objekten (Rohtext nicht nötig); neu: älterer Stand bis 30 Tage als Rückfall bei Serverausfall, mit Hinweis.
- R5-31 🔴 `web/app.js:441`: Der Diversitätsfilter wirkt auch bei „Nur Favoriten“, zwei benachbarte Favoriten werden zu einem. „Mehr anzeigen“ (Zeile 461) erscheint fast immer, bringt aber oft nichts. [dc-task:2668974470] [x] Schon behoben: bei „Nur Favoriten“ entfällt der Diversitätsfilter, „Mehr anzeigen“ zählt nur, was wirklich zusätzlich erscheint (`compute`, app.js).
- R5-32 🔴 `web/scoring.js:236`: „Bester Kompromiss“ geht an `ranked[0]`, also auch bei Sortierung „Nächste Bahn“ oder „Günstig“. An `byTotal[0]` binden. [dc-task:0767014712] [x] Schon behoben: `awards` vergibt „Bester Kompromiss“ an das Viertel mit dem höchsten Gesamtwert, unabhängig von der Sortierung.
- R5-33 🔴 `web/scoring.js:244`: „Kürzester Weg zur Bahn“ wird auch bei 900 m vergeben. Schwelle ≤300 m. [dc-task:2788061476] [x] Schon behoben: „Kürzester Weg zur Bahn“ nur bei ≤ 300 m (`awards`, scoring.js).
- R5-34 🔴 `web/scoring.js:204`: „Gut für die meisten“ erscheint bei 2 Personen, auch wenn eine unter 60 liegt. [dc-task:3587813763] [x] Schon behoben: „Gut für die meisten“ nur noch bei mehr als 2 Personen (`summary`, scoring.js).
- R5-35 🔴 `web/scoring.js:54`: In `compareAreas` bekommt die höhere Zahl ein ✓, auch bei negativem Gewicht (mehr Bars für eine Chill-Gruppe ist kein Sieg). [dc-task:2067675644] [x] Schon behoben: `compareAreas` dreht den Sieg bei negativer Gewichtssumme (`sign`).
- R5-36 🔴 `web/scoring.js:8-19`: `custom: {}` oder `[]` gilt als wahr und ergibt lauter Nullgewichte statt Preset. [dc-task:2582568187] [x] Schon behoben: `cleanWeights` gibt für `{}`/`[]` null zurück, dann gilt das Preset (Test in viertel.test.js).
- [x] R5-37 🔴 `web/scoring.js:173`: Alle Regler auf 0 ergeben überall 100 und „Passt gut zu dir“. Hinweis „Nichts gewählt“. [dc-task:2631965341] Schon umgesetzt: `personScore` gibt ohne Wunsch und ohne Abneigung 0, `summary` sagt „Nichts gewählt“ (Tests: round4, viertel).
- [x] R5-38 🔴 `web/scoring.js:271-278`: `parseGroup`-Typwörter sind nicht am Wortanfang verankert. „Jessen“ wird Foodie, „Stadler“ Sightseeing. Bindestrich-Namen werden zerlegt („Hans-Peter“). [dc-task:0181121378] Schon umgesetzt: `TYPE_WORDS` sind auf ganze Wörter verankert (`^…$`), der Bindestrich im Namen bleibt (`parseGroup`).
- [x] R5-39 🔴 `web/app.js:71`: `new Date('YYYY-MM-DD')` ist UTC, `format` rechnet lokal. Westlich von UTC steht der Wochentag einen Tag zu früh. `timeZone:'UTC'`. [dc-task:3144776972] Schon umgesetzt: `wd` in `app.js` formatiert mit `timeZone: 'UTC'`.
- [x] R5-40 🔴 `web/app.js:80`: Liegt die neue Anreise nach der Abreise, geht die Aufenthaltsdauer verloren (Abreise = +1 Tag). Dauer erhalten. [dc-task:1535146503] Schon umgesetzt: `syncMin` setzt Abreise = Anreise + bisherige Dauer.
- [x] R5-41 🔴 `web/core.js:13`: ÖPNV zählt nur `railway=station|subway_entrance` und `public_transport=station`. `railway=tram_stop` fehlt. In Wien, Prag, Amsterdam und Budapest ist der ÖPNV-Wert deshalb zu niedrig. [dc-task:0238240811] Schon umgesetzt: `tram_stop` steht in den ÖPNV-Tags (vorab geladene Städte: R6-330).
- [x] R5-42 🔴 `web/core.js:51`: `historic` nur als Node, Burgen, Kirchen und Denkmäler als Fläche fehlen. `nwr` und `castle/memorial/ruins`. [dc-task:3004420768] Erledigt: `historic` als `nwr`, Werte monument|castle|memorial|ruins.
- [x] R5-43 🔴 `web/app.js:161,497`: `kids` und `babys` werden nur nach unten begrenzt (99 oder 1,5 gehen an Airbnb). `scoring.js:289-296`: ab 17 Erwachsenen ungültige URL. [dc-task:2298494616] Schon umgesetzt: `guests()` begrenzt Kinder auf 0–10 und Babys auf 0–5 (ganzzahlig), `airbnbUrl` deckelt auf 16 Gäste.
- [x] R5-44 🔴 `web/app.js:764`: `saveTrip` übergibt nur `name/type`, nicht `type2`, `custom`, `veto`. Plugin und Web-App bewerten dieselbe Person dann verschieden. [dc-task:1867508462] Schon umgesetzt: `tripOf` übergibt `cleanPerson(p)` mit `type2`, `custom`, `veto`.
- [x] R5-45 🔴 `web/app.js:393`: Jeder `TypeError` wird zu „Keine Verbindung zum Kartendienst“. Eine CSP-Blockade (neuer Overpass-Host) sieht aus wie ein Netzfehler. [dc-task:3916622519] Erledigt: `errorText` erkennt eine CSP-Blockade (`securitypolicyviolation`, connect-src) und nennt sie statt „Keine Verbindung“.
- [x] R5-46 🔴 `web/app.js:661`: Bei einem einzigen Ergebnis zoomt `fitBounds` bis zur Maximalstufe. `maxZoom:14`. [dc-task:3927738917] Schon umgesetzt: `renderMap` ruft `map.fitBounds(bounds.pad(0.3), { maxZoom: 14 })`.
- [x] R5-47 🔴 `web/app.js:172`: Jeder Tastendruck im Budgetfeld baut alle Karten neu, Fokus und offene Details gehen verloren. Nur die Links aktualisieren. [dc-task:2569087213] Schon umgesetzt: `refreshLinks` (300 ms verzögert) tauscht nur die Airbnb-Links und die Kopfzeile, die Karten bleiben.
- [x] R5-48 🔴 `web/app.js:332`: Der Sekundenzähler steht in der aria-live-Region und wird hundertfach vorgelesen. [dc-task:1630554500] Schon umgesetzt: `setBusy` schreibt die Sekunden nur alle 15 s in die Live-Region `#status`.
- [x] R5-49 🔴 `web/app.js:376`: Viertel-Dubletten bei Namensteilen („Eixample“ und „Dreta de l'Eixample“). Ein Ort mit `place` plus POI-Tag wird nie als POI gezählt. [dc-task:3454308071] Erledigt: `splitRows` (`shared/core.js`) führt Namensteile als ganze Wörter zusammen (kürzerer Name gewinnt, ≥ 5 Zeichen, im Umkreis `RADIUS.match`); ein Viertel mit Ort-Tag zählt zusätzlich als Ort.
- [x] R5-50 🔴 `web/app.js:212,216-220`: `prompt()` für Gruppennamen (in WebViews oft blockiert), `tplDel` ohne Rückfrage und Undo. [dc-task:0006236643] Schon umgesetzt: `prompt()` ersetzt durch das Feld `tplName`; `tplDel` fragt beim ersten Klick nach, gelöscht wird erst beim zweiten. Ein Undo für Gruppen gibt es weiter nicht (`offerUndo` sichert nur Personen); die Rückfrage genügt.
- [x] R5-51 🔴 `web/app.js:778`: Plugin-Erkennung über festes `setTimeout(800)`. Bei langsamem Laden fehlt der Hinweis. [dc-task:3808820543] Schon umgesetzt: ein `MutationObserver` auf `data-staymatch-extension` erkennt das Plugin auch spät; `setTimeout(extCheck, 800)` ist nur noch zusätzlich.
- [x] R5-52 🔴 `web/app.js:60`: Liegen die Daten im Teilen-Link in der Vergangenheit, werden sie still verworfen. Der Empfänger sieht Standarddaten ohne Hinweis. [dc-task:2874278768] Erledigt: `applyShared` setzt `sharedPast`, der Hinweis steht in der Statuszeile und zusätzlich im Rückgängig-Feld, das die Suche nicht überschreibt: „Die Reisedaten im Link lagen in der Vergangenheit, wir haben Standarddaten eingesetzt.“

## C. Bewertungslogik (Viertel-Finder) 🟠

- [rejected: Bezugswert ist das 95. Perzentil (ein Hotspot drückt in großen Städten kaum noch; bei sehr wenigen Vierteln, etwa 19, ist der Bezugswert das Maximum); die Wertung läuft im Worker vor den Filtern, Max nach Filter würde Werte je Filter ändern und das Cache-Verhalten (`scoredR`) brechen.] R5-53 🟠 `scoring.js:123-127`: `max` kommt aus allen Vierteln, auch aus gefilterten und vetoierten. Ein Hotspot drückt alle anderen. Max nach den Filtern bilden. [dc-task:3260972421]
- [x] R5-54 🟠 `scoring.js:42-45`: `VETO_LIMIT 0,5` ist relativ zum Stadtmaximum. In ruhigen Städten fällt das „lauteste“ Viertel mit 3 Bars raus. Mindestanzahl dazu. [dc-task:3580251680] Schon umgesetzt: `VETO_MIN = 30` Orte als absolute Untergrenze neben `VETO_LIMIT`.
- [x] R5-55 🟠 `scoring.js:42,158`: Gleicher 800-m-Radius für „will ich“ und „stört mich“. Für „stört“ ein kleinerer Radius (~150 m). [dc-task:2989933385] Erledigt: `RADIUS.disturb` = 200 m (bei 150 m gewann in Madrid das lauteste Viertel für Chill); `scoreAreas` rechnet `nearNorm`, `personScore`, `breakdown` und `weakness` nehmen es für negative Gewichte. Veto und Anzahl-Anzeige bleiben beim Viertelumkreis.
- [x] R5-56 🟠 `core.js:12`: `fast_food` zählt wie `restaurant`. Gewicht 0,5 oder getrennte Zählung. [dc-task:3546882246] Schon umgesetzt: `splitRows` zählt nur jeden dritten Imbiss (`FAST_FOOD_WEIGHT = 1/3`).
- [x] R5-57 🟠 `scoring.js:138`: Preislage ohne Stadtfaktor, Prag und Paris haben dieselbe €-Verteilung. Städteindex in `index.json`. [dc-task:0761228239] Erledigt, aber in `shared/core.js` (`PRICE_INDEX`) statt in `index.json`: dort muss jeder Wert ein Dateiname sein (Service Worker, Build, Städtevergleich, Datenprüfung); `annotateCentre` verschiebt die €-Stufen um (Index − 0,5) · 0,3.
- [x] R5-58 🟠 `scoring.js:146`: `isSecretTip` nutzt `best` aus allen Vierteln, `medCentre` nur aus `okAreas`. Gleiche Basis nehmen. [dc-task:2490864791] Schon gleich: `best` ist `byTotal[0]` (aus `okAreas`), `medCentre` aus `okAreas`.
- [x] R5-59 🟠 `scoring.js:219-228`: „Ohne Person X“ erst ab 3 Personen. Bei 2 Personen wäre es am aufschlussreichsten. [dc-task:1262553168] Schon umgesetzt: `whatIfWithout` und `renderWhatIf` ab 2 Personen.
- [rejected: Die Rundung der Einzelwerte ist gewollt: Anzeige, Sortierung und Gleichstand rechnen mit denselben ganzen Zahlen; Umstellen verschiebt jede Rangfolge und alle Testwerte, ohne Messbefund.] R5-60 🟠 `scoring.js:184`: Mehrfach gerundet (Einzelwerte, `avg`, Endwert). Nur die Ausgabe runden. [dc-task:1758021559]
- [rejected: Ungeprüft laut Eintrag, keine echte Verteilung zum Eichen vorhanden; Schwellen bleiben.] R5-61 🟠 `scoring.js:174`: 100 erreicht nur, wer in jeder Kategorie am Stadtmaximum liegt. Verdict-Schwellen an der echten Verteilung eichen (ungeprüft). [dc-task:0621205172]
- [x] R5-62 🟠 `app.js:428-431`: „relevant“-Filter mit Schwelle 0,5. Eine Person mit Chill 0,4 und Party 0,4 hat keine relevanten Kategorien. `typeInfo` zeigt ebenfalls nur ≥0,5. [dc-task:4106690256] Schon umgesetzt: `eligibleAreas` zählt Gewichte ab 0,3; `typeInfo` zeigt alle Gewichte.
- [x] R5-63 🟠 Datenqualität: Ampel „Daten dünn“ pro Viertel und Stadt. `thinData` existiert schon, aber nur als Text. [dc-task:1804773811] Abzeichen „Daten dünn“ je Viertel (Zeichen plus Text) und Stadthinweis ab 40 % dünner Viertel (`thinShare`).

## D. Bedienung, Design, Barrierefreiheit 🟠 ♿

- [x] R5-64 ♿ `app.html:15`: Im hellen Theme haben `--dim` (~3,3:1), `--warn` und `--good` (~2,2:1) und `--accent` (~3,9:1) zu wenig Kontrast. `color-scheme` fehlt in `app.html` (Datepicker, Selects, Scrollbars bleiben hell). [dc-task:0981993308] Erledigt: helles Theme mit `--dim #717171`, `--warn #b4560b`, `--good #008a05`, `--accent #d70466`; `color-scheme` in `app.html` gesetzt (Test `r7-kontrast`); Abzeichen „Geheimtipp“ und „Daten dünn“ nehmen im hellen Theme die Textfarbe (Kontrast über 4,5:1).
- [x] R5-65 ♿ Wichtige Infos (Geheimtipp, Platzwechsel, Preislage, Luftlinie) stehen nur im `title`. Auf Touch unsichtbar. [dc-task:0295867157] Schon umgesetzt bis auf den Teilen-Hinweis: Geheimtipp, Platzwechsel, Preislage und Luftlinie stehen als sichtbarer Text oder `.sr`-Text in der Karte; der Hinweis am Teilen-Knopf steht jetzt sichtbar (`#shareHint`, `aria-describedby`) statt im `title`.
- [x] R5-66 ♿ Fairness-Regler und Wunsch-Regler ohne Endbeschriftung und ohne sprechendes `aria-valuetext`. Checkbox „Nie“ klingt acht Mal gleich, `aria-label="Nie Party"`. [dc-task:1907628379] Fairness-Regler und Wunsch-Regler haben Endbeschriftungen („nur Schnitt“ / „nur unzufriedenste Person“, „← stört“ / „wichtig →“); `aria-valuetext` und „Nie {Kategorie} für {Name}“ waren schon da.
- [x] R5-67 ♿ Kein Skip-Link in `app.html`. Das ♥ ist unter 24×24 px (WCAG 2.5.8). Wiederholte Linktexte („Unterkünfte hier auf Airbnb ansehen“, „Auf Karte ansehen“) ohne Viertelname im `aria-label`. [dc-task:4102718169] Schon umgesetzt: zwei Skip-Links in `app.html`, `.fav` mit mindestens 28 × 28 px, `aria-label` mit Viertelname an „Auf Airbnb ansehen“ und „Auf Karte ansehen“.
- [x] R5-68 ♿ Nach dem Entfernen einer Person geht der Fokus verloren, nach der Suche bleibt er auf dem Knopf. Zusammenfassung („8 Viertel, Platz 1: X“) als Fokusziel. [dc-task:3161380920] Nach der Suche liegt der Fokus jetzt auf der Zusammenfassung (`#status`); nach dem Entfernen einer Person ging er schon auf die Nachbarzeile oder „+ Person hinzufügen“.
- [x] R5-69 ♿ Undo-Toast verschwindet nach 15 s ohne Pause bei Fokus oder Hover (WCAG 2.2.1). `#compare` meldet bei jedem Umschalten die ganze Tabelle per aria-live. [dc-task:1862321492] Schon umgesetzt: der Rückgängig-Hinweis pausiert bei Maus und Fokus (`armUndo`), `#compare` ist keine Live-Region, nur der kurze Satz in `#cmpMsg` wird gemeldet.
- [x] R5-70 ♿ `app.html:125,133`: Theme uneinheitlich (`data-theme` nicht immer gesetzt), Theme-Knopf ohne Zustand. [dc-task:4009544769] Schon umgesetzt: `theme-app.js` setzt `data-theme` immer, der Theme-Knopf trägt `aria-pressed` (`app-ui.js`).
- [x] R5-71 🟠 `app.html`: kein Canonical, keine OG/Twitter-Tags, kein `theme-color`, kein `<noscript>`. `twitter:title` weicht in `index.html` von `og:title` ab. [dc-task:2297298067] Schon umgesetzt: `app.html` und `en/app.html` haben Canonical, hreflang, OG/Twitter, `theme-color` und `<noscript>`; `twitter:title` und `og:title` stimmen in `index.html` und `en.html` überein.
- [x] R5-72 🟠 Die Landing-Eingabe (Stadt, Daten, Gäste) wird nicht an `/app` übergeben. Deeplink `?c=Lissabon&n=2`, nützt auch Stadtseiten und QR-Codes. [dc-task:0883493032] Schon umgesetzt: die Startseite hängt `?c=&i=&o=&n=&k=&b=` an die App-Links (`home-de.js`), `app.js` liest sie beim Start.
- [x] R5-73 🟠 `index.html:256-262`: Schnellstart-Formular ohne `min` bei Datumsfeldern, Abreise nicht an Anreise gekoppelt. [dc-task:1654854377] Schon umgesetzt: `home-de.js` und `home-en.js` setzen `min` auf heute und koppeln die Abreise an die Anreise.
- [x] R5-74 🟠 Karte: Mausrad fängt das Seiten-Scrollen ab, Karte nicht sticky, Kartenfilter starten alle aus, kleine Punkte ohne Legende. [dc-task:3107253097] Mausrad zoomt erst nach Klick (schon da), Legende der kleinen Punkte (`#mapLegend`, schon da); neu: Kartenfilter starten mit den Kategorien der Gruppe, die Karte klebt auf breiten, hohen Fenstern oben.
- [x] R5-75 🟠 Karten sind ~14 Zeilen hoch, 8 Karten ergeben ~110 Zeilen. Details in `<details>`, dazu Kompaktansicht als Tabelle. Teilweise: Nebenangaben (Kategorie-Balken, Zählungen, Wege, Orte in der Nähe) stehen jetzt in einem `<details>` je Karte (`cardHtml`); die Kompaktansicht als Tabelle ist nicht gebaut.
- [x] R5-76 🟠 `scroll-margin-top` fehlt, das Scrollen landet unter der 64-px-Nav. Mobile Tastatur korrigiert Städte (`spellcheck`, `autocapitalize`). Schon umgesetzt: `scroll-margin-top:80px` auf Ergebnissen und Status, Stadtfeld mit `spellcheck="false"` und `autocapitalize="words"` (`app.html`).
- [x] R5-77 🟠 Wartezeit bis 2 Minuten: Skeleton-Karten und „Server 2 von 3“ statt leerer Fläche. Schon umgesetzt: Ladeanzeige mit Fortschrittsring, Schritten, Resthinweis und Servermeldung („Server {i} antwortet langsam, frage zusätzlich Server {n} an“) statt leerer Fläche (`setBusy`).
- [x] R5-78 🟠 Sortier-`select` wird bei Namensänderung neu gebaut, der offene Dropdown schließt. Vergleich auf 2 Viertel begrenzt, der dritte Haken entfernt still den ersten. Schon umgesetzt: das Sortier-`select` wird nur bei geänderter Optionsliste neu gebaut (`dataset.sig`); fällt ein Viertel aus dem Vergleich, meldet `cmpMsg` es.

## E. Plugin: Parser, Preise, Sprachen 🔴

- [x] R5-79 🔴 `ext/parse.js:10`: `CUR` kennt `R$`, `MX$`, `¥`, `₹`, `SEK/NOK/DKK`, `lei` nicht. Auf .com.br und .mx wird `R$ 350` als `$` gelesen. Schon umgesetzt: `CUR` kennt `R$`, `MX$`, `¥`, `₹`, SEK/NOK/DKK, `lei` (`tests/r5-parser.test.js`).
- [x] R5-80 🔴 `ext/parse.js:144,117`: Bei Rabatten gewinnt der durchgestrichene Preis („896 € 702 €“). `discountedPrice`/`originalPrice` aus dem State nutzen. Schon umgesetzt: `priceOf` nimmt den späteren, niedrigeren Preis, im State gilt `discountedPrice`.
- [x] R5-81 🔴 `ext/parse.js:152`: `/verfügbar|available/` trifft auch „Nicht verfügbar“ und löst `multiUnit` falsch aus. Schon umgesetzt: `NOT_AVAIL` wird vor `MULTI_RE` entfernt.
- [x] R5-82 🔴 `ext/parse.js:14,16,42`: `TOTAL_RE`, `NIGHT_RE`, `REVIEW_WORD` ohne PT, EL, DA, FI, TR. In .com.br und .gr bleibt die Einheit geraten, Rating plus Zahl wird nicht gelesen. Schon umgesetzt: Einheiten und `REVIEW_WORD` für PT, EL, DA, FI, TR.
- [x] R5-83 🔴 `ext/parse.js:126,151`: Fehlt die Einheit im Label, gilt der Preis als Nachtpreis. Ein Gesamtpreis wird dann um den Faktor „Nächte“ falsch gewertet (`rank.js:104-113`). Plausibilitätsprüfung gegen den Median der Seite. Schon umgesetzt: Plausibilitätsprüfung gegen den Seitenmedian (`rank.js`, Test R5-83).
- [x] R5-84 🔴 `ext/parse.js:46`: „4,92 (1 234)“ (FR, NBSP) scheitert komplett, auch der Sternewert geht verloren. Fallback über das `aria-label` der Sterne. Schon umgesetzt: NBSP-Anzahl und Sterne-Fallback über `ratingFromAria`.
- R5-85 🔴 `ext/parse.js:48`: „Neu“ und „Lesefehler“ sind nicht unterscheidbar (beides `null`). `rank.js:253` warnt dann „noch keine Bewertungen“. `isNew` separat.
- R5-86 🔴 `ext/parse.js:63-71`: „1 gemeinsames Bad“, „1 Privatbad“ werden nicht erkannt. `details()` kennt nur DE/EN/FR/ES/IT, für NL, PT, PL, DA, SV, NO, FI, EL, CS bleiben Zimmer, Betten, Bäder `null`.
- R5-87 🔴 `ext/parse.js:54`: „Queensize-Bett“, „Kingsize-Bett“ (DE) nicht erkannt, Kinderbett und Couch zählen nicht als Schlafplatz. Betten und Schlafplätze sauber trennen (`rank.js:280`).
- R5-88 🔴 `ext/parse.js:88`: `localityFromTitle` liefert bei „Wohnung in Gràcia, Barcelona“ `null` (Komma bricht ab). Polnisch „w Krakowie“ passt nicht zu „Kraków“.
- R5-89 🔴 `ext/parse.js:97-105`: Fester Pfad `niobeClientData[0][1]…staysSearch`, nur `data-deferred-state-0`. Rekursive Suche nach `staysSearch` über alle `data-deferred-state-*`.
- R5-90 🔴 `ext/parse.js:115,139`: `atob` ohne Padding/Base64URL-Fix. Karten nur über `[data-testid="card-container"]`, kein Fallback über `a[href*="/rooms/"]`.
- R5-91 🔴 `ext/parse.js:216-217`: Ungültiges Datum ergibt `NaN` bei `nights`. `children`, `infants`, `pets` fehlen, der Bettenbedarf für Familien wird unterschätzt.
- R5-92 🔴 `ext/parse.js:213`: Flexible Daten und Monatsmiete werden nicht erkannt, Preise sind dann pro Monat. Preisbewertung aussetzen.
- R5-93 🔴 `ext/parse.js:213-218`: Filter der Suche (`price_max`, `min_beds`, `room_types[]`, `amenities[]`) werden nicht gelesen. `price_max` als Budget vorschlagen, `Entire home/apt` erfüllt „ganze Unterkunft“ automatisch.
- R5-94 🔴 `ext/parse.js:221` vs `ext/pool.js:7`: Zwei verschiedene Paging-Listen. Ändert sich ein solcher Parameter, wechselt der Pool-Key und die Sammlung wird zurückgesetzt. `searchKey`/`mergeSearchResults` in `parse.js` sind doppelt und ungenutzt.
- [x] R5-95 🔴 `ext/parse.js:129,153`: Badges: State liefert Rohtext, DOM deutsche Fixlabels. Auf `loggingContext.badgeType` (`GUEST_FAVORITE`, `SUPERHOST`) normalisieren. Sonst greift der Favoriten-Bonus in FR/IT/NL/PT nie (`rank.js:176,335`). [dc-task:2156278812] Schon umgesetzt: normBadge() in extension/parse.js nutzt loggingContext.badgeType und FR/IT/NL/PT-Texte (Test R5-95).
- [x] R5-96 🔴 `ext/parse.js:249,296,303`: Ruhezeit-Regex `[-–bisto]+` ist eine Zeichenklasse und frisst „ist“, „to“. Betrugs-Regex `signal\b` und `telegram` lösen bei harmlosen Sätzen aus. [dc-task:0221852013] Schon umgesetzt: Ruhezeit-Regex mit ganzen Wörtern, Messenger zählt erst mit Zahlungswörtern als Warnung (Test R5-96).
- [x] R5-97 🔴 `ext/parse.js:154`: `card.querySelector('img')?.src` kann ein Platzhalter oder Data-URI sein und landet im Speicher. [dc-task:2742944372] Schon umgesetzt: safeImage() lässt nur https-Adressen durch (Test R5-97).
- [x] R5-98 🔴 `ext/parse.js:173-177`: Ist der DOM-Preis noch nicht geladen, gewinnt der veraltete State-Preis (nach Datumswechsel falsch). Als „unsicher“ kennzeichnen. [dc-task:0805577151] Schon umgesetzt: priceStale in parseSearch(), Warnung im Ranking (Test R5-98).

## F. Plugin: Ranking 🟠

- [x] R5-99 🔴 `ext/parse.js:247-320`: `houseRules`, `amenities`, `cancellation`, `hostInfo`, `scamSignals`, `touristTax` werden von keinem Content-Skript aufgerufen. `l.reviews`, `l.reviewTexts`, `l.scamSignals` werden nirgends gesetzt. `effectiveRating`, Duplikat-Hinweis und `scamWarnings` im Ranking sind damit im Plugin wirkungslos. Größter Hebel: einmal in `roomData()` verdrahten. [dc-task:3259769574] Schon umgesetzt: content-listing.js ruft die Textparser auf, das Ranking liest sie über ctx.known. Ausnahme [rejected: l.reviews (datierte Einzelnoten) bleibt ungesetzt, Aufbau der Bewertungsblöcke ist nicht an echtem Airbnb geprüft; effectiveRating nutzt daher die Gesamtnote].
- [x] R5-100 🔴 `ext/rank.js:224`: `priceScore` prüft `l.currency` nie, ein €-Budget wird mit £, CHF, zł verglichen. Währung beim Budget speichern, bei Abweichung Preisteil aussetzen. [dc-task:0406302606] Schon umgesetzt: budgetCurrency, bei Abweichung kein Preisteil und Hinweis (Test R5-100).
- [x] R5-101 🔴 `ext/content-search.js:63`: `ctx.adults` wird nie gesetzt, `resolvePeople` (Vorrang der Airbnb-Gästezahl, Mismatch-Warnung `rank.js:300`) ist im Plugin tot. [dc-task:0194388267] Schon umgesetzt: content-search.js setzt ctx.adults aus der Airbnb-Suche (Test R5-101).
- [x] R5-102 🔴 `ext/content-common.js:28-38`: `tasteFrom` (Mittel, ohne Währung) statt des besseren `R.buildTaste` (Median je Währung) im Einsatz. [dc-task:1151829157] Schon umgesetzt: content-search.js nutzt R.buildTaste (Test R5-102).
- [x] R5-103 🔴 `ext/content-search.js:57-58`: Reise-Zuordnung über gleiches Datum reicht aus, auch bei anderer Stadt. Stadt zusätzlich vergleichen. Wird die Reise verworfen, lautlos: Warnung „Reise passt nicht“ zeigen. [dc-task:1352925782] Erledigt: tripFits() in rank.js (Lage, sonst Datum und Stadt), Hinweis „Reise passt nicht“ im Panel.
- [x] R5-104 🟠 `ext/rank.js:37`: Bayes-Prior fest `C=4.6`, `m=20`. Prior aus dem Median der Seite oder des Pools. `rank.js:39`: Skala `(bay-4.2)/0.75` drückt alle 4,7–4,95 zusammen, Perzentile der Seite nutzen. [dc-task:0880932166] Erledigt: Prior aus dem Notenmedian der Seite gab es schon; neu zählt die Lage zwischen 10. und 90. Perzentil zur Hälfte (ab 5 Noten).
- R5-105 🟠 `ext/rank.js:233`: Ohne bekannte Teile gibt es 50, Konfidenz fehlt. „Datenlage 4/6“ anzeigen und unsichere Scores abwerten.
- R5-106 🟠 `ext/rank.js:98-100,280-282`: 2 Personen und 1 Bett ergibt 0,65 und „1 Betten für 2“. Paare teilen ein Bett, dazu Singular/Plural.
- R5-107 🟠 `ext/rank.js:306,176`: Favoriten/Superhost-Bonus zählt doppelt (steckt schon in der Note).
- R5-108 🟠 `ext/rank.js:172-175,207-210`: `WHOLE_PLACE` kennt „Entire rental unit“, „Logement entier“, „Intero appartamento“ nicht.
- R5-109 🟠 `ext/rank.js:302-303`: Nur besuchte Inserate bekommen Abzüge für Warnungen, unbesuchte nicht. Überlebensverzerrung. Als getrenntes Kennzeichen zeigen.
- R5-110 🟠 `ext/rank.js:81-88`: Preise <20 % des Seitenmedians (Lesefehler) bekommen 0,8. Als unplausibel markieren.
- R5-111 🟠 `ext/rank.js:15-19,20-29,34-40`: Nächstes Viertel bis 1500 m statt Interpolation, Teilnamen-Treffer (`needle.length>=4`, „Mitte“) ohne Stadtbezug.
- R5-112 🟠 `ext/rank.js:328-337` und `ext/content-search.js:11-18`: `filterListings` und `passes` doppelt gepflegt. `compareRows` ohne Hervorhebung des Besten, ohne Bäder, ohne Link.

## G. Plugin: Robustheit, Navigation, Speicher 🟠

- R5-113 🟠 `ext/content-common.js:156-162`: MutationObserver auf `document.body` der ganzen Domain plus `setInterval` alle 1000 ms, nie gestoppt. Auf `/s/*` und `/rooms/*` beschränken, Navigation API oder `popstate` nutzen.
- R5-114 🟠 `ext/content-common.js:146`: Reines Kartenverschieben setzt `SMC.search.reset()`, das Panel flackert, Budgeteingabe geht verloren.
- R5-115 🟠 `ext/content-common.js:15-21`: Lesen-Ändern-Schreiben ohne Sperre, zwei Tabs oder Notiz plus Vote überschreiben sich. Kein `try/catch` bei `storage.local.set`: bei vollem Kontingent schlägt es lautlos fehl.
- R5-116 🟠 `ext/content-common.js:61`: `onChanged` hört nur auf `settings`. Neue Reise aus dem Viertel-Finder wirkt erst nach Neuladen.
- R5-117 🟠 `ext/content-search.js:42`: Panel-Signatur nur `href + ids`, nachgeladene Preise und Sterne ändern sie nicht. Bei jeder Mutation werden `pool`, `lastSearch`, `quick` neu geschrieben.
- R5-118 🟠 `ext/content-search.js:162-179`: `applyBadges` mit `getComputedStyle` je Karte bei jeder Mutation. Dimmen per Textabgleich `w.includes('👎')` statt `l.rank.disliked`. Plakette kann Herz und Pfeile überdecken (`right:52px`).
- R5-119 🟠 `ext/content-listing.js:11-13`: Feste Verzögerung 2000 ms und nur ein `handleRoom` pro URL. Bewertungs-Stichworte (`hints.js`) wirken deshalb fast nie.
- R5-120 🟠 `ext/content-listing.js:19-21`: Preisregex nur DE/EN und Betrag vor Währung. `@graph` in JSON-LD wird nicht aufgelöst, der Review-Selektor `[data-testid*="review"]` ist zu breit.
- R5-121 🟠 `ext/content-listing.js:45-47,66`: Preisverlauf mischt Reisedaten, „seit erstem Besuch“ ist nach `slice(-30)` nicht mehr der erste Besuch. Datum je Preis speichern, nur gleiche Daten vergleichen.
- R5-122 🟠 `ext/content-listing.js:56-64`: Nach 👍/👎 wird das Panel neu gebaut, das Notizfeld geht verloren.
- R5-123 🟠 `ext/pool.js:32-36`: Überlauf-Logik wirft nach Einfügereihenfolge statt Alter weg. `KEEP` lässt Bild und `propertyId` weg.
- R5-124 🟠 `ext/content-common.js:129-135`: Tastenkürzel `Alt+Shift+Buchstabe` kollidiert unter Windows/Linux mit dem Layoutwechsel. Über `chrome.commands` konfigurierbar machen.
- R5-125 🟠 `ext/hints.js:23-34`: Verneinung nur 30 Zeichen davor, „laut, aber nicht schlimm“ zählt als Warnung. Muster nur DE/EN, FR/ES/IT fehlen.

## H. Plugin: Popup und Store 🟠

- R5-126 🟠 `ext/popup.js:87-95`: Import überschreibt Einträge ohne Zusammenführung (`visits`, neuere Notiz gehen verloren), ignoriert `trip`, meldet „N importiert“ nicht.
- R5-127 🟠 `ext/popup.js:56-70`: Verlauf ohne Suche, Sortierung und Limit, jedes Bild lädt. „Suche wieder öffnen“ fehlt, obwohl `lastSearch.url` gespeichert wird. Warnbadge für veraltete Preise (>24 h).
- R5-128 🟠 `ext/popup.js:115-118`: „Alles löschen“ leert auch Einstellungen. Getrennt: Verlauf, Zwischenspeicher, Reise.
- R5-129 ♿ `ext/popup.html:19`: Tabs ohne `tabpanel`, `aria-controls`, Pfeiltasten. Dunkelmodus deckt Buttons, Selects und Rahmen nur teilweise ab. Plakette: `title` nur per Hover, Kontrast `#d68a00` auf Weiß ~2,7:1.
- R5-130 ✅ (Status: PR; offen: größere Icons; Store-Build ohne localhost: `STORE=1 scripts/build-plugin-zip.sh`) 🟠 `ext/manifest.json`: kein `minimum_chrome_version` (Code nutzt `.at`, `matchAll`, Optional Chaining), kein `default_locale`/`_locales`, kein `onInstalled`. Name weicht von `STORE.md` ab. Icons nur 16/48/128 und winzig (144–815 B), Store kann Platzhalter ablehnen. Localhost steht im Store-Build.
- R5-131 🟠 `STORE.md`: Single-Purpose-Text nennt nur die Suchbewertung. Fehlen: Datennutzung-Formular, Satz zu „Remote Code“, Testanleitung für Reviewer, Hinweis, dass das Popup Bilder vom Airbnb-CDN lädt. Länderliste (24) auf getestete Domains kürzen. Datenschutz-URL auf `/datenschutz` statt `PRIVACY.md`.

## I. Tests, CI, Release 🟠

- R5-132 🔴 `.github/workflows/release.yml`: kein `npm ci --prefix tests`. Die 21 DOM-Tests in `plugin-dom.test.js` werden still übersprungen, der Job bleibt grün. In CI bei fehlendem jsdom hart scheitern (`CI=1`).
- R5-133 🟠 `release.yml`: nur Node 22, nur `node --test`, nicht `npm run check`. Kein Abgleich `package.json`-Version gegen `manifest.json`. `--generate-notes` statt CHANGELOG-Abschnitt. Es gibt noch kein Tag, der Workflow wurde nie ausprobiert.
- R5-134 🟠 `ci.yml`: Online-Linkcheck bei jedem Push, kann an fremden 5xx scheitern (besser wöchentlich), kein `timeout-minutes`, kein npm-Cache. Actions nur per Tag, nicht per SHA gepinnt.
- R5-135 🟠 `.github/dependabot.yml`: nur `github-actions`, `tests/` (jsdom) fehlt.
- R5-136 🟠 `.github/scripts/check-size.mjs`: `web/app.js` hat 52 KB bei 60 KB Grenze, Frühwarnung ab 90 %. `web/data/` und Bilder fehlen im Check.
- R5-137 🟠 `tests/`: `web/app.js` (782 Zeilen) wird von keinem Test geladen. Fehlen außerdem: Tests für `web/data/*.json` (Felder, Bounding-Box, `index.json` ohne tote Verweise), Alias-Schlüssel gegen `normCity`, `manifest.json` Hosts gegen Content-Script-Matches, `sitemap.xml` gegen echte Seiten, Round-Trip des Teilen-Links mit Umlauten und manipuliertem Fragment, Sommerzeit bei Nächten, CSP-Hosts gegen `core.js`-Overpass-Liste.
- R5-138 🟠 Fixtures: Es gibt nur 2 Parser-Tests (`plugin-parse`). HTML-Fixtures je Airbnb-Domain und Sprache (de, com, fr, co.uk), datiert, als Frühwarnung. Die „live“-Kommentare in `parse.js` (Zeilen 3, 13, 52, 93, 164) sind ungeprüft.
- R5-139 🟠 Coverage-Schwelle (`--experimental-test-coverage`), Property-Tests für `scoring.js` (Score in [0,100], monoton im Budget), Leistungstest mit der größten Stadtdatei (`paris.json`, 1,7 MB), axe-core in jsdom für `app.html` und `index.html`.
- R5-140 🟠 `scripts/deploy.sh`: führt nur Tests und Build aus, nicht `npm run check`. Kein Abbruch bei ungesichertem Stand oder hinter `origin/main`, kein Smoke-Test nach dem Deploy (`/`, `/app`, ZIP-Version gegen Manifest).
- R5-141 🟠 `package.json`: `check:js` nutzt eine Shell-Schleife (Windows-unfreundlich), `check:zip` baut als Nebenwirkung das ZIP. `build-plugin-zip.sh` bettet Zeitstempel ein, jeder Build ist ein anderes Binary.
- R5-142 🟠 Entwicklung: `.nvmrc`, `.editorconfig`, `.githooks` für `sync-core --check`, Node-Devserver, der die CSP-Header aus `vercel.json` setzt (Python-Server hat sie nicht), `.devcontainer`.

## J. Doku und Lizenzen 🟠

- R5-143 🟠 `CHANGELOG.md`: 0.5.0 mit doppelten Überschriften, Version 0.4.0 fehlt, kein Datum, kein Vergleichslink. `CONTRIBUTING.md`: Beispiel `git tag v0.3.1` bei Version 0.5.0.
- R5-144 🟠 `README.md`: Befehle `node --test` statt `npm test`, jsdom-Hinweis fehlt. Hartkodierte Live-URL in mehr als 8 Dateien, zentrale Konstante mit Check.
- R5-145 🟠 `SECURITY.md`: „privates Projekt“ bei öffentlichem MIT-Repo. Reaktionsziel und Offenlegungsfrist fehlen.
- R5-146 🟠 `web/data/NOTICE.md`: 3 Zeilen, „(falls vorhanden)“ überholt, ODbL Share-Alike fehlt. `THIRD_PARTY.md` für Inter (OFL), Leaflet (BSD-2), OSM-Kacheln und Nominatim-Regeln. README: „Daten ODbL, Code MIT“.
- R5-147 🟠 `LUMINA-PROMPTS.md`: offene „TODO Nutzer“-Prompts, `web/media/` leer, „Lumina“ ist nirgends erklärt. Umsetzen oder entfernen.
- R5-148 🟠 `IDEEN.md` ist über 1000 Nummern lang und wird neu nummeriert. `check-domains.mjs` und die PR-Vorlage verweisen auf Nummern (z. B. 595). Besser Issues als Quelle oder eine kurze `ROADMAP.md` mit ~10 Punkten.
- R5-149 🟠 `CONTRIBUTING.md`: Satz zum Vercel-Auto-Deploy für Außenstehende unverständlich. Glossar (Viertel, Typ, Direkt-Modus, Pool) und Datenflussskizze Web → `bridge.js` → `chrome.storage` → `rank.js`. Englische Fassung für internationale Beiträge.
- R5-150 🟠 `README.md` und `README.de.md` ohne Abgleich der Abschnitte. `shared/i18n.js` ist ein leeres Gerüst, `t()` wird nirgends aufgerufen, wird aber in Web und Plugin mitkopiert.

## K. Daten und Städte 🟢

- R5-151 🟠 `scripts/prefetch-cities.mjs`: Städteliste fest im Skript. Auslagern in `scripts/cities.json` (Name, Aliase, OSM-Relation, Sprachen). `web/app.js` baut die Chips aus `data/index.json`.
- R5-152 🟠 Kein Mindestwert für `rows.length`, eine Teilantwort überschreibt eine gute Datei. Dateiname `norm(c)` ergibt „new york.json“ (Leerzeichen). Pause 30 s je Stadt ohne Wiederaufnahme.
- R5-153 🟠 Die Bounding-Box umfasst bei Paris und Barcelona auch Umland und Meer. Nach Verwaltungsgrenze filtern.
- R5-154 🟠 Daten sind 0,5–1,7 MB je Stadt (zusammen ~10 MB) und liegen im Git. Aggregat je Viertel (wenige 10 KB) oder Auslieferung außerhalb des Repos. `Cache-Control` für `/data/*` fehlt.
- R5-155 🟠 `web/vercel.json`: `immutable` ein Jahr auf `/fonts` und `/vendor` ohne Hash im Dateinamen, ein Leaflet-Update erreicht Stammnutzer nie. `robots.txt` lässt `/data/` crawlen. Kein `preconnect` für Kacheln, Nominatim, Overpass.
- R5-156 🟢 Monatlicher Workflow: Daten neu holen, PR mit Änderung. Frische-Anzeige „Stand der Daten“ in der App, CI-Warnung ab 12 Monaten.
- R5-157 🟢 Weitere Städte: Hamburg, München, Köln, Frankfurt, Leipzig, Dresden, London, Rom, Mailand, Florenz, Venedig, Neapel, Porto, Sevilla, Valencia, Kopenhagen, Stockholm, Krakau, Athen, Istanbul, Dublin, Edinburgh. Ferienregionen (Algarve, Costa Brava, Gardasee, Ostsee, Mallorca) brauchen neue Kategorien (Strand, Hafen).

## L. Neue Features 🟢

Web-App
- R5-158 🟢 Presets: Romantik, Nachteule, Frühaufsteher, Fotografie, Budget-Backpacker (Hostels, Imbiss).
- R5-159 🟢 Gewicht pro Person in der Gruppe (Geburtstagskind ×2), dazu Fairness-Streifen: „Platz 1 bleibt bis 80 %, dann wechselt er zu Y“.
- R5-160 🟢 „Wer verliert am meisten“ beim Platz-1-Viertel und das Gegenspieler-Paar mit dem Viertel, das beide am wenigsten ärgert.
- R5-161 🟢 Punkt-Check: Klick auf einen beliebigen Kartenpunkt bewertet genau diese Stelle (Pseudo-Viertel). Daraus Kompromiss-Heatmap.
- R5-162 🟢 Einzelreisende: Heimweg-Wert (Bars bis zur nächsten Station oder zum Nachtbus), Alltagszeile (Wäscherei, Apotheke, Geldautomat), „Nachtruhe“ als eigener Balken (Bars im 150-m-Nahbereich).
- R5-163 🟢 Stufenfrei zur Bahn (`wheelchair=*`), Hunde und Familie (`dog=yes`, `playground`), Lärmschicht für Städte mit offenen Lärmkarten.
- R5-164 🟢 Exporte: GeoJSON/KML der Top-Viertel, Druckansicht (`@media print`), Kompaktmodus als Tabelle, Reise-Steckbrief als reiner Text.
- R5-165 🟢 Städte per `<datalist>` aus `index.json` vorschlagen (ohne Nominatim-Autocomplete, das verboten ist). Tastaturkürzel (`/`, `J/K`, `F`).
- [x] R5-166 🟢 Statische Stadtseiten `/staedte/barcelona` aus `data/*.json` per Skript („Beste Viertel für Paare/Familien/Party“), `FAQPage`- und `WebApplication`-JSON-LD, `llms.txt`, `lastmod` in `sitemap.xml`. [dc-task:1971208950] Status: PR. Stadtseiten und lastmod gab es schon; neu: sichtbare FAQ mit FAQPage-JSON-LD, WebApplication, llms.txt, lastmod der Übersichten. Paare: keine eigene Gewichtung, die Antwort sagt das.
- [x] R5-167 🟢 Overpass-Zwischenstand: veraltete Daten (`stale-if-error`) mit Hinweis „Stand TT.MM.“ anzeigen, statt nichts. [dc-task:1248416752] Schon auf main: bei Serverausfall zeigt die App bis zu 30 Tage alte gespeicherte Orte mit Datum (`run`, app.js; Test r5-28-30-suche). Nur abgehakt.
- [x] R5-168 🟢 „Alle sehen, was drin steckt“: Live-Badge in der App, welche Hosts gerade kontaktiert werden (Nominatim, Overpass, Kacheln). [dc-task:4056115211] Status: PR. Zeile unter dem Status der App nennt laufende fremde Abrufe (app-extra.js, Kacheln über app.js).

Plugin
- [x] R5-169 🟢 Airbnb-Liste nach StayMatch-Wert sortieren (CSS `order`), nicht passende Karten wahlweise ausblenden statt abdunkeln. [dc-task:0355817718] Status: PR. Zwei Popup-Schalter, beide aus; nur CSS `order`, Tastatur- und Vorlesereihenfolge bleiben die von Airbnb.
- [x] R5-170 🟢 Budget aus dem Airbnb-Filter (`price_max`) vorschlagen, Währungswechsel erkennen und Budget umrechnen (festes Kursset, kein Netz). [dc-task:3682564795] Status: PR. Währungswechsel und Umrechnung mit festen Kursen. Den Vorschlag aus `price_max` baut der offene PR #155 (R5-93), hier nicht doppelt.
- [x] R5-171 🟢 „Neu seit letzter Suche“ und „Preis gesunken“ direkt an der Karte, ohne Hintergrundabruf und ohne neue Rechte. [dc-task:2596372540] Status: PR. Zweite Zeile an der Plakette, Vergleich nur mit dem lokalen Stand des letzten Besuchs.
- [x] R5-172 🟢 Entfernung zur Kartenmitte als Lagesignal (Koordinaten aus URL und State), Passt-Wert auch auf der Unterkunftsseite. [dc-task:2385577127] Status: PR. Entfernung als Hinweis (ändert die Wertung nicht); Passt-Wert auf der Unterkunftsseite jetzt für alle Plätze der letzten Suche.
- [x] R5-173 🟢 Popup: zwei Merkzettel-Einträge vergleichen, Filter nach Tag, Mini-Karte der Pins ohne Kacheln (SVG). [dc-task:3632963608] Status: PR. Vergleich zweier „Gefällt mir“-Einträge und SVG-Lageskizze im Popup; den Etikett-Filter gab es schon.
- [x] R5-174 🟢 Popup-Knopf „Seite prüfen“ mit Ampel je Feld (Preis, Sterne, Betten, Koordinaten) und lokale Parser-Gesundheit (Zähler über Tage, Warnung bei Einbruch, kein Versand). [dc-task:2019520056] Status: PR. „Seite prüfen“ zeigt die zuletzt gelesene Seite (ohne neue Rechte), dazu Zähler über 14 Tage mit Warnung bei Einbruch.
- [x] R5-175 🟢 Panel: kompakter Modus (Mini-Leiste „Top 1: 87 · 54 €/Pers.“), Gründe zeigen („12 von 40 ausgeschlossen, weil …“), „Zweite Chance“-Liste für 👎 nach 14 Tagen, Dealbreaker als harter Ausschluss. [dc-task:0923860194] Status: PR. Mini-Leiste im eingeklappten Panel, Ausschlussgründe, „Zweite Chance“, Dealbreaker je gewähltem Wunsch (nur nachweislich Verfehltes schließt aus).
- R5-176 🟢 Endpreis inklusive Gebühren aus dem Buchungsbereich lesen und für Shortlist-Einträge speichern, in der Suche „Endpreis auf Detailseite prüfen“.
- R5-177 🟢 Mehr Hinweiskategorien (Straße, Nachtclub, Heizung, Check-in spät, Parkplatz) und Hinweise in Fremdsprachen.
- R5-178 🟢 Rückblick nach der Reise („Stimmte der Score?“), lokal gespeichert, speist das Geschmacksprofil.

## M. Wachstum, Geschäft, Marketing 📈

- R5-179 🟢 Open Source: Labels `good first issue` und `help wanted`, Vorlage „Stadt vorschlagen“, Discussions, `docs/ADDING-A-COUNTRY.md` und `docs/ADDING-A-PORTAL.md`, Firefox-Port als Einstiegsprojekt für Externe, `CODEOWNERS` für Manifest, CSP und PRIVACY, CodeQL.
- R5-180 🟢 i18n zuerst für Plugin-Store: `_locales/de|en` für Name und Beschreibung, dann Wörterbuch als JSON je Sprache, CI-Check auf fehlende Schlüssel. Hinweiswörter und Zahlenformate je Sprache testen.
- R5-181 ✅ (Status: PR; nur Ideenliste, nichts zu bauen) 🟢 Monetarisierung ohne Konflikt mit „kein Tracking“: Spendenhinweis, Preisalarm als einmalige Lizenz, Widget für Reiseblogger, Viertel-Daten als Dienst (ODbL verlangt offene Daten). Jede Affiliate-Idee setzt vorher die Anpassung von `PRIVACY.md`, STORE und Impressum voraus, und eine Rechtsprüfung der Airbnb-Bedingungen.
- R5-182 🟢 Launch-Plan als Datei (Reihenfolge: Chrome Web Store, Product Hunt, Reddit, Show HN), Pressekit-Seite, Demo-GIF mit klar als „Beispiel“ markierten Daten, OG-Bilder je Stadt aus `scripts/og/og.html`.

---

## Reihenfolge, die ich vorschlage

1. **Zuerst (klein, hohe Wirkung):** R5-1, R5-2, R5-3, R5-4 (Sicherheit), R5-9 und R5-10 (falscher Datenschutztext, Rechtslinks), R5-132 (Release ohne DOM-Tests), R5-26 (Rom).
2. **Danach:** R5-99 bis R5-102 (fertigen Parser verdrahten, Währung, Gästezahl, `buildTaste`), R5-41 (Tram), R5-32 bis R5-38 (Fehlauszeichnungen), R5-64 (Kontrast).
3. **Vor dem Store-Einreichen:** R5-20, R5-130, R5-131, R5-7, R5-19.
4. **Später:** Features (L), Stadtseiten (R5-166), weitere Städte (R5-157).
