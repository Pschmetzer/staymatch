// [dc-task:2779456994] „Viertel finden“ setzt im Viertel-Finder den Fokus ins Stadtfeld.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

const read = f => fs.readFileSync(path.join(__dirname, '..', 'web', f), 'utf8');

test('die Knöpfe führen mit #city in die App, auch nach Eingaben im Schnellformular', () => {
  for (const [f, href] of [['index.html', '/app'], ['en.html', '/en/app']]) {
    assert.strictEqual(read(f).split(`<a class="btn ghost" href="${href}#city" data-app data-focus>`).length - 1, 2, f);
  }
  assert.match(read('home-page.js'), /hasAttribute\('data-focus'\) \? '#city' : ''/);
  assert.match(read('404.html'), /href="\/app#city" id="finder"/);
  assert.match(read('page404.js'), /href: '\/en\/app#city'/);
});

test('app-ui.js: bei #city Fokus ins Stadtfeld, sonst nicht', () => {
  for (const [hash, want] of [['#city', 1], ['', 0], ['#t=abc', 0]]) {
    let focused = 0, url = '';
    const on = [];
    new Function('addEventListener', 'location', 'history', 'document', 'window', read('app-ui.js'))(
      (type, fn) => on.push(fn), { hash, pathname: '/app', search: '?c=Rom' },
      { replaceState: (s, t, u) => { url = u; } },
      { getElementById: id => (['formBody', 'stepNav', 'share'].includes(id) ? null : { focus: () => { if (id === 'city') focused++; }, setAttribute() {} }) },
      { smTheme: { get: () => 'system' } });
    on.forEach(fn => fn());
    assert.strictEqual(focused, want, hash);
    assert.strictEqual(url, want ? '/app?c=Rom' : '', hash);
  }
});
