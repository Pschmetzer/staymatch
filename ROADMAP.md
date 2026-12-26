# Roadmap

Was als Nächstes offen ist, höchstens etwa zehn Punkte. Die Reihenfolge ist keine Zusage.

Die `IDEEN*.md`-Dateien sind der Ideenspeicher. Ihre Nummern sind nur mit Datei-Präfix eindeutig (siehe [CONTRIBUTING.md](CONTRIBUTING.md#ideen-dateien)). Code und Meldungen sollen nicht auf sie verweisen, sondern den Grund selbst nennen.

1. **Impressum ausfüllen** (`web/impressum.html`). Solange dort „TODO Nutzer“ steht, bricht `scripts/deploy.sh` ab.
2. **Chrome Web Store:** Erweiterung einreichen, Ablauf in [STORE.md](STORE.md).
3. **Echte Airbnb-Seiten prüfen:** Panel, Unterkunftsseite und Viertel-Anzeige (`scripts/check-airbnb-live.mjs`).
4. **Booking.com und Vrbo:** Die Parser liegen in `extension/`, stehen aber noch nicht im Manifest.
5. **Weitere Städte:** Liste in `scripts/cities.json`, Ablauf in [CONTRIBUTING.md](CONTRIBUTING.md#städtedaten-aktualisieren-für-betreuende).
6. **Einzelne Wünsche im Plugin-Popup ändern,** ohne zurück auf die Website.
7. **Live-Abstimmung der Gruppe.** Heute geht die Abstimmung über Links, ohne Server.
8. **Verlauf auf mehreren Geräten.** Heute gleicht das Chrome-Konto nur Einstellungen ab.
9. **Safari und Firefox** in echten Browsern testen ([docs/handy-browser.md](docs/handy-browser.md)).
10. **Weitere Aktivitäten** als Reisetyp, zum Beispiel Surfen, Karaoke, Wandern.
