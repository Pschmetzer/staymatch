// Popup-Reisezeile: ohne Budget (0 oder leer) kein „? €“, sonst Betrag mit der Währung der Reise.
const test = require('node:test');
const assert = require('node:assert/strict');
const D = require('./helpers/dom.js');
const fs = require('node:fs'), path = require('node:path');
const skip = !D.JSDOM && 'jsdom nicht installiert (npm install --prefix tests)';
test.after(D.closeAll);

for (const [budget, currency, want] of [[0, '€', /4 Nächte · 2 Viertel/], [undefined, '€', /4 Nächte · 2 Viertel/], [800, 'CHF', /4 Nächte · 800 CHF · 2 Viertel/]]) {
  test(`Reisezeile bei Budget ${budget}`, { skip }, async () => {
    const chrome = D.chromeMock();
    chrome.data.trip = { savedAt: Date.now(), city: 'Wien', nights: 4, budget, currency, people: [{}], areas: [{}, {}] };
    const dom = new D.JSDOM(fs.readFileSync(path.join(D.EXT, 'popup.html'), 'utf8').replace(/<script[^>]*><\/script>/g, ''), { runScripts: 'outside-only', url: 'chrome-extension://x/popup.html' });
    dom.window.chrome = chrome;
    for (const f of ['core.js', 'dom.js', 'i18n.js', 'strings.js', 'rank.js', 'hints.js', 'extras.js', 'import.js', 'reminders.js', 'manual.js', 'popup.js']) dom.window.eval(fs.readFileSync(path.join(D.EXT, f), 'utf8'));
    const line = () => dom.window.document.getElementById('trip').textContent;
    await D.until(() => line().includes('Wien'));
    assert.match(line(), want);
    assert.doesNotMatch(line(), /\?/);
    dom.window.close();
  });
}
