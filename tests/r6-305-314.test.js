// R6-306 bis R6-314: Viertel-Finder (Familienhinweis, Karte, Kontrast, Handy, Stärken)
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { bootApp, tick, hasDom, web } = require('./helpers/app-dom.js');

const read = f => fs.readFileSync(path.join(web, f), 'utf8');
const set = (w, id, v) => { const el = w.document.getElementById(id); el.value = v; el.dispatchEvent(new w.Event('input', { bubbles: true })); el.dispatchEvent(new w.Event('change', { bubbles: true })); };

test('R6-306: Kinder ohne Familie-Typ: Hinweis mit Knopf, der nur das Kinder-Gewicht setzt', { skip: !hasDom }, async () => {
  const w = bootApp(), $ = id => w.document.getElementById(id);
  assert.equal($('kidsHint').hidden, true, 'ohne Kinder kein Hinweis');
  set(w, 'kids', '2');
  assert.equal($('kidsHint').hidden, false);
  assert.match($('kidsHint').textContent, /Spielplätze/);
  $('kidsFamily').click();
  const p = JSON.parse(w.localStorage.getItem('sm_people'))[0];
  assert.equal(p.type, 'sights', 'Typ bleibt');
  assert.equal(p.custom.kids, 1);
  assert.equal(p.custom.sights, 1, 'andere Gewichte bleiben');
  assert.equal($('kidsHint').hidden, true);
  $('undoBtn').click();
  assert.equal(JSON.parse(w.localStorage.getItem('sm_people'))[0].custom, undefined, 'Rückgängig');
  assert.equal($('kidsHint').hidden, false);
});

test('R6-306: mit Familie in der Gruppe oder nur Babys kein Hinweis; in Gruppen mit Namen', { skip: !hasDom }, async () => {
  const fam = bootApp({ storage: { sm_people: [{ name: 'A', type: 'party' }, { name: 'B', type: 'family' }] } });
  set(fam, 'kids', '1');
  assert.equal(fam.document.getElementById('kidsHint').hidden, true);
  const group = bootApp({ storage: { sm_people: [{ name: 'Ada', type: 'party' }, { name: 'Ben', type: 'chill' }] } });
  set(group, 'babys', '1');
  assert.equal(group.document.getElementById('kidsHint').hidden, true, 'Babys brauchen keine Spielplätze');
  set(group, 'kids', '1');
  assert.equal(group.document.getElementById('kidsFamily').textContent, 'Ja, für Ada');
});
