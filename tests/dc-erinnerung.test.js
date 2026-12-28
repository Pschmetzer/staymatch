// Reise-Erinnerungen (IDEEN 306): speichern, ersetzen, löschen, Kaputtes verwerfen, Bild ohne Netz.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { bootApp, hasDom, web, tick } = require('./helpers/app-dom');
const dom = { skip: !hasDom && 'jsdom fehlt' };

const boot = storage => { const w = bootApp({ storage }); for (const f of ['app-trips.js', 'app-memory.js']) w.eval(fs.readFileSync(path.join(web, f), 'utf8')); return w; };
const saved = w => JSON.parse(w.localStorage.getItem('sm_memories'));
const save = (w, v) => { for (const [id, x] of Object.entries(v)) w.document.getElementById(id).value = x; w.document.getElementById('memSave').click(); };

test('speichern, gleiche Reise ersetzen, Löschen fragt nach', dom, () => {
  const w = boot({}), $ = id => w.document.getElementById(id);
  assert.equal($('memSaved').hidden, true);
  save(w, { memCity: 'Wien', memArea: 'Neubau', memFrom: '2026-05-01', memTo: '2026-05-04', memStars: '4', memNote: 'Schön', memKind: 'chill' });
  save(w, { memStars: '5' });
  assert.deepEqual(saved(w), [{ city: 'Wien', area: 'Neubau', from: '2026-05-01', to: '2026-05-04', stars: 5, note: 'Schön', kind: 'chill' }]);
  assert.equal($('memPick').options.length, 1);
  $('memDel').click();
  assert.equal(saved(w).length, 1, 'erster Klick fragt nur nach');
  $('memDel').click();
  assert.equal(saved(w).length, 0);
  assert.deepEqual(w.errors, []);
});

test('ohne Anreisetag nichts speichern; Gespeichertes wird geprüft', dom, () => {
  const w = boot({ sm_memories: [null, { city: 'X' }, { city: 'Rom', from: '2025-03-01', to: '2024-01-01', stars: 99, kind: '__proto__' }] }), $ = id => w.document.getElementById(id);
  assert.equal($('memPick').options.length, 1);
  assert.match($('memPick').options[0].textContent, /Rom.*★★★★★/);
  save(w, { memCity: 'Prag', memFrom: '' });
  assert.match($('memMsg').textContent, /fehlen/);
});

test('Bild: ohne Canvas eine Meldung statt Fehler', dom, async () => {
  const w = boot({ sm_memories: [{ city: 'Rom', from: '2025-03-01' }] }), $ = id => w.document.getElementById(id);
  w.HTMLCanvasElement.prototype.getContext = () => null;
  $('memCard').click();
  await tick();
  assert.match($('memMsg').textContent, /nicht möglich/);
});

test('Jahresrückblick: je Jahr, künftige Reisen zählen nicht', dom, () => {
  const m = (city, from, to, kind, stars) => ({ city, from, to, kind, stars });
  const w = boot({ sm_memories: [m('Wien', '2025-05-01', '2025-05-04', 'party', 3), m('Wien', '2025-09-01', '2025-09-03', 'party', 5), m('Rom', '2024-02-01', '2024-02-02', 'chill', 0), m('Prag', '2999-01-01', '2999-01-02', 'party', 0)] });
  const $ = id => w.document.getElementById(id), lines = () => Array.from($('memWrapped').children, li => li.textContent);
  $('memYear').value = '2025'; $('memYear').dispatchEvent(new w.Event('change'));
  assert.deepEqual(Array.from($('memYear').options, o => o.value), ['2025', '2024']);
  assert.deepEqual(lines(), ['Reisen: 2 · Städte: 1 · Nächte: 5', 'Du warst 2× in Party-Vierteln.', 'Am häufigsten: Wien (2×).', 'Am besten bewertet: Wien ★★★★★']);
  $('memYear').value = '2024'; $('memYear').dispatchEvent(new w.Event('change'));
  assert.deepEqual(lines(), ['Reisen: 1 · Städte: 1 · Nächte: 1', 'Du warst 1× in ruhigen Vierteln.']);
  assert.deepEqual(w.errors, []);
});
