// R6-49: das Panel weicht Elementen der Seite unten in seiner Spalte nach oben aus.
// jsdom rechnet kein Layout: Rechtecke und elementsFromPoint kommen aus dem Test.
const test = require('node:test');
const assert = require('node:assert/strict');
const { JSDOM, makePage, searchBody, shadow, until, closeAll, chromeMock } = require('./helpers/dom');

const skip = !JSDOM && 'jsdom fehlt';
test.after(closeAll);

// Fenster 1024×768, Panel 360×300 rechts unten; obstacles = [{ id, top, bottom }] in der Spalte rechts
function layout(w, obstacles) {
  Object.defineProperty(w, 'innerWidth', { value: 1024, configurable: true });
  Object.defineProperty(w, 'innerHeight', { value: 768, configurable: true });
  w.HTMLElement.prototype.getBoundingClientRect = function () {
    const o = obstacles.find(o => o.id === this.id);
    const r = o ? { left: 600, right: 1024, top: o.top, bottom: o.bottom } : this.classList.contains('box') ? { left: 648, right: 1008, top: 452, bottom: 752 } : { left: 0, right: 0, top: 0, bottom: 0 };
    return { ...r, width: r.right - r.left, height: r.bottom - r.top };
  };
  w.document.elementsFromPoint = (x, y) => [
    w.document.querySelector('[data-staymatch]'),
    ...obstacles.filter(o => x >= 600 && y >= o.top && y < o.bottom).map(o => w.document.getElementById(o.id)),
    w.document.body,
  ].filter(Boolean);
}

async function panelWith(html, obstacles, settings) {
  const chrome = chromeMock(settings ? { settings } : {});
  const page = makePage({ body: searchBody() + html, chrome, scripts: [] });
  layout(page.w, obstacles);
  const { CONTENT_SCRIPTS, src } = require('./helpers/dom');
  for (const f of CONTENT_SCRIPTS) page.w.eval(src(f));
  const box = await until(() => shadow(page.doc, 'sm-search')?.querySelector('.box'));
  return { ...page, box, current: () => shadow(page.doc, 'sm-search').querySelector('.box') };
}

test('ohne Hindernis bleibt das Panel rechts unten', { skip }, async () => {
  const { box } = await panelWith('', []);
  assert.equal(box.style.bottom, '');
  assert.equal(box.style.maxHeight, '');
});

test('Cookie-Banner und Chat darüber: Panel schiebt sich über beide', { skip }, async () => {
  const { box } = await panelWith('<div id="cookie" style="position:fixed">Cookies</div><div id="chat" style="position:fixed">Chat</div>',
    [{ id: 'cookie', top: 648, bottom: 768 }, { id: 'chat', top: 560, bottom: 640 }]);
  assert.equal(box.style.bottom, '216px'); // 768 - 560 + 8
  assert.match(box.style.maxHeight, /-258px \+ 100vh/);
});

test('Karten-Zoom in klebender Karte zählt, Knopf in scrollender Trefferkarte nicht', { skip }, async () => {
  const map = await panelWith('<div style="position:sticky"><button id="zoom">+</button></div>', [{ id: 'zoom', top: 680, bottom: 720 }]);
  assert.equal(map.box.style.bottom, '96px');
  const card = await panelWith('<div><button id="heart">♥</button></div>', [{ id: 'heart', top: 680, bottom: 720 }]);
  assert.equal(card.box.style.bottom, '');
});

test('Vollbild-Overlay: nicht ausweichen', { skip }, async () => {
  const { box } = await panelWith('<div id="modal" style="position:fixed"></div>', [{ id: 'modal', top: 0, bottom: 768 }]);
  assert.equal(box.style.bottom, '');
});

test('selbst verschobenes Panel bleibt, wo es ist', { skip }, async () => {
  const { box } = await panelWith('<div id="cookie" style="position:fixed"></div>', [{ id: 'cookie', top: 648, bottom: 768 }], { panelPos: { x: 100, y: 100 } });
  assert.equal(box.style.top, '100px');
  assert.equal(box.style.bottom, 'auto');
});

test('verschwindet der Banner, rutscht das Panel zurück', { skip }, async () => {
  const obstacles = [{ id: 'cookie', top: 648, bottom: 768 }];
  const page = await panelWith('<div id="cookie" style="position:fixed"></div>', obstacles);
  assert.equal(page.box.style.bottom, '128px');
  obstacles.length = 0;
  page.doc.getElementById('cookie').remove();
  assert.equal(await until(() => page.current().style.bottom === ''), true);
});
