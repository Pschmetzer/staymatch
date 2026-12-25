// R6-153 bis R6-162: Aufbau des Plugins (schlanker Kern, Helfer, Router, Suchläufe).
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const vm = require('node:vm');
const fs = require('node:fs');
const D = require('./helpers/dom.js');
const skip = !D.JSDOM && 'jsdom nicht installiert (npm install --prefix tests)';
const { makePage, chromeMock, searchBody, shadow, until, sleep } = D;
test.after(D.closeAll);

test('R6-153: extension/core.js ohne Netz-Adressen und Abfragen, mit allem, was das Plugin braucht', () => {
  const src = fs.readFileSync(path.join(__dirname, '../extension/core.js'), 'utf8');
  assert.doesNotMatch(src, /overpass|nominatim|CATEGORIES|PRESETS/i);
  const ctx = vm.createContext({});
  vm.runInContext(src, ctx);
  const C = ctx.StayMatchCore;
  assert.deepEqual(Object.keys(C).sort(), ['AIRBNB_DOMAINS', 'APP_URL', 'RADIUS', 'VISIT_WINDOW_MS', 'distM', 'norm']);
  assert.equal(C.norm('l’Eixample'), 'eixample');
  assert.equal(Math.round(C.distM({ lat: 0, lon: 0 }, { lat: 0, lon: 1 }) / 1000), 111);
  // die Website behält den vollen Kern
  assert.equal(typeof require('../web/core.js').overpassQuery, 'function');
});

test('R6-156/157: h() macht aus false, null und undefined weder Text noch Attribut', { skip }, () => {
  const { w } = makePage();
  const e = w.StayMatchContent.h('div', { title: undefined, 'data-a': null, 'data-b': false, 'data-c': 0 }, false, null, undefined, 0, 'x');
  assert.equal(e.textContent, '0x');
  assert.deepEqual(e.getAttributeNames(), ['data-c']);
});
