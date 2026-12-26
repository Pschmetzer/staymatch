// R7-681 bis R7-690: Übersetzen und weitere KI-Flächen mit Chromes eingebauten Schnittstellen (hier ersetzt).
const test = require('node:test');
const assert = require('node:assert/strict');
const D = require('./helpers/dom.js');
const T = require('../extension/translate.js');
const skip = !D.JSDOM && 'jsdom nicht installiert';
test.after(D.closeAll);

// Ersatz für LanguageDetector und Translator: Sprache an einem Stichwort, Übersetzung als „[von>nach] Text“
function fakeTranslator(g, { state = 'available', fail = false } = {}) {
  const log = { created: [] };
  g.LanguageDetector = {
    availability: async () => 'available',
    create: async () => ({ detect: async x => [{ detectedLanguage: /très|fêtes/.test(x) ? 'fr' : 'de', confidence: 0.9 }], destroy() {} }),
  };
  g.Translator = {
    availability: async () => state,
    create: async ({ sourceLanguage, targetLanguage }) => {
      log.created.push(sourceLanguage + '>' + targetLanguage);
      return { translate: async x => { if (fail) throw new Error('kaputt'); return `[${sourceLanguage}>${targetLanguage}] ${x}`; }, destroy() {} };
    },
  };
  return log;
}

test('R7-681: nur fremdsprachige Texte, Paket erst nach Zustimmung, Fehler werden gemeldet', async t => {
  t.after(() => { delete globalThis.Translator; delete globalThis.LanguageDetector; });
  assert.equal((await T.translate(['très bien'], 'de')).status, 'unavailable');
  let log = fakeTranslator(globalThis, { state: 'downloadable' });
  assert.equal((await T.translate(['très bien'], 'de')).status, 'confirm');
  assert.deepEqual(log.created, []);
  const r = await T.translate(['Alles gut', 'très bien'], 'de', { consent: true });
  assert.deepEqual(r, { status: 'done', value: [{ i: 1, from: 'fr', text: '[fr>de] très bien' }] });
  fakeTranslator(globalThis, { state: 'unavailable' });
  assert.equal((await T.translate(['très bien'], 'de')).status, 'unavailable');
  fakeTranslator(globalThis, { fail: true });
  assert.equal((await T.translate(['très bien'], 'de')).status, 'error');
});

const ROOM = 'https://www.airbnb.de/rooms/111?check_in=2026-05-01&check_out=2026-05-05&adults=2';
const button = (root, re) => [...root.querySelectorAll('button')].find(b => re.test(b.textContent));
function roomPage(extra, setup, chrome = D.chromeMock({})) {
  const body = `<main><h1>Loft</h1><div data-testid="book-it-default">100 € pro Nacht</div>${extra}</main>`;
  const page = D.makePage({ url: ROOM, head: '<meta property="og:title" content="Loft">', body, chrome, scripts: [] });
  Object.defineProperty(page.w.navigator, 'languages', { value: ['de-DE'] });
  const log = setup(page.w);
  for (const f of D.CONTENT_SCRIPTS) page.w.eval(D.src(f));
  return { ...page, log, root: () => D.shadow(page.doc, 'sm-room') };
}

test('R7-681: Unterkunftsseite übersetzt Hausregeln und Bewertungen auf Klick, ohne sie zu speichern', { skip }, async () => {
  const { root, chrome } = roomPage('<div data-section-id="POLICIES_DEFAULT">Pas de fêtes, merci.</div><div data-review-id="1">Un séjour très agréable.</div>', w => fakeTranslator(w));
  await D.until(() => root() && button(root(), /Hausregeln übersetzen/));
  button(root(), /Hausregeln übersetzen/).click();
  await D.until(() => /\[fr>de\] Un séjour/.test(root().textContent));
  assert.match(root().textContent, /Hausregeln aus Französisch: \[fr>de\] Pas de fêtes/);
  assert.ok(!JSON.stringify(chrome.data).includes('agréable'));
});
