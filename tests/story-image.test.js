// Story-Bild (9:16) der Gruppen-Abstimmung [dc-task:1865051708]
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { bootApp, search, hasDom, web } = require('./helpers/app-dom.js');

const dom = { skip: !hasDom && 'jsdom fehlt (npm ci --prefix tests)' };
const boot = opt => { const w = bootApp(opt); w.eval(fs.readFileSync(path.join(web, 'app-extra.js'), 'utf8') + '\n//# sourceURL=app-extra.js'); return w; };
const tick = () => new Promise(r => setTimeout(r, 20));
const long = 'Ein sehr langes Viertel '.repeat(3).trim();

test('Story-Bild: 1080×1920, Stimmenzahl ohne Namen, lange Namen gekürzt', dom, async () => {
  const votes = { rom: { Anna: ['Trastevere@41.8890', long + '@41.9000'], Ben: ['Trastevere@41.8890'] } };
  const w = boot({ storage: { sm_people: [{ name: 'Ich', type: 'party' }], sm_me: 'Ich', sm_votes: votes } });
  await search(w, 'Rom');
  const d = w.document, texts = [], sizes = [];
  const ctx = { fillRect() {}, fillText: s => texts.push(s), measureText: s => ({ width: s.length * 30 }) };
  w.HTMLCanvasElement.prototype.getContext = () => ctx;
  w.HTMLCanvasElement.prototype.toBlob = function (cb) { sizes.push([this.width, this.height]); cb(new w.Blob(['x'], { type: 'image/png' })); };
  w.URL.createObjectURL = () => 'blob:x'; w.URL.revokeObjectURL = () => {}; w.HTMLAnchorElement.prototype.click = () => {};
  w.localStorage.setItem('sm_votes', JSON.stringify(votes)); // die App verwirft beim Suchen unbekannte Viertel, der lange Name kommt darum erst jetzt
  d.getElementById('storyGo').click(); await tick();
  assert.deepEqual(sizes, [[1080, 1920]]);
  assert.ok(texts.includes('Unsere Reise-Abstimmung'));
  assert.ok(texts.includes('1. Trastevere') && texts.includes('2 Stimmen') && texts.includes('1 Stimme'), texts.join(' | '));
  assert.ok(texts.some(s => s.startsWith('2. Ein sehr') && s.endsWith('…') && s.length * 30 <= 920), texts.join(' | '));
  assert.doesNotMatch(texts.join(' '), /\b(Anna|Ben)\b/);
  assert.match(d.getElementById('xMsg').textContent, /Story-Bild gespeichert/);
  assert.deepEqual(w.errors, []);
});

test('Story-Bild: ohne Stimmen kein Knopf', dom, async () => {
  const w = boot({ storage: { sm_people: [{ name: 'Ich', type: 'party' }] } });
  await search(w, 'Rom');
  assert.equal(w.document.getElementById('storyGo'), null);
});
