// R6-112 bis R6-121: Parser (Betrugs-Stufe, Hinweise) und Geschmacksprofil
const test = require('node:test');
const assert = require('node:assert/strict');
require('../extension/parse.js');
require('../extension/hints.js');
require('../extension/rank.js');
const D = require('./helpers/dom.js');
const R = globalThis.StayMatchRank, H = globalThis.StayMatchHints;
const skip = !D.JSDOM && 'jsdom nicht installiert (npm install --prefix tests)';
const { makePage, chromeMock, shadow, until } = D;
test.after(D.closeAll);

const ROOM_URL = 'https://www.airbnb.de/rooms/12345?checkin=2026-05-01&checkout=2026-05-05';
const room = desc => `<main><h1>Wohnung</h1><div data-section-id="DESCRIPTION_DEFAULT">${desc}</div></main>`;

for (const [desc, strong] of [['Fragen gern per WhatsApp.', false], ['Zahlung bitte per Western Union.', true]]) {
  test(`R6-112: ${strong ? 'starkes Signal als Warnung' : 'WhatsApp allein nur leiser Hinweis'}`, { skip }, async () => {
    const { doc } = makePage({ body: room(desc), url: ROOM_URL, chrome: chromeMock() });
    const box = await until(() => shadow(doc, 'sm-room')?.querySelector('.box'));
    assert.equal(!!box.querySelector('.err[role="alert"]'), strong);
    assert.equal(/meist harmlos/.test(box.textContent), !strong);
  });
}
