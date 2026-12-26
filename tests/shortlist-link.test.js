// Shortlist-Link: das Plugin baut „/shortlist#s=…“ mit bis zu 5 Treffern, die Seite zeigt ihn an.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const D = require('./helpers/dom.js');

const web = path.join(__dirname, '..', 'web');
const skip = !D.JSDOM && 'jsdom nicht installiert';
test.after(D.closeAll);

function open(hash, lang = 'de-DE') {
  const dom = new D.JSDOM(fs.readFileSync(path.join(web, 'shortlist.html'), 'utf8'), { url: 'https://staymatch.pro/shortlist' + hash, runScripts: 'outside-only' });
  const w = dom.window;
  D.track(w);
  Object.defineProperty(w.navigator, 'language', { value: lang, configurable: true });
  w.eval(fs.readFileSync(path.join(web, 'shortlist.js'), 'utf8'));
  return w.document;
}
const link = data => '#s=' + encodeURIComponent(JSON.stringify(data));

test('Shortlist-Seite: zeigt Top 5 mit Airbnb-Link samt Reisedaten; fremde Angaben fallen weg', { skip }, () => {
  const d = open(link({ h: 'www.airbnb.de', q: 'check_in=2027-05-01&adults=4&evil=1', l: [
    ['11', '<img src=x onerror=alert(1)>', 4.86, 91, '420 € gesamt'], ['javascript:1', 'raus', 5, 99, ''],
    ...[12, 13, 14, 15, 16].map(i => [String(i), 'Wohnung ' + i, null, 80, ''])] }));
  const links = [...d.querySelectorAll('#list a')].map(a => a.href);
  assert.equal(links.length, 4, 'höchstens 5 Einträge, ungültige raus');
  assert.equal(links[0], 'https://www.airbnb.de/rooms/11?check_in=2027-05-01&adults=4');
  assert.equal(d.querySelector('#list img'), null);
  assert.match(d.querySelector('#list li p').textContent, /Passt-Wert 91\/100 · ⭐ 4,86 · 420 € gesamt/);
  assert.equal(d.getElementById('none').hidden, true);
});

test('Shortlist-Seite: kaputter oder fremder Link zeigt den Hinweis, auf Englisch übersetzt', { skip }, () => {
  for (const hash of ['', '#s=%7B', link({ h: 'evil.example', l: [['1', 'x', 1, 1, '']] }), link({ h: 'www.airbnb.de', l: [] })]) {
    const d = open(hash, 'en-GB');
    assert.equal(d.getElementById('none').hidden, false, hash);
    assert.match(d.getElementById('none').textContent, /incomplete/);
    assert.equal(d.querySelectorAll('#list li').length, 0);
  }
});

test('Plugin: „Link mit Top 4“ kopiert einen Link, den die Shortlist-Seite anzeigt', { skip }, async () => {
  const { w, doc } = D.makePage({ body: D.searchBody() });
  const copied = [];
  Object.defineProperty(w.navigator, 'clipboard', { value: { writeText: async t => { copied.push(t); } }, configurable: true });
  const btn = await D.until(() => D.shadow(doc, 'sm-search')?.querySelector('[data-key="sharelink"]'));
  assert.match(btn.textContent, /Link mit Top 4/); // die Testseite hat 4 Unterkünfte
  btn.click();
  await D.until(() => copied.length);
  assert.match(copied[0], /^https:\/\/staymatch\.pro\/shortlist#s=/);
  const d = open(new URL(copied[0]).hash);
  assert.equal(d.querySelectorAll('#list li').length, 4);
  assert.match(d.querySelector('#list a').href, /^https:\/\/www\.airbnb\.de\/rooms\/\d+\?check_in=2026-05-01&check_out=2026-05-05&adults=4$/);
});
