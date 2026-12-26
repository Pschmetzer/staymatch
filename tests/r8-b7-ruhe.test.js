// R8-B7: der Lärmproxy zählt Bars und Clubs bis 300 m eigens
const test = require('node:test');
const assert = require('node:assert/strict');
require('../web/core.js');
require('../web/scoring.js');
const SM = globalThis.StayMatch;

const M = 1 / 111320; // Grad je Meter (Breite)
const bars = (m, n, cat = 'party') => Array.from({ length: n }, () => ({ lat: 48 + m * M, lon: 16, cat }));
const scored = (pois) => SM.annotateCentre(SM.scoreAreas([{ name: 'A', lat: 48, lon: 16 }], pois, 800), { lat: 48.05, lon: 16 }, 800)[0];

test('Bars und Clubs bis 300 m zählen als Nahlärm, unabhängig vom Umkreis', () => {
  assert.equal(scored([...bars(100, 3), ...bars(250, 2, 'clubs'), ...bars(500, 7)]).barsNear, 5);
  assert.equal(SM.scoreAreas([{ name: 'A', lat: 48, lon: 16 }], bars(250, 4), 150)[0].barsNear, 4);
});

test('Gleich viele Bars im Umkreis: direkt daneben ist es weniger ruhig', () => {
  const close = scored(bars(100, 12)), far = scored(bars(600, 12));
  assert.equal(close.counts.party, far.counts.party);
  assert.ok(SM.quietScore(close) < SM.quietScore(far), `${SM.quietScore(close)} < ${SM.quietScore(far)}`);
});

test('Erhobener Straßen- und Gleislärm senkt die Ruhe zusätzlich', () => {
  const a = scored(bars(100, 3)), quiet = SM.quietScore(a);
  Object.defineProperty(a.norm, 'noise', { value: 0.8, configurable: true });
  assert.ok(SM.quietScore(a) < quiet);
});
