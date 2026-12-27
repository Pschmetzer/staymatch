// Download-Knopf in Safari und Firefox: Hinweis statt ZIP (dc-task:2522406311)
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { inlineScripts, web } = require('./helpers/web.js');
let JSDOM = null;
try { ({ JSDOM } = require('jsdom')); } catch {}

const UA = {
  Chrome: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0 Safari/537.36',
  Edge: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0 Safari/537.36 Edg/140.0',
  Firefox: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:140.0) Gecko/20100101 Firefox/140.0',
  Safari: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Safari/605.1.15',
};

function load(page, ua) {
  const html = inlineScripts(fs.readFileSync(path.join(web, page), 'utf8'));
  return new JSDOM(html, { url: 'https://staymatch.pro/', runScripts: 'dangerously', beforeParse(w) {
    Object.defineProperty(w.navigator, 'userAgent', { value: ua });
    w.matchMedia = () => ({ matches: false, addEventListener() {} });
  } }).window;
}

for (const page of ['index.html', 'en.html']) {
  test(`${page}: Safari und Firefox bekommen den Hinweis, Chrome und Edge die ZIP`, { skip: !JSDOM && 'jsdom fehlt' }, () => {
    for (const [name, ua] of Object.entries(UA)) {
      const w = load(page, ua), zips = w.document.querySelectorAll('a[download][href$=".zip"]').length;
      const hints = [...w.document.querySelectorAll('.nozip')];
      if (name === 'Safari' || name === 'Firefox') {
        assert.equal(zips, 0, name);
        assert.equal(hints.length, 2, name);
        assert.ok(hints.every(h => h.textContent.startsWith(name)), name);
      } else {
        assert.ok(zips >= 2, name);
        assert.equal(hints.length, 0, name);
      }
      w.close();
    }
  });
}
