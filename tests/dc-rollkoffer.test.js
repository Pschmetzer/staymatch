// I-786 Rollkoffer-Wert: Abfrage, Auswertung und Panel (ohne Netz).
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { bootApp, hasDom, search, until, web } = require('./helpers/app-dom');
const T = require('../web/app-reise.js');
const dom = { skip: !hasDom && 'jsdom fehlt' };

const answer = (total, cobble, steps, steep) => ({ elements: [
  { type: 'stat', tags: { len: String(total) } }, { type: 'stat', tags: { len: String(cobble) } },
  { type: 'count', tags: { total: String(steps) } }, { type: 'count', tags: { total: String(steep) } }] });

test('Abfrage: nur Bahnhöfe der Bahn, Korridor entlang der Linie mit sett und Treppen', () => {
  assert.match(T.stationQuery({ lat: 41.4, lon: 2.1 }), /railway"="station".*subway/);
  const q = T.rollQuery({ lat: 41.38, lon: 2.14 }, { lat: 41.4, lon: 2.16 });
  assert.match(q, /around:60,41\.38000,2\.14000,41\.40000,2\.16000/);
  assert.match(q, /sett\|cobblestone/);
  assert.match(q, /"highway"="steps"/);
});

test('Wertung: glatt und kurz ist gut; Pflaster, Treppen und Steigung ziehen ab', () => {
  assert.deepEqual(T.rollStats(answer(2000, 500, 3, 1)), { total: 2000, cobble: 0.25, steps: 3, steep: 1 });
  assert.equal(T.rollStats({ elements: [] }), null);
  assert.equal(T.rollStats(answer(0, 0, 0, 0)), null);
  const flat = { cobble: 0, steps: 0, steep: 0, dist: 500, slope: 1 };
  assert.equal(T.rollScore(flat), 100);
  for (const bad of [{ cobble: 0.3 }, { steps: 2 }, { steep: 1 }, { slope: 8 }, { dist: 2000 }]) assert.ok(T.rollScore({ ...flat, ...bad }) < 100, JSON.stringify(bad));
  assert.equal(T.rollScore({ cobble: 1, steps: 99, steep: 99, dist: 9999, slope: 40 }), 0);
});

test('Panel: erst der Klick fragt, dann stehen Bahnhof und Wert da', dom, async () => {
  const asked = [];
  const w = bootApp({ fetch: async (u, opt) => {
    if (!u.includes('overpass')) return undefined;
    const q = decodeURIComponent(opt.body); asked.push(q);
    const at = /around:8000,([\d.]+),([\d.]+)/.exec(q);
    const json = at ? { elements: [{ lat: +at[1] + 0.005, lon: +at[2], tags: { name: 'Testbahnhof' } }] } : answer(3000, 900, 2, 0);
    return { ok: true, json: async () => json };
  } });
  w.eval(fs.readFileSync(path.join(web, 'app-reise.js'), 'utf8'));
  await search(w, 'Rom');
  const box = w.document.getElementById('rRoll');
  assert.equal(asked.length, 0);
  box.querySelector('button').click();
  await until(() => box.querySelector('meter'));
  assert.equal(asked.length, 2);
  assert.match(box.textContent, /Testbahnhof/);
  assert.match(box.textContent, /Kopfsteinpflaster: etwa 30 %/);
  assert.match(box.textContent, /Treppen am Weg: 2/);
});
