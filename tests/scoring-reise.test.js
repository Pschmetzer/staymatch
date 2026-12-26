// Backlog IDEEN 247–256: Rechnungen in web/reise.js und Anzeige in web/reise-ui.js.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const T = require('../web/reise.js');
const { bootApp, search, tick, hasDom, web } = require('./helpers/app-dom.js');
const dom = { skip: !hasDom && 'jsdom nicht installiert (npm ci --prefix tests)' };
const boot = opt => {
  const w = bootApp(opt);
  // reise.js lädt in der Seite vor app.js; hier reicht danach, weil app.js sie erst beim Zeichnen braucht
  for (const f of ['reise.js', 'reise-ui.js']) w.eval(fs.readFileSync(path.join(web, f), 'utf8') + `\n//# sourceURL=${f}`);
  return w;
};
const choose = (w, id, v) => { const el = w.document.getElementById(id); el.value = v; el.dispatchEvent(new w.Event('change', { bubbles: true })); };

test('Anlass-Vorlagen: allein gibt es die Standardgruppe, sonst bleiben Namen und Anzahl', () => {
  const name = n => `Person ${n}`;
  assert.equal(T.occasionGroup('bachelor', [{ name: 'Du' }], name).people.length, 6);
  assert.deepEqual(T.occasionGroup('couple', [{ name: 'Du' }], name).people, [{ name: 'Du', type: 'romantic' }, { name: 'Person 2', type: 'romantic' }]);
  const own = T.occasionGroup('birthday', [{ name: 'Lena' }, { name: 'Tom' }, { name: 'Mia' }], name);
  assert.deepEqual(own.people.map(p => p.name), ['Lena', 'Tom', 'Mia']);
  assert.equal(T.occasionGroup('family', [{ name: 'Du' }], name).kids, 2);
  assert.equal(T.occasionGroup('', [], name), null);
  assert.equal(T.occasionGroup('__proto__', [], name), null);
});

test('Anlass wählen setzt Gruppe, Wünsche und Kinder; Rückgängig stellt alles wieder her', dom, async () => {
  const w = boot(), $ = id => w.document.getElementById(id);
  choose(w, 'occasion', 'family');
  await tick(5);
  assert.equal($('people').querySelectorAll('.person').length, 2);
  assert.equal($('kids').value, '2');
  assert.ok(w.document.querySelector('#wishes input[value="quiet"]').checked);
  $('undoBtn').click();
  assert.equal($('people').querySelectorAll('.person').length, 1);
  assert.equal($('kids').value, '0');
  assert.ok(!w.document.querySelector('#wishes input[value="quiet"]').checked);
  assert.equal(JSON.parse(w.localStorage.getItem('sm_occasion')), 'family');
});
