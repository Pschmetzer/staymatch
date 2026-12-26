// IDEEN 744: safeUrl im Popup darf fremde Domains nie verlinken (auch nicht aus importierten oder alten Einträgen).
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path');
const D = require('./helpers/dom.js');
const skip = !D.JSDOM && 'jsdom nicht installiert (npm install --prefix tests)';
test.after(D.closeAll);

test('744: safeUrl lässt nur Airbnb-Unterkunftsseiten durch', { skip }, () => {
  const dom = new D.JSDOM(fs.readFileSync(path.join(D.EXT, 'popup.html'), 'utf8').replace(/<script[^>]*><\/script>/g, ''), { runScripts: 'outside-only', url: 'chrome-extension://x/popup.html' });
  const w = dom.window; w.chrome = D.chromeMock(); D.track(w);
  for (const f of ['core.js', 'rank.js', 'import.js']) w.eval(D.src(f));
  w.eval(D.src('popup.js') + '\n;window.__safeUrl = safeUrl;'); // const bleibt sonst im eval
  const safeUrl = w.__safeUrl;
  for (const ok of ['https://www.airbnb.de/rooms/1', 'https://airbnb.com/luxury/listing/2?x=1']) assert.equal(safeUrl(ok), ok);
  for (const bad of ['https://www.airbnb.evil.com/rooms/1', 'https://evil.example/rooms/1', 'https://www.airbnb.de.evil.example/rooms/1', 'https://evilairbnb.de/rooms/1',
    'https://www.airbnb.de@evil.example/rooms/1', 'https://evil.example/https://www.airbnb.de/rooms/1', 'http://www.airbnb.de/rooms/1', '//www.airbnb.de/rooms/1', 'javascript:alert(1)', '', null]) {
    assert.equal(safeUrl(bad), '#', String(bad));
  }
});
