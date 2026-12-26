// Reiseplanung im Viertel-Finder (IDEEN 817–825): Rechnung aus plan.js und Anzeige aus app-plan.js.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { bootApp, search, until, hasDom, web } = require('./helpers/app-dom');
const P = require('../web/plan.js');
const dom = { skip: !hasDom && 'jsdom fehlt' };

// App mit Ergebnissen für Lissabon; overpass(query) beantwortet die Abfragen der Reiseplanung
async function boot(overpass, storage = {}) {
  const w = bootApp({ storage, fetch: async (u, o) => (/interpreter/.test(u) && overpass ? { ok: true, status: 200, text: async () => overpass(decodeURIComponent(o.body.slice(5))) } : undefined) });
  for (const f of ['plan.js', 'app-plan.js']) w.eval(fs.readFileSync(path.join(web, f), 'utf8'));
  await search(w, 'Lissabon');
  return w;
}
const at = (a, n, extra = '') => Array.from({ length: n }, (_, i) => `${a.lat + i * 1e-5}\t${a.lon}${extra}`);

test('817: nur Viertel, die stärker wachsen als die Stadt', () => {
  const a = { name: 'A', lat: 38.7, lon: -9.1 }, b = { name: 'B', lat: 38.75, lon: -9.2 };
  const pts = (x, n) => P.parsePoints(at(x, n).join('\n'));
  const res = P.risingAreas([a, b], [...pts(a, 2), ...pts(b, 20)], [...pts(a, 12), ...pts(b, 22)], 800);
  assert.deepEqual(res.map(x => [x.area.name, x.before, x.after]), [['A', 2, 12]]);
  assert.deepEqual(P.risingAreas([a], [], pts(a, 5), 800), []);
  assert.match(P.risingQuery([1, 2, 3, 4], P.yearsAgo(2, new Date('2026-12-26T10:00:00Z'))), /\[date:"2024-12-26T00:00:00Z"\]/);
});

test('817: Knopf nennt das Viertel und sagt, wenn es keine Historie gibt', dom, async () => {
  let area;
  const history = true;
  const rest = at({ lat: 0, lon: 0.5 }, 40); // Rest der Stadt wächst nicht
  const w = await boot(q => [...at(area, q.includes('[date:') && history ? 1 : 9), ...rest].join('\n'));
  area = w.SMApp.view().okAreas[0];
  const $ = id => w.document.getElementById(id);
  assert.equal($('planBox').hidden, false);
  $('riseBtn').click();
  await until(() => !$('riseBtn').disabled);
  assert.match($('riseOut').textContent, new RegExp(area.name));
  assert.match($('riseOut').textContent, /1 → 9/);
  assert.deepEqual(w.errors, []);
});
