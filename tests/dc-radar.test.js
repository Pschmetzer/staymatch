// Netzdiagramm je Viertel (IDEEN 102): fünf Grundkategorien, Zahlen als Text, unter Trusted Types unverändert.
const test = require('node:test');
const assert = require('node:assert/strict');
const { bootApp, search, hasDom } = require('./helpers/app-dom');
const { html } = require('../web/tt.js');

test('Ergebniskarte zeigt ein Netzdiagramm mit fünf Achsen, Trusted Types lässt es durch', { skip: !hasDom && 'jsdom fehlt' }, async () => {
  const w = bootApp();
  await search(w, 'Barcelona');
  const svg = w.document.querySelector('#area-0 svg.radar');
  assert.ok(svg, 'Diagramm fehlt');
  assert.equal(svg.querySelectorAll('text').length, 5);
  assert.match(svg.getAttribute('aria-label'), /^Profil des Viertels: .+ \d+ %/);
  assert.match(svg.querySelector('path.area').getAttribute('d'), /^M[\d. L-]+Z$/);
  assert.equal(html(svg.outerHTML).includes('&lt;'), false, 'Trusted Types verwirft Teile des Diagramms');
  assert.deepEqual(w.errors, []);
});
