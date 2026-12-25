// R5-176 bis R5-178: Endpreis von der Detailseite, neue Hinweiskategorien, Rückblick nach der Reise.
const test = require('node:test');
const assert = require('node:assert/strict');
const D = require('./helpers/dom.js');
const skip = !D.JSDOM && 'jsdom nicht installiert (npm install --prefix tests)';
const { makePage, chromeMock, searchBody, shadow, until } = D;
require('../extension/parse.js');
require('../extension/import.js');
const P = globalThis.StayMatchParse, Imp = globalThis.StayMatchImport;
test.after(D.closeAll);

test('R5-176: Gesamtbetrag in eigener Zeile wird gelesen, Zwischensummen nicht verwechselt', () => {
  const b = P.bookPrice('120 € Nacht\n5 Nächte x 120 €\n600 €\nReinigung\n40 €\nGesamtbetrag\n702 €');
  assert.equal(b.night, 120); assert.equal(b.total, 702);
  assert.equal(P.bookPrice('Total before taxes\n$640').total, 640);
  assert.equal(P.bookPrice('Gesamtbewertung 4,9\nReinigung\n40 €').total, null);
});

test('R5-176: Endpreis fehlt im Teilen-Export', () => {
  const out = Imp.sanitizeListings({ a: { id: '1', endPrice: { total: 702, checkin: '2026-05-01' } } });
  assert.equal(out.a.endPrice, undefined);
});

test('R5-176: Suche zeigt den gespeicherten Endpreis nur für dieselben Daten, sonst den Prüfhinweis', { skip }, async () => {
  const end = { total: 702, currency: '€', checkin: '2026-05-01', checkout: '2026-05-05' };
  const chrome = chromeMock({ 'l:111': { id: '111', endPrice: end }, 'l:222': { id: '222', endPrice: { ...end, checkin: '2026-07-01' } } });
  const cards = [{ id: '111', price: 100, night: true, rating: '4.9', count: 200 }, { id: '222', price: 100, night: true, rating: '4.8', count: 100 }];
  const { doc } = makePage({ body: searchBody(cards, false), chrome });
  const box = await until(() => shadow(doc, 'sm-search')?.querySelector('.box'));
  const items = [...box.querySelectorAll('.item')];
  const of = id => items.find(i => i.querySelector('a.name').textContent.startsWith('Titel ' + id)).textContent;
  assert.match(of('111'), /Endpreis laut Detailseite: 702 €/);
  assert.match(of('222'), /Endpreis auf Detailseite prüfen/);
});

require('../extension/i18n.js');
require('../extension/hints.js');
const H = globalThis.StayMatchHints;

test('R5-177: Straße, Nachtclub, Check-in spät, Parkplatz in sieben Sprachen', () => {
  const cases = {
    'laute Straße': ['Die Wohnung liegt an einer vielbefahrenen Straße.', 'Lots of street noise.', 'Rue très bruyante.', 'Calle muy ruidosa.', 'Strada molto trafficata.', 'Een drukke straat.', 'Ruchliwa ulica.'],
    'Nachtclub in der Nähe': ['Unten ist ein Nachtclub.', 'There is a night club downstairs.', 'Boîte de nuit en bas.', 'Hay una discoteca abajo.', 'Sotto casa c’è una discoteca.', 'Er is een nachtclub.', 'Obok jest dyskoteka.'],
    'Check-in spät': ['Der Check-in war verspätet.', 'We had to wait for the keys.', 'Check-in retardé.', 'Tuvimos que esperar las llaves.', 'Check-in in ritardo.', 'De check-in was vertraagd.', 'Długo czekaliśmy na klucze.'],
    'Parkplatz schwierig': ['Es gibt keinen Parkplatz.', 'Parking was a nightmare.', 'Difficile de se garer.', 'Difícil aparcar.', 'Difficile parcheggiare.', 'Parkeren is lastig.', 'Brak parkingu.'],
  };
  for (const [label, texts] of Object.entries(cases)) for (const s of texts)
    assert.ok(H.reviewHints(s).some(x => x.startsWith('⚠️ ' + label)), `${label}: ${s} → ${H.reviewHints(s)}`);
});

test('R5-177: Entwarnung und harmlose Sätze zählen nicht als Warnung', () => {
  for (const s of ['Kein Straßenlärm.', 'Late check-in was no problem.', 'Parkplatz direkt vor der Tür.', 'Die Straße ist hübsch.'])
    assert.ok(!H.reviewHints(s).some(x => /⚠️ (laute Straße|Check-in spät|Parkplatz)/.test(x)), s);
});

require('../extension/rank.js');
const R = globalThis.StayMatchRank;

test('R5-178: Rückblick fließt ins Geschmacksprofil ein', () => {
  const booked = (id, verdict, vote = 0) => ({ id, vote, locality: id, pricePerNight: 100, currency: '€', ...(verdict ? { review: { verdict } } : {}) });
  const taste = R.buildTaste([booked('A', 'yes'), booked('B', 'better'), booked('C', 'worse', 1), booked('D', null, 1), booked('E', 'yes', -1)]);
  assert.deepEqual(taste.localities, ['A', 'B', 'D']);
  assert.equal(Imp.sanitizeListings({ a: { id: '1', review: { verdict: 'yes' } } }).a.review, undefined);
});

test('R5-178: Popup fragt nur nach vergangenen Buchungen, speichert die Antwort und macht sie rückgängig', { skip }, async () => {
  const fs = require('node:fs'), path = require('node:path');
  const chrome = chromeMock({
    'l:1': { id: '1', title: 'Alt', booked: { checkout: '2020-05-05', score: 87 } },
    'l:2': { id: '2', title: 'Zukunft', booked: { checkout: '2999-05-05' } },
  });
  const dom = new D.JSDOM(fs.readFileSync(path.join(D.EXT, 'popup.html'), 'utf8').replace(/<script[^>]*><\/script>/g, ''), { runScripts: 'outside-only', url: 'chrome-extension://x/popup.html' });
  const w = dom.window; w.chrome = chrome; D.track(w);
  for (const f of ['core.js', 'rank.js', 'extras.js', 'import.js', 'popup.js']) w.eval(D.src(f));
  const box = () => w.document.getElementById('review');
  await until(() => !box().hidden);
  assert.match(box().textContent, /Wie war „Alt“\?.*87/);
  assert.doesNotMatch(box().textContent, /Zukunft/);
  box().querySelector('[data-verdict="worse"]').click();
  await until(() => chrome.data['l:1'].review);
  assert.equal(chrome.data['l:1'].review.verdict, 'worse');
  await until(() => /Rückgängig/.test(box().textContent));
  box().querySelector('button').click();
  await until(() => !chrome.data['l:1'].review);
  assert.equal(chrome.data['l:1'].review, undefined);
});
