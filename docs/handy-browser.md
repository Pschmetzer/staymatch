# StayMatch auf dem iPhone: Safari und Orion (Stand 24.12.2026)

## Safari (Xcode-Konverter) [dc-task:1128935504]

Bauen: `sh scripts/build-safari.sh --sim` (macOS mit Xcode). Projekt und App liegen in `dist/safari/` (nicht im Repo).

Geprüft mit Xcode 27.3, direkt auf `extension/` (das Skript selbst, das vorher das Release-ZIP baut, ist noch nicht gelaufen):

- Der Konverter erzeugt das Projekt für macOS und iOS.
- Die iOS-App baut ohne Signatur für den Simulator, lässt sich auf einem iPhone 17e (Simulator, iOS 27.3) installieren und starten.
- iOS meldet die Erweiterung an (`pro.staymatch.safari.Extension`).

Laut Konverter nicht unterstützt:

| Manifest-Schlüssel | Folge |
|---|---|
| `notifications` | Keine Erinnerung vor Ablauf der Stornierung. Der `.ics`-Export bleibt als Ersatz. |
| `open_in_tab` | Safari entscheidet selbst, wie die Optionen öffnen. |
| `incognito` | Die Zusage „im privaten Fenster nicht aktiv“ (PRIVACY.md) erzwingt das Manifest nicht; in Safari stellt man das je Erweiterung selbst ein. Vor einer Veröffentlichung Text anpassen. |

Offen:

- [ ] In Safari einschalten (Einstellungen → Apps → Safari → Erweiterungen) und Airbnb freigeben.
- [ ] Suchseite und Unterkunftsseite am Handy: Der Parser wurde für die Desktop-Seite geschrieben, die mobile Airbnb-Seite ist ungeprüft.
- [ ] Panel, Popup und Optionen auf schmalem Bildschirm ansehen.
- [ ] macOS-App bauen und in Safari testen.
- [ ] Verteilung: braucht ein Apple-Entwicklerkonto (TestFlight/App Store).

## Orion [dc-task:2131402646]

**Noch nicht getestet.** Orion gibt es nur über den App Store, der Test braucht ein echtes iPhone. Welche Erweiterungs-Funktionen Orion auf iOS derzeit unterstützt, wurde nicht recherchiert.

Testablauf:

1. Orion installieren und in den Einstellungen die Erweiterungen einschalten.
2. ZIP von https://staymatch.pro/staymatch-plugin.zip laden und installieren (falls Orion keine Datei annimmt: hier notieren und abbrechen).
3. Airbnb-Suche öffnen: Erscheint das Panel mit den Top 3 und Punkten an den Karten?
4. Unterkunft öffnen: 👍/👎 und Notiz speichern, Seite neu laden, noch da?
5. Popup und Optionen öffnen: Verlauf, Export.
6. Vom Viertel-Finder (https://staymatch.pro/app) zur Suche: Kommen Budget und Viertel im Panel an?

Ergebnis je Schritt hier eintragen.

## Lesezeichen (ohne Installation) [dc-task:2026641875]

Bauen: `npm ci --prefix tests --ignore-scripts && npm run build:bookmarklet`. Ergebnis: `build/staymatch-bookmarklet.txt` (rund 130 KB, eine `javascript:`-Adresse).

Einrichten in Safari auf dem iPhone: irgendeine Seite als Lesezeichen sichern, dann das Lesezeichen bearbeiten, „StayMatch“ nennen und die Adresse durch den Inhalt der Datei ersetzen. Auf einer Airbnb-Suche das Lesezeichen wählen.

Es zeigt die besten fünf Unterkünfte der geöffneten Suchseite und speichert nichts (kein 👍/👎, keine Notiz, keine Filter).

Geprüft: in Chromium auf einer selbst gebauten Suchseite, auch mit `default-src 'none'; style-src 'none'; require-trusted-types-for 'script'`. Der Code wurde dort wie aus der Entwicklerkonsole ausgeführt.

Offen (braucht ein echtes iPhone und Airbnb):

- [ ] Nimmt Safari eine so lange Adresse im Lesezeichen an?
- [ ] Führt Safari das Lesezeichen auf airbnb.de aus, trotz der Sicherheitsregeln (CSP) der Seite?
- [ ] Liest der Parser die mobile Airbnb-Seite? Er wurde für die Desktop-Seite geschrieben.

## Userscript (Tampermonkey, Violentmonkey) [dc-task:1797830150]

Bauen: `npm run build:userscript`. Ergebnis: `build/staymatch.user.js`; im Userscript-Manager als Datei importieren.

Es ist derselbe Code wie in der Erweiterung, mit Panel, 👍/👎, Notizen und der Übernahme aus dem Viertel-Finder. Gespeichert wird im Speicher des Userscript-Managers. Es fehlt, was eine Erweiterungsseite braucht: Popup, Optionen, Drucken, Erinnerungen, Tastenkürzel.

Geprüft nur mit nachgestellten `GM_*`-Funktionen auf einer selbst gebauten Seite, **noch in keinem Userscript-Manager**.
