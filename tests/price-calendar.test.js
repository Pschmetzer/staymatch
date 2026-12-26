// Preis-Kalender (IDEEN 281) und günstigster Zeitraum (IDEEN 282) aus dem lokalen Preisprotokoll
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const D = require('./helpers/dom.js');
const P = require('../extension/pricecal.js');
const skip = !D.JSDOM && 'jsdom nicht installiert (npm install --prefix tests)';
test.after(D.closeAll);

const PATH = '/s/Gr%C3%A0cia--Barcelona/homes', KEY = PATH + '|€';
const E = (ci, med, o = {}) => ({ path: PATH, ci, nights: 4, med, cur: '€', at: Date.parse('2027-01-01'), ...o });

test('281: Orte aus dem Protokoll, Wunschlisten und kaputte Einträge zählen nicht', () => {
  const list = P.places([E('2027-05-03', 100), E('2027-05-10', 90), E('2027-05-03', 1, { path: '/wishlists/1' }), null, E('x', 5)]);
  assert.deepEqual(list.map(p => [p.name, p.n]), [['Gràcia, Barcelona', 2]]);
});

test('281: Kalender zeigt je Anreisetag die neueste Beobachtung und markiert günstig und teuer', () => {
  const c = P.monthCalendar([E('2027-05-03', 100), E('2027-05-03', 80, { at: Date.parse('2027-02-01') }), E('2027-05-10', 120), E('2027-05-17', 160), E('2027-06-01', 1)], KEY, '2027-05');
  const days = c.weeks.flat().filter(x => x && x.med);
  assert.deepEqual(days.map(x => [x.ci, x.med, x.level]), [['2027-05-03', 80, 'low'], ['2027-05-10', 120, null], ['2027-05-17', 160, 'high']]);
  assert.equal(c.weeks[0].indexOf(c.weeks[0].find(x => x)), 5); // 1. Mai 2027 ist ein Samstag
  assert.equal(P.monthCalendar([], KEY, 'mai'), null);
});

// Optionsseite mit nachgestelltem Speicher
function options(data) {
  const html = fs.readFileSync(path.join(D.EXT, 'options.html'), 'utf8').replace(/<script[^>]*><\/script>/g, '');
  const dom = new D.JSDOM(html, { runScripts: 'outside-only', url: 'chrome-extension://x/options.html' });
  const w = dom.window; w.chrome = D.chromeMock(data); D.track(w);
  for (const f of ['core.js', 'retention.js', 'import.js', 'pricecal.js', 'options.js']) w.eval(D.src(f));
  return { w, doc: w.document };
}
const nextMonth = () => { const n = new Date(), d = new Date(n.getFullYear(), n.getMonth() + 1, 1); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`; };

test('281: Optionsseite ohne Daten zeigt den Hinweis, mit Daten den Kalender', { skip }, async () => {
  const empty = options({});
  await D.until(() => empty.doc.getElementById('calBody').hidden === true);
  assert.equal(empty.doc.getElementById('calEmpty').hidden, false);
  const { doc } = options({ priceLog: [E(nextMonth() + '-05', 111)] });
  await D.until(() => doc.querySelector('#calOut table'));
  assert.match(doc.getElementById('calPlace').textContent, /Gràcia, Barcelona/);
  assert.match(doc.getElementById('calOut').textContent, /111 €/);
});
