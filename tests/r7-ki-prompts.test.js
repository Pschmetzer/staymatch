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

test('R7-692 Begründung: nur Umformulierung, keine neuen Zahlen, nur ein Satz', () => {
  const P = load('reason-sentence.js');
  const data = { reasons: ['Viertel Gràcia: 82/100 für die Gruppe', '⭐ 4,92 bei 210 Bewertungen'] };
  const { input, options } = P.build(data, 'de');
  assert.equal(input, '- Viertel Gràcia: 82/100 für die Gruppe\n- ⭐ 4,92 bei 210 Bewertungen');
  assert.equal(options.type, 'tldr'); assert.equal(options.outputLanguage, 'de');
  assert.equal(P.parse('- In Gràcia (82/100) mit 4.92 Sternen aus 210 Bewertungen.\n', data), 'In Gràcia (82/100) mit 4.92 Sternen aus 210 Bewertungen.');
  assert.equal(P.parse('Nur 5 Minuten zum Strand.', data), null);
  assert.equal(P.parse('* gut * sehr gut', data), null);
});

test('R7-693 Beschreibung: höchstens 3 Stichpunkte, Zahlen nur aus dem Text', () => {
  const P = load('description-points.js');
  const data = { text: 'Ruhige Wohnung, 5 Minuten zum Strand. 2 Doppelbetten. Keine Partys.' };
  const { input, options } = P.build(data, 'en');
  assert.equal(input, data.text); assert.equal(options.type, 'key-points'); assert.equal(options.outputLanguage, 'en');
  assert.deepEqual(P.parse('* **Lage:** 5 Minuten zum Strand\n* 3 Doppelbetten\n* Keine Partys\n* Ruhig\n* Viertens', data), ['Lage: 5 Minuten zum Strand', 'Keine Partys', 'Ruhig']);
  assert.equal(P.parse('\n', data), null);
  assert.equal(P.build({ text: 'x'.repeat(9000) }, 'de').input.length, 6000);
});

test('R7-694 Notiz: Regeln ohne KI, Modellantwort gekürzt und bereinigt', () => {
  const P = load('note-tags.js');
  assert.deepEqual(P.split('zu weit vom Strand, Bad alt'), ['weit vom Strand', 'Bad alt']);
  assert.deepEqual(P.split('ok'), []);
  assert.match(P.build({ note: 'Bad alt' }, 'de').options.initialPrompts[0].content, /in German/);
  assert.deepEqual(P.parse('{"tags":["<b>Bad alt","Bad alt","x","viel zu langes Schlagwort hier",7]}'), ['bBad alt', 'Bad alt']);
  assert.equal(P.parse('kein JSON'), null);
});

test('R7-695 Warnwörter: nur Wörter aus den Bewertungen, die hints.js noch nicht kennt', () => {
  const P = load('warn-words.js');
  const data = { reviews: ['Im Bad war Schimmelpilz und ständig Bohren von nebenan.', 'Sehr laut. Kein Ungeziefer.'] };
  assert.match(P.build(data, 'de').input, /Bohren von nebenan\.\n---\nSehr laut/);
  const out = P.parse(JSON.stringify({ words: ['Bohren', 'bohren', 'laut', 'Ratten', 'Schimmelpilz', 'ab'] }), data);
  assert.ok(out.includes('Bohren') && !out.includes('laut') && !out.includes('Ratten') && !out.includes('ab'), String(out));
  assert.equal(out.filter(w => /bohren/i.test(w)).length, 1);
  assert.equal(P.parse('{}', data), null);
});

test('R7-695 wordHits: ganze Wörter, Verneinung zählt nicht', () => {
  require('../extension/hints.js');
  const H = globalThis.StayMatchHints;
  assert.deepEqual(H.wordHits(['Bohren', 'Lärm', 'a+b'], ['Ständiges Bohren.', 'Kein Lärm, Lärmschutz gut']), ['Bohren']);
});

test('R7-696 Regel in scoreListing: KI-Hinweise sind mit 🤖 markiert und ändern Punkte nur nach Zustimmung', () => {
  require('../extension/rank.js');
  const R = globalThis.StayMatchRank;
  const l = { id: '1', rating: 4.9, reviewCount: 100, beds: 4 };
  const known = new Map([['1', { aiWords: ['Bohren', 'Lärm', 'Sirene', 'entfernt'] }]]);
  const base = R.scoreListing(l, { people: 2 });
  const off = R.scoreListing(l, { people: 2, known, aiWords: ['Bohren', 'Lärm', 'Sirene'] });
  assert.equal(off.score, base.score);
  assert.ok(off.info.some(x => /^🤖 .*Bohren, Lärm, Sirene/.test(x)));
  const on = R.scoreListing(l, { people: 2, known, aiWords: ['Bohren', 'Lärm', 'Sirene'], aiPoints: true });
  assert.equal(on.score, base.score - 6, 'höchstens 6');
  assert.ok(on.warn.some(x => /^🤖 .*−6/.test(x)));
  assert.equal(R.scoreListing(l, { people: 2, known, aiWords: [], aiPoints: true }).score, base.score, 'entfernte Wörter zählen nicht');
});

test('R7-685: Felder nur mit Zitat aus den Regeln und Zahlen aus dem Zitat', () => {
  const P = load('house-rules.js');
  const data = { rules: 'Keine Partys. Ruhe von 22 bis 8 Uhr. Mindestalter 25.' };
  assert.equal(P.build(data, 'de').input, data.rules);
  const raw = JSON.stringify({ parties: { value: 'forbidden', quote: 'keine partys' }, quietHours: { value: '22 bis 8 Uhr', quote: 'Ruhe von 22 bis 8 Uhr' }, minAge: { value: '18', quote: 'Mindestalter 25' }, smoking: { value: 'forbidden', quote: 'Rauchen verboten' } });
  assert.deepEqual(P.parse(raw, data).map(f => f.key), ['quietHours', 'parties']);
  assert.equal(P.parse('keine Ahnung', data), null);
});

test('R7-686: Antwort nur mit Zitat aus dem Seitentext und ohne erfundene Zahlen', () => {
  const P = load('ask-listing.js');
  const data = { question: 'Gibt es einen Föhn?', text: 'Im Bad: Föhn und 2 Handtücher.' };
  assert.match(P.build(data, 'de').input, /Question: Gibt es einen Föhn\?$/);
  assert.deepEqual(P.parse('{"found":true,"answer":"Ja, im Bad.","quote":"Im Bad: Föhn"}', data), { found: true, answer: 'Ja, im Bad.', quote: 'Im Bad: Föhn' });
  assert.deepEqual(P.parse('{"found":true,"answer":"Ja.","quote":"Ein Föhn liegt bereit"}', data), { found: false });
  assert.deepEqual(P.parse('{"found":true,"answer":"Ja, 3 Stück.","quote":"Föhn und 2 Handtücher"}', data), { found: false });
  assert.deepEqual(P.parse('{"found":false}', data), { found: false });
  assert.equal(P.parse('Ja klar', data), null);
});

test('R7-687: ein Foto je Anfrage als Bild-Eingabe; nur echtes true zählt', () => {
  const P = load('photo-check.js');
  const image = {};
  const { input, options } = P.build({ image });
  assert.equal(input[0].content[1].value, image);
  assert.ok(options.expectedInputs.some(x => x.type === 'image'));
  assert.deepEqual(P.parse('{"desk":true,"bathtub":"yes","crib":false}'), ['desk']);
  assert.deepEqual(P.parse('{"desk":false,"bathtub":false,"crib":false}'), []);
  assert.equal(P.parse('ein Schreibtisch'), null);
});

test('R7-688: ein kurzer Satz je Foto in der Sprache der Oberfläche', () => {
  const P = load('alt-text.js');
  assert.match(P.build({ image: {} }, 'en').options.initialPrompts[0].content, /in English/);
  assert.equal(P.parse('„Ein Schlafzimmer mit Doppelbett.“\n'), 'Ein Schlafzimmer mit Doppelbett.');
  assert.equal(P.parse(''), null);
  assert.equal(P.parse('x'.repeat(300)), null);
});

test('R7-690: Paare nur mit wörtlichen Zitaten aus zwei verschiedenen Bewertungen', () => {
  const P = load('contradictions.js');
  const data = { reviews: ['Nachts sehr laut.', 'Wunderbar ruhig geschlafen.'] };
  assert.equal(P.build(data, 'de').input, '[1] Nachts sehr laut.\n[2] Wunderbar ruhig geschlafen.');
  const a = { n: 1, quote: 'sehr laut' }, b = { n: 2, quote: 'ruhig geschlafen' };
  const raw = JSON.stringify({ pairs: [{ topic: 'Lärm', a, b }, { topic: 'doppelt', a: b, b: a }, { topic: 'erfunden', a, b: { n: 2, quote: 'Pool war toll' } }, { topic: 'selbst', a, b: a }] });
  assert.deepEqual(P.parse(raw, data), [{ topic: 'Lärm', a, b }]);
  assert.deepEqual(P.parse('{"pairs":[]}', data), []);
  assert.equal(P.parse('nein', data), null);
});

test('R7-698: jeder Prompt ist eine eigene Datei, im Manifest, dokumentiert und getestet; ai.js und die Panels enthalten keinen', () => {
  const fs = require('node:fs');
  const root = path.join(__dirname, '..');
  const read = f => fs.readFileSync(path.join(root, f), 'utf8');
  const js = JSON.parse(read('extension/manifest.json')).content_scripts[0].js;
  const files = fs.readdirSync(path.join(root, 'extension', 'prompts'));
  for (const f of files) {
    assert.ok(js.includes(`prompts/${f}`), 'Manifest: ' + f);
    if (f === 'common.js') continue;
    const p = load(f);
    assert.match(p.api, /^(LanguageModel|Summarizer)$/, f);
    assert.ok((p.SYSTEM || p.CONTEXT).length > 50 && typeof p.build === 'function' && typeof p.parse === 'function', f);
    assert.ok(read('docs/ki-prompts.md').includes('`' + f + '`'), 'docs/ki-prompts.md: ' + f);
    assert.ok(read('tests/r7-ki-prompts.test.js').includes(`load('${f}')`), 'Test: ' + f);
  }
  for (const f of ['ai.js', 'content-search.js', 'content-listing.js']) assert.doesNotMatch(read('extension/' + f), /initialPrompts|sharedContext|systemPrompt/, f);
});

test('Backlog 412: Zusammenfassung der Bewertungen lässt Zeilen mit erfundenen Zahlen weg', () => {
  const p = load('review-summary.js');
  const data = { reviews: ['Nachts laut.', '2 Bäder, sehr sauber.', 'Tolle Lage.'] };
  assert.match(p.build(data, 'de').input, /Nachts laut/);
  assert.deepEqual(p.parse('- **Sauber**, 2 Bäder\n- Nur 7 Minuten zum Strand\n', data), ['Sauber, 2 Bäder']);
  assert.equal(p.parse('', data), null);
});
