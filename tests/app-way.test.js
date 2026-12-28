// Ankunft & Sicherheit (IDEEN 266, 277–280): reine Funktionen und die Seite mit nachgestellten Overpass-Antworten
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { JSDOM } = require('jsdom');
const web = path.join(__dirname, '..', 'web');
const W = require('../web/app-way.js');

const AREA = { name: 'Gràcia', lat: 41.4, lon: 2.16 };
const view = { geo: { name: 'Barcelona' }, ranked: [AREA] };

// Seite mit nachgestelltem App-Zustand; reply(query) liefert die Overpass-Elemente
function boot(reply, { data = { pois: [] }, checkin = '2027-05-07', checkout = '2027-05-11', v = view } = {}) {
  const dom = new JSDOM(`<input id="checkin" value="${checkin}"><input id="checkout" value="${checkout}"><input type="checkbox" id="flexOn"><input id="kids" value="0"><div id="excluded"></div>`, { runScripts: 'outside-only', url: 'https://staymatch.pro/app' });
  const w = dom.window;
  for (const f of ['core.js', 'i18n.js', 'scoring.js']) w.eval(fs.readFileSync(path.join(web, f), 'utf8'));
  w.queries = [];
  w.fetch = async (url, o) => {
    const q = decodeURIComponent(o.body.slice(5)); w.queries.push(q);
    const elements = await reply(q);
    return { ok: true, json: async () => ({ elements }) };
  };
  w.SMApp = { view: () => v, data: () => data, people: () => [{ name: 'Du' }, { name: 'Lena' }], cityId: () => 'barcelona' };
  w.eval(fs.readFileSync(path.join(web, 'app-way.js'), 'utf8'));
  return w;
}
const tick = () => new Promise(r => setTimeout(r, 10));
const button = (w, sel, i = 0) => w.document.querySelectorAll(sel + ' button')[i];

test('266: Notrufnummern je Land, unbekannte Stadt bekommt nur 112', () => {
  assert.deepEqual(W.emergencyFor('wien'), { cc: 'at', general: '112', police: '133', ambulance: '144', fire: '122' });
  assert.deepEqual(W.emergencyFor('nirgendwo'), { cc: null, general: '112' });
  assert.equal(W.emergencyFor('constructor').cc, null);
});

test('266: Orte werden nach Entfernung sortiert, ohne Koordinate fallen sie weg', () => {
  const list = W.places([{ lat: 41.41, lon: 2.16, tags: { name: 'weit' } }, { center: { lat: 41.401, lon: 2.16 }, tags: {} }, { tags: { name: 'ohne' } }], AREA);
  assert.equal(list.length, 2);
  assert.ok(list[0].m < list[1].m);
});

test('266: Seite zeigt Nummern und erst nach Klick Apotheken und Krankenhaus', async () => {
  const w = boot(() => [{ lat: 41.401, lon: 2.16, tags: { amenity: 'pharmacy', name: 'Farmàcia Sol' } }, { lat: 41.41, lon: 2.16, tags: { amenity: 'hospital', name: 'Clínic', emergency: 'yes' } }]);
  const box = w.document.getElementById('wayHealth');
  assert.match(box.textContent, /112/);
  assert.match(box.textContent, /091/);
  assert.equal(w.queries.length, 0);
  button(w, '#wayHealth').click(); await tick();
  assert.match(box.textContent, /Farmàcia Sol/);
  assert.match(box.textContent, /Clínic.*Notaufnahme/);
});

test('266: Ausfall aller Server gibt eine Meldung, der Knopf bleibt nutzbar', async () => {
  const w = boot(() => { throw new Error('down'); });
  button(w, '#wayHealth').click(); await tick();
  assert.match(w.document.getElementById('wayHealth').textContent, /fehlgeschlagen/);
  assert.equal(button(w, '#wayHealth').disabled, false);
});

// Zwei Wege zwischen A und B: kurz und unbeleuchtet oder etwas länger und beleuchtet
const way = (tags, pts) => ({ type: 'way', tags, geometry: pts.map(([lat, lon]) => ({ lat, lon })) });
const START = { lat: 41.4, lon: 2.16 }, GOAL = { lat: 41.4, lon: 2.166 };
const dark = way({ highway: 'path', lit: 'no', name: 'Dunkelpfad' }, [[41.4, 2.16], [41.4, 2.163], [41.4, 2.166]]);
const bright = way({ highway: 'residential', lit: 'yes', name: 'Carrer Llum' }, [[41.4, 2.16], [41.401, 2.163], [41.4, 2.166]]);

test('277: der beleuchtete Umweg gewinnt gegen den kurzen dunklen Weg', () => {
  const r = W.safeRoute([dark, bright], START, GOAL);
  assert.deepEqual(r.streets, ['Carrer Llum']);
  assert.equal(Math.round(r.lit), Math.round(r.m));
  assert.equal(W.safeRoute([dark], START, GOAL).unlit > 0, true); // ohne Alternative: der dunkle Weg, mit Anteil
});

test('277: ohne Verbindung oder zu weit weg vom Netz gibt es keinen Weg', () => {
  assert.equal(W.safeRoute([], START, GOAL), null);
  assert.equal(W.safeRoute([way({ highway: 'residential' }, [[41.4, 2.16], [41.4, 2.1601]])], START, GOAL), null);
});

test('277: Startpunkte sind Ankerpunkt und Haltestellen in Reichweite', () => {
  const pois = [{ cat: 'transit', lat: 41.403, lon: 2.16, name: 'Fontana' }, { cat: 'transit', lat: 41.5, lon: 2.16, name: 'fern' }, { cat: 'food', lat: 41.402, lon: 2.16 }];
  const s = W.startPoints(AREA, pois, { lat: 41.405, lon: 2.16, text: 'Sants' });
  assert.deepEqual(s.map(x => x.name), ['Sants', 'Fontana']);
});

test('277: Seite berechnet den Weg nach Klick', async () => {
  const w = boot(() => [way({ highway: 'residential', lit: 'yes', name: 'Carrer Llum' }, [[41.403, 2.16], [41.4, 2.16]])], { data: { pois: [{ cat: 'transit', lat: 41.403, lon: 2.16, name: 'Fontana' }] } });
  button(w, '#wayHome').click(); await tick();
  assert.match(w.document.getElementById('wayHome').textContent, /Carrer Llum/);
  assert.match(w.document.getElementById('wayHome').textContent, /Beleuchtet: 100 %/);
});

test('278: Taxi zählt je Fahrzeug, Bahn je Person; günstigste zuerst', () => {
  const o = W.transferOptions({ taxi: 40, train: 6, bus: '' }, 5, 2);
  assert.deepEqual(o.map(x => [x.kind, x.total, x.perPerson]), [['train', 60, 12], ['taxi', 160, 32]]);
  assert.equal(o[1].cars, 2);
  assert.deepEqual(W.transferOptions({ taxi: -1, train: 'x' }, 0), []);
});

test('278: Seite rechnet mit Richtwerten und eigenen Preisen', () => {
  const w = boot(() => []), box = w.document.getElementById('wayAirport');
  assert.match(box.textContent, /BCN/);
  const taxi = w.document.getElementById('wayTaxi');
  taxi.value = '2'; taxi.dispatchEvent(new w.Event('input'));
  assert.match(box.querySelector('li').textContent, /^Taxi: 4,00.*am günstigsten/);
});

test('279: Schließfächer nach Klick, leere Antwort mit Hinweis', async () => {
  const w = boot(q => q.includes('luggage_locker') ? [{ lat: 41.401, lon: 2.16, tags: { amenity: 'luggage_locker', name: 'Locker Sants', opening_hours: '24/7' } }] : []);
  button(w, '#wayLuggage').click(); await tick();
  assert.match(w.document.getElementById('wayLuggage').textContent, /Locker Sants.*24\/7/);
  const empty = boot(() => []);
  button(empty, '#wayLuggage').click(); await tick();
  assert.match(empty.document.getElementById('wayLuggage').textContent, /nichts eingetragen/);
});

test('280: .ics mit ganztägigen und zeitlichen Terminen, Sonderzeichen maskiert, Zeilen gefaltet', () => {
  const ics = W.buildIcs([{ day: '2027-05-07', title: 'Anreise; Gràcia, BCN' }, { day: '2027-05-08', time: '23:30', title: 'x'.repeat(100) }], new Date('2027-01-01T10:00:00Z'));
  assert.match(ics, /DTSTART;VALUE=DATE:20270507\r\nDTEND;VALUE=DATE:20270508/);
  assert.match(ics, /SUMMARY:Anreise\\; Gràcia\\, BCN/);
  assert.match(ics, /DTSTART:20270508T233000\r\nDTEND:20270508T235959/);
  assert.ok(ics.split('\r\n').every(l => Buffer.byteLength(l) <= 75));
  assert.ok(ics.endsWith('END:VCALENDAR\r\n'));
});

test('280: eigene Termine lesen, ungültige Zeilen zählen', () => {
  const p = W.parsePlan('2027-05-08 9:05 Frühstück\n2027-02-30 Unsinn\nirgendwas\n2027-05-09 Ausflug');
  assert.deepEqual(p.events.map(e => [e.day, e.time, e.title]), [['2027-05-08', '09:05', 'Frühstück'], ['2027-05-09', null, 'Ausflug']]);
  assert.equal(p.skipped, 2);
});

test('280: Seite verlangt feste Daten', () => {
  const w = boot(() => [], { checkout: '2027-05-07' });
  button(w, '#wayCalendar').click();
  assert.match(w.document.getElementById('wayCalendar').textContent, /feste Daten/);
});
