// [dc-task:3058886959] Emoji in (Zwischen-)Überschriften werden nicht vorgelesen („Party-Popper“).
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

const read = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');

test('HTML-Überschriften: Emoji stehen in aria-hidden', () => {
  const dir = path.join(__dirname, '..', 'web');
  for (const f of fs.readdirSync(dir, { recursive: true }).filter(n => n.endsWith('.html'))) {
    for (const [, , text] of read(path.join('web', f)).matchAll(/<(h[1-6]|summary|legend)\b[^>]*>([\s\S]*?)<\/\1>/g)) {
      assert.doesNotMatch(text.replace(/<(\w+)[^>]*aria-hidden="true"[^>]*>[\s\S]*?<\/\1>/g, ''), /\p{Emoji_Presentation}/u, `${f}: ${text.slice(0, 80)}`);
    }
  }
});

test('Zwischenüberschriften mit Emoji aus Skripten verstecken das Zeichen', () => {
  assert.match(read('extension/content-search.js'), /chip\(t\('search\.booked\.head'\)\)/);
  assert.match(read('extension/content-listing.js'), /'aria-hidden': 'true' \}, '✅ '\), t\('room\.booked'\)/);
  assert.match(read('web/app.js'), /<span aria-hidden="true">\$1<\/span>/);
});
