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

const boxOf = u => { const q = new URL(u).searchParams; return ['sw_lat', 'sw_lng', 'ne_lat', 'ne_lng'].map(k => +q.get(k)); };

test('675: ein Airbnb-Link umfasst alle drei Ausschnitte und folgt dem Budget', opts, async () => {
  const w = await boot();
  assert.equal($(w, 'topActions').hidden, true);
  await search(w, 'Lissabon');
  assert.equal($(w, 'topActions').hidden, false);
  const [s, wst, n, e] = boxOf($(w, 'topMap').href);
  for (const a of w.SMApp.view().ranked.slice(0, 3)) assert.ok(a.lat > s && a.lat < n && a.lon > wst && a.lon < e, a.name);
  $(w, 'budget').value = '900'; $(w, 'budget').dispatchEvent(new w.Event('input', { bubbles: true }));
  await until(() => new URL($(w, 'topMap').href).searchParams.has('price_max'));
});

test('airbnbUrl: ohne box bleibt der Ausschnitt um das Viertel, mit box gilt sie', () => {
  require('../web/scoring.js');
  const SM = globalThis.StayMatch, o = { lang: 'de', lat: 38.7, lon: -9.1, name: 'Alfama', city: 'Lissabon', radius: 800 };
  assert.equal(boxOf(SM.airbnbUrl(o))[0], +(38.7 - 800 / 111320).toFixed(5));
  const u = SM.airbnbUrl({ ...o, name: '', box: [1, 2, 3, 4] });
  assert.deepEqual(boxOf(u), [1, 2, 3, 4]);
  assert.equal(decodeURIComponent(new URL(u).pathname), '/s/Lissabon/homes');
});

test('676: „Top 3 in Tabs“ öffnet drei Tabs ohne opener; blockierte stehen als Links da', opts, async () => {
  const w = await boot();
  await search(w, 'Lissabon');
  const wins = [];
  w.open = () => { const x = { opener: w, location: {} }; wins.push(x); return x; };
  click(w, 'topTabs');
  assert.equal(wins.length, 3);
  assert.ok(wins.every(x => x.opener === null && /^https:\/\/www\.airbnb\./.test(x.location.href)));
  assert.equal($(w, 'topMsg').textContent, '');
  let n = 0;
  w.open = () => n++ ? null : { location: {} };
  click(w, 'topTabs');
  assert.equal($(w, 'topMsg').querySelectorAll('a').length, 2);
  assert.match($(w, 'topMsg').textContent, /blockiert/);
});

test('677: Karte im Vollbild, zurück per Knopf, Esc und Sprung in die Liste', opts, async () => {
  const w = await boot();
  assert.equal($(w, 'mapFull').hidden, true, 'ohne Karte kein Knopf');
  const calls = [];
  w.dispatchEvent(new w.CustomEvent('staymatch:map', { detail: { invalidateSize: () => calls.push('size'), scrollWheelZoom: { enable: () => calls.push('on'), disable: () => calls.push('off') } } }));
  await search(w, 'Lissabon');
  const full = () => $(w, 'mapSection').classList.contains('full');
  click(w, 'mapFull');
  assert.ok(full());
  assert.equal($(w, 'mapFull').getAttribute('aria-pressed'), 'true');
  w.document.dispatchEvent(new w.KeyboardEvent('keydown', { key: 'Escape' }));
  assert.ok(!full());
  click(w, 'mapFull');
  $(w, 'area-0').focus();
  assert.ok(!full());
  assert.ok(calls.includes('on') && calls.includes('off'));
});

const group = { sm_people: [{ name: 'Anna Berg', type: 'party' }, { name: 'Tom', type: 'chill' }] };
function grab(w) {
  const got = [];
  Object.defineProperty(w.navigator, 'clipboard', { configurable: true, value: { writeText: async s => { got.push(s); } } });
  return got;
}

test('679: Text für den Gruppenchat mit Top 3, Werten, Links und einer Zeile pro Person', opts, async () => {
  const w = await boot({ storage: group });
  await search(w, 'Lissabon');
  const got = grab(w);
  click(w, 'topText');
  await until(() => got.length);
  const top = w.SMApp.view().ranked.slice(0, 3), lines = got[0].split('\n');
  top.forEach((a, i) => assert.ok(lines.includes(`${i + 1}. ${a.name}: ${a.group.total}/100`)));
  assert.equal(lines.filter(l => l.startsWith('https://www.airbnb.')).length, 3);
  assert.ok(lines.includes(`Anna Berg: ${top.map(a => `${a.name} ${a.group.scores[0]}`).join(' · ')}`));
  assert.ok(lines.some(l => l.startsWith('Tom: ')));
  tick(w, 'shareInit');
  click(w, 'topText');
  await until(() => got.length === 2);
  assert.ok(got[1].includes('A. B.: ') && !got[1].includes('Anna'));
  tick(w, 'shareAnon');
  click(w, 'topText');
  await until(() => got.length === 3);
  assert.ok(got[2].includes('Person 1: ') && !got[2].includes('Tom') && !got[2].includes('A. B.'));
});

test('679: ohne Zwischenablage steht der Text im Feld', opts, async () => {
  const w = await boot();
  await search(w, 'Lissabon');
  Object.defineProperty(w.navigator, 'clipboard', { configurable: true, value: { writeText: async () => { throw new Error('nein'); } } });
  click(w, 'topText');
  await until(() => $(w, 'topBox'));
  assert.match($(w, 'topBox').value, /^StayMatch: /);
  assert.match($(w, 'topMsg').textContent, /Kopieren nicht möglich/);
});

// Handy: grober Zeiger und navigator.share
async function phone(share) {
  const w = bootApp();
  w.matchMedia = q => ({ matches: q === '(pointer: coarse)', addEventListener() {}, removeEventListener() {} });
  w.navigator.share = share;
  w.eval(fs.readFileSync(path.join(web, 'app-top.js'), 'utf8'));
  return w;
}

test('680: am Handy öffnet der Teilen-Knopf das Teilen-Menü statt zu kopieren', opts, async () => {
  const shared = [];
  const w = await phone(async d => { shared.push(d); });
  await search(w, 'Lissabon');
  const got = grab(w);
  assert.equal($(w, 'share').textContent, '🔗 Link teilen');
  click(w, 'share');
  await until(() => $(w, 'shareMsg').textContent);
  assert.match(shared[0].url, /\/app#t=/);
  assert.match($(w, 'shareMsg').textContent, /Geteilt/);
  click(w, 'topText');
  await until(() => shared.length === 2);
  assert.match(shared[1].text, /^StayMatch: /);
  assert.deepEqual(got, []);
});

test('680: abgebrochenes Menü kopiert nichts, ein Fehler fällt auf die Zwischenablage zurück', opts, async () => {
  let name = 'AbortError';
  const w = await phone(async () => { throw Object.assign(new Error(), { name }); });
  const got = grab(w);
  click(w, 'share');
  await new Promise(r => setTimeout(r, 200));
  assert.deepEqual(got, []);
  name = 'NotAllowedError';
  click(w, 'share');
  await until(() => got.length);
  assert.match(got[0], /#t=/);
});

test('681: QR-Code für den Teilen-Link, schwarz auf weiß, mit Namenshinweis', opts, async () => {
  const w = await boot({ storage: group });
  w.eval(fs.readFileSync(path.join(web, 'qr.js'), 'utf8'));
  let rects = 0;
  w.HTMLCanvasElement.prototype.getContext = () => ({ fillRect() { rects++; } });
  await search(w, 'Lissabon');
  click(w, 'qrBtn');
  await until(() => $(w, 'qrBox').hasAttribute('open'));
  assert.ok(rects > 100);
  assert.match($(w, 'qrBox').textContent, /Namen der Mitreisenden/);
  click(w, 'qrClose');
  assert.ok(!$(w, 'qrBox').hasAttribute('open'));
});

test('681: zu lang oder ohne Canvas: Hinweis statt Code', opts, async () => {
  const w = await boot();
  w.HTMLCanvasElement.prototype.getContext = () => null;
  w.eval(fs.readFileSync(path.join(web, 'qr.js'), 'utf8'));
  click(w, 'qrBtn');
  await until(() => $(w, 'qrBox').hasAttribute('open'));
  assert.match($(w, 'qrBox').textContent, /geht kein QR-Code/);
  assert.equal($(w, 'qrBox').querySelector('canvas').hidden, true);
});
