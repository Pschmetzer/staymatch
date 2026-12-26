# Roadmap

Die wenigen Punkte, die als Nächstes zählen. Ideensammlung und Protokoll bleiben die `IDEEN*.md`-Dateien ([Übersicht](CONTRIBUTING.md#ideen-dateien)); Begründungen zu offenen Entscheidungen stehen in [ENTSCHEIDUNGEN-runde7.md](ENTSCHEIDUNGEN-runde7.md). Code, Vorlagen und Meldungen verweisen auf Dateien oder Abschnitte, nicht auf Ideen-Nummern ohne Datei-Präfix.

1. **Impressum ausfüllen:** `web/impressum.html` enthält noch `TODO Nutzer`; solange bricht `scripts/deploy.sh` ab.
2. **Plugin in den Chrome Web Store:** Vorbereitung in [STORE.md](STORE.md), einreichen muss die Projektinhaberin bzw. der Projektinhaber.
3. **Gegen echte Airbnb-Seiten testen:** Preisformate, Storno-Abschnitt und Stern-Labels sind nur an nachgebauten Testseiten geprüft.
4. **Städtedaten vor Mai 2027 auffrischen:** ab 180 Tagen Alter schlägt `npm run check:data` fehl.
5. **Städtedaten aus dem Git lösen:** z. B. als Release-Asset (Entscheidung 17).
6. **Größenbudgets:** `web/app.js` und `web/scoring.js` liegen knapp an der Grenze je Datei; vor neuen Funktionen aufteilen.
7. **Safari auf echtem iPhone prüfen:** offene Punkte in [docs/handy-browser.md](docs/handy-browser.md).
8. **Fehler melden ohne GitHub-Konto:** Empfänger und Datenschutztext sind offen (Entscheidung 12).
