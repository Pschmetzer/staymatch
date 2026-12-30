# Änderungen

Format nach [Keep a Changelog](https://keepachangelog.com/de/1.1.0/). Versionsschema: `x.y.z` wie in `extension/manifest.json` (Plugin). Die Web-App wird laufend ausgeliefert und hat keine eigene Version. Das Datum hinter einer Version ist der Tag, an dem sie im Repo stand; bei „Unveröffentlicht“ der Stand des Abschnitts. Aus dieser Datei entsteht `web/feed.xml` (`node scripts/build-feed.mjs`).

## [Unveröffentlicht] - 2026-12-30

### Fehler behoben
- Viertel-Finder: Die Suche zeigt wieder Viertel (ein doppelt deklarierter Name hatte die Seite lahmgelegt), und nach frisch geladenen Daten erscheint nicht mehr „Fehler: geo is not defined“.
- Plugin: Das Kennenlern-Kästchen beim ersten Panel erscheint nicht mehr doppelt.
- Plugin: Der Reisetyp „Locals“ aus dem Viertel-Finder kommt jetzt im Plugin an.
- Methodik: Das Vorschaubild beim Teilen wird wieder gefunden, und die Mindestzahl an Orten je Viertel stimmt.
- Datenschutz: Die Webseite nennt jetzt auch die Vorschaubilder im Popup, die Freundes-Datei, den Partner-Geschmack und die KI-Funktionen wie PRIVACY.md.

## [Unveröffentlicht] - 2026-12-29

### Frist auch im Wunsch-Link (IDEEN 792)
- Viertel-Finder: Die Entscheidungs-Frist steht jetzt auch im Wunsch-Link; wer ihn öffnet, sieht den Countdown.

## [Unveröffentlicht] - 2026-12-26

### Kaffee richtig erkannt (R7-665)
- Plugin: „Keine Kaffeemaschine“ zählt nicht mehr als Kaffeemaschine.
### Passendes in der Nähe (R4-920)
- Viertel-Finder: „In der Nähe“ nennt Restaurants und Clubs, wenn jemand sie klar will, und keine Kategorie, die niemand will.
### Zeitraum ändern (R4-906)
- Viertel-Finder: Ein anderer Zeitraum wertet die Viertel neu, wenn sich dadurch die Gewichte ändern.

### Offline-Karte und Stadtseiten (IDEEN 327, 335, 336)
- Viertel-Finder: „Offline-Karte speichern“ lädt das Viertel als SVG-Datei mit Stationen, Sehenswürdigkeiten und Lokalen (ohne Straßen).
- Stadtseiten: neue Rangliste „Beste Viertel für Gruppen“.
- Stadtseiten: jede Rangliste lässt sich als Text mit Link teilen.

### Wünsche und Reise-Hinweise (R7-581 bis R7-590)
- Plugin: Hinweis, wenn die Reise in die Schulferien deines Bundeslandes fällt (Bundesland in den Optionen wählen).
- Plugin: Bei Familien und ab 5 Nächten zählt die Waschmaschine von selbst als Wunsch.
- Viertel-Finder: Spielplätze mit Café daneben heben die Wertung in der Kategorie „Kinder“; Stadtseiten neu erzeugt.
- Plugin: Das Profil „Allein“ prüft zusätzlich sichere Gegend laut Bewertungen, Station in der Nähe und Antwortzeit.
- Plugin: Bei Schlüsselbox und frühem Sonnenuntergang Hinweis, Box und Eingang vorher zu fotografieren.
- Plugin: „Dein 9-Uhr-Termin zu Hause ist dort …“ und Hinweis auf eine Zeitumstellung im Reisezeitraum.
## [Unveröffentlicht] - 2026-12-26

### Barrierefreiheit (R7-746)
- Neue Seite „Erklärung zur Barrierefreiheit“ (DE und EN): was geprüft ist, was fehlt und wie du Barrieren meldest.
## [Unveröffentlicht] - 2026-12-26

### Startseite: Vergleich und Workation-Beispiel
- Der Vergleich „Nur Airbnb“ und „Mit StayMatch“ ist eine kurze Tabelle.
- Die Karte „Workation“ zeigt, wie die WLAN-Warnung des Plugins aussieht.
## [Unveröffentlicht] - 2026-12-26

### Unterkunft, Kosten und Ankunft (IDEEN 286–295)
- Viertel-Finder: Richtwerte für Bier, Essen und Hotel je Stadt mit Preis-Index; Rechner „Wohnung oder Hotel?“.
- Viertel-Finder: Regeln für Ferienwohnungen und Touristensteuer je Stadt, auf Wunsch in Budget und Airbnb-Link eingerechnet.
- Viertel-Finder: Last-Minute-Modus (Sofortbuchung); Landezeit des Flugs, bei später Ankunft Self-Check-in im Airbnb-Link.
- Plugin: Vergleicht die Ankunft mit dem Check-in des Inserats; warnt bei auffällig billigen Inseraten ohne Bewertungen.


### Viertel-Finder: weitere Portale, Haustiere, Filter, Schritte am Handy (IDEEN 122, 124, 130, 133)
- Jede Viertelkarte verlinkt auch auf Booking.com und Vrbo, bei kleinem Budget zusätzlich auf Hostelworld.
- Neues Feld „Haustiere“, das in die Airbnb-Suche übernommen wird.
- Neue Filter „Nur Viertel mit Strand“ und „Nur Viertel mit U-Bahn“.
- Am Handy führt das Formular in drei Schritten durch.

### Wartezeit, Tippfehler, Stadt kurz erklärt, Alter der Preise (IDEEN 846, 848–852, 862)
- Viertel-Finder: Ist der OpenStreetMap-Server belegt, steht die erwartete Wartezeit in der Ladeanzeige.
- Viertel-Finder: Bei Tippfehlern in vorab geladenen Städten fragt er „Meintest du …?“.
- Viertel-Finder: „… kurz erklärt“ zeigt Aufbau der Stadt, Ausgeh-Zeiten im Land und die Aussprache der Viertelnamen.
- Plugin: Jede Karte im Such-Panel zeigt, wann der Preis gelesen wurde; ab 30 Minuten mit Warnung.
- Plugin: Der leere Tab „Gefällt mir“ erklärt, wo man 👍 setzt.

### Plugin: Hinweis auf neue Version, Abstand zu Airbnb
- Das von Hand geladene Plugin sieht beim Öffnen des Popups höchstens einmal pro Woche auf staymatch.pro nach einer neueren Version und zeigt „Neue Version“. Abschaltbar; aus dem Chrome Web Store installiert fragt es nicht.
- „Nicht mit Airbnb verbunden“ steht jetzt auch im Panel und im Popup.

### Plugin: Endpreis, neue Hinweise, Rückblick; Pressekit (R5-176 bis R5-182)
- Plugin: Die Suchseite lädt wieder. Ein doppelt vergebener Name hatte das ganze Such-Panel lahmgelegt.
- Plugin: Den Endpreis inklusive Gebühren von der Unterkunftsseite merkt sich StayMatch und zeigt ihn in der Suche, sonst „Endpreis auf Detailseite prüfen“.
- Plugin: Neue Hinweise aus Bewertungen zu Straße, Nachtclub, spätem Check-in und Parkplatz, in sieben Sprachen.
- Plugin: Nach der Reise fragt das Popup „Stimmte der Passt-Wert?“. Die Antwort bleibt lokal und zählt für deinen Geschmack.
- Website: Pressekit (deutsch und englisch) und eigene Vorschaubilder je Stadt.

## [Unveröffentlicht] - 2026-12-26

### Auto, Lärm und Anreise (R7-622 bis R7-630)
- Viertel-Finder: Hinweis zum Leitungswasser je Land; der Sonntags-Hinweis richtet sich jetzt nach dem Land.
- Viertel-Finder: Haken „Umweltzone und ZTL für Autofahrer“ zeigt Zonen aus OpenStreetMap und nennt betroffene Viertel.
- Viertel-Finder: neue Kategorie „Auto“ (Autobahn-Auffahrt, Parkhäuser), dazu Hinweise auf Kirchenglocken und Flugschneisen. Bei vorab geladenen Städten erst nach dem nächsten Datenabruf.
- Plugin: Mit Wunsch „Parkplatz“ wird die Tagesgebühr auf den Reisepreis gerechnet; eine Garage zählt mehr als ein Straßenparkplatz.

### Viertel-Finder: Google Maps, Quellenangabe, Ortssuche (IDEEN 121, 166, 167)
- Jede Viertel-Karte hat einen Link „Google Maps ↗“.
- Bildkarte, kopierter Text und Druckansicht nennen „© OpenStreetMap-Mitwirkende (ODbL)“.
- Die Ortssuche fragt höchstens einmal pro Sekunde an und merkt sich Treffer, solange die Seite offen ist.

### Viertel-Finder: Gruppe und Wertung (IDEEN 634 bis 643)
- Mitreisende können „vielleicht dabei“ sein (zählen halb) oder ein Paar (ein Profil, zwei Gäste).
- Bars und Clubs zählen bei Reisen unter der Woche weniger.
- Cafés und unbenannte Betriebe zählen nur halb; Badestellen und Strandbäder zählen als Strand.
- Leere Bezirkspunkte weichen ihren Vierteln, Verwaltungsgrenzen ergänzen fehlende Viertel. Werte und Reihenfolge einiger Viertel ändern sich.

### Ankunft, Reisezeit und Städtewahl (IDEEN 266, 277–285)
- Viertel-Finder, neuer Abschnitt „Ankunft & Sicherheit“: Notrufnummern, Apotheken und Krankenhäuser, Heimweg über beleuchtete Straßen (laut OpenStreetMap, ohne Sicherheitsgarantie), Flughafen-Transfer für die Gruppe, Schließfächer, Kalender-Datei (.ics).
- Plugin-Optionen: Preis-Kalender je Suchort aus den eigenen Suchen und günstigster beobachteter Zeitraum für eine Zahl von Nächten.
- Städtevergleich: Budget und geschätzte Kosten pro Person je Stadt, zwei oder drei Städte direkt nebeneinander. Die Kostenwerte sind grobe, ungeprüfte Richtwerte.
## [Unveröffentlicht] - 2026-12-26

## [Unveröffentlicht] - 2026-12-26

### Qualität, Monatsvergleich, Screenshot (IDEEN 441, 449, 451)
- Viertel-Finder: Bars, Clubs und Restaurants mit Website oder Öffnungszeiten zählen mehr als Einträge ohne Angaben (bei Vorab-Städten erst nach dem nächsten Abruf).
- Plugin: vergleicht den Anreisemonat der Suche mit anderen Monaten, aus den eigenen Preisbeobachtungen.
- Startseite: echter Screenshot des Viertel-Finders, als Beispiel gekennzeichnet.

### Barrierefreiheit und Haustiere im Plugin (R7-601 bis R7-610)
- Neue Wünsche „Erdgeschoss“ und „Assistenzhund“ (mit Link zur Airbnb-Richtlinie, ohne Haustier-Warnungen).
- Einfache Sprache und eine lesefreundliche Schrift als Schalter; die Textgröße gilt jetzt auch für die Plaketten.
- „Top 3 vorlesen“ nennt den Preis und nutzt nur Stimmen auf dem Gerät.
- Die Haustiergebühr erscheint im Endpreis; verneinte Rollstuhl-Bewertungen gelten nicht mehr als Beleg.

### Viertel-Finder: Zusatzangaben, Typ-Wechsel, Saison (I-75 bis I-85)
- Viertelkarte: vegane und vegetarische Lokale, rollstuhlgerechte Orte sowie rauchfreie und Raucher-Bars, soweit in OpenStreetMap eingetragen.
- Unter dem Ergebnis steht, wessen Wechsel des Reisetyps Platz 1 ändern würde.
- Außerhalb der Badesaison zählen Strände und Strandbars in der Wertung weniger.
- Die Gewichte je Reisetyp stehen in `shared/weights.json`.

### Unterkunftsseite: Lage, Wege, Ausstattung und Bewertungen (IDEEN 406, 408, 410 bis 415)
- Plugin: Die Zahl am Symbol zeigt die guten Treffer der offenen Suchseite. Das Such-Panel lädt wieder.
- Plugin: „Keine Partys“ ist nur noch ein Hinweis (gilt bei Airbnb überall); vor Ruhezeiten wird eine Party-Gruppe gewarnt.
- Plugin: Fehlen gewünschte Klimaanlage, WLAN oder Küche in der Ausstattung, steht das da. Neuer Wunsch „Küche“.
- Plugin: Eigene Stichwort-Zeile aus Bewertungen von Gruppen und Freunden, auf Wunsch eine Zusammenfassung mit Chromes KI auf dem Gerät.
- Plugin: Lage im Viertel, Weg zur Partymeile, Gehminuten zum wichtigsten Ort je Person und zu euren eigenen Orten.
- Viertel-Finder: Eigene Orte lassen sich per Name hinzufügen.

### Plugin: Notiz auf der Unterkunftsseite (IDEEN 351, 353)
- Getippter Text bleibt stehen, wenn das Panel neu gebaut wird; ein 👍 danach überschreibt die Notiz nicht mehr mit dem alten Stand.
- Suchseite: auch die Plaketten-Texte der Karten werden gemerkt und nicht bei jeder Änderung neu gelesen.

### Viertel-Finder: Top 3 weitergeben (IDEEN 674 bis 677, 679 bis 683)
- Viertel mit wenig Daten, die sonst fehlen, lassen sich mit einem Haken dazuholen.
- Die drei besten Viertel: auf einer Airbnb-Karte, in drei Tabs oder als fertiger Text für den Gruppenchat.
- Die Karte geht in den Vollbildmodus.
- Auf dem Handy öffnet Teilen das Menü des Systems; dazu gibt es den Teilen-Link als QR-Code.
- Der Teilen-Link bringt das Ergebnis mit (Top 8 mit Werten), Empfänger sehen es sofort.

## [Unveröffentlicht] - 2026-12-26

### Reisemodus, Blick in die Straße (IDEEN 498, 500, 501, 504, 505)
- Viertel-Finder: Reisemodus „Barrierefrei“, „Digital Nomad“, „Mit Kindern“ oder „Mit Hund“ zählt auf Knopfdruck die passenden Orte rund um die besten Viertel. Die Rangfolge bleibt.
- Plugin: Auf der Unterkunftsseite führen Links zu Street View und Mapillary an die (ungefähre) Lage.
- Plugin: Das Panel auf den Suchseiten lädt wieder.

### „ab“-Preise und Stadt-Speicher (IDEEN 356, 361)
- Bei Mehrfach-Angeboten („3 Wohnungen verfügbar“) steht der Preis mit „ab“ davor und zählt nicht mehr als sicher im Budget.
- Der Viertel-Finder speichert Stadtdaten nach OpenStreetMap-ID: dieselbe Stadt wird nicht mehr doppelt geladen.

### Popup: Bilanz und größere Knöpfe
- Popup: Eine Zeile zeigt, wie viele Unterkünfte du angesehen hast, wie viele 👍 haben und den Durchschnittspreis je Nacht.
- Popup: Die Knöpfe der Fußleiste haben größere Klickflächen.

### Presse, Footer, Budget-Hinweis (IDEEN 696 bis 703)
- Neue Presse-Seite mit Logo, Screenshots und Kurztext (Deutsch und Englisch).
- Die Startseite zeigt im Footer Version und Datum des letzten Updates.
- „Viertel finden“ setzt den Cursor direkt ins Stadtfeld.
- Plugin: Liegen die Top-Treffer über Budget, sagt das Panel das offen. Das Such-Panel lädt wieder.
- Screenreader lesen die Emoji vor Typen und „Gebucht“ nicht mehr vor.

## [Unveröffentlicht] - 2026-12-26

### Vor Ort: Neues im Viertel-Finder
- Sprach-Spickzettel für die Gruppe sowie Trinkgeld- und Benimm-Regeln je Land.
- Vorausgefüllte Suchlinks für Konzerte, Festivals, Märkte und Fußballspiele im Reisezeitraum.
- Rund um ein Viertel: Happy Hour, Karaoke/Escape/Bowling, Wellness, Stadien, Kochkurse, Boote (aus OpenStreetMap, erst nach Klick).
- „Nachts heim“: erkennbare Nachtlinien an den Haltestellen rund um ein Viertel.

### Badge und Fotos-Check
- Optionen → Toolbar-Symbol: statt der Treffer der letzten Suche kann die Zahl der 👍 dieser Reise stehen.
- Die Unterkunftsseite weist darauf hin, wenn in den beschrifteten Fotos kein Badezimmer oder Schlafzimmer vorkommt (ungeprüft an echten Airbnb-Seiten).

### Gruppen: Abstimmen, Quiz, Aufteilen
- Viertel-Finder: Abstimmung über Viertel mit Daumen, Rangliste oder 10 Punkten; die Stimmen reisen im Link mit.
- Neue Seite `/wahl`: mehrere Airbnb-Links sammeln, abstimmen und kommentieren, ohne Konto und ohne Server.
- „5 Fragen statt Typ wählen“ und ein Gruppen-Profil als Balken.
- Wenn kein Viertel allen gut passt: Vorschlag für zwei Unterkünfte nah beieinander (Split-Stay); bei gegensätzlichen Wünschen: Hälfte der Nächte hier, Hälfte dort.

### Shortlist, Highlights in der Nähe, Orte ohne Viertel
- Plugin: „Link mit Top 5“ kopiert einen Link auf staymatch.pro/shortlist; die Liste steht nur im Link, ohne Server.
- Plugin: Je Unterkunft die Entfernung zu Bar, Park/Strand und Sehenswürdigkeit des Viertels.
- Plugin: Die Unterkunftsseite wird gelesen, sobald sie geladen ist (spätestens nach 10 Sekunden).
- Viertel-Finder: Kleine Orte ohne eingetragene Viertel werden als Raster aus 1-km-Feldern verglichen.
- Startseite: Der Theme-Knopf schaltet Hell, Dunkel und System.

### Etappen, Stammwohnung und Geschmack im Plugin (R7-641, R7-642, R7-645, R7-649, R7-650)
- Budget-Topf über mehrere Etappen: Was du früher gespart hast, erhöht das Budget der nächsten Etappe (Popup).
- Direkt aufeinanderfolgende gebuchte Etappen werden geprüft: Check-out, geschätzte Fahrzeit und Check-in (Popup und Etappen-Text).
- Stammwohnung festlegen: Sie steht oben, sonst sagt das Suchpanel, dass sie heute nicht dabei ist.
- Gelernte Geschmacks-Schlüsse lassen sich im Popup einzeln streichen.
- Der Silvester-Hinweis nennt auch den Mindestaufenthalt.

### Kalender zur Termin-Umfrage (IDEEN 484)
- Reiseplaner: Ein Monatskalender zeigt je Nacht, wie viele können; der beste Zeitraum ist umrandet.

### Zwischenspeicher vor Overpass (IDEEN 438)
- Viertel-Finder: Die Orte kommen zuerst aus einem Zwischenspeicher von staymatch.pro. Dieselbe Stadt muss dann nicht jeder Browser neu bei Overpass holen. Antwortet er nicht, fragt die App wie bisher die öffentlichen Server.

### Popup: Einträge pflegen, Vorstellungs-Entwurf (IDEEN 726, 727, 730, 732, 733)
- Plugin: Auf der Unterkunftsseite gibt es einen Entwurf für die Vorstellung beim Gastgeber, zum Anpassen und Kopieren. Gesendet wird nichts.
- Plugin: Im Popup lässt sich ein einzelner Eintrag löschen (mit Rückgängig) und seine Notiz bearbeiten.
- Plugin: Der Preisverlauf steht als kleine Linie am Eintrag, „Was ist gespeichert?“ nennt den belegten Speicher.

### Plugin: Panel, Plaketten und Unterkunftsseite (IDEEN 706–709, 711–713, 724, 725)
- Ein Klick auf die Plakette zeigt die Begründung direkt an der Karte; die Top 3 tragen #1 bis #3.
- Panel: gleiche Farben wie die Plaketten, die geltende Reise mit „ignorieren“, Hinweis „außerhalb der bewerteten Viertel“.
- Unterkunftsseite: Stichworte springen zur passenden Bewertung, Fragen an den Gastgeber zum Kopieren.
- Optional öffnen Links auf Airbnb im gleichen Tab; das Symbol ist nur auf Airbnb-Seiten farbig.

### Eigene Werte (R7-160)
- Viertel-Finder: Sobald eigene Werte gelten, sind Mischtyp und Anteil als „überschrieben“ gekennzeichnet.

### Plugin: Links im Popup mit Reisedaten
- Wer im Popup oder in der Seitenleiste eine Unterkunft aus der letzten Suche öffnet, landet dort mit Datum und Gästen; der Preis pro Nacht wird wieder erkannt.

### Stadt-Patenschaften (R7-733)
- Jede Stadtseite lädt ein, die Daten der Stadt ehrenamtlich zu prüfen. Wer das übernimmt, steht mit Namen auf der Seite.

### Plugin: unpassende Karten auf einen Blick (IDEEN 536, 539, 541)
- Karten mit zu wenig Betten, unter 4,5 Sternen, über Budget oder mit unpassendem Zimmer werden ausgegraut; die Plakette bleibt voll sichtbar.
- Die Plakette nennt den Grund, etwa „59 · zu teuer“, auch auf Touch-Geräten.

### Viertel-Finder: Änderungen im Gruppen-Link, Lücken in OpenStreetMap (IDEEN 834, 835)
- Ein geöffneter Gruppen-Link nennt, was sich seit dem letzten Stand geändert hat („Tom: Chill → Party“).
- „Fehlt hier was?“ an jeder Viertel-Karte öffnet den OpenStreetMap-Editor an dieser Stelle.

### Viertel-Finder: Satz-Suche, Überraschung, Gruppe und Freunde (IDEEN 316, 318 bis 323, 325)
- „In einem Satz sagen“: „Finde uns was in Lissabon für Juni“ füllt Stadt, Zeitraum und Gruppe aus (sprechbar mit der Diktiertaste der Tastatur).
- „Wir wissen noch nicht wohin“: Stimmung und Budget wählen, die App schlägt eine Stadt vor.
- Tippspiel: Freunde tippen per Link, welches Viertel gewinnt.
- Abzeichen und „Reise-DNA“, nur im Browser gerechnet.
- Freunde-Profile merken und wieder zur Gruppe holen.
- „Ich war hier“: Viertel bewerten und Freunden per Link empfehlen.
- Kurzvideo der Top-3-Viertel für den Gruppenchat.

### Plugin: Merken per Rechtsklick und mehr auf der Unterkunftsseite (IDEEN 714–723)
- Rechtsklick auf einen Airbnb-Unterkunftslink: „Mit StayMatch merken“ (neue Berechtigung „contextMenus“, ohne Installationswarnung).
- Unterkunftsseite: Passt-Wert auch ohne vorherige Suche, Gesamtpreis pro Person aus der Buchungsbox, „Gespeichert ✓“ nach der Notiz.
- Panel und Plaketten sind im Windows-Hochkontrast sichtbar; das Panel ist als ergänzender Bereich ausgezeichnet.
- Die Erweiterung verlinkt auf staymatch.pro.

### Viertel-Finder: Personen und Wunschviertel (IDEEN 672, 673)
- Die Personen auf jeder Viertel-Karte stehen nach Zufriedenheit sortiert, die unzufriedenste zuerst, mit dem Emoji ihres Typs.
- „Warum nicht …?“ unter der Ergebnisliste: ein Wunschviertel eingeben und Platz, Wert je Person, Orte und den Grund sehen, warum es nicht oben steht.

### Viertel-Finder: rund um die Suche (IDEEN 666, 668, 669)
- Am Handy bleibt die Zusammenfassung nach der Suche unter dem Kopf sichtbar.
- Wird die Suche im Hintergrund-Tab fertig, steht „✓ Ergebnis da“ im Tab-Titel.
- Auf Wunsch eine Browser-Benachrichtigung nach langen Suchen.
- Die Kategorie „Chillen“ heißt jetzt wie der Typ „Chill“.

### Viertel-Finder: Foto und Kurzbeschreibung je Viertel
- „Foto & Kurzinfo“ bei jedem Viertel: ein Bild aus Wikimedia Commons (über Wikidata) mit Urheber und Lizenz und der Anfang des Wikipedia-Artikels mit Link, erst nach Klick geladen.

### Viertel-Finder: Bedienung (IDEEN 654 bis 663)
- Nach dem Neuladen steht das letzte Ergebnis wieder da, ohne neue Abfrage.
- Typ je Person als Emoji-Knöpfe statt Auswahlliste; doppelte Namen werden nummeriert.
- Zeitraum-Schnellwahl (Wochenende, 3, 5, 7 Nächte) und zuletzt gesuchte Städte als Chips.
- Budget mit Tausendertrennzeichen und Währungszeichen.

### Viertel-Finder: Anreise im CO₂-Vergleich (IDEEN 506)
- Sortierung „Locals-Tipp“: Viertel mit wenigen Sehenswürdigkeiten, abseits des Zentrums und trotzdem gut versorgt (Schätzung, IDEEN 507).
- Unter den Ergebnissen: Abfahrtsort eingeben und Zug, Fernbus, Auto und Flug vergleichen (grob geschätzt aus der Luftlinie, Faktoren des Umweltbundesamts 2024).

### Rund um die Reise (IDEEN 246, 257–265)
- Viertel-Finder: Countdown, Ticket-Suchlinks, Regenplan, Sonnenuntergang, Aussichtspunkte und Fotospots unter den Ergebnissen.
- Auf Knopfdruck: Strände, Tagesausflüge, Fahrrad- und Roller-Verleih, Supermärkte mit Einkaufsliste.
- Nahverkehrs-Rechner: Preise eintragen, die günstigste Ticket-Kombination sehen.

### Viertel-Finder: Nach der Reise (IDEEN 306, 307)
- Reise-Erinnerungen: Stadt, Viertel, Zeitraum, Bewertung und Notiz speichern und als Bild mit bis zu 4 Fotos herunterladen. Alles bleibt im Browser.
- Reisejahr: aus den Erinnerungen Reisen, Städte, Nächte, Art der Viertel („Du warst 4× in Party-Vierteln“) und das bestbewertete Viertel, zum Kopieren.

## [Unveröffentlicht] - 2026-12-26

### Website: Zähler, „Was ist neu“, Barrierefreiheit
- Die Startseite nennt, wie viele Städte und Viertel bewertet sind.
- Neue Seite staymatch.pro/neu mit allen Änderungen.
- Die Abschnitts-Links der Startseite stehen in einer eigenen Zeile, damit Design-Knopf und „Plugin holen“ nicht mehr rechts aus dem Fenster ragen.

### Lage, WLAN und Gruppenspiele (IDEEN 296, 298, 302, 304, 305)
- Unterkunftsseite: Hinweis, wenn die Beschreibung eine Hauptstraße, eine Bar oder ein Restaurant darunter oder das Ausgehviertel nennt, und das im Inserat genannte WLAN-Tempo.
- Viertel-Finder: Steckbrief auf jeder Viertel-Karte, Glücksrad für unentschlossene Gruppen und Viertel-Bingo für die Reise.

### Viertel-Finder: Quellen, Rückmeldung, Tastatur und Speicher (I-134 bis I-149)
- „Datenquellen und Grenzen“ erklärt in einem Fenster, woher die Daten kommen und was StayMatch nicht weiß.
- „Passt nicht?“ an jeder Viertelkarte: „zu viel“ oder „zu wenig“ ändert die Gewichte, mit Rückgängig.
- Besser lesbare Farben (helles Grün, Fehlermeldungen im Dunkeln, Druck); weniger Bewegung, wenn du das eingestellt hast.
- Plugin: Alt+Shift+P springt ins Panel und zurück.
- Live geladene Städte liegen komprimiert in IndexedDB; es passen deutlich mehr hinein.

### Städtevergleich mit Reisemonat (I-495)
- /vergleich und /en/compare: Mit gewähltem Reisemonat stehen nur Städte in der Liste, in denen es dann weder heiß noch kalt ist (grobe Richtwerte); die ausgeblendeten werden genannt.

### Viertel-Finder: vor Ort nachsehen, weitere Interessen (IDEEN 766 bis 773 und 784)
- Neu unter „Vor Ort nachsehen“: Craft-Beer, Weinbars und Weinläden, Kaffee: Cafés mit Schwerpunkt Kaffee, Street-Art, Architektur und Denkmalschutz, Vintage und Second Hand, Plattenläden und Buchläden, Brettspiel- und Spielecafés, Anteil der Radwege

### Viertel-Finder: vor Ort nachsehen (IDEEN 774 bis 783)
- Auf Wunsch zeigt jede Viertel-Karte per Knopf, was OpenStreetMap rund herum kennt: Bäder, halal und koscher, glutenfrei, Gotteshäuser, Bänke, Apotheken und Treppen, Ampeln mit Tonsignal, Trinkwasser, Toiletten, Bäume und Parks, Waschsalons. Nur Anzeige, keine Wertung.

### Viertel-Finder: Mitreisende (IDEEN 584, 586)
- Ein leeres Namensfeld wird zu „Person 3“ (mit der jeweiligen Nummer).
- Höchstens 30 Personen, wie im Teilen-Link: Danach ist „+ Person hinzufügen“ gesperrt.

### Tastatur, dunkle Seiten, Typ „Locals“
- Plugin: Alt+Shift+J springt in die Top-Liste; dort blättern J/K, L ist 👍 und D ist 👎.
- Plugin: Im Modus „automatisch“ wird das Panel auch auf einer dunklen Seite dunkel.
- Viertel-Finder: Party und Nachteule zählen Bars und Clubs bis 1,5 km, Chill zählt Parks bis 400 m.
- Viertel-Finder: Auch live geladene Städte werten Bars höher, die bis 2 Uhr offen sind.
- Viertel-Finder: Neuer Typ „Locals“; viel Sehenswertes bei wenig Alltagsläden zieht Punkte ab.

### Viertel-Finder: Reiseplanung (IDEEN 817 bis 825)
- Personen oder ganze Typen ein- und ausschalten („Wer fährt mit?“), ohne neu zu suchen.
- Je Person „Ab wann schläfst du?“; daraus ergibt sich, wie sehr Lärm zählt.
- „Wie reist ihr an?“: Parkhäuser und Park and Ride oder die Nähe zum Bahnhof zählen mit.
- Auf Knopfdruck: kommende Viertel, häufigste Küchen und eine günstigere Stadt mit ähnlichen Vierteln.
- Gemochte Viertel (♥) führen in der nächsten Stadt zu einem passenden Vorschlag.
- Ankunftsplan für die Gruppe und ein Gruppenname aus dem Typ-Mix.

### Lage im Viertel (R8-A9)
- Plugin: Panel und Unterkunftsseite nennen eine bekannte Sehenswürdigkeit des Viertels; die Unterkunftsseite zeigt auch den Abstand zum Viertelzentrum. Dafür nach dem Update im Viertel-Finder einmal neu suchen.

### Einstellungen auf mehreren Geräten (R8-A8)
- Plugin: In den Optionen lässt sich einschalten, dass Anzeige-Einstellungen über das Chrome-Konto abgeglichen werden (Standard aus). Verlauf, Notizen und Reise bleiben auf dem Gerät.

### Viertel-Finder: Reisezeit, Vorschläge, Grenzen, Heatmap
- „Reisezeit prüfen“: Wetter und Feiertage für den Zeitraum (erst nach Klick), dazu ein Hinweis auf große jährliche Ereignisse.
- Vorschläge beim Tippen der Stadt, wenn keine vorab geladene Stadt passt.
- „Grenze zeigen“ je Viertel: Fläche aus OpenStreetMap statt Kreis.
- Die Heatmap kann eine einzelne Person zeigen.

### Währung, Gebühren-Schalter und LGBTQ+-Orte (IDEEN 74, 112, 113)
- Viertel-Finder: Währung neben dem Budget wählbar; sie gilt auch in der Airbnb-Suche und im Plugin.
- Viertel-Finder: Schalter „Gebühren abziehen“ senkt den Preisfilter der Airbnb-Suche um 15 %.
- Viertel-Finder: Je Viertel stehen Orte, die in OpenStreetMap als LGBTQ+-freundlich eingetragen sind (bei vorab geladenen Städten erst nach der nächsten Datenauffrischung).

### Betten aus strukturierten Daten, Ruhe-Schätzung (R8-A28, R8-B7)
- Plugin: Fehlen Betten, Räume oder Ausstattung im sichtbaren Seitentext, liest es sie aus den strukturierten Daten der Seite.
- Viertel-Finder: Die Ruhe-Schätzung zählt Bars und Clubs bis 300 m eigens mit.

### Viertel in Lissabon, Budapest und Amsterdam
- Lissabon: kleine alte Gemeinden wie São Nicolau oder Mártires zählen nicht mehr als eigene Viertel.
- Budapest: Wohnsiedlungen (lakótelep) zählen nicht mehr als Viertel.
- Amsterdam: Gebäudenamen wie Verdi oder Gershwin zählen nicht mehr als Viertel.

### Website: Info-Seiten und Daten-Transparenz (R7-736, R7-737, R7-739 bis R7-741, B10)
- Neu (Deutsch und Englisch): Erweiterungen im Vergleich, Arbeitsblatt Fairness, beste Reisezeit je Stadt, Airbnb-Begriffe, Checkliste vor der Buchung.
- Stadtseiten nennen Quelle, Abrufdatum und entfernte Dubletten und verlinken die Reisezeit.

### Viertel-Finder: Handy, Vergleich, Wünsche (R6-315 bis R6-324)
- Am Handy bleibt die Suchleiste unten sichtbar, auch über der Tastatur; Haken und Aufklapper lassen sich leichter antippen.
- Städtevergleich: zwei Städte direkt gegeneinander, mit Zahl guter Viertel und Spanne in der Gruppe.
- Der Vergleich nennt Abstand zur Bahn und zum Zentrum sowie die Preislage und bleibt beim Umsortieren offen.
- Wunsch „Ruhig“: Bars und Clubs zählen weniger. Wunsch „Luxus“: Budget-Passung statt „Geheimtipp“.
- Balken und Netzdiagramm zeigen den Anteil am Spitzenwert der Stadt; den Fairness-Regler gibt es nur mit Mitreisenden.

### Reiseplaner für die Gruppe (IDEEN 237–241, 243–245)
- Neue Seite staymatch.pro/planen: Termin-Umfrage, Zimmerverteilung, Miete nach Zimmergröße oder per Zimmer-Auktion.
- Kostenliste mit Ausgleich und CSV im Splitwise-Format, Budget je Person mit passender Airbnb-Suche.
- Anreise aus verschiedenen Städten mit fairen Treffpunkten, Aufgabenliste und Packliste.
- Alles bleibt im Browser; geteilt wird der Plan als Link, ohne Server.

### Plugin: „Unsere Top 3“ als Bild (IDEEN 404, 405)
- Auf der Druckseite der Top 3 gibt es „Als Bild speichern“ (und „Bild teilen“, wo der Browser das kann): Viertel, Preis pro Kopf und Punkte als PNG für den Gruppenchat.
- Das Bild entsteht auf deinem Gerät, ohne Fotos und Links. „ohne Preise“ aus dem Popup gilt auch hier.

### Viertel-Finder: Stadtgröße, Unterkünfte, Stabilität (I-644 bis I-646, I-648 bis I-652)
- Die Mindestzahl an Orten je Viertel richtet sich nach der Größe der Stadt (5 bis 20 statt fest 10).
- Hinweis, wenn laut OpenStreetMap im Umkreis keine Ferienwohnung, Pension oder Hostel liegt, und Hotel-Sterne als grober Preis-Hinweis (beides erst bei live geladenen Städten bzw. nach dem nächsten Vorab-Abruf).
- „Knapp“, wenn der Rang bei etwas kleinerem oder größerem Umkreis stark springt.
- Steile Viertel zählen mit dem Wunsch „Wenig Treppen“ weniger (Höhendaten für die 18 Vorab-Städte).
- Baustellen zählen beim Lärm mit (ab dem nächsten Vorab-Abruf).
- Plakette „Alle ≥ 60“, wenn in der Gruppe niemand darunter liegt.
- Mit Plugin und auf Wunsch: „Mal was Neues“ wertet früher angesehene Viertel ab.

### Plugin: Rabatt, Schlafplatz, Storno, Nachschau, Saison (R7-501 bis R7-503, R7-514 bis R7-520)
- Last-Minute- und Frühbucher-Rabatt steht schon auf der Suchkarte, mit den Daten, für die er gilt.
- Für Gruppen: Preis je echtem Schlafplatz auf jeder Karte (Schlafsofa zählt halb). Der Sternpreis rechnet mit Bayes-Sternen.
- Die Storno-Abwägung nennt die Frist; die Warnung vor gemischten Gesamt- und Nachtpreisen steht offen im Panel.
- „Morgen nochmal erinnern“ auf der Unterkunftsseite (optionale Rechte wie bei der Storno-Erinnerung).
- Der Wunsch „sauber“ beachtet Airbnbs Teilnote Sauberkeit auch in der Suche.
- Im Winter und Sommer zitiert die Unterkunftsseite Bewertungen aus deinem Reisemonat zu Kälte oder Hitze.

### Viertel-Finder und Plugin: kleine Fehler (IDEEN 590 bis 594)
- Viertel-Finder: Werden nicht alle Viertel gezeigt, nennt die Statuszeile die Zahl („Top 8 von 251“).
- Viertel-Finder: Unter „In der Nähe“ stehen Sehenswürdigkeiten zuerst, Cafés ohne Wikidata-Eintrag hinter Parks und Stränden.
- Viertel-Finder: Die Ortssuche fragt die Sprache so ab wie die vorab geladenen Städte.
- Plugin: Nach dem Abreisetag wird die gespeicherte Reise gelöscht, auch ohne neuen Besuch der Website.
### Erklärungen, Seitenleiste, von Hand merken (R7-701 bis R7-707, R7-710, R7-711)
- Viertel-Finder: Bei „Daten dünn“ steht eine Anleitung, wie man Bars und Parks in OpenStreetMap einträgt; geschlossene Orte lassen sich als öffentlicher OSM-Hinweis melden.
- Viertel-Finder: Dank an die OSM-Mitwirkenden, Hinweis auf StreetComplete und eine Meldung vor der Suche, wenn du offline bist.
- Datums- und Zahlenformat folgen der Browsersprache; mit US- oder britischem Englisch stehen Entfernungen in Meilen.
- Plugin: Begriffe wie „Bayes-Sterne“ oder „Fairness-Wertung“ werden an Ort und Stelle erklärt; jeder Wunsch und jede Begründung nennt die Quelle.
- Plugin: Beim ersten Panel erklären drei kurze Hinweise Punkte, Chips und Merken.
- Plugin: Das Panel lässt sich in der Chrome-Seitenleiste zeigen (neue Berechtigung „sidePanel“).
- Plugin: „Hier merken“ speichert eine Unterkunft von jeder Seite mit selbst eingetragenem Preis (neue Berechtigung „activeTab“).
- Zum Selbstbauen: Lesezeichen für Safari und Handy sowie ein Userscript.
- Viertel-Finder: Liegt ein Montag in eurer Reise, steht dabei, wie viele Museen dann zu haben.

## [Unveröffentlicht] - 2026-12-26

### Viertel-Finder: Gruppe, Reisen und Viertel-Karten (IDEEN 102, 105 bis 107, 109, 111)
- Jede Viertel-Karte zeigt ein Netzdiagramm (Barszene, Chillen, Sightseeing, Essen, ÖPNV) und die Highlights nach Kategorie mit Links zu OpenStreetMap und Google Maps.
- Mitreisende bekommen auf Wunsch ein Emoji als Avatar und lassen sich per Ziehen oder Pfeiltasten sortieren.
- „Meine Reisen“: bis zu 10 Reisen im Browser speichern und wieder laden.
- Budget-Schieberegler unter dem Budget-Feld.

### Viertel-Finder: Studierende, Familien, lange Reisen (R7-722 bis R7-725)
- Backpacker: ein paar Punkte extra für Sehenswürdigkeiten ohne Eintritt und eine Hochschule im Umkreis.
- Familien: Wasserspielplätze zählen bei Anreise von Juni bis August mehr.
- Ab 10 Nächten zählen auch Supermärkte.
- Eintritt, Hochschulen und Wasserspielplätze wirken erst, wenn die Städtedaten neu geladen sind (bei Live-Abfragen sofort).

### Plugin: deine Daten (R7-726, R7-728)
- „Was ist gespeichert?“ zeigt auch Notizen, Reisedaten, Wünsche und Einstellungen in Klartext.
- „diese reise“ löschen lässt Preisverlauf und Besuchsstand anderer Reisen stehen.

### Unterkunftsseite, Sterne und Gruppen-Abstimmung (IDEEN 178–182, 187–189)
- Plugin: Knopf im Popup blendet das Panel auf der Seite wieder ein.
- Plugin: Ein-Klick-Etiketten „Balkon“, „Pool“, „zu weit weg“ und 1–5 Sterne je Unterkunft.
- Gruppen-Abstimmung: Link aus dem Plugin auf staymatch.pro/abstimmung, jede Person stimmt ab, ohne Server.
- Plugin: Ausstattungs-Zeile, Antwortrate und „Gastgeber seit“; in wie vielen Bewertungen ein Mangel steht.
- Plugin: Neuere Bewertungen zählen mehr. Behoben: „Mai 2026“ im Kopf einer Bewertung verneinte die nächste Zeile.

### Viertel-Wertung genauer
- Kleine Orte: Eine einzelne Bar gibt nicht mehr volle Punkte, jede Kategorie hat eine absolute Schwelle.
- Mischtyp mit wählbarem Anteil (z. B. 60 % Party, 40 % Sightseeing).
- In Barcelona, Málaga und Palma zählen Strände stärker. Sehenswürdigkeiten mit Wikidata-Eintrag zählen etwas mehr.
- Vorbereitet für die nächste Datenauffrischung: Parks nach Fläche, Lärm durch Hauptstraßen und Gleise, lange geöffnete Bars, Bekanntheit nach Wikidata-Sitelinks.

### Übersetzen und Lesehilfen auf dem Gerät (R7-681, R7-684 bis R7-690)
- Plugin: Bewertungen, Hausregeln und der Kopiertext lassen sich auf Klick übersetzen.
- Plugin: auf Klick Hausregeln als Felder, Fragen an die Beschreibung mit Zitat, Foto-Check, Bildbeschreibungen der Top 3 und widersprüchliche Bewertungen. Nichts davon ändert die Punkte.
- Viertel-Finder: „Interessen in eigenen Worten“ nutzt Chromes KI, wenn der Browser sie anbietet, sonst wie bisher die Wortliste.

### Spiele auf der Suchseite (R7-651 bis R7-653)
- Plugin: „Preise raten“ deckt die Seite ab, du tippst Nachtpreise und siehst die Abweichung.
- Plugin: Im „Duell“ wählst du zwischen je zwei Unterkünften; daraus schlägt StayMatch Gewichte für Preis, Sterne und Lage vor.
- Plugin: Nach der Blindverkostung zählt das Popup, wie oft du dich mit Fotos umentschieden hast.

### Vor Ort: Anlass, Alter, Plan und Tipps (I-247 bis I-256)
- Anlass-Vorlagen (Junggesellenabschied, Geburtstag, Firmen-Offsite, Familien- und Pärchenurlaub); beim Offsite Rollen statt Typen.
- Feld „Großeltern (65+)“ und Hinweise je Viertel für Gruppen mit Kindern oder Großeltern.
- „Vor Ort planen“: Aktivitäten je Tag, Route zu Fuß, offene Bars heute Abend, Restaurants für die Gruppe, Clubs, freier Museumseintritt, soweit in OpenStreetMap eingetragen.
- Nach der Reise fragt der Viertel-Finder nach Sternen; sie fließen leicht und abschaltbar in die nächste Wertung ein.

### Viertel in Barcelona, Paris und Budapest (R8-D1, D3, D7)
- Barcelona zeigt die Teilviertel des Eixample statt eines Bezirkseintrags daneben.
- Paris schlägt Quartiers vor, keine Arrondissements mehr.
- Budapest ohne „Buda“ und „Pest“ als Viertel und ohne Außenbezirke über 6 km vom Zentrum.
- Gespeicherte Favoriten zu einem entfallenen Eintrag erscheinen dort nicht mehr.

### Sicherheit und Betrugswarnung (R7-546, R7-548 bis R7-553)
- Plugin: Kamera und Lärmsensor stehen sichtbar im Panel, mit Party-Typ in der Gruppe als Warnung.
- Plugin: Warnung bei neuem Konto mit vielen Inseraten auch, wenn Airbnb die Dauer in Monaten nennt.
- Plugin: neues Inserat bei erfahrenem, gut bewertetem Gastgeber heißt „neu, Gastgeber erfahren“.
- Plugin: „am Strand“ oder „5 Min. zur Metro“ im Titel wird gegen Strände und Stationen aus dem Viertel-Finder geprüft.
- Plugin: Sicherheit aus Bewertungen als eigene Zeile, getrennt nach Lage und Wohnung.
- Plugin: Betrugswarnungen verlinken die Schritte bei Verdacht in der eigenen Sprache.
- Plugin: die Unterkunftsseite sagt, wenn der Viertelwert nahe einer Grenze unscharf ist.

### Plugin: Preisalarm, Gruppen-Stimmen, Overlay-Schalter, Selbsttest (IDEEN 190–201)
- Unterkunftsseite: eigener Abschnitt mit den Bewertungen von Gruppenreisen; vorsichtiger Hinweis bei vielen 5 Sternen aus einem Monat oder kurzen Allerweltstexten.
- Preisalarm für gemerkte Unterkünfte beim erneuten Öffnen; Meldung nur nach Opt-in.
- Optionen: Overlay und Punkte an/aus, Selbsttest-Seite mit lokaler Fehlerliste.
- Firefox-Paket aus derselben Codebasis (`scripts/build-firefox.sh`), noch nicht in Firefox getestet.

### Viertel-Finder: mehr über jedes Viertel (R7-712 bis R7-720)
- Zeilen zu Sonntagsöffnung, Restaurants nach 22 Uhr, Discountern, Fußgängerzonen und Plätzen; der Markt nennt den Öffnungstag an euren Tagen. Bei vorab geladenen Städten erscheinen die meisten erst nach dem nächsten Datenabruf.
- Mit importierten eigenen Orten lässt sich nach „Nah an deinen Orten“ sortieren.

### Zusammen suchen (R7-542, R7-556)
- Plugin: Zwei Freunde können getrennt suchen und ihre Ergebnisse zusammenlegen. „Suchergebnisse als Datei“ im Popup, „Import“ beim anderen; mitgerankt wird nur bei gleichen Reisedaten und in derselben Gegend.
- Plugin: „neu eingestellt?“ erscheint auch, wenn das Hauptbild einem früher gesehenen, schlecht bewerteten Inserat gleicht.

### Startseite: Aufnahmen, Hilfe-Seite, weniger Wiederholungen
- Kurzes stummes Video des Plugins und Bilder zu den Installationsschritten.
- Der Download-Knopf nennt Version und Größe; darunter steht, wie man neue Versionen auf GitHub abonniert.
- FAQ auf 8 Fragen gekürzt, der Rest steht auf der neuen Hilfe-Seite.

### Bewertungs-Analyse (R7-524, R7-526, R7-528 bis R7-530, R7-532)
- Plugin: Der Stichwort-Trend („früher oft gelobt, zuletzt selten“) sortiert nach dem Datum der Bewertungen und erscheint jetzt; 5 Sterne mit genannten Mängeln werden als Höflichkeits-Bewertung gezählt.
- Mehr Formulierungen zu Bett, Warmwasser und nächtlichem Lärm; Schimmel und Geruch wiegen schwerer. Eine Datumszeile wie „Mai 2026“ verneint die folgende Textzeile nicht mehr.

### Preise auf der Suchseite (R7-505, R7-506, R7-508, R7-513)
- Plugin: Preisrahmen der Seite und der Hinweis auf fehlende Gebühren („Gesamtpreis“ aus) stehen sichtbar im Panel-Kopf.
- Plugin: Nach einer Suche mit Anreise ±1 Tag vergleicht das Panel die mittleren Nachtpreise.
- Plugin: Die Putzlisten-Warnung erscheint erst, wenn die Reinigungsgebühr mindestens 10 % des Reisepreises ausmacht.

### Gruppen und Paare (R7-565, R7-569, R7-572)
- Plugin: Neuer Schalter „zwei Paare“ bei vier Personen; Mindestalter und Besucherverbot warnen Party-Gruppen; Dachterrasse zählt als Aussicht.

### Ruhe, Saison und Lage im Plugin (R7-631 bis R7-633, R7-637, R7-639)
- Die Unterkunftsseite nennt Ruhe-Indizien aus der Beschreibung (Zimmer zum Hof, Schallschutz); „Ohrstöpsel nötig“ in Bewertungen widerspricht jetzt dem Wunsch „ruhig“.
- Bei sehr langen Tagen schlägt das Suchpanel den Wunsch „Verdunkelung“ vor.
- Warnung bzw. Hinweis, wenn zur Reisezeit Klimaanlage oder Heizung wichtig wäre und nicht angegeben ist (Richtwerte für bekannte Städte).
- Die Dachgeschoss-Warnung liest auch die Beschreibung; der Ski-Chip erscheint nur im Winter oder in Bergregionen.

### Unterkunftsseite und Empfehlung (R7-671, R7-672, R7-679)
- Plugin: Warnung, wenn der Gastgeber keine deiner Browser-Sprachen spricht.
- Plugin: Der Hinweis „antwortet erst innerhalb eines Tages“ erscheint auch, wenn die Anreise heute ist.
- Plugin: „Empfehlung stabil/knapp“ prüft die ganze Top 3 (vorher nur Platz 1) und berücksichtigt aktive Filter.

### Preisverlauf und Kernversprechen (R7-753)
- Plugin: Unter „Mehr zu dieser Seite“ steht der Preisverlauf der Stadt aus deinen eigenen Suchen (Suchtag, Median je Nacht, Anreise). Alles bleibt lokal.
- README und Startseite versprechen: Das Ranking bleibt kostenlos, ohne Werbung und ohne bezahlte Platzierung.

### Plugin: Haustiere, Rauchen, Registriernummer (R7-611 bis R7-616)
- Höchstzahl an Tieren laut Hausregeln wird mit deiner Angabe verglichen.
- Allergie-Hinweis erkennt auch „Gastgeber hat Hund/Katze“.
- „Nicht eingezäunt“ gilt nicht mehr als eingezäunter Garten; mit Hund gibt es dann einen Hinweis zum Nachfragen.
- „Rauchen erlaubt“ ist jetzt eine Warnung (außer du rauchst); Verbote wie „No smoking allowed“ lösen sie nicht mehr aus.
- Warnung, wenn in einer Stadt mit Registrierpflicht (z. B. Paris, Barcelona, Berlin, Rom) im gelesenen Text keine Nummer steht.

### Gebucht, Vorkasse, Partner-Geschmack, Familien (R7-562, R7-563, R7-574 bis R7-579)
- Plugin: Ist die Anreise schon gebucht, rankt das Panel nicht mehr und zeigt die Reise; „Trotzdem weiter suchen“ hebt das auf.
- Der Vorkasse-Text teilt auf Wunsch nach Nächten je Person und nennt den nächsten Freitag als Zahltag.
- Popup: JSON-Export des Partners laden, gemeinsamer Geschmack und „Wo ihr auseinanderliegt“.
- Warnung bei Pool ohne Zaun und Balkon ohne Gitter mit Kindern; „Baby an Bord“ zeigt, was fehlt; bei „eigenes Bett“ teilen sich zwei Kinder ein Doppelbett.

### Arbeiten und Urlaub (R7-593, R7-596 bis R7-599)
- Plugin: Souterrain wird als „wenig Tageslicht“ erkannt; neuer Wunsch „Rechnung“ bei gewerblichen Gastgebern; jedes Wunsch-Profil hat eigenen Geschmack; Hinweis auf Steckertyp und Spannung in einigen Reiseländern.
- Viertel-Finder: Karte nennt öffentliche Bibliotheken im Umkreis (nur mit passenden Daten).

### KI auf dem Gerät (R7-691 bis R7-698)
- Plugin: auf Klick Pro und Contra im Vergleich, Gründe als Satz, Beschreibung in 3 Stichpunkten, Schlagworte aus der Notiz und eigene Warnwörter. Läuft mit Chromes eingebauter KI; ein Modell wird erst nach Zustimmung geladen.
- Alles aus dem Modell trägt 🤖 und ändert Punkte nur, wenn der Schalter in den Optionen an ist. Ohne KI sagen die Panels „auf diesem Gerät nicht verfügbar“.

### Plugin: Notizvorlagen, „nur neue“, Grenzlage (R8-A20, A23, A24)
- Auf der Unterkunftsseite hängen Vorlagen-Knöpfe eine Zeile an die Notiz an.
- Neuer Filter „nur neue“ blendet schon angesehene Unterkünfte aus.
- Liegt eine Unterkunft zwischen zwei Vierteln, stehen beide mit ihrem Wert da.

### Bewertungs-Signale und Plaketten (R7-521, R7-534 bis R7-538, R7-540)
- Plugin: „3 Gäste kamen wieder“ zählt Gäste; die Kritik-Quote steht direkt unter den Sternen.
- Plugin: Meldet eine neuere Bewertung Renovierung oder neue Matratzen, gelten ältere Warnungen dazu als evtl. überholt.
- Plugin: Der Gästemix wird mit deiner Gruppe verglichen; bei vollständig geladenen Bewertungen auch Bewertungen pro Monat und lange Pausen.
- Plugin: Kurze Texte in nur einer Sprache verstärken den Hinweis auf auffällige Bewertungen; verlorene Plaketten werden mit Datum gemeldet.

### Datenqualität und Datenschutz (R8-D12 bis R8-E4)
- Viertel-Finder: Rom ohne Vororte über 6 km, Amsterdam ohne unbenannte Gärten, namenlose Spielplatz-Teilflächen zählen nur einmal. Dadurch ändern sich Wertungen und Stadtseiten.
- Viertelkarten zeigen neben dem Namen die deutsche oder englische Schreibweise, wenn OpenStreetMap eine liefert (bisher nur bei live geladenen Orten).
- „Teilen“ schreibt den Link nicht mehr in die Adresszeile; die Markdown-Tabelle maskiert Namen.
- Website: CSP ohne 'unsafe-inline' auch für Stile.

### Startseite (R7-395, R7-397, R7-399)
- Unter „Wie wir rechnen“ steht die Formel in Klartext, der Code-Link zeigt auf die Unterkunfts-Wertung.
- „Für wen?“ nennt jetzt auch Familien.
- Neben dem GitHub-Link steht das Datum des letzten Commits.

### Kompakt-Tabelle und Maßstabsleiste
- Viertel-Finder: Auf schmalen Bildschirmen scrollt die Kompakt-Tabelle jetzt in sich, statt die ganze Seite zu verbreitern. Die Maßstabsleiste der Karte folgt wieder dem gewählten Design.

### Bewertungshinweise sprachunabhängig (R7-112)
- Plugin: Hinweise aus Bewertungen werden als Kennung gespeichert und folgen beim Anzeigen der eingestellten Sprache, auch früher gespeicherte.

### Geändert (R7-170)
- Viertel-Finder: Beim Laden aus OpenStreetMap steht statt einer geschätzten Restzeit die empfangene Datenmenge (davor die verstrichene Zeit).

### Neues Erscheinungsbild (R7-299 bis R7-301)
- Eigene Markenfarbe Violett statt Rot, ein Logo (Kreis mit Haus) in Website, Viertel-Finder und Plugin; neues Vorschaubild.

### Geändert (R7-147, R7-153)
- Viertel-Finder: „Nie“ und „lieber nicht“ gelten ab einer festen Anzahl im Umkreis (bei 800 m: Bars 15, Clubs 5, sonst 30) statt relativ zur lautesten Ecke der Stadt; die Zahl steht im ⚙️-Feld. Dadurch fallen meist deutlich mehr Viertel weg.
- Viertel-Finder: Eine neu eingetragene Stadt wird beim Neuladen nicht mehr von `?c=` überschrieben.

### Website (R7-356, R7-363)
- Das Favicon hat in dunklen Tab-Leisten einen hellen Rand.
- Stadtseiten, Viertel-Finder und Datenschutzseiten nennen die Markeninhaber von Airbnb und Chrome.

### Behoben (R7-219)
- Viertel-Finder, Vergleich: Fällt beim Anhaken das älteste Viertel heraus, wird das jetzt angesagt und über der Tabelle angezeigt.

### Geändert (R7-79, R7-80, R7-84)
- Plugin: Die gesammelten Suchseiten liegen im Sitzungsspeicher und verschwinden beim Schließen des Browsers.
- Plugin: Likes aus dem alten Speicherformat werden beim Update umgezogen, nicht erst beim Öffnen des Popups.
- Plugin: Aus dem Viertel-Finder werden nur bekannte Wünsche und Typen übernommen.

### Behoben (R7-56)
- Plugin: „Filter zurücksetzen“ erscheint auch, wenn nur Dealbreaker alle Unterkünfte ausschließen, und hebt sie mit auf.

### Plugin-Datenschutz (R7-97, R7-99)
- Die Plakette an den Karten nennt beim Überfahren und für den Screenreader nur noch Passt-Wert und Preis. Gründe und Warnungen stehen im Panel.
- Erweiterungsseiten laden keine eingebetteten Objekte mehr (`object-src 'none'`).

### Behoben (R6-486)
- Startseite: Die Städtevorschläge in der Schnellsuche nennen jetzt alle 18 vorab geladenen Städte statt 10.

### Plugin-Parser (R6-92 bis R6-101)
- Ort ohne „in der Nähe von“ und ohne Gastgebernamen; Höchstzahl an Gästen zählt in der Betten-Wertung; Studios haben 0 Schlafzimmer; Gäste-Favorit in weiteren Sprachen; Plaketten nicht mehr aus Titeln; Bilder nur vom Airbnb-Bild-Server.
- Karten-Selektoren mit Ersatz; die Fehlerdiagnose nennt, welche Felder gelesen wurden; die Unterkunftsseite nennt nicht lesbare Abschnitte.

### Geändert (R6-11 bis R6-20)
- Plugin-Panel: Fotos direkt auf der Karte durchblättern (Pfeile, Punkte, Wischen, Pfeiltasten; höchstens 6).
- Plugin: Bei „nur Luxus“ lassen sich Unterkünfte ohne Befund zuschalten; „Nicht als Luxus erkennbar“ und ein Hinweis, wenn der Wunsch nichts erkennt.
- Plugin: Hotel, Boutique-Hotel und Aparthotel auf der Karte; Sterne im Titel auch als Wort, „5*“ oder ⭐ (4 Sterne zählen nur schwach).

### Geändert (R6-203 bis R6-212)
- Viertel-Finder: Ab 10 Personen zählt für die Fairness das Mittel der zwei unzufriedensten; „Ohne X wäre“ lässt auch das Veto von X weg; Typ-Auszeichnungen nur für Personen, die den Typ noch haben.
- Viertel-Finder und Stadtseiten: ÖPNV zählt nach dem Weg zur nächsten Station (voll bis 300 m, null ab 1200 m) statt nach der Anzahl.
- Viertel-Finder: Favoriten gelten je Stadt statt je Schreibweise; Stadtnamen wie „constructor“ stören nicht mehr.
- Viertel-Finder, Teilen-Link: enthält die gemerkten Viertel, ist gepackt und damit deutlich kürzer; überlange Links werden abgewiesen.

### Hinzugefügt (R5-158 bis R5-165)
- Viertel-Finder: Typen Romantik, Nachteule, Frühaufsteher und Backpacker; Gewicht pro Person (×2/×3); Fairness-Streifen; Gegenspieler-Paar mit dem Viertel, das beide am wenigsten ärgert.
- Viertel-Finder, Karte: Punkt-Check für jede Stelle und Kompromiss-Heatmap.
- Viertel-Finder, je Viertel: Nachtruhe, Heimweg und Alltagsorte für Alleinreisende, stufenfreie Station, Hunde und Spielplätze (soweit die Daten sie kennen).
- Viertel-Finder: GeoJSON/KML, Druckansicht, Kompakt-Tabelle, Reise-Steckbrief, Städtevorschläge und Tastaturkürzel.

### Plugin-Parser (R6-102 bis R6-111)
- Fehlerbericht nennt Domain und Seitensprache; eine leere Suche zeigt „Keine Treffer“ statt eines Fehlers; die Reiter Entdeckungen und Services werden nicht mehr gelesen; Luxe-Seiten (`/luxury/listing/…`) werden erkannt.
- Preise „zzgl. Gebühren/Steuern“ gelten nicht als „im Budget“; Ausstattung unter „Nicht verfügbar“ zählt nicht; die Stornofrist wird in Tage vor Anreise umgerechnet, mit Warnung unter 7 verbleibenden Tagen.

### Geändert (R6-142 bis R6-151)
- Plugin-Popup: Auswahlmenü mit Bestätigungsknopf für CSV, JSON und Löschen statt Browser-Dialogen.
- Plugin: CSV mit Dezimalkomma auf Deutsch; Titel ohne Airbnb-Zusatz; Import übernimmt nur bekannte Felder; abgebrochener Dateidialog bleibt still.
- Plugin: Eine in der Web-App entfernte Reise verschwindet auch aus dem Plugin.
- Plugin: elf weitere Airbnb-Domains (u. a. Japan, Südkorea, Türkei, Ungarn, Rumänien). Chrome fragt beim Update nach den neuen Zugriffsrechten.

### Hinzugefügt (R5-166 bis R5-175)
- Stadtseiten: Häufige Fragen (mit `FAQPage`- und `WebApplication`-JSON-LD) und `llms.txt`.
- Viertel-Finder: zeigt, welche fremden Server gerade angefragt werden.
- Plugin: Airbnb-Karten nach Passt-Wert sortieren oder Unpassende ausblenden; Budget bei Währungswechsel mit festen Kursen umrechnen; „Neu seit letzter Suche“ und „Preis gesunken“ an der Karte; Entfernung zur Kartenmitte; Mini-Leiste, Ausschlussgründe, „Zweite Chance“ und Dealbreaker im Panel.
- Plugin: Tastenkürzel zusätzlich unter chrome://extensions/shortcuts frei belegbar; Alt+Shift+Buchstabe bleibt (R5-124).
- Popup: Vergleich zweier Merkzettel-Einträge mit Lageskizze; „Seite prüfen“ mit Zählern über Tage.

### Geändert
- Plugin, Panel: Fokus, Scrollstand und getipptes Budget überstehen den Neuaufbau; Chips bewerten ohne erneutes Lesen der Seite. Ein geschlossenes Panel kommt mit Alt+Shift+M zurück, Esc klappt es ein, der eingeklappte Zustand bleibt auch auf der Unterkunftsseite. Unter 520 px sitzt es als Blatt am unteren Rand. Die Top 3 zeigt ungeeignete Unterkünfte nur noch hinten mit „nicht empfohlen“; die Kopier-Meldung wird vorgelesen (R6-41 bis R6-48, R6-50, R6-51).
- Plugin, Wunsch „Luxus“: Stufe statt Ja/Nein, Preise nahe am Budget werten am besten, „Luxe“/„Plus“-Plaketten und Ausstattung geöffneter Unterkünfte zählen, mehr Stichwörter, weniger Fehltreffer (R6-1 bis R6-10).
- Viertel-Finder, Bedienung: Endbeschriftungen an Fairness- und Wunsch-Reglern, der Teilen-Hinweis steht sichtbar statt im `title`, nach der Suche liegt der Fokus auf der Zusammenfassung, die Kartenfilter starten mit den Kategorien der Gruppe und die Karte klebt auf hohen, breiten Fenstern oben (R5-65 bis R5-74).
- Viertel-Finder und Stadtseiten: „stört mich“ (negative Gewichte) zählt nur im Umkreis von 200 m statt im ganzen Viertelumkreis (R5-55, 150 m ließ in Madrid das lauteste Viertel für Chill gewinnen); die Preislage (€ bis €€€) berücksichtigt einen groben Städteindex (`PRICE_INDEX` in `shared/core.js`, R5-57). `fast_food` zählt schon nur zu einem Drittel (R5-56).
- Viertel-Finder und Stadtseiten: Viertel unter zwei Namen („Eixample“ und „Dreta de l'Eixample“) zählen nur einmal; ein Viertel mit Ort-Tag (z. B. Sehenswürdigkeit) zählt auch als Ort (R5-49).
- Viertel-Finder: Knopf „Alle lokalen Daten löschen“ (löscht alles unter `sm_`, mit Rückfrage; R5-13). Teilen-Link mit Option „Nur Initialen teilen“ (A. B. statt Klarname, ohne Stimmen; R5-14). Die für das Plugin gespeicherte Reise (`sm_trip`) wird nach dem Abreisetag gelöscht (R5-15).
- Plugin: Optionen → „Verlauf automatisch löschen nach: nie / 6 / 12 Monaten“ (ab dem letzten Besuch, Standard „nie“; 👍-Unterkünfte und gebuchte bleiben). Der Hintergrunddienst räumt beim Start auf. `PRIVACY.md` angepasst (R5-16).
- Viertel-Finder: Die Karte lädt die OpenStreetMap-Kacheln erst nach Klick auf „Kartenbild von OpenStreetMap laden“; vorher geht keine Anfrage (und keine IP-Adresse) an `tile.openstreetmap.org`. Datenschutztexte angepasst (R5-11).

### Hinzugefügt (Runden 8 bis 10)
- Viertel-Finder: Bei großen Städten (ab 200 000 Viertel × Orte) rechnet ein Web Worker (`score-worker.js`) die Wertung der Viertel, die Seite bleibt beim Tippen bedienbar; ohne Worker oder bei einem Fehler rechnet sie wie bisher im Hauptthread. Neuer Test gleicht die Overpass-Abfrage mit `CATEGORIES` ab.
- Viertel-Finder: neuer Typ „Fotospots“ mit eigener Kategorie (Aussichtspunkte und Kunstwerke im Freien, `tourism=viewpoint` und `tourism=artwork`; Aussichtspunkte zählen weiter auch bei Sightseeing). Die Overpass-Abfrage hat einen Wert mehr (`artwork`, Städte neu vorladen); „Murals“ werden nicht von anderen Kunstwerken getrennt.
- Viertel-Finder, Viertelkarte: Parks/Gärten und Cafés getrennt gezählt (mit Hinweis, wenn es viele Cafés, aber keinen Park gibt) und die Entfernung zum nächsten Strand in Metern; die Wertung bleibt unverändert.
- Viertel-Finder: Kultur ist eine eigene Kategorie (Theater, Kinos, Kulturzentren, Musikclubs) und nicht mehr in „Sightseeing“ enthalten. Der Typ „Kultur“ gewichtet sie mit 1 und Sehenswürdigkeiten mit 0,6; die Overpass-Abfrage hat vier Werte mehr (Städte neu vorladen). Alte Wunsch-Links mit acht Reglern gelten weiter.
- Viertel-Finder: optionaler „Ankerpunkt“ (z. B. Hauptbahnhof oder Flughafen, wird in der gesuchten Stadt gesucht); die Nähe zu ihm zählt zu 20 % in die Wertung, auf der Karte stehen Entfernung, Gehzeit mit Gepäck und ein Balken „Ankunft mit Gepäck“ (geht nicht in die Wertung ein). Ruhe-Balken „Ruhe (geschätzt)“ für Chill-Typen, „Ruhig“ und bei Sortierung nach Ruhe.
- Viertel-Finder, Karte: Zähler an jedem Orte-Schalter (Orte in den gezeigten Vierteln).
- Viertel-Finder: Auszeichnung „Ruhigste Nacht“ für das Viertel mit dem besten Lärmproxy, nur wenn es dort wirklich wenig Nachtleben gibt.
- Viertel-Finder: Kurzbeschreibung je Reisetyp unter dem Auswahlfeld und ein Gewichte-Fenster („Gewichte“, −10 bis +10 je Kategorie, dieselben Werte wie die Regler); der Chrome-Plugin-Tipp erscheint nicht mehr in der Wartezeit, sondern erst nach den Ergebnissen.
- Viertel-Finder: Story-Bild (9:16) der Gruppen-Abstimmung für Instagram, mit Vierteln und Stimmenzahl, ohne Namen und Reisedaten.
- Plugin, Suchseite: Umschalter „Top 5 zeigen“ / „Nur Top 3“ im Panel (Einstellung `topN`); Gruppen-Hinweis „Zufriedenheit im Viertel“ mit dem Wert je Mitreisendem (Brücke übernimmt `scores` je Viertel, Export ohne Namen lässt sie weg).
- Viertel-Finder: Ein Teilen-Link überschreibt die eigene Gruppe nicht mehr still, sie wird vorher als „Vorherige Gruppe“ unter den gespeicherten Gruppen abgelegt.
- Plugin, Unterkunftsseite: Betten-Check (Schlafplätze aus Bettarten gegen die Gruppengröße, Warnung bei zu wenig, Hinweis wenn es nur mit Schlafsofa reicht) und Warnung bei der Hausregel „keine Partys“, wenn die Gruppe Party-Leute hat.
- Plugin: Optionsseite (`options_ui`: Panel-Seite, Import, Export, Löschen), Toolbar-Badge mit der Trefferzahl der letzten Suche, „Seit deinem letzten Besuch“ (neue, günstigere und verschwundene Treffer), Erinnerung vor Ablauf der kostenlosen Stornierung (Opt-in, `alarms`) mit `.ics`-Export gebuchter Etappen, verschiebbares und andockbares Panel (Alt+Shift+D), hervorgehobene Top 3 auf der Seite, „schon angesehen“-Marker, Etiketten je Unterkunft („Plan A/B“, filterbar im Popup).
- Plugin: Datenlage am Passt-Wert („auf wie vielen Teilen er beruht“), eigene Gewichte als Regler, Budget-Währung aus der Seite, Gesamtpreis aus dem Nachtpreis mit sichtbarer Annahme, Vergleich für 2 bis 4 Unterkünfte (Bäder, Storno-Art, Viertelabstand), „Warum nicht Platz 1?“, „Platz X von Y“, Preis von Hand korrigieren, Top 3 als druckbare Seite, Wunschliste lesen, Seitenstatus im Popup, Hinweise in FR, ES, IT, NL und PL, Parser-Rückfälle gegen Änderungen am Airbnb-DOM, mehr Währungen.
- Viertel-Finder: Deeplink `?t=` für den Reisetyp, Sensitivität für Platz 1, Konfidenz je Viertel, Ruhe-Typ mit Lärmproxy, Gehzeit, Bildkarte, OSM-Editor-Link, Stadt-Steckbrief, Datenstand und Quelle je Stadt.
- Viertel-Finder als installierbare Web-App: Manifest und Service Worker (App-Shell und Städtedaten offline), minifiziertes `dist/` mit Hash-Verweisen (`scripts/build-web.mjs`), Cache-Header je Dateityp.
- Gruppen-Abstimmung ohne Server: Wunsch-Links im Fragment (`#p=`), Gruppe importieren, Panel „Wer steckt zurück?“.
- Städtevergleich `/vergleich` und `/en/compare`: alle vorab geladenen Städte mit gemeinsamem Maßstab, Begründung und bestem Viertel je Stadt.
- Städtedaten: 8 neue Städte (Zürich, Warschau, Salzburg, Antwerpen, Palma, Málaga, Bologna, Brüssel, jetzt 18); `scripts/areas-extra.json` (fehlende Viertel, Filter für Vororte und Teilviertel); neue Städte ohne unbenannte Gärten (Feld `reduced`); Prefetch zeigt Brotli-Größe und prüft das Budget vor dem Schreiben, mit Tab-Trenner und `--resume`; `check-data` prüft Plausibilität.
- Stadtseiten: englische Seiten unter `/en/cities/<stadt>` mit hreflang; Steckbrief, ein SVG je Reisetyp, Abschnitt „So wurde gerechnet“ mit den Gewichten, Nachbarstädte und Link zum Städtevergleich, `Dataset`-JSON-LD mit ODbL-Lizenz; Übersichtsseiten `/staedte` und `/en/cities` mit Typ-Filter (`web/staedte-filter.js`); Sitemap mit hreflang-Alternativen.
- Viertel-Finder: „Teufelsadvokat“ – unter den ersten drei Vierteln steht der größte Nachteil in einem Satz (fehlende Wünsche der Gruppe, keine oder weite Bahn, weit vom Zentrum); ohne deutlichen Nachteil steht nichts.
- Prüfung der Airbnb-Datenquellen: `npm run check:airbnb <Adresse oder HTML-Datei>` liest eine Suchseite mit dem Plugin-Parser und meldet, ob State, Karten, Koordinaten, Preise und Test-IDs noch da sind. Nur von Hand, nichts läuft von selbst.
- Tests und CI: Ruhe-Eigenschaftstest für alle Städte, `applyForm`-Fuzz, Smoke-Test mit Rom-Suche und axe-core, XSS-Tests für die Erweiterung, `r10-areas-extra` und `r10-stadtseiten-ausbau`.

### Geändert (Runden 8 bis 10)
- Domain `staymatch.pro` in Kern, Manifest und Doku; Chill-Preset stärker gegen Party gewichtet; `norm()` für Unicode-Buchstaben und Artikel; Dubletten, Nachbargemeinden (8 km) und Fast Food (zu einem Drittel) im Kern.
- Stadtseiten: Filter und Wertung wie der Viertel-Finder (800 m Umkreis, Mindestabstand der Empfehlungen); Barcelona ohne Bezirks-Doppelungen, Paris ohne Vororte jenseits von 6 km (`areas-extra.json`).
- Sicherheit: Skript-CSP nur mit `'self'` (Inline-Skripte in Dateien ausgelagert), Kontrast im Dunkelmodus, Plugin-Import gegen Prototyp-Verschmutzung und riesige Dateien gehärtet, `javascript:`-Adressen und Text-Handler werden verworfen, Berechtigungen und Netzfreiheit der Erweiterung per Test eingefroren.
- Infrastruktur: CSP je Route, Cache-Header, Release nur von `main`, strengere Prüfungen und neue Workflows.

### Behoben (Runden 8 bis 10)
- Plugin: Fehltreffer bei Ausstattungs-Wörtern (Backofen, Herd, Schreibtisch, Kamin), Fläche mit Grundstück, Saison auf der Südhalbkugel, Budget-Satz mit Personen oder Minuten, falsche Kontakt-Erkennung bei Datumsnummern, Herz-Wortstämme, Preis-Korrektur je Reisedaten, keine Fehlerseite auf Wunschlisten, ICS-Escaping, Markdown- und Klartext-Kopie bei Titeln mit Umbruch oder Markup.
- Viertel-Finder: Städteschlüssel, Gruppentext, Wertung der Abneigungen, Teilen-Link, Barrierefreiheit, Kontrast von Logo und Etiketten.

## [Runde 7] - 2026-11-13

### Hinzugefügt (Runde 7)
- Plugin, Unterkunftsseite: Zusatz-Hinweise (Kaution, Zusatzgast- und Vor-Ort-Kosten, Gebühren-Anteil, Hausregeln, Sicherheitsausstattung, Kamera/Lärmsensor, Gastgeber-Angaben, Lizenznummer, Saison und Silvester), Bewertungs-Analyse (Kritik-Quote, Lärmzeit, Gästemix, Trend), wichtige Hinweise sichtbar und Rest unter „Mehr Hinweise“, Gebucht-Status mit Entscheidungsnotiz, Gastgeber-Gedächtnis, Beschreibung gegen Bewertungen. Neues Modul `extension/extras.js`.
- Plugin, Suchseite: Lockpreis- und Gebühren-Warnungen, Sterne relativ zur Seite, Einzelbetten-Warnung, „jede Person eigenes Bett“, Wunsch-Profile und Wünsche aus einem Satz, ±1 Person, Seiten-Auswertungen („Mehr zu dieser Seite“), Abstand zu Platz 1, Vorlesen, Kopiertext ohne Preise/Emojis oder als Markdown.
- Plugin, weitere Hinweise: Rabatt-Ehrlichkeit mit eigenem Preisverlauf, Last-Minute/Frühbucher, Airbnb-Teilnoten, Warnung beim Kopieren von Telefonnummer oder Mail, Storno-Preis-Abwägung in den Top 3, Vorjahresvergleich, Quellen an den Wunsch-Chips.
- Plugin, Popup: Textgröße, Screenshot-Modus, Blindverkostung, Kopier-Optionen, Spuren-Pause, gebuchte Etappen kopieren, Link-Prüfung gegen Nachbauten, Merkliste eines Freundes, Datenauskunft, Geschmack korrigieren, Backup-Erinnerung, Zähler „heute bewertet“; Wunsch-Profile Arbeiten/Urlaub per Knopf (R7-597).
- Plugin: Betrugshinweise verlinken die Hilfe auf `https://staymatch.pro/#verdacht`; „Fehler melden“ öffnet die Issue-Vorlage „Plugin erkennt die Seite nicht“ mit vorausgefüllten Feldern.
- Viertel-Finder: neues Modul `web/app-extra.js` mit Tageslicht am Anreisetag, Abstand zu Platz 1, robuster Empfehlung, „Mal was anderes“, einfacher Sprache, Wünschen aus einem Satz, Interessen als Text, eigenen Orten (GeoJSON/KML), Gruppen-Abstimmung per Link, Etappen, Kopiertext, Vorlesen mit lokaler Stimme, Textgröße, Duell, Fairness-Konto; Hinweis bei Anreise am Sonntag. Übernimmt Kinder und Budget pro Nacht aus der Schnellsuche der Startseite.
- Startseite (DE und EN): Kinder und Max. € pro Nacht in der Schnellsuche, Sterne- und Fairness-Regler zum Ausprobieren, Checkliste vor der Buchung, Abschnitt „Verdacht auf Betrug?“ mit Link-Prüfung, „Seite teilen“, Wochenend-Schnellwahl; 404 auf Englisch für `/en`.
- Stadtseiten: je Viertel Link zur Airbnb-Suche, Brotkrümel, Abschnitt „Kurz und einfach“ (R7-742).
- Atom-Feed `web/feed.xml` aus diesem CHANGELOG (`scripts/build-feed.mjs`, in CI geprüft), verlinkt auf beiden Startseiten (R7-731).
- Tests: DOM-Tests des Viertel-Finders mit jsdom, Kontrast-Test, `r7-*`-Tests für alle Wellen.

### Geändert (Runde 7)
- Startseite: Kontrast von Grün/Orange und Bedienelement-Rändern im Hellmodus, Schnellsuche funktioniert ohne JS und merkt Eingaben im Tab, Barrierefreiheit (Live-Regionen, Klickflächen, Fokus), FAQ-Anker, Vertrauenszeile „Kein Tracking“, Markenhinweis im Footer, Download heißt `staymatch-0.5.0.zip`.
- Rechts- und Stadtseiten: `legal.css` mit Hell als Standard und Druckansicht, Datenschutz mit Inhaltsverzeichnis, Impressum nach DDG (beides bitte gegenlesen).
- `vercel.json`: Kurz-Umleitungen, englische Stadtnamen, COOP, strengere CSP. `security.txt` mit `Canonical` auf staymatch.pro.
- Live-Städte im Viertel-Finder nutzen dieselben Kern-Helfer wie die vorab geladenen (`shared/core.js`); Städtedaten mit shop-Spalte und echtem Zentrum neu erzeugt.
- Plugin: geschlossener Shadow Root, strenge CSP fürs Popup, Spuren-Pause schreibt auf der Suchseite nichts, Seiten-Auswertung einmal je Suche.
- CI: Actions per Commit-SHA gepinnt, Rechte minimiert, Größenbudget für `web/*.js` auf 170 KB; Leistungstest misst CPU-Zeit statt Wanduhr. Dependabot wartet 7 Tage auf neue Versionen.

### Behoben (Runde 7)
- Plugin: Preise mit indischen Tausendergruppen und Rabatt, Storno-Fristen, Geschirrspüler ist keine Waschmaschine, Stichworte mit Verneinung, kein NaN-Score bei Vierteln ohne Wert, Nachtpreis konnte zum Gesamtpreis werden, freier Inseratsname wurde als Ort gespeichert, weitere Parser-Fehler (Währung aus Fließtext, Sterne nur aus Stern-Labels).
- Viertel-Finder: Shopping-Typ ohne Daten, Personen-Index nach Löschen, kaputte Vorlagen, EUR im Airbnb-Link, Gäste-Grenze, Anreise in der Vergangenheit, Budget-Modus rechnet um, Kartenzustand aus dem Teilen-Link, globaler Fehlerfang mit Zurücksetzen.

### Hinzugefügt
- Startseite auf Englisch (`/en`) mit Sprachumschalter DE/EN, hreflang und englischem Schnellstart auf airbnb.com (#36).
- Plugin-Panel: Foto-Karten im Hotel-Stil, Wunsch „Luxus“ in Plugin und Viertel-Finder mit Filter „nur Luxus“ (#44).
- Startseite (DE und EN): Abschnitte „Wie wir rechnen“ und „Beliebte Städte“ (Links auf die Stadtseiten), acht neue Stimmungsbilder, Szenario-Karten mit Bild, FAQ-Auszeichnung (`FAQPage`), Kopier-Knopf und browserabhängiger Erweiterungs-Pfad bei der Installation, ZIP-Größe am Download-Knopf, Nächte-Anzeige im Schnellstart, aktiver Navigationspunkt. Test `tests/startseite.test.js`.
- `/.well-known/security.txt`, SHA-256-Prüfsumme neben dem Plugin-ZIP, Herkunftsnachweis (Provenance) im Release-Workflow.
- `scripts/cities.json` (Städteliste), `scripts/check-syntax.mjs`, `scripts/dev-server.mjs` (setzt die Header aus `web/vercel.json`), `.nvmrc`, `.editorconfig`, `.githooks/`, `THIRD_PARTY.md`.

### Geändert
- Plugin-Panel: Bei 1 bis 2 Nächten steht der Anteil der Fixgebühren an jeder Karte, kleine Fixgebühren sind hervorgehoben (R7-496). Zeigt die Karte einen Gesamtpreis, rechnet die Wertung mit diesem.
- Abhängigkeiten der Werkzeuge: Tests laufen mit jsdom 31, der Release-Workflow nutzt `actions/attest-build-provenance` v4.
- Weiß als Standard, Lade-Karte mit Countdown und Schritten im Viertel-Finder, helle Varianten der Startseiten-Fotos (#41).
- Website-Adresse in canonical, Open Graph, hreflang, Sitemap, `robots.txt` und Stadtseiten ist jetzt `https://staymatch.pro` (das Plugin nutzt weiter die alte Vercel-Adresse). Sitemap enthält die Stadtseiten.
- Startseite: Plugin-Abschnitt direkt nach „So geht's“, Schnellstart mit sichtbaren Feldnamen und Städte-Vorschlägen, FAQ zusammengelegt, Hero-Beispiel ohne verdecktes Viertel-Label, Navigation auf dem Handy kompakter. Hero-Platzhalter `sm-lumina` entfernt.
- CI: Online-Linkcheck nur wöchentlich, Zeitlimits, npm-Cache, jsdom-Prüfung. Release-Workflow führt `npm run check` aus und nimmt den CHANGELOG-Abschnitt als Release-Text. Dependabot beobachtet `tests/`.
- `deploy.sh` prüft Stand und alle Checks und testet nach dem Deploy. `prefetch-cities.mjs` bricht bei Fehlern mit Exit-Code 1 ab und überschreibt keine Datei mit einer Teilantwort.
- Datenschutz-Texte: gespeicherte Felder des Plugins vollständig, vorab geladene Städte als aktiv beschrieben.
- Cache-Header für `/data`, `/fonts`, `/vendor`; `robots.txt` sperrt `/data/`.

## [0.5.0] - 2026-11-10

Die Tags `v0.4.0` und `v0.5.0` gibt es noch nicht, die Vergleichslinks am Ende gelten erst nach dem Taggen.

### Geändert
- Neue Ausrichtung: StayMatch ist zuerst ein Helfer für eine Person, die schneller ihr passendes Airbnb findet. Gruppen sind ein Zusatz.
- Direkt-Modus: Das Plugin funktioniert auf jeder Airbnb-Suche mit Budget pro Nacht und Wunsch-Chips, der Viertel-Finder ist optional.
- Viertel-Finder startet mit einer Person („Du“), Einzahl-Texte, kein „pro Person“.

### Hinzugefügt
- Wünsche an die Unterkunft: ganze Unterkunft, kein Gewerbe, Superhost/Favorit, ab 20 Bewertungen; ruhig, sauber, WLAN als Warnung auf der Unterkunftsseite.
- Gemeinsamer Kern in `shared/`, Runde 4 im Viertel-Finder, vorab geladene Städtedaten.

## [0.4.0] - 2026-11-09

### Hinzugefügt
- CI: Node 22 und 24, HTML-Prüfung, Domain-Abgleich Manifest/`bridge.js`/`APP_URL`, Größengrenzen, ZIP-Inhaltsprüfung, Link-Prüfung.
- Release-Workflow: Bei Tag `v*` wird das Plugin-ZIP gebaut und angehängt.
- `package.json` mit `test`, `check`, `build`, `dev`.
- Issue- und PR-Vorlagen, `CONTRIBUTING.md`, `CODE_OF_CONDUCT.md`, `SECURITY.md`, Dependabot.

### Geändert
- `build-plugin-zip.sh` schließt versteckte Dateien auf jeder Ebene aus und meldet fehlendes `zip`.
- `deploy.sh` führt vorher die Tests aus.

## [0.3.0] - 2026-11-09
- Runde 3: Entfernungsabfall, Umkreis, neue Orttypen, Neuberechnung ohne Netz, Plugin-Filter.

## [0.2.1] - 2026-11-09
- Runde 2: Datenschutz-Texte, Fehlerkorrekturen, Teilen-Link, Tests, CI.

## [0.2.0] - 2026-11-09
- Landingpage, Viertel-Finder, Plugin-ZIP zum Download.

[Unveröffentlicht]: https://github.com/Pschmetzer/staymatch/compare/v0.5.0...HEAD
[0.5.0]: https://github.com/Pschmetzer/staymatch/compare/v0.4.0...v0.5.0
[0.4.0]: https://github.com/Pschmetzer/staymatch/compare/v0.3.0...v0.4.0
