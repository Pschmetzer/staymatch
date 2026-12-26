// IDEEN 353: Unveränderte Seite erneut lesen kostet weder JSON.parse noch innerText.
const test = require('node:test');
const assert = require('node:assert/strict');
let D; try { D = require('./helpers/dom.js'); } catch { D = null; }
const skip = D ? false : 'jsdom fehlt (cd tests && npm ci)';
if (D) test.after(() => D.closeAll());

test('IDEEN 353: zweiter Durchlauf liest kein innerText und parst kein JSON', { skip }, () => {
  require('../extension/parse.js');
  const { JSDOM } = require('jsdom');
  const state = JSON.stringify({ a: { staysSearch: { results: { searchResults: [{ listing: { id: '1' } }] } } } });
  const { window } = new JSDOM(`<script id="data-deferred-state-0" type="application/json">${state}</script>
    <div data-testid="card-container"><a href="/rooms/1">x</a><div data-testid="listing-card-title">Loft</div><span data-testid="card-badge">Superhost</span></div>`);
  let reads = 0, parses = 0;
  Object.defineProperty(window.HTMLElement.prototype, 'innerText', { configurable: true, get() { reads++; return this.textContent; } });
  const parse = JSON.parse;
  JSON.parse = (...a) => { if (a[0] === state) parses++; return parse(...a); };
  try {
    const first = globalThis.StayMatchParse.parseSearch(window.document);
    assert.ok(reads > 0 && parses === 1);
    reads = 0; parses = 0;
    assert.deepEqual(globalThis.StayMatchParse.parseSearch(window.document), first);
    assert.deepEqual([reads, parses], [0, 0]);
    assert.ok(first[0].badges.includes('Superhost'));
  } finally { JSON.parse = parse; window.close(); }
});
