// R6-179 bis R6-182: Der Wunsch „Luxus“ wirkt im Viertel-Finder sichtbar.
const test = require('node:test');
const assert = require('node:assert/strict');
const { bootApp, until, search, hasDom } = require('./helpers/app-dom.js');
const dom = { skip: !hasDom && 'jsdom nicht installiert (npm install --prefix tests)' };

const wish = (w, on) => { const c = w.document.querySelector('#wishes input[value="luxury"]'); c.checked = on; c.dispatchEvent(new w.Event('change')); };

test('R6-179: der Haken „Luxus“ ändert die Ergebnisse sofort sichtbar', dom, async () => {
  const w = bootApp({ storage: { sm_wishes: [] } });
  const summary = () => w.document.getElementById('resSummary').textContent;
  await search(w, 'Wien');
  assert.doesNotMatch(summary(), /Luxus/);
  wish(w, true);
  await until(() => /✨ Luxus: /.test(summary()));
  wish(w, false);
  await until(() => !/Luxus/.test(summary()));
  assert.deepEqual(w.errors, []);
});

test('R6-180: Typ „Luxus/Komfort“ ist wählbar, wird aus Text erkannt und übersteht den Teilen-Link', dom, async () => {
  const w = bootApp({ storage: { sm_people: [{ name: 'Du', type: 'luxury' }] } });
  const SM = w.StayMatch, sel = w.document.querySelector('#people select');
  assert.equal(sel.selectedOptions[0].textContent, '✨ Luxus/Komfort');
  assert.deepEqual({ ...SM.PRESETS.luxury.w }, { ...SM.PRESETS.luxury.w, food: 0.8, shop: 0.7, sights: 0.6, chill: 0.5, party: -0.2, transit: 0.2 });
  assert.equal(SM.parseGroup('Lena Luxus, Tom comfort').map(p => p.type).join(), 'luxury,luxury');
  assert.equal(SM.cleanPerson({ name: 'A', type: 'luxury' }).type, 'luxury');
  await search(w, 'Wien');
  assert.ok(w.document.getElementById('results').children.length > 0);
  assert.deepEqual(w.errors, []);
});

test('R6-181: Luxus-Orte zählen als Kategorie, in der Wertung und in der Preislage', dom, async () => {
  const w = bootApp();
  const SM = w.StayMatch, C = w.StayMatchCore, cats = tags => [...SM.categoriesOf(tags)];
  for (const [k, v] of [['shop', 'jewelry'], ['shop', 'fashion'], ['shop', 'boutique'], ['leisure', 'golf_course'], ['amenity', 'casino'], ['amenity', 'theatre']]) {
    assert.ok(cats({ [k]: v }).includes('lux'), `${k}=${v}`);
    assert.ok(C.overpassQuery([1, 2, 3, 4]).includes(v), v);
  }
  assert.equal(SM.PRESETS.luxury.w.lux, 0.8);
  assert.equal(SM.PRESETS.party.w.lux, 0);
  // gleiche Lage, nur die Luxus-Orte unterscheiden sich: die Preislage steigt
  const centre = { name: 'Testort', lat: 0, lon: 0 };
  const area = (lat, lux) => ({ lat, lon: 0, norm: { lux, sights: 0.6 }, counts: {}, nearest: {} });
  const areas = [area(0.0095, 0), area(-0.0095, 1), area(0.02, 0)];
  SM.annotateCentre(areas, centre);
  assert.ok(areas[1].tier > areas[0].tier, `${areas[1].tier} > ${areas[0].tier}`);
});

test('R6-182: Sortierung „Gehobene Lage“ (tier absteigend), bei Luxus vorgewählt, eigene Wahl bleibt', dom, async () => {
  const w = bootApp({ storage: { sm_wishes: ['luxury'] } });
  const SM = w.StayMatch, sel = () => w.document.getElementById('sort');
  const area = (name, tier, total) => ({ name, tier, group: { total } });
  assert.equal(SM.sortAreas([area('a', 1, 90), area('b', 3, 50), area('c', 3, 70)], 'upscale').map(a => a.name).join(), 'c,b,a');
  await search(w, 'Wien');
  assert.equal(sel().value, 'upscale');
  assert.equal(sel().selectedOptions[0].textContent, 'Gehobene Lage (Schätzung)');
  wish(w, false);
  await until(() => sel().value === 'fair');
  wish(w, true);
  await until(() => sel().value === 'upscale');
  sel().value = 'center'; sel().dispatchEvent(new w.Event('change'));
  wish(w, false);
  await until(() => !/Luxus/.test(w.document.getElementById('resSummary').textContent));
  assert.equal(sel().value, 'center');
  assert.deepEqual(w.errors, []);
});

test('R6-182: ohne Luxus bleibt die Standard-Sortierung', dom, async () => {
  const w = bootApp();
  await search(w, 'Wien');
  assert.equal(w.document.getElementById('sort').value, 'fair');
});
