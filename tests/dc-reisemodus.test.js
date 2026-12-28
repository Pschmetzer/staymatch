// IDEEN 500–505: Reisemodus im Viertel-Finder. Orte erst auf Knopfdruck, Rangfolge bleibt.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { bootApp, search, until, web, hasDom } = require('./helpers/app-dom.js');
const dom = { skip: hasDom ? false : 'jsdom fehlt (cd tests && npm ci)' };

// boot(elements): elements(q) liefert die Overpass-Antwort, ohne Argument schlägt die Abfrage fehl
async function boot(elements) {
  const asked = [];
  const w = bootApp({ fetch: async (u, o) => {
    if (!/interpreter/.test(u)) return;
    const q = decodeURIComponent(o.body); asked.push(q);
    if (!elements) return { ok: false, status: 504 };
    return { ok: true, status: 200, json: async () => ({ elements: elements(q) }) };
  } });
  w.eval(fs.readFileSync(path.join(web, 'app-modus.js'), 'utf8') + '\n//# sourceURL=app-modus.js');
  await search(w, 'Wien');
  const $ = id => w.document.getElementById(id);
  const choose = v => { $('modeSel').value = v; $('modeSel').dispatchEvent(new w.Event('change', { bubbles: true })); };
  return { w, $, asked, choose };
}
// ein Ort genau am ersten Viertelpunkt der Abfrage
const atFirst = (q, tags) => { const [, lat, lon] = /around:\d+,([\d.-]+),([\d.-]+)\)/.exec(q); return { lat: +lat, lon: +lon, tags }; };

test('Ohne Knopfdruck keine Abfrage; Barrierefrei zählt je Viertel und lässt die Rangfolge stehen', dom, async () => {
  const { w, $, asked, choose } = await boot(q => [atFirst(q, { highway: 'elevator' }), atFirst(q, { amenity: 'cafe', wheelchair: 'yes', name: 'Café <b>Rampe</b>' }), atFirst(q, { amenity: 'cafe', wheelchair: 'no' })]);
  const names = () => [...w.document.querySelectorAll('#results h3')].map(h => h.textContent);
  const before = names();
  assert.equal($('modus').hidden, false);
  choose('access');
  assert.equal(asked.length, 0);
  $('modeGo').click();
  await until(() => $('modeOut').children.length);
  assert.equal($('modeOut').children.length, Math.min(5, before.length));
  const first = $('modeOut').children[0].textContent;
  assert.match(first, /Aufzüge: 1/);
  assert.match(first, /Lokale mit Rollstuhlzugang: 1 \(Café <b>Rampe<\/b>\)/);
  assert.match(first, /Treppen auf Fußwegen: 0/);
  assert.equal($('modeOut').querySelector('b b'), null);
  assert.deepEqual(names(), before);
  choose('');
  assert.equal($('modeOut').children.length, 0);
  assert.deepEqual(w.errors, []);
});

test('Barrierefrei bietet den Wunsch „Wenig Treppen“ an', dom, async () => {
  const { w, $, choose } = await boot(() => []);
  choose('access');
  $('modeWish').querySelector('button').click();
  assert.ok(w.SMApp.wishes().includes('stairs'));
  assert.equal($('modeWish').hidden, true);
});

test('Fehler der Server: Meldung, Knopf bleibt bedienbar', dom, async () => {
  const { $, choose } = await boot();
  choose('access'); $('modeGo').click();
  await until(() => /konnten nicht/.test($('modeMsg').textContent));
  assert.equal($('modeGo').disabled, false);
});

test('Digital Nomad zählt Coworking und WLAN-Cafés und bietet den WLAN-Wunsch an', dom, async () => {
  const { w, $, choose } = await boot(q => [atFirst(q, { office: 'coworking', name: 'Betahaus' }), atFirst(q, { amenity: 'cafe', internet_access: 'wlan' }), atFirst(q, { amenity: 'cafe' })]);
  choose('nomad'); $('modeGo').click();
  await until(() => $('modeOut').children.length);
  assert.match($('modeOut').children[0].textContent, /Coworking: 1 \(Betahaus\)/);
  assert.match($('modeOut').children[0].textContent, /Cafés mit WLAN: 1/);
  assert.match($('modeWish').textContent, /Gutes WLAN/);
  $('modeWish').querySelector('button').click();
  assert.ok(w.SMApp.wishes().includes('wifi'));
});

test('Mit Kindern zählt Spielplätze, Wickeltische, stufenfreie Stationen und abendlichen Lärm', dom, async () => {
  const { $, asked, choose } = await boot(q => [atFirst(q, { leisure: 'playground' }), atFirst(q, { amenity: 'toilets', changing_table: 'yes' }), atFirst(q, { railway: 'station', wheelchair: 'yes' }), atFirst(q, { amenity: 'pub' })]);
  choose('kids'); $('modeGo').click();
  await until(() => $('modeOut').children.length);
  for (const re of [/Spielplätze: 1/, /Wickelmöglichkeiten: 1/, /Stufenfreie Stationen: 1/, /Bars und Clubs \(abends oft laut\): 1/]) assert.match($('modeOut').children[0].textContent, re);
  assert.match(asked[0], /\["changing_table"="yes"\]/);
});

test('Mit Hund zählt Hundeparks und Tierärzte, ohne Wunsch-Knopf; neue Suche leert die Liste', dom, async () => {
  const { w, $, choose } = await boot(q => [atFirst(q, { leisure: 'dog_park' }), atFirst(q, { amenity: 'veterinary', name: 'Praxis Pfote' }), atFirst(q, { dog: 'no' })]);
  choose('pets'); $('modeGo').click();
  await until(() => $('modeOut').children.length);
  const first = $('modeOut').children[0].textContent;
  assert.match(first, /Hundewiesen und -parks: 1/);
  assert.match(first, /Tierärzte: 1 \(Praxis Pfote\)/);
  assert.match(first, /Orte, die Hunde erlauben: 0/);
  assert.equal($('modeWish').hidden, true);
  await search(w, 'Prag');
  assert.equal($('modeOut').children.length, 0);
});
