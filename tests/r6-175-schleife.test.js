// R6-175: Plaketten und Panel sind eigene DOM-Änderungen und dürfen den Router nicht erneut auslösen.
const test = require('node:test');
const assert = require('node:assert/strict');
const D = require('./helpers/dom.js');
const skip = !D.JSDOM && 'jsdom nicht installiert (npm install --prefix tests)';
test.after(D.closeAll);

const DEBOUNCE = 5, QUIET = 150;
// route() ruft bei jedem Durchlauf SMC.search.handle() auf; darüber zählen wir die Durchläufe
async function setup() {
  const page = D.makePage({ body: D.searchBody(), test: { debounce: DEBOUNCE, diagDelay: 60000 } });
  await D.until(() => D.shadow(page.doc, 'sm-search')?.querySelector('.item'));
  await D.sleep(QUIET);
  const SMC = page.w.StayMatchContent, handle = SMC.search.handle;
  let calls = 0;
  SMC.search.handle = () => { calls++; return handle(); };
  return { ...page, SMC, calls: () => calls };
}

const toggle = async (SMC, showBadges) => { SMC.settings.showBadges = showBadges; SMC.settingsListeners.forEach(f => f(SMC.settings)); await D.sleep(QUIET); };

test('R6-175: nach Panelbau und applyBadges läuft route() nicht von selbst weiter', { skip }, async () => {
  const { doc, SMC, calls } = await setup();
  await toggle(SMC, false); // entfernt die Plaketten: höchstens ein Nachlauf, keine Schleife
  assert.ok(calls() <= 1, `${calls()} Läufe nach dem Entfernen`);
  const before = calls();
  await toggle(SMC, true); // setzt Plaketten neu und baut das Panel neu
  SMC.panel('sm-room', 'Test', []); // neues Panel im Dokument
  await D.sleep(QUIET);
  assert.equal(doc.querySelectorAll('[data-staymatch-badge]').length, 4);
  assert.equal(calls(), before);
});

test('R6-175: ein Lauf über route() zählt genau einmal', { skip }, async () => {
  const { SMC, calls } = await setup();
  SMC.search.reset(); // erzwingt Panelbau und Plaketten
  SMC.route();
  await D.sleep(QUIET);
  assert.equal(calls(), 1);
});

test('R6-175: Gegenprobe – eine fremde Änderung löst genau einen Lauf aus', { skip }, async () => {
  const { doc, calls } = await setup();
  doc.querySelector('main').appendChild(doc.createElement('div'));
  await D.sleep(QUIET);
  assert.equal(calls(), 1);
});
