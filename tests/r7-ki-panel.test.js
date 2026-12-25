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

const ROOM = 'https://www.airbnb.de/rooms/111?check_in=2026-05-01&check_out=2026-05-05&adults=2';
const DESC = 'Helle Wohnung mitten in Gràcia, ruhig zum Innenhof, zwei Minuten zum Markt. Ein Doppelbett und ein Schlafsofa. Bitte keine Partys und ab 22 Uhr Ruhe. Die Metro ist gleich um die Ecke, der Strand etwas weiter entfernt.';
const roomBody = (extra = '') => `<main><h1>Loft</h1><div data-testid="book-it-default">100 € pro Nacht</div><div data-section-id="DESCRIPTION_DEFAULT"><p>${DESC}</p></div>${extra}</main>`;
function roomPage(api, fake, { body = roomBody(), chrome = D.chromeMock({}) } = {}) {
  const page = D.makePage({ url: ROOM, head: '<meta property="og:title" content="Loft">', body, chrome, scripts: [] });
  const log = api ? fakeAI(page.w, api, fake) : null;
  for (const f of D.CONTENT_SCRIPTS) page.w.eval(D.src(f));
  return { ...page, log, root: () => D.shadow(page.doc, 'sm-room') };
}

test('R7-693: Beschreibung als Stichpunkte, Original einen Klick entfernt, nichts davon gespeichert', { skip }, async () => {
  const { root, chrome, doc, w } = roomPage('Summarizer', { answer: '* Lage: Gràcia\n* Doppelbett und Schlafsofa\n* Keine Partys' });
  await D.until(() => root() && button(root(), /3 Stichpunkten/));
  button(root(), /3 Stichpunkten/).click();
  await D.until(() => /Doppelbett und Schlafsofa/.test(root().textContent));
  let shown = null; w.HTMLElement.prototype.scrollIntoView = function () { shown = this; };
  button(root(), /Originaltext/).click();
  assert.equal(shown, doc.querySelector('[data-section-id="DESCRIPTION_DEFAULT"]'));
  assert.ok(!JSON.stringify(chrome.data).includes('Schlafsofa'));
});

test('R7-694: Vorschlag aus der Notiz wird erst nach Klick ein Etikett; Modell-Etiketten tragen 🤖', { skip }, async () => {
  const { root, chrome } = roomPage('LanguageModel', { answer: '{"tags":["weit vom Meer"]}' });
  await D.until(() => root() && button(root(), /Schlagworte aus der Notiz/));
  const note = root().querySelector('#sm-note');
  note.value = 'zu weit vom Strand, Bad alt';
  button(root(), /Schlagworte aus der Notiz/).click();
  await D.until(() => button(root(), /＋ Bad alt/));
  assert.equal(chrome.data['l:111']?.tags, undefined, 'ohne Klick kein Etikett');
  button(root(), /Schlagworte vom Modell/).click();
  await D.until(() => button(root(), /＋ 🤖 weit vom Meer/));
  button(root(), /＋ 🤖 weit vom Meer/).click();
  await D.until(() => chrome.data['l:111']?.tags);
  assert.deepEqual(chrome.data['l:111'].tags, ['weit vom Meer']);
  assert.deepEqual(chrome.data['l:111'].aiTags, ['weit vom Meer']);
  await D.until(() => button(root(), /^🤖 weit vom Meer/));
});

const REVIEW = 'Jeden Morgen Bohren von nebenan, das war schade.';

test('R7-695: übernommenes Warnwort landet in der lokalen Liste und warnt; Bewertungstext wird nicht gespeichert', { skip }, async () => {
  const { root, chrome } = roomPage('LanguageModel', { answer: '{"words":["Bohren"]}' }, { body: roomBody(`<div data-review-id="1">${REVIEW}</div>`) });
  await D.until(() => root() && button(root(), /Neue Warnwörter/));
  button(root(), /Neue Warnwörter/).click();
  await D.until(() => button(root(), /＋ 🤖 Bohren/));
  assert.equal(chrome.data.myWarnWords, undefined);
  button(root(), /＋ 🤖 Bohren/).click();
  await D.until(() => /Dein Warnwort in Bewertungen: Bohren/.test(root().textContent));
  assert.deepEqual(chrome.data.myWarnWords, ['Bohren']);
  assert.deepEqual(chrome.data['l:111'].aiWords, ['Bohren']);
  assert.ok(!JSON.stringify(chrome.data).includes('Jeden Morgen'));
});

test('R7-696: Schalter in den Optionen ist aus, speichert aiPoints; Warnwörter lassen sich entfernen', { skip }, async () => {
  const chrome = D.chromeMock({ myWarnWords: ['Bohren'] });
  const html = require('node:fs').readFileSync(require('node:path').join(D.EXT, 'options.html'), 'utf8').replace(/<script[^>]*><\/script>/g, '');
  const dom = new D.JSDOM(html, { runScripts: 'outside-only', url: 'chrome-extension://x/options.html' });
  const w = dom.window; w.chrome = chrome; D.track(w);
  for (const f of ['core.js', 'reminders.js', 'retention.js', 'import.js', 'options.js']) w.eval(D.src(f));
  const doc = w.document, box = doc.getElementById('aiPoints');
  await D.until(() => /Bohren/.test(doc.getElementById('warnWords').textContent));
  assert.equal(box.checked, false);
  box.checked = true; box.onchange({ target: box });
  await D.until(() => chrome.data.settings?.aiPoints === true);
  doc.querySelector('#warnWords button').click();
  await D.until(() => chrome.data.myWarnWords.length === 0);
});

test('R7-697: beide Panels sagen, wenn die KI hier fehlt; mit KI keine Zeile', { skip }, async () => {
  const search = D.makePage({ body: D.searchBody(), chrome: D.chromeMock({}) });
  await D.until(() => /🤖 KI-Funktionen: auf diesem Gerät nicht verfügbar/.test(D.shadow(search.doc, 'sm-search')?.textContent));
  assert.match(D.shadow(search.doc, 'sm-search').textContent, /KI-Funktionen: auf diesem Gerät nicht verfügbar/);
  const partly = roomPage('Summarizer', { answer: 'x' });
  await D.until(() => /Einige KI-Funktionen/.test(partly.root()?.textContent));
  assert.match(partly.root().textContent, /Einige KI-Funktionen/);
  const both = D.makePage({ body: D.searchBody(), chrome: D.chromeMock({}), scripts: [] });
  fakeAI(both.w, 'Summarizer', { answer: 'x' }); fakeAI(both.w, 'LanguageModel', { state: 'downloadable', answer: 'x' });
  for (const f of D.CONTENT_SCRIPTS) both.w.eval(D.src(f));
  await D.until(() => D.shadow(both.doc, 'sm-search'));
  await D.sleep(50);
  assert.doesNotMatch(D.shadow(both.doc, 'sm-search').textContent, /nicht verfügbar/);
});
