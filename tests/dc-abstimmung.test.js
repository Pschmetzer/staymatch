// Backlog 181: Unterkunft an Freunde schicken, jeder stimmt ab (web/abstimmung.html, ohne Server).
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path');
let D; try { D = require('./helpers/dom.js'); } catch { D = null; }
const skip = D?.JSDOM ? false : 'jsdom fehlt (cd tests && npm ci)';
if (D) test.after(() => D.closeAll());

const web = f => fs.readFileSync(path.join(__dirname, '..', 'web', f), 'utf8');
const link = data => 'https://staymatch.pro/abstimmung#a=' + encodeURIComponent(JSON.stringify(data));
function page(url, storage = {}) {
  const w = new D.JSDOM(web('abstimmung.html').replace(/<script[^>]*><\/script>/g, ''), { url, runScripts: 'outside-only' }).window;
  D.track(w);
  Object.defineProperty(w.navigator, 'language', { value: 'de-DE' });
  for (const [k, v] of Object.entries(storage)) w.localStorage.setItem(k, v);
  w.eval(web('abstimmung.js'));
  const $ = id => w.document.getElementById(id);
  return { w, $, votes: () => [...$('votes').children].map(li => li.textContent) };
}
const decoded = w => JSON.parse(decodeURIComponent(w.location.hash.slice(3)));
const BASE = { h: 'www.airbnb.de', i: '4242', t: 'Loft <b>x</b>', v: { Ada: 1 } };

test('Abstimmen ergänzt den Link; Titel bleibt Text; ohne Namen keine Stimme', { skip }, () => {
  const { w, $, votes } = page(link(BASE));
  assert.equal($('title').textContent, 'Loft <b>x</b>');
  assert.equal($('open').href, 'https://www.airbnb.de/rooms/4242');
  $('no').click();
  assert.deepEqual(votes(), ['👍 Ada']);
  $('name').value = ' Ben '; $('no').click();
  assert.deepEqual(votes(), ['👍 Ada', '👎 Ben']);
  assert.equal($('tally').textContent, '👍 1 · 👎 1');
  assert.deepEqual(decoded(w).v, { Ada: 1, Ben: -1 });
});

test('Zwei Antworten auf denselben Link werden im Browser zusammengeführt', { skip }, () => {
  const { votes } = page(link({ ...BASE, v: { Cem: -1 } }), { sm_abstimmung: JSON.stringify({ 'www.airbnb.de/4242': { Ada: 1 } }) });
  assert.deepEqual(votes(), ['👍 Ada', '👎 Cem']);
});

test('Fremde Hosts, krumme IDs und kaputte Links zeigen nur den Hinweis', { skip }, () => {
  for (const url of [link({ ...BASE, h: 'www.airbnb.evil.example' }), link({ ...BASE, i: '1/../x' }), 'https://staymatch.pro/abstimmung#a=%7B', 'https://staymatch.pro/abstimmung']) {
    const { $ } = page(url);
    assert.equal($('box').hidden, true, url);
    assert.equal($('none').hidden, false, url);
  }
});

test('Plugin kopiert einen Link, den die Seite versteht', { skip }, async () => {
  const chrome = D.chromeMock();
  const { w, doc } = D.makePage({ chrome, url: 'https://www.airbnb.de/rooms/4242', body: '<h1>Loft</h1><script type="application/ld+json">{"name":"Loft Gràcia","aggregateRating":{"ratingValue":"4.9","ratingCount":12}}</script>' });
  let copied = '';
  Object.defineProperty(w.navigator, 'clipboard', { value: { writeText: async s => { copied = s; } } });
  const btn = () => D.shadow(doc, 'sm-room')?.querySelector('[data-key="group"]');
  assert.ok(await D.until(btn));
  btn().click();
  assert.ok(await D.until(() => copied));
  const { $ } = page(copied.split('\n')[1]);
  assert.equal($('title').textContent, 'Loft Gràcia');
  assert.equal($('open').href, 'https://www.airbnb.de/rooms/4242');
});
