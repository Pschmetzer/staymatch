// Runde 6, R6-92 bis R6-101: Parser (synthetische Seiten, nichts von Airbnb kopiert).
const test = require('node:test');
const assert = require('node:assert/strict');
let JSDOM = null;
try { ({ JSDOM } = require('jsdom')); } catch {}
const skip = !JSDOM && 'jsdom nicht installiert (npm install --prefix tests)';
require('../extension/parse.js');
require('../extension/rank.js');
const P = globalThis.StayMatchParse, R = globalThis.StayMatchRank;

test('R6-92: „in der Nähe von“, „near“, „près de“ gehören nicht zum Ort', () => {
  for (const [title, place] of [
    ['Villa in der Nähe von Rom', 'Rom'], ['Haus Nähe Wien', 'Wien'], ['Ferienhaus in der Nähe des Gardasees', 'Gardasees'],
    ['Villa near Rome', 'Rome'], ['Loft near the Colosseum', 'Colosseum'], ['Maison près de Lyon', 'Lyon'], ['Casa cerca de Málaga', 'Málaga'],
    ['Zimmer in der Altstadt', 'Altstadt'], ['Kamer in Den Haag', 'Den Haag'], ['Piso en La Latina', 'La Latina'],
  ]) assert.equal(P.localityFromTitle(title), place, title);
});
