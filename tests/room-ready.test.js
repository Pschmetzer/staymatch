// Unterkunftsseite: lesen, sobald Titel und Buchungsbereich da sind, statt fest zu warten (spätestens nach 10 s).
const test = require('node:test');
const assert = require('node:assert');
const D = require('./helpers/dom.js');

const skip = !D.JSDOM && 'jsdom nicht installiert';
test.after(D.closeAll);
const ROOM = 'https://www.airbnb.de/rooms/111';
const LD = '<script type="application/ld+json">{"aggregateRating":{"ratingValue":4.9,"reviewCount":30}}</script>';
const BOOK = '<div data-testid="book-it-default">120 € pro Nacht</div>';
const panel = doc => D.shadow(doc, 'sm-room')?.querySelector('.box');

test('fertige Seite: Panel sofort, ohne auf die 10 Sekunden zu warten', { skip }, async () => {
  const { doc } = D.makePage({ url: ROOM, body: `<main><h1>Titel 111</h1>${BOOK}</main>`, test: { roomDelay: undefined } });
  assert.ok(await D.until(() => panel(doc)));
});

test('langsame Seite: Panel erst, wenn die Daten nachgeladen sind', { skip }, async () => {
  const { doc } = D.makePage({ url: ROOM, body: '<main></main>', test: { roomDelay: undefined } });
  await D.sleep(100);
  assert.equal(panel(doc), null);
  doc.querySelector('main').innerHTML = `<h1>Titel 111</h1>${BOOK}`;
  assert.ok(await D.until(() => panel(doc)));
});

test('Wechsel zur nächsten Unterkunft: die alte Seite wird nicht unter der neuen Nummer gelesen', { skip }, async () => {
  const { w, doc, chrome, api } = D.makePage({ url: ROOM, head: '<title>Titel 111</title>', body: `${LD}<main><h1>Titel 111</h1>${BOOK}</main>`, test: { roomDelay: undefined } });
  assert.ok(await D.until(() => chrome.data['l:111']));
  w.history.pushState({}, '', '/rooms/222');
  api.route();
  await D.sleep(100);
  assert.equal(chrome.data['l:222'], undefined);
  doc.title = 'Titel 222';
  doc.querySelector('h1').textContent = 'Titel 222';
  assert.ok(await D.until(() => chrome.data['l:222']));
  assert.equal(chrome.data['l:222'].title, 'Titel 222');
});
