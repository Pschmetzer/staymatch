// R6-242: Kategorienamen, Kurznamen und Symbole stehen nur in shared/core.js
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const web = path.join(__dirname, '..', 'web');
const C = require('../web/core.js');
require('../web/scoring.js');
const SM = globalThis.StayMatch, I = globalThis.StayMatchI18n || require('../web/i18n.js');

test('jede Kategorie hat label, short und icon; die Karten lesen Symbol und Kurzname von dort', () => {
  for (const [k, c] of Object.entries(C.CATEGORIES)) {
    assert.ok(c.label && c.short && c.icon, k);
    assert.deepEqual([...SM.LABELS[k]], [c.icon, I.t(c.short)], k);
  }
});

test('app.js und scoring.js führen keine eigene Namensliste', () => {
  for (const f of ['app.js', 'scoring.js']) {
    const js = fs.readFileSync(path.join(web, f), 'utf8');
    for (const s of ['Bars/Clubs', 'Parks/Cafés', 'Kinderorte', 'Stationen', 'Chillen']) assert.ok(!js.includes(`t('${s}')`), `${f}: t('${s}')`);
  }
});

test('jeder Name und Kurzname hat eine englische Übersetzung', () => {
  const dict = ['i18n-en-app.js', 'i18n-en-scoring.js'].map(f => fs.readFileSync(path.join(web, f), 'utf8')).join('\n');
  for (const c of Object.values(C.CATEGORIES)) for (const s of [c.label, c.short]) assert.ok(dict.includes(`'${s}':`), s);
});
