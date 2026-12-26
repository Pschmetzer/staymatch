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

test('R7-684: Kopiertext wird zeilenweise übersetzt; Namen und Links bleiben; ohne Paket „nicht verfügbar“', async t => {
  t.after(() => { delete globalThis.Translator; delete globalThis.LanguageDetector; });
  fakeTranslator(globalThis);
  const d = { text: 'Unsere Top 3\n\n1. Loft (Gràcia) – ⭐ 4,9 · 400 €\n   https://www.airbnb.de/rooms/1\n\n2. Zimmer', titles: ['Loft (Gràcia)', 'Zimmer'], from: 'de', to: 'fr' };
  assert.equal((await T.translateShare(d)).value, '[de>fr] Unsere Top 3\n\n1. Loft (Gràcia) – [de>fr] ⭐ 4,9 · 400 €\n   https://www.airbnb.de/rooms/1\n\n2. Zimmer');
  fakeTranslator(globalThis, { state: 'unavailable' });
  assert.equal((await T.translateShare(d)).status, 'unavailable');
});

test('R7-684: Suchpanel zeigt die Übersetzung vor dem Kopieren', { skip }, async () => {
  const page = D.makePage({ body: D.searchBody(), chrome: D.chromeMock({}), scripts: [] });
  fakeTranslator(page.w);
  for (const f of D.CONTENT_SCRIPTS) page.w.eval(D.src(f));
  const root = () => D.shadow(page.doc, 'sm-search');
  await D.until(() => root() && button(root(), /Kopiertext übersetzen/));
  button(root(), /Kopiertext übersetzen/).click();
  await D.until(() => root().querySelector('textarea[aria-label^="Übersetzter"]'));
  const out = root().querySelector('textarea[aria-label^="Übersetzter"]').value;
  assert.match(out, /^\[de>en\] /);
  assert.match(out, /\n {3}https:\/\/www\.airbnb\.de\/rooms\//);
  assert.ok(button(root(), /Übersetzung kopieren/));
});

test('R7-685: Unterkunftsseite zeigt die Felder als KI-Vermutung mit Zitat', { skip }, async () => {
  const { root } = roomPage('<div data-section-id="POLICIES_DEFAULT">Keine Partys in der Wohnung, bitte.</div>', w => {
    w.LanguageModel = { availability: async () => 'available', create: async () => ({ prompt: async () => '{"parties":{"value":"forbidden","quote":"Keine Partys"}}', destroy() {} }) };
  });
  await D.until(() => root() && button(root(), /Hausregeln als Felder/));
  button(root(), /Hausregeln als Felder/).click();
  await D.until(() => /Partys: verboten/.test(root().textContent));
  assert.match(root().textContent, /KI-Vermutung.*„Keine Partys“/);
});

const fakeModel = (w, answer) => { w.LanguageModel = { availability: async () => 'available', create: async () => ({ prompt: async (...a) => (typeof answer === 'function' ? answer(...a) : answer), destroy() {} }) }; };

test('R7-686: Frage stellen; ohne belegbare Antwort „Steht nicht drin“', { skip }, async () => {
  const { root } = roomPage('<div data-section-id="DESCRIPTION_DEFAULT">Im Bad liegt ein Föhn bereit.</div>', w => fakeModel(w, input => /Föhn\?/.test(input) ? '{"found":true,"answer":"Ja.","quote":"liegt ein Föhn bereit"}' : '{"found":true,"answer":"Ja.","quote":"Sauna im Keller"}'));
  await D.until(() => root() && root().querySelector('input[data-key="ask"]'));
  const ask = q => { root().querySelector('input[data-key="ask"]').value = q; button(root(), /^Fragen$/).click(); };
  ask('Gibt es einen Föhn?');
  await D.until(() => /„liegt ein Föhn bereit“/.test(root().textContent));
  ask('Gibt es eine Sauna?');
  await D.until(() => /Steht nicht drin/.test(root().textContent));
  assert.match(root().textContent, /Steht nicht drin/);
  assert.doesNotMatch(root().textContent, /Sauna im Keller/);
});

const HERO = '<div data-section-id="HERO_DEFAULT"><img src="https://a0.muscache.com/im/1.jpg"><img src="https://a0.muscache.com/im/2.jpg"></div><img src="https://a0.muscache.com/im/fremd.jpg">';

test('R7-687: Fotos nur auf Klick, „gesehen“ mit Fotonummer; fremde Bilder bleiben außen vor', { skip }, async () => {
  const loaded = [];
  const { root, w } = roomPage(HERO, w => fakeModel(w, input => (input[0].content[1].value.url.endsWith('2.jpg') ? '{"desk":true,"bathtub":false,"crib":false}' : '{"desk":false,"bathtub":false,"crib":false}')));
  w.StayMatchAI.loadImage = async url => { loaded.push(url); return { url }; };
  await D.until(() => root() && button(root(), /Fotos prüfen/));
  assert.deepEqual(loaded, []);
  button(root(), /Fotos prüfen/).click();
  await D.until(() => /Auf Fotos gesehen:/.test(root().textContent));
  assert.match(root().textContent, /Schreibtisch \(Foto 2\)/);
  assert.equal(loaded.length, 2);
});

test('R7-687: nicht lesbare Fotos ergeben eine Fehlermeldung statt „nichts gesehen“', { skip }, async () => {
  const { root, w } = roomPage(HERO, w => fakeModel(w, '{}'));
  w.StayMatchAI.loadImage = async () => { throw new Error('CORS'); };
  await D.until(() => root() && button(root(), /Fotos prüfen/));
  button(root(), /Fotos prüfen/).click();
  await D.until(() => /Noch einmal/.test(root().textContent));
  assert.match(root().textContent, /Noch einmal/);
  assert.doesNotMatch(root().textContent, /Auf den Fotos nichts/);
});

test('R7-688: Alt-Texte für die Top-3-Titelbilder, als automatisch erzeugt gekennzeichnet', { skip }, async () => {
  const cards = D.DEFAULT.map(c => ({ ...c }));
  const page = D.makePage({ body: D.searchBody(cards), chrome: D.chromeMock({}), scripts: [] });
  fakeModel(page.w, 'Ein helles Schlafzimmer.');
  page.w.CSS = { escape: s => s };
  for (const f of D.CONTENT_SCRIPTS) page.w.eval(D.src(f));
  const loaded = [];
  page.w.StayMatchAI.loadImage = async url => { loaded.push(url); return {}; };
  const root = () => D.shadow(page.doc, 'sm-search');
  await D.until(() => root() && button(root(), /Fotos der Top 3 beschreiben/));
  assert.ok(button(root(), /Fotos der Top 3 beschreiben/));
  button(root(), /Fotos der Top 3 beschreiben/).click();
  await D.until(() => /Automatisch erzeugt: Ein helles Schlafzimmer/.test(root().textContent));
  assert.match(root().textContent, /Automatisch erzeugt: Ein helles Schlafzimmer/);
  assert.ok(loaded.length >= 1 && loaded.length <= 3);
  assert.equal(root().querySelector('.ph img').alt, 'Automatisch erzeugt: Ein helles Schlafzimmer.');
});

require('../web/scoring.js');
const SM = globalThis.StayMatch;
test('R7-689: Modell-Antwort wird zu Gewichten aus den festen Kategorien; Unsinn ergibt null', () => {
  const p = SM.interestPrompt('Jazzbars und Flohmarkt');
  assert.equal(p.input, 'Jazzbars und Flohmarkt');
  assert.ok(p.promptOptions.responseConstraint.properties.shop);
  const r = SM.interestsFromModel('{"party":"want","shop":"some","clubs":"avoid","sauna":"want","sport":"viel"}');
  assert.equal(r.w.party, 1); assert.equal(r.w.shop, 0.5); assert.equal(r.w.clubs, -0.6); assert.equal(r.w.sport, 0); assert.equal(r.w.food, 0.3);
  assert.equal(r.w.sauna, undefined);
  assert.equal(SM.interestsFromModel('{}'), null);
  assert.equal(SM.interestsFromModel('keine Ahnung'), null);
});

const APP = require('./helpers/app-dom.js');
test('R7-689: im Viertel-Finder mit Modell übernommen und als Vermutung markiert; ohne Modell gilt die Wortliste', { skip: !APP.hasDom && 'jsdom nicht installiert' }, async () => {
  for (const model of [true, false]) {
    const w = await APP.bootApp();
    const $ = id => w.document.getElementById(id);
    if (model) fakeModel(w, '{"arts":"want"}');
    w.eval(require('node:fs').readFileSync(require('node:path').join(APP.web, 'app-extra.js'), 'utf8'));
    $('intText').value = model ? 'Impro und Lesungen' : 'Parks';
    await $('intGo').onclick();
    assert.equal(/KI-Vermutung/.test($('intMsg').textContent), model);
    assert.ok(w.SMApp.people()[0].custom[model ? 'arts' : 'chill'] > 0);
    w.close();
  }
});

test('R7-690: widersprüchliche Bewertungen nebeneinander, ohne etwas zu speichern', { skip }, async () => {
  const { root, chrome } = roomPage('<div data-review-id="1">Nachts war es sehr laut.</div><div data-review-id="2">Wir haben ruhig geschlafen.</div>',
    w => fakeModel(w, '{"pairs":[{"topic":"Lärm","a":{"n":1,"quote":"sehr laut"},"b":{"n":2,"quote":"ruhig geschlafen"}}]}'));
  await D.until(() => root() && button(root(), /Widersprüche/));
  const before = JSON.stringify(chrome.data['l:111']?.hints);
  button(root(), /Widersprüche/).click();
  await D.until(() => /„ruhig geschlafen“/.test(root().textContent));
  assert.match(root().textContent, /„sehr laut“.*„ruhig geschlafen“/);
  assert.match(root().textContent, /ändert keine Punkte/);
  assert.equal(JSON.stringify(chrome.data['l:111']?.hints), before);
});
