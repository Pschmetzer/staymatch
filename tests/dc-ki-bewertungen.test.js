// Backlog IDEEN 412: Bewertungen mit Chromes eingebauter KI zusammenfassen (Summarizer ist hier nachgebaut).
const test = require('node:test');
const assert = require('node:assert/strict');
let D; try { D = require('./helpers/dom.js'); } catch { D = null; }
const skip = D?.JSDOM ? false : 'jsdom fehlt (cd tests && npm ci)';
if (D) test.after(() => D.closeAll());

const BODY = '<script type="application/ld+json">{"name":"Loft","aggregateRating":{"ratingValue":"4.9","ratingCount":12}}</script>'
  + ['Sehr sauber und ruhig.', 'Nachts war es laut.', 'Tolle Lage, gern wieder.'].map((x, i) => `<div data-review-id="${i}">${x}</div>`).join('');

async function open(Summarizer) {
  const p = D.makePage({ url: 'https://www.airbnb.de/rooms/4242', body: BODY, scripts: [] });
  if (Summarizer) p.w.Summarizer = Summarizer;
  for (const f of D.CONTENT_SCRIPTS) p.w.eval(D.src(f));
  const box = () => D.shadow(p.doc, 'sm-room')?.querySelector('.box');
  assert.ok(await D.until(box));
  return { box, click: key => box().querySelector(`[data-key="${key}"]`).click() };
}
const fake = (availability, summarize = async () => '- Sauber\n- <b>Laut</b>') => {
  const calls = { create: 0, text: '' };
  return { calls, availability: async () => availability, create: async () => { calls.create++; return { summarize: async t => { calls.text = t; return summarize(); }, destroy() {} }; } };
};

test('ohne Summarizer kein Knopf', { skip }, async () => {
  const { box } = await open(null);
  assert.equal(box().querySelector('[data-key="aisum"]'), null);
});

test('erst der Klick fasst zusammen, Ausgabe bleibt Text', { skip }, async () => {
  const s = fake('available');
  const { box, click } = await open(s);
  assert.equal(s.calls.create, 0);
  click('aisum');
  assert.ok(await D.until(() => /Sauber/.test(box().textContent) && /Von der KI erzeugt/.test(box().textContent)));
  assert.match(s.calls.text, /Nachts war es laut/);
  assert.match(box().textContent, /<b>Laut<\/b>/);
});

test('fehlendes Modell lädt erst nach Zustimmung', { skip }, async () => {
  const s = fake('downloadable');
  const { box, click } = await open(s);
  click('aisum');
  assert.ok(await D.until(() => box().querySelector('[data-key="aiload"]')));
  assert.equal(s.calls.create, 0);
  click('aiload');
  assert.ok(await D.until(() => s.calls.create === 1 && /Sauber/.test(box().textContent)));
});

test('nicht verfügbar und Fehler werden gesagt', { skip }, async () => {
  const a = await open(fake('unavailable'));
  a.click('aisum');
  assert.ok(await D.until(() => /nicht verfügbar/.test(a.box().textContent)));
  const b = await open(fake('available', async () => { throw new Error('x'); }));
  b.click('aisum');
  assert.ok(await D.until(() => /hat nicht geklappt/.test(b.box().textContent)));
});
