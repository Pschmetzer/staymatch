// R7-691 bis R7-698: Prompts liegen offen in extension/prompts/ und werden an Beispieltexten geprüft.
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const load = f => require(path.join(__dirname, '..', 'extension', 'prompts', f));

test('R7-691 Pro/Contra: der Prompt enthält nur die Tabellenzeilen', () => {
  const P = load('pros-cons.js');
  const data = { titles: ['Loft', 'Studio'], rows: [{ label: 'Sterne', a: '4,9 (210)', b: '4,5 (12)' }, { label: 'Betten', a: '5', b: '2' }] };
  const { input, options, promptOptions } = P.build(data, 'de');
  assert.equal(input, 'A: Loft\nB: Studio\n\nSterne | A: 4,9 (210) | B: 4,5 (12)\nBetten | A: 5 | B: 2');
  assert.match(options.initialPrompts[0].content, /in German/);
  assert.match(options.initialPrompts[0].content, /Never add facts/);
  assert.deepEqual(promptOptions.responseConstraint.properties.a.properties.pro.items.properties.row.enum, ['Sterne', 'Betten']);
});

test('R7-691 Pro/Contra: erfundene Zeilen und Zahlen fallen weg, Unsinn ergibt null', () => {
  const P = load('pros-cons.js');
  const data = { titles: ['Loft', 'Studio'], rows: [{ label: 'Betten', a: '5', b: '2' }] };
  const raw = JSON.stringify({ a: { pro: [{ row: 'Betten', text: 'A hat 5 Betten.' }, { row: 'Pool', text: 'A hat einen Pool.' }, { row: 'Betten', text: 'A hat 7 Betten.' }], con: [] }, b: { pro: [], con: [{ row: 'Betten', text: 'B hat nur 2 Betten.' }] } });
  assert.deepEqual(P.parse(raw, data), [{ pro: [{ row: 'Betten', text: 'A hat 5 Betten.' }], con: [] }, { pro: [], con: [{ row: 'Betten', text: 'B hat nur 2 Betten.' }] }]);
  assert.equal(P.parse('Ich denke, A ist besser.', data), null);
  assert.equal(P.parse(JSON.stringify({ a: { pro: [{ row: 'Pool', text: 'x' }] } }), data), null);
});
