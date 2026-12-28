// Backlog 182 und 187: Ausstattung und Gastgeber-Infos auf der Unterkunftsseite.
const test = require('node:test');
const assert = require('node:assert/strict');
let D; try { D = require('./helpers/dom.js'); } catch { D = null; }
const skip = D?.JSDOM ? false : 'jsdom fehlt (cd tests && npm ci)';
if (D) test.after(() => D.closeAll());

const LD = '<script type="application/ld+json">{"name":"Loft","aggregateRating":{"ratingValue":"4.9","ratingCount":12}}</script>';
const panel = async body => {
  const p = D.makePage({ url: 'https://www.airbnb.de/rooms/4242', body: LD + body });
  const box = () => D.shadow(p.doc, 'sm-room')?.querySelector('.box');
  assert.ok(await D.until(box));
  return box().textContent;
};

test('Ausstattung: gelesene Merkmale und die nicht gelesenen', { skip }, async () => {
  const text = await panel('<div data-section-id="AMENITIES_DEFAULT"><div>WLAN</div><div>Küche</div><div>Waschmaschine</div><div>Nicht enthalten</div><div>Pool</div></div>');
  assert.match(text, /Ausstattung: WLAN, Küche, Waschmaschine · nicht gelesen: Parkplatz, Klimaanlage, Pool/);
});

test('Ohne Ausstattungs-Abschnitt keine Zeile', { skip }, async () => {
  assert.doesNotMatch(await panel(''), /Ausstattung:/);
});

test('Gastgeber: Superhost, Antwortrate, seit wann', { skip }, async () => {
  const host = lines => `<div data-section-id="MEET_YOUR_HOST">${lines.map(l => `<div>${l}</div>`).join('')}</div>`;
  const a = await panel(host(['Sam ist Superhost.', 'Antwortrate: 98 %', 'Gastgeber seit März 2019']));
  for (const re of [/Superhost/, /Antwortrate 98 %/, /Gastgeber seit 2019/]) assert.match(a, re);
  assert.match(await panel(host(['6 Jahre als Gastgeber'])), /seit 6 Jahren Gastgeber/);
});

test('Backlog 410: gewünschte Ausstattung, die fehlt, steht als Warnung da', { skip }, async () => {
  const chrome = D.chromeMock({ quick: { wishes: ['wifi', 'aircon', 'kitchen'] } });
  const p = D.makePage({ url: 'https://www.airbnb.de/rooms/4242', chrome, body: LD + '<div data-section-id="AMENITIES_DEFAULT"><div>WLAN</div><div>Waschmaschine</div></div>' });
  assert.ok(await D.until(() => D.shadow(p.doc, 'sm-room')?.querySelector('.box')));
  const text = D.shadow(p.doc, 'sm-room').querySelector('.box').textContent;
  assert.match(text, /nicht in der Ausstattung gefunden: Klimaanlage, Küche\./);
  assert.doesNotMatch(text, /keine Küche/, 'nicht doppelt');
});

test('Backlog 410: ohne gelesene Ausstattung keine Fehlanzeige', { skip }, async () => {
  const chrome = D.chromeMock({ quick: { wishes: ['aircon', 'kitchen'] } });
  const p = D.makePage({ url: 'https://www.airbnb.de/rooms/4242', chrome, body: LD });
  assert.ok(await D.until(() => D.shadow(p.doc, 'sm-room')?.querySelector('.box')));
  assert.doesNotMatch(D.shadow(p.doc, 'sm-room').querySelector('.box').textContent, /nicht in der Ausstattung/);
});
