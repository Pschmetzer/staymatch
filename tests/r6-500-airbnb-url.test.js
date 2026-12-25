// R6-500: die Airbnb-Such-URL des Schnellstarts (airbnbSearchUrl in web/home-page.js).
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { bootHome, fill, hasDom } = require('./helpers/startseite.js');

// Nur die Funktion aus dem Seitenskript holen, ohne DOM
const source = /^  function airbnbSearchUrl\([\s\S]*?^  }$/m.exec(fs.readFileSync(path.join(__dirname, '..', 'web', 'home-page.js'), 'utf8'))[0];
const airbnbSearchUrl = new Function(`${source}; return airbnbSearchUrl;`)();
const url = (values) => new URL(airbnbSearchUrl({ domain: 'airbnb.de', city: 'Rom', ...values }));
const params = (values) => Object.fromEntries(url(values).searchParams);

test('Stadtname ist im Pfad kodiert', () => {
  for (const [city, path] of [['Zürich', 'Z%C3%BCrich'], ['A Coruña', 'A%20Coru%C3%B1a'], ['  Rom  ', 'Rom'], ['a/b?c#d', 'a%2Fb%3Fc%23d']]) {
    assert.equal(url({ city }).pathname, `/s/${path}/homes`, city);
  }
  assert.equal(url({ domain: 'airbnb.co.uk' }).host, 'www.airbnb.co.uk');
  for (const city of ['', '   ', null, undefined]) assert.equal(airbnbSearchUrl({ domain: 'airbnb.de', city }), null);
});

test('Erwachsene bleiben zwischen 1 und 16 und ganzzahlig', () => {
  for (const [adults, want] of [['', '1'], ['abc', '1'], ['0', '1'], ['-2', '1'], ['1', '1'], ['2.7', '2'], ['16', '16'], ['17', '16'], ['99', '16']]) {
    assert.equal(params({ adults }).adults, want, JSON.stringify(adults));
  }
});

test('Kinder füllen höchstens bis 16 Gäste auf, Budget nur wenn positiv', () => {
  assert.equal(params({ adults: '14', children: '5' }).children, '2');
  assert.equal(params({ adults: '16', children: '1' }).children, undefined);
  assert.equal(params({ children: '-1', maxPrice: '-5' }).children, undefined);
  assert.equal(params({ maxPrice: '0' }).price_max, undefined);
  assert.deepEqual(params({ adults: '2', maxPrice: '120.9' }), { adults: '2', price_max: '120', currency: 'EUR' });
});

test('Abreise am Anreisetag oder davor fällt weg', () => {
  const d = { checkin: '2027-05-10', checkout: '2027-05-12' };
  assert.deepEqual(params(d), { ...d, adults: '1' });
  for (const checkout of ['2027-05-10', '2027-05-09']) assert.deepEqual(params({ ...d, checkout }), { checkin: d.checkin, adults: '1' }, checkout);
  assert.deepEqual(params({ checkout: d.checkout }), { checkout: d.checkout, adults: '1' });
});

test('Formular öffnet genau diese Adresse', { skip: !hasDom }, () => {
  const w = bootHome();
  const form = fill(w, { query: 'Zürich', adults: '30', children: '2', price_max: '90' });
  form.dispatchEvent(new w.Event('submit', { cancelable: true }));
  assert.equal(w.opened.length, 1);
  assert.match(w.opened[0], /^https:\/\/www\.airbnb\.[a-z.]+\/s\/Z%C3%BCrich\/homes\?adults=16&price_max=90&currency=EUR$/);
});
