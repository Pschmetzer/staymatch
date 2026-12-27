// Am Handy: ZIP-Knöpfe teilen den Link für den Laptop, unten eine feste Leiste (dc-task:0386094620, dc-task:3051486372)
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { inlineScripts, web } = require('./helpers/web.js');
let JSDOM = null;
try { ({ JSDOM } = require('jsdom')); } catch {}

const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1';
const ANDROID = 'Mozilla/5.0 (Linux; Android 15; Pixel 9) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0 Mobile Safari/537.36';
const DESKTOP = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0 Safari/537.36';

function load(page, ua, share) {
  const html = inlineScripts(fs.readFileSync(path.join(web, page), 'utf8'));
  return new JSDOM(html, { url: 'https://staymatch.pro/', runScripts: 'dangerously', beforeParse(w) {
    Object.defineProperty(w.navigator, 'userAgent', { value: ua });
    if (share) w.navigator.share = share;
    w.matchMedia = () => ({ matches: false, addEventListener() {} });
  } }).window;
}

for (const [page, label] of [['index.html', 'Link für den Laptop teilen'], ['en.html', 'Share the link for your laptop']]) {
  test(`${page}: am Handy kein ZIP-Download, die Knöpfe teilen den Link`, { skip: !JSDOM && 'jsdom fehlt' }, () => {
    for (const ua of [IPHONE, ANDROID]) {
      const shared = [];
      const w = load(page, ua, d => { shared.push(d); return Promise.resolve(); }), d = w.document;
      assert.equal(d.querySelectorAll('a[download][href$=".zip"], .nozip').length, 0);
      const links = [...d.querySelectorAll('a.share-laptop')];
      assert.equal(links.length, 3); // Plugin-Abschnitt, Schlussblock, Leiste
      assert.ok(links.every(a => a.textContent === label && a.getAttribute('href').startsWith('mailto:?subject=')));
      assert.ok(d.querySelector('#mcta a.share-laptop'));
      links[0].click();
      assert.equal(shared.length, 1);
      assert.equal(shared[0].url, 'https://staymatch.pro/');
      w.close();
    }
  });

  test(`${page}: am Computer bleibt der Download, die Leiste führt zum Plugin`, { skip: !JSDOM && 'jsdom fehlt' }, () => {
    const w = load(page, DESKTOP), d = w.document;
    assert.equal(d.querySelectorAll('a.share-laptop').length, 0);
    assert.ok(d.querySelectorAll('a[download][href$=".zip"]').length >= 2);
    assert.equal(d.querySelector('#mcta a').getAttribute('href'), '#plugin');
    w.close();
  });
}
