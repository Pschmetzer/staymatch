// R6-142 bis R6-152: Titel, Import, Export-Menü, CSV, Brücke, Domains. Synthetische Seiten, kein echtes Airbnb.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path');
const D = require('./helpers/dom.js');
const skip = !D.JSDOM && 'jsdom nicht installiert (npm install --prefix tests)';
const { makePage, chromeMock, until } = D;
test.after(D.closeAll);

for (const [og, want] of [
  ['Loft am Park - Wohnungen zur Miete in Berlin, Berlin, Deutschland - Airbnb', 'Loft am Park'],
  ['Loft - mit Balkon - Ferienwohnungen in Berlin – Airbnb', 'Loft - mit Balkon'],
  ['Loft - mit Balkon - Airbnb', 'Loft - mit Balkon'],
  ['Loft - mit Balkon', 'Loft - mit Balkon'],
]) {
  test(`R6-142: Titel „${og}“`, { skip }, async () => {
    const chrome = chromeMock();
    makePage({ head: `<meta property="og:title" content="${og}">`, body: `<meta property="og:title" content="${og}"><main></main>`, url: 'https://www.airbnb.de/rooms/12345', chrome });
    await until(() => chrome.data['l:12345']);
    assert.equal(chrome.data['l:12345'].title, want);
  });
}
