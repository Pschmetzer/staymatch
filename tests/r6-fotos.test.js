// R6-21 bis R6-30: Fotos im Panel. Synthetische Seiten (kein echtes Airbnb).
const test = require('node:test');
const assert = require('node:assert/strict');
const D = require('./helpers/dom.js');
const skip = !D.JSDOM && 'jsdom nicht installiert (npm install --prefix tests)';
const { chromeMock, searchBody, DEFAULT, cardHtml, shadow, until } = D;
require('../extension/core.js');
require('../extension/parse.js');
const P = globalThis.StayMatchParse;
test.after(D.closeAll);
const pic = n => `https://a0.muscache.com/im/pictures/${n}.jpg`;

test('R6-21: alle Kartenfotos, ohne Doppelte, Profilbilder und data:-Platzhalter', { skip }, () => {
  const imgs = [pic(1), pic(2), pic(1) + '?im_w=720', 'https://a0.muscache.com/im/pictures/user/x.jpg', 'data:image/gif;base64,AAAA', pic(3)]
    .map(u => `<picture><img src="${u}"></picture>`).join('');
  const body = cardHtml({ id: '111', price: 600, rating: '4.9' }).replace(/<img[^>]*>/, imgs);
  const { window } = new D.JSDOM(body);
  const [l] = P.fromCards(window.document);
  assert.deepEqual(l.images, [pic(1), pic(2), pic(3)]);
  assert.equal(l.image, pic(1));
  assert.equal(P.photoList(Array.from({ length: 20 }, (_, i) => pic(i))).length, 8);
});

test('R6-21: Fotos aus Seitendaten und Karte werden zusammengeführt', { skip }, () => {
  const state = D.statePage([DEFAULT[0]]).replace('"propertyId":"111",', `"propertyId":"111","contextualPictures":${JSON.stringify([{ picture: pic('s1') }, { picture: pic('s2') }])},`);
  const { window } = new D.JSDOM(state + cardHtml(DEFAULT[0]));
  const [l] = P.parseSearch(window.document);
  assert.deepEqual(l.images, [pic('s1'), pic('s2'), 'https://a0.muscache.com/111.jpg']);
  assert.equal(l.image, pic('s1'));
});

test('R6-22: der Pool behält Bild, die ersten 3 Fotos und propertyId', () => {
  require('../extension/pool.js');
  const l = { id: '1', propertyId: 'p1', image: pic(1), images: [1, 2, 3, 4, 5].map(pic) };
  const item = globalThis.StayMatchPool.mergePool(null, 'https://www.airbnb.de/s/x', [l]).items['1'];
  assert.equal(item.image, pic(1));
  assert.equal(item.propertyId, 'p1');
  assert.deepEqual(item.images, [1, 2, 3].map(pic));
});

const TRIP = { savedAt: 1, city: 'Barcelona', people: ['a', 'b'], nights: 4, budget: 2400, checkin: '2026-05-01', areas: [{ name: 'Gràcia', lat: 41.4, lon: 2.16, total: 82, min: 70, minName: 'Lena' }] };
async function panel(store = {}, body = searchBody(), opts = {}) {
  const env = D.makePage({ body, chrome: chromeMock({ trip: TRIP, ...store }), ...opts });
  const box = await until(() => shadow(env.doc, 'sm-search')?.querySelector('.box'));
  assert.ok(box, 'Panel fehlt');
  return { ...env, box, root: () => shadow(env.doc, 'sm-search') };
}

test('R6-23: Kachel mit Initialen und Emoji; kaputtes Foto wird entfernt', { skip }, async () => {
  const { box, w } = await panel();
  const ph = box.querySelector('.item .ph');
  assert.equal(ph.querySelector('.fallback .ini').textContent, 'T1');
  assert.match(ph.querySelector('.fallback').textContent, /🏢/);
  assert.equal(ph.querySelector('.fallback').getAttribute('aria-hidden'), 'true');
  const img = ph.querySelector('img');
  img.dispatchEvent(new w.Event('error'));
  assert.equal(ph.querySelector('img'), null);
  assert.ok(ph.querySelector('.fallback'));
});

test('R6-24: das Kartenfoto ist dekorativ, der Name steht nur im Link', { skip }, async () => {
  const { box } = await panel();
  for (const img of box.querySelectorAll('.ph img')) assert.equal(img.getAttribute('alt'), '');
  assert.ok(box.querySelector('.item a.name').textContent);
});

test('R6-25: Bildbreite nur bei Airbnb-Adressen mit im_w umschreiben', () => {
  assert.equal(P.sizedImage(pic(1) + '?im_w=1200', 720), pic(1) + '?im_w=720');
  assert.equal(P.sizedImage(pic(1) + '?a=1&im_w=240&b=2', 720), pic(1) + '?a=1&im_w=720&b=2');
  for (const u of [pic(1), 'https://evil.example/x.jpg?im_w=1200', 'https://muscache.com.evil.example/x.jpg?im_w=1200']) assert.equal(P.sizedImage(u, 720), u);
});

test('R6-25: scheitert die kleinere Fassung, wird die ursprüngliche geladen, erst dann die Kachel', { skip }, async () => {
  const body = searchBody([DEFAULT[0]], false).replace('111.jpg', '111.jpg?im_w=1200');
  const { box, w } = await panel({}, body);
  const img = box.querySelector('.ph img');
  assert.match(img.getAttribute('src'), /im_w=720$/);
  img.dispatchEvent(new w.Event('error'));
  assert.match(img.getAttribute('src'), /im_w=1200$/);
  img.dispatchEvent(new w.Event('error'));
  assert.equal(box.querySelector('.ph img'), null);
});

const withPics = n => D.statePage(DEFAULT).replace(/"propertyId":"(\d+)",/g, (m, id) => `${m}"contextualPictures":${JSON.stringify(Array.from({ length: n }, (_, i) => ({ picture: pic(`${id}-${i}`) })))},`)
  + `<main>${DEFAULT.map(cardHtml).join('')}</main>`;

test('R6-26: je Karte nur ein Foto, asynchron und mit niedriger Priorität', { skip }, async () => {
  const { box } = await panel({}, withPics(5));
  for (const ph of box.querySelectorAll('.item .ph')) {
    const imgs = ph.querySelectorAll('img');
    assert.equal(imgs.length, 1);
    assert.equal(imgs[0].getAttribute('decoding'), 'async');
    assert.equal(imgs[0].getAttribute('fetchpriority'), 'low');
    assert.match(imgs[0].getAttribute('src'), /-0\.jpg/);
  }
});

test('R6-27: große Ansicht mit Pfeilen, Esc, Fokusfalle; lädt nur das gezeigte Foto', { skip }, async () => {
  const { box, w, doc, root } = await panel({}, withPics(3));
  const open = box.querySelector('.ph button.shot');
  assert.match(open.getAttribute('aria-label'), /^Foto vergrößern: Titel /);
  open.click();
  const lb = () => shadow(doc, 'sm-lightbox');
  const dialog = lb().querySelector('[role="dialog"]');
  assert.equal(dialog.getAttribute('aria-modal'), 'true');
  assert.equal(lb().activeElement, dialog.querySelector('.lb-close'), 'Fokus auf Schließen');
  const count = () => dialog.querySelector('.lb-count').textContent;
  const key = (k, extra = {}) => lb().activeElement.dispatchEvent(new w.KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true, ...extra }));
  assert.equal(count(), 'Foto 1 von 4');
  assert.equal(dialog.querySelectorAll('img').length, 1);
  key('ArrowRight');
  assert.equal(count(), 'Foto 2 von 4');
  assert.match(dialog.querySelector('img').getAttribute('src'), /-1\.jpg/);
  key('ArrowLeft'); key('ArrowLeft');
  assert.equal(count(), 'Foto 4 von 4', 'läuft um');
  // Tab bleibt im Dialog, auch rückwärts
  for (let i = 0; i < 6; i++) { key('Tab'); assert.ok(dialog.contains(lb().activeElement)); }
  key('Tab', { shiftKey: true });
  assert.ok(dialog.contains(lb().activeElement));
  dialog.querySelector('img').dispatchEvent(new w.Event('error'));
  assert.match(dialog.textContent, /lässt sich nicht laden/);
  key('Escape');
  assert.equal(doc.getElementById('sm-lightbox'), null);
  assert.equal(root().activeElement, box.querySelector('.ph button.shot'), 'Fokus zurück auf das Foto');
});

test('R6-28: Link „Alle Fotos“ öffnet die Fototour, im Panel und in der großen Ansicht', { skip }, async () => {
  const { box, doc } = await panel();
  const check = a => {
    const u = new URL(a.href);
    assert.match(u.pathname, /^\/rooms\/\d+$/);
    assert.equal(u.searchParams.get('modal'), 'PHOTO_TOUR_SCROLLABLE');
    assert.equal(u.searchParams.get('adults'), '4');
    assert.equal(a.textContent, 'Alle Fotos');
    assert.equal(a.getAttribute('rel'), 'noopener');
  };
  check(box.querySelector('.item .all-photos a'));
  box.querySelector('.ph button.shot').click();
  check(shadow(doc, 'sm-lightbox').querySelector('.lb-foot a'));
});

test('R6-29: Fotoanzahl nur aus Knopf oder passenden Seitendaten', { skip }, () => {
  const doc = html => new D.JSDOM(html).window.document;
  assert.equal(P.photoCount(doc('<button>Alle 8 Fotos anzeigen</button>'), '5'), 8);
  assert.equal(P.photoCount(doc('<button>Show all 23 photos</button>'), '5'), 23);
  assert.equal(P.photoCount(doc('<button aria-label="Afficher les 12 photos"></button>'), '5'), 12);
  assert.equal(P.photoCount(doc('<button>Alle Fotos anzeigen</button><p>all 3 photos</p><button>Add 3 photos</button>'), '5'), null);
  const state = id => `<script id="data-deferred-state-0" type="application/json">{"id":"${id}","a":{"mediaItems":[{"baseUrl":"x"},{"baseUrl":"y"}]}}</script>`;
  assert.equal(P.photoCount(doc(state('5')), '5'), 2);
  assert.equal(P.photoCount(doc(state('999')), '5'), null, 'Daten einer anderen Unterkunft');
});

test('R6-29: „nur 8 Fotos“ nur bei Wunsch Luxus, ohne Abzug', { skip }, async () => {
  const visited = { 'l:111': { id: '111', photoCount: 8, visits: 1, lastSeen: Date.now() } };
  const plain = await panel(visited);
  assert.doesNotMatch(plain.box.textContent, /nur 8 Fotos/);
  const lux = await panel({ ...visited, quick: { wishes: ['luxury'], tripAt: 2 } });
  assert.match(lux.box.textContent, /nur 8 Fotos \(wenig für eine Luxus-Unterkunft\)/);

  // Unterkunftsseite liest die Zahl, speichert sie und meldet sie
  const room = D.makePage({ url: 'https://www.airbnb.de/rooms/555', chrome: chromeMock({ quick: { wishes: ['luxury'] } }),
    head: '<title>Loft</title>', body: '<main><h1>Loft</h1><button>Alle 8 Fotos anzeigen</button></main><div data-testid="book-it-default">90 € pro Nacht</div>' });
  const box = await until(() => shadow(room.doc, 'sm-room')?.querySelector('.box'));
  assert.match(box.textContent, /nur 8 Fotos/);
  assert.equal(room.chrome.data['l:555'].photoCount, 8);
});

test('R6-30: Mini-Foto im Vergleichskopf, dekorativ; bei Blindverkostung keins', { skip }, async () => {
  const compare = async store => {
    const { box, root } = await panel(store);
    [...box.querySelectorAll('button')].find(b => b.textContent.includes('Vergleich')).click();
    return root().querySelector('.box');
  };
  const box = await compare();
  const heads = [...box.querySelectorAll('thead th a')];
  assert.equal(heads.length, 3);
  for (const a of heads) {
    assert.equal(a.querySelector('.thumb').getAttribute('aria-hidden'), 'true');
    assert.equal(a.querySelector('.thumb img').getAttribute('alt'), '');
    assert.match(a.textContent, /\d\. Titel/);
  }
  assert.equal((await compare({ settings: { blind: true } })).querySelectorAll('.thumb, .ph img, button.shot').length, 0);
});
