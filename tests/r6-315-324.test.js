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

const SM = require('../web/scoring.js') && globalThis.StayMatch;
function sample(n = 3) {
  const areas = Array.from({ length: n }, (_, i) => ({ name: 'V' + i, lat: 41.38 + i * 0.03, lon: 2.17 }));
  const pois = [];
  areas.forEach((a, i) => { for (let k = 0; k < 40; k++) pois.push({ lat: a.lat + k * 1e-5, lon: a.lon, cat: ['food', 'chill', 'party', 'transit'][k % 4], name: `p${i}-${k}`, tags: {} }); });
  SM.scoreAreas(areas, pois); SM.annotateCentre(areas, { lat: 41.38, lon: 2.17, name: 'Barcelona' });
  return { areas, pois };
}
const card = (lux, i = 1) => {
  const { areas, pois } = sample();
  const ppl = [{ name: 'Du', type: 'chill' }].map(p => ({ ...p, w: SM.weightsOf(p) }));
  for (const a of areas) a.group = SM.groupScore(a.norm, ppl);
  const a = areas[i];
  const v = { ranked: areas, pois, ppl, r: 800, pool: areas, byTotal: areas, stats: {}, medCentre: 0, awards: areas.map(() => []), minDist: 1200, relevant: [] };
  a.group.total = areas[0].group.total - 5; a.norm.sights = 0; a.norm.party = 0;
  return SM.cardHtml(a, i, v, { url: 'x', key: 'k', fav: false, cmp: false, sortMode: 'fair', lux });
};

test('R6-317: bei „Luxus“ kein Geheimtipp, dafür die Budget-Passung', () => {
  assert.match(card(null), /Geheimtipp/);
  const poor = card({ perRoom: 40, idx: 0.5 });
  assert.ok(!/Geheimtipp/.test(poor));
  assert.match(poor, /bfit badge thin/);
  assert.match(card({ perRoom: 900, idx: 0.5 }), /bfit badge tip/);
  assert.match(card({ perRoom: 0, idx: 0.5 }), /class="bfit" hidden/);
  assert.ok(SM.luxNeed(3, 1) > SM.luxNeed(1, 0));
});

test('R6-318: Wunsch „Ruhig“ gewichtet Nachtleben bei allen leicht negativ', () => {
  assert.strictEqual(SM.quietWish({ party: 0, chill: 1 }).party, -0.3);
  assert.strictEqual(SM.quietWish({ party: 1 }).party, 0.7);
  assert.strictEqual(SM.quietWish({ party: -0.8 }).party, -1);
  assert.match(read('web/app.js'), /wishes\.includes\('quiet'\) \? SM\.quietWish\(w\) : w/);
});

test('R6-319: die Mini-Balken sagen, wie sie zu lesen sind', () => {
  assert.match(card(null), /nicht linear: Ein halber Balken/);
});

test('R6-320: Fairness-Regler steckt in #fairBox und ist allein ausgeblendet', () => {
  for (const f of ['web/app.html', 'web/en/app.html']) assert.match(read(f), /<div id="fairBox">\s*<label for="fair">[\s\S]*?id="fairOut"><\/div>\s*<\/div>/);
  assert.match(read('web/app.js'), /\$\('fairBox'\)\.hidden = solo\(\)/);
});

test('R6-321: Vergleich nennt Bahn, Zentrum und Preislage', () => {
  const g = { scores: [50], total: 50 };
  const a = { counts: {}, group: g, nearest: { transit: 180 }, centerDist: 3000, tier: 3 };
  const b = { counts: {}, group: g, nearest: { transit: null }, centerDist: 900, tier: 1 };
  const f = SM.compareAreas(a, b, [{ name: 'Du', type: 'sights' }]).facts;
  assert.deepStrictEqual([f.transit.win, f.center.win, f.tier.win], [1, 2, 0]);
  assert.strictEqual(f.transit.b, null);
});

test('R6-322: der Vergleich sucht in allen passenden Vierteln, nicht nur in den angezeigten', () => {
  assert.match(read('web/app.js'), /const A = okAreas\.find\(/);
});

test('R6-323: Haken-Zeilen und summary sind am Handy mindestens 44 px hoch', () => {
  for (const f of ['web/app.html', 'web/en/app.html']) assert.match(read(f), /@media \(max-width:900px\) \{ summary \{ min-height:44px;[^\n]*\.wishes label, \.cmp,[^\n]*\{ min-height:44px/);
});
