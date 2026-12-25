// R6-177: Parser-Last bei 300 Karten. Die Zeit (jsdom, bester von 5 Läufen) fängt grobe Rückschritte,
// die gezählten innerText-Zugriffe (im Browser erzwingt jeder ein Layout) jede neue Nutzung.
const test = require('node:test');
const assert = require('node:assert/strict');
const D = require('./helpers/dom.js');
const skip = !D.JSDOM && 'jsdom nicht installiert (npm install --prefix tests)';
test.after(D.closeAll);

const N = 300, LIMIT_MS = 150;
const INNER_TEXT_PER_CARD = 4; // Karte, Preiszeile, Titel, Name

for (const state of [false, true]) {
  test(`R6-177: ${N} Karten ${state ? 'mit' : 'ohne'} Seitenzustand unter ${LIMIT_MS} ms, ${INNER_TEXT_PER_CARD}× innerText je Karte`, { skip }, () => {
    const cards = Array.from({ length: N }, (_, i) => ({ id: String(1000 + i), price: 300 + i, rating: '4.80', count: 50 }));
    const { w, doc } = D.makePage({ body: D.searchBody(cards, state), scripts: ['core.js', 'parse.js'] });
    let calls = 0;
    const proto = w.HTMLElement.prototype, get = Object.getOwnPropertyDescriptor(proto, 'innerText').get;
    Object.defineProperty(proto, 'innerText', { get() { calls++; return get.call(this); }, configurable: true });
    let best = Infinity, most = 0;
    for (let i = 0; i < 5; i++) {
      calls = 0;
      const start = performance.now();
      assert.equal(w.StayMatchParse.parseSearch(doc).length, N);
      best = Math.min(best, performance.now() - start);
      most = Math.max(most, calls);
    }
    assert.ok(most <= N * INNER_TEXT_PER_CARD, `${most} innerText-Zugriffe (höchstens ${N * INNER_TEXT_PER_CARD}): neue Nutzung erzwingt Layout je Karte`);
    assert.ok(best < LIMIT_MS, `${best.toFixed(0)} ms (Grenze ${LIMIT_MS} ms)`);
  });
}
