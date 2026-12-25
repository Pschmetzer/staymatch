// R6-407 bis R6-411: Barrierefreiheit der Startseiten und Unterseiten
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

const read = f => fs.readFileSync(path.join(__dirname, '..', 'web', f), 'utf8');

test('R6-407: Kopieren-Knopf hat einen eindeutigen Namen, auch für Edge und Brave', () => {
  assert.match(read('index.html'), /id="extcopy"[^>]*aria-label="chrome:\/\/extensions kopieren"/);
  assert.match(read('en.html'), /id="extcopy"[^>]*aria-label="Copy chrome:\/\/extensions"/);
  assert.ok(read('home-page.js').includes("setAttribute('aria-label', T.copyName(b[1]))"));
  for (const f of ['index.html', 'en.html']) assert.match(read(f), /role="status" id="copystatus"/);
});

test('R6-408: Pfeile „←“ und „↓“ in Links sind vor Screenreadern versteckt', () => {
  assert.doesNotMatch(read('home-page.js'), /getPlugin: '[^']*↓/);
  for (const f of ['impressum.html', 'datenschutz.html', 'en/privacy.html', 'index.html', 'en.html']) {
    const offen = read(f).replace(/<span aria-hidden="true">[←↓]<\/span>/g, '').match(/<a [^>]*>[^<]*[←↓][^<]*<\/a>/g);
    assert.strictEqual(offen, null, `${f}: ${offen}`);
  }
});

test('R6-409: Rechts-, Stadt- und 404-Seiten haben Skip-Link, Kopfzeile mit Logo und Landmarken', () => {
  const dir = d => fs.readdirSync(path.join(__dirname, '..', 'web', d)).map(f => `${d}/${f}`);
  const pages = ['impressum.html', 'datenschutz.html', 'en/privacy.html', '404.html', 'staedte.html', 'en/cities.html', ...dir('staedte'), ...dir('en/cities')];
  for (const f of pages) {
    const h = read(f);
    assert.match(h, /<body>\s*<a class="skip" href="#inhalt"/, f);
    assert.match(h, /<header class="site"><nav aria-label="[^"]+"[^>]*><a class="logo"/, f);
    assert.match(h, /<main id="inhalt">/, f);
    assert.ok(h.indexOf('</main>') < h.lastIndexOf('<footer>'), `${f}: footer liegt in main (keine contentinfo-Landmarke)`);
  }
});

test('R6-410: Hero-Beispiel ist echter Text mit kurzem Namen statt einem Bild-Absatz', () => {
  for (const f of ['index.html', 'en.html']) {
    const h = read(f), a = h.indexOf('<div class="stage"'), stage = h.slice(a, h.indexOf('</header>', a));
    const label = /^<div class="stage" role="group" aria-label="([^"]+)">/.exec(stage)?.[1];
    assert.ok(label && label.length < 60, f);
    assert.doesNotMatch(stage, /role="img"/, f);
    assert.match(stage, /class="mapcard" aria-hidden="true"/, f);
    assert.match(stage, /<span class="sc">91<span class="vh"> (Punkte|points)<\/span>/, f);
  }
});
