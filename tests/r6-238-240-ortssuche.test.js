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
  await dom.until(() => $('errMsg').textContent.includes('antwortet nicht')); // Fehlermeldungen stehen in #errMsg (role=alert)
  assert.equal(limit, 15000);
  assert.equal($('retry').hidden, false);
  w.close();
});

const hit = (addresstype, name, extra) => ({ addresstype, display_name: name, lat: '41.9', lon: '12.5', importance: 0.8, boundingbox: ['41.8', '42.0', '12.4', '12.6'], ...extra });
async function searchFor(results, term) {
  let overpass = 0;
  const w = dom.bootApp({ fetch: async u => {
    if (u.includes('nominatim')) return { ok: true, status: 200, json: async () => results };
    if (/overpass/.test(u)) overpass++;
    return undefined;
  } });
  const $ = id => w.document.getElementById(id);
  $('city').value = term;
  $('f').dispatchEvent(new w.Event('submit', { cancelable: true }));
  await dom.until(() => !$('go').disabled && (/Fehler:|Mehrere/.test($('status').textContent + $('errMsg').textContent) || overpass));
  const out = { status: $('status').textContent + $('errMsg').textContent, retry: !$('retry').hidden, overpass };
  w.close();
  return out;
}

test('R6-239: Straße oder Strand ist kein Reiseziel', { skip: !dom }, async () => {
  const r = await searchFor([hit('road', 'Hauptstraße, Irgendwo'), hit('beach', 'Strand, Anderswo')], 'Hauptstraße 9x');
  assert.match(r.status, /Bitte eine Stadt eingeben. „Hauptstraße 9x“/);
  assert.equal(r.overpass, 0);
  assert.equal(r.retry, false);
});

test('R6-239: Orte und Stadtteile gelten, Treffer ohne Angabe auch', () => {
  const SM = require('../web/scoring.js') && globalThis.StayMatch;
  for (const k of ['city', 'town', 'village', 'municipality', 'borough', 'suburb', 'island', undefined]) assert.ok(SM.isDestination({ addresstype: k }), String(k));
  for (const k of ['road', 'beach', 'railway', 'amenity', 'tourism', 'house']) assert.ok(!SM.isDestination({ addresstype: k }), k);
});

test('R6-240: Land oder Bundesland bricht ab, statt irgendeine Mitte zu bewerten', { skip: !dom }, async () => {
  for (const [type, name] of [['country', 'Italien'], ['state', 'Bayern']]) {
    const r = await searchFor([hit(type, name, { boundingbox: ['36.0', '47.0', '6.6', '18.5'] })], name);
    assert.match(r.status, new RegExp(`„${name}“ ist ein ganzes Land oder eine Region`));
    assert.equal(r.overpass, 0);
  }
});

test('R6-240: Zwergstaaten bleiben ein Ziel', () => {
  const SM = require('../web/scoring.js') && globalThis.StayMatch;
  const monaco = { addresstype: 'country', boundingbox: ['43.51', '43.75', '7.40', '7.59'] };
  assert.ok(SM.isDestination(monaco) && !SM.isRegion(monaco));
});

test('R6-233: bei zugeklappter Karte lädt die Live-Suche kein Leaflet', { skip: !dom }, async () => {
  const run = async hidden => {
    const w = dom.bootApp({ fetch: async u => u.includes('nominatim') ? { ok: true, status: 200, json: async () => [hit('city', 'Testort, Land')] } : undefined });
    const $ = id => w.document.getElementById(id);
    $('mapWrap').hidden = hidden;
    $('city').value = 'Testort';
    $('f').dispatchEvent(new w.Event('submit', { cancelable: true }));
    await dom.until(() => w.requests.some(u => /overpass/.test(u)));
    const n = w.document.querySelectorAll('script[src="/vendor/leaflet/leaflet.js"]').length;
    w.close();
    return n;
  };
  assert.equal(await run(false), 1, 'Gegenprobe: sichtbare Karte lädt');
  assert.equal(await run(true), 0);
});
