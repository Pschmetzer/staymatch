// Leerer Tab „Gefällt mir“ erklärt, wo man 👍 setzt
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path');
const D = require('./helpers/dom.js');
const skip = !D.JSDOM && 'jsdom nicht installiert (npm install --prefix tests)';
test.after(D.closeAll);

function popup(data, lang) {
  const w = new D.JSDOM(fs.readFileSync(path.join(D.EXT, 'popup.html'), 'utf8').replace(/<script[^>]*><\/script>/g, ''), { runScripts: 'outside-only', url: 'chrome-extension://x/popup.html' }).window;
  w.chrome = D.chromeMock(data);
  if (lang) w.chrome.i18n.getUILanguage = () => lang;
  D.track(w);
  for (const f of ['core.js', 'parse.js', 'rank.js', 'import.js', 'popup.js']) w.eval(D.src(f));
  return w;
}
async function liked(w) {
  const $ = id => w.document.getElementById(id);
  await D.until(() => $('list').children.length);
  $('tab-liked').click();
  return $('list').textContent;
}

test('ohne 👍 steht die Erklärung, in beiden Sprachen', { skip }, async () => {
  assert.match(await liked(popup({})), /👍 setzt du bei Airbnb.*Alt\+Shift\+L/);
  assert.match(await liked(popup({}, 'en')), /Add 👍 on Airbnb/);
});

test('mit 👍, aber leerem Filter bleibt es bei „Nichts“', { skip }, async () => {
  const w = popup({ 'l:1': { id: '1', title: 'Loft', vote: 1 } });
  await liked(w);
  const q = w.document.getElementById('search'); q.value = 'gibtsnicht'; q.dispatchEvent(new w.Event('input'));
  await D.until(() => !/Loft/.test(w.document.getElementById('list').textContent));
  assert.doesNotMatch(w.document.getElementById('list').textContent, /👍 setzt du/);
});
