# Roadmap

Was als Nächstes wichtig ist, in dieser Reihenfolge. Höchstens etwa zehn Punkte.

Neue Ideen und Fehler gehören in die [Issues](https://github.com/Pschmetzer/staymatch/issues). Die `IDEEN*.md`-Dateien sind das Archiv des bisherigen Backlogs.

1. **Impressum ausfüllen.** `web/impressum.html` enthält noch „TODO Nutzer“. Solange bricht `scripts/deploy.sh` ab. (Sache der Betreuenden) [rejected: nicht baubar ohne die Angaben der verantwortlichen Person (Name, ladungsfähige Anschrift, E-Mail); sie dürfen nicht erfunden werden. Wartet auf die Betreuenden.] [dc-task:3834794395]
2. **Plugin an echtem Airbnb prüfen.** Die Auswertung ist vor allem an selbst gebauten Testseiten geprüft, weil gespeicherte Airbnb-Seiten nicht ins Repo gehören. [rejected: in einer Cloud-Session nicht prüfbar, `www.airbnb.de` ist gesperrt und ersetzt keine Testseite. Das Werkzeug liegt bereit: `npm run check:airbnb -- <Adresse oder gespeicherte .html>` auf einem Rechner mit Zugriff auf Airbnb (Sache der Betreuenden).] [dc-task:3906010299]
3. **Chrome Web Store.** Einreichen nach [STORE.md](STORE.md). Heute gibt es das Plugin nur als ZIP zum Entpacken. [rejected: Einreichen braucht das Entwicklerkonto der Betreuenden (5 USD, Geld nur mit Ja des Nutzers). Paket (`npm run check:store`) und Store-Bilder (`docs/store/`) liegen bereit.] [dc-task:3051670075]
4. [x] **Firefox und Safari.** Firefox in einem echten Firefox testen. Safari ist experimentell ([docs/handy-browser.md](docs/handy-browser.md)). Status: PR – Firefox in echtem Firefox 162 auf selbst gebauten Seiten getestet (`scripts/e2e-firefox.mjs`); Safari braucht macOS mit Xcode und ein iPhone, die offenen Schritte stehen in [docs/handy-browser.md](docs/handy-browser.md). [dc-task:4121245625]
5. **Alte Vercel-Adresse abschalten.** Wenn alle Plugins auf staymatch.pro arbeiten: die alte Adresse aus Brücke und Manifest nehmen und per 308 weiterleiten. [rejected: Bedingung noch nicht erfüllt. Das Plugin gibt es nur als ZIP ohne automatisches Update; ob alle Installationen auf staymatch.pro arbeiten, lässt sich nicht feststellen. Eine Weiterleitung würde alten Installationen die Brücke nehmen. Nach dem Store-Start erneut aufnehmen.] [dc-task:4027809083]
6. [x] **Ortssuche zwischenspeichern.** Die Antworten von Nominatim speichert die App noch nicht selbst ([THIRD_PARTY.md](THIRD_PARTY.md)). Status: PR – `web/city-cache.js` behält die Antworten 30 Tage im Browser. [dc-task:0630053652]
7. **Mehr Städte.** Die Kandidaten stehen in `scripts/target-cities.json`; der nächtliche Lauf holt sie nach und nach. Die Größenbudgets (`npm run check:data`) setzen die Grenze. [rejected: kein eigener Bau nötig. Der Workflow „Städtedaten auffrischen“ (`.github/workflows/prefetch-cities.yml`) holt jede Nacht bis zu drei Städte; aus der Cloud-Session sind die Overpass-Server gesperrt.] [dc-task:1674299093]
8. [x] **Browser-Rauchtest verbindlich machen.** Der CI-Job `e2e` darf heute noch fehlschlagen (`continue-on-error`). Status: PR – `continue-on-error` entfernt, der Job zählt jetzt. [dc-task:1802287036]

Zum Konzept und zu den Grenzen des Projekts: [KONZEPT.md](KONZEPT.md).
