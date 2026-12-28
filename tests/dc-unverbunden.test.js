// IDEEN 381: „nicht mit Airbnb verbunden“ im Plugin-Panel und im Popup, Deutsch und Englisch
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ext = f => fs.readFileSync(path.join(__dirname, '..', 'extension', f), 'utf8');
const I18n = require('../extension/i18n.js');
require('../extension/strings.js');

test('Popup zeigt den Hinweis, beide Sprachen haben den Text', () => {
  assert.match(ext('popup.html'), /data-i18n="panel\.unaffiliated">StayMatch ist nicht mit Airbnb verbunden\./);
  I18n.setLang('de'); assert.equal(I18n.t('panel.unaffiliated'), 'StayMatch ist nicht mit Airbnb verbunden.');
  I18n.setLang('en'); assert.equal(I18n.t('panel.unaffiliated'), 'StayMatch is not affiliated with Airbnb.');
});

test('Such- und Unterkunfts-Panel tragen die Fußzeile, eingeklappt ausgeblendet', () => {
  const src = ext('content-common.js');
  assert.match(src, /id === 'sm-search' \|\| id === 'sm-room' \? \[h\('div', \{ class: 'foot muted' \}\)\]/);
  assert.match(src, /foot\.textContent = t\('panel\.unaffiliated'\)/);
  assert.match(src, /\.box\.min \.body, \.box\.min \.foot \{ display: none; \}/);
});
