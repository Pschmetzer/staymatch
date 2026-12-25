# Datenschutz bei StayMatch

Stand: 25.12.2026 (Webfassung: https://staymatch.pro/datenschutz). StayMatch hat kein Konto, keinen eigenen Server mit Datenbank und kein Tracking.

## Plugin (Chrome-Erweiterung)
- Liest nur Airbnb-Seiten, die du selbst öffnest. Es fragt keine Seiten oder Daten bei Airbnb ab und fängt keine Netzwerkdaten ab.
- Bilder im Panel: Die Top-3-Karten zeigen das Vorschaubild der Unterkunft; weitere Fotos derselben Unterkunft werden erst geladen, wenn du die große Ansicht öffnest und blätterst. Die Bild-Adressen stammen von der Airbnb-Seite, das Bild lädt der Browser vom Bild-Server von Airbnb (wie die Seite selbst), auch für Unterkünfte von früher gesammelten Suchseiten. Dabei wird kein Referrer mitgeschickt (`referrerpolicy="no-referrer"`); Airbnb sieht wie bei jedem Bildabruf deine IP-Adresse.
- Unter „Fotos im Panel“ (Popup, Standard an) lassen sich diese Bilder abschalten: Dann lädt das Panel keine Bilder, es zeigt stattdessen eine Kachel mit Initialen. Die Bilder, die Airbnb selbst auf der Seite lädt, bleiben davon unberührt.
- Gespeichert wird lokal in `chrome.storage.local`: angesehene oder in den Suchergebnissen bewertete Unterkünfte (Titel, Preis, Bewertung, Lage, Bild-Adresse), deine 👍/👎, Notizen, Preisverlauf und die Reise (Personen, Wünsche, Budget, bewertete Viertel), die zuletzt geöffnete Such-Adresse (`lastSearch`), Filter (`filters`), Schnellwahl (`quick`), wie oft die Hilfezeilen im Panel schon zu sehen waren (`hints`), die Website-Adresse, von der die Reise stammt (`tripFrom`), Einstellungen (`settings`) und den Ein-/Ausklapp-Zustand der Box (`min:*`).
- Das Plugin sammelt die Suchseiten, die du nacheinander selbst öffnest, lokal in `chrome.storage.local` (die Frist von 2 Stunden beginnt bei jeder neu gesammelten Seite von vorn), damit alle gemeinsam bewertet werden. Es lädt keine Seite von selbst nach. In die Zwischenablage schreibt es nur, wenn du auf „Kopieren“ klickst. „Fehler melden“ öffnet ein GitHub-Formular mit Versionsnummer und Zählwerten (keine Adresse, keine Seiteninhalte); gesendet wird erst, wenn du es dort selbst abschickst.
- Nichts davon wird an uns oder Dritte gesendet. Löschen: Popup → „Löschen…“ (Verlauf, Zwischenspeicher, Reise oder alles), oder die Erweiterung entfernen.
- Das Popup lädt keine Bilder und stellt keine Netzwerkanfragen. Netzwerkanfragen des Plugins gibt es nur für die genannten Vorschaubilder im Panel. Im Inkognito-Fenster ist das Plugin nicht aktiv, dort wird nichts gespeichert. Auf Buchungs-, Konto-, Gastgeber-, Nachrichten- und Zahlungsseiten läuft es nicht.
- Speicherdauer: Die Daten bleiben, bis du sie löschst. Auf Wunsch löscht das Plugin den Verlauf automatisch (Optionen → „Verlauf automatisch löschen“: nie, nach 6 oder nach 12 Monaten ab dem letzten Besuch; 👍-Unterkünfte und gebuchte bleiben). Standard ist „nie“.
- Berechtigungen: fest nur `storage` (lokaler Speicher) und der Zugriff auf Airbnb-Seiten (zum Lesen der geöffneten Seite) sowie auf die StayMatch-Website (um die Reise zu übernehmen). Optional, erst auf deinen Klick in den Optionen („Erinnerung“): `alarms` (Wecker) und `notifications` (Benachrichtigung). Ohne deine Erlaubnis gibt es weder Wecker noch Benachrichtigung; du kannst sie in Chrome jederzeit wieder entziehen. Keine weiteren Berechtigungen (kein `tabs`, keine Cookies, kein Verlauf, kein Zugriff auf andere Seiten).
- Funktionen und was sie speichern (alles lokal, nichts wird gesendet): **Optionen** (Sprache, Panel-Seite, Badge, Erinnerung, Sicherung/Import, Löschen) schreiben nur nach `settings`. Die Oberfläche gibt es auf Deutsch und Englisch; die Sprache folgt der Airbnb-Seite bzw. dem Browser oder deiner Einstellung, dafür wird nichts übertragen. Das **Badge** am Symbol zeigt die Zahl der Unterkünfte der letzten Suche (aus `lastSearch`). Die **Erinnerung** (Opt-in) setzt Wecker für gebuchte Unterkünfte mit kostenloser Stornierung und merkt sich, was schon gemeldet wurde (`remindDone`). **Export** (Sicherung, bereinigte Datei, Kalender .ics) erzeugt Dateien nur auf deinen Klick, und die **Druckseite** der Top 3 liest den lokalen Stand `printTop`. Die **Seitendiagnose** im Popup (`pageStatus`) speichert nur Zahlen (erkannt/nicht erkannt, Anzahl Unterkünfte), keine Adresse und keine Seiteninhalte. „Seite prüfen“ speichert, wie oft Preis, Sterne, Betten und Koordinaten nicht gelesen wurden (`pageQuality`, `parserHealth`: Zahlen je Tag für 14 Tage, für den laufenden Tag dazu die Nummern der gelesenen Unterkünfte), wird nie gesendet. Bewertungstexte anderer Gäste werden nur auf der geöffneten Unterkunftsseite ausgewertet und nicht gespeichert (nur, wie viele gelesen wurden und wie viele davon doppelt sind). Sie sind in keiner Export-Datei enthalten, auch nicht in der vollen Sicherung. Beim **Import** werden Dateien lokal geprüft (Größe, Format, nur Airbnb-Adressen und -Bilder), nichts wird hochgeladen. **Tastenkürzel**, die du unter chrome://extensions/shortcuts selbst belegst, reicht der Hintergrunddienst an den aktiven Tab weiter (nur der Name der Aktion, z. B. `like`); gespeichert oder gesendet wird dabei nichts, eine zusätzliche Berechtigung braucht es nicht.

## Viertel-Finder (Website)
- Personen, Wünsche, Reisedaten und Budget bleiben im Browser (`localStorage`) und in einem Teilen-Link, den du selbst erzeugst. Der Teil nach `#` wird von Browsern nicht an Server gesendet. Er enthält auch die gemerkten Viertel. Der Link ist nur gepackt und kodiert, nicht verschlüsselt: Wer ihn hat, kann Namen und Angaben lesen.
- Der eingegebene Ortsname und deine IP-Adresse gehen an
  - Nominatim (OpenStreetMap Foundation) für die Ortssuche,
  - einen der Overpass-Server (`overpass-api.de`, `overpass.kumi.systems`, `overpass.private.coffee`) für die Orte,
  - die OpenStreetMap-Kartenkacheln (`tile.openstreetmap.org`) für die Karte. Die Kacheln werden erst geladen, wenn du in der Karte auf „Kartenbild von OpenStreetMap laden“ klickst; ohne Klick geht dorthin nichts, und die Karte zeigt nur Viertel und Orte.
  Deren Datenschutzhinweise gelten dort.
- Vorab geladene Städte (`web/data/`, Skript `scripts/prefetch-cities.mjs`, derzeit 18): Für sie entfallen Nominatim und Overpass; Kartenkacheln gibt es weiter nur nach deinem Klick.
- Schrift (Inter) und Karten-Bibliothek (Leaflet) werden von der eigenen Seite geladen, nicht von Google oder unpkg.
- Hosting: Vercel. Dabei fallen die üblichen Server-Protokolle an (IP-Adresse, Zeitpunkt, abgerufene Datei). Nach einer Suche steht die Stadt als `?c=…` in der Adresse des Viertel-Finders (für Lesezeichen); beim Neuladen oder Öffnen eines solchen Lesezeichens erreicht sie so den Server.
- Keine Cookies. `localStorage` wird nur für eigene Funktionen genutzt: Personen, Wünsche, Reise, Design, das zuletzt ausgefüllte Formular (`sm_form`), der Fairness-Regler (`sm_fair`), gespeicherte Gruppen mit den Namen der Personen (`sm_groups`, bis zu 8 Gruppen), gemerkte Viertel je Stadt (`sm_fav`) und der Zwischenspeicher der Stadtdaten (24 Stunden). Gruppennamen und Personennamen sind persönliche Angaben; sie bleiben im Browser und lassen sich über die Browser-Einstellungen (Website-Daten löschen) entfernen. `sessionStorage` hält Stadtdaten bis der Tab schließt, wenn der dauerhafte Speicher voll ist. Beides wird nicht gesendet. Darum ist kein Cookie-Banner nötig.

## Widget auf anderen Seiten
- Reiseblogs können `staymatch.pro/widget` als iframe einbinden. Beim Öffnen so einer Seite lädt der Browser das Widget von uns; bei Vercel fallen die üblichen Server-Protokolle an (IP-Adresse, Zeitpunkt, abgerufene Adresse mit Stadt und Viertel, gegebenenfalls die Domain der einbindenden Seite).
- Das Widget setzt keine Cookies, speichert nichts und lädt nichts von Dritten.

## Verantwortlich und Rechtsgrundlagen
- Verantwortlich im Sinne der DSGVO ist die im Impressum (https://staymatch.pro/impressum) genannte Person. Die Angaben dort fehlen noch.
- Server-Protokolle beim Hosting (auch beim Widget): Art. 6 Abs. 1 lit. f DSGVO (berechtigtes Interesse: die Website ausliefern, sicher und störungsfrei betreiben).
- Ortssuche, Orte-Abfrage und Kartenbild bei den OpenStreetMap-Diensten: Art. 6 Abs. 1 lit. f DSGVO (berechtigtes Interesse: die aufgerufene Suche und Karte liefern). Das Kartenbild wird erst nach deinem Klick geladen.
- Deine Anfragen an uns: Art. 6 Abs. 1 lit. f DSGVO, bei der Ausübung deiner Rechte lit. c. Auf eine Einwilligung (lit. a) oder einen Vertrag (lit. b) stützen wir zurzeit keine Verarbeitung.
- Speicher im Browser und im Plugin: Die Daten bleiben auf deinem Gerät. Der Zugriff darauf ist für die Funktionen nötig, die du nutzt (§ 25 Abs. 2 Nr. 2 TDDDG).
- Du bist nicht verpflichtet, Daten anzugeben. Ohne Abruf der Seite oder ohne Ortsnamen funktionieren die Seite bzw. die Suche aber nicht. Es gibt keine automatisierte Entscheidung im Sinne von Art. 22 DSGVO.

## Deine Rechte
- Soweit wir personenbezogene Daten über dich verarbeiten: Auskunft (Art. 15 DSGVO), Berichtigung (Art. 16), Löschung (Art. 17), Einschränkung (Art. 18) und, soweit die Voraussetzungen vorliegen, Datenübertragbarkeit (Art. 20).
- **Widerspruch (Art. 21):** Verarbeitungen auf Grundlage von Art. 6 Abs. 1 lit. f kannst du aus Gründen, die sich aus deiner besonderen Situation ergeben, jederzeit widersprechen.
- **Beschwerde (Art. 77):** bei einer Datenschutz-Aufsichtsbehörde, insbesondere dort, wo du wohnst oder arbeitest oder wo du den Verstoß vermutest.
- Was nur auf deinem Gerät gespeichert ist, kannst du selbst ansehen und löschen.

## Kontakt
Fragen oder Löschwünsche: Issue im Repository https://github.com/Pschmetzer/staymatch/issues (bitte keine persönlichen Daten in öffentliche Issues schreiben).

> **Hinweis:** Eine E-Mail-Adresse für Datenschutzfragen und die verantwortliche Stelle sind noch nicht angegeben und werden nicht erfunden. Bis dahin: Issue im Repository (ohne persönliche Daten) oder, für Sicherheitsfragen, die vertrauliche GitHub-Meldung (siehe SECURITY.md).

Hinweis: StayMatch ist ein unabhängiges Projekt und nicht mit Airbnb verbunden.
