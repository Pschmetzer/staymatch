// Die Reise im Plugin läuft nach dem Abreisetag ab; ohne Abreisedatum bleibt sie.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const C = require('../extension/core.js');
let D = null;
try { D = require('./helpers/dom.js'); } catch {}
const skip = !D?.JSDOM && 'jsdom fehlt (npm ci --prefix tests)';

test('tripOver: erst nach dem Abreisetag, ohne Datum nie', () => {
  const now = new Date(2026, 11, 26, 12);
  assert.equal(C.tripOver({ checkout: '2026-12-25' }, now), true);
  assert.equal(C.tripOver({ checkout: '2026-12-26' }, now), false);
  assert.equal(C.tripOver({ checkin: '2026-05-01' }, now), false);
  assert.equal(C.tripOver(null, now), false);
});

for (const [name, checkout, stays] of [['vergangene', '2020-05-05', false], ['künftige', '2999-05-05', true]]) {
  const data = () => ({ trip: { savedAt: 1, checkout, people: [{ name: 'Lena' }], areas: [] }, tripFrom: 'https://staymatch.pro' });

  test(`Airbnb-Seite: ${name} Reise ${stays ? 'bleibt' : 'wird gelöscht'}`, { skip }, async () => {
    const scripts = D.CONTENT_SCRIPTS.slice(0, D.CONTENT_SCRIPTS.indexOf('content-common.js') + 1);
    const { w, chrome } = D.makePage({ chrome: D.chromeMock(data()), scripts });
    const trip = await w.StayMatchContent.getTrip();
    assert.equal(!!trip, stays);
    assert.equal('trip' in chrome.data, stays);
    assert.equal('tripFrom' in chrome.data, stays);
    D.closeAll();
  });

  test(`Popup: ${name} Reise ${stays ? 'bleibt' : 'wird gelöscht'}`, { skip }, async () => {
    const chrome = D.chromeMock(data());
    const dom = new D.JSDOM(fs.readFileSync(path.join(D.EXT, 'popup.html'), 'utf8').replace(/<script[^>]*><\/script>/g, ''), { runScripts: 'outside-only', url: 'chrome-extension://x/popup.html' });
    dom.window.chrome = chrome;
    for (const f of ['core.js', 'rank.js', 'import.js', 'popup.js']) dom.window.eval(D.src(f));
    await D.until(() => dom.window.document.getElementById('trip').childNodes.length);
    assert.equal('trip' in chrome.data, stays);
    dom.window.close();
  });
}
