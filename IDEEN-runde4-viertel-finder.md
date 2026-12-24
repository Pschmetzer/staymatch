# Runde 4: Nur der Viertel-Finder (`web/app.html`, `web/app.js`, `web/scoring.js`)

Stand: 10.11.2026. Gelesen: `app.html`, `app.js`, `scoring.js`, dazu Abgleich mit `IDEEN.md` und `IDEEN-runde3.md` (Nr. 1–852). Hier steht nur, was dort noch nicht vorkommt. Nummern ab 901.
Legende: 🔴 Fehler im Code belegt · 🟠 Verbesserung · 🟢 neues Feature · 🎨 Optik · ♿ Zugänglichkeit. Aufwand: S / M / L.

---

## A. Fehler und Ungereimtheiten im heutigen Code 🔴

901. ✅ (Status: bereits auf main; Ergebnisse tragen „veraltet“-Hinweis, `app.js` `stale`) [dc-task:3735998781] `app.js:315` + `app.js:303`: Ändert man das Stadtfeld nach einer Suche und dann Gruppe oder Umkreis, rechnet `rescore()` mit den alten Daten (`lastData`) weiter. Im Feld steht „Rom“, die Ergebnisse sind von Barcelona. Bei neuem Stadttext Ergebnis als „veraltet“ markieren oder leeren. (S)
902. ✅ (Status: bereits auf main; alte Ergebnisse bleiben bis neue da sind, bei Fehler erhalten) [dc-task:3735998781] `app.js:295`: `run()` leert `#results` sofort. Schlägt die Suche fehl (Overpass überlastet), sind auch die alten guten Ergebnisse weg. Alte Karten stehen lassen, bis neue da sind, und bei Fehler behalten. (S)
903. ✅ (Status: bereits auf main; Kreis, Wertung und Airbnb-Ausschnitt nutzen denselben Radius `r`) [dc-task:2953514439] `app.js:375` vs. `app.js:352`: Auf der Karte ist der Kreis `0,75 × r` groß, die Wertung zählt `r`, der Airbnb-Kartenausschnitt ist ein Quadrat mit ±`r`. Drei verschiedene „Viertel-Größen“. Kreis = Wertungsradius zeigen, oder die Zahl im Text nennen. (S)
904. ✅ (Status: bereits auf main; `dedupePois` fasst ÖPNV innerhalb 100 m zusammen) [dc-task:2537875406] `scoring.js:3` + `app.js:218`: `railway=subway_entrance` zählt jeden Eingang einzeln, dazu die Station selbst. Ein großer Knoten mit 6 Eingängen zählt 7-mal. Eingänge in 100 m um eine Station zusammenfassen. (S)
905. ✅ (Status: bereits auf main; `dedupePois` legt gleiche Namen innerhalb 30 m zusammen) [dc-task:2537875406] `app.js:211` (`nwr`): Ist ein Ort als Gebäude (way) und zusätzlich als Punkt (node) eingetragen, zählt er doppelt. Duplikate nach Name + 30 m zusammenlegen. (M)
906. ✅ (Status: für Budget und Gäste schon auf main, `web/app.js`: Eingabe löst nur `refreshLinks()` aus, kein `rescore()`; der Umkreis ruft `rescore()` zu Recht auf, er ändert die Wertung. Offen bleibt: Eine Änderung des Zeitraums ändert die Nächtezahl und damit die Gewichte (`SM.stayWeights`), rechnet die Wertung aber nicht neu, die Punkte können zum alten Zeitraum gehören.) [dc-task:4198597411] 🔴 `app.js:183`: Budget-, Datum- und Umkreisfeld lösen `rescore()` aus, obwohl das Budget die Wertung gar nicht ändert. Es wird neu gerechnet und die Karte neu gezeichnet, nur um die Links zu aktualisieren. Nur die Links neu setzen. (S)
907. ✅ (Status: schon auf main, `updateBudget()` zeigt „Das Budget filtert nur die Airbnb-Suche, die Viertel-Wertung ändert es nicht.“) [dc-task:2810428007] 🔴 Das Budget hat auf die Rangfolge keinen Einfluss (nur `price_max` im Link). Das Eingabefeld wirkt wichtiger, als es ist. Entweder Text „wirkt nur auf die Airbnb-Suche“ oder Budget in die Wertung (siehe 960). (S)
908. ✅ (Status: schon auf main, `compute()` zeigt „Mindestens eine Person nötig“ und blendet Ergebnisse aus) [dc-task:1496647967] 🔴 `app.js:293`: Entfernt man die letzte Person, zeigt `rescore()` trotzdem Ergebnisse mit lauter 0. Stattdessen Hinweis „Mindestens eine Person nötig“ und Ergebnisse ausblenden. (S)
909. ✅ (Status: schon auf main, `offerUndo` bietet nach ✕ ein Rückgängig an) [dc-task:1603479454] `app.js:136`: `✕` löscht ohne Rückfrage und ohne Rückgängig-Toast. Bei 5 Personen ein Fehlklick und der Eintrag ist weg. (S)
910. ✅ (Status: schon auf main, `<form>`, `enterkeyhint`, `inputmode`) [dc-task:3680410268] Kein `<form>`, keine `enterkeyhint`/`inputmode`-Attribute: Auf dem Handy zeigt die Tastatur kein „Suchen“, das Budgetfeld öffnet keine Zahlentastatur. `type="search"`, `enterkeyhint="search"`, `inputmode="numeric"`. (S)
911. ✅ (Status: schon auf main, `formState` trägt `r`, `shareState` übernimmt es) [dc-task:1973645155] `app.js:398`: Der Teilen-Link enthält den Umkreis nicht (`shareState`). Wer 2 km einstellt und teilt, bekommt beim Empfänger 800 m und andere Ergebnisse. `r` ins Fragment. (S)
912. ✅ (Status: bereits auf main; `openShared` startet die Suche nach einem Teilen-Link selbst und nennt es in der Statuszeile) [dc-task:4198524942] 🔴 `app.js:421`: Ein geöffneter Teilen-Link füllt nur das Formular. Die Person muss noch selbst „Beste Viertel finden“ drücken, obwohl alles da ist. Bei Link automatisch suchen (mit sichtbarem Hinweis). (S)
913. ✅ (Status: bereits auf main; `saveForm`/`applyForm` speichern alle Felder unter `sm_form`, vergangene Daten werden verworfen) [dc-task:2198257909] 🔴 `app.js:140-143`: Stadt, Daten, Budget und Umkreis werden nie gespeichert, nur die Gruppe. Nach Neuladen steht wieder „Barcelona“ und 2000 €. Alle Felder in `localStorage` (mit Ablauf bei vergangenem Datum). (S)
914. ✅ (Status: PR; Aufweitung auf mindestens ca. 9 km stand schon in `geoFromNominatim`, neu: Hinweis „Wir suchen in ganz …“) [dc-task:3108118630] 🔴 `app.js:196`: Gibt man ein Viertel ein („Gràcia, Barcelona“), ist die Bounding-Box winzig und es kommt „Keine Viertel gefunden“. Bei kleiner Box auf mindestens ca. 6 km um den Punkt aufweiten und sagen „Wir suchen in ganz Barcelona“. (S)
915. ✅ (Status: bereits auf main; `scoring.js` Chips tragen ⚠/✓ zusätzlich zur Farbe) [dc-task:3989697444] 🔴 `app.js:348-355`: Die Chips unterscheiden gut/schlecht nur durch Farbe (`low`/`high`). Für Farbenblinde ohne Aussage. Zusätzlich ▲/▼ oder Wort („passt“/„knapp“). ♿ (S)
916. ✅ (Status: bereits auf main; `app.html` hat `h2.sr` „Ergebnisse“ über `#results`, die Karten sind `h3`) [dc-task:0006490699] 🔴 `app.js:363`: Die Überschriften der Karten sind `h3`, die Seite hat aber kein `h2`. Screenreader-Gliederung springt. Ergebnisliste mit `h2` „Die besten Viertel“. ♿ (S)
917. ✅ (Status: bereits auf main; `scoring.js` liest „Gesamtwert {n} von 100“ per `sr`-Text, die Zahl ist `aria-hidden`) [dc-task:2873782971] 🔴 `.score` (Zahl ohne Beschriftung): Screenreader liest nur „82“. `aria-label="Gruppenwert 82 von 100"`. ♿ (S)
918. ✅ (Status: bereits auf main; `eligibleAreas` in `web/scoring.js` verlangt zusätzlich mindestens 2 Orte in den von der Gruppe gewünschten Kategorien; ein Viertel nur mit Haltestellen fällt heraus) [dc-task:1709187517] 🔴 `app.js:335`: Die Schwelle „mindestens 10 Orte“ zählt auch Restaurants und Stationen. Ein Viertel mit 10 Haltestellen, aber ohne Bar, Park oder Sehenswürdigkeit bleibt drin. Schwelle nur auf die vom Typ der Gruppe gewünschten Kategorien. (S)
919. ✅ (Status: bereits auf main; `cardHtml` in `web/scoring.js` sortiert „In der Nähe“ nach Wikidata, dann nach Entfernung (`distM`), alles innerhalb des Radius) [dc-task:0432102318] 🔴 `app.js:346-352`: „In der Nähe“ sortiert nur nach Wikidata ja/nein, danach nach Zufall der Reihenfolge. Das kann der Ort am Rand des Umkreises sein. Nach Entfernung sortieren. (S)
920. ✅ (Status: teilweise auf main; `cardHtml` filtert „In der Nähe“ auf `hlCats`, die gewünschten Kategorien der Gruppe (`relevant`). Offen: `relevant` und der Rückfall schließen `food` und `transit` aus, Restaurants erscheinen also auch für eine Foodie-Gruppe nicht; hat die Stadt zu wenig Daten für alle gewünschten Kategorien, nimmt der Rückfall alle Kategorien mit Gewicht ≠ 0, also auch solche mit negativem Gewicht) [dc-task:1525225549] 🔴 `app.js:350`: „In der Nähe“ zeigt für eine Party-Gruppe auch Museen und umgekehrt. Nach den Wünschen der Gruppe filtern (Kategorien mit positivem Gewicht). (S)

## B. Bedienung des Formulars 🟠

921. ✅ (Status: bereits auf main; `.stickybar` in `web/app.html` heftet den Knopf am Desktop mit `position: sticky; bottom: 0` an, am Handy klappt das Formular über „Wünsche und Einstellungen ändern“ zu) [dc-task:2039969262] 🟠 Auf dem Screenshot (1080 px Höhe) liegt „Beste Viertel finden“ weit unter dem Falz, bei 5 Personen sogar mehrere Bildschirme tiefer. Knopf unten fest anheften (`position: sticky; bottom: 0`) oder oben neben die Überschrift. (S)
922. 🟠 (Status: PR; teilweise: Zeilen am Desktop per CSS niedriger und enger, Typ bleibt ein `select`; Chips statt `select` offen) [dc-task:0609353850] Personenzeilen kompakter: Typ als Chips/Icons statt `select`, eine Zeile pro Person halb so hoch. Spart 40 % Höhe. (M)
923. ✅ (Status: bereits auf main; unter der Statuszeile stehen „So funktioniert's“ und das Raster „Beliebte Ziele“ mit Fotos, die Fläche ist nicht mehr leer) [dc-task:1360959483] 🟠 Rechts neben dem Formular ist bis zur ersten Suche eine große leere Fläche mit zwei Sätzen. Dort Beispielergebnis (klar als Beispiel gekennzeichnet) oder die Stadtkarte zeigen. (S)
924. 🟠 (Status: PR; Chrome-Tipp aus den Ladetipps entfernt; der Hinweis `extHint` erscheint nur nach den Ergebnissen, am Desktop mit Chrome) [dc-task:2393050533] Der Tipp „Plugin für Chrome“ steht schon vor der Suche und konkurriert mit der Statuszeile. Erst nach den Ergebnissen anzeigen, nicht auf Handy/Safari. (S)
925. 🟠 (Status: PR; `TYPE_D` in `web/app.js`, Kurzbeschreibung je Typ unter dem Auswahlfeld) [dc-task:2673101652] Pro Typ eine Kurzbeschreibung unter dem Auswahlfeld („Party: Bars, Clubs; stört nichts“). Bisher muss man raten, was „Foodie“ zählt. (S)
926. 🟠 (Status: PR; `typeInfo` in `web/app.js`, Knopf „Gewichte“ klappt die Werte −10 bis +10 je Kategorie auf) [dc-task:3662072292] Gewichte pro Typ als kleines Info-Fenster („Warum bekommt Chill −0,5 für Party?“). Transparenz zu `PRESETS`. (S)
927. ✅ (Status: schon auf main, `budgetMode` in `web/app.html` und `web/app.js`, Umrechnung `SM.convertBudget`, Aufteilung `SM.budgetSplit`) [dc-task:4252139095] 🟠 Budget als Umschalter: gesamt / pro Person / pro Nacht. Heute muss man im Kopf rechnen. (S)
928. ✅ (Status: schon auf main, `updateBudget()` zeigt „€ pro Person und Nacht“ neben „pro Nacht“ und „pro Person“, `perPersonNight` in `SM.budgetSplit`) [dc-task:2174442189] 🟠 Anzeige „€ pro Person und Nacht“ zusätzlich zu „pro Nacht“ und „pro Person“ (Reisende denken in diesem Wert). (S)
929. ✅ (Status: schon auf main, `updateBudget()` warnt bei Budget 0 und unter 25 € pro Person und Nacht) [dc-task:2612154010] 🟠 Warnung bei unrealistischem Budget (z. B. unter 25 € pro Person und Nacht in einer Großstadt) und bei Budget 0. (S)
930. 🟠 (Status: PR; Wochentage standen schon auf main, neu: Fehlermeldung rot, Abreise-Feld `aria-invalid`) [dc-task:1704178500] Wochentage neben den Daten anzeigen („Di 08.12. → Sa 12.12.“) und bei Abreise vor Anreise rot markieren, statt still zu korrigieren. (S)
931. 🟠 [rejected: ein eigener Zwei-Klick-Kalender ersetzt die nativen Datumsfelder (Tastatur, Screenreader, Handy-Auswahl) und bräuchte ein eigenes Bedienelement samt Tests und Übersetzung; ohne Abhängigkeiten nicht klein zu bauen] [dc-task:4060678793] Ein Datumsbereichs-Feld statt zwei Felder (Kalender mit zwei Klicks). (M)
932. 🟠 (Status: PR; Schalter plus Monatsliste, Airbnb-Link mit `flexible_trip_dates[]`) [dc-task:3679992828] „Flexible Daten“-Schalter („irgendwann im Januar“): Airbnb-Link mit `flexible_trip_dates`. (M)
933. ✅ (Status: bereits auf main; Felder „Kinder“ und „Babys“ gehen als `children`/`infants` in den Link, `guests()` in `web/app.js`) [dc-task:0980288716] Gästeanzahl getrennt von Personenliste: Kinder und Babys zählen auf Airbnb anders (`children`, `infants`). Heute geht jede Person als Erwachsener in den Link. (S)
934. ✅ (Status: bereits auf main; Kästchen `beds` mit Text „Mindestens N Schlafzimmer“ hängt `min_bedrooms` an den Link) [dc-task:0373591174] Hinweis zur Zimmerzahl: „5 Personen brauchen etwa 3 Schlafzimmer“ und `min_bedrooms` an den Link hängen. (S)
935. ✅ (Status: PR; `maxlength` und `autocomplete="off"` standen schon auf main, neu: Vorschläge aus gespeicherten und früheren Gruppen per `datalist`) [dc-task:0855502640] Namensfeld: `maxlength`, `autocomplete="off"`, Vorschläge aus früheren Gruppen. (S)
936. ✅ (Status: bereits auf main; Enter im Namensfeld ruft `addPerson()` in `web/app.js`, Fokus und Markierung liegen auf dem neuen Feld) [dc-task:3615333804] Person per Tastatur hinzufügen: Enter im letzten Namensfeld legt neue Zeile an und setzt den Fokus dorthin. Heute landet der Fokus nirgends. (S)
937. ✅ (Status: bereits auf main; `addPerson()` setzt Fokus auf das neue Namensfeld und markiert den Namen) [dc-task:1928138275] Nach „+ Person hinzufügen“ Fokus auf das neue Namensfeld und Namen markieren. (S)
938. ✅ (Status: bereits auf main; Knopf heißt „Beispiel mit Mitreisenden laden“, danach „Beispiel geladen.“ mit Rückgängig über `offerUndo`) [dc-task:2465689750] Beispiel-Knopf: Text „Beispiel: 2 Party, 2 Chill, 1 Sightseeing“ ist lang. Als „Beispielgruppe laden“ mit Rückgängig. (S)
939. ✅ (Status: bereits auf main; `sm_groups`, `tplSave`/`tpl`/`tplDel` in `web/app.js`: speichern, laden, ersetzen, löschen mit Nachfrage) [dc-task:2505404306] Gruppe als Vorlage speichern („Mädelswochenende“, „Junggesellenabschied“) und wieder laden. (M)
940. ✅ (Status: bereits auf main; „Reisende aus Text einfügen“, `pasteGo` mit `SM.parseGroup` in `web/app.js`, mit Rückgängig) [dc-task:3125315027] Gruppe per Text einfügen: „Lena Party, Mia Party, Jonas Chill“ → Zeilen. Praktisch aus dem WhatsApp-Chat. (M)
941. 🟠 [rejected: Nominatim verbietet Autovervollständigung beim Tippen (Nutzungsrichtlinie), ein anderer Dienst wie Photon bräuchte einen neuen Fremdhost samt CSP und PRIVACY.md-Änderung, das ist ohne Entscheidung der Inhaberin nicht zu bauen. Die Auswahl „Mehrere Orte gefunden. Welcher ist gemeint?“ mit Ort und Land gibt es schon auf main (`showChoices` in `web/app.js`); die Schnellwahl-Städte decken den Start ohne Tippen ab] [dc-task:2750232519] Beim Tippen im Stadtfeld Vorschläge (Name + Land), damit „Paris“ nicht Texas ist. Fehlt als Auswahl, nicht nur als Autovervollständigung (Nr. 93). (S)
942. 🟠 [rejected: Die Seite sperrt Standort bewusst (`Permissions-Policy: geolocation=()` in `web/vercel.json`), und „Aktueller Ort“ müsste die Koordinaten per Rückwärtssuche an Nominatim senden; das ändert Datenschutz (`PRIVACY.md`) und Header und braucht eine Entscheidung der Inhaberin] [dc-task:4060129626] Suchfeld mit „Aktueller Ort“-Knopf (Geolocation) für Reisen in der Nähe. (S)
943. ✅ (Status: bereits auf main; `#cityChips` in `web/app.html`/`web/app.js`, Chips entstehen aus den Zielkacheln) [dc-task:2728667511] 🟠 Beliebte Städte als Schnellwahl-Chips unter dem Feld (Barcelona, Lissabon, Rom, Wien …). Starter ohne Tippen. (S)
944. ✅ (Status: PR; Segmentknöpfe `#radiusSeg` mit Wirkungszeile, `#radius` bleibt verborgen der Wert) [dc-task:4162132800] 🟠 Umkreis-Auswahl als Segment-Knöpfe mit kurzer Wirkung („500 m: alles zu Fuß“) statt `select`. (S)
945. ❌ [rejected: Eine „automatische“ Wahl wurde bewusst entfernt (siehe `autoRadius` in `core.js`): Die Heuristik wich von der App und den Stadtseiten ab, und der Umkreis steckt in Teilen-Links und Wertung; ein stiller Wechsel zwischen 800 m und 2 km macht Ergebnisse und Links unvergleichbar. Die Person wählt selbst (`#radius`, „2 km (mit Bahn)“).] [dc-task:2941246593] Umkreis „automatisch“: nimmt 2 km in Städten mit U-Bahn, 800 m sonst. (M)
946. ✅ (Status: schon auf main; `<details><summary>Weitere Einstellungen</summary>` in `web/app.html` enthält Umkreis, Entfernung zum Zentrum und Fairness, eingeklappt) [dc-task:4197918020] Erweiterte Einstellungen einklappen (Umkreis, Fairness, Entfernung zum Zentrum). Das Formular wirkt sonst überladen. (S)
947. ✅ (Status: schon auf main; der Datenschutz-Hinweis unter dem Formular ist nur noch ein kurzer Absatz mit Link „Datenschutz“, Details stehen auf `/datenschutz`) [dc-task:1481408616] Datenschutz-Absatz unter dem Formular (`hint`) ist ein langer Textblock. Auf zwei Zeilen kürzen, Rest hinter „Mehr erfahren“. (S)
948. ✅ (Status: PR; der Satz steht als Tooltip (`title`) am Teilen-Knopf, `#shareMsg` bleibt bis zum Klick leer) [dc-task:2794910728] Teilen-Text vor dem Klick (langer Satz im `hint`) ist bei jedem Besuch sichtbar. Erst nach Klick oder in einem Tooltip. (S)
949. ✅ (Status: schon auf main; `run()` klappt `#formBody` bei ≤ 900 px nach der Suche ein, `#formToggle` „Wünsche und Einstellungen ändern“) [dc-task:1486255004] Ergebnisse bei Handy: Formular nach der Suche einklappen („Gruppe ändern“), damit die Karten sofort sichtbar sind. (S)
950. ✅ (Status: PR; `renderResults` gleitet die Karten per FLIP an ihren neuen Platz, nicht bei „weniger Bewegung“) [dc-task:0407160504] Beim Ändern einer Person (Name/Typ) die Rangliste animiert umsortieren, damit man sieht, was sich geändert hat. (M)

## C. Ergebnisse und Erklärung 🟠

951. ✅ (Status: bereits auf main; `verdict()` und „/100 · Wort“ in `cardHtml`, `web/scoring.js`) [dc-task:2817377537] Zahl „82“ ohne Skala. „82 / 100“ und ein Wort („sehr gut“, „gut“, „geht so“). (S)
952. ✅ (Status: bereits auf main; `summary()` in `web/scoring.js`) [dc-task:2187241274] Ein-Satz-Fazit pro Viertel, automatisch erzeugt: „Gut für alle, nur Tom (58) vermisst Sehenswürdigkeiten.“ (S)
953. ✅ (Status: bereits auf main; Hinweis „≈ Fast gleichauf mit Platz {n}“ in `cardHtml`, `web/scoring.js`) [dc-task:3005921477] Plätze, die fast gleichauf liegen, kennzeichnen: „Platz 1 und 2 trennt 1 Punkt“. Verhindert falsche Genauigkeit. (S)
954. ✅ (Status: PR; „Bester Kompromiss“, „Beste Wahl für <Typ>“ und „Kürzester Weg zur Bahn“ standen schon auf main, neu: „Ruhigste Nacht“ in `awards` in `web/scoring.js`, nur mit Lärmproxy ≥ 75 und wenig Bars) [dc-task:0615000103] Kleine Auszeichnungen: „Bester Kompromiss“, „Beste Wahl für die Party-Fraktion“, „Ruhigste Nacht“, „Kürzester Weg zur Bahn“. (M)
955. ✅ (Status: bereits auf main; `cardHtml` in `web/scoring.js` erklärt bis zu drei Personen unter 60, die schwächste zuerst) [dc-task:2908246398] Alle Personen mit Wert unter 60 erklären, nicht nur die schwächste (`app.js:359` nimmt nur eine). (S)
956. ✅ (Status: bereits auf main; Chip-Klick in `web/app.js` zeigt „Lena: 82 von 100“ mit Beiträgen je Kategorie, Escape schließt) [dc-task:3355043460] Chips anklicken: Aufschlüsselung „Lena 82 = Bars 40 + Cafés 20 …“. (M)
957. ✅ (Status: schon auf main, web/app.js: sortMode, `sortAreas`) [dc-task:4224484896] 🟠 Sortierung umschaltbar: „fairste Wahl“, „höchster Durchschnitt“, „Beste für [Person]“, „Beste für Budget“. Heute nur eine Sortierung. (S)
958. ✅ (Status: schon auf main, web/app.js: „Mehr“-Knopf) [dc-task:4224484896] 🟠 „Mehr anzeigen“ unter den acht Karten (fest `pickDiverse(…, 8)`); nach Umkreisfilterung bleiben oft weniger als 8. (S)
959. ✅ (Status: schon auf main, `web/scoring.js` `cardHtml`: unterdrückte Nachbarn als Knöpfe „Name (Wert)“, `data-ll` zeigt sie auf der Karte) [dc-task:0827722567] 🟠 „Weitere Viertel in der Nähe“ je Karte: Die von `pickDiverse` unterdrückten Nachbarn sind nicht sichtbar, ihr Verschwinden wirkt wie ein Fehler. (M)
960. ✅ (Status: schon auf main, `web/scoring.js` `TIERS`/`a.tier`: „Preislage … grobe Schätzung aus Lage und Sehenswürdigkeiten, keine echten Preise“) [dc-task:3926587851] 🟠 Preis-Indikator je Viertel ohne echte Daten: Entfernung zum Zentrum und Dichte der Sehenswürdigkeiten ergeben „€ / €€ / €€€“. Grobe Näherung, klar so beschriftet. (M)
961. ✅ (Status: schon auf main, `isSecretTip` in `web/scoring.js`, Badge „Geheimtipp“) [dc-task:3678762658] 🟠 „Geheimtipp“-Markierung: hoher Gruppenwert, aber wenig Sehenswürdigkeiten und weit vom Zentrum (meist billiger, ruhiger). (M)
962. ✅ (Status: schon auf main, `whatIfWithout`) [dc-task:3358031375] 🟠 „Was wäre wenn“: „Ohne Tom wäre Eixample Platz 1“ oder „Wenn Jonas Party wählt, gewinnt Raval“. Zeigt, wo der Kompromiss steckt. (M)
963. ✅ (Status: schon auf main; `mini` in `cardHtml`, `web/scoring.js`: Balken je Kategorie mit Prozentwert für Screenreader) [dc-task:0347151767] 🟠 Wertung pro Kategorie als Mini-Balken je Karte (Party, Chill, Sehenswürdigkeiten, Essen, ÖPNV). Heute nur Zahlen im Text. (S)
964. ✅ (Status: schon auf main; `countsLine` in `cardHtml` zeigt „{n} Bars/Clubs (Ø {m})“ aus `cityStats`) [dc-task:3770872467] 🟠 Absolute Zahlen mit Maßstab: „23 Bars, Stadtdurchschnitt 11“. Heute weiß man nicht, ob 23 viel ist. (S)
965. ✅ (Status: schon auf main; Zeile „Bahn {m} m“ in `cardHtml`, `web/scoring.js`) [dc-task:2955794748] 🟠 Entfernung zur nächsten Bahnstation in Metern anzeigen („Metro 180 m“). Eine Zahl, die Gruppen wirklich nutzen. (S)
966. ✅ (Status: schon auf main, Zeile „{km} km zum Zentrum“ in `cardHtml`, `web/scoring.js`) [dc-task:0386963829] 🟠 Entfernung zum Zentrum/Hauptbahnhof pro Viertel („1,2 km zur Altstadt“). (S)
967. ✅ (Status: schon auf main, „In der Nähe“ in `cardHtml` verlinkt nur auf openstreetmap.org, kein Name an Dritte) [dc-task:4272397895] 🟠 Highlights anklickbar: Link zu OSM oder Google Maps, aber ohne Namen an einen dritten Dienst zu schicken (nur OSM-Link). (S)
968. ✅ (Status: schon auf main, `thinData` und Hinweis „Wenig Daten in OpenStreetMap“ je Viertel in `web/scoring.js`) [dc-task:1512510558] 🟠 Hinweis bei Städten mit wenigen Daten („Nur 40 Orte erfasst, Ergebnis unsicher“). (S)
969. ✅ (Status: schon auf main; `renderHead` in `web/app.js` nennt „OpenStreetMap-Daten, heute geladen / Stand {Datum}“, Stadtsteckbrief in `web/app-extra.js` „Datenstand {day}“) [dc-task:2018818229] 🟠 Datenstand anzeigen („OpenStreetMap-Daten von heute / vom 3.11.“). Wichtig, sobald vorberechnete Städte laufen. (S)
970. ✅ (Status: schon auf main; `a.delta` in `cardHtml`, `web/scoring.js`: Pfeil ▲/▼ mit Zahl je Karte, Platzwechsel gleiten per FLIP in `renderResults`, `web/app.js`) [dc-task:3289906555] 🟠 Beim Neuberechnen nach einer Änderung kurz hervorheben, welche Plätze sich verändert haben (+2, −1). (M)
971. ✅ (Status: schon auf main; `renderHead` in `web/app.js`, Zeile `#resSummary` „Für {n} Personen, {Nächte}, {€} pro Nacht“) [dc-task:1824386533] 🟠 Ergebnis-Kopf: „Für 5 Personen, 4 Nächte, 500 € pro Nacht“ oberhalb der Karten als Bestätigung, was berechnet wurde. (S)
972. ✅ (Status: schon auf main, Link „Auf Karte ansehen“ je Karte in `cardHtml`, `web/scoring.js`, nur OSM) [dc-task:0540849741] 🟠 Link „Karte öffnen“ je Viertel (OSM, Kreis bei diesem Viertel). (S)
973. ✅ (Status: schon auf main, Herz je Karte `data-fav` in `web/scoring.js`, Filter „nur Favoriten“ in `web/app.js`) [dc-task:1196311586] 🟠 „Als Favorit merken“ je Viertel (Herz) und eigener Filter. Gruppen vergleichen oft zwei oder drei Kandidaten. (M)

## D. Karte 🟠🎨

974. ✅ (Status: schon auf main, web/app.html: Kachel-Filter im Dunkelmodus) [dc-task:1854508040] 🎨 Im dunklen Modus bleibt die Karte hell und blendet. Kacheln per CSS-Filter (`invert` + `hue-rotate`) abdunkeln. (S)
975. ✅ (Status: schon auf main, `renderMap` in `web/app.js`: weitere bewertete Viertel als Punkte, nach Wert grün bis rot, bis 150) [dc-task:1664172581] 🟠 Die Kreise zeigen nur die Top 8. Alle gewerteten Viertel zeigen, eingefärbt nach Gruppenwert (Heatmap-Gefühl). (M)
976. ✅ (Status: schon auf main; `renderMap` in `web/app.js`: nummerierte `numpin`-Marker, Name nur als Tooltip beim Überfahren, keine Dauer-Tooltips) [dc-task:1486786685] 🟠 Nummerierte Marker statt Dauer-Tooltips: Bei drei Dauer-Tooltips (`permanent: i < 3`) überlappen sich Namen in dichten Gebieten. (S)
977. ✅ (Status: schon auf main; Kreis-Hover setzt `.hl` auf die Karte (`mark`), Hover und Fokus auf einer Karte hebt den Kreis hervor (`hi`, `web/app.js`)) [dc-task:1703407403] 🟠 Hover auf Karte hebt die Karte in der Liste hervor und umgekehrt (Karte ↔ Liste, ohne Nr. 96 doppelt: dort nur Scrollen). (S)
978. ✅ (Status: schon auf main; `previewMap` in `web/app.js` zeigt die Stadt gleich nach dem Geocoding, vor Overpass) [dc-task:1051901771] 🟠 Beim Laden schon die Stadtkarte zeigen (Geocoding ist nach 2 s fertig, Overpass braucht bis zu 60 s). Wartezeit wirkt kürzer. (S)
979. ✅ (Status: schon auf main, `drawBBox` in `web/app.js` zeichnet den gestrichelten Rahmen, die Legende sagt „Gestrichelt: ausgewertete Fläche“) [dc-task:2331991020] 🟠 Ausschnitt der ausgewerteten Fläche als Rahmen zeichnen („Nur dieser Bereich wurde bewertet“). Zu Nr. 670. (S)
980. ✅ (Status: Schalter schon auf main, `poiToggles` in `web/app.js`; Zähler je Schalter in diesem PR) [dc-task:0312907483] 🟠 Schalter „Bars / Parks / Sehenswürdigkeiten / Bahn anzeigen“ (Nr. 100) mit Zähler. (S)
981. ✅ (Status: schon auf main, `web/app.html`: `role="region"` und `aria-label` mit Hinweis auf die Liste; Pins `keyboard: false`, die Liste mit Fokussprung ist der Tastaturweg) [dc-task:1328549596] ♿ Karte hat kein `aria-label`/`role` und ist per Tastatur nicht nutzbar. Hinweis „Liste unten enthält dieselben Infos“. (S)
982. ✅ (Status: schon auf main, `renderMap` in `web/app.js`: bei Streuung über 12 km passt `fitBounds` auf die Top 3) [dc-task:3269460112] 🟠 Zoom-Standard auf die Top 3 statt auf alle 8, wenn Streuung groß ist. (S)
983. ✅ (Status: schon auf main, `renderMap` in `web/app.js`: gestricheltes Rechteck „Airbnb-Suchausschnitt für Platz 1“ aus dem Wertungsradius) [dc-task:3561232159] 🟠 Kartenkreise zeichnen den Airbnb-Suchausschnitt (Rechteck) mit, damit klar ist, was der Link zeigt. (S)

## E. Wertungslogik 🟢

984. ✅ (Status: schon auf main, Auswahl `#maxcenter` „Entfernung zum Zentrum“ in `web/app.html`, wirkt über `SM.eligibleAreas`) [dc-task:2448524449] 🟢 Zentrumsentfernung als Filter („maximal 3 km vom Zentrum“) für Gruppen, die nicht weit raus wollen. (S)
985. ✅ (Status: PR; Feld „Ankerpunkt“ in den Einstellungen, `annotateAnchor`, zählt zu 20 % in die Wertung) [dc-task:1614330888] 🟢 Zentrum/Bahnhof frei wählbar als Ankerpunkt: Entfernung dorthin wird Teil der Wertung. (M)
986. ✅ (Status: PR; Balken „Ankunft mit Gepäck“ und Gehzeit zum Ankerpunkt auf der Karte, `arrivalScore`, nicht in der Gesamtwertung) [dc-task:2970022114] 🟢 Wertung „Ankunftstag“: Entfernung zum Bahnhof oder Flughafen mit Gepäck, als eigener Mini-Wert. (M)
987. ✅ (Status: PR; Balken „Ruhe (geschätzt)“ für Chill-Typen, „Ruhig“ und Sortierung nach Ruhe) [dc-task:0674116277] 🟢 Ruhe-Wert pro Viertel (Nr. 60 ist der Gedanke, aber dort nur Abzug). Hier: eigener Balken, den Chill-Typen sehen. (M)
988. [rejected: `opening_hours` gehört nicht zu den abgefragten Spalten (`FIELDS` in `shared/core.js`); eine neue Spalte ändert die Zeilenlänge aller vorgeladenen Städtedaten und verlangt, alle Städte neu zu laden. Das braucht einen eigenen Auftrag mit Datenmengen-Prüfung] [dc-task:0967217845] 🟢 Nachtleben bis spät: Bars mit `opening_hours` bis nach 1 Uhr stärker zählen (Nr. 61 nennt es, hier die Anzeige „Spätbars: 12“). (M)
989. ✅ (Status: PR; `beachDistance` in `web/scoring.js`, Zeile „Strand … m (Luftlinie)“ auf der Viertelkarte, nur bis 5 km; die Wertung von „Chillen“ bleibt unverändert, damit sich keine Rangfolge verschiebt) [dc-task:2875355384] 🟢 Strand-Wert getrennt (Entfernung zum nächsten Strand in Metern), statt ihn in „Chillen“ zu mischen. (S)
990. ✅ (Status: PR; `chillSplit` in `web/scoring.js`, Zeile „Parks und Gärten / Cafés“ mit Hinweis „Viele Cafés, aber kein Park im Umkreis“; Wertung unverändert) [dc-task:1560276124] 🟢 Cafés und Parks getrennt zählen: Heute ergibt dichte Innenstadt mit vielen Cafés sofort hohen Chill-Wert, ohne einen Park. (S)
991. [rejected: braucht die Fläche der Park-Polygone (OSM-Geometrie statt Punkte). Das vergrößert die Overpass-Antwort stark und braucht eine eigene Prüfung der Datenmenge, siehe Hinweis bei 985–991] [dc-task:0285064515] 🟢 Grüne Fläche statt Parkanzahl (m² im Umkreis). Nr. 53 sagt „gewichten“, hier die Anzeige „viel Grün“. (M)
992. ✅ (Status: schon auf main, Typ „Shopping“ in `PRESETS`, Kategorie „Einkaufen“) [dc-task:3755657799] 🟢 Typ „Shopping“ (Läden, Einkaufsstraßen, Märkte). (S)
993. ✅ (Status: PR; eigene Kategorie `arts`: Theater, Kino, Kulturzentrum, Musikclub; Typ „Kultur“ gewichtet sie) [dc-task:3938094540] 🟢 Typ „Kultur“ (Theater, Konzert, Kino) getrennt von Sehenswürdigkeiten. (S)
994. 🟢 Typ „Sport“ (Fitness, Laufstrecken, Klettern). (S)
995. 🟢 Typ „Arbeiten“ (Coworking, ruhige Cafés mit WLAN) für Workation. (M)
996. 🟢 Typ „Kinder“ (Spielplätze, Zoo) ist als Familie vorhanden, aber ohne Spielplatz-Zählung. `leisure=playground` hinzufügen. (S)
997. [rejected: braucht neue OSM-Spalten (`wheelchair`, `highway=elevator`, `amenity=bench`) in der Overpass-Abfrage und in allen vorgeladenen Städten; Bänke sind sehr viele Treffer und vergrößern die Antwort stark, braucht eine eigene Prüfung der Datenmenge, siehe Hinweis bei 985–991] [dc-task:0361043574] 🟢 Typ „Barrierefrei“ (Aufzüge, ebene Wege, Bänke). (M)
998. [rejected: `diet:vegan` ist ein Zusatz-Tag an Restaurants und braucht eine neue Spalte in `FIELDS`; das ändert das Format aller vorgeladenen Städte (Zeilen mit alter Spaltenzahl würden verworfen), eigene Prüfung nötig, siehe Hinweis bei 985–991] [dc-task:0141018854] 🟢 Typ „Vegan/vegetarisch“ (`diet:vegan`). (S)
999. ✅ (Status: PR; eigene Kategorie `photo`: Aussichtspunkte und `tourism=artwork`, Typ „Fotospots“; Murals nicht von anderen Kunstwerken getrennt, das bräuchte `artwork_type`) [dc-task:1461739543] 🟢 Typ „Fotospots“ (`tourism=viewpoint`, Murals). (S)
1000. ✅ (Status: bereits auf main; zweiter Typ je Person `type2`, „halb {typ}“ in `web/app.js`, Mittelwert in `weightsOf`, getestet in `tests/viertel.test.js`) [dc-task:3812075415] 🟢 Kombinationen („Party + Foodie“) als Mischtyp, ohne zusätzliche Person. (M)

## F. Technik und Qualität 📦

1001. ✅ (Status: PR; `tests/r16-grenzfaelle.test.js`) [dc-task:0861638890] 📦 Funktionen `weakness`, `pickDiverse`, `categoriesOf` im Test (`tests/core.test.js`): Heute deckt der Test vor allem Plugin-Logik ab. Dazu einige Grenzfälle: 0 Personen, nur negative Gewichte, Viertel ohne Orte. (S)
1002. ✅ 📦 (Status: PR; index.json ist gefüllt, `check:data` schlägt bei weniger als 10 Städten fehl) [dc-task:3531836373] `index.json` war `{}` (`web/data/index.json`): Die Vorab-Daten laufen nicht, jede Stadt dauert bis zu 1 Minute. Die 30 häufigsten Reiseziele vorab laden und im Deploy prüfen, dass `index.json` nicht leer ist. (S)
1003. 📦 [rejected: `app.js` hat inzwischen über 1000 Zeilen und ist DOM-Code mit gemeinsamem Zustand; Geocoding, Overpass und Wertung liegen schon testbar in `web/scoring.js`/`shared/core.js`, ein offener PR (#128) ändert `app.js` gerade, und die Notiz weiter unten sagt, dass eine andere Arbeit die Aufteilung macht. Eine Teilung braucht eine eigene Entscheidung] [dc-task:0199105691] `app.js` ist eine Datei mit 323 Zeilen. In `geo.js` (Geocoding + Overpass), `ui.js`, `share.js` teilen, damit Tests ohne Browser möglich sind. (M)
1004. 📦 Overpass-Abfrage aus `CATEGORIES` erzeugen (Nr. 540), dabei einen Test, der Abfrage und Kategorien abgleicht. (S)
1005. 📦 `compute()` in einen Web Worker verlegen: Bei Großstädten (14 000 Orte × 250 Viertel) bleibt die Seite sonst beim Tippen kurz hängen. (M)
1006. 📦 Räumliches Raster statt jedes-mit-jedem in `scoreAreas`: Faktor 20 schneller (Nr. 146 benennt das Problem, hier die Lösung mit Zellen von `r`). (M)
1007. 📦 Fehlertexte an einer Stelle sammeln und mit Fehlerklasse (Netz, Server, Leer) trennen, statt Regex auf `e.message`. (S)
1008. 📦 Kleine Telemetrie ohne Personenbezug (nur lokal, anzeigbar): Wie lange dauerte die Suche? Hilft, den Server-Wechsel zu beurteilen. (S)
1009. 📦 Ladeanzeige mit Fortschritt je Schritt („Stadt gefunden → Daten laden → Viertel bewerten“) als Schrittanzeige statt einer Textzeile. (S)
1010. 📦 `aria-busy` auf `#results` während der Suche. ♿ (S)

---

## Meine Top 10 daraus

1. [x] **921** Knopf anheften: Heute ist die Hauptaktion auf dem Screenshot nicht sichtbar.
2. **901 + 902** Veraltete Ergebnisse und Verlust bei Fehler beheben (echte Fehler, keine Kür).
3. **1002** `index.json` füllen: Erste Suche von 60 s auf 1 s.
4. [x] **911 + 912 + 913** Link und Speicher vollständig (Umkreis, Auto-Suche, Felder merken).
5. **903** Einheitlicher Radius (Karte = Wertung = Link).
6. [x] **952 + 953** Ein-Satz-Fazit und „fast gleichauf“.
7. **962** „Ohne Tom wäre …“: Das ist der Kern der Gruppenidee, sichtbar gemacht.
8. **974** Dunkle Karte im Dunkelmodus.
9. **904 + 905** Doppelzählungen (Eingänge, Duplikate) entfernen: Wertung wird ehrlicher.
10. **957 + 958** Sortierung und „Mehr anzeigen“.

---

## Umsetzungsstand (Branch `feat/viertel-finder-runde4`, Basis `feat/airbnb-schneller`)

Die Liste wurde gegen den neueren Code geprüft. **Schon vorher da** (nicht neu gebaut): 915, 916, 917, 968, 977, 980, 981.

**Umgesetzt:** 901–914, 918–921, 923–930, 933–940, 943, 946–949, 951–967, 969–976, 978, 979, 982–984, 992 (Einkaufen), 994 (Sport), 996 (Kinder), 1000 (Mischtyp), 1001, 1004, 1006, 1010. Zusätzlich 910 (`form`, `inputmode`, `enterkeyhint`), 972 (OSM-Link), 973 (Favoriten).

**Nicht umgesetzt, mit Grund:**
- 945 (Umkreis „automatisch“): bewusst abgelehnt, Grund bei der Zeile oben.
- 922 (Typ als Chips), 931 (ein Datumsfeld), 932 (flexible Daten), 950 (animierte Umsortierung): reine Optik, bewusst zurückgestellt.
- 941, 942: brauchen einen zusätzlichen Dienst bzw. Standort (Content-Security-Policy und `Permissions-Policy` blockieren das heute).
- 985–991, 993, 995, 997, 998: brauchen neue OSM-Felder oder Daten (Öffnungszeiten, Fläche, Barrierefreiheit, Coworking) und eine eigene Prüfung der Datenmenge.
- 1002: `web/data/index.json` bleibt leer. Vorladen belastet die freiwilligen Overpass-Server (10 Städte, je 30 s Pause) und sollte bewusst von Hand laufen: `node scripts/prefetch-cities.mjs`. Hinweis: Die Abfrage hat jetzt eine Spalte mehr (`shop`).
- 1003 (app.js teilen): In einer anderen Arbeit wird `app.js` gerade in `app-*.js` aufgeteilt. Das hier nicht doppelt tun.
- 1005 (Web Worker): Das Raster in `scoreAreas` (1006) bringt den größten Teil des Gewinns.
- 1007, 1008, 1009: nicht nötig bzw. nicht gewollt (keine Telemetrie).

**Noch nicht auf der echten Seite geprüft 🔍:** Airbnb-Parameter `children`, `infants`, `min_bedrooms` (933, 934); echte Overpass-Antwort für eine Großstadt mit der neuen Abfrage (nur ein kleiner Ort wurde live getestet, Spielplätze und Fitnessstudios vergrößern die Antwort). Alle Browser-Prüfungen liefen mit künstlichen Daten.

**Wertung ändert sich:** Neue Kategorien (Einkaufen, Sport, Kinderorte) und neue Typen (Shopping, Sport). Familie gewichtet Spielplätze mit 1, Chill, Sightseeing, Natur und Kultur bekamen kleine neue Gewichte. Bestehende Ergebnisse verschieben sich leicht.

**Zusammenführen:** Der Zweig `claude/sweet-swirles-20557e` hat `app.js` in `app-*.js` aufgeteilt. Das widerspricht diesem Zweig (dort wird `app.js` gelöscht). Mit `feat/airbnb-schneller` gibt es keinen Konflikt.
