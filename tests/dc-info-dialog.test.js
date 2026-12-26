// I-134: Info-Fenster „Datenquellen und Grenzen“ in /app (DE und EN).
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { bootApp, hasDom, web } = require('./helpers/app-dom.js');

test('Knopf öffnet das Fenster mit Quellen und Grenzen', { skip: !hasDom }, () => {
  const w = bootApp({ beforeScripts: w => { w.smTheme = { get: () => 'system', set() {} }; } });
  w.eval(fs.readFileSync(path.join(web, 'app-ui.js'), 'utf8'));
  w.document.dispatchEvent(new w.Event('DOMContentLoaded', { bubbles: true }));
  const $ = id => w.document.getElementById(id);
  assert.equal($('srcDlg').hasAttribute('open'), false);
  $('srcBtn').click();
  assert.equal($('srcDlg').hasAttribute('open'), true);
  assert.equal($($('srcDlg').getAttribute('aria-labelledby')).textContent, 'Datenquellen und Grenzen');
  w.close();
});

test('englische Seite hat dasselbe Fenster auf Englisch', () => {
  const html = fs.readFileSync(path.join(web, 'en', 'app.html'), 'utf8');
  assert.match(html, /<h2 id="srcH">Data sources and limits<\/h2>/);
});
