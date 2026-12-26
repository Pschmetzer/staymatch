// Such-Link: Die Region der Browsersprache wählt die Airbnb-Domain, sonst wie bisher Seitensprache und Reiseziel.
const test = require('node:test');
const assert = require('node:assert/strict');
require('../web/scoring.js');
const SM = globalThis.StayMatch;

test('airbnbHost: Region der Nutzer geht vor Reiseziel', () => {
  assert.equal(SM.airbnbHost('de', null, 'CH'), 'www.airbnb.ch');
  assert.equal(SM.airbnbHost('de', 'gb', 'AT'), 'www.airbnb.at');
  assert.equal(SM.airbnbHost('de', 'at', 'DE'), 'www.airbnb.de');
  assert.equal(SM.airbnbHost('en', null, 'CH'), 'www.airbnb.ch');
  assert.equal(SM.airbnbHost('en', null, 'DE'), 'www.airbnb.com');
  assert.equal(SM.airbnbHost('de', 'at', 'US'), 'www.airbnb.at');
});

test('airbnbUrl liest die Region aus dem Browser', () => {
  const before = Object.getOwnPropertyDescriptor(globalThis, 'navigator');
  Object.defineProperty(globalThis, 'navigator', { value: { languages: ['de-CH', 'de'] }, configurable: true });
  try { assert.match(SM.airbnbUrl({ lang: 'de', lat: 1, lon: 1, name: 'A', city: 'B' }), /^https:\/\/www\.airbnb\.ch\/s\//); }
  finally { Object.defineProperty(globalThis, 'navigator', before); }
});
