# Ein Portal hinzufügen

StayMatch liest heute nur Airbnb. Ein weiteres Portal ist ein größeres Vorhaben. Bitte **zuerst ein Issue öffnen** und prüfen, ob schon ein Pull Request dazu läuft.

## Vorab klären

- **Nutzungsbedingungen:** Erlaubt das Portal, dass eine Erweiterung die angezeigte Seite liest? Ungeklärt heißt: nicht einbauen.
- **Keine eigenen Anfragen:** Gelesen wird nur, was die Nutzerin oder der Nutzer gerade sieht. Nichts nachladen, nichts automatisch anklicken, nichts an Server senden.
- **Buchungs-, Konto- und Zahlungsseiten** bleiben ausgeschlossen (`exclude_matches`).

## Was portalabhängig ist

| Stelle | Inhalt |
|---|---|
| `extension/manifest.json` | `matches` und `exclude_matches` |
| `extension/parse.js` | Seitendaten und DOM lesen, `ROOM_RE`, `ROOM_LINKS`, `SELECTORS` |
| `extension/content-search.js`, `content-listing.js` | Panel, Plaketten, Buchungsbereich |
| `extension/import.js` | welche Adressen und Bild-Hosts beim Import gelten |
| `PRIVACY.md`, `STORE.md`, `web/datenschutz.html` | neue Seiten und Daten nennen |

`rank.js` und `hints.js` kennen das Portal nicht. Ein neuer Parser soll dieselben Felder liefern wie `parse.js`, dann bleibt die Bewertung gleich.

Ohne Parser geht schon heute „Hier merken“ im Popup: eine Unterkunft von einer anderen Seite von Hand speichern (`extension/manual.js`).

## Tests

Nur selbst gebaute, datierte Beispielseiten (siehe [ADDING-A-COUNTRY.md](ADDING-A-COUNTRY.md)). Keine gespeicherten Originalseiten.
