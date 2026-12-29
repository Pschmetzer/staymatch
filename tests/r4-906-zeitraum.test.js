// R4-906: ein anderer Zeitraum ändert die Gewichte, also wird neu gewertet
const test = require('node:test');
const assert = require('node:assert/strict');
const { bootApp, search, until, tick, hasDom } = require('./helpers/app-dom');
const dom = { skip: !hasDom && 'jsdom fehlt' };

const set = (w, id, v) => { const el = w.document.getElementById(id); el.value = v; el.dispatchEvent(new w.Event('input', { bubbles: true })); };
const day = (n) => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10);
const scores = (w) => [...w.document.querySelectorAll('#results [id^="area-"]')].map((c) => `${c.querySelector('h3')?.textContent} ${c.querySelector('.score')?.textContent}`);

test('längerer Aufenthalt wertet neu und entspricht einer frischen Suche', dom, async () => {
  const w = bootApp();
  set(w, 'checkin', day(30)); set(w, 'checkout', day(34));
  await search(w, 'Salzburg');
  const before = scores(w);
  assert.ok(before.length > 0);
  set(w, 'checkout', day(50)); // 20 Nächte: Supermärkte, Ruhe und Sport zählen mehr
  await until(() => scores(w).join() !== before.join());
  const fresh = bootApp();
  set(fresh, 'checkin', day(30)); set(fresh, 'checkout', day(50));
  await search(fresh, 'Salzburg');
  await tick(400);
  assert.deepEqual(scores(w), scores(fresh));
});
