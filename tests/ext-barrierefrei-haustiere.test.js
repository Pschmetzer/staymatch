// R7-601 bis R7-610: Barrierefreiheit und Haustiere in der Erweiterung
const test = require('node:test');
const assert = require('node:assert/strict');
globalThis.window = globalThis;
require('../extension/strings.js'); require('../extension/i18n.js');
require('../extension/core.js'); require('../extension/parse.js'); require('../extension/hints.js'); require('../extension/rank.js'); require('../extension/extras.js');
const X = globalThis.StayMatchExtras;

test('R7-601: Erdgeschoss-Wunsch verbindet Stockwerk und Aufzug', () => {
  const w = X.EXTRA_WISHES.groundFloor;
  const check = (desc, amen = 'WLAN') => w.check(X.roomExtras({ desc, amen }));
  for (const s of ['Wohnung im Erdgeschoss', 'Ground floor flat', 'Piso en planta baja']) assert.equal(check(s), true, s);
  assert.equal(check('Die Wohnung liegt im 3. Stock'), false);
  assert.equal(check('Die Wohnung liegt im 3. Stock', 'Aufzug\nWLAN'), true);
  assert.equal(check('Die Wohnung liegt im 3. Stock', ''), null, 'Ausstattung nicht gelesen');
  assert.equal(check('Schöne Wohnung'), null);
  assert.equal(check('Café im Erdgeschoss'), null);
  assert.deepEqual(X.wishesFromSentence('bitte Erdgeschoss').wishes, ['groundFloor']);
});

test('R7-602: Rollstuhl-Bewertungen zählen nur als Beleg, wenn nichts dagegen spricht', () => {
  const H = globalThis.StayMatchHints;
  const proof = s => H.reviewHintData(s).some(e => e.key === 'wheelchair');
  for (const s of ['Wir waren mit Rollstuhl da, alles gut.', 'Mit dem Rollator kein Problem.', 'With a wheelchair we had no problems.', 'Mit Rollstuhl kamen wir problemlos rein.']) assert.equal(proof(s), true, s);
  for (const s of ['Mit dem Rollstuhl nicht möglich.', 'Mit Rollator kommt man leider nicht rein.', 'Not accessible with a wheelchair.', 'With a wheelchair it was impossible.', 'Mit Rollstuhl sehr schwierig.']) assert.equal(proof(s), false, s);
});

test('R7-603: Assistenzhund nimmt Haustier-Warnungen weg, mit Erklärung statt Warnung', () => {
  const x = X.roomExtras({ rules: 'Keine Haustiere. Max. 1 Haustier. Haustiergebühr 30 €', amen: 'WLAN' });
  const notes = wishes => { const n = X.roomNotes(x, { pets: 2, noPets: true, wishes }); return [...n.warn, ...n.info].join('\n'); };
  assert.match(notes([]), /Haustiergebühr/);
  assert.doesNotMatch(notes(['assistanceDog']), /Haustier|Assistenztiere/);
  const W = globalThis.StayMatchRank;
  const known = new Map([['1', { extra: x }]]);
  assert.equal(W.wishScore({ id: '1' }, ['pets'], { known }).miss.length, 1);
  assert.equal(W.wishScore({ id: '1' }, ['pets', 'assistanceDog'], { known }).miss.length, 0);
  assert.deepEqual(X.wishesFromSentence('mit Assistenzhund').wishes, ['assistanceDog']);
  assert.deepEqual(X.wishesFromSentence('with a service dog').wishes, ['assistanceDog']);
});

test('R7-604: Einfache Sprache sagt kurz Sterne, Preis und Art', () => {
  const R = globalThis.StayMatchRank;
  const r = R.scoreListing({ id: '1', kind: 'Ganze Wohnung', rating: 4.95, reviewCount: 200, totalPrice: 700, isTotal: true, currency: '€' }, { nights: 4, budget: 600, people: 2 });
  assert.ok(r.plain.good.includes('Gute Sterne') && r.plain.good.includes('Ganze Wohnung'), r.plain.good.join());
  assert.ok(r.plain.bad.includes('Etwas teuer'), r.plain.bad.join());
  assert.deepEqual(R.scoreListing({ id: '2' }, {}).plain.bad, ['Noch keine Sterne', 'Preis unklar']);
});

const D = require('./helpers/dom.js');
const skip = !D.JSDOM && 'jsdom nicht installiert';
test.after(() => D.closeAll?.());

test('R7-605: Vorlesen nennt Titel, Preis und Gründe, nur mit Stimme auf dem Gerät', { skip }, async () => {
  for (const localService of [true, false]) {
    const spoken = [];
    const { doc, w } = D.makePage({ body: D.searchBody(), chrome: D.chromeMock() });
    w.SpeechSynthesisUtterance = function (text) { this.text = text; };
    w.speechSynthesis = { getVoices: () => [{ lang: 'de-DE', localService }], cancel() {}, speak: u => spoken.push(u.text) };
    const find = () => D.shadow(doc, 'sm-search')?.querySelector('[data-key="speak"]');
    await D.until(find);
    // Panel neu aufbauen, falls es vor dem Ersatz der Sprachausgabe gebaut wurde
    find().click();
    if (localService) assert.match(spoken[0], /Platz 1: .+ Punkte\. .*€/);
    else { assert.equal(spoken.length, 0); assert.match(D.shadow(doc, 'sm-search').textContent, /keine Stimme/); }
  }
});

test('R7-606: Textgröße gilt auch für die Plaketten und feste Schriftgrößen im Panel', { skip }, async () => {
  const chrome = D.chromeMock();
  chrome.data.settings = { fontScale: 1.5 };
  const { doc } = D.makePage({ body: D.searchBody(), chrome });
  const badge = await D.until(() => doc.querySelector('[data-staymatch-badge]'));
  assert.match(badge.style.cssText, /18px/);
  const css = require('node:fs').readFileSync(require('node:path').join(__dirname, '../extension/content-common.js'), 'utf8').match(/const CSS = `([\s\S]*?)`;/)[1];
  assert.doesNotMatch(css, /font-size: \d+px/);
});

test('R7-607: lesefreundliche Schrift nur auf Wunsch, aus dem Paket', { skip }, async () => {
  for (const readableFont of [true, false]) {
    const chrome = D.chromeMock();
    chrome.data.settings = { readableFont };
    const { doc } = D.makePage({ body: D.searchBody(), chrome });
    const box = await D.until(() => D.shadow(doc, 'sm-search')?.querySelector('.box'));
    assert.equal(box.classList.contains('readable'), readableFont);
  }
  require('../extension/font.js');
  const faces = globalThis.StayMatchFont.FACES;
  assert.equal(faces.length, 4);
  for (const [, , data] of faces) assert.equal(Buffer.from(data, 'base64').subarray(0, 4).toString(), 'wOF2');
});

test('R7-610: Haustiergebühr im Endpreis, nicht doppelt', () => {
  const notes = (sec, ctx) => { const n = X.roomNotes(X.roomExtras(sec), { pets: 2, nights: 4, total: 700, currency: '€', ...ctx }); return { warn: n.warn.join('\n'), info: n.info.join('\n') }; };
  assert.match(notes({ rules: 'Haustiergebühr 30 €' }).warn, /Endpreis etwa 730 €/);
  assert.match(notes({ desc: 'Pet fee €10 per pet per night.' }).warn, /Endpreis etwa 780 €/);
  const inBook = notes({ desc: 'Haustiergebühr 30 €', book: '150 € x 4 Nächte\n600 €\nHaustiergebühr\n30 €\nGesamt\n700 €' });
  assert.match(inBook.info, /schon enthalten/);
  assert.doesNotMatch(inBook.warn, /Endpreis/);
  assert.match(notes({ rules: 'Haustiergebühr 30 €' }, { total: null }).info, /Haustiergebühr 30 €/);
  assert.doesNotMatch(notes({ rules: 'Haustiergebühr 30 €' }, { pets: 0 }).warn, /Endpreis/);
});

test('Review: Währungszeichen in der Aufschlüsselung, Zeitraum nur aus dem Satzteil, verneinter Assistenzhund', () => {
  const fee = (desc, book) => X.petFee ? X.petFee(desc, book) : X.roomExtras({ desc, book }).petFee;
  for (const c of ['₹', '¥', 'CHF ']) assert.equal(fee(`Pet fee ${c}500`, `Pet fee\n${c}500\n${c}7000 total`).included, true, c);
  assert.equal(fee('Haustiergebühr 30 € pro Aufenthalt, Kurtaxe 2 € pro Nacht.').perNight, undefined);
  assert.equal(fee('Pet fee €30 per stay and city tax €2 per night').perNight, undefined);
  for (const s of ['Haustiergebühr 30 €, pro Nacht', 'Haustiergebühr 10,50 € pro Tier und pro Nacht']) assert.equal(fee(s).perNight, true, s);
  assert.deepEqual(X.wishesFromSentence('ohne Assistenzhund, mit Hund').wishes, ['pets']);
  assert.deepEqual(X.wishesFromSentence('no service dog').wishes, []);
  assert.deepEqual(X.wishesFromSentence('mit Assistenzhund').wishes, ['assistanceDog']);
});
