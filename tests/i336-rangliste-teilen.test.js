// I-336: Viertel-Rankings der Stadtseiten als Text mit Link teilen
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
let JSDOM = null;
try { ({ JSDOM } = require('jsdom')); } catch {}

const web = path.join(__dirname, '..', 'web');
const script = fs.readFileSync(path.join(web, 'stadt-share.js'), 'utf8');
function load(file, navigatorProps = {}) {
  const w = new JSDOM(fs.readFileSync(path.join(web, file), 'utf8'), { url: 'http://localhost/x', runScripts: 'outside-only' }).window;
  for (const [k, v] of Object.entries(navigatorProps)) Object.defineProperty(w.navigator, k, { value: v, configurable: true });
  w.eval(script);
  return w;
}
const tick = () => new Promise(r => setTimeout(r, 0));

test('jede Rangliste bekommt einen eigenen, benannten Knopf; die Rechenweg-Liste nicht', { skip: !JSDOM }, () => {
  for (const [file, label] of [['staedte/barcelona.html', 'Rangliste teilen: '], ['en/cities/barcelona.html', 'Share ranking: ']]) {
    const doc = load(file).document;
    const names = [...doc.querySelectorAll('section button')].map(b => b.getAttribute('aria-label'));
    assert.equal(names.length, 6, file); // Gruppen + 5 Reisetypen
    assert.equal(new Set(names).size, 6);
    assert.ok(names.every(n => n.startsWith(label)));
    assert.equal(doc.querySelector('#gerechnet button'), null);
    assert.ok(fs.readFileSync(path.join(web, file), 'utf8').includes('<script src="/stadt-share.js" defer></script>'));
  }
});

test('Teilen-Dialog bekommt Titel, Plätze, Quelle und den Link mit Sprungmarke', { skip: !JSDOM }, async () => {
  let shared = null;
  const w = load('staedte/barcelona.html', { share: async d => { shared = d; } });
  w.document.querySelector('#party button').click();
  await tick();
  assert.equal(shared.title, 'Beste Viertel in Barcelona: Party und Nachtleben');
  assert.match(shared.text, /\n1\. .+ \(\d+ von 100\)\n2\. /);
  assert.ok(shared.text.includes('OpenStreetMap') && !shared.text.includes(' km '));
  assert.equal(shared.url, 'https://staymatch.pro/staedte/barcelona#party');
});

test('ohne Teilen-Dialog wird kopiert; schlägt auch das fehl, steht der Text zum Markieren da', { skip: !JSDOM }, async () => {
  let copied = '';
  const a = load('en/cities/barcelona.html', { clipboard: { writeText: async s => { copied = s; } } });
  a.document.querySelector('#gruppen button').click();
  await tick();
  assert.ok(copied.startsWith('Best neighborhoods in Barcelona for groups\n1. ') && copied.endsWith('/en/cities/barcelona#gruppen'));
  assert.match(a.document.querySelector('#gruppen [role="status"]').textContent, /^Copied/);
  const b = load('staedte/barcelona.html', { clipboard: { writeText: async () => { throw new Error('nein'); } } });
  b.document.querySelector('#chill button').click();
  await tick();
  assert.ok(b.document.querySelector('#chill textarea').value.endsWith('/staedte/barcelona#chill'));
});
