// R6-407 bis R6-415: Barrierefreiheit der Seiten und Pflichtangaben im Datenschutztext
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
  const pages = ['barrierefreiheit.html', 'en/accessibility.html', 'impressum.html', 'datenschutz.html', 'en/privacy.html', '404.html', 'staedte.html', 'en/cities.html', ...dir('staedte'), ...dir('en/cities')];
  for (const f of pages) {
    const h = read(f);
    assert.match(h, /<body[^>]*>\s*<a class="skip" href="#inhalt"/, f);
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

test('R6-411: Startseiten setzen color-scheme und theme-color je Schema, die Wahl geht vor', () => {
  for (const f of ['index.html', 'en.html']) {
    const h = read(f);
    assert.match(h, /<meta name="color-scheme" content="light dark">/, f);
    for (const s of ['light', 'dark']) assert.match(h, new RegExp(`name="theme-color" content="#[0-9a-f]{6}" media="\\(prefers-color-scheme: ${s}\\)"`), f);
    assert.ok(h.indexOf('name="color-scheme"') < h.indexOf('src="theme-home.js"'), f);
  }
  for (const [saved, color] of [[null, '#ffffff'], ['dark', '#0b0b0d']]) {
    const metas = [{}, {}], cs = {};
    const document = { documentElement: { classList: { add() {} }, dataset: {} }, querySelector: () => cs, querySelectorAll: () => metas };
    new Function('document', 'localStorage', 'matchMedia', read('theme-home.js'))(document, { getItem: () => saved }, () => ({ matches: true }));
    assert.strictEqual(cs.content, saved || 'light');
    assert.deepStrictEqual(metas.map(m => m.content), [color, color]);
  }
});

test('R6-413 bis R6-415: Datenschutz DE, EN und PRIVACY.md nennen Rechtsgrundlagen, Rechte und Hosting-Übermittlung', () => {
  for (const s of [read('datenschutz.html'), read('en/privacy.html'), read('../PRIVACY.md')]) {
    for (const re of [/Art\. 6( Abs\. 1 lit\. f|\(1\)\(f\))/, /Art\. 15/, /Art\. 21/, /Art\. 77/, /Vercel Inc\./, /Data Privacy Framework/]) assert.match(s, re);
  }
});
