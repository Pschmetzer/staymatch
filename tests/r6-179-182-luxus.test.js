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
