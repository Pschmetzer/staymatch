// Backlog R6-183 bis R6-192: Luxus-Wunsch im Viertel-Finder und Datenprüfungen. Läuft mit: node --test tests/r6-183-192.test.js
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { bootApp, tick, search, hasDom, web } = require('./helpers/app-dom.js');
const skip = hasDom ? false : 'jsdom fehlt (npm ci --prefix tests)';

const $ = (w, id) => w.document.getElementById(id);
const wish = async (w, value, on = true) => {
  const cb = w.document.querySelector(`#wishes input[value="${value}"]`);
  cb.checked = on; cb.dispatchEvent(new w.Event('change', { bubbles: true }));
  await tick(5);
};
const budget = async (w, v) => { $(w, 'budgetMode').value = 'night'; $(w, 'budget').value = String(v); $(w, 'budget').dispatchEvent(new w.Event('input', { bubbles: true })); await tick(5); };

test('R6-183: mit Luxus-Wunsch warnt ein knappes Budget pro Nacht und Zimmer', { skip }, async () => {
  const w = bootApp({ storage: { sm_wishes: [] } });
  await budget(w, 120);
  assert.doesNotMatch($(w, 'budgetInfo').textContent, /Hotel-Stil/);
  await wish(w, 'luxury');
  assert.match($(w, 'budgetInfo').textContent, /Für Hotel-Stil knapp: unter 150 € pro Nacht und Zimmer/);
  await budget(w, 150);
  assert.doesNotMatch($(w, 'budgetInfo').textContent, /Hotel-Stil/);
  await wish(w, 'luxury', false);
  await budget(w, 120);
  assert.doesNotMatch($(w, 'budgetInfo').textContent, /Hotel-Stil/);
});
