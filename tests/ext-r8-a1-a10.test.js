// Runde 8: A1 Top-5-Ansicht im Panel, A10 Zufriedenheit je Mitreisendem.
const test = require('node:test');
const assert = require('node:assert/strict');
require('../extension/rank.js');
const R = globalThis.StayMatchRank;
const D = require('./helpers/dom.js');
const skip = !D.JSDOM && 'jsdom nicht installiert';
test.after(D.closeAll);

const L = { id: '1', title: 'T', rating: 4.8, reviewCount: 80, isTotal: true, totalPrice: 600, currency: '€', beds: 4, lat: 41.4, lon: 2.17, locality: 'Gràcia' };
const area = o => ({ name: 'Gràcia', lat: 41.4, lon: 2.17, total: 70, min: 30, minName: 'Ben', ...o });

test('A10: Zufriedenheit je Mitreisendem steht als Hinweis, wenn Namen und Werte zusammenpassen', () => {
  const ctx = { people: 2, areas: [area({ scores: [82, 30] })], travellers: ['Anna', 'Ben'] };
  const r = R.scoreListing(L, ctx);
  assert.ok(r.info.some(x => /Anna 82 · Ben 30/.test(x)), r.info.join('|'));
});

test('A10: unpassende Anzahl oder fehlende Werte → nichts erfunden', () => {
  const a = R.scoreListing(L, { people: 2, areas: [area({ scores: [82] })], travellers: ['Anna', 'Ben'] });
  const b = R.scoreListing(L, { people: 2, areas: [area()], travellers: ['Anna', 'Ben'] });
  const c = R.scoreListing(L, { people: 1, areas: [area({ scores: [82] })], travellers: ['Anna'] });
  for (const r of [a, b, c]) assert.ok(!r.info.some(x => /Zufriedenheit im Viertel/.test(x)));
});

test('A10: Brücke übernimmt scores nur als Liste gültiger Zahlen', { skip }, () => {
  const store = {}; const { JSDOM } = D;
  const trip = { savedAt: 1, people: [{ name: 'A' }, { name: 'B' }], areas: [
    { name: 'X', total: 50, scores: [10, 90] }, { name: 'Y', total: 50, scores: [10, 'x'] }, { name: 'Z', total: 50, scores: [10, 500] }] };
  const dom = new JSDOM('<!doctype html><body></body>', { url: 'https://staymatch.pro/', runScripts: 'outside-only' });
  const w = dom.window; D.track(w);
  w.localStorage.setItem('sm_trip', JSON.stringify(trip));
  w.chrome = { storage: { local: { set: o => Object.assign(store, o) } } };
  w.eval(D.src('bridge.js'));
  assert.equal(JSON.stringify(store.trip.areas.map(a => a.scores ?? null)), "[[10,90],null,null]");
});

test('A1: „Top 5 zeigen“ speichert topN, das Panel zeigt fünf Karten, „Nur Top 3“ stellt zurück', { skip }, async () => {
  const chrome = D.chromeMock({});
  const cards = Array.from({ length: 7 }, (_, i) => ({ ...D.DEFAULT[0], id: String(900 + i), title: 'Haus ' + i, price: 100 + i * 10 }));
  const { doc } = D.makePage({ body: D.searchBody(cards), chrome });
  await D.until(() => D.shadow(doc, 'sm-search')?.querySelectorAll('.item.hotel').length);
  const root = () => D.shadow(doc, 'sm-search');
  assert.equal(root().querySelectorAll('.item.hotel').length, 3);
  [...root().querySelectorAll('button')].find(b => /Top 5 zeigen/.test(b.textContent)).click();
  await D.until(() => chrome.data.settings?.topN === 5);
  await D.until(() => root().querySelectorAll('.item.hotel').length === 5);
  assert.match(root().textContent, /Top 5/);
  [...root().querySelectorAll('button')].find(b => /Nur Top 3/.test(b.textContent)).click();
  await D.until(() => root().querySelectorAll('.item.hotel').length === 3);
  assert.equal(chrome.data.settings.topN, undefined);
});
