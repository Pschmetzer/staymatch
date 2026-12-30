// R6-337: web/datenschutz.html und PRIVACY.md sagen dasselbe. Läuft mit: node --test tests/r6-337-datenschutz.test.js
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const read = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const md = read('PRIVACY.md'), html = read('web/datenschutz.html');
const section = (s, from, to) => s.slice(s.indexOf(from), s.indexOf(to));
const mdPlugin = section(md, '## Plugin', '## Viertel-Finder');
const htmlPlugin = section(html, '<h2 id="plugin">', '<h2 id="viertel-finder">');
const plain = s => s.replace(/<[^>]+>|\*\*|`/g, '');

test('R6-337: Berechtigungen und Speicherschlüssel aus PRIVACY.md stehen im Plugin-Abschnitt der Webseite', () => {
  // Nicht übernommen: reine Code-Details, die auf der Webseite niemandem helfen
  const skip = ['referrerpolicy="no-referrer"', 'like'];
  const tokens = [...mdPlugin.matchAll(/`([^`]+)`/g)].map(m => m[1]).filter(t => !skip.includes(t));
  assert.ok(tokens.length > 10);
  for (const t of tokens) assert.ok(htmlPlugin.includes(`<code>${t}</code>`), t);
});

test('R6-337: zentrale Sätze sind wortgleich', () => {
  const web = plain(htmlPlugin);
  for (const s of ['Löschen: Popup → „Löschen…“ (Verlauf, Zwischenspeicher, Reise oder alles)', 'Auch das Popup zeigt unter „Empfehlungen“ diese Vorschaubilder',
    'Im Inkognito-Fenster ist das Plugin nicht aktiv', 'Unter „Fotos im Panel und Popup“ (Popup, Standard an)', 'Standard ist „nie“.']) {
    assert.ok(plain(mdPlugin).includes(s), 'PRIVACY: ' + s);
    assert.ok(web.includes(s), 'Webseite: ' + s);
  }
  assert.doesNotMatch(html, /Alles löschen|kein Hintergrundskript|automatische Löschung gibt es noch nicht/);
});

test('R6-337: die englische Kurzfassung behauptet nichts Gegenteiliges', () => {
  const en = read('web/en/privacy.html');
  for (const s of ['“Delete…”', '“Photos in the panel and popup”', '<code>alarms</code>', '<code>notifications</code>', 'not active in incognito windows', 'The popup also shows these preview images']) assert.ok(en.includes(s), s);
  assert.doesNotMatch(en, /Delete all(?! local data)|no background script|no automatic deletion|popup loads no images/);
});
