// Die KI-Flächen im Panel: ohne Chrome-KI ein Hinweis, mit KI erst auf Klick, Modell-Download erst nach Zustimmung.
const test = require('node:test');
const assert = require('node:assert/strict');
const D = require('./helpers/dom.js');
const skip = !D.JSDOM && 'jsdom nicht installiert';
test.after(D.closeAll);

// Ersatz für LanguageModel/Summarizer im Fenster der Seite
function fakeAI(w, api, { state = 'available', answer }) {
  const log = { created: 0, inputs: [] };
  w[api] = {
    availability: async () => state,
    create: async () => { log.created++; const run = async input => { log.inputs.push(input); return typeof answer === 'function' ? answer(input) : answer; }; return { prompt: run, summarize: run, destroy() {} }; },
  };
  return log;
}
const button = (root, re) => [...root.querySelectorAll('button')].find(b => re.test(b.textContent));

test('R7-691: Vergleich bietet Pro & Contra an; Download erst nach Zustimmung', { skip }, async () => {
  const { doc, w } = D.makePage({ body: D.searchBody(), chrome: D.chromeMock({}) });
  const root = () => D.shadow(doc, 'sm-search');
  const log = fakeAI(w, 'LanguageModel', { state: 'downloadable', answer: input => JSON.stringify({ a: { pro: [{ row: input.split('\n')[3].split(' | ')[0], text: 'Ein Vorzug laut Tabelle.' }], con: [] }, b: { pro: [], con: [] } }) });
  await D.until(() => root() && button(root(), /Vergleich/));
  button(root(), /Vergleich/).click();
  await D.until(() => button(root(), /Pro & Contra/));
  assert.equal(log.created, 0);
  button(root(), /Pro & Contra/).click();
  await D.until(() => /mehrere GB/.test(root().textContent));
  assert.equal(log.created, 0, 'ohne Zustimmung wird nichts geladen');
  button(root(), /Herunterladen/).click();
  await D.until(() => /Ein Vorzug laut Tabelle/.test(root().textContent));
  assert.equal(log.created, 1);
  assert.match(root().textContent, /kann Fehler enthalten/);
});

test('R7-691: ohne Chrome-KI sagt der Knopf, dass sie hier nicht verfügbar ist', { skip }, async () => {
  const { doc } = D.makePage({ body: D.searchBody(), chrome: D.chromeMock({}) });
  const root = () => D.shadow(doc, 'sm-search');
  await D.until(() => root() && button(root(), /Vergleich/));
  button(root(), /Vergleich/).click();
  await D.until(() => button(root(), /Pro & Contra/));
  button(root(), /Pro & Contra/).click();
  await D.until(() => /auf diesem Gerät nicht verfügbar/.test(root().textContent));
});

test('R7-692: Knopf je Karte macht aus den Gründen einen Satz', { skip }, async () => {
  const { doc, w } = D.makePage({ body: D.searchBody(), chrome: D.chromeMock({}), scripts: [] });
  const log = fakeAI(w, 'Summarizer', { answer: 'Die Unterkunft passt gut.' });
  for (const f of D.CONTENT_SCRIPTS) w.eval(D.src(f));
  const root = () => D.shadow(doc, 'sm-search');
  await D.until(() => root() && button(root(), /Begründung als Satz/));
  button(root(), /Begründung als Satz/).click();
  await D.until(() => /🤖 Die Unterkunft passt gut\./.test(root().textContent));
  assert.match(log.inputs[0], /^- /);
});
