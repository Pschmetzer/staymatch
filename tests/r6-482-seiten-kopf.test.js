// R6-482: jede Seite unter web/ hat Titel, genau ein <h1> und, wenn indexierbar, Beschreibung und canonical auf sich selbst.
const test = require('node:test');
const assert = require('node:assert/strict');
const { pages } = require('./helpers/seiten.js');

test('Titel, Beschreibung, genau ein h1 und canonical gegen die eigene Adresse', () => {
  const all = pages();
  assert.ok(all.length > 40, `nur ${all.length} Seiten gefunden`);
  for (const p of all) {
    assert.ok(/<title>[^<]{5,}<\/title>/.test(p.head), `${p.file}: Titel fehlt`);
    if (p.file !== 'widget.html') assert.equal((p.body.match(/<h1[\s>]/g) || []).length, 1, `${p.file}: genau ein <h1>`); // widget ist ein Einbettungs-Baustein
    if (p.canonical !== undefined) assert.equal(p.canonical, p.url, `${p.file}: canonical`);
    if (p.noindex) continue;
    assert.ok(p.meta('name', 'description')?.length >= 40, `${p.file}: Beschreibung fehlt oder ist zu kurz`);
    assert.ok(p.canonical, `${p.file}: canonical fehlt`);
  }
});
