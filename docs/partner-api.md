# Booking.com Demand API: Prüfung (IDEEN 535)

Stand: 26.12.2026. **Ergebnis: derzeit nicht nutzbar. Nichts einbauen.**

Quellenlage: developers.booking.com ließ sich aus der Arbeitsumgebung nicht öffnen. Die Angaben unten stammen aus Such-Auszügen; vor einem Antrag auf den Originalseiten nachlesen.

## Befund
| Frage | Befund |
|---|---|
| Zugang | Nur für „Managed Affiliate Partner“ mit Vertrag; API-Schlüssel und `X-Affiliate-Id` kommen aus dem Partner Centre. Keine Selbstregistrierung. |
| Inhalt | Suche, Verfügbarkeit, Details und Bewertungen für Unterkünfte (Hotels, Apartments u. a.). Kein Airbnb-Inventar. |
| Sandbox | Vorhanden, aber mit denselben Zugangsdaten, also erst nach der Aufnahme. |
| Limit | 50 Anfragen je Minute und Partnerkonto als Standard. |
| Caching, Reihenfolge, KI | Uneinheitliche Angaben, teils aus Drittquellen. Vor jedem Bau im Vertrag klären: Preise zwischenspeichern, eigene Sortierung, Einsatz von KI. |

## Was das für StayMatch hieße
- Der Schlüssel ist geheim und darf weder ins Plugin noch auf die Website. Nötig wäre ein eigener Server, den es heute nicht gibt („Kein Konto, keine Server“ in STORE.md). Datenschutzerklärung und CSP müssten angepasst werden.
- Eine Provision wäre Werbung: Links dann offen kennzeichnen (IDEEN 532) und die Zusage „ohne Werbung und ohne bezahlte Platzierung“ prüfen.
- Die API ersetzt das Seitenlesen nur für Booking.com, nicht für Airbnb.

## Nächster Schritt (nur durch den Inhaber)
Erst wenn die Interviews (IDEEN 531) Bedarf an Booking.com-Unterkünften zeigen: bei Booking.com als Managed Affiliate Partner anfragen.

## Quellen
- https://developers.booking.com/demand/docs/getting-started/try-out-the-api
- https://developers.booking.com/demand/docs/getting-started/sandbox
- https://developers.booking.com/demand/docs/development-guide/rate-limiting
- https://developers.booking.com/demand/docs/open-api/demand-api/accommodations
- https://vorplabs.com/agent-tools/booking-demand-api (Drittquelle)
