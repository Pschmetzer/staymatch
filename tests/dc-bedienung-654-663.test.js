'use strict';
// Viertel-Finder, Bedienung (IDEEN 654–663)
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { bootApp, search, until, tick, hasDom, web } = require('./helpers/app-dom.js');
const opt = { skip: !hasDom && 'jsdom fehlt' };
const get = w => id => w.document.getElementById(id);
const dump = w => Object.fromEntries(Object.keys(w.localStorage).map(k => [k, w.localStorage.getItem(k)]));

test('654: nach dem Neuladen steht das letzte Ergebnis wieder da, ohne neue Abfrage', opt, async () => {
  const a = bootApp();
  await search(a, 'Barcelona');
  const first = get(a)('results').querySelector('h3, h2, b').textContent;
  const b = bootApp({ storage: dump(a) });
  await until(() => get(b)('results').children.length > 0);
  assert.equal(get(b)('results').querySelector('h3, h2, b').textContent, first);
  assert.ok(b.requests.every(u => /^\/?data\//.test(u) || u.startsWith('http://localhost/data/')), b.requests.join(' '));
});

test('654: ohne frühere Suche oder mit anderer Stadt im Feld passiert nichts', opt, async () => {
  for (const storage of [{ sm_form: { c: 'Barcelona' } }, { sm_form: { c: 'Rom' }, sm_last: { city: 'barcelona', key: null } }, { sm_form: { c: 'Nirgendwo' }, sm_last: { city: 'nirgendwo', key: 'sm_osm4_weg', geo: { name: 'x' } } }]) {
    const w = bootApp({ storage });
    await tick(60);
    assert.equal(get(w)('results').children.length, 0);
    assert.deepEqual(w.requests.filter(u => /^https?:/.test(u)), []);
  }
});

test('654: live geladene Stadt kommt aus dem Tageszwischenspeicher, ohne Nominatim und Overpass', opt, async () => {
  require('../web/core.js'); require('../web/i18n.js'); require('../web/scoring.js');
  const C = globalThis.StayMatchCore, d = globalThis.StayMatch.fromFile(JSON.parse(fs.readFileSync(path.join(web, 'data', 'salzburg.json'), 'utf8')));
  const key = 'sm_osm4_test', cache = { t: Date.now() - 3600e3, fields: C.FIELDS, rows: d.rows.map(r => C.FIELDS.map(f => r[f] || '')) };
  const w = bootApp({ storage: { sm_form: { c: 'Testdorf' }, sm_last: { city: 'testdorf', key, geo: d.geo }, [key]: cache } });
  await until(() => get(w)('results').children.length > 0);
  assert.deepEqual(w.requests.filter(u => /^https?:/.test(u)), []);
  assert.equal(w.document.activeElement, w.document.body, 'kein Fokus-Sprung beim Wiederherstellen');
});
