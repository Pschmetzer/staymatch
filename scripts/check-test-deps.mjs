// Läuft als „pretest“ vor npm test: ohne jsdom würden die DOM-Tests still übersprungen.
import { existsSync } from 'node:fs';

if (!existsSync(new URL('../tests/node_modules/jsdom/package.json', import.meta.url))) {
  console.error('Abbruch: jsdom fehlt, die DOM-Tests würden übersprungen. Einmal ausführen: npm ci --prefix tests --ignore-scripts');
  process.exit(1);
}
