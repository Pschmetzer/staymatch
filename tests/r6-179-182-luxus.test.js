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
