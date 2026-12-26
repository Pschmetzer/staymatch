// IDEEN 726: Entwurf der Vorstellungs-Nachricht. Synthetische Seite (kein echtes Airbnb).
const test = require('node:test');
const assert = require('node:assert/strict');
const D = require('./helpers/dom.js');
const skip = !D.JSDOM && 'jsdom nicht installiert (npm install --prefix tests)';
const { makePage, chromeMock, shadow, until } = D;
test.after(D.closeAll);

const ROOM = `<script type="application/ld+json">${JSON.stringify({ name: 'Loft', aggregateRating: { ratingValue: '4.8', ratingCount: '55' }, geo: { latitude: 41.4, longitude: 2.16 } })}</script>
  <div data-testid="book-it-default"><div>200 € pro Nacht</div></div>`;

test('726: Entwurf nennt nur bekannte Angaben, lässt sich ändern und wird nie gesendet', { skip }, async () => {
  const { doc } = makePage({ body: ROOM, url: 'https://www.airbnb.de/rooms/12345?check_in=2026-05-01&check_out=2026-05-05&adults=4&children=1&pets=1', chrome: chromeMock() });
  const box = await until(() => shadow(doc, 'sm-room')?.querySelector('.box'));
  const button = box.querySelector('[data-key="intro"]');
  assert.equal(button.getAttribute('aria-expanded'), 'false');
  button.click();
  const text = box.querySelector('[data-key="introtext"]');
  assert.match(text.value, /wir sind 5 Personen/);
  assert.match(text.value, /01\.05\.2026 bis 05\.05\.2026 kommen \(4 Nächte\)/);
  assert.match(text.value, /Mit dabei: 1 Kind, 1 Haustier\./);
  assert.ok(!/Freunde|ruhig|sauber/i.test(text.value), 'keine erfundenen Versprechen');
  assert.match(box.textContent, /StayMatch sendet nichts/);
  text.value = 'Eigener Text'; text.oninput();
  assert.equal(box.querySelector('[data-key="introtext"]').value, 'Eigener Text');
});

test('726: ohne Datum und Personenzahl bleibt der Text allgemein', { skip }, async () => {
  const { doc } = makePage({ body: ROOM, url: 'https://www.airbnb.de/rooms/12345', chrome: chromeMock() });
  const box = await until(() => shadow(doc, 'sm-room')?.querySelector('.box'));
  box.querySelector('[data-key="intro"]').click();
  const { value } = box.querySelector('[data-key="introtext"]');
  assert.match(value, /wir interessieren uns/);
  assert.ok(!/Nacht|Nächte|Mit dabei|undefined|NaN/.test(value), value);
});
