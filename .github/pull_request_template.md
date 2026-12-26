## Was ändert sich und warum?

## Ideen-Nummern (falls zutreffend)
<!-- Mit Datei-Präfix, z. B. R6-447: die Nummern wiederholen sich zwischen den IDEEN*.md-Dateien (Liste in CONTRIBUTING.md). -->

## Geprüft
- [ ] `npm test && npm run check` (vorher einmal `npm ci --prefix tests --ignore-scripts` für jsdom)
- [ ] Nach Änderungen in `shared/`: `node scripts/sync-core.mjs` ausgeführt und die Kopien mitcommittet
- [ ] Keine neuen Abhängigkeiten, keine neuen Fremdhosts (sonst CSP in `web/vercel.json` und `PRIVACY.md` angepasst)
- [ ] Keine persönlichen Daten in Code, Tests oder Beschreibung

## Nicht vergessen (nicht Zutreffendes streichen)
- [ ] CHANGELOG ergänzt, wenn Nutzer die Änderung merken (danach `npm run feed`)
- [ ] `web/index.html` und `web/en.html` gleichzeitig geändert
- [ ] Screenshot bei UI-Änderung
