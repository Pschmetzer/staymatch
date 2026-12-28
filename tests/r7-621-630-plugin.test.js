// R7-621 bis R7-630, Plugin-Teil: Parken und Gepäck im Auto.
const test = require('node:test');
const assert = require('node:assert/strict');
require('../extension/core.js');
require('../extension/parse.js');
require('../extension/rank.js');
require('../extension/hints.js');
require('../extension/extras.js');
const X = globalThis.StayMatchExtras;

test('R7-624 Parken: Tagesgebühr wird mit Wunsch „Parkplatz“ auf den Reisepreis gerechnet', () => {
  const x = X.roomExtras({ desc: 'Parkhaus 25 € pro Tag.' });
  assert.equal(x.parking.perDay, true);
  const n = X.roomNotes(x, { wishes: ['parking'], nights: 4, total: 500, currency: '€' });
  assert.ok(n.warn.some(w => /25 € pro Tag, bei 4 Nächten etwa 100 € extra \(Reise mit Parken etwa 600 €\)/.test(w)), n.warn.join('|'));
  // ohne Auto nur der bisherige Hinweis
  const o = X.roomNotes(x, { nights: 4, total: 500, currency: '€' });
  assert.ok(o.info.some(w => /Parken kostet extra \(25 €\)/.test(w)));
  assert.ok(!o.warn.some(w => /Parken/.test(w)));
  // andere Währung: keine Summe mit dem Reisepreis; ohne „pro Tag“: nicht hochrechnen
  assert.ok(X.roomNotes(x, { wishes: ['parking'], nights: 4, total: 500, currency: 'CHF' }).warn.every(w => !/mit Parken/.test(w)));
  const once = X.roomExtras({ desc: 'Parkplatz kostenpflichtig: 30 €.' });
  assert.ok(!X.roomNotes(once, { wishes: ['parking'], nights: 4 }).warn.some(w => /Parken/.test(w)));
});

test('R7-627 Gepäck im Auto: Garage ist ein Plus, nur Straße eine Warnung (nur für Autofahrer)', () => {
  const notes = (desc, wishes = ['parking']) => X.roomNotes(X.roomExtras({ desc }), { wishes });
  assert.ok(notes('Straßenparkplatz vor dem Haus.').warn.some(w => /Straßenparkplatz genannt/.test(w)));
  assert.ok(notes('Keine Garage, aber Parken an der Straße.').warn.some(w => /Straßenparkplatz genannt/.test(w)));
  assert.ok(!notes('Straßenparkplatz vor dem Haus.', []).warn.some(w => /Straßenparkplatz/.test(w)));
  const g = notes('Tiefgarage pro Tag 20 €, auch Straßenparkplatz.');
  assert.ok(g.plus.some(p => /Garage/.test(p)) && !g.warn.some(w => /Straßenparkplatz genannt/.test(w)));
});
