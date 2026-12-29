# Städtedaten

Die JSON-Dateien in diesem Ordner enthalten Orte (Cafés, Haltestellen, Parks usw.) und Viertel aus OpenStreetMap.

© OpenStreetMap-Mitwirkende, Open Database License (ODbL) 1.0.
https://www.openstreetmap.org/copyright · https://opendatacommons.org/licenses/odbl/1-0/

**Share-Alike:** Die Dateien sind eine abgeleitete Datenbank. Wer sie verändert und weitergibt, muss sie ebenfalls unter ODbL stellen und OpenStreetMap nennen. Der Code des Projekts (MIT) bleibt davon getrennt. Die Stadtseiten in `web/staedte/` sind daraus erzeugte Werke (Produced Works) und nennen die Quelle selbst.

`ferien/<Jahr>.json` (Schulferien je Bundesland) stammt nicht aus OpenStreetMap, siehe `note` in der Datei; `node scripts/sync-core.mjs` erzeugt daraus `extension/ferien.js`.

## Wie die Daten entstehen (ODbL 4.6)

Erzeugt mit [`scripts/prefetch-cities.mjs`](../../scripts/prefetch-cities.mjs) (Städteliste: [`scripts/cities.json`](../../scripts/cities.json)), aufbereitet mit [`scripts/city-data.mjs`](../../scripts/city-data.mjs):

1. **Ort:** Nominatim-Suche nach dem Stadtnamen, erster passender Treffer. Suchfläche um das Zentrum auf ca. 16 × 16 km begrenzt (`geoFromNominatim` in [`shared/core.js`](../../shared/core.js)).
2. **Abfrage:** eine Overpass-Abfrage (`overpassQuery` in `shared/core.js`): Viertel (`place=suburb|neighbourhood|quarter`) und Orte der Kategorien in `CATEGORIES` (Bars, Cafés, Parks, Sehenswürdigkeiten, ÖPNV, Einkaufen, Sport, Kinder). Spalten: Feld `fields`.
3. **Aufbereitung:** Koordinaten auf 5 Nachkommastellen gerundet, Punkte mehr als 0,01° außerhalb der Suchfläche verworfen, Namen von Rand- und Mehrfach-Leerzeichen befreit, `place` nur für echte Viertel behalten, Wikidata-Nummer durch den Merker `1` ersetzt, Zeilen ohne Viertel und ohne Kategorie verworfen; die Reihenfolge der Overpass-Antwort bleibt erhalten. Die Anführungszeichen, die Overpass in CSV um Namen mit Komma setzt, werden entfernt. Antworten mit weniger als 200 Zeilen oder unter 70 % der bisherigen Zeilen werden nicht übernommen.

Felder jeder Datei: `v` (Schema-Version), `t` (Abrufzeitpunkt, ms), `city`, `center` (Zentrum laut Nominatim; bei den ersten zehn Städten am 13.11.2026 nachgetragen), `bbox` ([Süd, West, Nord, Ost]), `fields`, `license`, `attribution`, `source` (Overpass-Server), `ms` (Abrufdauer), `queryHash` (Version der Abfrage), `dict`, `cols`.

Ablage (`v: 2`): spaltenweise statt Zeile für Zeile. `cols` hat je Feld aus `fields` eine Liste, eine Textzeile pro Spalte; `0` heißt leer. `lat`/`lon` sind Ganzzahlen (Grad × 100000), jeweils als Differenz zum Vorgänger. Spalten mit `dict` speichern Codes: Code `k` steht für `dict[Feld][k-1]`. `fileRows` in [`shared/core.js`](../../shared/core.js) stellt daraus die Zeilen wieder her, ohne Verlust.

**Zusatzdaten** (nur bei neuen Abrufen, sonst fehlt die Spalte): Eine zweite Overpass-Abfrage (`enrichQuery` in `city-data.mjs`) und Wikidata liefern `area` (Parkfläche in m², grob aus der Bounding-Box), `noise` (Viertelzeilen: Meter Hauptstraße, Gleis und Straßenbaustelle im Umkreis von 200 m, je Baustellenfläche 300 m dazu, 1 bis 101), `late` (Bar oder Club bis mindestens 2 Uhr laut `opening_hours`), `fame` (Zahl der Wikidata-Sitelinks) und `coast` (Viertel einer Küstenstadt).

**Hangneigung** (Spalte `slope`, Viertelzeilen: 1 + typische Steigung in Prozent im Umkreis von 500 m), gerechnet von [`scripts/slope.mjs`](../../scripts/slope.mjs) aus den [Terrain Tiles auf AWS](https://registry.opendata.aws/terrain-tiles/) (Format `skadi`). In Europa stammen sie aus SRTM (NASA, gemeinfrei) und EU-DEM („produced using Copernicus data and information funded by the European Union - EU-DEM layers“). Ohne neuen Abruf: `node scripts/slope.mjs [stadt]`.

## Welche Viertel-Ebene die Daten haben

Als Viertel gilt, was in OpenStreetMap als `place=suburb`, `neighbourhood` oder `quarter` mit Namen eingetragen ist. Welche Ebene Mitwirkende wählen, ist je Stadt verschieden; StayMatch gleicht das nicht aus:

- **Barcelona:** Der Eixample steht nur noch mit seinen Teilvierteln (Dreta, Antiga und Nova Esquerra) da; der Bezirkseintrag zählt nicht als Viertel. Die fünf Viertel mit „Poblenou“ im Namen sind eigene amtliche Viertel.
- **Budapest:** Außenbezirke über 6 km vom Zentrum, die Stadthälften „Buda“ und „Pest“ und Wohnsiedlungen (Lakótelep, Lakópark) zählen nicht als Viertel.
- **Lissabon:** sehr feine Unterteilung in kleine Freguesias.
- **Paris:** Die Arrondissements zählen nicht als Viertel; Quartiers und kleine Inseln (Îlots) stehen nebeneinander.
- Manche bekannte Gegenden fehlen als eigener Eintrag (z. B. Príncipe Real in Lissabon, Canal Saint-Martin in Paris). Sie zählen über die Orte in der Nähe trotzdem mit, werden aber nicht als Viertel vorgeschlagen.

Die Stadtseiten filtern wie die App: Viertel mit weniger als 10 Orten im Umkreis (800 m) oder mehr als 6 km vom Zentrum erscheinen nicht, und keine zwei empfohlenen Viertel liegen näher als 1,2 km beieinander. `npm run check:data` warnt bei auffälligen Anteilen (unbenannte Gärten und Spielplätze, Viertel mit wenigen Orten, doppelte Namen).

## Abrufdaten je Stadt

<!-- staedte:start -->
| Stadt | Datei | Abruf | Zeilen |
| --- | --- | --- | --- |
| Amsterdam | `amsterdam.json` | 2026-11-13 | 7906 |
| Antwerpen | `antwerpen.json` | 2026-11-14 | 3851 |
| Barcelona | `barcelona.json` | 2026-11-13 | 16483 |
| Berlin | `berlin.json` | 2026-11-13 | 20573 |
| Bologna | `bologna.json` | 2026-11-14 | 3165 |
| Brüssel | `brussel.json` | 2026-11-14 | 7115 |
| Budapest | `budapest.json` | 2026-11-13 | 9173 |
| Lissabon | `lissabon.json` | 2026-11-13 | 7870 |
| Madrid | `madrid.json` | 2026-11-13 | 26980 |
| Málaga | `malaga.json` | 2026-11-14 | 3008 |
| Palma | `palma.json` | 2026-11-14 | 2765 |
| Paris | `paris.json` | 2026-11-13 | 28155 |
| Prag | `prag.json` | 2026-11-13 | 13494 |
| Rom | `rom.json` | 2026-11-13 | 10556 |
| Salzburg | `salzburg.json` | 2026-11-14 | 1403 |
| Warschau | `warschau.json` | 2026-11-14 | 8437 |
| Wien | `wien.json` | 2026-11-13 | 13681 |
| Zürich | `zurich.json` | 2026-11-14 | 5603 |
<!-- staedte:end -->

## English

The JSON files in this folder contain places and neighbourhoods from OpenStreetMap. © OpenStreetMap contributors, available under the Open Database License (ODbL) 1.0. They are a derivative database: if you change and share them, you must share them under the ODbL and credit OpenStreetMap. The project code (MIT) is separate. They are built with `scripts/prefetch-cities.mjs` and `scripts/city-data.mjs` as described above (one Nominatim lookup, one Overpass query per city, coordinates rounded to 5 digits, points outside the search box dropped, `place` kept only for real neighbourhoods). The table above lists the retrieval date per city.

## Preise je Viertel (`web/price-data.js`)

Mediane je Viertel aus [Inside Airbnb](https://insideairbnb.com/get-the-data/), Lizenz [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Gerechnet mit `scripts/airbnb-prices.mjs` (nur ganze Unterkünfte, Umkreis 800 m, ab 20 Inseraten je Viertel); gespeichert werden keine einzelnen Inserate. Solange die Datei leer ist, zeigt die App die geschätzte Preislage.
