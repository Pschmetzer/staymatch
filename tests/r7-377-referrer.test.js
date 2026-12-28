'use strict';
const { test } = require('node:test');
const assert = require('node:assert');
const vercel = require('../web/vercel.json');

const policyOf = (p) => vercel.headers.filter((r) => new RegExp(`^${r.source}$`).test(p)).flatMap((r) => r.headers).filter((h) => h.key === 'Referrer-Policy').map((h) => h.value);

test('R7-377: Startseite und Stadtseiten ohne Referrer, der Rest (Viertel-Finder wegen OSM-Kacheln) mit Domain', () => {
  for (const p of ['/', '/en', '/staedte', '/staedte/berlin', '/en/cities', '/en/cities/berlin']) assert.deepEqual(policyOf(p), ['no-referrer'], p);
  for (const p of ['/app', '/en/app', '/widget', '/widget.js', '/vergleich', '/datenschutz', '/english', '/staedte.html', '/staedte-filter.js', '/en/privacy']) {
    assert.deepEqual(policyOf(p), ['strict-origin-when-cross-origin'], p);
  }
});
