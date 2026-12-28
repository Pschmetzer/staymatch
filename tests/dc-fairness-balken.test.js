'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const read = f => fs.readFileSync(path.join(__dirname, '..', 'web', f), 'utf8');

test('„Warum fair?“: Balken füllen sich beim Scrollen und haben in den Beispielkarten eine eigene Zeile', () => {
  assert.match(read('site.css'), /\.js \.bars:not\(\.in\) \.bar i \{ transform: scaleX\(0\)/);
  assert.match(read('site.css'), /\.vs div\.row \.bar \{ grid-column: 1 \/ -1/);
  assert.match(read('home-page.js'), /new IntersectionObserver\(es => es\.forEach\(e => \{ if \(e\.isIntersecting\) \{ e\.target\.classList\.add\('in'\)/);
});
