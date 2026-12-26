// R6-325 bis R6-327: wieder online, gespeicherte Städte, Maßstab (app-more.js).
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const { bootApp, hasDom, web } = require('./helpers/app-dom.js');

const dom = { skip: !hasDom && 'jsdom fehlt' };
const boot = opt => { const w = bootApp(opt); for (const f of ['app-extra.js', 'gruppe.js', 'insights.js', 'app-more.js']) w.eval(fs.readFileSync(path.join(web, f), 'utf8') + `\n//# sourceURL=${f}`); return w; };

test('R6-325: wieder online nach „Du bist offline“ bietet die Suche an, sonst nichts', dom, () => {
  const w = boot(), $ = id => w.document.getElementById(id);
  const online = () => w.dispatchEvent(new w.Event('online'));
  $('status').textContent = 'Stadt nicht gefunden'; $('retry').hidden = false; online();
  assert.equal($('status').textContent, 'Stadt nicht gefunden');
  $('status').textContent = 'Fehler: Du bist offline. Internet prüfen und nochmal versuchen.'; online();
  assert.match($('status').textContent, /wieder online/);
  assert.equal($('retry').hidden, false);
  w.close();
});

const tick = () => new Promise(r => setTimeout(r, 10));
test('R6-326: gespeicherte Städte mit Name und Größe, einzeln löschbar', dom, async () => {
  const entry = n => ({ t: Date.now(), n, fields: [], rows: [] });
  const w = boot({ storage: { 'sm_osm4_1,2,3,4': entry('Zadar <b>'), 'sm_osm4_5,6,7,8': entry(undefined), sm_fair: 50 } });
  const box = w.document.getElementById('cityStore'), rows = () => [...box.querySelectorAll('li')];
  const open = async () => { box.open = true; box.dispatchEvent(new w.Event('toggle')); await tick(); };
  await open();
  assert.deepEqual(rows().map(li => li.textContent.replace(/ \(.*/, '')), ['Unbenannter Ort', 'Zadar <b>']);
  assert.match(rows()[1].textContent, /\(1 KB, /);
  assert.equal(box.querySelector('b'), null);
  const del = rows()[1].querySelector('button');
  assert.equal(del.getAttribute('aria-label'), 'Zadar <b> löschen');
  del.click();
  await tick();
  assert.equal(w.localStorage.getItem('sm_osm4_1,2,3,4'), null);
  assert.ok(w.localStorage.getItem('sm_fair'));
  rows()[0].querySelector('button').click();
  await tick();
  assert.match(box.textContent, /Keine Stadt gespeichert/);
  assert.equal(w.document.activeElement, box.querySelector('summary'));
  w.close();
});

test('R6-327: die Karte bekommt einen Maßstab nur in Metern', dom, () => {
  const w = boot(), got = [];
  w.L = { control: { scale: o => ({ addTo: m => got.push([o.imperial, m]) }) } };
  const map = { on() {} };
  w.dispatchEvent(new w.CustomEvent('staymatch:map', { detail: map }));
  assert.equal(got.length, 1);
  assert.equal(got[0][0], false);
  assert.equal(got[0][1], map);
  w.close();
});

test('R6-329: CORP und Permissions-Policy ohne USB und seriell', () => {
  const all = JSON.parse(fs.readFileSync(path.join(web, 'vercel.json'), 'utf8')).headers.flatMap(h => h.headers);
  const policy = all.find(h => h.key === 'Permissions-Policy').value;
  for (const f of ['camera', 'microphone', 'geolocation', 'payment', 'usb', 'serial']) assert.ok(policy.includes(`${f}=()`), f);
  assert.ok(all.some(h => h.key === 'Cross-Origin-Resource-Policy' && h.value === 'same-site'));
});

test('R6-332: die Startseiten versprechen nicht mehr „Top 3 je Seite“, JSON-LD bleibt gültig', () => {
  for (const f of ['index.html', 'en.html']) {
    const html = fs.readFileSync(path.join(web, f), 'utf8');
    assert.doesNotMatch(html, /Top 3 (je|gelten je) Seite|top 3 (apply )?per page/i, f);
    for (const m of html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)) JSON.parse(m[1]);
  }
});
