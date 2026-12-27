// „Beispiel ansehen“ auf der Startseite (dc-task:1911593904): Barcelona-Link mit Ergebnis aus den Vorab-Daten
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { bootApp, until, hasDom, web } = require('./helpers/app-dom.js');

for (const [page, app] of [['index.html', '/app'], ['en.html', '/en/app']]) {
  const link = fs.readFileSync(path.join(web, page), 'utf8').match(/<a id="demo" href="([^"]+)"/)?.[1].replaceAll('&amp;', '&');

  test(`${page}: der Beispiel-Link zeigt Barcelona-Ergebnisse ohne Anfrage ins Netz`, { skip: !hasDom && 'jsdom fehlt' }, async () => {
    assert.ok(link?.startsWith(app + '#t='), 'Link auf der Startseite');
    const w = bootApp({ url: 'http://localhost/app' + link.slice(app.length) });
    w.eval(fs.readFileSync(path.join(web, 'app-trips.js'), 'utf8')); // Gast-Modus für Gruppen-Links
    await until(() => w.document.getElementById('results').textContent.trim());
    assert.equal(w.document.getElementById('city').value, 'Barcelona');
    await new Promise(r => setTimeout(r, 200));
    assert.equal(w.document.getElementById('guest'), null, 'keine Einladung an Besucher des Beispiels');
    assert.equal(w.document.getElementById('f').hidden, false);
    assert.deepEqual(w.requests.filter(u => !/^\/?data\//.test(u)), [], 'nur Vorab-Daten');
    assert.deepEqual(w.errors, []);
    w.close();
  });
}
