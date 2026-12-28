// „$“ auf airbnb.com.au und .ca ist nicht der US-Dollar; AU$/C$ sind dieselbe Währung wie A$/CA$.
const test = require('node:test');
const assert = require('node:assert/strict');
require('../extension/parse.js');
require('../extension/rank.js');
const P = globalThis.StayMatchParse, R = globalThis.StayMatchRank;

test('Dollar-Arten je Domain und Code', () => {
  const on = (hostname, s) => { globalThis.location = { hostname }; try { return P.currency(s); } finally { delete globalThis.location; } };
  assert.equal(on('www.airbnb.com.au', '$150'), 'A$');
  assert.equal(on('www.airbnb.ca', '150 $'), 'CA$');
  assert.equal(on('www.airbnb.com', '$150'), '$');
  assert.equal(on('www.airbnb.com', '$150 AUD'), 'A$');
  assert.equal(on('www.airbnb.ca', '$150 USD'), '$');
  assert.equal(on('www.airbnb.ca', '$ 150 CAD'), 'CA$');
  assert.equal(on('www.airbnb.com.au', 'US$ 150'), 'US$');
});

test('Schreibweisen derselben Dollar-Art fallen zusammen', () => {
  assert.equal(R.convertCurrency(170, 'AU$', 'A$'), 170);
  assert.equal(R.convertCurrency(155, 'C$', 'CA$'), 155);
});
