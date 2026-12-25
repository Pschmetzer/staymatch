// R6-263 bis R6-272: Hotels-Schicht, harte Filter, Knöpfe bei leerer Liste, Sortierung, Fokus, Karte, Vergleich, Ausblenden.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { bootApp, until, tick, search, hasDom, web } = require('./helpers/app-dom.js');
const dom = { skip: !hasDom && 'jsdom nicht installiert (npm install --prefix tests)' };

// Ersatz für Leaflet: jede Kette geht, Aufrufe werden mitgeschrieben
function fakeLeaflet(w) {
  w.calls = [];
  const chain = name => new w.Proxy(function () {}, {
    get: (t, p) => p === 'then' ? undefined : p === Symbol.toPrimitive ? () => 0 : p in t && p !== 'name' && p !== 'length' ? t[p] : chain(`${name}.${String(p)}`),
    apply: (t, self, args) => { w.calls.push([name, args]); return chain(name); },
    construct: () => chain(name),
  });
  w.L = chain('L');
}
// Vorab-Daten um fehlende Spalten ergänzen (die Dateien kennen wheelchair/dog noch nicht)
const columns = async (u, opt, local) => {
  if (!/data\/.+\.json/.test(u) || /index\.json/.test(u)) return undefined;
  const d = await (await local(u.split('?')[0])).json();
  for (const f of ['wheelchair', 'dog']) if (!d.fields.includes(f)) { d.fields.push(f); d.rows.forEach(x => x.push('')); }
  return { ok: true, status: 200, json: async () => d };
};
const boot = ({ fetch: own, extra = [], ...opt } = {}) => {
  const w = bootApp({ ...opt, beforeScripts: fakeLeaflet, fetch: async (u, o, local) => (own && await own(u, o)) || columns(u, o, local) });
  for (const f of extra) w.eval(fs.readFileSync(path.join(web, f), 'utf8') + `\n//# sourceURL=${f}`);
  return w;
};
const $ = (w, id) => w.document.getElementById(id);
const set = (w, id, v) => { $(w, id).value = v; $(w, id).dispatchEvent(new w.Event('change', { bubbles: true })); };
const check = (w, el, on = true) => { el.checked = on; el.dispatchEvent(new w.Event('change', { bubbles: true })); };
const titles = w => [...w.document.querySelectorAll('#results h3')].map(h => h.textContent);
const buttons = w => [...w.document.querySelectorAll('#emptyActions button')];
const count = w => +/^(\d+) Viertel/.exec($(w, 'status').textContent)[1];

test('R6-263: Hotels werden erst beim Einschalten abgefragt; Fehler lassen sich wiederholen', dom, async () => {
  let fail = true; const asked = [];
  const w = boot({ extra: ['insights.js', 'app-more.js'], fetch: async (u, o) => {
    if (!/interpreter/.test(u)) return;
    asked.push(decodeURIComponent(o.body));
    if (fail) return { ok: false, status: 504 };
    return { ok: true, status: 200, json: async () => ({ elements: [{ lat: 48.2, lon: 16.37, tags: { name: 'A', stars: '5' } }, { center: { lat: 48.21, lon: 16.36 }, tags: { stars: '4S' } }, { lat: 48.2, lon: 16.3, tags: { stars: 'x' } }] }) };
  } });
  await search(w, 'Wien');
  assert.equal(asked.length, 0);
  check(w, $(w, 'hotelsOn'));
  await until(() => /konnten nicht/.test($(w, 'hotelOut').textContent));
  assert.equal($(w, 'hotelRetry').hidden, false);
  assert.match(asked[0], /\["tourism"="hotel"\]\["stars"\]/);
  fail = false; $(w, 'hotelRetry').click();
  await until(() => /^2 Hotels mit Sterne-Angabe, davon 1 /.test($(w, 'hotelOut').textContent));
  assert.deepEqual(w.errors, []);
});

test('R6-264: Bahn- und Restaurantfilter blenden Viertel aus und werden gemerkt und geteilt', dom, async () => {
  const w = boot();
  await search(w, 'Wien');
  const all = count(w);
  set(w, 'maxtransit', '300'); set(w, 'minfood', '25');
  await until(() => count(w) < all);
  const saved = JSON.parse(w.localStorage.getItem('sm_form'));
  assert.deepEqual([saved.mt, saved.mf], ['300', '25']);
  const s = w.StayMatch.shareDecode(w.StayMatch.shareEncode({ ...saved, people: [{ name: 'A', type: 'chill' }], wishes: [], fairness: 0.6, m: [], mw: 'g' }));
  assert.deepEqual([s.form.mt, s.form.mf], ['300', '25']);
});

test('R6-265/266: leere Liste bietet Knöpfe; „Vetos lösen“ fokussiert den Haken, „entfernen“ lässt sich rückgängig machen', dom, async () => {
  const veto = ['party'];
  const w = boot({ storage: { sm_people: [{ name: 'Tom', type: 'chill', veto }, { name: 'Lena', type: 'party' }], sm_form: { c: 'Wien', mc: '2', mf: '25', mt: '300' } } });
  // Jedes „Nie“ schließt hier jedes Viertel aus (die echte Schwelle hängt an den Daten)
  w.StayMatch.vetoes = (norm, ppl) => ppl.flatMap(p => (p.veto || []).map(cat => ({ name: p.name, cat, label: 'Party' })));
  await search(w, 'Wien');
  assert.match($(w, 'status').textContent, /durch ein Veto/);
  const labels = buttons(w).map(b => b.textContent);
  for (const l of ['Vetos von Tom lösen', 'Umkreis 1,2 km', 'Zentrumsfilter aufheben', 'Bahn-Filter aufheben', 'Restaurant-Filter aufheben', 'Alle Vetos entfernen']) assert.ok(labels.includes(l), l);
  assert.ok(!labels.includes('Vetos von Lena lösen'));
  buttons(w)[0].click();
  assert.equal(w.document.activeElement.getAttribute('aria-label'), 'Nie Party für Tom');
  buttons(w).find(b => b.textContent === 'Alle Vetos entfernen').click();
  await until(() => titles(w).length);
  assert.equal($(w, 'emptyActions'), null);
  $(w, 'undoBtn').click();
  await until(() => buttons(w).length);
});

test('R6-267: gewählte Sortierung wird gespeichert, geladen und im Link übergeben, auch gegen den Luxus-Vorschlag', dom, async () => {
  const w = boot();
  await search(w, 'Wien');
  set(w, 'sort', 'center');
  const saved = JSON.parse(w.localStorage.getItem('sm_form'));
  assert.equal(saved.so, 'center');
  const s = w.StayMatch.shareDecode(w.StayMatch.shareEncode({ ...saved, people: [{ name: 'A', type: 'chill' }], wishes: [], fairness: 0.6, m: [], mw: 'g' }));
  assert.equal(s.form.so, 'center');
  const again = boot({ storage: { sm_form: { c: 'Wien', so: 'fair' }, sm_wishes: ['luxury'] } });
  await search(again, 'Wien');
  assert.equal($(again, 'sort').value, 'fair');
});

test('R6-268/269/270: Fokus nach „Mehr“, Knopf zur eigenen Karte, Zentrum eingezeichnet', dom, async () => {
  const w = boot();
  await search(w, 'Wien');
  $(w, 'more').click();
  await until(() => w.document.activeElement.id === 'area-8');
  const btn = w.document.querySelector('#area-2 button[data-map]');
  assert.ok(w.document.querySelector('#area-2 a.sub2[href*="openstreetmap.org/?mlat"]'));
  w.calls.length = 0; btn.click();
  assert.ok(w.calls.some(([n]) => n.endsWith('.flyTo')));
  set(w, 'maxcenter', '10');
  await until(() => w.calls.some(([n, a]) => n.endsWith('.bindTooltip') && a[0] === 'Zentrum (Annahme)'));
});

test('R6-271: vier Viertel nebeneinander, das fünfte verdrängt das älteste', dom, async () => {
  const w = boot();
  await search(w, 'Wien');
  const names = titles(w).map(x => x.replace(/^\d+\. /, ''));
  const pick = i => check(w, w.document.querySelector(`#area-${i} input[data-k]`));
  [0, 1, 2, 3].forEach(pick);
  assert.equal(w.document.querySelectorAll('.cmp-table thead th').length, 5);
  pick(4);
  assert.deepEqual([...w.document.querySelectorAll('.cmp-table thead th')].slice(1).map(x => x.textContent), names.slice(1, 5));
  assert.equal(w.document.querySelector('#area-0 input[data-k]').checked, false);
  assert.equal(w.document.querySelector('.cmp-scroll').getAttribute('tabindex'), '0');
});

test('R6-272: „Nicht interessiert“ blendet je Stadt aus, „Ausgeblendete zeigen“ holt zurück', dom, async () => {
  const w = boot();
  await search(w, 'Wien');
  const first = titles(w)[0];
  assert.equal($(w, 'showHiddenWrap').hidden, true);
  w.document.querySelector('#area-0 [data-hide]').click();
  await tick(5);
  assert.notEqual(titles(w)[0], first);
  assert.equal($(w, 'hidCount').textContent, '1');
  assert.equal(Object.values(JSON.parse(w.localStorage.getItem('sm_hidden')))[0].length, 1);
  check(w, $(w, 'showHidden'));
  assert.equal(titles(w)[0], first);
  w.document.querySelector('#area-0 [data-hide]').click();
  await tick(5);
  assert.equal($(w, 'showHiddenWrap').hidden, true);
});
