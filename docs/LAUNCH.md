# Launch-Plan

Reihenfolge: erst Store, dann Aufmerksamkeit. Nichts davon passiert automatisch; veröffentlichen und posten macht die Projektinhaberin bzw. der Projektinhaber selbst.

## Voraussetzungen (vor Schritt 1)

- [ ] Impressum und Kontaktadresse ausgefüllt (`web/impressum.html`, `PRIVACY.md`; dort steht noch „TODO Nutzer“).
- [ ] Plugin auf echten Airbnb-Seiten geprüft (Suche und Unterkunft), siehe [STORE.md](../STORE.md) „Vor dem Einreichen“.
- [ ] Website mit dem aktuellen Stand ausgeliefert (`scripts/deploy.sh`).

## 1. Chrome Web Store

Texte, Berechtigungen und Testanleitung: [STORE.md](../STORE.md). Paket: `npm run check:store`. Screenshots mit „Beispiel“ kennzeichnen. Erst weitermachen, wenn der Eintrag freigegeben ist.

## 2. Product Hunt

Kurzbeschreibung und Bilder aus dem [Pressekit](https://staymatch.pro/en/press). Nicht um Stimmen bitten.

## 3. Reddit

Je Forum vorher die Regeln zu Eigenwerbung lesen, als eigenes Projekt kennzeichnen, pro Forum ein eigener Text. Fragen beantworten, nicht mehrfach posten.

## 4. Show HN

Titel „Show HN: StayMatch – …“. Im ersten Kommentar: was es tut, was es nicht tut (kein Server, kein Tracking, nur gelesene Seiten), bekannte Grenzen (nur Airbnb, Selektoren können brechen), Link zum Code.

## Nach jedem Schritt

Rückmeldungen als Issues erfassen, erst reparieren, dann der nächste Schritt. Keine Nutzungsmessung einbauen (widerspräche `PRIVACY.md`).

## Material

| Was | Wo |
|---|---|
| Pressekit | `web/presse.html`, `web/en/press.html` |
| Kurzvideo auf Beispielseite | `web/media/demo/ablauf.mp4`, `ablauf-en.mp4` |
| Vorschaubilder je Stadt | `web/media/og/` (`scripts/og/build-city-og.mjs`) |
