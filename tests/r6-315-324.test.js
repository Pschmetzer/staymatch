// R6-315 bis R6-324
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const vm = require('node:vm');
const read = f => fs.readFileSync(require('node:path').join(__dirname, '..', f), 'utf8');

test('R6-315: Suchleiste bleibt am Handy angeheftet und löst sich nur bei offener Tastatur', () => {
  assert.ok(!/@media \(max-width:900px\)[^\n]*\.stickybar \{ position:static/.test(read('web/app.html')));
  const listeners = {}, classes = new Set();
  const vv = { height: 700, scale: 1, addEventListener: (k, f) => { listeners['vv' + k] = f; } };
  const sandbox = {
    window: { visualViewport: vv, StayMatchI18n: null }, innerHeight: 700, innerWidth: 390,
    document: { activeElement: null, querySelector: () => ({ classList: { toggle: (c, on) => { if (on) classes.add(c); else classes.delete(c); } } }) },
    addEventListener: (k, f) => { listeners[k] = f; },
  };
  const src = read('web/app-ui.js');
  vm.runInNewContext(src.slice(src.indexOf('// Angeheftete Suchleiste')), sandbox);
  sandbox.document.activeElement = { tagName: 'INPUT', type: 'search' };
  vv.height = 380; listeners.vvresize();
  assert.ok(classes.has('kb'), 'Tastatur offen');
  sandbox.document.activeElement = { tagName: 'INPUT', type: 'checkbox' }; listeners.focusin();
  assert.ok(!classes.has('kb'), 'ein Haken öffnet keine Tastatur');
});

test('R6-316: je Stadt Anzahl guter Viertel und Streuung in der Gruppe', () => {
  const V = require('../web/vergleich.js'), idx = JSON.parse(read('web/data/index.json'));
  const files = ['lissabon', 'rom'].map(c => String(idx[c]).replace(/\?.*$/, ''));
  const cities = files.map(f => V.prepare(f, JSON.parse(read('web/data/' + f))));
  V.poolNorms(cities);
  for (const r of V.rankCities(cities, [{ name: 'Lena', type: 'party' }, { name: 'Tom', type: 'chill' }])) {
    assert.ok(Number.isInteger(r.good) && r.good >= 0 && r.good <= r.areaCount, r.name);
    assert.ok(r.spread.min === r.weakest.score && r.spread.max >= r.spread.min);
    assert.match(V.TX.de.good(r.good), /Viertel/);
    assert.match(V.TX.en.spread(r.spread.min, r.spread.max), /ranges from/);
  }
  assert.strictEqual(V.rankCities(cities, [{ name: 'Du', type: 'sights' }])[0].spread, null);
});
