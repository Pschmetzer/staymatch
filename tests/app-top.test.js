// Aktionen rund um die besten Viertel (web/app-top.js, IDEEN 674–682)
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { bootApp, search, until, hasDom, web } = require('./helpers/web');
const opts = { skip: !hasDom && 'jsdom fehlt' };

async function boot(o = {}) {
  const w = bootApp(o);
  w.eval(fs.readFileSync(path.join(web, 'app-top.js'), 'utf8'));
  return w;
}
const $ = (w, id) => w.document.getElementById(id);
const click = (w, id) => $(w, id).click();
const tick = (w, id) => { $(w, id).checked = true; $(w, id).dispatchEvent(new w.Event('change', { bubbles: true })); };

test('674: Viertel mit wenig Daten erscheinen erst auf Wunsch, mit Hinweis', opts, async () => {
  const w = await boot();
  await search(w, 'Lissabon');
  assert.equal($(w, 'thinList').hidden, true);
  const n = +$(w, 'thinCount').textContent;
  assert.ok(n > 0, 'Lissabon hat ausgefilterte Viertel');
  assert.equal($(w, 'thinWrap').hidden, false);
  tick(w, 'showThin');
  assert.equal($(w, 'thinList').hidden, false);
  const items = [...$(w, 'thinList').querySelectorAll('li')];
  assert.equal(items.length, Math.min(12, n));
  assert.ok(items.every(li => /Wenig Daten/.test(li.textContent)));
  assert.match(items[0].querySelector('a').href, /^https:\/\/www\.airbnb\./);
  assert.deepEqual(w.errors, []);
});

test('674: ohne Ergebnisse gibt es weder Haken noch Liste', opts, async () => {
  const w = await boot();
  assert.equal($(w, 'thinWrap').hidden, true);
  assert.equal($(w, 'thinList').hidden, true);
});
