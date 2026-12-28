// R5-177: Straße, Nachtclub, Check-in spät, Parkplatz in DE, EN, FR, ES, IT, NL, PL (Heizung gibt es seit R9).
const test = require('node:test');
const assert = require('node:assert/strict');
require('../extension/core.js');
const H = require('../extension/hints.js') && globalThis.StayMatchHints;
const R = require('../extension/rank.js') && globalThis.StayMatchRank;
const found = text => H.reviewHintData(text).map(e => `${e.positive ? '+' : '-'}${e.key}`);

const CASES = {
  '-street': ['Die Straße ist eine viel befahrene Straße.', 'The flat is on a busy road.', 'La rue est très bruyante.', 'La calle es muy ruidosa.', 'La strada è molto trafficata.', 'Een drukke straat.', 'Mieszkanie przy ruchliwa ulica.'],
  '-nightclub': ['Unten ist ein Nachtclub.', 'There is a nightclub downstairs.', 'Il y a une discothèque en bas.', 'Hay una discoteca debajo.', 'C\'è una discoteca sotto.', 'Er zit een discotheek onder.', 'Obok jest klub nocny.'],
  '-latecheckin': ['Kein später Check-in.', 'Late check-in was not possible.', 'Arrivée tardive impossible.', 'No hay check-in tardío.', 'Check-in tardi impossibile.', 'Laat inchecken is niet mogelijk.', 'Późne zameldowanie było niemożliwe.'],
  '-noparking': ['Es gibt keinen Parkplatz.', 'Parking was a nightmare.', 'Pas de parking.', 'No hay aparcamiento.', 'Difficile parcheggiare.', 'Geen parkeerplaats.', 'Brak parkingu.'],
  '+parking': ['Kostenloser Parkplatz.', 'Free parking.', 'Parking gratuit.', 'Aparcamiento gratuito.', 'Parcheggio privato.', 'Gratis parkeren.', 'Darmowy parking.'],
};

test('neue Stichworte werden in sieben Sprachen erkannt', () => {
  for (const [want, texts] of Object.entries(CASES)) for (const text of texts) assert.ok(found(text).includes(want), `${want}: ${text} → ${found(text)}`);
});

test('Verneinung und Entwarnung erzeugen keine Warnung', () => {
  for (const text of ['Keine laute Straße.', 'Not a busy street at all.', 'Es gibt keinen Nachtclub in der Nähe.', 'Laute Straße: kein Problem.'])
    assert.ok(!found(text).some(k => k === '-street' || k === '-nightclub'), `${text} → ${found(text)}`);
  assert.ok(!found('There is no free parking.').includes('+parking'));
});

test('Straßenlärm bleibt nur „laut“, ohne zweites Stichwort', () => {
  assert.deepEqual(found('Viel Straßenlärm.'), ['-laut']);
});

test('laute Straße und Nachtclub widersprechen dem Wunsch „ruhig“', () => {
  for (const text of ['A very busy street.', 'There is a nightclub.'])
    assert.equal(R.reviewConflicts(H.reviewHints(text), ['quiet']).length, 1, text);
});
