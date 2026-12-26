// R6-72 bis R6-81: Hinweis zu übernommenen Wünschen und Barrierefreiheit im Panel.
const test = require('node:test');
const assert = require('node:assert/strict');
const D = require('./helpers/dom.js');
const skip = !D.JSDOM && 'jsdom nicht installiert';
test.after(D.closeAll);

async function search(initial = {}) {
  const chrome = D.chromeMock(initial);
  const page = D.makePage({ body: D.searchBody(), chrome });
  await D.until(() => D.shadow(page.doc, 'sm-search')?.querySelector('.item.hotel'));
  const root = () => D.shadow(page.doc, 'sm-search');
  return { ...page, chrome, root };
}

test('R6-72: Wünsche aus dem Viertel-Finder werden gemeldet, eigene Wahl nimmt den Hinweis weg', { skip }, async () => {
  const { root } = await search({ trip: { savedAt: 5, wishes: ['whole'] }, quick: { wishes: [] } });
  assert.equal(root().querySelector('.sm-wishnote').textContent, 'Wünsche aus dem Viertel-Finder übernommen.');
  root().querySelector('[aria-label="Deine Wünsche"] button[aria-pressed="true"]').click();
  await D.until(() => !root().querySelector('.sm-wishnote'));
  assert.equal(root().querySelector('.sm-wishnote'), null);
});

test('R6-72: ohne Änderung an den Wünschen kein Hinweis', { skip }, async () => {
  const { root } = await search({ trip: { savedAt: 5, wishes: ['whole'] }, quick: { wishes: ['whole'] } });
  assert.equal(root().querySelector('.sm-wishnote'), null);
});

test('R6-73/IDEEN 715: das Panel ist eine benannte Ergänzung (complementary), kein Dialog', { skip }, async () => {
  const { root } = await search();
  const box = root().querySelector('.box');
  assert.equal(box.getAttribute('role'), 'complementary');
  assert.ok(box.querySelector('h2'), 'mit Überschrift');
  assert.ok(box.getAttribute('aria-label'));
});

test('R6-74: der Panel-Titel ist eine Überschrift', { skip }, async () => {
  const { root } = await search();
  assert.match(root().querySelector('.box h2.brand').textContent, /^StayMatch · Top 3/);
});

test('R6-75: Einklappen-Knopf nennt Zustand und Aktion, auch per Tastenkürzel', { skip }, async () => {
  const { root, doc, w } = await search();
  const btn = () => root().querySelector('.sm-toggle');
  const state = () => [btn().getAttribute('aria-expanded'), btn().getAttribute('aria-label'), btn().textContent];
  assert.deepEqual(state(), ['true', 'Panel einklappen', '–']);
  btn().click();
  assert.deepEqual(state(), ['false', 'Panel ausklappen', '+']);
  doc.body.dispatchEvent(new w.KeyboardEvent('keydown', { code: 'KeyM', altKey: true, shiftKey: true, bubbles: true }));
  assert.deepEqual(state(), ['true', 'Panel einklappen', '–']);
});

const panelCss = () => require('node:fs').readFileSync(require('node:path').join(D.EXT, 'content-common.js'), 'utf8');
const lum = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255).map(c => c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4).reduce((s, c, i) => s + c * [0.2126, 0.7152, 0.0722][i], 0);
const contrast = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };

test('R6-76: weiße Schrift auf gewählten Knöpfen hat mindestens 4,5:1', () => {
  const css = panelCss();
  assert.match(css, /button\.on \{ background: var\(--accent-strong\); color: #fff;/);
  assert.ok(contrast('#ffffff', /--accent-strong: (#[0-9a-f]{6})/.exec(css)[1]) >= 4.5);
});

test('R6-78: Warnfarbe hat hell und dunkel mindestens 4,5:1', () => {
  const css = panelCss();
  const warn = [...css.matchAll(/--warn: (#[0-9a-f]{6})/g)].map(m => m[1]);
  assert.equal(warn.length, 3); // hell, System dunkel, Einstellung dunkel
  assert.ok(contrast(warn[0], '#ffffff') >= 4.5);
  for (const w of warn.slice(1)) assert.ok(contrast(w, '#1e1e22') >= 4.5);
});

test('R6-79: Vergleichstabelle mit Beschriftung und Spalten-/Zeilenköpfen', { skip }, async () => {
  const { root } = await search();
  [...root().querySelectorAll('button')].find(b => /Vergleich/.test(b.textContent)).click();
  await D.until(() => root().querySelector('.cmp-scroll'));
  const table = root().querySelector('.cmp-scroll table');
  assert.equal(table.querySelector('caption').textContent, 'Vergleich der Unterkünfte');
  const heads = [...table.querySelectorAll('thead th')];
  assert.ok(heads.length > 2 && heads.every(th => th.getAttribute('scope') === 'col'));
  assert.equal(heads[0].textContent, 'Merkmal');
  assert.ok([...table.querySelectorAll('tbody th')].every(th => th.getAttribute('scope') === 'row'));
});

test('R6-80: der Passt-Wert wird mit Einheit vorgelesen', { skip }, async () => {
  const { root } = await search();
  const score = root().querySelector('.item.hotel .score');
  assert.equal(score.getAttribute('role'), 'img');
  assert.equal(score.getAttribute('aria-label'), `Passt-Wert ${score.textContent} von 100`);
});

test('R6-81: Sterne werden in Worten vorgelesen', { skip }, async () => {
  const { root } = await search();
  const labels = [...root().querySelectorAll('.item.hotel .stars')].map(e => { assert.equal(e.getAttribute('role'), 'img'); return e.getAttribute('aria-label'); });
  assert.ok(labels.includes('4,92 von 5 Sternen, 210 Bewertungen'), labels.join(' | '));
});
