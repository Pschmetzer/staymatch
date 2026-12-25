// R6-238 bis R6-240: Ortssuche mit Zeitlimit, nur Orte als Reiseziel
const test = require('node:test');
const assert = require('node:assert/strict');
let dom = null;
try { dom = require('./helpers/app-dom.js'); require('jsdom'); } catch { dom = null; }

test('R6-238: hängt Nominatim, kommt nach dem Zeitlimit eine Meldung mit „Nochmal versuchen“', { skip: !dom }, async () => {
  let limit = 0;
  const w = dom.bootApp({
    beforeScripts: w => { const st = w.setTimeout.bind(w); w.setTimeout = (fn, ms, ...a) => { if (ms === 15000) { limit = ms; ms = 30; } return st(fn, ms, ...a); }; },
    fetch: async (u, opt) => u.includes('nominatim') ? new Promise((_, no) => opt.signal.addEventListener('abort', () => no(new w.DOMException('Abgebrochen', 'AbortError')))) : undefined,
  });
  const $ = id => w.document.getElementById(id);
  $('city').value = 'Nirgendwohausen';
  $('f').dispatchEvent(new w.Event('submit', { cancelable: true }));
  await dom.until(() => $('status').textContent.includes('antwortet nicht'));
  assert.equal(limit, 15000);
  assert.equal($('retry').hidden, false);
  w.close();
});
