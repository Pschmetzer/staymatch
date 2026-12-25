'use strict';
// R6-213 bis R6-222: Teilen-Link, Rückgängig, Gruppe, Formular-Vorbelegung und Fokus im Viertel-Finder
const test = require('node:test');
const assert = require('node:assert/strict');
const { bootApp, tick, hasDom } = require('./helpers/app-dom.js');
require('../web/i18n.js'); require('../web/scoring.js');
const SM = globalThis.StayMatch || globalThis.window.StayMatch;

const skip = !hasDom && 'jsdom fehlt';
const boot = async opt => {
  const w = bootApp(opt);
  w.eval(require('node:fs').readFileSync(require('node:path').join(__dirname, '..', 'web', 'app-extra.js'), 'utf8'));
  await tick(20);
  return { w, $: id => w.document.getElementById(id), fire: (el, type) => el.dispatchEvent(new w.Event(type, { bubbles: true })) };
};
const link = () => 'http://localhost/app#t=' + SM.shareEncode({ c: '', people: [{ name: 'A', type: 'chill' }], fairness: 0.6, wishes: [] });

test('R6-213: ein ungültiger Teilen-Link bietet kein Rückgängig an', { skip }, async () => {
  const { $ } = await boot({ url: 'http://localhost/app#t=abc' });
  assert.equal($('undo').hidden, true);
  assert.match($('status').textContent, /beschädigt/);
});
