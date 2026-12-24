// Viertel-Finder: Ankerpunkt in der Wertung, Ankunftswert mit Gepäck, Ruhe-Balken
const test = require('node:test');
const assert = require('node:assert/strict');
require('../web/scoring.js');
const SM = globalThis.StayMatch;

const mk = (name, lat, lon, party = 0.1) => ({ name, lat, lon, norm: { party, chill: 0.5, sights: 0.5, food: 0.5, transit: 0.5, shop: 0, sport: 0, kids: 0 }, counts: { party: 1, chill: 1, sights: 1, food: 1, transit: 1, shop: 0, sport: 0, kids: 0 }, nearest: { transit: 300 }, centerDist: 1000, tier: 2 });
const ppl = [{ name: 'A', type: 'sights' }].map(p => ({ ...p, w: SM.weightsOf(p) }));

test('annotateAnchor: Entfernung und Nähewert, ohne Ankerpunkt nichts', () => {
  const near = mk('Nah', 48.0, 11.0), far = mk('Fern', 48.05, 11.0); // 0 m und ca. 5,5 km
  SM.annotateAnchor([near, far], { lat: 48.0, lon: 11.0 });
  assert.equal(near.anchorDist, 0); assert.equal(near.norm.anchor, 1);
  assert.ok(far.anchorDist > 5000); assert.equal(far.norm.anchor, 0);
  assert.deepEqual(Object.keys(near.norm).includes('anchor'), false, 'nicht aufzählbar');
  SM.annotateAnchor([near, far], null);
  assert.equal(near.anchorDist, null); assert.equal(near.norm.anchor, undefined);
  SM.annotateAnchor([near], { lat: NaN, lon: 1 });
  assert.equal(near.anchorDist, null);
});

test('groupScore: der Ankerpunkt zählt zu 20 %, ohne ihn ändert sich nichts', () => {
  const a = mk('X', 48, 11), b = mk('Y', 48.05, 11);
  const base = SM.groupScore(a.norm, ppl).total;
  SM.annotateAnchor([a, b], { lat: 48.0, lon: 11.0 });
  const ga = SM.groupScore(a.norm, ppl).total, gb = SM.groupScore(b.norm, ppl).total;
  assert.equal(ga, Math.round(0.8 * base + 20));
  assert.equal(gb, Math.round(0.8 * base));
  assert.ok(ga > gb);
  SM.annotateAnchor([a, b], null);
  assert.equal(SM.groupScore(a.norm, ppl).total, base);
});

test('Ankunft mit Gepäck: Gehzeit ×1,3 bei 60 m/min, Wert 100 bis 600 m, 0 ab 3 km', () => {
  assert.equal(SM.arrivalMin(600), 13); assert.equal(SM.arrivalMin(0), 1);
  assert.equal(SM.arrivalScore(0), 100); assert.equal(SM.arrivalScore(600), 100);
  assert.equal(SM.arrivalScore(3000), 0); assert.equal(SM.arrivalScore(9000), 0);
  assert.ok(SM.arrivalScore(1500) > 0 && SM.arrivalScore(1500) < 100);
});

const view = (a, p) => ({ ranked: [a], pois: [], ppl: p, r: 800, pool: [a], stats: {}, medCentre: 1000, awards: [[]], minDist: 800, relevant: [], byTotal: [a] });
const card = (a, p, sortMode = 'fair') => SM.cardHtml(a, 0, view(a, p), { url: 'https://x', key: 'k', fav: false, cmp: false, sortMode });
const withGroup = (a, p) => { a.group = SM.groupScore(a.norm, p); a.delta = null; return a; };

test('Karte: Ruhe-Balken nur für Chill-Typen, Ruhig und Sortierung nach Ruhe; Ankunft nur mit Ankerpunkt', () => {
  const a = mk('X', 48, 11), chill = [{ name: 'C', type: 'chill' }].map(p => ({ ...p, w: SM.weightsOf(p) }));
  assert.ok(!card(withGroup(a, ppl), ppl).includes('Ruhe (geschätzt)'));
  assert.ok(card(withGroup(a, chill), chill).includes('Ruhe (geschätzt)'));
  assert.ok(card(withGroup(a, ppl), ppl, 'quiet').includes('Ruhe (geschätzt)'));
  assert.ok(!card(withGroup(a, ppl), ppl).includes('Ankunft mit Gepäck'));
  SM.annotateAnchor([a], { lat: 48.003, lon: 11.0 });
  const h = card(withGroup(a, ppl), ppl);
  assert.ok(h.includes('Ankunft mit Gepäck') && h.includes('zum Ankerpunkt'));
});

test('Ruhe-Balken folgt dem Lärmproxy: viel Nachtleben = weniger Ruhe', () => {
  const calm = mk('R', 48, 11, 0), loud = mk('L', 48, 11, 1);
  assert.ok(SM.quietScore(calm) > SM.quietScore(loud));
});

test('Teilen-Link trägt den Ankerpunkt; alte Links ohne ihn ergeben leeres Feld', () => {
  const st = { c: 'Rom', i: '', o: '', b: 0, bm: 'total', r: '800', mc: '0', k: 0, y: 0, bd: false, m: [], mw: 'g', an: 'Termini', fairness: 0.6, people: [{ name: 'A', type: 'chill' }], wishes: [] };
  assert.equal(SM.shareDecode(SM.shareEncode(st)).form.an, 'Termini');
  assert.equal(SM.shareDecode(SM.shareEncode({ ...st, an: undefined })).form.an, '');
});

test('Aufschlüsselung: mit Ankerpunkt Summe = Wert, ohne ändert sich nichts', () => {
  const a = mk('X', 48, 11); a.norm = { ...a.norm, sights: 0.5 };
  const p = { sights: 1 };
  const sum = parts => parts.reduce((x, y) => x + y.pts, 0);
  assert.equal(sum(SM.breakdown(a.norm, p)), 50);
  SM.annotateAnchor([a], { lat: 48.0, lon: 11.0 }); // direkt am Ankerpunkt
  const parts = SM.breakdown(a.norm, p);
  assert.equal(sum(parts), SM.groupScore(a.norm, [{ name: 'A', w: p }]).total);
  assert.ok(parts.some(x => x.key === 'anchor'));
});
