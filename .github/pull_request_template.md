## Was ändert sich und warum?

## Issue oder Roadmap-Punkt (falls zutreffend)
<!-- z. B. „Closes #12“ oder „ROADMAP 3“. Alte Ideen-Nummern nur mit Datei-Präfix, z. B. R6-447 (Liste in CONTRIBUTING.md). -->

## Geprüft
- [ ] `npm test && npm run check` (vorher einmal `npm ci --prefix tests --ignore-scripts` für jsdom)
- [ ] Nach Änderungen in `shared/`: `node scripts/sync-core.mjs` ausgeführt und die Kopien mitcommittet
- [ ] Keine neuen Abhängigkeiten, keine neuen Fremdhosts (sonst CSP in `web/vercel.json` und `PRIVACY.md` angepasst)
- [ ] Keine persönlichen Daten in Code, Tests oder Beschreibung

## Nicht vergessen (nicht Zutreffendes streichen)
- [ ] CHANGELOG ergänzt, wenn Nutzer die Änderung merken (danach `npm run feed`)
- [ ] `web/index.html` und `web/en.html` gleichzeitig geändert
- [ ] Screenshot bei UI-Änderung
