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
