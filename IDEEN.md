# StayMatch – Verbesserungen und Ideen

Stand: 09.11.2026, nach Durchsicht von `web/app.js`, `web/scoring.js`, `web/index.html`, `extension/*`, `README.md`, `KONZEPT.md`.
Legende: ✅ erledigt (Branch feat/suchseiten-empfehlung) · 🔴 echter Fehler · 🟠 wichtige Verbesserung · 🟢 Idee/Feature · 🟡 teilweise erledigt · Aufwand: S (Stunden) / M (1–2 Tage) / L (Woche+)

---

## 0. Kernwunsch: Unterkünfte automatisch finden und empfehlen, ohne sie anzusehen

Heute findet die App nur das **Viertel**. Die Unterkünfte muss man selbst durchklicken. Für automatische Empfehlungen braucht die App Unterkunftsdaten. Es gibt drei Wege:

| Weg | Wie | Rechtlich / Risiko | Aufwand |
|---|---|---|---|
| **A. Offizielle Anbieter-APIs** | Booking.com Demand/Affiliate API (hat auch Ferienwohnungen), Expedia Rapid / Vrbo-Partner, Hotelbeds, später Airbnb-Partner-API falls je geöffnet | Sauber, erlaubt, Provision möglich | L (Partner-Antrag nötig) |
| **B. Plugin wertet die Suchseite aus, die du öffnest** | Du klickst im Viertel-Finder „Unterkünfte suchen“. Airbnb öffnet sich mit Datum/Gruppe/Budget/Kartenausschnitt. Das Plugin liest **alle Unterkünfte auf dieser einen Ergebnisseite** (inkl. der Daten, die Airbnb schon mitgeladen hat), bewertet sie und zeigt sofort: „Top 3 für eure Gruppe“ mit Begründung. Du musst keine einzelne Unterkunft öffnen. | Graubereich, aber nur deine eigene Sitzung, eine Seite, kein Server, keine Massenabfrage. Geringes Risiko. | M |
| **C. Plugin crawlt im Hintergrund selbst** (klickt Seiten durch, öffnet hunderte Unterkünfte, liest Profile) | Verstößt klar gegen Airbnb-AGB, Account-Sperre möglich, fremde Profile = DSGVO-Problem, im öffentlichen Repo besonders heikel | Nicht empfohlen | M |

**Empfehlung: B jetzt bauen, A parallel beantragen.** Mit B kommt das Ergebnis „wir müssen nichts anschauen“ fast vollständig: ein Klick, Plugin empfiehlt.

Ideen dazu:
1. ✅ 🟢 Plugin liest Suchergebnis-Karten: Titel, Preis gesamt, Sterne, Anzahl Bewertungen, Superhost, Lage (lat/lon), Bild, Betten/Schlafzimmer. (M)
2. ✅ 🟢 Score pro Unterkunft = Viertel-Gruppenscore + Preis im Budget + Sterne (gewichtet nach Bewertungsanzahl) + Schlafplätze ≥ Gruppe + dein Geschmacksprofil. (M)
3. ✅ 🟢 Badge direkt auf jeder Karte („92 – passt super“, „zu teuer“, „zu wenig Betten“). (S)
4. ✅ 🟢 Seitenpanel „Top 3 für euch“ mit Begründung in einem Satz. (S)
5. ✅ 🟢 Ungeeignete Karten automatisch ausgrauen (zu wenige Betten, unter 4,5 Sterne, über Budget). (S)
6. ✅ 🟢 „Weitere Seite laden“-Knopf, den **du** klickst; Plugin sammelt über mehrere Seiten, die du blätterst. (S)
7. ✅ 🟢 Ergebnisse als Shortlist an die Gruppe teilen (Link mit Top 5). (M) [x] Status: PR, Knopf „Link mit Top 5“ im Panel; web/shortlist.html zeigt die Liste, alles steht hinter # (kein Server) [dc-task:2273709914]
8. ✅ 🟢 Bayes-Sterne: 5,0 bei 3 Bewertungen zählt weniger als 4,9 bei 300. (S)
9. ✅ 🟢 Echter Preis pro Person inkl. Gebühren, wenn Airbnb „Gesamtpreis“ anzeigt. (S)
10. ✅ 🟢 Entfernung jeder Unterkunft zu den Highlights des Viertels (Bars, Park, Sehenswürdigkeit) anzeigen. (S) [x] Status: PR, Zeile „In der Nähe (Luftlinie)“ auf Such- und Unterkunftsseite; die Orte kommen mit der Reise aus dem Viertel-Finder [dc-task:4066429050]

---

## 1. Echte Fehler im Code 🔴

11. ✅ 🔴 `web/app.js:14-16` – Standarddatum über `toISOString()` (UTC). Kurz nach Mitternacht in Deutschland springt das Datum um einen Tag. Lokales Datum verwenden. (S)
12. ✅ 🔴 `web/app.js:130` – `SM.PRESETS[p.type].w` stürzt ab, wenn im gespeicherten `localStorage` ein Typ steht, den es nicht mehr gibt. Beim Laden prüfen und auf `chill` zurückfallen. (S)
13. ✅ 🔴 `extension/content.js:62` – Die Notiz wird ungeschützt in `innerHTML` eingesetzt. Eine Notiz mit `</textarea><img onerror=…>` führt Code auf der Airbnb-Seite aus. Escapen oder per `textContent`/`value` setzen. (S) Status: erledigt, bereits auf main (content-listing.js setzt die Notiz per value statt innerHTML) [dc-task:1021318305]
14. ✅ 🔴 `extension/content.js:7` – `/clean/` trifft „cleaning fee“, `/zentral/` trifft „Zentralheizung“, `/central/` trifft „central heating“. Falsche 👍. Wortgrenzen und Ausnahmelisten. (S) Status: erledigt, bereits auf main (Wortgrenzen und Ausnahmen in hints.js) [dc-task:3951108853]
15. ✅ 🔴 `extension/content.js:6-11` – Keine Verneinung: „nicht sauber“, „not clean“ ergibt „👍 sauber“. Verneinung im Umfeld (3 Wörter davor) prüfen. (S) Status: erledigt, bereits auf main (Verneinung je Teilsatz in hints.js) [dc-task:3951108853]
16. ✅ 🔴 `extension/content.js:3` – Regex `\/rooms\/(\d+)` greift nicht bei `/rooms/plus/123`, `/rooms/luxury/…`. (S)
17. ✅ 🔴 `extension/manifest.json` – Content-Script läuft nur bei vollem Seitenladen. Airbnb ist eine Single-Page-App: Wechsel zwischen Unterkünften im selben Tab wird nicht erfasst. Auf allen Airbnb-Seiten laden und URL-Wechsel beobachten. (S) Status: erledigt, bereits auf main (content-common.js beobachtet Seitenwechsel per Navigation API und MutationObserver) [dc-task:4053805434]
18. ✅ 🔴 `extension/content.js:42-47` – Lesen-Ändern-Schreiben auf einem großen `listings`-Objekt. Zwei offene Tabs überschreiben sich gegenseitig. Pro Unterkunft ein eigener Schlüssel `l:<id>`. (S)
19. ✅ 🔴 `extension/content.js:74` – Jeder Reload zählt als neuer Besuch. Besuche innerhalb von 30 Minuten zusammenfassen. (S)
20. ✅ 🔴 `extension/content.js:25` – Preis wird mit dem ersten Treffer im ganzen Seitentext gelesen. Das kann ein durchgestrichener Preis, „Ähnliche Unterkünfte“ oder der Gesamtpreis sein. Auf das Buchungs-Widget eingrenzen. (S)
21. ✅ 🔴 `extension/content.js:25` – Nur Euro. CHF, $, £ werden nicht erkannt, Profil mischt Währungen. Währung mitspeichern. (S)
22. ✅ 🔴 `extension/content.js:71` – Feste 2,5 s Wartezeit. Bei langsamem Netz fehlen Daten, bei schnellem wird unnötig gewartet. `MutationObserver` mit Abbruch nach 10 s. (S) [x] Status: PR, die Unterkunftsseite wird gelesen, sobald Titel und Buchungsbereich da sind, spätestens nach 10 s (content-common.js; content.js gibt es nicht mehr) [dc-task:3734716585]
23. ✅ 🔴 `web/app.js:67-87` – Jede Suche schickt die schwere Abfrage gleichzeitig an **drei** freiwillige Overpass-Server. Das verdreifacht deren Last und verstößt gegen deren Fair-Use. Gestaffelt starten (zweiter Server erst nach 15 s ohne Antwort). (S) Status: erledigt, bereits auf main (overpassFetch in web/scoring.js startet die Server gestaffelt, der nächste erst nach 20 s ohne Antwort) [dc-task:3295518700]
24. ✅ 🔴 `web/app.js:83` – Kein eigenes Timeout. Hängt ein Server, wartet die Seite ewig. `AbortSignal.timeout(100000)`. (S) Status: erledigt, bereits auf main (overpassFetch bricht nach 130 s insgesamt ab, jedes Signal ist abbrechbar) [dc-task:3295518700]
25. ✅ 🔴 `web/app.js:79` vs. `web/scoring.js:8` – `public_transport=station` steht in den Kategorien, wird aber nicht abgefragt. Abfrage automatisch aus `CATEGORIES` erzeugen, damit beides nie auseinanderläuft. (S)
26. ✅ 🔴 `web/app.js:73` – Viertel nur als Knoten (`node`). Viele Viertel sind in OSM nur als Fläche/Relation eingetragen und fehlen. `nwr` + `out center`. (S)
27. ✅ 🔴 `web/app.js:74` – Bars, Cafés, Restaurants nur als Knoten. Als Gebäude gezeichnete Clubs fehlen. (S)
28. ✅ 🔴 `web/app.js:127` – Kleine Orte ohne eingetragene Viertel ergeben „Keine Viertel gefunden“. Rückfall: Stadt in ein Raster (z. B. 1 km) teilen und Rasterzellen benennen. (M) [x] Status: PR, Raster aus 1-km-Feldern, benannt nach Sehenswürdigkeit, Park, Haltestelle oder Himmelsrichtung (gridAreas in web/scoring.js) [dc-task:0233976537]
29. ✅ 🔴 `web/app.js:123` – Doppelte Viertel mit gleichem Namen (z. B. zweimal eingetragen) erscheinen doppelt. Nach Name + Nähe zusammenfassen. (S)
30. ✅ 🔴 `web/app.js:91-93` – CSV wird mit `|` getrennt; ein Name mit `|` verschiebt alle Spalten. Selten, aber möglich. Zeilen mit falscher Spaltenzahl verwerfen. (S)
31. ✅ 🔴 `web/app.js:61-63` – Längenfaktor fest 1,4. In Oslo/Stockholm (60° N) ist der Ausschnitt dadurch zu schmal. `1/cos(lat)` verwenden. (S)
32. ✅ 🔴 `web/app.js:56` – Kein `r.ok`-Check bei Nominatim. Bei Sperre (429) kommt eine kryptische JSON-Fehlermeldung. (S)
33. ✅ (Runde 4: bei mehreren ähnlich wichtigen Treffern Auswahl) 🔴 `web/app.js:55` – `limit=1`: „Paris“ kann Paris, Texas sein; „Mallorca“ liefert eine ganze Insel. Auswahl anzeigen, wenn mehrere Treffer. (S)
34. ✅ 🔴 `web/app.js:102-103` – Cache wächst unbegrenzt. Pro Stadt ca. 1,5 MB, nach ~3 Städten ist `localStorage` voll, ältere Einträge werden nie gelöscht. IndexedDB + älteste zuerst löschen. (S)
35. ✅ 🔴 `web/app.js:114` – „Kann bis zu 1 Minute dauern“ erscheint auch, wenn das Ergebnis aus dem Cache kommt. (S)
36. ✅ 🔴 `web/app.js:137` – Zählt alle Viertel, auch die herausgefilterten. Zahl irreführend. (S)
37. ✅ 🔴 `web/app.js:141` – Netzwerkfehler erscheinen auf Englisch („Failed to fetch“). Übersetzen. (S)
38. ✅ 🔴 Checkout vor Check-in oder Datum in der Vergangenheit wird nicht verhindert (`min`-Attribute fehlen). (S)
39. ✅ 🔴 Negatives Budget möglich. (S)
40. ✅ 🔴 `web/scoring.js:11` – Kommentar sagt „Gewichte 0..1“, Chill hat aber −0,5. Veraltet. (S)
41. ✅ 🔴 `web/scoring.js:1` – Kommentar sagt, die Datei werde auch von der Erweiterung genutzt. Stimmt nicht. Einbinden oder Kommentar ändern. (S)
42. ✅ 🔴 `web/app.js:177` – Kreise (800 m) überlappen sich, weil der Mindestabstand nur 1200 m ist. Radius = halber Mindestabstand oder Abstand ≥ 1600 m. (S)
43. ✅ 🔴 `web/app.js:148` – Highlights im Umkreis 600 m, Bewertung aber 800 m. Vereinheitlichen. (S)
44. ✅ 🔴 `web/app.js:172` – Tile-URL mit `{s}.`-Subdomains ist bei OSM veraltet. `https://tile.openstreetmap.org/{z}/{x}/{y}.png` und Attribution mit Link. (S)
45. ✅ 🔴 `web/index.html` – Leaflet von unpkg ohne `integrity`-Hash (SRI). (S)
46. ✅ 🔴 `web/.gitignore` wurde von Vercel angelegt und ist doppelt zur Root-`.gitignore`. (S) Status: PR (web/.gitignore gelöscht, die Root-.gitignore deckt .vercel überall ab) [dc-task:2648129925]
47. ✅ 🔴 `extension/content.js:65` – Notiz wird nur bei `change` (Fokus verlassen) gespeichert. Tab zu → Notiz weg. Mit `input` + Verzögerung speichern. (S)
48. ✅ 🔴 `extension/content.js:64` – 👍/👎 lässt sich nicht wieder abwählen. Zweiter Klick = zurücksetzen. (S)
49. ✅ 🔴 `extension/popup.js` – Bilder ohne Ladefehler-Behandlung; abgelaufene Airbnb-Bild-URLs zeigen kaputte Icons. (S)
50. ✅ 🔴 `extension/manifest.json` – Keine Icons. Chrome zeigt ein graues Standard-Icon; der Web Store lehnt ohne 128-px-Icon ab. (S)
51. ✅ 🔴 `extension/manifest.json` – Nur 4 Länderdomains. Fehlt: .co.uk, .fr, .es, .it, .nl, .com.au, .ca, .pl, .pt … (S)

## 2. Bewertungslogik und Daten 🟠

52. ✅ 🟠 Normierung relativ zur Stadt: In einem Dorf bekommt die einzige Bar 100 Punkte „Party“. Zusätzlich absolute Schwellen (z. B. ab 30 Bars = 100). (S) Status: PR (Bezugswert sinkt nie unter eine absolute Schwelle je Kategorie, Party: entspricht etwa 30 Bars) [dc-task:1689272787]
53. ✅ 🟠 Parks zählen alle gleich, egal ob 200 m² oder Tiergarten. Nach Fläche gewichten. (M) Status: PR (Parks und Gärten mit Flächenangabe zählen nach Fläche; die Flächen holt erst der nächste Vorab-Abruf der Städte) [dc-task:0307425448]
54. ✅ 🟠 Entfernungsabfall statt harter 800-m-Grenze: Bar in 100 m zählt mehr als in 790 m. (S) [x] bereits auf main (scoreAreas: ein Ort vor der Tür zählt 1, am Rand des Umkreises 0,5) [dc-task:4107301583]
55. ✅ 🟠 Radius einstellbar („Wie weit wollt ihr laufen?“ 500 m / 1 km / 2 km). (S)
56. ✅ (Runde 4: Regler −10…+10 je Kategorie pro Person, in Link und Speicher) 🟠 Eigene Schieberegler pro Person statt nur Typen. (M)
57. ✅ 🟠 Personen können mehrere Typen mischen („60 % Party, 40 % Sightseeing“). (S) Status: PR (Anteil des zweiten Typs wählbar, 20–80 %) [dc-task:2330210044]
58. ✅ (Runde 4: Fairness-Regler 0–100 %) 🟠 Fairness-Regler (Mehrheit ↔ niemand unglücklich), statt fest 60/40. (S)
59. ✅ (Runde 4: „Nie“-Häkchen je Kategorie schließt Viertel aus) 🟠 „Veto“-Kriterien: „Ich will auf keinen Fall Partymeile“ = harte Grenze. (S)
60. ✅ 🟠 Ruhe als eigene Kategorie: Nähe zu Nachtclubs, Hauptstraßen, Bahngleisen als Lärmabzug für Chill-Typen. (M) Status: PR (Hauptstraßen und Gleise als Lärmabzug für Chill und in der Ruhe-Schätzung, Clubs zählten schon; die Daten holt erst der nächste Vorab-Abruf) [dc-task:0797310388]
61. ✅ 🟠 Nachtleben-Qualität: Öffnungszeiten (`opening_hours`) auswerten – Bars bis 2 Uhr zählen mehr. (M) Status: PR (Bars und Clubs mit Öffnung bis mindestens 2 Uhr zählen 1,5-fach; die Öffnungszeiten holt erst der nächste Vorab-Abruf) [dc-task:1556175111]
62. ✅ 🟠 Sehenswürdigkeiten nach Bekanntheit gewichten (Wikidata-Sitelinks, Wikipedia-Seitenaufrufe). (M) Status: PR (Wikidata-Sitelinks beim Vorab-Abruf, bis dahin zählt ein Ort mit Wikidata-Eintrag 1,25-fach; Seitenaufrufe nicht ausgewertet) [dc-task:4064539667]
63. ✅ 🟠 Strände zählen bei Küstenstädten stärker; Entfernung zum Strand als eigener Wert. (S) Status: PR (in Barcelona, Málaga und Palma zählt ein Strand dreifach und reicht weiter; die Strandentfernung wird schon angezeigt) [dc-task:2224109317]
64. [rejected: echte Fahrzeiten brauchen Fahrplandaten (GTFS) oder einen Routing-Dienst je Stadt; die App ist statisch ohne Server, und eine Schätzung aus der Luftlinie sagt kaum mehr als der schon angezeigte Abstand zu Zentrum und Bahn] 🟠 ÖPNV: Fahrzeit vom Viertel zu den Top-Sehenswürdigkeiten statt nur Anzahl Stationen. (L) [dc-task:0703637373]
65. 🟠 Fahrzeit zwischen den Lieblingsorten jeder Person (Isochronen über OpenRouteService/OSRM). (L)
66. 🟠 Unterkunftspreise je Viertel (aus Plugin-Daten oder Inside-Airbnb-Datensätzen) in die Wertung. (M)
67. 🟠 Sicherheit/Viertel-Ruf (offene Kriminalstatistiken, wo vorhanden). (L)
68. 🟠 Supermärkte und Spätis als Kategorie (Gruppen kochen gern selbst). (S)
69. 🟠 Fitnessstudios, Laufstrecken, Yoga für Sportler-Typen. (S)
70. 🟠 Kinder-/Familien-Typ (Spielplätze, Zoo, Ruhe). (S)
71. 🟠 Kultur-Typ (Theater, Kino, Konzerthallen, Livemusik). (S)
72. 🟠 Shopping-Typ (Malls, Einkaufsstraßen, Märkte). (S)
73. 🟠 Natur-Typ (Wanderwege, Aussichtspunkte, Seen). (S)
74. ✅ 🟠 LGBTQ+-freundliche Orte (`lgbtq=*` in OSM). (S) Status: PR; eigene Spalte `lgbtq` aus OpenStreetMap, Hinweiszeile je Viertel. Vorab geladene Städte zeigen sie erst nach der nächsten Datenauffrischung [dc-task:2420329102]
75. ✅ 🟠 Vegan/vegetarisch (`diet:vegan=*`). (S) (Status: PR; Zeile auf der Viertelkarte zählt Lokale mit `diet:vegan`/`diet:vegetarian`, nur Anzeige; vorab geladene Städte erst nach dem nächsten Abruf) [dc-task:3740643488]
76. ✅ 🟠 Barrierefreiheit (`wheelchair=yes`) für Personen mit Rollstuhl. (S) (Status: PR; die Viertelkarte zählt jetzt neben der stufenfreien Station auch rollstuhlgerechte Orte (`wheelchair=yes`), nur Anzeige; vorab geladene Städte erst nach dem nächsten Abruf) [dc-task:1195013839]
77. ✅ 🟠 Rauchfreie/Raucher-Bars. (S) (Status: PR; Zeile auf der Viertelkarte mit rauchfreien und Raucher-Bars (`smoking=*`), nur Anzeige; vorab geladene Städte erst nach dem nächsten Abruf) [dc-task:2767150357]
78. [rejected: in der Wertung steckt kein Zentrum-Bonus, die Altstadt gewinnt wegen der echten Dichte; ein früherer Sättigungspunkt (85./70./50. statt 95. Perzentil) ändert daran in den Stichproben nichts. Nötig wäre ein künstlicher Malus, das entscheidet der Mensch] 🟠 Zentrum-Bonus abschwächen: aktuell gewinnt fast immer die Altstadt, weil dort alles dicht ist. (S) [dc-task:0392620114]
79. [rejected: braucht Grenzpolygone (OSM-Relationen mit Geometrie), die viele Viertel nicht haben; die CSV-Abfrage und die Vorab-Dateien speichern nur Punkte, das wäre ein neues Datenformat mit deutlich größeren Antworten (Aufwand eher L als M)] 🟠 Viertel-Mittelpunkt genauer: Fläche statt Punkt, POIs innerhalb der Grenze zählen. (M) [dc-task:3391595765]
80. ✅ 🟠 Erklärbarkeit: pro Person „warum 55?“ (welche Kategorie fehlt). (S) (Status: bereits auf main; Chip je Person anklicken zeigt die Punkte je Kategorie (`breakdown`), unter 60 steht der Grund auf der Karte) [dc-task:4237707335]
81. ✅ 🟠 Sensitivitäts-Check: „Wenn Tom auf Chill wechselt, gewinnt Gràcia.“ (S) (Status: PR; unter dem Ergebnis steht, wessen Typ-Wechsel Platz 1 ändert, `typeSwitches` in `web/scoring.js`) [dc-task:4139618740]
82. ✅ 🟠 Unit-Tests für `personScore`, `groupScore`, `pickDiverse`, `nights`, `airbnbUrl`. (S)
83. ✅ 🟠 Testdaten (z. B. Barcelona-CSV) im Repo, damit Tests ohne Netz laufen. (S) (Status: bereits auf main; `web/data/barcelona.json` und weitere Städte liegen im Repo, `tests/r7-viertel.test.js` rechnet damit ohne Netz) [dc-task:0116209602]
84. ✅ 🟠 Scoring-Gewichte in eine JSON-Datei auslagern, damit man sie ohne Code ändern kann. (S) (Status: PR; `shared/weights.json`, `node scripts/sync-core.mjs` übernimmt sie) [dc-task:3704805707]
85. ✅ 🟠 Saisonalität: Strandbars im November weniger wert. (M) (Status: PR; `markSeason` in `web/scoring.js`: November bis März (Südhalbkugel Mai bis September) zählen Strände und Strandbars zu 30 %; Strandbar = Bar bis 150 m vom Strand oder mit passendem Namen; Stadtseiten und Städtevergleich rechnen ohne Datum und bleiben gleich) [dc-task:0880710251]
86. ✅ 🟠 Wetter für den Zeitraum (Open-Meteo, kostenlos) und Empfehlung „Indoor-lastiges Viertel“ bei Regen. (M) Status: PR, „Reisezeit prüfen“ über den Ergebnissen: Vorhersage bis 15 Tage vorher, sonst dieselben Tage eines früheren Jahres; bei Regen wird das Viertel mit den meisten Orten drinnen genannt (web/app-trip.js) [dc-task:3189705976]
87. ✅ 🟠 Events im Zeitraum (Festivals, Konzerte, Messen) – Hinweis „Preise steigen, Viertel voll“. (L) Status: PR, Hinweis aus einer handgepflegten Liste jährlicher Großereignisse (Vorab-Städte und München) mit ungefähren Fenstern, keine Live-Daten: eine freie Ereignis-API ohne Schlüssel gibt es nicht (web/app-trip.js) [dc-task:2765104786]
88. ✅ 🟠 Feiertage im Zielland (Nager.Date API) – Museen geschlossen? (S) Status: PR, landesweite Feiertage über Nager.Date nach Klick unter „Reisezeit prüfen“ (web/app-trip.js) [dc-task:2860831531]
89. ✅ 🟠 Daten-Aktualität anzeigen („OSM-Stand von heute“). (S) Bereits auf main: die Zeile über den Ergebnissen nennt „OpenStreetMap-Daten, heute geladen“ bzw. „Stand {Datum}“, auch für vorab geladene Städte (renderHead in web/app.js) [dc-task:0197432972]
90. ✅ 🟠 Gute Gegend zum Flughafen/Bahnhof: Anreisezeit als Kriterium. (M) Bereits auf main: Ankerpunkt (z. B. Bahnhof oder Flughafen) zählt zu 20 % in die Wertung, je Viertel Entfernung, geschätzter Fußweg mit Gepäck und Ankunftsbalken; echte ÖPNV-Fahrzeiten brauchen einen Routing-Dienst mit Schlüssel [dc-task:1231645526]

## 3. Web-App: Bedienung und Design 🟠

91. ✅ 🟠 Ergebnis per Link teilen (Stadt, Datum, Gruppe in der URL). Die Gruppe sieht dasselbe. (S) Status: PR, bereits auf main (`#t=`-Link, `shareDecode` in app-extra.js) [dc-task:2905479099]
92. ✅ 🟡 (Runde 4: Abbrechen, Sekundenzähler, Wiederholen; kein echter Fortschrittsbalken) 🟠 Ladeanzeige mit Fortschritt und Abbrechen-Knopf. (S) Bereits auf main: Ladering mit drei Schritten, Sekundenzähler, empfangene MB und „Suche abbrechen“; einen echten Prozentwert gibt es nicht, weil Overpass die Gesamtgröße nicht nennt [dc-task:4067030159]
93. ✅ 🟠 Stadt-Autovervollständigung (Photon/Nominatim, sparsam). (S) Status: PR, Vorschläge von Photon (Nominatim verbietet Autocomplete): ab 3 Zeichen, nach Tipp-Pause, nur wenn keine Vorab-Stadt passt (web/app-trip.js) [dc-task:4218038465]
94. ✅ 🟠 Beliebte Städte als Schnellwahl (Barcelona, Lissabon, Berlin, Prag …) mit vorab gecachten Daten. (S) Bereits auf main: zehn Ziele als Schnellwahl und Kacheln, Daten für 18 Städte liegen vorab in web/data [dc-task:2569815035]
95. 🟡 Vorab-Daten für Top-50-Städte als statische Dateien auf Vercel → sofortiges Ergebnis, kein Overpass. (M) Status: PR, 18 Städte liegen vorab in web/data (index.json gefüllt, vom Test bewacht); weitere von Hand per `node scripts/prefetch-cities.mjs` (schont die Overpass-Server) [dc-task:3790647000]
96. ✅ (Runde 4) 🟠 Karte ↔ Karte verbinden: Klick auf Kreis scrollt zur Karte, Hover hebt hervor. (S)
97. ✅ 🟠 Viertel-Grenzen als Fläche statt Kreis zeigen. (M) Status: PR, „Grenze zeigen“ je Viertel: Fläche aus OpenStreetMap (Nominatim, nur auf Klick) statt Kreis; kennt OSM keine Fläche, bleibt der Kreis. Gewertet wird weiter der Umkreis (web/app-trip.js) [dc-task:0378405559]
98. ✅ 🟠 Heatmap pro Person: „wo wäre Lena glücklich“. (M) Status: PR, die Heatmap folgt „Karte zeigt“: Gruppe oder eine Person, bei Person zählen nur ihre Wertung und ihre Vetos (web/app-more.js) [dc-task:1528013111]
99. ✅ (Runde 4) 🟠 Umschalter „Gruppe / einzelne Person“ auf der Karte. (S)
100. ✅ (Runde 4: max. 1500 Punkte) 🟠 POIs als Punkte auf der Karte (Bars rot, Parks grün …) ein-/ausschaltbar. (S)
101. ✅ (Runde 4: Vergleichstabelle) 🟠 Vergleichsansicht: zwei Viertel nebeneinander. (S)
102. [x] 🟠 Radar-/Spinnendiagramm pro Viertel (Party, Chill, Sights, Food, ÖPNV). (S) Status: PR, Netzdiagramm in den Details jeder Viertel-Karte [dc-task:0409126975]
103. [x] 🟠 Fotos pro Viertel (Wikimedia Commons über Wikidata). (M) Status: PR, „Foto & Kurzinfo“ je Viertel: Bild zum Wikidata-Eintrag des Wikipedia-Artikels, mit Urheber und Lizenz; ohne passenden Artikel kein Foto (web/app-wiki.js) [dc-task:3208710111]
104. [x] 🟠 Kurzbeschreibung pro Viertel (Wikipedia-Auszug). (S) Status: PR, erster Absatz des Wikipedia-Artikels (Seitensprache, sonst Englisch), gekürzt, mit Quelle und Lizenz (web/app-wiki.js) [dc-task:2687201977]
105. [x] 🟠 „Highlights“ nach Kategorie gruppieren und verlinken (Google Maps/OSM). (S) Status: PR, gruppiert nach Kategorie mit Links zu OSM und Google Maps [dc-task:2422311416]
106. [x] 🟠 Personen-Avatare/Emojis wählbar. (S) Status: PR, Emoji je Person wählbar (bei mehreren Reisenden) [dc-task:0232494342]
107. [x] 🟠 Personen per Drag & Drop sortieren. (S) Status: PR, Griff zum Ziehen (Maus und Finger), Pfeiltasten als Tastaturweg [dc-task:4191960506]
108. [x] 🟠 Gruppen speichern und benennen („Mädelstrip“, „Junggesellenabschied“). (S) Status: erledigt, bereits auf main: „Gespeicherte Reisende“ mit eigenem Namen (web/app.js, Gespeicherte Gruppen) [dc-task:0993474980]
109. [x] 🟠 Mehrere Reisen verwalten. (S) Status: PR, „Meine Reisen“: bis zu 10 benannte Reisen speichern, laden, löschen [dc-task:2941903059]
110. [x] 🟠 Budget-Modus wählbar: gesamt / pro Person / pro Nacht. (S) Status: erledigt, bereits auf main: „Budget gilt“ gesamt / pro Person / pro Nacht (web/app.html) [dc-task:2372630031]
111. [x] 🟠 Budget-Schieberegler mit Live-Ergebnis. (S) Status: PR, Schieberegler unter dem Budget-Feld, Rechnung und Airbnb-Links laufen mit [dc-task:2072839389]
112. ✅ 🟠 Gebühren-Hinweis: Airbnb-Preis ohne Reinigung/Service; Budget um ~15 % reduzieren (Schalter). (S) Status: PR; Schalter „Gebühren abziehen“ senkt den Preisfilter der Airbnb-Suche um 15 % [dc-task:2338615352]
113. ✅ 🟠 Währung wählbar. (S) Status: PR; Währung neben dem Budget wählbar, gilt auch in der Airbnb-Suche und im Plugin [dc-task:1821789821]
114. ✅ 🟠 Englische Version (i18n), später ES/FR/IT. (M) Status: bereits auf main; englische Seite `/en/app` samt Startseite und Stadtseiten (`web/i18n.js`); ES/FR/IT sind die spätere Ausbaustufe und nicht gebaut [dc-task:3964255495]
115. ✅ 🟠 Dark-Mode-Umschalter (aktuell nur System). (S) Status: bereits auf main; Knopf Hell → Dunkel → System (`#theme`, `web/theme-app.js`) [dc-task:4194080122]
116. ✅ 🟠 Favicon, App-Icon, Open-Graph-Bild für schöne Link-Vorschau in WhatsApp. (S) Status: bereits auf main; `favicon.svg`, `apple-touch-icon.png`, `og.jpg`/`og-en.jpg` mit Open-Graph-Angaben [dc-task:0161426152]
117. ✅ 🟠 PWA: installierbar, offline mit Cache. (M) Status: bereits auf main; `manifest.webmanifest` und `sw.js`; im Build in Chromium installierbar und offline geladen [dc-task:1656558055]
118. ✅ 🟠 Leerer Zustand mit Beispielbild statt nur Text. (S) Status: bereits auf main; vor der ersten Suche stehen unter „Beliebte Ziele“ Fotos der Städte [dc-task:3204927964]
119. ✅ 🟠 Onboarding in 3 Schritten für Erstnutzer. (S) Status: bereits auf main; Karte „So funktioniert's“ mit drei Schritten vor der ersten Suche [dc-task:3386948205]
120. ✅ 🟠 Ergebnis als PDF/Bild exportieren für den Gruppenchat. (S) Status: bereits auf main; je Viertel „Bild für den Gruppenchat“ (PNG teilen oder speichern), dazu „Drucken“ (PDF) [dc-task:0858753818]
121. [x] 🟠 „In Google Maps öffnen“ pro Viertel. (S) Status: PR, Link „Google Maps ↗“ auf jeder Viertel-Karte [dc-task:3259392434]
122. [x] 🟠 Zusätzliche Such-Links: Booking.com, Vrbo, Hostelworld (für Budget-Gruppen). (S) Status: PR (Links unter jeder Viertelkarte; Hostelworld nur unter 50 € pro Person und Nacht oder mit Typ Backpacker, ohne Kinder). [dc-task:3760433485]
123. [x] 🟡 (Runde 4: Hinweis beim Hinzufügen der 17. Person) 🟠 Personenzahl > 16: Hinweis „zwei Unterkünfte nebeneinander suchen“. (S) Status: bereits auf main (`guestWarn` in web/app.js: Hinweis ab der 17. Person, Kinder zählen mit). [dc-task:1751780868]
124. [x] 🟠 Kinder/Haustiere als Felder, an Such-Link übergeben. (S) Status: PR (Kinder waren schon auf main; neu: Feld „Haustiere“, geht als `pets` an die Airbnb-Suche). [dc-task:0497684615]
125. [x] 🟠 Mindest-Schlafzimmer/Betten an Such-Link übergeben (Parameter prüfen). (S) Status: bereits auf main (Haken „Mindest-Schlafzimmer“ → `min_bedrooms`; `min_beds` bewusst nicht, da Paare ein Bett teilen). [dc-task:2762691264]
126. [x] 🟠 Unterkunftstyp (ganze Unterkunft) an Such-Link übergeben. (S) Status: bereits auf main (Wunsch „Ganze Unterkunft“ → `room_types[]=Entire home/apt`). [dc-task:4075444430]
127. [x] 🟠 Animierte Rangliste beim Ändern der Gruppe. (S) Status: bereits auf main (FLIP-Animation in `renderResults`, web/app.js; aus bei reduzierter Bewegung). [dc-task:1945350654]
128. ✅ 🟠 Tastaturkürzel: Enter im Stadtfeld startet Suche. (S)
129. ✅ 🟠 Ergebnisse ohne Neuladen neu berechnen, wenn Gruppe geändert wird (Daten sind ja schon da). (S)
130. [x] 🟡 (Runde 4: Karte einklappbar, größere Tippflächen; Formular nicht schrittweise) 🟠 Mobile: Karte oben einklappbar, Formular als Schritt-für-Schritt. (S) Status: PR (Karte einklappbar war schon auf main; neu: unter 900 px Formular in drei Schritten Reise/Gruppe/Unterkunft, Suchen geht aus jedem Schritt). [dc-task:0407511531]
131. [x] 🟠 Typografie/Branding: Logo, eigene Schrift, Farbsystem. (S) Status: bereits auf main (Haus-Logo, selbst gehostete Schrift Inter, Farbvariablen für Hell und Dunkel samt `--brand`). [dc-task:1437241848]
132. [x] 🟠 Mehr Ergebnisse laden (Top 8 → 20). (S) Status: bereits auf main (Knopf „weitere Viertel anzeigen“ lädt je 8 nach, auch über 20 hinaus). [dc-task:2743639459]
133. [x] 🟠 Filter „nur Viertel mit Strand“, „nur mit U-Bahn“. (S) Status: PR (zwei Haken unter „Weitere Einstellungen“: Strand bis 2 km, U-Bahn-Eingang bis 800 m). [dc-task:4108559837]
134. ✅ 🟠 Hinweis auf Datenquellen und Grenzen direkt in der App (Info-Dialog). (S) Status: PR (Knopf „Datenquellen und Grenzen“ in web/app.html, DE und EN) [dc-task:3506405687]
135. ✅ 🟠 Feedback-Knopf „Empfehlung passt nicht“ → verbessert Gewichte. (M) Status: PR („Passt nicht?“ an jeder Viertelkarte: „zu viel“ oder „zu wenig“ ändert die Gewichte, mit Rückgängig) [dc-task:2576797147]

## 4. Barrierefreiheit 🟠

136. ✅ 🟠 `#status` als `role="status" aria-live="polite"`, damit Screenreader Fortschritt vorlesen. (S)
137. ✅ (Runde 4) 🟠 Ergebnisliste mit Überschriften-Hierarchie und `aria-label` pro Karte. (S)
138. ✅ (Runde 4) 🟠 Chips nicht nur über Farbe (niedrig/hoch) unterscheiden – Symbol ergänzen. (S)
139. ✅ 🟠 Farbkontrast prüfen (`--muted` auf `--bg`, Warn-Orange). (S) Status: PR (--good hell dunkler, rote Fehlerschrift im Dunkeln heller, Druck aus Dunkel mit hellen Farben; `--muted` und Warn-Orange bestanden; Test dc-app-kontrast) [dc-task:2298449390]
140. ✅ 🟠 Sichtbarer Fokusrahmen für alle Knöpfe. (S)
141. ✅ (Runde 4: Liste ist gleichwertige Alternative) 🟠 Karte per Tastatur bedienbar oder Liste als gleichwertige Alternative. (S)
142. ✅ (Runde 4) 🟠 Entfernen-Knopf ✕ mit Personennamen im `aria-label`. (S)
143. ✅ 🟠 `prefers-reduced-motion` respektieren. (S) Status: PR (CSS-Regeln standen auf main; neu: auch die zwei weichen Sprünge in app.js und Leaflets Zoom-Animationen) [dc-task:1926974738]
144. ✅ 🟠 Overlay der Erweiterung per Tastatur erreichbar, mit `role="dialog"`. (S) Status: PR (Alt+Shift+P springt ins Panel und zurück; `role` bleibt bewusst `region`, weil R6-73 `dialog` für das nicht-modale Panel verworfen hat) [dc-task:4224983581]
145. ✅ 🟠 Popup-Tabs als echte `role="tablist"`. (S)

## 5. Performance ⚡

146. ✅ 🟠 `scoreAreas` vergleicht jedes Viertel mit jedem Ort (251 × 14 288 = 3,6 Mio. Rechnungen). Bei Großstädten 50 Mio. Raster-Index nutzen. (S) Status: erledigt, bereits auf main (Raster in `scoreAreas`, web/scoring.js) [dc-task:1326086769]
147. ✅ 🟠 Berechnung in einen Web Worker, damit die Seite nicht einfriert. (S) Status: erledigt, bereits auf main (web/score-worker.js, ab 200 000 Viertel × Orte; IDEEN-runde4 1005) [dc-task:3008418823]
148. ✅ 🟠 Cache in IndexedDB statt `localStorage` (größer, asynchron). (S) Status: PR (web/city-cache.js; ohne IndexedDB weiter localStorage, alte Einträge ziehen um) [dc-task:2699216369]
149. ✅ 🟠 Cache komprimiert speichern (CompressionStream). (S) Status: PR (gzip in IndexedDB, etwa ein Viertel bis ein Sechstel der Größe; der localStorage-Rückfall bleibt Klartext) [dc-task:1846762597]
150. 🟠 Serverseitiger Cache auf Vercel (Funktion + Blob/Runtime-Cache), dann fragt nicht jeder Nutzer Overpass ab. (M) [rejected: widerspricht „kein Server“ (CONTRIBUTING.md, PRIVACY.md), braucht Funktion, Blob-Speicher und Deploy-Einstellungen; alle Orts-Suchen liefen dann über uns und über wenige Vercel-IPs gegen die Overpass-Limits. Beliebte Städte sind schon vorab geladen.] [dc-task:3800900893]
151. 🟠 Overpass-Abfrage aufteilen: erst Viertel, dann POIs nur um die Viertel. (S) [rejected: Die Abfrage holt alles in einer Anfrage je Stadt. In 18 Vorab-Städten liegen nur 0–8 % der Orte weiter als 2 km von einem Viertel, die Ersparnis ist also klein; eine zweite Anfrage belastet die freiwilligen Overpass-Server zusätzlich, und dem Punkt-Check und der Heatmap würden Orte zwischen den Vierteln fehlen] [dc-task:3343047569]
152. ✅ 🟠 Leaflet nur laden, wenn Ergebnisse da sind. (S) [x] Status: erledigt, bereits auf main (loadLeaflet in web/app.js lädt Skript und Stylesheet erst beim ersten Kartenbedarf, bei zugeklappter Karte gar nicht; während der Suche zeigt die offene Karte schon die Stadt) [dc-task:0208238782]
153. ✅ 🟠 Cache-Header für statische Dateien in `vercel.ts`. (S) [x] Status: erledigt, bereits auf main (web/vercel.json setzt Cache-Control für Schriften, Bibliotheken, Bilder, Daten, Skripte und Stylesheets) [dc-task:3610583179]
154. ✅ 🟠 Content-Script nur aktiv auf relevanten Seiten, sonst sofort beenden. (S) [x] Status: erledigt, bereits auf main (exclude_matches im Manifest; auf anderen Airbnb-Seiten als Suche, Wunschliste und Unterkunft hängt content-common.js den Beobachter ab. Ganz beenden geht nicht, Airbnb wechselt ohne Neuladen auf diese Seiten) [dc-task:2353870211]
155. 🟠 Popup: Liste virtualisieren ab 500 Einträgen. (S) [rejected: Das Popup zeigt je Liste höchstens 100 Zeilen und darunter „{n} weitere, Suche verfeinern“; 500 Zeilen entstehen nie] [dc-task:3474653667]

## 6. Sicherheit und Datenschutz 🔒

156. ✅ 🟠 Content-Security-Policy-Header auf Vercel (nur unpkg, OSM, Overpass erlauben). (S) [x] Status: erledigt, bereits auf main (CSP je Route in web/vercel.json; unpkg ist nicht mehr nötig, Leaflet liegt unter web/vendor) [dc-task:2425271906]
157. ✅ 🟠 Weitere Header: `X-Content-Type-Options`, `Referrer-Policy`, `Permissions-Policy`. (S) [x] Status: erledigt, bereits auf main (web/vercel.json setzt X-Content-Type-Options, Referrer-Policy und Permissions-Policy) [dc-task:0792047437]
158. ✅ 🟠 Inline-Styles in der Erweiterung in eine CSS-Datei mit Shadow DOM verschieben (keine Konflikte mit Airbnb-CSS, kein Stil-Leck). (S)
159. ✅ 🟠 Datenschutzerklärung (nötig für Chrome Web Store, auch wenn alles lokal ist). (S) [x] Status: erledigt, bereits auf main (web/datenschutz.html, web/en/privacy.html und PRIVACY.md) [dc-task:3492299381]
160. 🟠 Impressum auf der Website (deutsches Recht, sobald öffentlich beworben). (S) [rejected: Seite web/impressum.html und Footer-Links sind auf main. Es fehlen nur Name, Anschrift und Kontakt, die nur der Betreiber eintragen kann (#377); deploy.sh und Release brechen bis dahin ab] [dc-task:3254614002]
161. ✅ 🟠 „Alle Daten löschen“-Knopf im Popup. (S)
162. ✅ 🟠 Import der eigenen Daten (JSON) für Gerätewechsel. (S)
163. ✅ 🟠 Keine Airbnb-Bilder im Popup laden, wenn Nutzer das nicht will (Tracking über Bild-CDN). (S) [x] Status: erledigt, bereits auf main (Schalter „Fotos im Panel und Popup“ im Popup; ist er aus oder die Blindverkostung an, wird kein Bild vom Airbnb-CDN geladen) [dc-task:3870963435]
164. [x] 🟠 Hinweis „nicht mit Airbnb verbunden“ auch in der Web-App und im Store-Eintrag. (S) Status: erledigt, bereits auf main (Fußzeile von web/app.html und web/en/app.html, Startseite, Stadtseiten, STORE.md deutsch und englisch) [dc-task:2721356607]
165. [x] 🟠 Markenrecht: Button-Text „auf Airbnb ansehen“ ist ok, aber kein Airbnb-Logo, keine Farbe nachahmen. (S) Status: erledigt, bereits auf main (eigenes violettes Zeichen, kein Airbnb-Logo, keine Airbnb-Farbe im Code; Regel für den Store in STORE.md) [dc-task:3136989420]
166. [x] 🟠 Nominatim-Nutzungsrichtlinie einhalten: max. 1 Anfrage/s, kein Autocomplete im Sekundentakt. (S) Status: PR, Ortssuche höchstens 1 Anfrage pro Sekunde und Treffer im Arbeitsspeicher; keine Autovervollständigung [dc-task:3976443630]
167. [x] 🟠 OSM-Attribution auch im Ergebnis-Export. (S) Status: PR, Quelle mit © und ODbL auch auf der Bildkarte, im kopierten Text und in der Druckansicht (GeoJSON, KML, Steckbrief und Story-Bild hatten sie schon) [dc-task:3368993159]
168. [x] 🟠 Dependabot/Renovate für Leaflet-Version. (S) Status: erledigt, bereits auf main (Dependabot sieht die mitgelieferte Kopie nicht; stattdessen prüft der CI-Job „vendor“ Leaflet wöchentlich gegen npm, .github/scripts/check-vendor.mjs) [dc-task:0996290012]
169. [x] 🟠 Commit-E-Mail: GitHub-noreply-Adresse statt privater Mail für künftige Commits. (S) Status: erledigt, bereits auf main (.githooks/pre-commit verlangt eine noreply-Adresse, nach `npm run setup`; siehe 378). In GitHub selbst zusätzlich „Keep my email addresses private“ einschalten [dc-task:3161939383]

## 7. Chrome-Erweiterung: Verbesserungen 🧩

170. [rejected: das Plugin ist auf /trips* bewusst ausgeschlossen (R8 E5, Datensparsamkeit, per Test gesichert); „wo war ich schon“ deckt die Markierung „gebucht“ ab] 🟠 Eigene Reisen erfassen: Seite „Reisen“ auslesen, wenn du sie öffnest → „wo war ich schon“. (S) [dc-task:1588373651]
171. [x] 🟠 Wunschlisten auslesen, wenn du sie öffnest. (S) Status: erledigt, bereits auf main (geöffnete Wunschlisten /wishlists/<id> werden gelesen und bewertet, Herz-Zustand inklusive) [dc-task:1647126304]
172. [rejected: Aufbau der Seite mit eigenen Bewertungen ist ohne Airbnb-Konto nicht prüfbar, und ohne sicheren Bezug zur Unterkunft wäre es kein Geschmackssignal; 👍/👎, 1–5 Sterne, Etiketten und Notizen liefern das schon. Mit einer gespeicherten Beispielseite neu prüfen] 🟠 Eigene geschriebene Bewertungen auslesen → stärkstes Geschmackssignal. (S) [dc-task:0992220180]
173. ✅ 🟠 Suchseiten bewerten (siehe Abschnitt 0). (M)
174. ✅ 🟠 Viertel-Score direkt auf der Unterkunftsseite (scoring.js einbinden, Gruppe aus der Web-App übernehmen). (M) Status: erledigt, bereits auf main (die Web-App rechnet die Viertel-Wertung mit scoring.js und gibt sie samt Gruppe über bridge.js ans Plugin; die Unterkunftsseite zeigt „Viertel X: N/100 für eure Gruppe“. scoring.js selbst muss nicht ins Plugin) [dc-task:2724138105]
175. ✅ 🟠 Gruppe zwischen Web-App und Plugin synchronisieren (`bridge.js` liest auf der StayMatch-Seite deren `localStorage`; nicht über `externally_connectable`). (S)
176. ✅ 🟠 Overlay minimieren, verschieben, Position merken. (S) Status: erledigt, bereits auf main (Panel einklappen wird je Fläche gemerkt, Kopfzeile ziehen und ⇆ andocken, Position in settings.panelPos) [dc-task:1884879042]
177. ✅ 🟠 Overlay im Dark Mode. (S)
178. ✅ 🟠 Overlay per Popup wieder einblenden. (S) Status: PR, Knopf „Panel auf der Seite einblenden“ im Popup [dc-task:4266946562]
179. ✅ 🟠 Tags statt freier Notiz („Balkon“, „Pool“, „zu weit weg“). (S) Status: PR, Ein-Klick-Etiketten „Balkon“, „Pool“, „zu weit weg“ neben eigenen Etiketten; die Notiz bleibt [dc-task:4030964242]
180. ✅ 🟠 Sterne 1–5 statt nur 👍/👎. (S) Status: PR, 5 Sterne auf der Unterkunftsseite zusätzlich zu 👍/👎 (4–5 zählt wie 👍, 1–2 wie 👎), sichtbar im Popup und in der CSV [dc-task:2557616999]
181. ✅ 🟠 Gruppen-Abstimmung: Unterkunft an Freunde schicken, jeder stimmt ab. (M) Status: PR, Knopf „Zur Gruppen-Abstimmung“ kopiert einen Link auf web/abstimmung.html; jede Person stimmt ab und schickt den Link zurück, ohne Server [dc-task:0027269344]
182. ✅ 🟠 Ausstattung auslesen (WLAN, Küche, Parkplatz, Klima, Pool, Waschmaschine). (S) Status: PR, Zeile „Ausstattung“ auf der Unterkunftsseite (WLAN, Küche, Parkplatz, Klimaanlage, Pool, Waschmaschine) [dc-task:1292106132]
183. ✅ 🟠 Anzahl Betten/Schlafzimmer/Bäder auslesen und mit Gruppengröße vergleichen. (S)
184. ✅ 🟠 „Betten-Check“: 5 Leute, aber nur 1 Doppelbett + Sofa → Warnung. (S)
185. ✅ 🟠 Stornobedingungen erkennen und anzeigen. (S) Status: erledigt, bereits auf main (P.cancellation liest den Storno-Abschnitt, Faktenzeile mit Frist, Warnung kurz vor Ablauf, optionale Erinnerung) [dc-task:3770205225]
186. ✅ 🟠 Hausregeln erkennen („keine Partys“ → Warnung für Party-Gruppe!). (S)
187. ✅ 🟠 Gastgeber-Infos: Superhost, Antwortrate, seit wann dabei. (S) Status: PR, Antwortrate und „Gastgeber seit“ in der Faktenzeile neben Superhost [dc-task:3930687455]
188. ✅ 🟠 Bewertungs-Zusammenfassung mit KI (Claude) – „3 von 20 erwähnen Lärm nachts“. (M) Status: PR, „Von 20 gelesenen Bewertungen erwähnen: 3 ‚laut‘“, gezählt auf dem Gerät. Die Zusammenfassung über die Claude-API ist verworfen: bräuchte einen Schlüssel, schickte Bewertungstexte fremder Gäste an einen Server und bräche „keine Anfragen“ [dc-task:0045042531]
189. ✅ 🟠 Bewertungen nach Datum gewichten (neuere zählen mehr). (S) Status: PR, neuere Bewertungen zählen beim Sortieren der Stichworte mehr; Mängel nur aus Bewertungen über 2 Jahre warnen nicht mehr [dc-task:1559117331]
190. [x] 🟠 Bewertungen nach Gruppenreisen filtern („mit Freunden“, „Gruppe“). (S) Status: PR – Abschnitt „Stimmen von Gruppen“ auf der Unterkunftsseite (nur die gelesenen Bewertungen). [dc-task:2669953778]
191. ✅ 🟠 Preisverlauf: Preis bei jedem Besuch speichern → „seit gestern 12 % teurer“. (S)
192. [x] 🟠 Preisalarm: Benachrichtigung, wenn eine gemerkte Unterkunft günstiger wird (nur wenn du die Seite öffnest – oder über offizielle API). (M) Status: PR – Preisalarm beim selbst geöffneten Besuch einer 👍-Unterkunft (Popup, Panel, Benachrichtigung als Opt-in). [dc-task:4174746632]
193. [x] 🟠 Vergleichstabelle der gemerkten Unterkünfte im Popup. (S) Status: erledigt, bereits auf main (popup.js compareTable, Reiter „Gefällt mir“ → „Vergleichen“). [dc-task:3640309737]
194. [x] 🟠 Gemerkte Unterkünfte auf einer Karte im Popup/Options-Seite. (M) Status: erledigt, bereits auf main (popup.js miniMap: Lageskizze der gemerkten Unterkünfte im Popup, bewusst ohne Kartenkacheln, da keine Netzanfragen). [dc-task:1232257878]
195. ✅ 🟠 Export als CSV/Google-Sheets. (S)
196. [x] 🟠 Sync über `chrome.storage.sync` (klein) oder Konto. (M) Status: PR #300 (offen) – Abgleich der Einstellungen über chrome.storage.sync; hier nicht doppelt gebaut. [dc-task:1775622575]
197. [x] 🟠 Options-Seite (Sprache, Währung, Overlay an/aus). (S) Status: PR – Options-Seite hat Sprache (schon da), Overlay an/aus und Punkte an/aus. Keine Währungswahl: StayMatch übernimmt die Währung der Airbnb-Seite, Umrechnen bräuchte Kurse aus dem Netz. [dc-task:0790916207]
198. [x] 🟠 Firefox-/Edge-/Safari-Version (gleiche Codebasis, WebExtensions). (M) Status: PR – Edge: Chrome-ZIP, Safari: scripts/build-safari.sh, Firefox: neu scripts/build-firefox.sh. Noch nicht in einem echten Firefox getestet. [dc-task:2316019779]
199. [x] 🟠 Chrome Web Store veröffentlichen (Icons, Screenshots, Beschreibung, Datenschutz). (M) Status: Icons, Texte und Datenschutz auf main (STORE.md), Screenshots im offenen PR #224. Einreichen im Entwicklerkonto (5 USD) bleibt Handarbeit. [dc-task:0714475298]
200. [x] 🟠 Content-Script robust: mehrere Selektoren, Fehler-Telemetrie lokal, Selbsttest-Seite. (S) Status: PR – Ersatz-Selektoren für Karte und Unterkunftsseite (ungeprüft live), lokale Fehlerliste, Selbsttest-Seite (Optionen). [dc-task:4242410546]
201. [x] 🟠 Fake-Bewertungs-Indikator: viele 5-Sterne in kurzer Zeit, kurze generische Texte. (M) Status: PR – auf main: Top-Note bei wenigen Bewertungen und doppelte Texte; neu (extension/fakecheck.js): 5-Sterne-Häufung in einem Monat und kurze Allerweltstexte. Datums-/Sterneformat ungeprüft live. [dc-task:2297281532]
202. ✅ (Status: PR. Anzahl gab es schon (R6-29); neu: Hinweis, wenn in den beschrifteten Fotos kein Bad oder Schlafzimmer vorkommt, ungeprüft live) [dc-task:2537904040] 🟠 Fotos-Check: Anzahl Fotos, fehlen Bad/Schlafzimmer-Fotos? (S)
203. ✅ 🟠 „Schon gesehen“-Markierung auf Suchergebnis-Karten. (S)
204. ✅ 🟠 Ausgeblendete Unterkünfte (👎) in Suchergebnissen verstecken. (S)
205. ✅ (als Alt+Shift+L/N/M/V/K, weil Alt+L/D im Browser belegt sein kann) 🟠 Tastenkürzel (z. B. Alt+L = gefällt mir). (S)
206. ✅ (Status: PR. In den Optionen wählbar: Treffer der Suche (Standard) oder 👍 dieser Reise) [dc-task:2980745149] 🟠 Badge-Zähler am Plugin-Icon (Anzahl 👍 dieser Reise). (S)
207. ✅ (Status: schon auf main: freie Etiketten je Unterkunft, z. B. „Barcelona Mai“, mit Filter und Suche im Popup) [dc-task:0858526240] 🟠 Unterkünfte einer Reise zuordnen („Barcelona Mai“). (S)

## 8. Repo, Tests, CI, Doku 📦

208. ✅ (Status: PR. `dev` und `test` gab es schon, `lint` neu) [dc-task:2602883836] 🟠 `package.json` mit Skripten `dev`, `test`, `lint`. (S)
209. ✅ (Status: PR. ESLint mit Fehler-Regeln in `npm run lint` und CI) [rejected: Prettier – würde fast jede Datei umformatieren und mit allen offenen PRs kollidieren] [dc-task:1117735957] 🟠 ESLint + Prettier. (S)
210. ✅ 🟠 GitHub Actions: Syntax-Check, Tests, Manifest-Validierung bei jedem PR. (S)
211. ✅ (Status: PR. `.github/scripts/e2e-csv.mjs` in CI: Erfolg und überlastete Server) [dc-task:1057236242] 🟠 Playwright-Test der Web-App mit Test-CSV statt Live-Overpass. (M)
212. ✅ (Status: PR. `tests/local-airbnb.test.js` liest selbst gespeicherte Seiten aus `tests/local/airbnb/`, gitignoriert) [dc-task:2732271553] 🟠 Test-HTML einer Airbnb-Seite (selbst gespeichert, nicht ins Repo – Urheberrecht) für lokale Plugin-Tests. (S)
213. ✅ (Status: PR. Live-Link und Badges gab es schon; Screenshot neu) [dc-task:2016100385] 🟠 README: Live-Link, Screenshot/GIF, Badges. (S)
214. ✅ (Status: schon auf main: `README.md` ist englisch, `README.de.md` deutsch) [dc-task:0746589565] 🟠 README auf Englisch zusätzlich (internationale Mitwirkende). (S)
215. ✅ (Status: schon auf main: `CONTRIBUTING.md`, `.github/ISSUE_TEMPLATE/`, `.github/pull_request_template.md`) [dc-task:0305409632] 🟠 `CONTRIBUTING.md`, Issue- und PR-Vorlagen. (S)
216. ✅ 🟠 `CODE_OF_CONDUCT.md`. (S) Status: erledigt, bereits auf main (CODE_OF_CONDUCT.md mit Meldeweg) [dc-task:3816234349]
217. 🟠 GitHub-Topics setzen (travel, osm, chrome-extension, group-travel). (S) Offen: travel, chrome-extension und openstreetmap sind gesetzt, nur „group-travel“ fehlt. Aus der Cloud-Sitzung nicht setzbar (GitHub-Schreibzugriff auf Topics gesperrt); von Hand: Repo-Seite → Zahnrad neben „About“ → Topics. [dc-task:1539584091]
218. ✅ 🟠 Releases mit fertigem Plugin-ZIP. (S) Status: erledigt, bereits auf main (.github/workflows/release.yml baut bei einem Tag v* das ZIP und legt einen Release-Entwurf an). Noch kein Release veröffentlicht: erst web/impressum.html ausfüllen (der Workflow bricht bei „TODO Nutzer“ ab), dann taggen und den Entwurf von Hand veröffentlichen [dc-task:0444747357]
219. ✅ 🟠 `CHANGELOG.md`. (S) Status: erledigt, bereits auf main (CHANGELOG.md nach Keep a Changelog, daraus web/feed.xml) [dc-task:0657738436]
220. ✅ 🟠 Gemeinsamen Code (scoring.js) einmal pflegen, per Build-Schritt ins Plugin kopieren. (S) Status: erledigt, bereits auf main (gemeinsamer Code liegt in shared/, scripts/sync-core.mjs kopiert ihn ins Plugin, die CI prüft die Kopien). scoring.js wird nicht kopiert: das Plugin bekommt die fertigen Wertungen aus der Web-App (siehe 174) [dc-task:3509514305]
221. ✅ 🟠 TypeScript oder JSDoc-Typen. (M) Status: PR, JSDoc-Typen für Unterkunft, Such-Angaben, Viertel und Reise in types/staymatch.d.ts; parse.js, rank.js und bridge.js werden mit `npm run check:types` geprüft, auch in der CI [dc-task:0338123998]
222. [rejected: erst sinnvoll mit einem zweiten Portal (siehe 527). Der Umzug von web/, extension/ und shared/ beträfe fast jede Datei, die Deploy-Skripte und alle offenen PRs; shared/ mit sync-core trennt den Kern bereits] 🟠 Ordnerstruktur `packages/core`, `apps/web`, `apps/extension`. (S) [dc-task:1231646720]
223. ✅ 🟠 `vercel.ts` mit Headers und Rewrites. (S) Status: erledigt, bereits auf main als web/vercel.json (Sicherheits- und Cache-Header, cleanUrls, Weiterleitungen; siehe 514). Ein Umbau auf vercel.ts brächte nichts Neues [dc-task:0766015232]
224. ✅ 🟠 Eigene Domain (z. B. staymatch.app – Verfügbarkeit prüfen). (S) Status: erledigt, bereits auf main: die Seite läuft unter staymatch.pro (canonical, Sitemap, Plugin-Brücke). staymatch.app wurde nicht geprüft, weil nicht mehr nötig [dc-task:2528513010]
225. [x] 🟠 Lighthouse-Check in CI. (S) Status: erledigt, bereits auf main (.github/workflows/audit.yml fährt Lighthouse wöchentlich und von Hand gegen die Live-Seite, ohne PRs zu blockieren; siehe auch #518) [dc-task:3080862957]
226. 🟠 KONZEPT.md um Architekturdiagramm ergänzen. (S) [x] Status: PR; Mermaid-Diagramm im Abschnitt „Architektur“. [dc-task:2081143010]
227. 🟠 Datenquellen-Lizenzen dokumentieren (ODbL-Pflichten bei Weitergabe von Daten). (S) [x] Status: PR; THIRD_PARTY.md, Abschnitt „Weitergabe von Daten“. [dc-task:2922946429]
228. 🟠 graphify-Graph für das Repo, sobald es wächst. (S) [rejected: Ein eingecheckter, erzeugter Graph veraltet mit jedem Merge und erzeugt bei vielen parallelen PRs Konflikte. Wer ihn braucht, erzeugt ihn lokal; das Architekturbild steht in KONZEPT.md.] [dc-task:1030025777]

## 9. Features für die Gruppe 👯

229. ✅ 🟢 **Gruppen-Link:** Jeder öffnet den Link und stellt seine Vorlieben selbst ein. (M) Status: PR, bereits auf main (`#p=`-Wunsch-Links in web/gruppe.js, zusammengeführt ohne Server) [dc-task:2905479099]
230. 🟢 Live-Abstimmung über Viertel (Daumen, Ranking, Punkte verteilen). (M) [x] Status: PR; Daumen, Rangliste und 10 Punkte unter den Ergebnissen, Stimmen reisen per Link (ohne Server, daher kein Abgleich in Echtzeit zwischen Geräten). [dc-task:1836175830]
231. 🟢 Abstimmung über Unterkünfte mit Kommentaren. (M) [x] Status: PR; neue Seite /wahl: mehrere Airbnb-Links, 👍/👎 und Kommentare, alles per Link ohne Server. [dc-task:1853166786]
232. 🟢 Persönlichkeits-Quiz (5 Fragen) statt Typ wählen: „Freitag 23 Uhr bist du …“ (S) [x] Status: PR; „5 Fragen statt Typ wählen“ unter den Personen, setzt Typ und Mischtyp. [dc-task:3150721535]
233. 🟢 Gruppen-Profil als Grafik („Eure Gruppe ist 40 % Party, 40 % Chill, 20 % Kultur“). (S) [x] Status: PR; Balken mit Legende über den Ergebnissen ab zwei Personen. [dc-task:2683939111]
234. 🟢 Konflikt-Anzeige: „Lena und Jonas wollen Gegensätzliches – Kompromiss-Viertel: Gràcia“. (S) [x] Schon auf main: Kasten „Gegenspieler“ in web/app-more.js (R5-160) nennt das gegensätzliche Paar und das Kompromiss-Viertel, dazu die Konfliktliste (groupConflicts) in app-extra.js. [dc-task:2145467381]
235. 🟢 „Split-Stay“: zwei Unterkünfte in zwei Vierteln nah beieinander, wenn kein Kompromiss gut ist. (M) [x] Status: PR; Vorschlag unter den Ergebnissen, wenn kein Viertel allen gut passt (höchstens 1,5 km auseinander). [dc-task:4085366033]
236. 🟢 „Hälfte-Hälfte“: 2 Nächte im Party-Viertel, 2 im ruhigen. (M) [x] Status: PR; bei gegensätzlichen Wünschen je ein Viertel für eine Hälfte der Nächte, mit eigenen Airbnb-Links. [dc-task:1682574057]
237. [x] 🟢 Kosten fair aufteilen: größeres Zimmer zahlt mehr (Zimmer-Auktion/„Rent Divider“). (M) Status: PR, Seite /planen: Aufteilung nach Zimmergröße oder neidfreie Zimmer-Auktion [dc-task:2264555562]
238. [x] 🟢 Zimmer-Verteilung: wer schläft wo (Schnarcher, Paare, Frühaufsteher). (S) Status: PR, Seite /planen: Vorschlag aus Schlafplätzen, Schnarchen, leichtem Schlaf, Rhythmus und Paaren [dc-task:0299479412]
239. [x] 🟢 Splitwise-Export oder eigene Kostenliste. (M) Status: PR, Seite /planen: Kostenliste mit Ausgleich und CSV im Splitwise-Format [dc-task:1731892565]
240. [x] 🟢 Budget pro Person unterschiedlich (einer kann weniger) → passende Unterkunft. (S) Status: PR, Seite /planen: Höchstbetrag je Person, Anteile und Airbnb-Suche mit passendem Höchstpreis [dc-task:2915809912]
241. [x] 🟢 Anreise von verschiedenen Städten: wer fliegt von wo, Treffpunkt optimieren. (L) Status: PR, Seite /planen: Entfernung, Reisezeit und CO₂ je Person und die fairsten Treffpunkte (Schätzung aus der Luftlinie; Flugpreise und Fahrpläne bräuchten einen Server) [dc-task:2689217132]
242. 🟢 Gruppenchat-Bot (WhatsApp/Telegram): „/staymatch Barcelona 5 Leute“. (L) [rejected: Ein Bot braucht einen dauerhaft laufenden Server, ein Bot-Token bzw. ein WhatsApp-Business-Konto und bekäme Nachrichten der Gruppe; StayMatch ist statisch, ohne Server und ohne Schlüssel. Für den Gruppenchat gibt es die Links zum Teilen] [dc-task:0952779879]
243. [x] 🟢 Termin-Umfrage: welcher Zeitraum passt allen (wie Doodle) + günstigste Woche. (M) Status: PR, Seite /planen: freie Zeiträume je Person, beste Termine, Airbnb-Link je Termin; die günstigste Woche ergibt sich aus selbst eingetragenen Preisen, weil StayMatch keine Preise kennt [dc-task:2156206578]
244. [x] 🟢 „Wer organisiert?“-Aufgabenliste (buchen, Anreise, Einkauf). (S) Status: PR, Seite /planen: Aufgaben mit Zuständigen, abhaken, als Text kopieren [dc-task:2815864323]
245. [x] 🟢 Packliste je nach Zielort und Aktivitäten. (S) Status: PR, Seite /planen: Liste nach Ziel, Monat, Dauer und Aktivitäten, abhaken und kopieren [dc-task:3955414841]
246. [x] 🟢 Gemeinsamer Countdown bis zur Reise. (S) Status: PR (Viertel-Finder, „Rund um die Reise“) – Geprüft: auf main (#318, web/app-reise.js). [dc-task:1941226919]
247. ✅ 🟢 Anlass-Vorlagen: Junggesellenabschied, Geburtstag, Firmen-Offsite, Familienurlaub, Pärchenurlaub. (S) Status: PR – Auswahl „Anlass“ über den Mitreisenden (web/reise.js). [dc-task:0972071493]
248. ✅ 🟢 Altersgerechte Vorschläge (Gruppe mit Kindern/Großeltern). (S) Status: PR – Feld „Großeltern (65+)“; mit Kindern oder Großeltern steht auf jeder Karte Lärm, Spielplätze, Bahnweg und Apotheke, das passendste Viertel ist benannt. [dc-task:0020735821]
249. ✅ 🟢 Rollen statt Typen für Firmen-Offsite (Arbeitsplatz, Meetingraum, WLAN). (S) Status: PR – Beim Anlass Firmen-Offsite Rollen Arbeitsplatz, Meetingraum, WLAN statt Typen. [dc-task:3917472609]
250. ✅ 🟢 Nachträgliche Bewertung: „Wie zufrieden wart ihr mit Gràcia?“ → lernt für nächste Reise. (S) Status: PR – Nach der Abreise Frage mit 1–5 Sternen (auch „Wir waren dort“ je Karte); die Sterne verschieben die Gewichte begrenzt und abschaltbar. [dc-task:2423899140]

## 10. Features rund um Aktivitäten und Reise 🗺️

251. ✅ 🟢 Aktivitäten-Plan pro Tag passend zur Gruppe (Vormittag Sights, Nachmittag Strand, Abend Bar). (M) Status: PR – „Vor Ort planen“ je Viertel: Vormittag, Nachmittag, Abend aus den geladenen Orten, passend zu Gruppe und Alter. [dc-task:2505963961]
252. ✅ 🟢 Tagesroute zu Fuß zwischen Highlights. (M) Status: PR – Tagesroute im Plan „Vor Ort“: Start am Ankerpunkt oder in der Viertelmitte, Gehzeit geschätzt, Fußwege bei OpenStreetMap. [dc-task:0687028330]
253. ✅ 🟢 „Heute Abend“-Empfehlung: offene Bars in Laufweite der Unterkunft. (S) Status: PR – Im Plan „Vor Ort“ nach Klick: in Laufweite der Unterkunft (Ankerpunkt) offene Bars zur gewählten Uhrzeit. [dc-task:1003362802]
254. ✅ 🟢 Restaurant-Tipps für Gruppen (Tische für 5+, Reservierung). (M) Status: PR – Restaurants in Laufweite für die Gruppengröße: Reservierung, Plätze und Kontakt, soweit in OpenStreetMap eingetragen. [dc-task:0025951164]
255. ✅ 🟢 Clubs mit Dresscode/Eintritt/Gästeliste-Hinweisen (soweit Daten verfügbar). (M) Status: PR – Clubs bis 2 km mit Eintritt, Dresscode, Mindestalter und Zeiten, soweit in OpenStreetMap eingetragen; Gästeliste nur als Hinweis (keine Daten). [dc-task:3828504868]
256. ✅ 🟢 Free-Walking-Tours und kostenlose Museumstage. (M) Status: PR – Museen mit freiem Eintritt oder freien Zeiten (soweit eingetragen) und Suchlink für Free-Walking-Tours (keine Kartendaten). [dc-task:3968413454]
257. [x] 🟢 Tickets für Top-Sehenswürdigkeiten (Affiliate GetYourGuide/Viator). (M) Status: PR (Suchlinks zu GetYourGuide und Viator ohne Partner-Kennung). [rejected: Affiliate-Provision braucht Partnerkonten der Inhaberin, Impressum, PRIVACY/STORE-Text und Rechtsprüfung, siehe R5-181] – Geprüft: Suchlinks auf main (#318); Affiliate bleibt verworfen. [dc-task:2370403556]
258. [x] 🟢 Regenplan automatisch, wenn Wetter schlecht. (S) Status: PR (Regenplan mit Orten mit Dach; klappt von selbst auf, wenn das geladene Wetter nass ist. Das Wetter wird weiter erst auf Knopfdruck geladen). [dc-task:1611387615]
259. [x] 🟢 Sonnenuntergangs-Spots mit Uhrzeit. (S) Status: PR (Uhrzeit im Browser berechnet, Aussichtspunkte und Strände) – Geprüft: auf main (#318, web/app-reise.js). [dc-task:1910800612]
260. [x] 🟢 Aussichtspunkte und Fotospots (Instagram-tauglich). (S) Status: PR (Liste mit Kartenlinks; Kunstwerke nur, wo die Daten sie enthalten) – Geprüft: auf main (#318, web/app-reise.js). [dc-task:3136767732]
261. [x] 🟢 Strand-Score: Entfernung, Wasserqualität (EU-Badegewässer). (M) Status: PR (Strände nach Entfernung, Link zur EU-Badegewässerkarte). [rejected: eigene Wasserqualitäts-Wertung braucht EU-Daten als neuen Fremdhost samt CSP oder als neuen Datensatz, Entscheidung der Inhaberin] – Geprüft: Entfernung und Kartenlink auf main (#318); eigene Wasserqualitäts-Wertung bleibt verworfen. [dc-task:2755100292]
262. [x] 🟢 Tagesausflüge in der Umgebung (1 h Fahrzeit). (M) Status: PR (Städte und Burgen auf Knopfdruck, Fahrzeit geschätzt) – Geprüft: auf main (#318, web/app-reise.js). [dc-task:0295172748]
263. [x] 🟢 Nahverkehrs-Tickets: welches Ticket für 5 Leute 4 Tage am günstigsten. (M) Status: PR (Rechner mit selbst eingetragenen Preisen; StayMatch bringt keine Tarife mit) – Geprüft: auf main (#318, web/app-reise.js). [dc-task:3743058350]
264. [x] 🟢 Fahrrad-/Roller-Verleih in der Nähe. (S) Status: PR (auf Knopfdruck aus OpenStreetMap) – Geprüft: auf main (#318, web/app-reise.js). [dc-task:3749016303]
265. [x] 🟢 Supermarkt-Liste für die Ankunft. (S) Status: PR (Supermärkte in der Nähe und Einkaufsliste zum Abhaken) – Geprüft: auf main (#318, web/app-reise.js). [dc-task:2308883172]
266. 🟢 Lokale Notrufnummern, Apotheken, Krankenhaus in der Nähe. (S) Status: PR – Abschnitt „Ankunft & Sicherheit“ im Viertel-Finder (`web/app-way.js`) [dc-task:1816524706]
267. ✅ 🟢 Sprach-Spickzettel für die Gruppe. (S) Status: PR [dc-task:1100019961]
268. ✅ 🟢 Trinkgeld- und Benimm-Regeln je Land. (S) Status: PR [dc-task:1183782516]
269. ✅ 🟢 Lokale Events im Zeitraum (Konzerte, Märkte, Fußballspiele). (M) Status: PR (vorausgefüllte Suchlinks für Konzerte, Festivals, Märkte, Fußball; keine eigene Termindatenbank, da ohne API-Schlüssel nicht verfügbar) [dc-task:1769330102]
270. ✅ 🟢 Happy-Hour-Karte. (M) Status: PR [dc-task:2271718404]
271. ✅ 🟢 Karaoke, Escape Rooms, Bowling für Gruppen. (S) Status: PR [dc-task:3945897486]
272. ✅ 🟢 Wellness/Spa für Chill-Typen mit Gruppentarif. (S) Status: PR (Orte aus OpenStreetMap; Gruppentarife stehen dort nicht, Hinweis zum Nachfragen) [dc-task:3853984745]
273. ✅ 🟢 Sport-Events/Stadion-Touren. (S) Status: PR [dc-task:2914772902]
274. ✅ 🟢 Food-Touren und Kochkurse. (S) Status: PR [dc-task:1817775638]
275. ✅ 🟢 Bootstouren/Wassersport an der Küste. (S) Status: PR [dc-task:1305598718]
276. ✅ 🟢 Nachtbus/Nachtverkehr: Kommt die Party-Fraktion nachts heim? (M) Status: PR [dc-task:0756559694]
277. 🟢 Sicherheits-Heimweg: gut beleuchtete, belebte Straßen. (L) Status: PR – „Heimweg: beleuchtet und belebt“ im Viertel-Finder, gerechnet aus OSM (`lit`, Straßenart, Lokale am Weg); keine Kriminalitätsdaten [dc-task:2234808190]
278. 🟢 Flughafen-Transfer für die Gruppe (Taxi vs. Bahn vs. Shuttle). (S) Status: PR – Rechner im Viertel-Finder mit änderbaren, ungeprüften Richtwerten je Stadt [dc-task:2354340078]
279. 🟢 Gepäckaufbewahrung bei früher Ankunft. (S) Status: PR – Schließfächer aus OSM und Suchlink im Viertel-Finder [dc-task:3959504343]
280. 🟢 Itinerary als Kalender-Export (.ics). (S) Status: PR – Anreise, Abreise und eigene Termine als .ics im Viertel-Finder [dc-task:0639978639]

## 11. Unterkünfte und Preise 💶

281. 🟢 Beste Reisezeit finden: Preis-Kalender je Viertel (Daten aus Plugin-Besuchen oder Partner-API). (L) Status: PR – Preis-Kalender je Suchort in den Plugin-Optionen, aus den eigenen Suchen; keine Partner-API [dc-task:4047770793]
282. 🟢 Flexible Daten: „irgendwann im Mai, 4 Nächte“ → günstigster Zeitraum. (L) Status: PR – im Preis-Kalender der Plugin-Optionen: günstigster beobachteter Zeitraum, Such-Links für die übrigen [dc-task:0077978588]
283. 🟢 Ziel-Vorschlag: „Wir wissen noch nicht wohin“ → Städte-Ranking nach Gruppe und Budget. (L) Status: PR – `/vergleich` hatte das Gruppen-Ranking schon; neu sind Budget pro Person und geschätzte Kosten je Stadt [dc-task:3769328669]
284. 🟢 Städte-Vergleich: Barcelona vs. Lissabon vs. Prag für eure Gruppe. (M) Status: PR – Direktvergleich von zwei oder drei Städten auf `/vergleich` (die Rangliste aller Städte gab es schon) [dc-task:3950649149]
285. 🟢 Gesamtkosten-Rechner (Unterkunft + Flug + Essen + Ausgehen pro Person). (M) Status: PR – auf `/vergleich` je Stadt aufgeschlüsselt; Richtwerte ungeprüft, Flug selbst eingetragen [dc-task:3434272614]
286. [x] 🟢 Lebenshaltungs-Index (Bierpreis, Restaurantpreis) je Stadt. (M) Status: PR (Richtwerte für 18 Städte unter den Ergebnissen) [dc-task:0281394406]
287. [x] 🟢 Unterkunft vs. Hotel-Vergleich (bei 5 Leuten oft Apartment günstiger, bei 2 Hotel). (M) Status: PR (Rechner „Wohnung oder Hotel?“ unter den Ergebnissen) [dc-task:2160864119]
288. [x] 🟢 Hostel-Option für kleine Budgets. (S) Status: im offenen PR #297 (Hostelworld-Link unter 50 € pro Person und Nacht oder mit Typ Backpacker); Hostels im Umkreis nennt main schon [dc-task:2301221292]
289. [x] 🟢 Booking.com-/Vrbo-Ergebnisse parallel. (M) Status: Such-Links auf beide Portale im offenen PR #297 (IDEEN 122); das Auslesen ihrer Ergebnisse im Plugin ist der eigene Punkt IDEEN 397 [dc-task:0877511806]
290. [x] 🟢 „Last-Minute“-Modus. (M) Status: PR (Anreise in höchstens 7 Tagen: Hinweise und Sofortbuchung im Airbnb-Link; das Plugin nannte Last-Minute-Rabatte schon) [dc-task:4288398745]
291. [x] 🟢 Erkennung von Fake-Inseraten/Betrugsmustern (Preis viel zu niedrig, neue Accounts, Zahlung außerhalb). (M) Status: PR (Zahlung außerhalb und neue Konten waren schon da; neu: auffällig billig bei kaum Bewertungen) [dc-task:0588720233]
292. [x] 🟢 Hinweis auf lokale Regeln (Ferienwohnungs-Verbote, Touristensteuer). (S) Status: PR (Regel und Steuersatz für 18 Städte unter den Ergebnissen) [dc-task:3318925687]
293. [x] 🟢 Touristensteuer in den Gesamtpreis einrechnen. (S) Status: PR (Haken im Viertel-Finder: Budget, Airbnb-Link und Hotelvergleich rechnen sie mit) [dc-task:3782775397]
294. [x] 🟢 Check-in-Zeit vs. Ankunftszeit des Flugs. (S) Status: PR (Landezeit im Viertel-Finder; die Unterkunftsseite vergleicht mit dem Check-in des Inserats) [dc-task:3473385434]
295. [x] 🟢 Self-Check-in bevorzugen für späte Ankunft. (S) Status: PR (ab 21 Uhr filtert der Airbnb-Link auf Self-Check-in; die Unterkunftsseite meldet, wenn er fehlt) [dc-task:0723435821]
296. [x] 🟢 Lärm-Check per Lage (Hauptstraße, über Bar). (M) Status: PR, die Unterkunftsseite meldet laut Beschreibung „an der Hauptstraße“, „über einer Bar“ oder „im Ausgehviertel“ (Warnung beim Wunsch „ruhig“); Lärm je Viertel gab es schon [dc-task:0800428675]
297. [x] 🟢 Etage/Aufzug für Leute mit viel Gepäck. (S) Status: erledigt, bereits auf main: Wunsch „Aufzug“, Stockwerk ab 2 ohne Aufzug als Hinweis, Treppen aus Bewertungen (extension/extras.js, hints.js) [dc-task:1942987799]
298. [x] 🟢 Arbeitsplatz/WLAN-Speed für Remote-Worker. (S) Status: PR, die Unterkunftsseite zeigt ein im Inserat genanntes WLAN-Tempo und warnt unter 25 Mbit/s beim Wunsch WLAN/Arbeitsplatz (selbst gemessen wird nichts); Arbeitsplatz-Wunsch gab es schon [dc-task:1050819128]
299. [x] 🟢 Haustierfreundlich. (S) Status: erledigt, bereits auf main: Wunsch „Haustiere“, Verbot, Zahl-/Größengrenzen und Haustiergebühr (extension/extras.js); das Feld für den Such-Link steckt im offenen PR #297 [dc-task:0812663126]
300. [x] 🟢 Parkplatz für Anreise mit Auto. (S) Status: erledigt, bereits auf main: Wunsch „Parkplatz“, Hinweise „Parken kostet extra“ und „Garage“ (extension/extras.js) [dc-task:1564068157]

## 12. Kreative Ideen 💡

301. [rejected: ein Chat mit Claude braucht einen API-Schlüssel und damit einen eigenen Server, an den die Angaben der Gruppe gingen; die App ist statisch ohne Server (vgl. I-188). Die Gruppe lässt sich schon als Text eingeben (parseGroup), die Empfehlung rechnet der Viertel-Finder im Browser] 🟢 KI-Reiseberater (Claude) im Chat: „Wir sind 5, zwei wollen feiern …“ → komplette Empfehlung. (M)  [dc-task:2660332710]
302. [x] 🟢 Viertel-„Persönlichkeit“ als Steckbrief („Gràcia: hippe Plätze, kleine Bars, ruhig nach 1 Uhr“). (M) Status: PR, Zeile „Steckbrief“ auf jeder Viertel-Karte aus den Zahlen (stärkste Merkmale, nachts eher ruhig/laut als Schätzung; keine Aussage zu Uhrzeiten oder „hip“) [dc-task:2431634739]
303. [rejected: die Gruppen-Abstimmung /wahl im offenen PR #308 deckt das ab (mehrere Unterkünfte, 👍/👎 je Person, Stand nach Zustimmung); eine Wisch-Oberfläche wäre eine dritte Abstimmseite daneben] 🟢 „Tinder für Unterkünfte“: Gruppe swiped, Matches werden angezeigt. (M)  [dc-task:0422514033]
304. [x] 🟢 Glücksrad, wenn sich die Gruppe nicht einigen kann. (S) Status: PR, Glücksrad über die bis zu 3 besten Viertel im Viertel-Finder (ab 2 Personen) [dc-task:4060187671]
305. [x] 🟢 Viertel-Bingo für die Reise (Challenges). (S) Status: PR, 3×3-Karte je Viertel im Viertel-Finder, Häkchen bleiben im Browser [dc-task:3425984918]
306. [x] 🟢 Erinnerungs-Karte nach der Reise: wo wart ihr, Fotos, Bewertungen. (M) Status: PR, „Reise-Erinnerungen“ im Viertel-Finder mit Bild zum Herunterladen (`web/app-memory.js`) [dc-task:3023735376]
307. [x] 🟢 Reise-Wrapped am Jahresende („Du warst 4× in Party-Vierteln“). (S) Status: PR, „Dein Reisejahr“ unter den Reise-Erinnerungen, aus den dort gespeicherten Reisen [dc-task:3662741023]
308. [x] 🟢 Streetview-/Mapillary-Vorschau der Straße. (M) Status: PR, steckt in #343 (I-498: Links zu Street View und Mapillary auf der Unterkunftsseite); wird der PR geschlossen, wieder öffnen [dc-task:0240163417]
309. [rejected: je Stadt eigene Kartendienste, Lizenzen und Fremdhosts für die Lärmkarten; schon bei R5-163 und I-499 abgelehnt] 🟢 Soundscape: „So laut ist es hier nachts“ (Lärmkarten der Städte, EU Noise Directive). (L) [dc-task:1694839722]
310. [rejected: Wikimedia-Bilder sind nicht nach Viertel geordnet und 360°-Aufnahmen dort selten (Einschätzung, nicht ausgezählt); bräuchte eine Panorama-Bibliothek und einen neuen Bildhost in der CSP] 🟢 360°-Viertelrundgang aus Wikimedia-Bildern. (L) [dc-task:0034566312]
311. [x] 🟢 „Locals-Tipp“-Modus: Viertel mit wenig Touristen, aber guter Infrastruktur. (M) Status: PR, steckt in #327 (I-507: Sortierung „Locals-Tipp“); wird der PR geschlossen, wieder öffnen [dc-task:3283073434]
312. [rejected: OpenStreetMap erfasst keine Bild-Speisekarten, andere Quellen bräuchten Fotos oder Bewertungen von Restaurant-Portalen; wenig Touristen deckt „Locals-Tipp“ (#327) ab] 🟢 Anti-Touristenfallen-Score (Restaurants mit Bild-Speisekarten an Hotspots). (L) [dc-task:0979418655]
313. [x] 🟢 Nachhaltigkeit: Anreise per Zug, CO₂-Vergleich. (M) Status: PR, steckt in #327 (I-506: CO₂-Vergleich der Anreise); wird der PR geschlossen, wieder öffnen [dc-task:1192617476]
314. [x] 🟢 Barrierefreie Reise-Planung als eigener Modus. (M) Status: PR, steckt in #343 (I-500: Reisemodus „Barrierefrei“); wird der PR geschlossen, wieder öffnen [dc-task:3849038970]
315. [x] 🟢 „Digital Nomad“-Modus: Coworking, Cafés mit WLAN, lange Aufenthalte. (M) Status: PR, steckt in #343 (I-501: Reisemodus „Digital Nomad“); wird der PR geschlossen, wieder öffnen [dc-task:1620690295]
316. ✅ 🟢 Sprachsteuerung: „Finde uns was in Lissabon für Juni“. (M) Status: PR – Feld „In einem Satz sagen“ (Stadt, Monat, Nächte, Personen, Budget, Stimmung); gesprochen mit der Diktiertaste der Tastatur, ein eigener Mikrofonknopf fehlt, weil die Permissions-Policy das Mikrofon sperrt [dc-task:2591305399]
317. ✅ 🟢 Widget für Instagram-Story: „Unsere Reise-Abstimmung“. (S) Status: PR – Knopf „Story-Bild für Instagram“ in der Gruppen-Abstimmung (9:16-PNG, ohne Namen und Reisedaten) [dc-task:1865051708]
318. ✅ 🟢 Überraschungs-Modus: Gruppe gibt nur Budget und Vibe an, App wählt Stadt. (M) Status: PR – „Wir wissen noch nicht wohin“: Stimmung wählen, das Budget grenzt die Preislage ein, die App wählt unter den drei besten Vorab-Städten [dc-task:2323995436]
319. ✅ 🟢 Viertel-Wettbewerb: Freunde tippen, welches Viertel gewinnt. (S) Status: PR – „Tippspiel“ unter den Ergebnissen: Tipps reisen per Link ohne Server, „Auflösen“ vergleicht mit Platz 1 [dc-task:2215816447]
320. ✅ 🟢 Gamification: Badges für Reisen, Bewertungen, Abstimmungen. (S) Status: PR – Abzeichen für Reisen, Abstimmungen und Bewertungen unter den Ergebnissen, nur lokal gezählt [dc-task:3401679242]
321. ✅ 🟢 „Reise-DNA“: Profil, das über viele Reisen lernt. (M) Status: PR – „Reise-DNA“: Schnitt eurer Wünsche ab drei Reisen, als Wünsche übernehmbar, Verlauf nur lokal und löschbar [dc-task:1020451184]
322. ✅ 🟢 Freunde-Profile wiederverwenden („Lena ist immer Party“). (S) Status: PR – „Freunde-Profile“: einzelne Personen merken und mit einem Antippen wieder dazuholen [dc-task:2847156581]
323. ✅ 🟢 Empfehlungen von Freunden, die schon dort waren. (M) Status: PR – „Ich war hier“ an jedem Viertel: Sterne und ein Satz per Link ohne Server, beim Empfänger am passenden Viertel [dc-task:1661657958]
324. 🟢 Community-Bewertungen von Vierteln durch StayMatch-Nutzer. (L) [rejected: Bewertungen aller Nutzer bräuchten einen Server, eine Datenbank, Schutz vor Missbrauch, Moderation und eine neue Rechtsgrundlage; StayMatch ist bewusst statisch und speichert nichts beim Betreiber. Für Freunde deckt „Ich war hier“ (#323) den Kern ohne Server ab] [dc-task:1029867926]
325. ✅ 🟢 Kurzvideo-Export (Reel) der Top-3-Viertel für den Gruppenchat (OpenMontage). (M) Status: PR – „Kurzvideo der Top 3“ (9:16, im Browser aufgenommen, ohne Ton, ohne Namen und Reisedaten); ohne OpenMontage, weil die App keinen Server hat [dc-task:1830778809]
326. 🟢 Apple-/Google-Wallet-Karte mit Adresse und Check-in-Code. (M) [rejected: Apple-Wallet-Pässe müssen mit einem Apple-Entwicklerzertifikat signiert werden, Google Wallet verlangt ein Aussteller-Konto und einen privaten Schlüssel; beides bräuchte einen Server mit Geheimnissen, und Adresse und Check-in-Code kennt StayMatch nicht (sie stehen erst nach der Buchung in Airbnb)] [dc-task:2229553517]
327. 🟢 Offline-Karte des Viertels für die Reise. (M)
328. 🟢 Telegram-Bot für Preisalarme. (M)
329. 🟢 iOS-App (SwiftUI) mit Share-Extension: Airbnb-Link teilen → Bewertung. (L) [rejected: Ein geteilter Link enthält keine Preise, Sterne oder Betten. Die App müsste die Airbnb-Seite selbst laden und auslesen, was die App-Store-Richtlinie 5.2.2 ohne Erlaubnis des Dienstes nicht zulässt, und wäre eine zweite Codebasis in SwiftUI. Fürs iPhone ist die Safari-Erweiterung (#330) der Weg] [dc-task:1593990213]
330. 🟢 Safari-Erweiterung für iPhone (Airbnb im mobilen Safari). (L) Status: bereits auf main als Xcode-Konvertierung (scripts/build-safari.sh, siehe #393); der Test in Safari auf dem iPhone steht noch aus, offene Punkte in docs/handy-browser.md [dc-task:3345794125]

## 13. Geschäft und Wachstum 📈

331. 🟢 Affiliate-Provision über Booking.com, GetYourGuide, Flug-Suchen. (M)
332. 🟢 Premium: unbegrenzte Gruppen, Preisalarme, KI-Zusammenfassungen. (M)
333. 🟢 B2B: Event-Agenturen und Firmen-Offsites. (L)
334. 🟢 Junggesellenabschied-Anbieter als Partner. (M)
335. 🟢 SEO-Seiten „Beste Viertel in Barcelona für Gruppen“ aus den eigenen Daten (statisch generiert). (M)
336. 🟢 Viertel-Rankings als teilbare Inhalte (Social Media). (S)
337. 🟢 Product-Hunt-Launch. (S)
338. 🟢 Reddit/Foren: r/solotravel, r/travel, Junggesellenabschied-Gruppen. (S)
339. [x] 🟢 Instagram/TikTok-Reels: „Wo ihr in Barcelona wohnen solltet“. (S) Status: PR (Skript in docs/launch/reels-barcelona.md; Drehen und Posten macht ein Mensch) [dc-task:3278591361]
340. [rejected: widerspricht „kein Tracking“] 🟢 Analytics ohne Cookies (Vercel Web Analytics) – was nutzen Leute? (S) Status: nicht gebaut: PRIVACY.md verspricht kein Tracking; Analyse wäre eine Entscheidung des Betreibers [dc-task:1179140148]
341. [rejected: braucht Menschen] 🟢 Nutzer-Interviews mit 5 Gruppen, die gerade eine Reise planen. (S) Status: nicht gebaut: Interviews führt ein Mensch; ein Leitfaden liegt im offenen PR #323 (docs/nutzer-interviews.md) [dc-task:1725752782]
342. [rejected: Formular-Dienst und verantwortliche Stelle fehlen] 🟢 Warteliste für Premium/Plugin. (S) Status: nicht gebaut: bräuchte ein Konto bei einem Formular-Dienst und ein ausgefülltes Impressum; „Watch → Releases“ und Atom-Feed gibt es [dc-task:0684487012]
343. [rejected: kein belegter Bedarf] 🟢 Open-Core: Viertel-Finder offen, Gruppen-Sync als bezahlter Dienst. (M) Status: nicht gebaut: kein belegter Bedarf, StayMatch hat bewusst keinen Server mit Konten; Open-Core ist eine Entscheidung des Betreibers [dc-task:4234570926]
344. [rejected: braucht Kontakt durch einen Menschen] 🟢 Partnerschaft mit Inside-Airbnb-Projekt (offene Daten zu Inseraten). (M) Status: nicht gebaut: eine Partnerschaft lässt sich nicht im Code herstellen; die Datennutzung selbst ist Punkt 66 [dc-task:3998984499]
345. [x] 🟢 Sponsoring über GitHub Sponsors. (S) Status: bereits im offenen PR #323 (.github/FUNDING.yml); wirkt erst mit beantragtem GitHub Sponsors [dc-task:0512748955]

---

## Meine Top 10 für den nächsten Schritt

1. [x] **Abschnitt 0, Weg B:** Plugin bewertet die Suchseite und empfiehlt die Top 3 → euer Wunsch „ohne anschauen“. Status: erledigt, bereits auf main (Plugin bewertet die Suchseite und zeigt die Top 3, extension/content-search.js) [dc-task:3970816603]
2. **#13** Notiz-Sicherheitslücke schließen.
3. **#14, #15** Falsche Bewertungs-Stichworte (Wortgrenzen, Verneinung).
4. **#17** Plugin auch bei Seitenwechsel ohne Reload.
5. **#23, #24** Overpass fair und mit Timeout abfragen.
6. **#95** Top-Städte vorab berechnen → Ergebnis in 1 Sekunde statt 1 Minute.
7. **#91 + #229** Gruppen-Link: jeder stellt sich selbst ein.
8. **#186** Hausregel „keine Partys“ erkennen – wichtig für eure Party-Leute.
9. **#183, #184** Betten-Check.
10. **#82, #210** Tests + CI, damit Änderungen nichts kaputtmachen.

---
---

# Runde 2: Ideen nach Durchsicht von Landingpage, Plugin-Download und Weg B

Stand: 09.11.2026. Gelesen: `extension/*` (inkl. `parse.js`, `rank.js`, `bridge.js`), `web/*` (inkl. `index.html`, `app.html`), `scripts/`, `README.md`, `KONZEPT.md`.
Die Nummern setzen Runde 1 fort. Legende wie oben, dazu 🔵 = rechtlich/Datenschutz.
Ehrlich vorweg: Auf 1000 komme ich nicht, ohne Füllmaterial zu schreiben. Das hier sind 190 Punkte (Nr. 346 bis 535), die ich einzeln begründen kann.

## A. Neue Fehler im Code von heute 🔴

346. ✅ 🔴 `web/app.js:219` – **Enter startet die Suche auch während sie läuft.** Der Knopf ist dann gesperrt, `run()` prüft das aber nicht. Wer Enter drückt, schickt parallel weitere Overpass-Abfragen. Am Anfang von `run()` abbrechen, wenn `$('go').disabled`. (S) Status: erledigt, bereits auf main (run() in web/app.js kehrt zurück, solange der Knopf gesperrt ist) [dc-task:1793774058]
347. ✅ 🔴 `web/app.js:212` – Gibt es kein Viertel mit mindestens 10 Orten, ist `ranked` leer und `fitBounds` wirft „Bounds are not valid“. Die Nutzerin sieht eine kryptische Meldung. Leeren Zustand abfangen („Keine passenden Viertel, versuche einen größeren Ort“). (S) Status: erledigt, bereits auf main (leere Ergebnisliste zeigt den Hinweis „Keine passenden Viertel …“ statt fitBounds) [dc-task:1793774058]
348. ✅ 🔴 `web/scoring.js:19` – **Ein Ort zählt nur in einer Kategorie.** Ein Park mit `tourism=attraction` (Park Güell!) zählt nur als „Chillen“, nie als Sehenswürdigkeit. Orte in mehreren Kategorien zählen lassen. (S) Status: erledigt, bereits auf main (categoriesOf in web/scoring.js liefert alle passenden Kategorien) [dc-task:2580706062]
349. ✅ 🔴 `extension/rank.js:38` – **Sprung in der Preiswertung.** Bei 60 % des Budgets gibt es 0,85, bei 61 % plötzlich 0,995. Eine etwas teurere Wohnung schlägt eine günstigere. Kurve stetig machen. (S) Status: erledigt, bereits auf main (priceScore in extension/rank.js ist stetig) [dc-task:2580706062]
350. ✅ 🔴 `extension/content.js:95` – Bleibt die Liste der Unterkünfte gleich, werden die Punkte-Plaketten nicht neu gesetzt. Rendert Airbnb eine Karte neu (React), ist die Plakette weg und kommt nicht wieder. Plaketten bei jedem Durchlauf prüfen, nur das Panel überspringen. (S) Status: erledigt, bereits auf main (applyBadges setzt die Plaketten nach Airbnb-Neuaufbau in content-search.js wieder) [dc-task:2177621130]
351. [x] 🔴 `extension/content.js:227` – Klickt man 👍, während man noch in die Notiz tippt, wird das Panel neu gebaut. Der Text der letzten 400 ms ist weg. Vor dem Neubau Notiz speichern. (S) Status: PR (👍 speicherte die Notiz schon auf main mit; behoben: Neuaufbau zeigte den alten Stand) [dc-task:1466807935]
352. ✅ 🔴 `extension/content.js:227` – Ein gemeinsamer Timer `roomTimer` für alle Notizen: Wechselt man schnell die Unterkunft, wird die falsche Notiz gespeichert. Timer pro Unterkunft. (S)
353. [x] 🔴 `extension/parse.js:41` – Bei jeder Änderung auf der Seite wird das 370-KB-JSON von Airbnb neu geparst und 24-mal `innerText` gelesen (erzwingt Layout). Ergebnis nach Länge des Textes zwischenspeichern. (S) Status: PR (Zwischenspeicher für JSON und Kartentext war schon auf main; ergänzt für die Plaketten-Texte) [dc-task:1712655328]
354. ✅ 🔴 `extension/parse.js` – Auf Seite 2 und nach Kartenverschieben ist der Seitenzustand veraltet. Dann haben nur Karten aus Seite 1 Koordinaten, im Test 12 von 24. Rest wird über den Viertelnamen geraten. Eine Alias-Tabelle („Gracia“ = „Gràcia“ = „Vila de Gràcia“) hilft. (M)
355. ✅ 🔴 `extension/rank.js` – Namensabgleich nimmt bei „Eixample“ irgendein Teil-Viertel, auch wenn das Viertel in Wahrheit schlecht passt. Bei mehreren Treffern den Mittelwert nehmen und als „ungefähr“ markieren. (S)
356. ✅ 🔴 `extension/rank.js` – Mehrfach-Unterkünfte („3 Wohnungen verfügbar“) zeigen den Preis „ab“. Der Preis ist dann zu optimistisch. Kennzeichnen und nicht als sicher bewerten. (S) Status: PR (ab-Preis in Panel, Popup und Druckseite gekennzeichnet; ein Preis im Budget zählt bei Mehrfach-Angeboten nicht als sicher) [dc-task:2843326243]
357. ✅ 🔴 `extension/popup.js:38` – Beim Import kann jedes Bild-URL stehen (Tracking-Pixel). `url` wird geprüft, `image` nicht. Nur Airbnb-Bild-Server erlauben. (S) Status: erledigt, bereits auf main (parseImport in extension/import.js übernimmt image nur vom Airbnb-Bild-Server muscache.com, Popup und Optionen reichen isCdnImage durch) [dc-task:1319799619]
358. ✅ 🔴 `extension/popup.js` – Import ohne Größen- und Mengengrenze. Eine riesige Datei friert das Popup ein oder füllt den Speicher. (S) Status: erledigt, bereits auf main (5 MB Dateigröße, 5000 Einträge, Grenzen je Feld in extension/import.js) [dc-task:3773842691]
359. ✅ 🔴 `extension/manifest.json` – Kein `unlimitedStorage`. `chrome.storage.local` hat eine Grenze; bei vielen gemerkten Unterkünften schlägt `set` still fehl. Fehler abfangen und Hinweis zeigen. (S) Status: erledigt, bereits auf main (Speicherfehler werden abgefangen und im Panel bzw. beim Import gemeldet, Tests in ext-h3-speicher; unlimitedStorage bleibt bewusst weg, damit das Plugin mit der einen Berechtigung storage auskommt) [dc-task:0102493849]
360. ✅ 🔴 `extension/content.js:261` – Dauer-Timer, der jede Sekunde die Adresse prüft, auf jeder Airbnb-Seite, auch im Hintergrund-Tab. Besser `navigation`-Ereignis oder `popstate` + History-Patch. (S) Status: erledigt, bereits auf main (content-common.js nutzt die Navigation API; der Timer läuft nur ohne sie und nur im sichtbaren Tab) [dc-task:2046882426]
361. ✅ 🔴 `web/app.js` – Cache-Schlüssel enthält die Bounding-Box auf 3 Stellen. Dieselbe Stadt aus „Berlin“ und „Berlin, Deutschland“ kann leicht abweichen und wird doppelt geladen und gespeichert (je ~1,5 MB). Nach Stadt-ID (OSM-ID) schlüsseln. (S) Status: PR (Schlüssel ist OSM-Typ und -ID, ohne ID weiter die Bounding-Box; alte Einträge verfallen von selbst) [dc-task:3882914217]
362. ✅ 🔴 `web/index.html` – Beispiel-Panel zeigt erfundene Unterkünfte und Werte ohne Kennzeichnung. Besucher könnten es für echte Ergebnisse halten. Beschriften: „Beispiel“. (S) Status: erledigt, bereits auf main (das Beispiel-Panel in web/index.html trägt die Kennzeichnung „BEISPIEL“, die Karten „erfundene Werte“) [dc-task:3623443573]
363. ✅ 🔴 `web/index.html` – Sticky-Navigation verdeckt Überschriften beim Klick auf „So geht's“ & Co. `scroll-margin-top: 90px` für die Abschnitte. (S)
364. ✅ 🔴 `web/index.html` – „Version 0.2 · ca. 18 KB“ steht fest im Text und veraltet beim nächsten Plugin-Update. Aus `manifest.json` beim Bauen einsetzen. (S)
365. ✅ 🔴 `web/staymatch-plugin.zip` – Die ZIP liegt als Binärdatei im Repo und kann hinter dem Code zurückbleiben. Beim Deploy bauen (Vercel-Build-Schritt), nicht einchecken. (S) Status: erledigt, bereits auf main (web/staymatch-plugin.zip ist in .gitignore, build-plugin-zip.sh baut sie in deploy.sh, CI und Release) [dc-task:1380265515]
366. ✅ 🔴 `web/app.html` – App und Landingpage sehen verschieden aus (hell/System vs. dunkel, andere Schrift). Das wirkt wie zwei Produkte. Gemeinsames Design (CSS-Variablen, Schrift). (M)
367. ✅ 🔴 `web/app.html` – Kein Hell/Dunkel-Schalter, anders als die Landingpage. Gewählte Einstellung wird nicht übernommen. (S)
368. 🔴 `extension/bridge.js` – Läuft nur auf `staymatch-tau.vercel.app` und `localhost:8765`. Zieht die Seite auf eine eigene Domain um, funktioniert die Verbindung nicht mehr. Domain-Liste aus einer Stelle pflegen. (S) Status: erledigt, bereits auf main (bridge.js hat keine eigene Domain-Liste, nur die Treffer in manifest.json; staymatch.pro ist dort drin) [dc-task:0058136719]
369. ✅ 🔴 `extension/popup.js` – `APP_URL` ist fest eingetragen. Beim Domain-Wechsel muss man es an zwei Stellen ändern. (S) Status: erledigt, bereits auf main (APP_URL steht einmal in shared/core.js; tests/core.test.js prüft, dass die Manifest-Adressen dazu passen) [dc-task:0352769135]
370. ✅ 🔴 `README.md` – Verweist auf `localhost:8765/app.html`, aber die Dev-Konfiguration startet auf einem anderen Port. Anleitung einmal komplett durchspielen. (S)
371. ✅ 🔴 `scripts/build-plugin-zip.sh` – Prüft nicht, ob `zip` installiert ist, und bricht ohne klare Meldung ab. (S) Status: erledigt, bereits auf main (scripts/build-plugin-zip.sh meldet fehlendes zip mit Installationshinweis) [dc-task:2492842734]
372. ✅ 🔴 `extension/content.js` – `console.debug` verschluckt alle Fehler. Bei einer Airbnb-Änderung merkt niemand, dass das Plugin kaputt ist. Sichtbarer Hinweis im Panel: „Ich verstehe diese Seite nicht mehr (Fehler melden)“. (S)

## B. Rechtliches und Datenschutz 🔵

373. ✅ 🔵 `web/index.html:11` – **Google Fonts wird von Google geladen.** Dabei geht die IP-Adresse der Besucherin an Google. In Deutschland gab es dafür Abmahnungen und ein Urteil des LG München (2022). Schrift selbst hosten. (S) Status: erledigt, bereits auf main (Inter und Leaflet liegen unter web/fonts und web/vendor, keine Anfrage an Google oder unpkg) [dc-task:3193946021]
374. ✅ 🔵 `web/index.html:315` – Die FAQ sagt „Nichts verlässt deinen Browser“. Das stimmt für Gruppe und Likes, aber der Stadtname geht an Nominatim und Overpass, Kartenkacheln kommen von OpenStreetMap, Leaflet von unpkg. Aussage präzisieren, sonst ist sie falsch. (S) Status: erledigt, bereits auf main (die Datenschutzseite nennt die Drittanfragen, kein „Nichts verlässt deinen Browser“ mehr) [dc-task:3193946021]
375. ✅ 🔵 `web/app.html` – Leaflet von unpkg: noch eine Drittpartei mit IP-Weitergabe. Selbst hosten (11 KB gzip). (S) Status: erledigt, bereits auf main (web/vendor/leaflet) [dc-task:3193946021]
376. ✅ 🔵 Datenschutzerklärung fehlt. Nötig, sobald Besucherinnen aus der EU Drittanbieter-Anfragen auslösen. (S) Status: erledigt, bereits auf main (web/datenschutz.html, im Footer verlinkt; Name und Anschrift hängen am Impressum, 377) [dc-task:2285669894]
377. [rejected: web/impressum.html und die Links sind auf main; es fehlen nur Name, Anschrift und E-Mail, die nur der Betreiber eintragen kann (TODO Nutzer in web/impressum.html)] [dc-task:3147276653] 🔵 Impressum fehlt. Für eine öffentliche, deutschsprachige Seite meist Pflicht, auch bei nichtkommerziellen Projekten, die sich an die Öffentlichkeit richten. Adresse oder Impressumsdienst prüfen. (S)
378. ✅ 🔵 **Commit-E-Mail öffentlich.** Alle Commits im öffentlichen Repo tragen `pschmetzer@proton.me`. Künftig die GitHub-noreply-Adresse (`git config user.email`); der Hook `.githooks/pre-commit` prüft das jetzt (Status: PR). Alte Commits nur mit Neuschreiben der Historie zu ändern, das lohnt bei dem jungen Repo. (S)
379. [x] 🔵 Marken: „StayMatch“ vor dem Chrome-Web-Store-Start kurz auf Namenskollisionen prüfen (DPMA/EUIPO, App-Stores). (S) Status: PR – Websuche in docs/marke-pruefung.md: im Apple App Store gibt es schon eine Reise-App „StayMatch“. Registerabfrage bei DPMA/EUIPO bleibt Handarbeit. [dc-task:1493236035]
380. [x] 🔵 Plugin-Name und Beschreibung dürfen Airbnb nicht als Herkunft nahelegen. „Für Airbnb“ im Store-Titel vermeiden, im Text „funktioniert auf airbnb.de“. (S) Status: erledigt, bereits auf main (Name ohne „Airbnb“ in extension/_locales, STORE.md: kein „für Airbnb“ im Titel, „funktioniert auf Airbnb-Seiten“, „nicht mit Airbnb verbunden“). [dc-task:2255177608]
381. [x] 🔵 Hinweistext „nicht mit Airbnb verbunden“ auch im Plugin-Panel und im Popup. (S) Status: PR – Zeile in Such- und Unterkunfts-Panel und im Popup (DE/EN). [dc-task:3894403041]
382. [x] 🔵 Ehrlicher Hinweis in der FAQ zu Airbnbs Nutzungsbedingungen: Plugin liest nur die geöffnete Seite, Airbnb kann das trotzdem anders sehen. Wer das nicht möchte, lässt es sein. (S) Status: erledigt, bereits auf main (FAQ „Liest das Plugin Airbnb im Hintergrund aus?“ auf Startseite DE und EN, id faq-hintergrund). [dc-task:2739795512]
383. ✅ 🔵 Lizenz-Hinweise Dritter in `LICENSE`/`NOTICE`: Leaflet (BSD-2), Inter (OFL), OpenStreetMap-Daten (ODbL). (S)
384. [x] 🔵 ODbL-Pflicht beim Teilen von Ergebnissen: Quelle nennen. Im Export und im Teilen-Link mitliefern. (S) Status: PR – GeoJSON, KML und Steckbrief nennen die Quelle schon auf main, kopierter Text, Bildkarte und Druck in PR #320; hier ergänzt: Städtevergleich (Ziel des Teilen-Links) und JSON-Export des Plugins. [dc-task:3965758813]
385. [x] 🔵 `SECURITY.md` mit Meldeweg für Sicherheitslücken, bevor jemand sie öffentlich als Issue meldet. (S) Status: erledigt, SECURITY.md mit Meldeweg war schon auf main; ergänzt (PR): Ersatzweg, weil „Private Vulnerability Reporting“ im Repo ausgeschaltet ist (bitte einschalten). [dc-task:2754087489]
386. [x] 🔵 Cookie-Banner nicht nötig, solange nur `localStorage` für eigene Funktionen genutzt wird. Dokumentieren, warum. (S) Status: erledigt, bereits auf main (PRIVACY.md: keine Cookies, localStorage nur für eigene Funktionen, darum kein Cookie-Banner; § 25 Abs. 2 Nr. 2 TDDDG). [dc-task:2439011931]
387. [x] 🔵 Chrome-Web-Store verlangt eine Begründung pro Berechtigung. `storage` und die Seiten-Zugriffe schon vorab sauber formulieren. (S) Status: erledigt, bereits auf main (STORE.md „Begründung der Berechtigungen“, DE und EN: storage, alarms, notifications, Zugriff auf Airbnb- und StayMatch-Seiten). [dc-task:0948932678]
388. [rejected: ohne Live-Test nicht entscheidbar] 🔵 Zugriff nur auf die Länderseiten, die wirklich unterstützt sind. Aktuell 24 Domains; was nicht getestet ist, vorerst weglassen. (S) Nicht gebaut: Noch keine der 35 Domains ist auf der echten Seite getestet (docs/GETESTETE-DOMAINS.md in PR #224), wörtlich umgesetzt bliebe keine übrig. Vor dem Store-Einreichen testen und dann kürzen. [dc-task:4057387342]

## C. Plugin: Verteilung und Qualität 🧩

389. 🟡 (teils: STORE.md vorbereitet, Einreichen musst du selbst) 🟠 Chrome Web Store veröffentlichen (Icons, Screenshots, Datenschutz, Beschreibung). Einmalig 5 USD Entwicklergebühr. Danach entfällt der Entwicklermodus. (M) Status: PR – Store-Build mit `STORE=1` im Einreich-Ablauf beschrieben; Einreichen im Entwicklerkonto bleibt Handarbeit [dc-task:2594041375]
390. [x] 🟠 Automatische Updates erst über den Store. Bis dahin: Plugin prüft einmal pro Woche eine `version.json` auf der Seite und zeigt „Neue Version“. (S) Status: PR – von Hand geladenes Plugin prüft höchstens wöchentlich beim Öffnen des Popups web/version.json und zeigt „Neue Version“ (abschaltbar; Store-Installationen fragen nicht). [dc-task:3393511767]
391. [x] 🟠 Edge-Add-ons-Store (gleiche Datei, kostenlos). (S) Status: PR – nicht hier gebaut: Edge nimmt das Chrome-ZIP, die Anleitung steht im offenen PR #306 (STORE.md). Das Einreichen im Partner-Center bleibt Handarbeit. Wird #306 ohne Merge geschlossen, wieder öffnen. [dc-task:2564454310]
392. [x] 🟠 Firefox: `browser_specific_settings` ergänzen, AMO-Veröffentlichung. (M) Status: PR – nicht hier gebaut: `scripts/build-firefox.sh` im offenen PR #306 ergänzt `browser_specific_settings`. Test in echtem Firefox und Einreichen bei AMO bleiben Handarbeit. Wird #306 ohne Merge geschlossen, wieder öffnen. [dc-task:2346490529]
393. 🟠 (teils: baut für den iOS-Simulator, in Safari noch ungetestet) Safari-Version über Xcode-Konverter, vor allem für iPhone-Nutzer. (L) Status: PR – siehe docs/handy-browser.md [dc-task:1128935504]
394. [x] 🟠 Eine „Selbsttest“-Seite im Popup: öffnet eine Beispiel-Suche und prüft, ob Preis, Sterne und Betten erkannt werden. Zeigt grün/rot. (M) Status: PR – nicht hier gebaut: Selbsttest-Seite mit Beispielkarte (Preis, Sterne, Betten, ✅/❌) im offenen PR #306; verlinkt aus den Optionen statt aus dem Popup. Wird #306 ohne Merge geschlossen, wieder öffnen. [dc-task:4028011977]
395. [x] 🟠 Anonyme, freiwillige Fehlermeldung („Seite nicht erkannt“) ohne persönliche Daten. (M) Status: PR – schon auf `main`: erkennt das Plugin eine Suchseite nicht, bietet das Panel freiwillig „Diagnose kopieren“ und „Fehler melden“ an (nur Zahlen, Domain, Sprache). Die Meldung läuft über ein GitHub-Issue, also mit GitHub-Konto; ein anonymes Absenden bräuchte einen Server, den StayMatch bewusst nicht hat. [dc-task:3294683380]
396. [x] 🟠 Playwright-Test gegen eine gespeicherte Kopie der Suchseite (nur lokal, nicht im Repo). (M) Status: PR – `scripts/e2e-saved-search.mjs` (`npm run e2e:search`), gespeicherte Kopie in `tests/saved/` (nicht im Repo). Bisher nur mit den selbst gebauten Seiten aus `tests/fixtures/airbnb/` gelaufen, nicht mit einer echten Kopie. [dc-task:2602297004]
397. [x] 🟠 Parser auf mehrere Quellen erweitern: Booking.com, Vrbo. Gleiche Schnittstelle `parseSearch`, eigene Datei je Portal. (L) Status: PR – `extension/parse-booking.js` und `parse-vrbo.js` (gemeinsam: `parse-portal.js`) mit derselben Schnittstelle `parseSearch`. Nur mit selbst gebauten Karten getestet, nicht an echten Seiten; noch nicht im Manifest (keine neuen Seitenrechte, das Panel liest diese Portale noch nicht). [dc-task:0939551660]
398. [x] 🟠 Sortierung auf der Airbnb-Seite selbst: Knopf „Nach StayMatch sortieren“ ordnet die Karten um. (M) Status: PR – schon auf `main` (R5-169): Schalter „Airbnb-Treffer nach Passt-Wert sortieren“ im Popup ordnet die Karten um; ein zweiter Knopf für dasselbe wurde nicht gebaut. [dc-task:4286719619]
399. ✅ 🟠 Filter-Chips im Panel: „nur ≥ 4,7“, „nur im Budget“, „nur mit genug Betten“, „nur Gäste-Favorit“. (S)
400. ✅ 🟠 Plakette ausblenden: Schalter im Popup. (S)
401. [x] 🟠 Popup-Einstellungen: Sprache, Gewichtung (Viertel vs. Preis vs. Sterne) per Schieberegler. (M) Status: PR – schon auf `main`: Sprache im Popup und in den Optionen; Gewichtungs-Regler (Preis, Sterne, Viertel, Wünsche, Betten) im Panel auf der Suchseite unter „Wünsche & Filter“, nicht im Popup, dort wirken sie sofort auf die Wertung. [dc-task:3331332038]
402. ✅ 🟠 „Warum diese Punktzahl?“ als aufklappbare Aufschlüsselung (35 % Viertel, 25 % Sterne …). (S)
403. ✅ (als Tabelle der Top 3, nicht frei wählbar) 🟠 Vergleich zweier Unterkünfte nebeneinander im Panel. (M)
404. [x] 🟠 Gruppen-Share: Top 3 als Link oder Bild für den Gruppenchat. (M) Status: PR – Text mit Links war schon da; neu: Bild-Export (Nr. 405). Der Link mit den Top-Treffern steht im offenen PR #311 (`/shortlist`); wird #311 ohne Merge geschlossen, für den Link wieder öffnen. [dc-task:2304482791]
405. [x] 🟠 Bild-Export „Unsere Top 3“ (Canvas) mit Viertel, Preis pro Kopf, Punkten. (M) Status: PR – Knopf „Als Bild speichern“ auf der Druckseite der Top 3 (Viertel, Preis pro Kopf, Punkte; PNG vom Canvas). In echtem Chrome als Erweiterung noch nicht ausprobiert. [dc-task:2830900325]
406. ✅ 🟠 Badge am Plugin-Symbol zeigt die Anzahl guter Treffer auf der aktuellen Seite. (S) Status: PR, je Tab die Zahl der grün bewerteten, passenden Karten der offenen Suchseite; sonst wie bisher die letzte Suche [dc-task:0564379959]
407. ✅ 🟠 Seite einer Unterkunft: Betten-Check gegen die Gruppengröße, mit Warnung. (S) Status: erledigt, bereits auf main (Betten-Check in extras.roomNotes: Warnung, wenn Schlafplätze oder Betten für die Gruppe nicht reichen, PR #70) [dc-task:2634388597]
408. ✅ 🟠 Seite einer Unterkunft: Hausregeln auslesen („Keine Partys“, Ruhezeiten) und für Party-Gruppen warnen. Vorher prüfen, ob die Regel nicht ohnehin bei allen steht. (M) Status: PR, Ruhezeiten warnen Party-Gruppen; „keine Partys“ gilt bei Airbnb seit 2022 in allen Unterkünften und ist darum nur noch ein Hinweis, keine Warnung [dc-task:4216154733]
409. ✅ 🟠 Stornobedingungen als Zeile im Panel. (S) Status: erledigt, bereits auf main (Faktenzeile im Unterkunfts-Panel zeigt Storno mit Frist bzw. nicht erstattbar/streng, siehe #185) [dc-task:1949051440]
410. ✅ 🟠 Ausstattung abgleichen: Gruppe wünscht Klimaanlage, WLAN, Küche; Panel zeigt, was fehlt. (M) Status: PR, Unterkunftsseite warnt, wenn gewünschte Klimaanlage, WLAN oder Küche in der Ausstattung nicht zu finden sind; neuer Wunsch „Küche“ in Finder und Plugin [dc-task:3772564540]
411. ✅ 🟠 Bewertungstexte nach „Gruppe/Freunde“ filtern und Stichworte nur daraus bilden. (M) Status: PR, Unterkunftsseite bildet eine eigene Stichwort-Zeile nur aus den gelesenen Bewertungen von Gruppen oder Freunden [dc-task:2799058174]
412. ✅ 🟠 Zusammenfassung der Bewertungen mit KI (lokal oder per eigenem API-Schlüssel der Nutzerin). (L) Status: PR, Knopf „Bewertungen mit KI zusammenfassen“ mit Chromes eingebautem Summarizer (lokal, nur auf Klick, nichts gespeichert). Variante mit eigenem API-Schlüssel nicht gebaut: sie schickte Texte fremder Gäste an einen Server (siehe #188) [dc-task:0746820273]
413. ✅ 🟠 Lagebeschreibung der Unterkunft gegen die Viertelwerte prüfen („liegt am Rand von Gràcia, 900 m zur Partymeile“). (M) Status: PR, Unterkunftsseite: „am Rand von Gràcia, ≈ 800 m von der Viertelmitte · ≈ 900 m zur Partymeile“, Warnung bei Ruhe-Versprechen direkt an der Meile. Viertel haben nur eine Mitte, „am Rand“ heißt über 700 m davon [dc-task:3989193975]
414. ✅ 🟠 Entfernung zu Wunschorten pro Person („Lena: 6 Min. zur nächsten Bar, Tom: 12 Min. zur Kathedrale“). (M) Status: PR, Unterkunftsseite: „Lena: ≈ 6 Min. (nächste Bar), Tom: ≈ 12 Min. (Kathedrale)“, je Person die wichtigste Kategorie aus dem Viertel-Finder, Luftlinie mit Umweg, nur rund um die 12 besten Viertel [dc-task:4057482883]
415. ✅ 🟠 Eigene Wunschorte setzen („Hotel XY, Restaurant Z“) und Entfernung dorthin anzeigen. (M) Status: PR, Orte im Viertel-Finder per Name hinzufügen (oder wie bisher als Datei); die Unterkunftsseite zeigt die Entfernung zu bis zu 5 davon [dc-task:3387618323]
416. ✅ 🟠 Tastaturkürzel: `J/K` durch die Top-Liste, `L` = 👍, `D` = 👎. (S) Status: PR (Alt+Shift+J in die Liste, dort J/K, L 👍, D 👎; ohne Zusatztasten nur mit Fokus in der Liste, weil Alt+Shift+K und D schon belegt sind) [dc-task:0843612911]
417. ✅ 🟠 Panel verschiebbar, Position merken. (S) (schon auf main: Panel am Kopf ziehen, `panelPos` wird gemerkt, Zurücksetzen in den Optionen) [dc-task:0156582505]
418. ✅ 🟠 Panel bei Airbnb-Dark-Mode anpassen (statt nur System-Einstellung). (S) Status: PR (im Modus „automatisch“ macht auch eine dunkle Airbnb-Seite das Panel dunkel) [dc-task:3872693847]
419. ✅ 🟠 Mobile Chrome (Android): Panel als Bottom-Sheet. Chrome Android unterstützt Erweiterungen nicht; Alternative Kiwi/Firefox Android. (M) (schon auf main: unter 520 px ist das Panel ein Blatt am unteren Rand; Chrome Android bleibt ohne Erweiterungen, ein Test in Kiwi oder Firefox Android steht aus) [dc-task:1930747392]
420. ✅ 🟠 Aufgeräumte Datenmigration: Version im Speicher (`schema: 2`) und Migrationsfunktionen statt Einzelfall im Popup. (S) (`schema: 2` mit `migrateListing`/`migrateSettings` schon auf main; der restliche Sonderfall im Popup, der Umzug vom v0.1-Format, steckt in der offenen PR #218) [dc-task:1005934175]

## D. Bewertungslogik und Daten 🟠

421. ✅ 🟠 Statt harter Obergrenze pro Kategorie die Rangposition in der Stadt (Perzentil) nutzen. Ausreißer in der Altstadt drücken sonst alle anderen. (M) (schon auf main: Bezugswert je Kategorie ist das 95. Perzentil der Stadt statt des Maximums, siehe R5-53) [dc-task:0339992931]
422. ✅ 🟠 Gewichtung nach Entfernung statt harter Radius (Bar in 100 m zählt mehr als in 790 m). (S)
423. ✅ 🟠 Radius je Typ: Party-Leute laufen 1,5 km zur Bar, Chill-Leute wollen den Park direkt vor der Tür. (S) Status: PR (Party und Nachteule: Bars und Clubs bis 1,5 km; Chill: Parks bis 400 m; eigene Regler unverändert) [dc-task:3989683039]
424. ✅ 🟠 Nachtleben nach Öffnungszeiten gewichten (Bars bis 2 Uhr zählen mehr als Cafés mit Bar-Tag). (M) Status: PR (Gewicht 1,5 für bis 2 Uhr offene Bars und Clubs gab es für vorab geladene Städte; neu auch live aus `opening_hours`. In den Vorab-Daten fehlt die Spalte `late` noch bis zur nächsten Auffrischung) [dc-task:4109527781]
425. ✅ 🟠 Lärm als Abzug: Nähe zu Clubs, Bahngleisen, Hauptstraßen (OSM-`highway=primary`) für Ruhe-Typen. (M) (schon auf main: `noisePenalty` für Chill und Ruhe-Schätzung mit Clubs, Gleisen, Hauptstraßen; wirkt für Straßen und Gleise erst, wenn die Vorab-Daten mit der Spalte `noise` aufgefrischt sind) [dc-task:0493056009]
426. ✅ 🟠 Hotspot-Abzug: so viele Touristen-Läden, dass Locals fehlen (Typ „Locals“). (L) Status: PR (Typ „Locals“; Näherung ohne Daten zu Touristen-Läden: viele Sehenswürdigkeiten bei wenig Supermärkten, Bäckern, Apotheken) [dc-task:2085594299]
427. [x] 🟠 Typ „Familie“, „Kultur“, „Shopping“, „Natur“, „Sport“ ergänzen (je ein Gewichtsprofil). (S) Status: auf main – alle fünf Typen mit Gewichtsprofil in shared/core.js; Einkaufs- und Sportorte stecken in Abfrage und Vorab-Daten [dc-task:3821900774]
428. ✅ (Runde 4: Regler −10…+10 je Kategorie pro Person, in Link und Speicher) 🟠 Eigene Schieberegler je Person statt fester Typen. (M)
429. [x] 🟠 Mischtypen („60 % Party, 40 % Sightseeing“). (S) Status: auf main – „Mischtyp“ je Person mit Anteil 20–80 % (type2/mix) [dc-task:3300960988]
430. ✅ (Runde 4: „Nie“-Häkchen je Kategorie schließt Viertel aus) 🟠 Hartes Veto: „Auf keinen Fall Partymeile“ schließt Viertel aus. (S)
431. [x] 🟠 Wunschorte pro Person („will ans Meer“) über Entfernung zu Küste/Strand. (M) Status: PR – je Person „Will ans Meer oder an den Strand“, 25 % der Wertung aus der Luftlinie zum nächsten Strand (auch Seen/Flüsse) [dc-task:1116197218]
432. [rejected: Routing für hunderte Viertel × tausende Orte braucht einen eigenen Routing-Server oder einen Dienst mit Schlüssel und Kontingent (OpenRouteService); die App ist statisch ohne Server, die öffentliche Valhalla-Instanz ist nur für sparsame Nutzung gedacht. Steigungen zählen schon über „Wenig Treppen“] 🟠 Fußweg-Zeit statt Luftlinie (OpenRouteService / Valhalla). Gerade bei Hügeln und Flüssen verzerrt Luftlinie stark. (L) [dc-task:3252394892]
433. [rejected: Takt und Linien brauchen je Stadt einen GTFS-Feed (teils mit Anmeldung, eigene Lizenzen, große Dateien), eine regelmäßige Aufbereitung und für andere Städte einen Server; das passt nicht zur statischen App ohne Server. Wie IDEEN 64 [dc-task:0703637373]] 🟠 ÖPNV-Anbindung nach Linien und Takt (GTFS-Daten) statt nur Haltestellen zählen. (L) [dc-task:4057819035] [dc-task:3176370893]
434. [x] 🟠 Preisniveau je Viertel aus den Suchergebnissen lernen (Median der Preise, die das Plugin sieht) und im Viertel-Finder anzeigen. (M) Status: PR – Plugin merkt Nachtpreise der Suchtreffer (lokal), Viertel-Details zeigen den Median ab 5 Unterkünften; mit echten Airbnb-Seiten ungeprüft [dc-task:1847416837]
435. [x] 🟠 Sicherheitsgefühl-Datenquellen je Stadt prüfen (offene Kriminalitätsdaten). Mit klarem Hinweis, dass es grob ist. (L) Status: PR – Prüfung in docs/sicherheitsdaten.md (Links nur aus Suchtreffern, ungeprüft); keine Anzeige in der App, die Daten sind zu grob und nicht vergleichbar [dc-task:2464551894]
436. [x] 🟠 Daten vorab für 50 Städte als statische Dateien (komprimiert, ~150 KB statt 1,5 MB). Dann ist das Ergebnis sofort da und Overpass wird entlastet. (M) Status: PR – 18 Städte liegen vor; die 32 weiteren stehen in scripts/target-cities.json und werden nach dem Merge vom nächtlichen Lauf geladen (hier ist Overpass gesperrt) [dc-task:0909267004] [dc-task:2839809958]
437. [x] 🟠 Nächtliche Aktualisierung dieser Städte per GitHub Action. (M) Status: PR – Workflow läuft jede Nacht, bis zu drei fällige Städte, ein offener PR; in GitHub noch nicht gelaufen [dc-task:2309497471]
438. [x] 🟠 Eigene kleine Server-Funktion mit Cache vor Overpass (Vercel Function + Blob). (M) Status: PR, `web/api/overpass.js` mit CDN-Cache von Vercel statt Blob (kein Speicher anzulegen, keine Kosten) [dc-task:3896981383]
439. [rejected: braucht eine eigene Server-Pipeline für PBF-/Parquet-Auszüge; bei Overpass-Ausfall greifen schon drei Server, die Vorab-Städte in web/data und der Zwischenspeicher] 🟠 Alternativen zu Overpass bei Ausfall: Geofabrik-Auszüge, Overture Maps. (L)  [dc-task:2294263588]
440. [rejected: Grenzflächen fehlen in OSM oft (place=* ist meist nur ein Punkt), bräuchte ein neues Datenformat; schon in PR #294 (I-79) abgelehnt, die Anzeige der Grenze baut PR #307] 🟠 Viertelgrenzen als Fläche (Relationen) statt Mittelpunkt, damit „Orte im Viertel“ stimmt. (M)  [dc-task:1713196095]
441. [x] 🟠 Orte pro Typ nach Qualität gewichten: Bars mit Website/Öffnungszeiten zählen mehr als Eintragsleichen. (M) Status: PR; Bars, Clubs und Restaurants mit Website oder Öffnungszeiten zählen 1,25-fach (bei Vorab-Städten erst nach dem nächsten Abruf) [dc-task:1949806120]
442. ✅ (Runde 4: Hinweis bei unter 30 Orten) 🟠 Unsicherheit anzeigen: Viertel mit wenigen OSM-Daten bekommen den Hinweis „wenig Daten“. (S)
443. [x] 🟠 Sensitivität: „Wenn Tom auf Chill wechselt, gewinnt Gràcia statt Poblenou“. (S) Status: PR #294 baut es (I-81, `typeSwitches`); hier nicht noch einmal gebaut [dc-task:3174215103]
444. ✅ 🟠 Erklärbarkeit pro Person: „Sara wäre unzufrieden, weil nur 2 Parks in 800 m“. (S)
445. ✅ 🟠 Einheitentests für `personScore`, `groupScore`, `pickDiverse`, `priceScore`, `parseSearch`, `num`. (S)
446. [x] 🟠 Testdaten (Mini-Stadt) im Repo, damit Tests ohne Netz laufen. (S) Status: schon auf main (`web/data/` liegt im Repo, Tests rechnen ohne Netz, auch mit Mini-Daten) [dc-task:3110630962]
447. [x] 🟠 Gewichte in einer JSON-Datei, geteilt zwischen Web und Plugin. (S) Status: PR #294 baut es (I-84, `shared/weights.json`); hier nicht noch einmal gebaut [dc-task:0639529944]
448. [x] 🟠 Währungen umrechnen (Gesamtbudget in €, Unterkunft in CHF/£). (S) Status: schon auf main (Plugin rechnet ein Budget in € in die Währung der Seite um, feste Kurse, `R.convertCurrency`, Test R5-170) [dc-task:2928195060]
449. [x] 🟠 Mehrere Zeiträume vergleichen: „Mai vs. Juni“ mit Preisunterschied (aus Plugin-Beobachtungen). (L) Status: PR; „Mehr zu dieser Seite“ vergleicht den Anreisemonat der Suche mit bis zu drei anderen Monaten (Mitte je Nacht aus deinen Beobachtungen) [dc-task:2315630396]
450. [x] 🟠 Feiertage und Großveranstaltungen im Zeitraum als Warnung (Messen treiben Preise). (M) Status: PR #307 baut es (I-87/I-88: Großereignisse und Feiertage im Zeitraum); hier nicht noch einmal gebaut [dc-task:1227990719]

## E. Landingpage 🎨

451. [x] 🟠 Echte Screenshots statt gebautem Beispiel (Viertel-Finder und Panel auf Airbnb). Mit `Beispiel`-Kennzeichnung. (S) Status: PR; echter Screenshot des Viertel-Finders mit „Beispiel“ auf beiden Startseiten; für das Panel steht die echte Aufnahme auf einer Beispielseite schon dort (kein Zugriff auf echtes Airbnb) [dc-task:3661307758]
452. [x] 🟠 Kurzes Demo-Video (15–20 s) im Hero, erstellt mit dem vorhandenen OpenMontage. (M) Status: PR (18 s im Hero, DE und EN; OpenMontage liegt weder im Repo noch in der Cloud, darum mit Chromium und ffmpeg gerendert: scripts/hero-video.mjs) [dc-task:2290503033]
453. [x] 🟠 Animierte Bewertung: Beim Scrollen füllen sich die Balken im Abschnitt „Warum fair?“. (S) Status: PR (Füllen beim Scrollen war schon auf main, web/home-page.js; neu: am breiten Bildschirm waren die Balken nur 24 px lang, jetzt volle Kartenbreite) [dc-task:0305883675]
454. [x] 🟠 Interaktive Mini-Demo auf der Seite: drei Personen anklicken, Ranking ändert sich live (ohne Netz, mit eingebauten Beispieldaten). (M) Status: PR (Abschnitt „Warum fair?“, DE und EN: drei Personen an- und abwählen, drei Beispielviertel sortieren sich sofort neu) [dc-task:1393709743]
455. ✅ 🟠 `og:image` und Twitter-Karte für schöne Vorschau in WhatsApp und Instagram. Fehlt derzeit komplett. (S) Status: erledigt, bereits auf main (og:image, og:image:width/height und Twitter-Karte stehen in web/index.html und web/en.html, Bild web/og.jpg) [dc-task:3623443573]
456. [x] 🟡 (teils: robots.txt und sitemap.xml da, canonical fehlt) 🟠 `<link rel="canonical">`, `sitemap.xml`, `robots.txt`. (S) Status: erledigt, bereits auf main (jede indexierbare Seite hat canonical; ohne sind nur 404, shortlist und widget, alle noindex; web/sitemap.xml und web/robots.txt sind da) [dc-task:3261376456]
457. [x] 🟠 Strukturierte Daten (`SoftwareApplication`) für Suchmaschinen. (S) Status: erledigt, bereits auf main (JSON-LD SoftwareApplication in web/index.html und web/en.html) [dc-task:0788183755]
458. [x] 🟠 Englische Version (`/en`) mit `hreflang`. (M) Status: erledigt, bereits auf main (/en mit web/en.html und web/en/*, hreflang de, en und x-default) [dc-task:2668673040]
459. [x] 🟠 Eigene Domain (z. B. staymatch.app), danach Weiterleitung der Vercel-Adresse. (S) Status: PR (staymatch.pro ist die eigene Domain; die alte Vercel-Adresse bekommt noindex statt einer Umleitung, so in ENTSCHEIDUNGEN-runde7 Punkt 3, weil gespeicherte Daten am alten Ursprung hängen) [dc-task:3262825966]
460. ✅ 🟠 Saubere Adressen: `/app` statt `/app.html` per `cleanUrls`. (S)
461. [x] 🟠 „So funktioniert's“ mit kurzen Loop-Animationen je Schritt. (M) Status: PR (CSS-Loops in web/demo.css, anhaltbar, bei reduzierter Bewegung stehend; DE und EN) [dc-task:0572683452]
462. [x] 🟠 Abschnitt „Für wen?“ (Junggesellenabschied, Städtetrip, Familie, Firmen-Offsite) mit je einem Beispiel. (S) Status: PR (Abschnitt gab es schon; ergänzt um Junggesellenabschied und Firmen-Offsite; DE und EN) [dc-task:2908098519]
463. [x] 🟠 Stimmen von echten Nutzerinnen erst, wenn es sie gibt. Bis dahin keine erfundenen Zitate. (—) Status: PR (Regel eingehalten: es gibt keine Zitate, die Beispiele sind als Szenarien gekennzeichnet, tests/dc-startseite-loops.test.js prüft das; echte Stimmen erst, wenn es sie gibt) [dc-task:2226169483]
464. [x] 🟠 Zähler „X Städte, Y Viertel bewertet“ aus echten Daten. (S) Status: PR (Startseite DE/EN, Abschnitt Städte; `scripts/build-city-pages.mjs` rechnet die Zahlen aus `web/data`, `--check` meldet veraltete) [dc-task:0623285750]
465. [rejected: braucht ein Konto bei einem Formular-Dienst und eine genannte verantwortliche Stelle (Impressum ist noch leer), sonst dürfen keine Mailadressen gesammelt werden; Bescheid ohne Adresse gibt es schon (GitHub „Watch → Releases“ auf der Startseite und Atom-Feed)] 🟠 Newsletter/Warteliste fürs Web-Store-Release (ohne Tracking, z. B. Formular-Dienst in der EU). (S) [dc-task:1214791814]
466. [x] 🟠 Lade-Performance: Inline-CSS ok, Schrift selbst hosten, `font-display: swap`, Bilder nur wo nötig. Ziel Lighthouse ≥ 95. (S) Status: erledigt, bereits auf main (Inter liegt in `web/fonts` mit `font-display: swap`, Bilder unterhalb des Starts `lazy`; Lighthouse 12 mobil lokal: Performance 99 für `/` und `/en`) [dc-task:0238290746]
467. [x] 🟠 Barrierefreiheit: Kontraste (`--dim` auf `--bg` ist knapp), `aria-label` für Beispielgrafik, Fokusreihenfolge, `prefers-reduced-motion` prüfen. (S) Status: PR (Kontrast per axe hell und dunkel ohne Befund, Beispielgrafik hat Label; behoben: Kopfzeile der Startseite ragte am Rechner rechts aus dem Fenster, kleine Klickflächen, Tabelle der Stadtseiten per Tastatur scrollbar, zwei Scroll-Sprünge ignorierten reduzierte Bewegung) [dc-task:3427783595]
468. [x] 🟠 Hell-Variante des Hero-Verlaufs prüfen (auf dem Handy wirkt der zweite Knopf im Hell-Modus fast unsichtbar, Kontrast prüfen). (S) Status: erledigt, bereits auf main (zweiter Knopf hat Fläche `--bg2` und Rand `--line2`, 3,4:1 gegen Weiß, Schrift `#222`; bei 390 px hell angesehen, axe ohne Kontrast-Befund) [dc-task:2092313468]
469. [x] 🟠 Sprung-Navigation per Tastatur („Zum Inhalt springen“-Link). (S) Status: erledigt, bereits auf main (Sprung-Link als erstes Tab-Ziel auf Startseite, Viertel-Finder, Stadt-, Rechts- und Vergleichsseiten, DE und EN; per Tastatur geprüft) [dc-task:4128245695]
470. [x] 🟠 Footer: Datenschutz, Impressum, GitHub, Lizenzen. (S) Status: erledigt, bereits auf main (Footer von `/` und `/en` mit Datenschutz, Impressum, GitHub, Lizenzen) [dc-task:1448645243]
471. ✅ 🟠 404-Seite im gleichen Stil. (S)
472. [rejected: Startseite und Datenschutzerklärung versprechen „kein Tracking, keine Analysedienste“; Vercel Web Analytics müsste der Betreiber im Vercel-Projekt einschalten, Plausible braucht ein Konto; erst der Betreiber entscheidet, ob das Versprechen geändert wird] 🟠 Einfache, cookielose Statistik (Vercel Web Analytics oder Plausible), mit Hinweis in der Datenschutzerklärung. (S) [dc-task:3444977383]
473. [x] 🟠 „Was ist neu“-Seite aus dem `CHANGELOG.md`. (S) Status: PR (Seite `/neu`, erzeugt von `scripts/build-feed.mjs` aus dem CHANGELOG; nur deutsch wie der CHANGELOG, im englischen Footer so gekennzeichnet) [dc-task:0120525286]
474. [rejected: die Seite hat keinen Preisvergleich „vs. alles per Hand“ (nur eine qualitative Gegenüberstellung mit Airbnb ohne Zahlen), und eine Zeitersparnis darf erst nach einer Messung mit echten Nutzerinnen genannt werden, die es noch nicht gibt] 🟠 Preisvergleich „StayMatch vs. alles per Hand“ ersetzen durch ehrliche Zeitersparnis, erst nach Messung mit echten Nutzerinnen. (—) [dc-task:1067949245]

## F. Neue Features für die Nutzerinnen 💡

475. ✅ 🟢 **Gruppen-Link ohne Konto:** Jede Person öffnet einen Link und wählt ihren Typ selbst. Daten wandern verschlüsselt in der URL (Fragment `#…`), kein Server nötig. (M)
476. [x] 🟢 Abstimmung über die Top-Viertel mit Daumen und Rangliste, ebenfalls über Link. (M) Status: schon im offenen PR #308 (Daumen und Rangliste, Stimmen per Link), hier nicht doppelt gebaut [dc-task:4053178014]
477. [x] 🟢 „Quiz statt Typ“: 5 Fragen („Freitag, 23 Uhr, du bist …“) erzeugen das Profil. (S) Status: schon im offenen PR #308 (5-Fragen-Quiz), hier nicht doppelt gebaut [dc-task:3966154745]
478. [x] 🟢 Konflikt-Karte: Wo sind die Wünsche am weitesten auseinander, und welches Viertel vermittelt am besten. (M) Status: bereits auf main (Kasten „Gegenspieler“ in web/app-more.js, R5-160: Paar mit den verschiedensten Wünschen und vermittelndes Viertel) [dc-task:2755824405]
479. [x] 🟢 Split-Stay: zwei Unterkünfte in zwei Vierteln, wenn kein Kompromiss gut genug ist. (M) Status: schon im offenen PR #308 (Split-Stay), hier nicht doppelt gebaut [dc-task:1188898994]
480. [x] 🟢 Kostenaufteilung nach Zimmergröße („Zimmer-Auktion“). (M) Status: PR, siehe 237 [dc-task:2264555562]
481. [x] 🟢 Zimmerverteilung (Paare, Schnarcher, Frühaufsteher) als Vorschlag. (S) Status: bereits auf main (/planen „Zimmer: wer schläft wo“: Paare, Schnarcher, Leichtschläfer, Frühaufsteher, Nachteulen) [dc-task:2383047397]
482. [x] 🟢 Budget pro Person verschieden („Tom kann nur 120 €“). (S) Status: PR, siehe 240 [dc-task:2915809912]
483. [x] 🟢 Anreise aus verschiedenen Städten, günstigster gemeinsamer Zeitraum. (L) Status: PR, siehe 241 und 243 [dc-task:2689217132]
484. [x] 🟢 Zeitraum-Umfrage („Wann passt es allen?“) mit Kalenderansicht. (M) Status: PR; die Umfrage auf /planen war schon da (IDEEN 243), neu ist die Kalenderansicht [dc-task:3047072750]
485. [x] 🟢 Reisekasse-Rechner (Unterkunft + Anreise + Essen + Ausgehen pro Person). (M) Status: schon im offenen PR #324 (Unterkunft, Anreise, Essen, Ausgehen pro Person), hier nicht doppelt gebaut [dc-task:1386377709]
486. [x] 🟢 Aktivitätenplan pro Tag passend zur Gruppe (Vormittag Sights, Nachmittag Strand, Abend Bar). (L) Status: PR – nicht hier gebaut: „Vor Ort planen“ (Vormittag, Nachmittag, Abend) im offenen PR #310, siehe 251. Wird #310 ohne Merge geschlossen, wieder öffnen. [dc-task:3419987163]
487. [x] 🟢 „Heute Abend“: offene Bars in Laufweite der Unterkunft. (M) Status: PR – nicht hier gebaut: offene Bars in Laufweite zur gewählten Uhrzeit im offenen PR #310, siehe 253. Wird #310 ohne Merge geschlossen, wieder öffnen. [dc-task:0363345844]
488. [x] 🟢 Regenplan bei schlechtem Wetter (Open-Meteo, kostenlos). (M) Status: PR – nicht hier gebaut: Wetter über Open-Meteo mit Viertel-Empfehlung bei Regen ist auf `main` (#307, siehe 86), „Regenplan: Orte mit Dach“ im offenen PR #318 (siehe 258); beide sind noch nicht miteinander verbunden. Wird #318 ohne Merge geschlossen, wieder öffnen. [dc-task:3576803094]
489. [x] 🟢 Packliste je Ziel und Aktivität. (S) Status: PR, siehe 245 [dc-task:3955414841]
490. [x] 🟢 Kalender-Export (`.ics`) für Check-in, Check-out, Reservierungen. (S) Status: PR – nicht hier gebaut: Anreise, Abreise und eigene Termine als .ics im offenen PR #324, siehe 280; das Plugin exportiert gebuchte Etappen schon auf `main`. Wird #324 ohne Merge geschlossen, wieder öffnen. [dc-task:3174137328]
491. [x] 🟢 Offline-Karte des Viertels für unterwegs (PWA). (M) Status: PR – nicht hier gebaut: „Offline-Karte speichern“ (SVG ohne Straßen, weil OpenStreetMap das Herunterladen von Kacheln untersagt) im offenen PR #312, siehe 327. Wird #312 ohne Merge geschlossen, wieder öffnen. [dc-task:2075560274]
492. [x] 🟢 Reise-Rückblick: „Wie zufrieden wart ihr?“ lernt für die nächste Reise. (M) Status: PR – nicht hier gebaut: Frage „Wie zufrieden wart ihr?“ nach der Abreise, die die Gewichte verschiebt, im offenen PR #310, siehe 250. Wird #310 ohne Merge geschlossen, wieder öffnen. [dc-task:2430814264]
493. [x] 🟢 Freunde-Profile speichern („Lena ist immer Party“). (S) Status: PR – nicht hier gebaut: „Freunde-Profile“ im offenen PR #326, siehe 322. Wird #326 ohne Merge geschlossen, wieder öffnen. [dc-task:2661458692]
494. [x] 🟢 Mehrere Reisen verwalten und vergleichen („Barcelona vs. Lissabon“). (M) Status: erledigt, bereits auf `main`: „Meine Reisen“ (web/app-trips.js) verwaltet bis zu 10 Reisen, „Zwei Städte direkt vergleichen“ auf /vergleich vergleicht zum Beispiel Barcelona mit Lissabon. [dc-task:2270191203]
495. [x] 🟢 Ziel-Vorschlag: „Wir wissen noch nicht wohin“ liefert Städte nach Gruppe, Budget und Monat. (L) Status: PR, Reisemonat auf /vergleich (Gruppe und Preislage gab es dort schon). Budget pro Person steckt im offenen PR #324 (siehe 283), „Wir wissen noch nicht wohin“ nach Stimmung im offenen PR #326; wird einer ohne Merge geschlossen, den Teil wieder öffnen. [dc-task:3787805265]
496. [x] 🟢 Überraschungsmodus: Budget und Stimmung angeben, die App wählt die Stadt. (M) Status: PR #326 (offen): „Wir wissen noch nicht wohin“ wählt nach Stimmung und Budget die Stadt; hier nicht doppelt gebaut. [dc-task:2771603295]
497. [x] 🟢 Glücksrad, wenn zwei Viertel gleichauf liegen. (S) Status: PR #331 (offen): Glücksrad über die besten Viertel; hier nicht doppelt gebaut. [dc-task:3444613120]
498. [x] 🟢 Streetview-/Mapillary-Vorschau der Straße der Unterkunft. (M) Status: PR, Links zu Street View und Mapillary im Panel auf der Unterkunftsseite (keine eingebettete Vorschau: bräuchte Schlüssel und schickte die Lage ungefragt weg). [dc-task:3997162396]
499. [rejected: wie schon bei R5-163: Lärmkarten liegen je Stadt bei eigenen Kartendiensten mit eigener Lizenz und neuen Fremdhosts in CSP und Datenschutztext; die Ruhe-Schätzung aus Straßen, Gleisen, Bars und Clubs bleibt] 🟢 Lärmkarten der Städte (EU-Lärmrichtlinie) als Ebene auf der Karte. (L) [dc-task:1709159647]
500. [x] 🟢 Barrierefreie Reise als eigener Modus (Stufen, Aufzug, `wheelchair=yes`). (M) Status: PR, Reisemodus „Barrierefrei“ im Viertel-Finder (stufenfreie Stationen, Aufzüge, Rollstuhlzugang und -WCs, Treppen; Wunsch „Wenig Treppen“); Abfrage auf Knopfdruck, Rangfolge unverändert. [dc-task:0134248176]
501. [x] 🟢 Digital-Nomad-Modus (Coworking, Cafés mit WLAN, lange Aufenthalte). (M) Status: PR, Reisemodus „Digital Nomad“ (Coworking, Cafés mit WLAN, Bibliotheken, Supermärkte, Waschsalons; Wunsch „Gutes WLAN“); lange Aufenthalte wertet R7-725 schon. [dc-task:2117188385]
502. [x] 🟢 Firmen-Offsite-Modus (Meetingraum, WLAN, Gruppenessen). (M) Status: PR #310 (offen): Anlass-Vorlage „Firmen-Offsite“ mit Rollen Arbeitsplatz, Meetingraum, WLAN und Restaurants für die Gruppe; hier nicht doppelt gebaut. [dc-task:1290520519]
503. [x] 🟢 Junggesellenabschied-Modus (Clubs, Aktivitäten, Gruppentische). (M) Status: PR #310 und #305 (offen): Anlass-Vorlage „Junggesellenabschied“, Clubs, Restaurants für die Gruppe, Karaoke, Escape Rooms und Bowling; hier nicht doppelt gebaut. [dc-task:3311205916]
504. [x] 🟢 Reisen mit Kindern (Spielplätze, Ruhezeiten, Kinderwagen-tauglich). (M) Status: PR, Reisemodus „Mit Kindern“ (Spielplätze, Wickeltische, stufenfreie Stationen für den Kinderwagen, Treppen, Bars und Clubs am Abend; Wunsch „Ruhig“). [dc-task:0445790165]
505. [x] 🟢 Haustier-Modus (Hundeparks, Tierärzte). (S) Status: PR, Reisemodus „Mit Hund“ (Hundeparks, Tierärzte, Orte für Hunde, Tierbedarf). [dc-task:1987820306]
506. [x] 🟢 Nachhaltigkeit: Anreise per Zug im CO₂-Vergleich. (M) Status: PR (`web/app-co2.js`: Vergleich Zug, Fernbus, Auto, Flug aus Luftlinie und UBA-Faktoren 2024, ohne Fahrplan) [dc-task:4043827396]
507. [x] 🟢 Locals-Tipp-Modus: wenig Touristen, gute Infrastruktur. (L) Status: PR (Sortierung „Locals-Tipp“; Touristendruck grob aus Sehenswürdigkeiten und Zentrumsnähe, keine Besucherzahlen) [dc-task:2837671061]
508. 🟢 Streaming-Reisebericht aus Fotos nach der Reise (Video per OpenMontage). (L) [rejected: OpenMontage ist ein lokales Video-Werkzeug, kein Teil der Web-App; ein Video aus Reisefotos bräuchte einen Server mit Upload privater Bilder oder eine eigene Video-Pipeline, und StayMatch hilft vor der Buchung, nicht nach der Reise] [dc-task:3957485757]
509. 🟢 Chatbot (Claude) für Rückfragen: „Warum nicht Gràcia?“ mit den eigenen Daten als Grundlage. (L) [rejected: Claude als Chatbot bräuchte einen Server mit API-Schlüssel, laufende Kosten je Frage und würde Reisedaten an einen neuen Dienst schicken; die Web-App ist bewusst ohne Server und Konto. „Warum nicht X?“ ohne KI steht als Nr. 673 im Backlog] [dc-task:0252540792]
510. 🟢 WhatsApp-/Telegram-Bot: „/staymatch Barcelona 5 Leute“. (L) [rejected: Ein WhatsApp-/Telegram-Bot bräuchte einen dauerhaft laufenden Server mit Bot-Token (WhatsApp zusätzlich ein Business-Konto) und würde Gruppendaten speichern; die Web-App ist bewusst ohne Server, der Teilen-Link deckt den Gruppenchat ab] [dc-task:0542081569]

## G. Betrieb, Qualität, Wachstum 📦

511. [x] 🟠 `package.json` mit `dev`, `test`, `build`, `lint`. (S) Status: PR #291 (offen). `dev`, `test` und `build` stehen schon auf main, `lint` bringt PR #291 mit; hier nicht doppelt gebaut. [dc-task:3355471425]
512. ✅ 🟠 GitHub Actions: Syntaxprüfung, Tests, Manifest-Prüfung, ZIP bauen, bei Tag ein Release anhängen. (S) Status: erledigt, bereits auf main (.github/workflows/ci.yml und release.yml prüfen, bauen die ZIP und legen bei Tag einen Release-Entwurf an) [dc-task:1380265515]
513. ✅ 🟠 Vercel-Build-Schritt erzeugt die ZIP, statt sie einzuchecken (siehe 365). (S) Status: erledigt, bereits auf main (scripts/deploy.sh baut die ZIP vor dem Build von dist/, eingecheckt wird sie nicht) [dc-task:1380265515]
514. ✅ (als `vercel.json` umgesetzt) 🟠 `vercel.ts` mit Sicherheits-Headern (CSP, `X-Content-Type-Options`, `Referrer-Policy`) und `cleanUrls`. (S)
515. ✅ 🟠 CSP so festziehen, dass nur eigene Dateien und die OSM-Dienste erlaubt sind (nach dem Selbst-Hosten von Schrift und Leaflet). (S)
516. [x] 🟠 Preview-Deploys manuell per `deploys vercel deploy` vor Produktion testen (Auto-Deploy bleibt aus). (S) Status: PR (Ablauf in CONTRIBUTING.md „Preview vor Produktion“; noch nicht selbst ausgeführt) [dc-task:1876601864]
517. [x] 🟠 Playwright-Test der Web-App mit festen Testdaten, damit Overpass nicht gebraucht wird. (M) Status: PR #291 (offen): `.github/scripts/e2e-csv.mjs` mit Test-CSV statt Overpass in CI; hier nicht doppelt gebaut. (Siehe auch Nr. 211.) [dc-task:2335283471]
518. [x] 🟠 Lighthouse in CI. (S) Status: erledigt, bereits auf main (.github/workflows/audit.yml fährt Lighthouse wöchentlich und von Hand in GitHub Actions gegen die Live-Seite; blockiert keine PRs) [dc-task:2397502558]
519. [x] 🟠 Dependabot für die wenigen Abhängigkeiten (nach dem Selbst-Hosten ohnehin kaum welche). (S) Status: erledigt, bereits auf main (.github/dependabot.yml für GitHub Actions und tests/, monatlich mit 7 Tagen Abkühlzeit) [dc-task:3489589052]
520. [x] 🟠 Issue-Vorlagen: „Plugin erkennt Seite nicht“ (mit Anleitung, was zu kopieren ist, ohne persönliche Daten). (S) Status: bereits auf main (.github/ISSUE_TEMPLATE/plugin-erkennt-seite-nicht.yml mit Anleitung zum Kopieren ohne persönliche Daten) [dc-task:0193217364]
521. ✅ 🟠 `CONTRIBUTING.md` mit „So testest du lokal“, `CODE_OF_CONDUCT.md`, `SECURITY.md`. (S)
522. [x] 🟠 `CHANGELOG.md` und Versionsschema. (S) Status: bereits auf main (CHANGELOG.md mit Versionsschema x.y.z im Kopf, scripts/bump-version.mjs, Ablauf in CONTRIBUTING.md) [dc-task:2321570374]
523. [x] 🟠 GitHub-Topics, Beschreibung, Social-Preview-Bild für das Repo. (S) Status: PR (Beschreibung und Topics waren schon gesetzt; Vorschaubild liegt in .github/social-preview.jpg. Offen, weil aus der Cloud gesperrt: Topic „group-travel“ setzen und das Bild unter Settings → Social preview hochladen) [dc-task:3364299934]
524. [x] 🟠 README mit GIF der Demo und Live-Link ganz oben. (S) Status: PR (Live-Link und Demo-GIF stehen oben in README.md und README.de.md; docs/media/ablauf*.gif aus den vorhandenen Demo-Videos) [dc-task:2277147637]
525. [x] 🟠 Gemeinsamen Code (Gewichte, Distanzfunktion) einmal pflegen und beim Bauen in Web und Plugin einsetzen. (S) Status: erledigt, bereits auf main (Distanzfunktion in shared/core.js, scripts/sync-core.mjs kopiert sie beim Bauen in web/ und extension/, die CI prüft die Kopien; Viertel-Gewichte braucht nur die Web-App, das Plugin bekommt die fertige Wertung über bridge.js) [dc-task:0480605377]
526. [x] 🟠 JSDoc-Typen oder TypeScript für `parse.js`/`rank.js`, damit Airbnb-Änderungen früh auffallen. (M) Status: PR #313 (offen) – JSDoc-Typen für parse.js, rank.js und bridge.js mit `npm run check:types` in der CI; hier nicht doppelt gebaut [dc-task:2590424611]
527. [rejected: noch kein zweites Portal aktiv – parse-booking.js und parse-vrbo.js stehen nicht im Manifest; der Umzug beträfe fast jede Datei, die Deploy-Skripte und alle offenen PRs, und shared/ mit sync-core trennt den Kern schon] 🟠 Ordnerstruktur `packages/core`, `apps/web`, `apps/extension`, sobald ein zweites Portal dazukommt. (M) [dc-task:0980808072]
528. [x] 🟠 Product-Hunt-Start, r/travel, r/solotravel, Junggesellenabschied-Foren, Reisegruppen-Communities. (S) Status: PR #312 (offen) – Texte und Prüfliste in docs/launch/product-hunt.md und docs/launch/reddit-foren.md; Einreichen und Posten geschieht nur mit ausdrücklichem Ja des Betreibers, nichts wurde veröffentlicht [dc-task:1336396282]
529. [x] 🟠 Kurzvideos (Reels/TikTok): „So findest du das Viertel für deine Gruppe“. Skripte mit den vorhandenen Skills. (S) Status: PR #338 (offen) – Skript „Wo ihr in Barcelona wohnen solltet“ (Viertel für die Gruppe finden) in docs/launch/reels-barcelona.md; Drehen und Posten macht ein Mensch [dc-task:2942990100]
530. [x] 🟠 SEO-Seiten „Beste Viertel in Barcelona für Gruppen“ aus den eigenen Daten, statisch erzeugt. Nur mit echten, geprüften Daten. (M) Status: PR #312 (offen) – Abschnitt „Beste Viertel in <Stadt> für Gruppen“ auf allen Stadtseiten DE und EN, aus den eigenen Daten erzeugt [dc-task:2989382167]
531. [rejected: die Gespräche kann keine Sitzung führen; Leitfaden in docs/nutzer-interviews.md, Durchführen bleibt Handarbeit] 🟠 Nutzer-Interviews mit 5 Gruppen, die gerade planen. Wichtigster Schritt vor mehr Features. (S) [dc-task:3875540931]
532. [rejected: es gibt keine Affiliate-Links, also nichts zu kennzeichnen (Startseite sagt „ohne Werbung und ohne bezahlte Platzierung“); die Kennzeichnung gehört in den PR, der die erste Partnerkennung einbaut] 🟠 Affiliate-Links (Booking.com, GetYourGuide) offen als solche kennzeichnen. (M) [dc-task:4018730656]
533. [rejected: laut Punkt selbst erst bei echtem Bedarf, und den belegt noch nichts (Interviews, IDEEN 531, stehen aus); bräuchte Konten, Zahlung und Server, wie IDEEN 332] 🟠 Premium-Idee: Gruppen-Sync, Preisalarme, KI-Zusammenfassungen. Erst bei echtem Bedarf. (L) [dc-task:0661505503]
534. [x] 🟠 GitHub Sponsors für das Open-Source-Projekt. (S) Status: PR, .github/FUNDING.yml angelegt; GitHub Sponsors selbst muss der Kontoinhaber beantragen (Bank- und Steuerdaten), erst dann wirkt der Knopf [dc-task:1140142183]
535. [x] 🟠 Partner-API prüfen: Booking.com Demand API als sauberer Weg zu Unterkunftsdaten ohne Seitenlesen. (L) Status: PR, geprüft in docs/partner-api.md: nur für Booking-Vertragspartner und nur mit eigenem Server, deshalb nichts eingebaut [dc-task:1443826662]

---

## Meine Top 10 für die nächste Runde

1. **#373, #374, #375** Schrift und Leaflet selbst hosten, FAQ-Aussage zu Daten richtigstellen. Das ist der einzige Punkt mit echtem Rechtsrisiko und schnell erledigt.
2. **#378** Künftige Commits mit noreply-Adresse.
3. **#346, #347** Zwei echte Fehler im neuen Code (Enter-Doppelstart, leere Ergebnisliste).
4. **#348, #349** Falsche Wertung bei Park-Sehenswürdigkeiten und Preissprung.
5. **#350** Plaketten nach Neuaufbau von Airbnb wieder setzen.
6. **#362, #455** Beispiel kennzeichnen, Vorschaubild für WhatsApp.
7. **#365, #512, #513** ZIP beim Deploy bauen, CI einrichten.
8. **#436** Daten für 50 Städte vorab, damit niemand eine Minute wartet.
9. **#475** Gruppen-Link ohne Konto: Jede Person wählt ihren Typ selbst.
10. **#389** Chrome Web Store, damit der Entwicklermodus wegfällt.

---

# Runde 3: Korrekturen, Fehler und neue Ideen

Stand: 09.11.2026, Commit `dc1e2eb`. Gelesen: alle Dateien in `web/`, `extension/`, `scripts/`, `tests/`, `.github/`, dazu `README.md`, `KONZEPT.md`, `PRIVACY.md`, `STORE.md` und `IDEEN.md` (Runde 1 + 2, Nr. 1–535).
Die Nummern setzen `IDEEN.md` fort. Was dort schon steht, kommt hier nicht noch einmal vor. Ergebnis: 317 neue Punkte (Nr. 536–852), zusammen also 852. Mehr Punkte wären nur Wiederholungen aus Runde 1 und 2 in anderen Worten.
Legende: 🔴 Fehler · 🟠 Verbesserung · 🔵 Recht/Datenschutz · 🟢 Feature · 🧪 mit Node im Code nachgeprüft · 🔍 nur auf der echten Airbnb-Seite prüfbar. Aufwand: S / M / L.

---

## A. Korrekturen an Punkten, die in IDEEN.md als ✅ markiert sind
536. [x] 🔴 **#5 ist nicht erledigt.** `content.js:149` graut nur 👎-Karten aus. Zu wenige Betten, unter 4,5 Sterne oder über Budget werden nicht ausgegraut. Umsetzen oder Haken entfernen. (S) Status: PR, ausgegraut werden auch Karten mit zu wenig Betten, unter 4,5 Sternen, über Budget oder mit unpassendem Zimmer; die Plakette bleibt voll sichtbar [dc-task:2897112485]
537. ✅ 🔴 **#6 ist nicht erledigt.** Es gibt kein Sammeln über mehrere Seiten: `lastSearch` (`content.js:115`) wird bei jeder Seite überschrieben, die Top 3 kommen nur aus der aktuellen Seite. Auch der Satz auf der Landingpage „Blättern bewertet neue Unterkünfte mit“ verspricht mehr. Sammeln je Suche (URL ohne Seiten-/Kartenparameter als Schlüssel) bauen. (M)
538. ✅ 🔴 🧪 **#9 nur halb.** Zeigt Airbnb den Preis pro Nacht (`isTotal=false`), schreibt `rank.js:91` „120 € gesamt (24 pro Person)“. Nachgeprüft. Beschriftung und Pro-Kopf-Rechnung nach `isTotal` trennen. (S)
539. [x] 🔴 **#3 nur halb.** Die Plakette zeigt nur „StayMatch 82“ (`content.js:147`). „Zu teuer“ und „zu wenig Betten“ stehen nur im Tooltip, den man auf Touch-Geräten nie sieht. Kurzgrund in die Plakette. (S) Status: PR, Plaketten unpassender Karten zeigen den Kurzgrund („42 · zu teuer“) [dc-task:1120327068]
540. [x] 🔴 **#25 nur halb.** Die Abfrage wird nicht aus `CATEGORIES` (`scoring.js:3`) erzeugt, sondern steht zweimal von Hand im Code (`app.js:83`, `prefetch-cities.mjs:212`). Die nächste neue Kategorie fehlt sonst wieder in einer der drei Stellen. (S) Status: PR, die Abfrage wurde schon auf main aus CATEGORIES erzeugt (overpassQuery in core.js, für App und Vorab-Abruf); neu ein Test, falls eine Kategorie einen Schlüssel außerhalb von OSM_KEYS bekommt [dc-task:0669028815]
541. [x] 🟠 **#158 nur halb.** Das CSS liegt als String in `content.js`. Die Plaketten auf den Karten stehen außerhalb des Shadow DOM und haben Inline-Styles. (S) Status: PR, Plaketten-Stile liegen in extension/badge.css statt inline; das Panel-CSS bleibt als Text in content-common.js, weil eine Datei dafür web_accessible_resources bräuchte, woran Airbnb das Plugin erkennen könnte [dc-task:2964029082]
542. [x] 🟠 **#175 Text falsch.** Umgesetzt über `bridge.js` + `localStorage`, nicht über `externally_connectable`. Doku anpassen. (S) Status: PR, Text von #175 nennt jetzt bridge.js und localStorage [dc-task:3987603251]
543. ✅ 🔴 **#191 liefert falsche Werte.** Der Preisverlauf (`content.js:217`) vergleicht Preise verschiedener Reisedaten. Wer zwei Daten ansieht, liest „+40 %“, obwohl sich nichts geändert hat. Preis je `checkin/checkout` speichern. (S) Status: erledigt, bereits auf main (der Preisverlauf auf der Unterkunftsseite vergleicht nur Einträge mit gleicher Anreise, Nächtezahl und Währung (priceKey in extension/content-listing.js)) [dc-task:1707607372]
544. ✅ 🟠 **#203 nicht sichtbar.** „Schon angesehen“ steht nur im Tooltip und in der Begründung, nicht als Markierung auf der Karte. (S) Status: PR (die Plakette zeigt „👁 schon angesehen“; der Absturz des Such-Skripts (const G doppelt in extension/content-search.js), der sie verhinderte, ist in diesem PR behoben) [dc-task:0211978107]
545. ✅ 🟠 **#204 Text falsch.** 👎-Karten werden nicht versteckt, sondern nur auf 45 % Deckkraft gesetzt. Text ändern oder Schalter „ausblenden“ bauen. (S) Status: erledigt, bereits auf main (Schalter „Nicht passende Karten ausblenden statt abdunkeln“ im Popup (settings.hideUnfit)) [dc-task:1317958543]
546. ✅ 🔵 **#475 Text falsch.** Der Teilen-Link ist nicht verschlüsselt. Base64 (`app.js:247`) kann jeder lesen, auch Namen der Freunde. Text ändern oder wirklich verschlüsseln (Schlüssel im Fragment). (S) Status: erledigt, bereits auf main (Datenschutz-Seiten, PRIVACY.md und KONZEPT.md sagen „kodiert, nicht verschlüsselt“ und nennen die lesbaren Namen) [dc-task:4065420645]
547. ✅ 🟠 **Landingpage, Funktion „Lernt deinen Geschmack“:** Das Geschmacksprofil wiegt nur 5 % (`rank.js:65`), also höchstens ±2,5 Punkte. Entweder Gewicht erhöhen oder die Aussage abschwächen. (S) Status: erledigt, bereits auf main (Gewicht ist jetzt 0,10 (extension/rank.js), die Startseite sagt „Geschmack bis 10“, „Lernt deinen Geschmack“ steht nicht mehr da) [dc-task:1400188152]
548. ✅ 🟠 **Landingpage-Hero:** „…und empfiehlt direkt die drei besten Unterkünfte dort“ gilt nur mit Plugin in Desktop-Chrome. Auf dem Handy passiert das nicht. Einschränkung nennen. (S) Status: erledigt, bereits auf main (der Satz „empfiehlt direkt … dort“ ist weg, am Handy zeigt der Hero „Das Plugin läuft nur im Browser am Computer“ (web/index.html, en.html)) [dc-task:1688077574]

## B. Neue Fehler, im Code belegt
549. 🔴 🧪 **Sicherheit:** `popup.js:13` `safeUrl` lässt `https://www.airbnb.evil.com/rooms/1` durch (nachgeprüft). Über eine importierte JSON-Datei landet so ein Phishing-Link in der Liste. Hostname exakt gegen die Länderliste prüfen (`new URL(u).hostname`). (S) (Status: PR – `safeUrl` prüft den Hostnamen schon exakt über `isRoomUrl`; Test `r7-extension-w3.test.js` mit `www.airbnb.evil.com`)
550. 🔴 🧪 `content.js:175`: Aus „Die Wohnung war gar nicht laut“ wird „👍 laut“ (nachgeprüft). Negative Stichworte brauchen ein Gegenwort („👍 ruhig“). (S) (Status: PR – „nicht laut“ zeigt jetzt „👍 ruhig“, `hints.neg.laut`)
551. 🔴 🧪 `content.js:164`: Aus „Nicht nur sauber, sondern auch schön“ wird „⚠️ nicht sauber“ (nachgeprüft). „nicht nur“ als Verneinung ausnehmen. (S) (Status: PR – „nicht nur“ wird in `hints.js` schon ausgenommen; Test in `r8-parse-rank-hints.test.js`)
552. 🔴 🧪 `content.js:159`: „Straßenlärm“, „Verkehrslärm“ und „Lärmbelästigung“ werden nicht erkannt, weil `\b` in JavaScript nur ASCII kennt (nachgeprüft). Deutsche Zusammensetzungen per Teilwort erkennen (`/lärm/i`). (S) (Status: PR – Zusammensetzungen per `\p{L}*lärm\p{L}*`, Baulärm bleibt bei „Baustelle“)
553. ✅ 🔴 🧪 `content.js:172`: Die Verneinung sucht 30 Zeichen zurück, auch über Kommas. „Kein Aufzug, aber sauber“ wird zu „nicht sauber“. Fenster am Satzzeichen beenden. (S) Status: erledigt, bereits auf main (extension/hints.js prüft die Verneinung je Teilsatz, Test in tests/parse-rank-hints.test.js) [dc-task:2477696621]
554. ✅ 🔴 🔍 `content.js:193`: Die Selektoren `[data-review-id]` und `[data-testid*="review"]` können Container und Kind-Element gleichzeitig treffen, dann zählt jeder Treffer doppelt („(2×)“). Verschachtelte Treffer entfernen. (S) Status: erledigt, bereits auf main (outer() in extension/content-listing.js verwirft verschachtelte Treffer; nicht auf der echten Airbnb-Seite geprüft) [dc-task:3991485728]
555. ✅ 🔴 🧪 `rank.js:73`: Ohne Nächtezahl wird der Preis pro Nacht mit dem Gesamtbudget verglichen. 120 € gegen 2000 € gibt 0,82, „passt super“. In dem Fall den Preis-Teil weglassen. (S)
556. ✅ 🔴 `content.js:108`: Das Budget ist das Gesamtbudget für `trip.nights`. Ändert man auf Airbnb den Zeitraum (andere Nächtezahl), vergleicht das Plugin mit dem alten Gesamtbetrag. Budget pro Nacht × aktuelle Nächte. (S) Status: erledigt, bereits auf main (budgetFor in extension/rank.js rechnet das Budget auf die aktuellen Nächte um) [dc-task:1523920292]
557. ✅ 🔴 `content.js:106`: Die Personenzahl aus dem Viertel-Finder schlägt `adults` aus der Airbnb-Adresse. Wer auf Airbnb auf 6 Gäste erhöht, wird weiter mit 5 bewertet. Airbnb-Wert bevorzugen oder die Abweichung anzeigen. (S) Status: erledigt, bereits auf main (resolvePeople in extension/rank.js nimmt den Airbnb-Wert und meldet die Abweichung) [dc-task:2637424981]
558. [x] 🔴 `content.js:101`: Die Reise gilt schon, wenn nur das Anreisedatum gleich ist, auch in einer anderen Stadt. Stadt bzw. Kartenausschnitt mitprüfen. (S) Status: erledigt, bereits auf main (R.tripFits in extension/rank.js prüft Nähe zu den Vierteln bzw. den Ortsnamen der Suche; gleiches Datum allein reicht nicht) [dc-task:1716808390]
559. [x] 🔴 `content.js:115`: Die Links in `lastSearch` haben keine Suchparameter. Klickt man im Popup, öffnet sich die Unterkunft ohne Datum und Gäste, und der Preis pro Nacht wird nicht erkannt. `location.search` anhängen wie im Panel (`content.js:124`). (S) Status: PR (lastSearch.top speichert die Links über roomUrl() mit check_in, check_out und Gästen, ohne Such-ID und Kartenausschnitt) [dc-task:0163502070]
560. [x] 🔴 `content.js:81`: Der Minimiert-Zustand des Unterkunfts-Panels wird gespeichert (`min:sm-room`), aber nie gelesen. Nur das Such-Panel merkt ihn sich. (S) Status: erledigt, bereits auf main (content-listing.js liest min:sm-room; Test R6-46 in tests/r6-panel-ux.test.js) [dc-task:1071827982]
561. [x] 🔴 `content.js:82`: ✕ entfernt das Panel, aber beim nächsten Blättern baut es sich wieder auf. „Für diese Seite geschlossen“ merken. (S) Status: PR (✕ gilt für die Seite: Unterkunft bzw. Suche samt Blättern; Alt+Shift+M und das Popup holen das Panel zurück) [dc-task:3854547194]
562. [x] 🔴 `content.js:149`: Das Ausgrauen hängt am Text „👎“ in der Warnliste. Ändert jemand den Text oder übersetzt ihn, bricht es. Eigenes Feld `rank.disliked` nutzen. (S) Status: erledigt, bereits auf main (content-search.js graut über l.rank.disliked aus, nicht über den Warntext; tests/content-search.test.js) [dc-task:3799711727]
563. [x] 🔴 `content.js:30`: `minRating` ist die schlechteste gelikte Bewertung. Ein einziges 👍 bei 4,2 senkt die Schwelle für alles. Median nehmen. (S) Status: erledigt, bereits auf main (buildTaste in rank.js nimmt den Median − 0,05; tests/rank.test.js) [dc-task:3498164586]
564. [x] 🔴 `rank.js:57`: Der Geschmacks-Preis teilt `totalPrice` durch die Nächte, auch wenn `totalPrice` schon ein Preis pro Nacht ist. Dann liegt er um den Faktor der Nächtezahl daneben. (S) [dc-task:2969884555] Erledigt: schon auf main, `tasteScore` nimmt `perNight` und teilt nur Gesamtpreise durch die Nächte (Test in tests/rank.test.js).
565. [x] 🔴 `content.js:29`: Das Profil mittelt Preise über Währungen hinweg (€ und CHF zusammen). Je Währung getrennt rechnen. (S) Status: erledigt, bereits auf main (avgPricePerNightByCurrency rechnet je Währung; tests/rank.test.js) [dc-task:0327494454]
566. [x] 🔴 🧪 `parse.js:8`: `num` nimmt die erste Zahl. Aus „4 Nächte: 702 €“ wird 4 (nachgeprüft). Die Zahl direkt am Währungszeichen nehmen. (S) Status: erledigt, bereits auf main (num nimmt den Betrag am Währungszeichen; tests/parse.test.js prüft „4 Nächte: 702 €“) [dc-task:3372775307]
567. [x] 🔴 `parse.js:14`: `\$` erkennt „US$“, „A$“, „C$“ alle als „$“. Auf airbnb.com.au und .ca werden Dollar-Arten vermischt. (S) Status: PR (Code aus #375: ausgeschriebene US$/A$/C$ waren schon getrennt; neu: bloßes $ auf .com.au/.ca ist A$/CA$, Code dahinter zählt, AU$/C$ zusammengelegt) [dc-task:3516110570]
568. ✅ 🔴 `parse.js:76`: Die Rückfall-Preiszeile für Karten ohne Seitenzustand (Seite 2, nach Kartenverschieben) sucht nur €/$/£/CHF. Auf .pl, .dk, .se und .no fehlt dort der Preis (zł, kr). `currency()` kennt beide schon. (S) [x] Status: erledigt, bereits auf main (Rückfallzeile nutzt CUR_RE mit zł und kr; Test in tests/parse.test.js) [dc-task:1230652418]
569. ✅ 🔴 🔍 `parse.js:58`: „gesamt|total“ verpasst Niederländisch „totaal“ und Polnisch „łącznie“ (prüfen, ob Airbnb dort genau diese Wörter nutzt). Dort wird ein Gesamtpreis als Preis pro Nacht behandelt und mit der Nächtezahl multipliziert. (S) [x] Status: erledigt, bereits auf main (TOTAL_RE kennt totaal und łącznie; ob Airbnb genau diese Wörter nutzt, ist nicht live geprüft) [dc-task:2229998730]
570. ✅ 🔴 🧪 `parse.js:20`: Sterne werden nur im Format „4,9 (12)“ erkannt. „4,9 · 12 Bewertungen“ ergibt nichts (nachgeprüft). 🔍 Welche Formate Airbnb gerade nutzt, prüfen. (S) [x] Status: erledigt, bereits auf main (rating() liest „4,9 · 12 Bewertungen“; aktuelle Airbnb-Formate nicht live geprüft) [dc-task:2922425730]
571. ✅ 🔴 🧪 `parse.js:29`: „2 Doppelbetten“ und „1 Schlafsofa“ ergeben keine Betten (nachgeprüft). Doppelbetten sollten für 2 Plätze zählen. (S) [x] Status: erledigt, bereits auf main (2 Doppelbetten = 2 Betten, 4 Schlafplätze; 1 Schlafsofa = 1) [dc-task:3110383605]
572. ✅ 🔴 `parse.js:81`: Das Viertel wird aus dem Titel nur nach „in/im“ gelesen. Französisch „à“, Spanisch „en“ und Italienisch „a“ fehlen. (S) [x] Status: erledigt, bereits auf main (LOCALITY_RE kennt à, en, a) [dc-task:1049987619]
573. ✅ 🔴 `parse.js:30` + `rank.js`: Die Zahl der Bäder wird gelesen, aber nie genutzt. 6 Leute mit 1 Bad sollten eine Warnung bekommen. (S) [x] Status: erledigt, bereits auf main (Warnung ab mehr als 4 Personen je Bad, rank.baths.few) [dc-task:2284054448]
574. ✅ 🔴 `parse.js:31`: „Gewerblicher Gastgeber“ (`pro`) wird gelesen, aber nirgends angezeigt oder bewertet. (S) [x] Status: erledigt, bereits auf main (Warnung „Gewerblicher Gastgeber“ mit kleinem Abzug) [dc-task:4292353943]
575. ✅ 🔴 `parse.js:55`: Die Art der Unterkunft (`kind`, z. B. „Privatzimmer“) wird nicht geprüft. Ein Privatzimmer für 5 Personen braucht eine Warnung. (S) [x] Status: erledigt, bereits auf main (Privatzimmer ab 3 Personen und geteilte Räume werden gemeldet) [dc-task:4222719791]
576. ✅ 🔴 `rank.js:93`: Ist nur die Zahl der Schlafzimmer bekannt, steht „? Betten, 3 Schlafzimmer für 5“, und Schlafzimmer werden wie Betten gezählt. (S) [x] Status: erledigt, bereits auf main (Schlafzimmer zählen nicht als Betten, kein „? Betten“; Test in tests/rank.test.js) [dc-task:1615348734]
577. 🟠 🧪 `scoring.js:14` **Designfrage Chill-Typ:** Chill ist der einzige Typ mit negativem Gewicht. Im idealen Chill-Viertel erreicht er 100, aber in jedem belebten Viertel liegt er sofort unten und wird fast immer zum „Minimum“, das 60 % der Wertung bestimmt. Gewollt? Wenn nicht: Abzug erst ab einer Schwelle (z. B. erst ab vielen Clubs) statt ab der ersten Bar. (S) (Status: PR – Analyse, keine Änderung am Verhalten: Der Abzug wirkt höchstens mit Gewicht |neg|/max(Wünsche,|neg|) = 50 %, nicht voll. Das eigentliche Gefälle kommt von der Wurzel-Normierung (`scoring.js:151`): schon ein Viertel mit 6 % des Party-Bezugswerts hat norm 0,22. Beispiel Chill-Profil (Chillen 1, Essen 0,5 …) bei sonst gleichen Werten: Party-Anteil 0 → 67, 0,1 → 64, 0,25 → 59, 0,5 → 50, 1 → 34. Chill ist auch nicht mehr der einzige Typ mit negativem Gewicht (Familie −0,8, Natur −0,3). Entscheidung beim Betreiber: so lassen, oder Abzug erst ab einer Schwelle der Normierung; Tests in `r5-scoring-property.test.js` müssten dann angepasst werden.)
578. ✅ 🔴 `scoring.js:51`: `personScore` rundet, `groupScore` rechnet mit den gerundeten Werten weiter. Das erzeugt unnötige Gleichstände, und bei Gleichstand ist die Reihenfolge zufällig. Intern ungerundet rechnen, bei Gleichstand nach Durchschnitt sortieren. (S) [x] Status: PR (groupScore rechnet ungerundet; Reihenfolge nach genauem Gesamtwert, bei Gleichstand nach Durchschnitt) [dc-task:2260349120]
579. [x] 🔴 `scoring.js:79`: Der Such-Link geht immer auf airbnb.de. Nutzer in der Schweiz und in Österreich bekommen eine andere Währung und Domain. Domain aus der Browsersprache ableiten oder wählbar machen. (S) Status: PR (Code aus #375: die Region der Browsersprache wählt die Domain: AT, CH, GB, DE; sonst wie bisher Seitensprache und Reiseziel) [dc-task:1184067295]
580. 🔴 `app.js:256`: Wer einen Teilen-Link öffnet, verliert ohne Rückfrage die eigene gespeicherte Gruppe (`save()` in Zeile 265). Vorher fragen oder als zweite Reise speichern. (S) Status: PR (eigene Gruppe wird vor dem Überschreiben als „Vorherige Gruppe“ gespeichert) [dc-task:4250241796]
581. [x] 🔴 `app.js:58`: Der Knopf „Beispiel“ überschreibt die Gruppe ohne Rückfrage und ohne Rückgängig. (S) Status: erledigt, bereits auf main: „Beispiel“ bietet 15 Sekunden „Rückgängig“ (auch Strg+Z) und stellt die Gruppe wieder her (im Browser geprüft). [dc-task:3888677501]
582. [x] 🔴 `app.js:262`: Daten aus dem Link werden ohne Datumsprüfung übernommen, und `syncMin()` wird nicht aufgerufen. Anreise in der Vergangenheit und Abreise vor Anreise sind so möglich. (S) Status: erledigt, bereits auf main (applyForm übernimmt nur gültige Daten ab heute, applyShared ruft syncMin auf) [dc-task:0454768893]
583. [x] 🔴 `app.js`: Nur die Gruppe wird gespeichert. Stadt, Zeitraum und Budget sind nach einem Neuladen weg und stehen wieder auf Barcelona/2000 €. (S) Status: erledigt, bereits auf main (saveForm/applyForm unter sm_form: Stadt, Zeitraum, Budget, Umkreis) [dc-task:0770532565]
584. [x] 🔴 `app.js:57`: Leere Namen sind erlaubt. Dann heißen die Chips „: 55“. Leere Namen durch „Person 3“ ersetzen. (S) Status: PR (leeres Namensfeld wird beim Verlassen oder bei Enter zu „Person n“, Ergebnisse zeigen schon beim Tippen keinen leeren Namen) [dc-task:3786892412]
585. [x] 🔴 `app.js:33`: Auch die letzte Person lässt sich löschen. Der Fehler kommt erst beim Suchen. Löschen der letzten Person sperren. (S) Status: erledigt, bereits auf main (bei nur einer Person ist ✕ ausgeblendet) [dc-task:3884021848]
586. [x] 🔴 `app.js`: Die Oberfläche hat keine Obergrenze für Personen, der Teilen-Link lehnt aber mehr als 30 ab (`app.js:259`). Ein Link mit 31 Personen ist also „beschädigt“. Grenze in der Oberfläche setzen. (S) Status: PR (bei 30 Personen ist „+ Person hinzufügen“ gesperrt, auch Enter fügt keine dazu) [dc-task:3008937696]
587. [x] 🔴 `app.js:203`: Schlägt eine neue Suche fehl, zeigt die Karte weiter die Kreise der vorigen Stadt. Karte bei Fehler ausblenden. (S) [rejected: seit R902 bleiben bei einer gescheiterten Suche die alten Ergebnisse stehen; die Karte (restoreMap) gehört zu ihnen, sie allein auszublenden wäre widersprüchlich] [dc-task:2081330420]
588. [x] 🔴 `app.js:300`: Ob das Plugin installiert ist, wird nach festen 800 ms geprüft. Lädt `bridge.js` später, steht dort fälschlich „installiere das Plugin“. Auf ein Ereignis von `bridge.js` warten. (S) Status: PR (die Erkennung per MutationObserver war schon auf main; der übrige 800-ms-Timer ist entfernt) [dc-task:3399258640]
589. [x] 🔴 `app.js:131`: `data/index.json` wird bei jeder Suche neu geladen, obwohl die Datei leer ist (`{}`). Einmal laden und merken. (S) Status: erledigt, bereits auf main (loadIndex merkt das Ergebnis; index.json ist gefüllt) [dc-task:1140296586]
590. [x] 🔴 `app.js:64` vs. `prefetch-cities.mjs:200`: Die Live-Suche schickt die Sprache als Header, das Skript als Parameter. Nominatim kann dann verschiedene Stadtnamen liefern, und die Aliase im Index passen nicht. Beides gleich machen. (S) Status: PR (die Live-Suche schickt die Sprache jetzt als accept-language-Parameter wie das Skript) [dc-task:0071149138]
591. [x] 🔴 `app.js:199`: „251 Viertel ausgewertet. Die besten:“ zeigt dann aber 8. Besser „Top 8 von 251“. (S) Status: PR (Statuszeile „Top 8 von 251 Vierteln …“, DE und EN) [dc-task:2148331132]
592. [x] 🔴 `app.js:211`: Unter „In der Nähe“ stehen oft Cafés, weil Cafés als Chill zählen und ohne Wikidata gleich sortiert werden. Sehenswürdigkeiten zuerst. (S) Status: PR (Sehenswürdigkeiten als erste Zeile; Cafés ohne Wikidata hinter Parks und Stränden) [dc-task:0860033422]
593. [x] 🔴 `app.js:241`: Drei dauerhafte Tooltips überdecken sich bei nahen Vierteln. Nur bei Platz 1 dauerhaft, oder Nummern-Marker. (S) Status: erledigt, bereits auf main (Nummern-Marker, Tooltips der Viertel nur beim Zeigen; dauerhaft ist nur „Zentrum (Annahme)“) [dc-task:2391469650]
594. [x] 🔴 `bridge.js:7`: Die Reise wird nur übertragen, nie gelöscht. Das Plugin nutzt eine Reise aus dem Mai noch im Dezember. Ablauf nach dem Abreisedatum. (S) Status: PR (Plugin löscht die Reise nach dem Abreisetag, auch ohne erneuten Besuch der Website) [dc-task:0716196071]
595. 🔵 `manifest.json:55`: `http://localhost:8765/*` steht im veröffentlichten Plugin. Jede lokale Seite auf Port 8765 kann dem Plugin eine Reise unterschieben. Nur im Entwickler-Build. (S) Status: erledigt, bereits auf main (Store-Build ohne localhost, PR #72) [dc-task:2163361062]
596. [x] 🔴 `manifest.json`: Kein `minimum_chrome_version`, obwohl die Promise-Form von `chrome.storage` gebraucht wird (Chrome 88+). (S) Status: erledigt, bereits auf main (extension/manifest.json: minimum_chrome_version 110) [dc-task:4105289248]
597. [x] 🔴 `build-plugin-zip.sh:6`: `-x '.*'` schließt nur versteckte Dateien im obersten Ordner aus. `icons/.DS_Store` landet im ZIP. Besser `-x '*/.*' '.*'`. (S) Status: erledigt, bereits auf main (scripts/build-plugin-zip.sh schließt '.*' und '*/.*' aus, Test r6-503) [dc-task:0498151024]
598. [x] 🔴 `popup.js:84`: CSV ohne UTF-8-BOM. Excel zeigt „Ã¤“ statt „ä“. (S) Status: erledigt, bereits auf main (CSV beginnt mit UTF-8-BOM) [dc-task:4111476672]
599. [x] 🔵 `popup.js:83`: CSV-Formel-Einschleusung: Titel oder Notiz, die mit `=`, `+`, `-` oder `@` beginnen, führt Excel als Formel aus. Mit vorangestelltem `'` entschärfen. (S) Status: erledigt, bereits auf main (Zellen mit =, +, -, @, Tab oder CR bekommen ein vorangestelltes Hochkomma) [dc-task:3290655603]
600. [x] 🔴 `popup.js:80/90`: Der JSON-Export enthält die Reise, der Import übernimmt sie aber nicht. (S) Status: erledigt, bereits auf main (die volle Sicherung wird samt Reise importiert, wenn keine gespeichert ist; der bereinigte Export lässt Reisedaten bewusst weg; Test r8-popup-common) [dc-task:1125803015]
601. [x] 🔴 `popup.js:92`: Der Import überschreibt vorhandene Einträge komplett. Eigene 👍 und Notizen sind dann weg. Zusammenführen (neuere gewinnen). (S) Status: erledigt, bereits auf main (applyImport/mergeListing in extension/import.js: eigene Stimme und Notiz bleiben, neuere gewinnen) [dc-task:3907202500]
602. [x] 🔴 `popup.js:78`: `URL.createObjectURL` wird nie freigegeben. (S) Status: erledigt, bereits auf main (revokeObjectURL in popup.js, options.js und print.js) [dc-task:1552479409]
603. [x] 🔴 `popup.js:59`: Budget 0 wird als „? €“ angezeigt. (S) Status: PR (Code aus #375: ohne Budget entfällt der Teil; mit Budget steht die Währung der Reise statt immer €) [dc-task:2285422356]
604. [x] 🔴 `popup.html`: Kein `<title>`. Screenreader lesen nur „Erweiterung“. (S) Status: PR (Code aus #375: <title>StayMatch</title> in popup.html) [dc-task:4058643697]
605. [x] 🔴 `content.js:184`: `break` beendet nur die innere Schleife. Ein späteres JSON-LD-Skript kann den Treffer überschreiben. (S) Status: erledigt, bereits auf main (content-listing.js roomData: eine Schleife, `if (ld) break`, der erste Treffer gilt; erneut geprüft) [dc-task:3173155970]
606. [x] 🔴 🔍 `content.js:196`: Der Rückfall-Titel `document.title` enthält „ · Airbnb“ bzw. „- Airbnb“. Abschneiden. (S) Status: PR (Code aus #375: „- Airbnb“ wurde schon abgeschnitten, neu auch „ · Airbnb“) [dc-task:2725434222]
607. 🔴 `app.html`: Keine `og:`-Tags. Der Teilen-Link zeigt auf `app.html` und hat in WhatsApp darum keine Vorschau, obwohl genau dieser Link in den Gruppenchat soll. (S) Status: erledigt, bereits auf main (og:-Tags und twitter:card in web/app.html) [dc-task:2807594827]
608. [x] 🔴 `app.html`: `<label>Gruppe</label>` gehört zu keinem Feld. `fieldset` + `legend` verwenden. (S) Status: erledigt, bereits auf main (web/app.html hat kein <label>Gruppe</label> mehr; die Reisenden stehen ohne verwaistes Label; erneut geprüft) [dc-task:2852662400]
609. [rejected: Seite startet nicht mehr dunkel; Hell ist seit #41 bewusst Standard (R6-226, R7-357), eigene Wahl und „System“ werden beachtet] 🔴 `index.html`: Die Landingpage startet immer dunkel und ignoriert `prefers-color-scheme`. Erst die Systemeinstellung nehmen, dann die eigene Wahl. (S)  [dc-task:0089428334]
610. 🔴 **Aus deinem Screenshot:** Bei ca. 900 px Fensterhöhe liegen die Hero-Knöpfe „Viertel finden →“ unter dem sichtbaren Bereich. Abstand oben und Schriftgröße der Überschrift verkleinern, damit der Knopf ohne Scrollen sichtbar ist. (S) Status: erledigt, bereits auf main (Hero-Knöpfe der Startseite enden bei 1440×900 bei ca. 604 px, gemessen) [dc-task:0602098887]
611. [x] 🔴 `deploy.sh`: Lädt hoch, ohne vorher die Tests laufen zu lassen. `node --test` davor. (S) Status: erledigt, bereits auf main (scripts/deploy.sh bricht vor dem Hochladen bei Fehlern in npm test, also node --test, und npm run check ab) [dc-task:3646392159]
612. [x] 🔴 `scoring.js:5` vs. `scoring.js:14`: „Chillen“ bei den Kategorien, „Chill“ bei den Typen, „Essen“ vs. „Foodie“, „Sightseeing“ vs. „Sights“ auf der Landingpage. Einheitliche Begriffe. (S) Status: PR; die Kategorie heißt wie der Typ „Chill“ (auch auf den Stadtseiten). „Sights“ steht nicht mehr auf der Landingpage. „Foodie“ (Typ, eine Person) und „Essen“ (Kategorie) bleiben bewusst getrennt wie „Party“ und „Barszene“ [dc-task:3702571347]
613. [x] 🔴 `PRIVACY.md`: `sessionStorage` (`app.js:153`) wird nicht erwähnt. (S) Status: erledigt, bereits auf main: PRIVACY.md nennt `sessionStorage` als Rückfall für Stadtdaten (web/city-cache.js). [dc-task:0882393715]
614. [x] 🔴 `KONZEPT.md`: Die Roadmap führt den Gruppen-Link noch als offen, er ist aber als Teilen-Link umgesetzt. (S) Status: erledigt, bereits auf main (Roadmap in KONZEPT.md führt den Teilen-Link als umgesetzt) [dc-task:0652329719]

## C. Nur auf der echten Airbnb-Seite prüfbar 🔍
615. 🔍 Status: PR (`scripts/check-airbnb-live.mjs`, `npm run check:airbnb <Adresse>`; die Prüfung gegen echtes Airbnb steht noch aus, von Hand zu laufen). Gibt es `data-deferred-state-0` mit dem Pfad `niobeClientData[0][1].data.presentation.staysSearch` noch? Wenn nicht, fehlen alle Koordinaten und damit der Viertel-Wert. (S)
616. [x] 🔍 Gibt es die Test-IDs `card-container`, `listing-card-title`, `listing-card-name`, `price-availability-row` noch? (S) Status: PR (aus der Cloud nicht an airbnb.de messbar; laut Anleitungen von 2026 werden alle vier noch genannt, ungeprüft; der Parser hat Ersatzwege. `npm run check:airbnb <gespeicherte Suchseite.html>` meldet jetzt jede der vier einzeln.) [dc-task:1434238120]
617. [x] 🔍 Zeigt Airbnb in Deutschland standardmäßig den Gesamtpreis inkl. Gebühren? Dann stimmt `isTotal` meist, sonst nicht. (S) Status: PR (Antwort: ja, Airbnb zeigt seit April 2025 weltweit standardmäßig den Gesamtpreis inkl. Gebühren, ggf. ohne örtliche Steuern, https://news.airbnb.com/total-price-display-is-now-standard-globally; nicht live auf airbnb.de gemessen. Neu: „… für 5 Nächte“ zählt jetzt als Gesamtpreis, bisher war `isTotal` dabei falsch.) [dc-task:0427172182]
618. 🔍 Gilt `price_max` pro Nacht oder für den ganzen Aufenthalt? Mit zwei Testsuchen messen und das Ergebnis in `KONZEPT.md` festhalten. (S) Status: offen – aus der Cloud nicht messbar (airbnb.de gesperrt). `npm run check:airbnb` wertet jetzt eine Suche mit `price_max` und Reisedaten aus; Ergebnis danach in `KONZEPT.md`. [dc-task:0925397539]
619. 🔍 Wirken `ne_lat/sw_lng` + `search_by_map=true` noch, oder springt Airbnb auf die ganze Stadt? (S) Status: offen – aus der Cloud nicht messbar (airbnb.de gesperrt). `npm run check:airbnb <Suchadresse mit ne_lat/sw_lng und search_by_map=true>` zählt jetzt die Treffer im Ausschnitt. [dc-task:2643495177]
620. [x] 🔍 Verdeckt die Plakette (`right:52px; top:12px`) auf schmalen Karten das Herz oder „Gäste-Favorit“? (S) Status: erledigt, bereits auf main (R6-67): die Plakette sitzt links unten am Foto (`placeBadge`), Herz und „Gäste-Favorit“ oben bleiben frei. Nicht auf dem echten Airbnb geprüft. [dc-task:0195320413]
621. 🔍 Gibt es den Selektor `book-it-default` auf der Unterkunftsseite noch, und steht der Preis dort als „120 € Nacht“? (S) Status: offen – aus der Cloud nicht messbar (airbnb.de gesperrt). `npm run check:airbnb <gespeicherte Unterkunftsseite.html> --room` meldet jetzt Selektor und Nachtpreis. [dc-task:1862595992]
622. 🔍 Liefern Unterkunftsseiten noch JSON-LD mit `aggregateRating` und `geo`? (S) Status: offen – aus der Cloud nicht messbar (airbnb.de gesperrt). In einer lokalen Sitzung: `npm run check:airbnb <…/rooms/…>` (oder gespeicherte Seite mit `--room`) beantwortet es. [dc-task:1732250558]
623. [x] 🔍 Werden Bewertungen erst im Fenster nachgeladen? Dann stammen die Stichworte nur aus den ersten 6 Bewertungen. Das in der Anzeige sagen („aus 6 Bewertungen“). (S) Status: erledigt, bereits auf main (R8-A26): „Aus den Bewertungen (6 gelesen von 212)“ bzw. ohne Gesamtzahl „(6 gelesen)“. Ob Airbnb erst im Fenster nachlädt, ist nicht live geprüft. [dc-task:1935735052]
624. [x] 🔍 Wunschlisten-Seiten (`/wishlists/…`) zeigen dieselben Karten, aber das Plugin bewertet nur `/s/…`. Lohnt es sich, Wunschlisten mitzubewerten? (S) Status: erledigt, bereits auf main (content-common.js behandelt /wishlists/<id> wie eine Trefferliste und bewertet sie) [dc-task:0374507514]
625. [x] 🔍 Verdeckt das Panel unten rechts den Airbnb-Knopf „Karte anzeigen“ bei schmalen Fenstern? (S) Status: erledigt, bereits auf main (das Panel schiebt sich über feste und klebende Knöpfe in seiner Spalte, dodge in content-common.js; in Chromium mit nachgebautem Knopf bei 360 bis 1200 px geprüft, nicht auf echtem Airbnb) [dc-task:2537407653]
626. ✅ 🔍 Liegt das Panel mit `z-index` 2147483647 über Airbnbs Kalender und Fotogalerie? Dann Panel ausblenden, solange ein Airbnb-Dialog offen ist. (S) Status: PR, Such- und Unterkunfts-Panel werden ausgeblendet, solange ein modaler Airbnb-Dialog offen ist; gegen echtes Airbnb noch nicht geprüft [dc-task:0852975048]

## D. Bewertungslogik 🟠
627. ✅ 🟠 Nash-Wertung als Option: das Produkt der Zufriedenheiten bestraft Unglück stark, ohne nur auf eine Person zu schauen. Mit Erklärung, was der Unterschied zu 60/40 ist. (S) Status: PR, Auswahl „Gruppenwert“ unter „Weitere Einstellungen“ mit Erklärung; gilt in der App, im Teilen-Link und in der Gruppen-Abstimmung, nicht im Städtevergleich [dc-task:4246448589]
628. ✅ 🟠 Leximin als Gleichstand-Regel: bei gleichem Gesamtwert gewinnt das Viertel mit der besseren zweitschwächsten Person. (S) Status: PR, Leximin bei gleichem Gesamtwert in Rangliste, „Ohne X wäre …“ und Fairness-Streifen; verglichen wird erst die schwächste, dann die zweitschwächste Person [dc-task:0766996940]
629. ✅ 🟠 Abnehmender Nutzen: Von 40 auf 60 ist wichtiger als von 80 auf 100. Wurzel- oder Log-Kurve pro Person vor dem Gruppenwert. (S) Status: PR, dritte Wahl unter „Gruppenwert“: Wurzelkurve pro Person, Ergebnis zurück auf die Punkteskala [dc-task:0770514494]
630. ✅ 🟠 Typ „Mir egal“: zählt nicht ins Minimum, nur in den Schnitt. Für Leute, die sich anpassen. (S) Status: PR, Typ „🤷 Mir egal“ in der Typ-Auswahl (App und Städtevergleich): zählt nur im Schnitt [dc-task:2828140547]
631. ✅ 🟠 Typ „Hauptsache günstig“: legt das Gewicht auf das Preisniveau statt auf Orte. (S) Status: PR, Typ „💶 Hauptsache günstig“: gewertet wird die geschätzte Preislage des Viertels statt der Orte [dc-task:2083719627]
632. ✅ 🟠 „Wie flexibel bist du?“ pro Person: entscheidet, wie stark die eigene Unzufriedenheit ins Minimum eingeht. (S) Status: PR, Auswahl „Wie flexibel?“ je Person im ⚙️-Feld: die Unzufriedenheit geht voll, halb oder gar nicht ins Minimum ein [dc-task:3472028664]
633. ✅ 🟠 Teil-Aufenthalt: Tom ist nur 2 von 4 Nächten da, also zählt er halb. (S) Status: PR, Feld „Nächte dabei“ im ⚙️-Feld: Gewicht = Anteil an den Nächten der Reise, im Schnitt und im Minimum [dc-task:0074873416]
634. ✅ 🟠 „Vielleicht dabei“-Personen mit halbem Gewicht. (S) Status: PR (je Person „vielleicht dabei“ unter Gewicht: halb im Schnitt und beim Unzufriedensten) [dc-task:0537348450]
635. ✅ 🟠 Paare als eine Einheit mit gemeinsamem Profil. (S) Status: PR (Häkchen „Paar“ je Eintrag: ein Profil, zwei Gäste bei Wertung, Budget, Betten, Airbnb-Suche und Plugin) [dc-task:4189093380]
636. ✅ 🟠 Wochentage im Zeitraum: Party zählt Freitag und Samstag voll, Montag bis Mittwoch weniger. (S) Status: PR (Bars und Clubs: Fr/Sa-Nacht 1, So/Do 0,8, Mo–Mi 0,6, gemittelt über die Nächte; eigene Regler und flexible Daten unverändert) [dc-task:1940741240]
637. ✅ 🟠 Clubs stärker als Pubs gewichten (ein Club ≈ drei Bars). (S) Status: erledigt, bereits auf main: Clubs sind eine eigene Kategorie (R6-281) mit eigener Schwelle (REF_ABS clubs 6, Bars 20), ein Club zählt damit in seiner Kategorie wie gut drei Bars. [dc-task:3069822045]
638. [rejected: schon stärker abgewertet auf main] 🟠 Fast Food nur halb so stark wie Restaurants zählen. (S) Status: nicht gebaut: main zählt Fast Food schon schwächer als verlangt, nur zu einem Drittel (FAST_FOOD_WEIGHT in shared/core.js); auf die Hälfte anzuheben wäre ein Rückschritt. [dc-task:3242082425]
639. ✅ 🟠 Cafés aus „Chill“ lösen oder abwerten: Sie zeigen Innenstadt-Dichte, nicht Ruhe. (S) Status: PR (ein Café zählt beim Chillen halb so viel wie ein Park; Anzahlen unverändert) [dc-task:3528434034]
640. ✅ 🟠 Strand: zusätzlich `leisure=bathing_place` und `leisure=beach_resort` abfragen. (S) Status: PR (Abfrage und Wertung nehmen beide Tags als Strand; vorab geladene Städte bekommen sie erst beim nächsten Datenabruf) [dc-task:1478553504]
641. ✅ 🟠 Unbenannte Orte (ohne `name`) schwächer zählen. Oft sind das Eintragsleichen. (S) Status: PR (unbenannte Betriebe, Läden, Museen und Attraktionen zählen in der Wertung halb; Anzahlen unverändert) [dc-task:3112579838]
642. ✅ 🟠 `place=suburb` ist oft ein ganzer Bezirk, dessen Mittelpunkt im Nichts liegt. Für Bezirke einen größeren Radius oder lieber die enthaltenen Viertel nehmen. (S) Status: PR (ein suburb mit unter 30 Orten um seinen Mittelpunkt entfällt, wenn mindestens zwei feinere Viertel im Umkreis von 1,5 km liegen) [dc-task:1086262253]
643. ✅ 🟠 Verwaltungsgrenzen (`boundary=administrative`, `admin_level` 9/10) als zusätzliche Viertel-Quelle, weil manche Städte Viertel nur so eintragen. (M) Status: PR (Abfrage holt admin_level 9/10; eine Grenze wird nur Viertel, wenn kein gleichnamiges oder nahes place-Viertel da ist; vorab geladene Städte erst nach dem nächsten Datenabruf) [dc-task:2768006268]
644. ✅ 🟠 Die feste Mindestgrenze „10 Orte“ an die Stadtgröße anpassen (Dorf vs. Metropole). (S) Status: PR, Mindestzahl ein Zehntel des Medians aller Viertel, zwischen 5 und 20 (App, Städtevergleich, Stadtseiten neu erzeugt) [dc-task:3647422375]
645. ✅ 🟠 Hinweis auf Unterkünfte im Viertel: Gibt es dort `tourism=apartment/guest_house/hostel` laut OSM? Sonst führt der Airbnb-Link womöglich ins Leere. (S) Status: PR, Hinweis in der Viertel-Karte, wenn dort keine Ferienwohnung, Pension oder Hostel eingetragen ist; die Vorab-Städte erst nach dem nächsten Vorab-Abruf [dc-task:2441750307]
646. ✅ 🟠 Hotel-Sterne (`stars=*`) in OSM als grober Hinweis aufs Preisniveau, solange es keine Preisdaten gibt. (S) Status: PR, Zeile „Hotels im Umkreis: im Mittel … Sterne“ ab drei Hotels mit Angabe; die Vorab-Städte erst nach dem nächsten Vorab-Abruf [dc-task:2242726591]
647. [rejected:  Für die Reise zählt, was zu Fuß erreichbar ist, nicht wie viele Einwohner es sich teilen; ein Zentrum mit wenigen Einwohnern würde künstlich vorn liegen. Wikidata kennt die Einwohnerzahl nur für einen Teil der Viertel, gemischt wären die Werte nicht vergleichbar, und die Daten speichern die Wikidata-Nummer nicht] 🟠 Orte pro Einwohner statt pro Fläche, wo Wikidata die Einwohnerzahl des Viertels kennt. (M) [dc-task:3012729852]
648. ✅ 🟠 Stabilitäts-Check: mit 700 m und 900 m Radius neu rechnen. Springt der Rang stark, „knapp“ anzeigen. (S) Status: PR, Plakette „knapp“ mit den Plätzen bei 7/8 und 9/8 des Umkreises (bei 800 m: 700 und 900 m), wenn der Rang um mindestens 3 Plätze und ein Viertel springt [dc-task:4069988789]
649. ✅ 🟠 Hangneigung aus Höhendaten (SRTM/Copernicus) als Abzug für Gepäck und ältere Mitreisende (Alfama, Montjuïc). (M) Status: PR, Steigung je Viertel aus SRTM/EU-DEM für die 18 Vorab-Städte (scripts/slope.mjs); Abzug bis 10 Punkte mit dem Wunsch „Wenig Treppen“, Hinweis ab 8 %. Live geladene Städte haben keine Werte [dc-task:1169285574]
650. ✅ 🟠 Baustellen (`landuse=construction`, `highway=construction`) als Lärm-Abzug. (S) Status: PR, Baustellenflächen und Straßenbaustellen zählen in den Lärmabzug; wirkt ab dem nächsten Vorab-Abruf der Städte [dc-task:4054824220]
651. ✅ 🟠 „Alle ≥ 60“-Plakette, wenn niemand unter 60 liegt. Das ist die eigentliche Botschaft „alle glücklich“. (S) Status: PR, Plakette „✓ Alle ≥ 60“ auf der Viertel-Karte (ab zwei Personen) [dc-task:2531579617]
652. ✅ 🟠 Bereits besuchte Viertel (aus dem Plugin-Verlauf) auf Wunsch abwerten: „mal was Neues“. (S) Status: PR, Häkchen „Mal was Neues“ (nur mit Plugin): Viertel mit Unterkünften, die du vor mehr als 14 Tagen angesehen hast, −10 Punkte; Datenschutz ergänzt [dc-task:2169313828]
653. ✅ 🟠 Plugin-Gewichte (35/25/20/15/5) mit der Gruppengröße ändern: Bei 8 Leuten zählen Betten mehr als bei 2. (S) Status: erledigt, bereits auf main (weightsFor in extension/rank.js: das Betten-Gewicht wächst mit der Gruppe, 0,08 bis 2 Personen, 0,15 ab 4, 0,22 ab 6; per Test gesichert) [dc-task:1150384198]

## E. Viertel-Finder: Bedienung 🟠
654. [x] 🟠 Letztes Ergebnis nach dem Neuladen wiederherstellen (aus dem Zwischenspeicher, ohne neue Abfrage). (S) Status: PR; die zuletzt gesuchte Stadt erscheint nach dem Neuladen wieder, aus den Vorab-Dateien oder dem Zwischenspeicher im Browser [dc-task:1746329108]
655. [x] 🟠 Typ-Auswahl als Emoji-Knöpfe statt Auswahlliste, auf dem Handy viel schneller. (S) Status: PR; Emoji-Knöpfe je Person (Radiogruppe, Pfeiltasten), der Name des gewählten Typs steht darunter [dc-task:3568041054]
656. [x] 🟠 Kurz erklären, was jeder Typ bedeutet („Party = Bars, Clubs; stört sich an nichts“). (S) Status: erledigt, bereits auf main: je Person eine Kurzbeschreibung des Typs (TYPE_D in web/app.js) samt Gewichten, dazu „Was bedeuten die Typen?“ [dc-task:4138923706]
657. [x] 🟠 Doppelte Namen verhindern oder nummerieren. (S) Status: PR; gleiche Namen werden beim Tippen, Hinzufügen und Einfügen nummeriert („Lena 2“) [dc-task:4171333526]
658. [x] 🟠 Gruppe aus Text einfügen: „Lena party, Tom chill, Mia sights“ → fertige Gruppe. (S) Status: erledigt, bereits auf main: „Reisende aus Text einfügen“ (SM.parseGroup, siehe auch 940) [dc-task:0426840419]
659. [x] 🟠 „Neue Reise“-Knopf, der alles zurücksetzt. (S) Status: erledigt, bereits auf main: Knopf „Neu beginnen (Favoriten bleiben)“ setzt nach Rückfrage alles zurück (#restart, R6-295) [dc-task:0250271550]
660. [x] 🟠 Zeitraum-Schnellwahl: Wochenende, 3, 5, 7 Nächte. (S) Status: PR; vier Knöpfe unter den Datumsfeldern (Wochenende Fr–So, 3, 5, 7 Nächte) [dc-task:2672718959]
661. [rejected: HTML hat kein natives Zeitraum-Feld, ein selbstgebauter Kalender wäre auf dem Handy, mit Tastatur und Screenreader schlechter als die zwei Datumsfelder; den schnellen Zeitraum liefert die Schnellwahl (660)] 🟠 Ein Kalender mit Zeitraum statt zwei Datumsfeldern. (S) [dc-task:4107016960]
662. [x] 🟠 Zuletzt gesuchte Städte als Chips unter dem Stadtfeld. (S) Status: PR; bis zu fünf zuletzt gesuchte Städte als Chips unter dem Stadtfeld, nur im Browser gespeichert [dc-task:2132586087]
663. [x] 🟠 Budget mit Tausendertrennzeichen anzeigen, € im Feld. (S) Status: PR; Budget-Feld zeigt Tausendertrennzeichen und das Währungszeichen [dc-task:1643709616]
664. ✅ 🟠 Ganzes Formular als `<form>`: Enter in jedem Feld startet die Suche. (S) Status: PR, das Formular war schon ein `<form>`; ergänzt: Enter startet die Suche jetzt auch in Auswahlfeldern (im Namensfeld einer Person legt Enter weiter eine neue Person an) [dc-task:3472173113]
665. ✅ 🟠 Fehlermeldung mit Knopf „Nochmal versuchen“. (S) Status: erledigt, bereits auf main: Knopf „↻ Nochmal versuchen“ (#retry) bei Fehlern, bei denen ein neuer Versuch helfen kann; im Browser geprüft [dc-task:1659911130]
666. [x] 🟠 Nach der Suche auf dem Handy automatisch zu den Ergebnissen scrollen. (S) Status: PR; das Scrollen gab es schon, am Handy verdeckte aber der umbrechende Kopf die Zusammenfassung (web/app-suche.js) [dc-task:1039965136]
667. [x] 🟠 Auf dem Handy den „Suchen“-Knopf unten festhalten. (S) Status: erledigt, bereits auf main (.stickybar hält den Suchknopf unten, bei 390 px im Browser geprüft) [dc-task:0317494378]
668. [x] 🟠 Tab-Titel zeigt „✓ Ergebnis da“, wenn die Suche im Hintergrund-Tab fertig wird. (S) Status: PR (web/app-suche.js) [dc-task:1322627277]
669. [x] 🟠 Optional eine Browser-Benachrichtigung, wenn eine lange Suche fertig ist. (S) Status: PR; Häkchen in der Ladeanzeige, benachrichtigt nur bei Suchen ab 10 s im Hintergrund-Tab [dc-task:3359839785]
670. [x] 🟠 Hinweis auf die Grenze: Nur rund 16 × 16 km um das Zentrum werden bewertet (`app.js:71`). Außenbezirke fehlen. Den Ausschnitt auf der Karte einzeichnen. (S) Status: erledigt, bereits auf main: drawBBox() in web/app.js zeichnet die ausgewertete Fläche gestrichelt, die Legende erklärt sie (im Browser geprüft). [dc-task:3736355811]
671. [x] 🟠 Legende für die Karte (rot = Platz 1, grau = Rest, Radius). (S) Status: erledigt, bereits auf main (Legende unter der Karte: Platz 1 farbig, kleine Punkte, ausgewertete Fläche, Zentrum, Radius) [dc-task:0635016000]
672. [x] 🟠 Personen-Chips nach Wert sortieren und das Typ-Emoji davorsetzen. (S) Status: PR (unzufriedenste Person zuerst, Typ-Emoji vor dem Namen) [dc-task:3552964244]
673. [x] 🟠 „Warum nicht X?“: eigenes Wunschviertel eingeben und Platz sowie Werte sehen. (S) Status: PR (Feld unter der Ergebnisliste, web/app-why.js; im Browser mit den Barcelona-Daten geprüft) [dc-task:2159556882]
674. 🟠 Ausgefilterte Viertel (zu wenige Orte) auf Wunsch zeigen, mit Hinweis „wenig Daten“. (S) Status: PR [dc-task:4186471993]
675. 🟠 Ein Airbnb-Link über alle Top-3-Viertel zusammen (ein Kartenausschnitt). (S) Status: PR [dc-task:0126140841]
676. 🟠 „Top 3 in Tabs öffnen“. (S) Status: PR [dc-task:3695006367]
677. 🟠 Karte im Vollbild. (S) Status: PR [dc-task:0250278179]
678. [x] 🟠 Fällt Leaflet aus (`app.js:231`), einen Hinweis zeigen statt still keine Karte. (S) Status: erledigt, bereits auf main (renderMap in web/app.js zeigt „Kartenbild nicht verfügbar“; in Chromium mit blockiertem Leaflet geprüft) [dc-task:4151763997]
679. 🟠 Text für den Gruppenchat kopieren: Top 3 mit Werten, Links und einer Zeile pro Person, fertig zum Einfügen. (S) Status: PR [dc-task:0206294235]
680. 🟠 Web Share API auf dem Handy (natives Teilen-Menü) statt nur Zwischenablage. (S) Status: PR [dc-task:2553525747]
681. 🟠 QR-Code für den Teilen-Link, zum Zeigen am Tisch. (S) Status: PR [dc-task:1447597839]
682. 🟠 Ergebnis im Teilen-Link mitschicken (Top 8 mit Werten), damit Empfänger nicht wieder eine Minute auf OpenStreetMap warten. (S) Status: PR [dc-task:1988123944]
683. 🟠 Versionsfeld im Link (`v:1`), damit alte Links nach einer Formatänderung lesbar bleiben. (S) Status: PR (Feld `ver`, weil `v` schon die Stimmen trägt) [dc-task:1220215072]
684. [x] 🟠 Link komprimieren (`CompressionStream`), weil 20 Personen lange Adressen ergeben. (S) Status: erledigt, bereits auf main (`shareLink` in web/scoring.js packt mit `CompressionStream`, R6-211) [dc-task:2218963221]
685. [x] 🟠 Hinweis beim Teilen: „Nur Vornamen oder Spitznamen eintragen, der Link ist für alle lesbar.“ (S) Status: PR (Hinweiszeile unter dem Teilen-Knopf, DE und EN) [dc-task:1517360830]
686. [x] 🟠 Konfetti, wenn alle Personen über 70 liegen. (S) Status: PR (im besten Viertel alle Personen über 70, ab zwei Personen, einmal je Viertel; aus bei „weniger Bewegung“) [dc-task:3818806162]
687. [rejected: erst vor einem Wachstum nötig und braucht ein Anbieter-Konto mit API-Schlüssel, ggf. Geld (Entscheidung des Besitzers); Kacheln laden heute nur nach Klick (R5-11). Bei Bedarf neu anlegen.] 🟠 OSM-Kachelserver: Die Nutzungsregeln verbieten stärkere Nutzung. Vor einem Wachstum zu einem Kachel-Anbieter mit Kontingent wechseln (z. B. MapTiler, Stadia, eigene Vektorkacheln). (M) [dc-task:0421960001]

## F. Landingpage 🟠
688. [x] 🟠 FAQ „Funktioniert das auf dem Handy?“ (Viertel-Finder ja, Plugin nein). (S) Status: erledigt, bereits auf main (`#faq-handy` auf Startseite, DE und EN) [dc-task:0977840711]
689. [x] 🟠 FAQ „Warum nur Airbnb?“ (Booking & Co. später). (S) Status: erledigt, bereits auf main (`#faq-nur-airbnb` in /hilfe und /en/help) [dc-task:1936990397]
690. [x] 🟠 FAQ „Was bedeuten die Zahlen 0–100?“ (S) Status: PR (neue Frage in /hilfe und /en/help) [dc-task:3333691054]
691. [x] 🟠 Abschnitt „Grenzen“ aus `KONZEPT.md` ehrlich auf der Seite. (S) Status: PR (#grenzen stand schon auf der Startseite; die zwei fehlenden Punkte aus KONZEPT.md ergänzt, DE und EN) [dc-task:3090196511]
692. [x] 🟠 „Beispiel ansehen“: öffnet den Viertel-Finder mit einem fertigen Barcelona-Link und vorab geladenen Daten, also mit Ergebnis ohne Warten. (S) Status: PR – Link „Beispiel ansehen“ unter den Knöpfen der Startseite (de/en): Barcelona-Teilen-Link, Ergebnis aus den Vorab-Daten. [dc-task:1911593904]
693. [x] 🟠 Download-Knopf erkennt Safari und Firefox und zeigt dort einen Hinweis statt der ZIP. (S) Status: PR – in Safari und Firefox ersetzt ein Hinweis die beiden ZIP-Knöpfe (de/en). [dc-task:2522406311]
694. [x] 🟠 Installations-Anleitung mit 4 kleinen Bildern, weil der Entwicklermodus abschreckt. (S) Status: erledigt, bereits auf main: fünf Schritte mit vier kleinen Bildern (web/index.html und web/en.html, web/media/demo/schritt2–5) [dc-task:0042111093]
695. [x] 🟠 Eigene Methodik-Seite: Datenquellen, Formeln, Gewichte, Beispielrechnung. (S) Status: PR #200 offen (/methodik und /en/methodology: Datenquellen, Formeln, Gewichte); hier nicht doppelt gebaut. Die Beispielrechnung fehlt dort noch. [dc-task:4230318549]
695a. 🟢 Beispielrechnung auf der Methodik-Seite (PR #200) ergänzen: ein Viertel, ein Reisetyp, Schritt für Schritt bis zur Punktzahl. (S)
696. [x] 🟠 Emoji in Überschriften mit `aria-hidden` versehen, damit Screenreader nicht „Party-Popper“ vorlesen. (S) Status: PR (Typ-Liste im Viertel-Finder und „Gebucht“-Zeilen im Plugin; die Startseite hatte es schon) [dc-task:3058886959]
697. [x] 🟠 `favicon.svg` als Datei statt Data-URI, dazu `apple-touch-icon`. (S) Status: PR (favicon.svg und apple-touch-icon.png waren auf den meisten Seiten schon da; ergänzt: /app, /en/app, 404) [dc-task:1606433012]
698. [x] 🟠 Inter-Schrift per `<link rel="preload">` laden. (S) Status: PR (Preload war auf den meisten Seiten schon da; ergänzt: /vergleich, /en/compare, /abstimmung; PR #237 benennt die Schriftdatei um) [dc-task:0420325833]
699. [x] 🟠 CTA „Viertel finden“ setzt im Viertel-Finder den Fokus ins Stadtfeld. (S) Status: PR (Knöpfe „Viertel finden“ öffnen die App mit #city, dort Fokus ins Stadtfeld) [dc-task:2779456994]
700. [x] 🟠 Version und Datum des letzten Updates im Footer. (S) Status: PR (Startseiten DE/EN, wird beim Build eingesetzt) [dc-task:3150279964]
701. [x] 🟠 GitHub-Sterne-Zähler (statisch beim Deploy eingesetzt, keine Anfrage pro Besuch). (S) Status: PR (Zahl wird beim Build geholt und fest eingesetzt, bei 0 Sternen erscheint nichts) [dc-task:3323314134]
702. [x] 🟠 Presse-Seite mit Logo, Screenshots und Kurztext. (S) Status: PR (/presse und /en/press) [dc-task:0679384911]

## G. Plugin auf der Suchseite 🧩
703. [x] 🟠 Sind alle drei Top-Unterkünfte über Budget, das offen sagen: „Auf dieser Seite nichts im Budget. Filter in Airbnb prüfen.“ (S) Status: PR (Hinweis im Such-Panel; liegt weiter unten etwas im Budget, sagt er das statt „nichts“) [dc-task:0489996715]
704. [x] 🟠 👍/👎 direkt in der Top-3-Liste, ohne die Unterkunft öffnen zu müssen. (S) Status: erledigt, bereits auf main (👍/👎 je Top-Karte im Panel, R6-55, voteButtons in content-search.js). [dc-task:3075386234]
705. [x] 🟠 Klick im Panel scrollt zur Karte auf der Seite und hebt sie hervor, statt einen Tab zu öffnen. (S) Status: PR – Klick auf den Namen in den Top 3 scrollt zur Karte und hebt sie hervor; ein neuer Tab nur mit Strg/Cmd oder für Karten von anderen Seiten. [dc-task:2133096942]
706. ✅ 🟠 Einstellung: Links im gleichen Tab öffnen. (S) Status: PR, Häkchen in den Optionen; gilt für Links auf der Airbnb-Seite, die auf Airbnb bleiben [dc-task:1319850250]
707. ✅ 🟠 Plakette anklickbar: klappt die Begründung direkt an der Karte auf. (S) Status: PR, Klick oder Enter klappt die Gründe an der Karte auf, Escape schließt; von dort „Vergleich mit Platz 1“ [dc-task:3737473790]
708. ✅ 🟠 Rangnummer (#1, #2, #3) auf der Plakette der Top 3. (S) Status: PR, #1 bis #3 vor dem Wert (nicht im Screenshot-Modus) [dc-task:1060515864]
709. ✅ 🟠 Gleiche Farbskala im Panel wie auf den Plaketten (grün/orange/grau). (S) Status: PR, Wert und Wort im Panel (auch Unterkunftsseite) in der Farbe der Plakette [dc-task:1171705008]
710. ✅ 🟠 Kleines Vorschaubild je Top-Unterkunft im Panel. (S) Status: erledigt, bereits auf main: jede Top-Unterkunft im Panel zeigt ihr Foto (R6-20 ff.), die Vergleichstabelle ein Miniaturbild (R6-30) [dc-task:1797848374]
711. ✅ 🟠 Panel zeigt, welche Reise gerade gilt („Barcelona, 5 Personen, vom 07.12.“), mit Knopf „ignorieren“. (S) Status: PR, Zeile „Reise: …“ im Such-Panel mit „ignorieren“/„wieder nutzen“; gilt auch auf der Unterkunftsseite [dc-task:1525566633]
712. ✅ 🟠 Hinweis „außerhalb der bewerteten Viertel“, wenn eine Unterkunft mehr als 1,5 km von jedem Viertel entfernt liegt. (S) Status: PR, Hinweis auf der Karte im Panel und auf der Unterkunftsseite [dc-task:1694249771]
713. ✅ 🟠 Plugin-Symbol farbig auf Airbnb-Seiten, grau sonst (`action.setIcon`). (S) Status: PR, farbig auf Airbnb-Seiten, sonst grau (Manifest); ohne neue Berechtigung [dc-task:0360036083]
714. [x] 🟠 Rechtsklick-Menü „Mit StayMatch merken“ auf Airbnb-Links. (S) Status: PR – Rechtsklick auf einen Unterkunftslink → „Mit StayMatch merken“ (setzt 👍, mit den Daten der Karte, wenn sie auf der Seite gelesen wurde). Neue Berechtigung `contextMenus` (ohne Installationswarnung). Nicht in echtem Chrome ausprobiert. [dc-task:0915461398]
715. [x] 🟠 Panel als `role="complementary"` statt `dialog` (es ist nicht modal), mit Überschrift. (S) Status: PR – Panel ist jetzt `role="complementary"` (vorher `region`, nie `dialog`), mit Namen und der Überschrift im Kopf. [dc-task:3326326235]
716. [x] 🟠 `forced-colors`-Modus (Windows-Hochkontrast) für Panel und Plaketten. (S) Status: PR – Panel: Ränder für Kasten, Kacheln, Pillen und Galerie-Punkte unter `forced-colors`; Plaketten haben einen Rahmen, der nur im Kontrastmodus sichtbar ist. In Chromium mit emuliertem `forced-colors` angesehen, nicht unter Windows. [dc-task:3499910351]
717. [x] 🟠 Gespeicherte Unterkünfte im Speicher des Content-Scripts vorhalten und über `storage.onChanged` aktualisieren, statt bei jeder Änderung alles zu lesen (`content.js:103`). (S) Schon auf main (R6-137): der Speicher wird je Seite einmal gelesen und über `storage.onChanged` aktuell gehalten (`allListings` in content-common.js, Test in tests/r6-132-141.test.js); die Suchseite führt ihren Stand ebenso nach. [dc-task:0688820056]
718. [x] 🟠 `getComputedStyle` nicht bei jedem Neuaufbau für jede Karte aufrufen (`content.js:141`). (S) Schon auf main: `getComputedStyle` läuft nur beim Anlegen einer neuen Plakette (`if (!b)` in applyBadges, content-search.js), nicht bei jedem Neuaufbau. [dc-task:3057462824]
719. [x] 🟠 `homepage_url` im Manifest auf die Website. (S) Status: PR – `homepage_url`: https://staymatch.pro/ [dc-task:0770689897]

## H. Plugin auf der Unterkunftsseite 🧩
720. [x] 🟠 Unterkunfts-Wert wie auf der Suchseite (nicht nur der Viertel-Wert). (S) Status: PR – Kommt man nicht aus der Suche, rechnet die Unterkunftsseite den Passt-Wert selbst (gleiche Umgebung wie die Suchseite: Reise, Budget, Wünsche, Personen), gekennzeichnet „auf dieser Seite berechnet“; bei weniger als 2 Angaben keine Zahl. [dc-task:1663505878]
721. [x] 🟠 „Platz 7 von 24 deiner letzten Suche“. (S) Schon auf main: die Unterkunftsseite zeigt „Platz 7 von 24 in deiner letzten Suche“ (`room.place` in content-listing.js, Daten aus `lastSearch.order`). [dc-task:0159118542]
722. [x] 🟠 Gesamtpreis pro Person aus der Buchungsbox. (S) Status: PR – zusätzlich zum Preis je Nacht steht „… pro Person insgesamt (Gesamtpreis durch Personen)“, nur wenn die Buchungsbox gerade einen Gesamtpreis zeigt. [dc-task:1155153192]
723. [x] 🟠 „Gespeichert ✓“ kurz anzeigen, wenn die Notiz gesichert ist. (S) Status: PR – nach dem Sichern der Notiz steht 2 Sekunden „Gespeichert ✓“ darunter (auch für Screenreader); bei Fehlschlag nicht. [dc-task:2487690744]
724. ✅ 🟠 Stichworte anklickbar: springt zur passenden Bewertung. (S) Status: PR, Stichworte auf der Unterkunftsseite springen zur passenden Bewertung [dc-task:0585543883]
725. ✅ 🟢 Fragen an den Gastgeber vorschlagen, abgeleitet aus fehlenden Angaben („Gibt es einen Aufzug?“, „Wie viele echte Betten?“). Zum Kopieren, nie automatisch senden. (S) Status: PR, „Fragen an den Gastgeber“ auf der Unterkunftsseite, nur zum Kopieren [dc-task:2219755131]
726. [x] 🟢 Ehrliche Vorstellungs-Nachricht an den Gastgeber als Entwurf („Wir sind 5 Freunde, 4 Nächte …“). (S) Status: PR, Knopf „Vorstellung an den Gastgeber“ auf der Unterkunftsseite: änderbarer Entwurf zum Kopieren, nichts wird gesendet [dc-task:2092712878]

## I. Popup 🧩
727. [x] 🟠 Einzelnen Eintrag löschen. (S) Status: PR, „Löschen“ je Eintrag im Verlauf, mit Rückgängig [dc-task:0842167917]
728. [x] 🟠 Suchfeld im Verlauf. (S) Status: erledigt, bereits auf main (popup.html #search: Titel, Ort, Notiz, Etiketten; in Verlauf, Gefällt mir und Nein) [dc-task:4072291084]
729. [x] 🟠 Sortieren nach Preis, Sterne, zuletzt gesehen. (S) Status: erledigt, bereits auf main (Auswahl „Sortieren“: zuletzt gesehen, Preis, Note = Airbnb-Sterne, gebucht zuerst) [dc-task:0675260876]
730. [x] 🟠 Notiz im Popup bearbeiten. (S) Status: PR, „Notiz bearbeiten“ je Eintrag (Speichern, Abbrechen, Esc, Strg+Enter) [dc-task:1371324009]
731. [x] 🟠 Knopf „Letzte Suche öffnen“ (`lastSearch.url` ist gespeichert, wird aber nicht genutzt). (S) Status: erledigt, bereits auf main (Reiter „Empfehlungen“: Link „Suche wieder öffnen“ aus lastSearch.url, nur Airbnb-Suchadressen) [dc-task:1358501413]
732. [x] 🟠 Speicherverbrauch anzeigen (`chrome.storage.local.getBytesInUse`). (S) Status: PR, erste Zeile unter „Was ist gespeichert?“ (getBytesInUse) [dc-task:3832835368]
733. [x] 🟠 Preisverlauf als kleine Linie. (S) Status: PR, kleine Linie je Eintrag im Popup-Verlauf (nur Preise derselben Reise, ab zwei) [dc-task:0798531805]
734. [x] 🟠 Größere Klickflächen für die Fußleisten-Knöpfe (12 px, eng beieinander). (S) Status: PR, Knöpfe und Link in der Fußleiste mindestens 32×32 px, bricht bei Bedarf um [dc-task:1009204825]
735. [x] 🟠 Tabs mit Pfeiltasten bedienbar, `aria-controls` und `tabpanel`. (S) Status: erledigt, bereits auf main (popup.html/popup.js: role=tablist/tab/tabpanel, aria-controls, Pfeiltasten, Pos1, Ende) [dc-task:3219528216]
736. [x] 🟠 Bilder mit `referrerpolicy="no-referrer"` laden. (S) Status: erledigt, bereits auf main (beide Bild-Stellen in popup.js und content-search.js setzen referrerpolicy="no-referrer"; die Kartenkacheln brauchen laut OSM-Regeln einen Referrer und bleiben) [dc-task:2137557479]
737. [x] 🟢 Kleine Statistik: „47 angesehen, 6 👍, Ø 132 €/Nacht“. (S) Status: PR, Zeile im Popup unter „Merkliste kopieren“; zählt nur besuchte Unterkünfte, Ø je Währung [dc-task:1137543754]

## J. Datenschutz und Recht 🔵
738. [x] 🔵 `PRIVACY.md`: Speicherdauer fehlt. Das Plugin speichert unbegrenzt. Optionale automatische Löschung nach 12 Monaten. (S) Status: erledigt, bereits auf main (PRIVACY.md „Speicherdauer“; Optionen: Verlauf automatisch löschen nach 6 oder 12 Monaten, `extension/retention.js`) [dc-task:2876673627]
739. [rejected: braucht eine echte E-Mail-Adresse vom Betreiber, sie wird nicht erfunden; siehe ENTSCHEIDUNGEN-runde7.md Punkt 9. PRIVACY.md nennt inzwischen die vertrauliche GitHub-Meldung als nicht öffentlichen Weg] 🔵 Kontakt für Datenschutzfragen nur über öffentliche GitHub-Issues ist ungünstig. Eine E-Mail-Adresse zusätzlich. (S) [dc-task:0671782640]
740. [x] 🔵 `STORE.md`: Der Chrome Web Store verlangt eine „Single Purpose“-Beschreibung. Vorab formulieren. (S) Status: erledigt, bereits auf main (STORE.md „Single Purpose“, Deutsch und Englisch) [dc-task:2792643429]
741. [x] 🔵 `STORE.md`: Werbekachel 440×280 fehlt in der Liste der Bilder. (S) Status: erledigt, bereits auf main (STORE.md „Vor dem Einreichen“, Punkt 2: Werbekachel 440×280) [dc-task:2610872948]
742. [rejected: keine Bauaufgabe, die Entscheidung liegt beim Betreiber. Stand: web/data/ steht schon unter ODbL mit Share-Alike (NOTICE.md); die Stadtseiten zeichnen „Viertel-Wertungen“ im JSON-LD bereits als Dataset mit ODbL-Lizenz aus (scripts/build-city-pages.mjs, datasetLd), ohne Download] 🔵 Viertel-Werte als offene Daten veröffentlichen? Dann gilt ODbL „Share-Alike“. Vorher entscheiden. (S) [dc-task:1344880763]

## K. Tests, CI, Code 📦
743. [x] 🟠 `reviewHints` aus `content.js` in eine eigene Datei ohne `chrome.*` und mit den Fällen aus B testen (nicht laut, nicht nur sauber, Straßenlärm). (S) Status: PR, die Funktion liegt schon in `extension/hints.js` (ohne `chrome.*`), die drei Fälle stehen in `tests/parse-rank-hints.test.js`; `hints.js` ließ sich zwischenzeitlich nicht laden, auf main inzwischen behoben [dc-task:3774604478]
744. [x] 🟠 Test für `safeUrl` mit fremder Domain. (S) Status: PR, tests/dc-safe-url.test.js prüft safeUrl direkt mit fremden Domains [dc-task:2715371329]
745. [x] 🟠 Test Teilen-Link hin und zurück, mit Umlauten und Emoji im Namen. (S) Status: erledigt, bereits auf main (tests/scoring-share-link.test.js: Umlaute, ß und Emoji im Namen, hin und zurück) [dc-task:2455199543]
746. [x] 🟠 Test für `fromState` mit einem selbst gebauten, gekürzten JSON (keine Airbnb-Kopie). (S) Status: erledigt, bereits auf main (tests/parse.test.js und tests/parse-rank-pool.test.js testen fromState mit selbst gebautem JSON) [dc-task:2160866164]
747. [x] 🟠 Tests für `areaFor` (Koordinate, Name, nichts gefunden). (S) Status: erledigt, bereits auf main (areaFor: Koordinate und nichts gefunden in tests/rank-plugin.test.js, Name in tests/rank.test.js) [dc-task:0909948741]
748. [x] 🟠 Tests für `tasteFrom` und `tasteScore`. (S) Status: erledigt, bereits auf main (tasteFrom heißt heute buildTaste; Tests in tests/rank.test.js, tests/r6-112-121.test.js, tests/parse-rank-pool.test.js) [dc-task:0815176391]
749. [x] 🟠 Eigenschafts-Test: Gruppenwert liegt immer zwischen Minimum und Maximum der Personen. (S) Status: PR (tests/scoring-group-bounds.test.js) [dc-task:2348686856]
750. [x] 🟠 Goldener Test: Mini-Stadt mit 5 Vierteln → erwartete Reihenfolge. (S) Status: PR (tests/scoring-golden.test.js) [dc-task:3522358558]
751. [x] 🟠 CI: HTML prüfen (`html-validate`) für `index.html`, `app.html`, `popup.html`. (S) — Status: PR (CI-Schritt `npm run check:html-validate`; in popup.html sind drei Regeln ausgesetzt, weil offene PRs die Datei ändern). [dc-task:4205862437]
752. [x] 🟠 CI: Domains in `manifest.json`, `bridge.js`-Treffern und `APP_URL` müssen zusammenpassen. (S) Status: erledigt, schon auf main: `.github/scripts/check-domains.mjs` prüft das in `npm run check` (CI), tests/core.test.js gleicht die `bridge.js`-Treffer mit `STAYMATCH_ORIGINS` und `APP_URL` ab. [dc-task:2768180539]
753. [x] 🟠 CI: ZIP-Inhalt prüfen (keine versteckten Dateien, keine Tests). (S) Status: PR (check-zip.mjs stand schon; in CI ist es jetzt ein eigener Schritt, damit eine andere rote Prüfung es nicht überspringt) [dc-task:2152387738]
754. [x] 🟠 CI: Toten Links in README, PRIVACY und STORE nachgehen. (S) Status: bereits auf main: `.github/scripts/check-links.mjs` prüft alle Markdown-Dateien (auch README, PRIVACY, STORE); CI-Job „links“ ruft es wöchentlich und von Hand mit `--online` auf. [dc-task:2335214752]
755. [x] 🟠 CI: Tests auf Node 22 und 24. (S) Status: bereits auf main: die Matrix in `.github/workflows/ci.yml` läuft auf Node 22, 24 und 26. [dc-task:0938689648]
756. [x] 🟠 CI: Größengrenze für `app.js` und `index.html`, damit die Seite schlank bleibt. (S) Status: bereits auf main: `.github/scripts/check-size.mjs` begrenzt `index.html` und jede JS-Datei samt `app.js`, Teil von `npm run check`. [dc-task:1989380899]
757. [x] 🟠 Feste Zahlen (800, 1200, 1500, 0.075, 30 Min.) als benannte Konstanten an einer Stelle. (S) Status: PR; die Werte standen schon als `RADIUS`, `BBOX_HALF` und `VISIT_WINDOW_MS` in `shared/core.js`, die übrigen Wiederholungen in App, Städtevergleich und Plugin nutzen sie jetzt. [dc-task:2960518140]
758. [x] 🟠 `run()` in `app.js` aufteilen: Daten laden, bewerten, anzeigen. (S) Status: PR; `run()` ruft nacheinander `loadData`, `prepareData` und `showData`, Verhalten unverändert. [dc-task:3694339619]
759. [x] 🟠 Fehler-Arten als Klassen statt Text-Regex (`app.js:204` prüft auf „fetch|network“). (S) Status: bereits auf main: Fehler tragen eine Klasse in `kind` (`failure`/`errorKind` in `web/scoring.js`), `errorText` prüft `kind` statt eines Text-Regex. [dc-task:0625242315]
760. [rejected: Die md-Dateien mit den Markern sind die Arbeitsliste, die neue Sessions lesen; ein Umzug in Issues plus Projekt-Board würde diesen Ablauf brechen und Hunderte Issues erzeugen, ein Board lässt sich zudem nicht per PR anlegen] 🟠 `IDEEN.md` in GitHub-Issues mit Labels und einem Projekt-Board überführen. Eine 1000-Zeilen-Datei lässt sich nicht abarbeiten. (S)  [dc-task:1049708423]
761. [x] 🟠 `IDEEN.md`: 🟡 wird benutzt, steht aber nicht in der Legende. (S) Status: PR; 🟡 steht in der Legende. [dc-task:4034644282]
762. [x] 🟠 Labels „good first issue“ für Mitwirkende. (S) Status: bereits vorhanden: das Label „good first issue“ (und „help wanted“) gibt es im Repo; offene Issues, die es tragen könnten, gibt es derzeit nicht. [dc-task:3616696820]

## L. Daten 🗺️
763. [rejected: Die App braucht die einzelnen Orte: Wertung nach Entfernung, Umkreis-Regler 500 m bis 2 km, Punkte auf der Karte, Highlights mit Namen, Punkt-Check und Öffnungszeiten. Fertige `counts` je Viertel könnten das nicht; die 18 Dateien sind mit Brotli zusammen rund 1,5 MB, geladen wird nur die gewählte Stadt] 🟠 Vorab-Städte nicht als Rohdaten ausliefern, sondern als fertige Viertel-Werte (`counts` je Viertel). Das ist rund 100× kleiner. (M)  [dc-task:1907754155]
764. [x] 🟠 Aliase in mehreren Sprachen im Index (Barcelone, Barcellona, Lisbon, Lisboa). (S) Status: erledigt, bereits auf main (scripts/cities.json und web/data/index.json) [dc-task:0989033981]
765. [x] 🟠 Prefetch-Skript: Nominatim-Fehler wiederholen statt die Stadt zu überspringen. (S) Status: PR (scripts/prefetch-cities.mjs: Netzfehler, Zeitüberschreitung, kaputtes JSON, 429 und 5xx bis zu 5 Versuche) [dc-task:3959135619]

## M. Neue Typen und Interessen 🟢
766. [x] 🟢 Craft-Beer (`craft=brewery`, `microbrewery=yes`). (S) Status: PR, Zeile „Craft-Beer“ unter „Vor Ort nachsehen“ [dc-task:3758196627]
767. [x] 🟢 Weinbars (`bar=wine`, `shop=wine`). (S) Status: PR, Zeile „Weinbars und Weinläden“ unter „Vor Ort nachsehen“ [dc-task:3678663085]
768. [x] 🟢 Kaffee-Liebhaber (Spezialitätencafés, `cuisine=coffee_shop`). (S) Status: PR, Zeile „Kaffee“ (`cuisine=coffee_shop`) unter „Vor Ort nachsehen“ [dc-task:0548578673]
769. [x] 🟢 Street-Art (`tourism=artwork`, `artwork_type=mural`). (S) Status: PR, Zeile „Street-Art“ (Murals und alle Kunstwerke) unter „Vor Ort nachsehen“ [dc-task:1455047349]
770. [x] 🟢 Architektur (`heritage=*`, `building:architecture=*`). (S) Status: PR, Zeile „Architektur“ (`heritage`, `building:architecture`) unter „Vor Ort nachsehen“ [dc-task:1698869297]
771. [x] 🟢 Vintage und Second Hand (`shop=second_hand`). (S) Status: PR, Zeile „Vintage und Second Hand“ unter „Vor Ort nachsehen“ [dc-task:2900528891]
772. [x] 🟢 Plattenläden und Buchläden (`shop=music`, `shop=books`). (S) Status: PR, Zeile „Plattenläden und Buchläden“ unter „Vor Ort nachsehen“ [dc-task:0633344411]
773. [x] 🟢 Brettspiel- und Spielecafés. (S) Status: PR, Zeile „Brettspiel- und Spielecafés“ unter „Vor Ort nachsehen“ [dc-task:1821661498]
774. [x] 🟢 Freibäder und Hallenbäder (`leisure=swimming_pool`, öffentlich). (S) Status: PR, „Vor Ort nachsehen“ auf der Viertelkarte (Abfrage erst beim Klick, keine Wertung) [dc-task:3058071045]
775. [x] 🟢 Halal und koscher (`diet:halal`, `diet:kosher`). (S) Status: PR, Zeile „Halal und koscher“ unter „Vor Ort nachsehen“ [dc-task:0520189910]
776. [x] 🟢 Glutenfrei (`diet:gluten_free`). (S) Status: PR, Zeile „Glutenfrei“ unter „Vor Ort nachsehen“ [dc-task:3742532909]
777. [x] 🟢 Religiöse Orte für Mitreisende, die einen Gottesdienst besuchen wollen. (S) Status: PR, Zeile „Gotteshäuser“ nach Religion unter „Vor Ort nachsehen“ [dc-task:1829166490]
778. [x] 🟢 Ältere Mitreisende: Bänke (`amenity=bench`), wenig Steigung, Apotheken. (S) Status: PR, Zeile „Für Ältere“ (Bänke, Apotheken, Treppen) unter „Vor Ort nachsehen“; Steigung wird nicht gemessen (bräuchte Höhendaten) [dc-task:0506941186]
779. [x] 🟢 Blinde und sehbehinderte Mitreisende: Ampeln mit Tonsignal (`traffic_signals:sound=yes`). (M) Status: PR, Zeile „Ampeln mit Tonsignal“ unter „Vor Ort nachsehen“ [dc-task:0405381681]
780. [x] 🟢 Trinkwasserstellen (`amenity=drinking_water`) für Sommerreisen. (S) Status: PR, Zeile „Trinkwasser“ unter „Vor Ort nachsehen“ [dc-task:0131151750]
781. [x] 🟢 Öffentliche Toiletten nahe der Partymeile. (S) Status: PR, Zeile „Öffentliche Toiletten“ (nahe Bars und insgesamt) unter „Vor Ort nachsehen“ [dc-task:0008668839]
782. [x] 🟢 Schattige Parks und Baumdichte für Hitzewochen. (M) Status: PR, Zeile „Schatten“ (Bäume, Baumreihen, Wald, Parks) unter „Vor Ort nachsehen“; Schatten je Park selbst ist in OSM nicht erfasst [dc-task:0464799006]
783. [x] 🟢 Waschsalons (`shop=laundry`) für längere Reisen. (S) Status: PR, Zeile „Waschsalons“ unter „Vor Ort nachsehen“ [dc-task:0629737453]
784. [x] 🟢 Radwege-Wert pro Viertel (Anteil `cycleway`). (M) Status: PR, Zeile „Radwege“ (Anteil nach Länge) unter „Vor Ort nachsehen“, ohne Einfluss auf die Wertung [dc-task:1288871337]
785. 🟢 Luftqualität (EEA-/OpenAQ-Messstellen). (M) [rejected: OpenAQ braucht einen API-Schlüssel und lässt laut eigener FAQ keine Aufrufe aus dem Browser zu (StayMatch hat keinen Server); für EEA-Messwerte keine dokumentierte schlüssellose Schnittstelle gefunden; außerdem liegen die Stationen zu weit auseinander, um Viertel zu unterscheiden] [dc-task:0194164941]

## N. Kreative Features: vor der Buchung 🟢
786. [x] 🟢 **Rollkoffer-Wert:** Kopfsteinpflaster (`surface=sett`), Treppen und Steigung zwischen Bahnhof und Viertel. Genau das nervt Gruppen am Ankunftstag. (M) Status: PR (web/app-luggage.js: Knopf „Weg vom Bahnhof prüfen“ auf jeder Viertelkarte; Kopfsteinpflaster, Treppen, Steigung entlang der Luftlinie) [dc-task:1981093795]
787. [x] 🟢 **Viertel-Zwilling:** „Gràcia ist wie Prenzlauer Berg“. Vergleich mit einem Viertel der eigenen Stadt anhand derselben Werte. (M) Status: PR (web/app-home.js: Auswahl „Vergleichen mit Vierteln eurer Stadt“, Städte aus web/twins.json) [dc-task:0434268424]
788. [x] 🟢 **Heimat-Eichung:** Jede Person nennt ihr Lieblingsviertel zu Hause, StayMatch leitet daraus das Profil ab, statt einen Typ zu wählen. (M) Status: PR (web/app-home.js: „Statt Typ wählen: Lieblingsviertel zu Hause“) [dc-task:2300804460]
789. ✅ 🟢 **Teufelsadvokat:** Zu jedem Top-Viertel der größte Nachteil in einem Satz („wenig Grün“, „weit zur Bahn“). (S)
790. [x] 🟢 **Geheime Wünsche:** Jede Person gibt ihre Vorlieben verdeckt ein, nur das Gruppenergebnis wird gezeigt. Gegen Gruppendruck. (M) Status: PR (web/geheim.html, /geheim: verdeckte Eingabe je Person, nur Viertel und Gruppenwert; verlinkt im Viertel-Finder) [dc-task:2582568457]
791. [x] 🟢 **Joker:** Jede Person darf genau ein Viertel einmal streichen. (S) Status: PR, „Gruppenrunde“ unter den Ergebnissen (`web/app-runde.js`) [dc-task:2879612982]
792. [x] 🟢 **Entscheidungs-Frist** im Link („Bitte bis Freitag eintragen“), mit Countdown. (S) Status: PR, `&f=` im Teilen-Link, Countdown oben (`web/app-runde.js`) [dc-task:3248767721]
793. [x] 🟢 **Roadtrip:** Mehrere Städte nacheinander (2 Nächte Lissabon, 3 Porto), Viertel je Stopp. (M) Status: PR – Abschnitt „Roadtrip“ auf /planen: Etappen mit Daten, Viertel-Vorschlag je Stopp (vorab geladene Städte), Links zu Viertel-Finder und Suche [dc-task:2617900548]
794. [x] 🟢 **Eine Nacht mehr?** Rechner, was eine zusätzliche Nacht pro Person kostet und ob es ins Budget passt. (S) Status: PR – Abschnitt „Eine Nacht mehr?“ auf /planen: Kosten pro Person und Abgleich mit den Höchstbeträgen [dc-task:4179680051]
795. [x] 🟢 **Moodboard** aus den Bildern der gelikten Unterkünfte, zum Teilen. (S) Status: PR – im Popup unter „Gefällt mir“ → „Moodboard und Steckbriefe“: teilbare HTML-Datei mit den Bildern; kein PNG mit Fotos, weil die Erweiterungsseiten keine fremden Bilder laden dürfen (CSP) [dc-task:2314810003]
796. [x] 🟢 **Steckbrief je Unterkunft** als Bild für den Gruppenchat (Preis pro Kopf, Betten, Viertel-Wert, Warnungen). (S) Status: PR – auf derselben Seite je Unterkunft ein Bild zum Speichern oder Teilen (Preis pro Kopf, Betten, Viertel-Wert, Warnungen) [dc-task:2631751814]
797. [x] 🟢 **Storno-Erinnerung:** Kalender-Eintrag für die letzte kostenlose Stornierung. (S) Status: erledigt, schon auf main – Popup „als Kalender (.ics)“ legt für gebuchte Etappen mit kostenloser Stornierung einen Eintrag am letzten kostenlosen Tag an (extension/reminders.js); dazu die optionale Benachrichtigung am Vortag [dc-task:4097642729]

## O. Kreative Features: während der Reise 🟢
798. [x] 🟢 **Treffpunkt-Finder:** Die Gruppe teilt sich auf (Party hier, Chill dort). Wo liegt eine Bar in der Mitte zum Wiedertreffen? (S) Status: PR – Abschnitt „Aufgeteilt? Bar zum Wiedertreffen“ auf /planen (zwei Viertel wählen, fünf Bars mit Gehzeit) [dc-task:2411753875]
799. [x] 🟢 **Kochplan:** Wer kocht an welchem Abend. (S) Status: PR – Abschnitt „Kochplan“ auf /planen (je Abend Person und Gericht, offene Abende reihum verteilen) [dc-task:1300001280]
800. [x] 🟢 **Ankunfts-Fotos:** Checkliste, welche Fotos man beim Einzug macht (Schäden, Zählerstände), damit es bei der Kaution keinen Streit gibt. (S) Status: PR – Abschnitt „Beim Einzug fotografieren“ auf /planen (Checkliste zum Abhaken und Kopieren) [dc-task:2117385256]
801. [x] 🟢 **Abreise-Checkliste:** typische Aufgaben beim Check-out (Müll, Schlüssel, Spülmaschine), aufgeteilt auf Personen. (S) Status: PR – Abschnitt „Abreise-Checkliste“ auf /planen (Aufgaben abhaken, auf Personen verteilen, kopieren) [dc-task:2663167294]
802. [x] 🟢 **Gemeinsame Lieblingsorte-Karte:** Jeder trägt vor Ort Tipps ein, die Gruppe sieht sie. (M) Status: PR – Abschnitt „Unsere Lieblingsorte“ auf /planen (Tipps mit Lageskizze und OSM-Links, geteilt über den Plan-Link, ohne Server und ohne Live-Abgleich) [dc-task:1266823878]

## P. Kreative Features: nach der Reise und zum Teilen 🟢
803. [x] 🟢 **Bewertungs-Helfer:** Aus den eigenen Notizen einen Entwurf für die Airbnb-Bewertung machen. (S) Status: PR – im Plugin-Popup unten „Bewertungs-Helfer“: je Zeile der Notiz Lob, Kritik oder weglassen, Entwurf auf Deutsch oder Englisch zum Kopieren; regelbasiert, deine Stichworte werden nicht übersetzt [dc-task:3395378982]
804. [x] 🟢 **Viertel-Quartett:** Jedes Viertel als Spielkarte mit Werten (Party 82, Chill 74 …), sammel- und teilbar. (S) Status: PR – neue Seite /quartett (verlinkt auf /vergleich): Karten der vorab geladenen Städte mit Party, Chill, Sightseeing, Essen, ÖPNV, Ruhe; sammeln im Browser, als Bild oder Sammlungs-Link teilen; nur Deutsch [dc-task:2996354615]
805. [x] 🟢 **„Wer passt wohin?“-Bild:** Jede Person mit ihrem Lieblingsviertel der Stadt, als Teilen-Bild. (S) Status: PR, Bild teilen unter „Gruppenrunde“, beachtet „ohne Namen“ und „nur Initialen“ [dc-task:1127641857]
806. [x] 🟢 **Gruppen-Playlist** zur Stimmung des Viertels (Link zu einer passenden öffentlichen Playlist). (S) Status: PR, Such-Link auf öffentliche Spotify-Playlists je Stimmung des Viertels [dc-task:3767552646]
807. ✅ 🟢 **Einbettbares Widget** „StayMatch-Wertung für Viertel X“ für Reiseblogs. (M) Status: PR – schon auf `main` als `/widget?c=…&a=…` (siehe IDEEN-runde8.md B2, [dc-task:2308533021]) [dc-task:1801925291]
808. [x] 🟢 **Sticker-Set** mit den Typ-Figuren für den Gruppenchat. (S) Status: PR, PNG-Sticker je Typ unter „Gruppenrunde“ [dc-task:2176620666]

## Q. Wachstum 📈
809. [x] 🟢 Zielgruppe Erasmus und Studierendenreisen (ESN-Gruppen). (S) Status: PR, „Besondere Gruppenreise“ → Erasmus (`web/app-anlass.js`): Gewichte, Aufteilung auf Unterkünfte, ESN-Link [dc-task:2526703348]
810. [x] 🟢 Hochzeitsgäste: Unterkünfte für Gäste rund um die Location. Der Ort ist die Location statt eines Viertels. (M) Status: PR, Reiseart „Hochzeit“: Location eingeben, Airbnb-Suche rund um sie (Umkreis wählbar), Link für die Einladung [dc-task:0738658881]
811. [x] 🟢 Festival-Besucher: Viertel mit guter Anbindung ans Gelände. (M) Status: PR, Reiseart „Festival“: Viertel mit direkter Linie zum Gelände zuerst, dann nach Entfernung [dc-task:3065984015]
812. [x] 🟢 Auswärtsfahrten von Fans: Viertel mit Stadion-Anbindung und Kneipen. (S) Status: PR, Reiseart „Auswärtsfahrt“: Stadion eingeben, Viertel nach Linie, Nähe und Kneipen [dc-task:3081503854]
813. [x] 🟢 Abschlussfahrten und Vereinsreisen. (S) Status: PR, Reiseart „Abschlussfahrt und Vereinsreise“: Gewichte, Aufteilung, Buchungshinweise [dc-task:0011032919]
814. ✅ 🟢 „Show HN“-Beitrag (Open Source und Fairness-Mathe kommen dort gut an). (S) Status: PR – Entwurf mit Titel, erstem Kommentar und Antworten in docs/show-hn.md; absenden muss die Inhaberin bzw. der Inhaber selbst. [dc-task:0376267540]
815. ✅ 🟢 Erklärartikel „Warum die Mehrheit nicht gewinnen sollte“ zur Maximin-Idee. (S) Status: PR – Seite /mehrheit (DE) und /en/majority, verlinkt von der Hilfe. [dc-task:3531659399]
816. 🟢 Übersetzungen durch die Community (Weblate). (M) [rejected: braucht ein Weblate-Konto des Betreibers, und außer Deutsch/Englisch kann die App keine Sprache ausliefern; Wörterbücher als JSON schon bei R5-180 abgelehnt] [dc-task:1853911415]

---

## R. Noch mehr kreative Features 🟢
817. ✅ 🟢 **Kommende Viertel:** aus der OSM-Historie erkennen, wo in den letzten 2 Jahren viele neue Cafés und Bars dazugekommen sind. (L) Status: PR – Knopf „Kommende Viertel suchen“ im Viertel-Finder (Cafés und Bars heute gegen den Stand vor zwei Jahren per Overpass-Historie, gegen das Wachstum der Stadt gerechnet). Live gegen die OpenStreetMap-Server nicht geprüft. [dc-task:0472336947]
818. ✅ 🟢 **Günstigere Doppelgänger-Stadt:** Ist Lissabon zu teuer, eine Stadt mit ähnlichem Viertel-Profil vorschlagen (z. B. Porto). (M) Status: PR – Knopf „Günstigere ähnliche Stadt“: vergleicht die drei besten Viertel mit den Vierteln der vorab geladenen Städte mit niedrigerer geschätzter Preislage (web/twins.json, scripts/build-twins.mjs). Porto ist noch nicht unter den Städten. [dc-task:1846972547]
819. ✅ 🟢 **Viertel-Empfehlung über Reisen hinweg:** „Euch hat Gràcia gefallen, in Lissabon passt Príncipe Real.“ (M) Status: PR – ♥ merkt sich im Browser das Profil des Viertels; in einer anderen Stadt nennt der Viertel-Finder das ähnlichste („Euch hat … gefallen, in … passt …“). [dc-task:1165563042]
820. ✅ 🟢 **Personen ein- und ausschalten:** „Wie sähe es aus, wenn nur die Party-Leute fahren?“ Ergebnis ohne Neuberechnung umschalten. (S) Status: PR – „Wer fährt mit?“ über den Ergebnissen: Personen oder ganze Typen ein- und ausschalten; gerechnet wird mit den geladenen Daten. [dc-task:4265920843]
821. ✅ 🟢 **„Ab wann schläfst du?“** pro Person, daraus wird die Lärm-Empfindlichkeit abgeleitet statt über den Typ. (S) Status: PR – je Person „Ab wann schläfst du?“; gesetzt, bestimmt die Angabe den Anteil der Ruhe-Schätzung und den Lärm-Abzug statt des Typs, auch im Teilen-Link. [dc-task:4024168659]
822. ✅ 🟢 **Anreise-Art pro Gruppe:** Mit dem Auto zählen Parkhäuser und P+R, mit dem Zug die Nähe zum Bahnhof. (S) Status: PR – „Wie reist ihr an?“: mit dem Auto zählen Parkhäuser/Tiefgaragen im Umkreis und die Nähe zu Park and Ride, mit dem Zug die Nähe zum Bahnhof (10 % der Wertung, eigene Zeile je Karte, Abfrage bei OpenStreetMap; live nicht geprüft). [dc-task:1133001094]
823. ✅ 🟢 **Ankunftsplan:** wer kommt wann an, wer holt den Schlüssel, wer wartet wo. (S) Status: PR – „Ankunftsplan“ im Viertel-Finder: je Person Ankunftszeit und Verkehrsmittel, wer den Schlüssel holt, wo gewartet wird; Liste mit Wartezeiten zum Kopieren, bleibt im Browser. [dc-task:1595832536]
824. ✅ 🟢 **Was isst man hier?** Die häufigsten Küchen (`cuisine=*`) je Viertel als Zeile („viel Tapas, Ramen, Vegan“). (S) Status: PR – Knopf „Was isst man hier?“: je Viertel die häufigsten Küchen (cuisine=*) als Zeile, Abfrage bei OpenStreetMap (live nicht geprüft). [dc-task:0410225734]
825. ✅ 🟢 **Gruppennamen-Generator** aus dem Typ-Mix („Die Feierabend-Kulturtruppe“) für Reise und Chat. (S) Status: PR – „Gruppenname“ im Viertel-Finder: aus dem Typ-Mix, neu würfelbar, für den Chat kopieren oder als Reisename übernehmen. [dc-task:0301034265]
826. ✅ 🟢 **Doppelte Inserate erkennen:** Dieselbe Wohnung, mehrfach eingestellt (gleiche Koordinaten und Bilder), auf der Suchseite zusammenfassen. (M) Status: PR – gleiche Lage (bis 150 m) und mindestens eine gleiche Bilddatei: Die günstigste Anzeige vertritt die Wohnung, die anderen rutschen aus den Top-Plätzen und nennen sie (extension/rank.js). Neu hochgeladene Fotos werden nicht erkannt; an echten Airbnb-Seiten nicht geprüft. [dc-task:2678557719]
827. ✅ 🟢 **Plan B fürs Viertel:** Findet das Plugin im Top-Viertel kaum Unterkünfte im Budget, bietet es direkt die Suche in Platz 2 an. (S) Status: PR – sucht man im Top-Viertel und passen dort weniger als 3 Unterkünfte ins Budget, zeigt das Panel „Plan B: in … suchen“ mit denselben Filtern. An echten Airbnb-Seiten nicht geprüft. [dc-task:2623717650]
828. ✅ 🟢 Tastenkürzel im Viertel-Finder: `/` springt ins Stadtfeld, `N` fügt eine Person hinzu. (S) Status: PR – „/“ gab es schon, neu ist „N“ (neue Person, Fokus im Namensfeld); abschaltbar mit den übrigen Kürzeln. [dc-task:3017179470]

## S. Wer den Gruppen-Link bekommt 🟢
829. ✅ 🟢 Begrüßung statt leerem Formular: „Lena hat dich eingeladen: Barcelona, 07.–11.12., 5 Personen.“ (S) Status: PR – Begrüßung mit Name, Stadt, Zeitraum und Personenzahl über dem Ergebnis (web/app-trips.js). [dc-task:1486412767]
830. ✅ 🟢 Gast-Modus: nur „Wähle deinen Typ“ zeigen, alles andere eingeklappt. (S) Status: PR – Gast-Modus: das Formular ist zu, „Alle Einstellungen zeigen“ öffnet es. [dc-task:0307894295]
831. ✅ 🟢 „Das bin ich“: Der Gast wählt seinen Namen aus der Liste und ändert nur die eigene Zeile. (S) Status: PR – „Das bin ich“ (auch „Ich stehe noch nicht drin“); geändert wird nur die eigene Zeile. [dc-task:0760980079]
832. ✅ 🟢 Nach dem Eintragen ein Knopf „Zurückschicken“ mit fertigem Text für den Chat. (S) Status: PR – „Zurückschicken“ teilt oder kopiert einen fertigen Text mit dem neuen Link. [dc-task:2135175121]
833. ✅ 🟢 Zwei Link-Versionen zusammenführen (Lenas und Toms Stand), Widersprüche anzeigen. (M) Status: PR – „Zwei Stände zusammenführen“: Link einfügen, Widersprüche (Personen, Stadt, Zeitraum, Budget, Kinder) einzeln wählen, neue Personen und Wünsche kommen dazu (web/app-trips.js). [dc-task:1842827030]
834. ✅ 🟢 Änderungen gegenüber der vorigen Version markieren („Tom: Chill → Party“). (S) Status: PR – Ein geöffneter Gruppen-Link nennt, was sich gegenüber dem letzten in diesem Browser geöffneten oder geteilten Stand derselben Gruppe geändert hat. [dc-task:0683997137]

## T. Daten zurück an OpenStreetMap 🗺️
835. [x] 🟢 „Fehlt hier was?“ pro Viertel: öffnet den OSM-Editor an dieser Stelle. (S) Status: PR – Link „Fehlt hier was?“ an jeder Viertel-Karte, Editor an dieser Stelle ohne Vorlage. [dc-task:3729418418]
836. [x] 🟢 Bei Vierteln mit „wenig Daten“: kurze Anleitung, wie man in OSM Bars oder Parks einträgt. (S) Status: PR, Anleitung zum Aufklappen auf Karten mit „Daten dünn“ [dc-task:0922480579]
837. [x] 🟢 Hinweis auf StreetComplete für Leute vor Ort (Öffnungszeiten nachtragen). (S) Status: PR, Hinweis mit Link unter den Ergebnissen [dc-task:2061488325]
838. [x] 🟢 „Diese Bar gibt es nicht mehr“ als OSM-Hinweis (Note) melden, mit Bestätigung, dass der Hinweis öffentlich ist. (M) Status: PR, Dialog mit Bestätigung; öffnet die Note-Seite von openstreetmap.org, die Person schickt selbst ab [dc-task:1056111637]
839. [x] 🟢 Dank an die OSM-Mitwirkenden der Stadt im Ergebnis („Daten von 1.240 Menschen“). (M) Status: PR, Dank unter den Ergebnissen; die Zahl erscheint, sobald die Städtedatei das Feld mappers hat (scripts/prefetch-cities.mjs) [dc-task:4144836036]

## U. Andere Länder, Einheiten, Sprache 🌍
840. [x] 🟠 `popup.js:41` und `content.js`: Datumsformat fest `de-DE`. Browsersprache nutzen. (S) Status: PR, popup.js und content.js nutzen längst I18n.locale(); das folgt jetzt der Browsersprache mit Region (Plugin und Web-App) [dc-task:2361324508]
841. [x] 🟠 `rank.js:87`: Dezimalkomma fest per `replace('.', ',')`. `Intl.NumberFormat` nutzen. (S) Status: PR, Intl.NumberFormat in I18n.dec (Plugin), in der Wertung und im Städtevergleich [dc-task:1487634502]
842. [x] 🟠 Entfernungen in Meilen für Nutzer in den USA und Großbritannien. (S) Status: PR, Meilen für en-US und en-GB in Viertel-Finder, Städtevergleich und Plugin (gemessene Entfernungen; feste Schwellen wie „bis 1,5 km“ bleiben metrisch) [dc-task:0309661524]
843. [rejected: Auf main gibt es keinen eigenen Kalender; die nativen Datumsfelder beginnen die Woche schon nach Browser-Land. Der offene PR #324 bringt einen Preis-Kalender mit festem Montag, dort anpassen, falls er kommt] 🟠 Wochenbeginn im Kalender nach Land (Montag/Sonntag). (S) [dc-task:2100688082]
844. [x] 🟠 CSS mit logischen Eigenschaften (`margin-inline`), damit Arabisch und Hebräisch später möglich sind. (S) Status: PR, CSS von Website und Plugin auf margin-inline, padding-inline, inset-inline, start/end umgestellt; ziehbares Panel, Foto-Pfeile und Zierbilder der Startseite bleiben physisch [dc-task:2363546965]

## V. Fehler- und Leerzustände 🟠
845. [x] 🟠 Offline erkennen (`navigator.onLine`) und vor der Suche klar sagen. (S) Status: PR, Hinweis über dem Suchknopf, sobald der Browser offline meldet [dc-task:1931669529]
846. [x] 🟠 Overpass-Status vorab abfragen (`/api/status`) und die Wartezeit schätzen. (S) [dc-task:3679081040] Status: PR. Der Viertel-Finder fragt parallel zur Abfrage /api/status und nennt die Wartezeit, wenn kein Platz frei ist.
847. [x] 🟠 Scheitert die Abfrage, ältere gespeicherte Daten der Stadt anbieten („von vor 3 Tagen“) statt nichts. (S) [dc-task:2852099534] Schon auf main: scheitert die Abfrage, zeigt web/app.js bis zu 30 Tage alte gespeicherte Daten mit „Wir zeigen gespeicherte Daten vom {Datum}“ (Vorab-Städte brauchen keine Abfrage).
848. [x] 🟠 Tippfehler bei Städten abfangen („Barcelno“ → „Barcelona?“), zumindest für die Vorab-Städte. (S) [dc-task:3225211896] Status: PR. „Meintest du …?“ für die Vorab-Städte, nur wenn kein gefundener Ort so heißt wie getippt.
849. [x] 🟠 Leerer Tab „Gefällt mir“ im Popup: kurz erklären, wo man 👍 setzt. (S) [dc-task:3471480868] Status: PR. Ohne ein 👍 erklärt der Tab, wo man es setzt.

## W. Inhalte je Stadt 🗺️
850. [x] 🟢 Kurze Einführung pro Stadt: wie sie aufgebaut ist (Altstadt, Strand, Hügel, Fluss). (M) [dc-task:2741404681] Status: PR. Aufklappbarer Kasten „… kurz erklärt“ über den Ergebnissen, 18 Vorab-Städte, DE und EN.
851. [x] 🟢 Ausgeh-Zeiten je Land („In Spanien geht vor Mitternacht niemand in den Club“). (S) [dc-task:2079792556] Status: PR. Ausgeh-Zeiten je Land im Kasten „… kurz erklärt“.
852. [x] 🟢 Viertel-Namen richtig aussprechen (Lautschrift oder Audio aus Wikimedia). (S) [dc-task:3954499580] Status: PR. Lautschrift (deutsche und englische Umschrift, von Hand, nicht von Muttersprachlern geprüft) im Kasten „… kurz erklärt“; kein Audio.

---

## Meine Top 10 aus Runde 3
1. **#549** Phishing-Link über den Import im Popup.
2. **#536** #5 korrigieren: Die Landingpage verspricht mehr, als der Code tut. Gleiches gilt für #6 (Nr. 537).
3. ✅ **#538** Preis pro Nacht wird als „gesamt“ angezeigt; dazu Nr. 555 (Vergleich mit dem Gesamtbudget).
4. **#550** Bewertungs-Stichworte drehen die Bedeutung um; dazu Nr. 551, 552.
5. **#580** Teilen-Link überschreibt die eigene Gruppe ohne Rückfrage.
6. **#607** Gruppen-Link ohne WhatsApp-Vorschau.
7. **#610** Hero-Knopf liegt unter der Falz.
8. **#577** Chill-Personen bestimmen fast immer das Minimum. Klären, ob das so gewollt ist.
9. **#615** Airbnb-Datenquellen live prüfen, sonst bricht das Plugin unbemerkt.
10. **#786** Rollkoffer-Wert; dazu Nr. 789 (Teufelsadvokat).

# Runde 4: Plugin 0.4.0 (Nr. 853–865, nach Runde 3 neu nummeriert)

Stand: 09.11.2026. Alles nur in `extension/` und `tests/`. Die Erweiterung wurde **noch nie in echtem Chrome geladen**, die Tests laufen auf einer selbst gebauten, Airbnb-ähnlichen Seite (jsdom). Ob echtes Airbnb so aussieht, ist damit nicht belegt. Keine neue Berechtigung, kein Netzwerkzugriff, nichts wird von selbst nachgeladen.

853. ✅ 🟠 Seitenaufbau unbekannt: Nach 9 s ohne lesbare Unterkünfte zeigt das Panel „Ich verstehe diese Seite nicht (mehr)“ mit Zahlen (Seitenzustand, Karten, Links) und Knopf „Diagnose kopieren“ / „Fehler melden“ (öffnet ein GitHub-Issue, nur auf Klick, ohne Adresse und Seiteninhalt). Sind einzelne Felder bei den meisten Karten leer (Preise, Sterne, Betten), steht das im Panel. (S)
854. ✅ 🟠 Preis pro Person und Nacht: in Plakette, Panel, Vergleich und Teilen-Text. Preis pro Nacht ohne bekannte Nächte wird nicht mehr mit dem Gesamtbudget verglichen (vorher zu optimistisch bewertet). (S)
855. ✅ 🟠 Warnhinweise aus Bewertungen (nur Texte, die du auf der Unterkunftsseite geöffnet hast): Treppen, kein Aufzug, hohe Reinigungsgebühr, hellhörig, Baustelle, Ungeziefer, ohne Klimaanlage, „anders als im Inserat“, zusätzlich zu laut/schmutzig/WLAN. Verneinung („nicht laut“) wird erkannt. Auf der Suchseite senken Warnungen früherer Besuche die Wertung (max. −8) und erscheinen als Warnung. (M)
856. ✅ 🟠 Vergleichstabelle der Top 3 nebeneinander im Panel (Punkte, Viertel, Gesamtpreis, pro Person und Nacht, Sterne, Betten, Schlafzimmer, Gastgeber, Warnungen). (S)
857. ✅ 🟠 „Top 3 kopieren“ im Panel und „Merkliste kopieren“ (👍) im Popup: Text mit Eckdaten und Links für den Gruppenchat. Kein Link auf die Web-App, kein Konto. (S)
858. ✅ 🟠 Tastenkürzel Alt+Shift+L 👍, N 👎, M ein-/ausklappen, V Vergleich, K kopieren. Nicht beim Tippen in Feldern. (S)
859. ✅ 🟠 Panel-Design: automatisch, hell oder dunkel (Popup). (S)
860. ✅ 🟠 Mehrere Suchseiten gemeinsam ranken: Seiten, die du nacheinander selbst öffnest, werden bis zu 2 Stunden und 300 Unterkünfte lokal gesammelt. Datum oder Gästezahl ändern = neue Sammlung, „Sammlung leeren“ im Panel. Karten anderer Seiten haben keine Plakette, solange sie nicht sichtbar sind. (M)
861. ✅ 🔴 `extension/popup.js` – Der Schalter „Punkte anzeigen“ funktionierte erst nach einem Import, weil seine Handler im Import-Handler standen. (S)
862. [x] 🟠 Gesammelte Preise anderer Seiten können veraltet sein (Airbnb ändert Preise). Zeitstempel je Unterkunft anzeigen und alte Einträge kennzeichnen. (S) [dc-task:0588809067] Status: PR. Jede Karte im Such-Panel zeigt, wann der Preis gelesen wurde; ab 30 Minuten mit Warnung.
863. ✅ 🟠 CI: `npm ci --prefix tests` vor `node --test`, sonst werden die DOM-Tests übersprungen (Datei `.github/workflows/ci.yml`, nicht Teil dieser Runde). (S)
864. [rejected: braucht eine von Hand gespeicherte echte Airbnb-Seite, die nur ein Mensch liefern kann; das Werkzeug dafür (npm run e2e:search, tests/saved/) steckt im offenen PR #319, für einen Schnelltest gibt es npm run check:airbnb -- datei.html] 🟠 Die Tests prüfen nur selbst gebaute Seiten. Eine Stichprobe mit einer echten, selbst gespeicherten Airbnb-Seite (nicht ins Repo) steht aus (siehe #212, #396). (M) [dc-task:3456498627]
865. ✅ 🟠 PRIVACY.md (und datenschutz.html) um Zwischenablage (nur auf Klick), Sammlung der Suchseiten (lokal, 2 h) und GitHub-Link „Fehler melden“ ergänzen. (S)
