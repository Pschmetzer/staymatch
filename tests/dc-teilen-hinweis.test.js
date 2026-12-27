// IDEEN 685: am Teilen-Knopf steht, dass Namen im Link für alle lesbar sind.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
let JSDOM; try { ({ JSDOM } = require('jsdom')); } catch {}

const web = path.join(__dirname, '..', 'web');
test('Teilen-Knopf: Hinweis auf Vornamen oder Spitznamen', { skip: !JSDOM }, async () => {
  const { window: w } = new JSDOM('<form id="f"><button id="theme"></button><button type="button" id="share" aria-describedby="shareHint"></button><div id="shareHint"></div><button type="button" id="srcBtn"></button><dialog id="srcDlg"></dialog></form>', { runScripts: 'outside-only' });
  w.smTheme = { get: () => 'light', set() {} };
  w.eval(fs.readFileSync(path.join(web, 'app-ui.js'), 'utf8'));
  await new Promise(r => w.addEventListener('load', r));
  const hint = w.document.getElementById('shareNames');
  assert.match(hint.textContent, /Vornamen oder Spitznamen.*für alle lesbar/);
  assert.equal(w.document.getElementById('share').getAttribute('aria-describedby'), 'shareHint shareNames');
});
