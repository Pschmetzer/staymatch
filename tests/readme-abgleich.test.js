// R5-150: Die deutsche und die englische Fassung von README und CONTRIBUTING haben dieselben Abschnitte,
// Listenpunkte, Tabellenzeilen und Befehle. Kommentare in Code-Blöcken dürfen sich unterscheiden.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

function shape(file) {
  const out = [];
  let code = false;
  for (const line of fs.readFileSync(path.join(__dirname, '..', file), 'utf8').split('\n')) {
    if (line.trim().startsWith('```')) { code = !code; out.push('```'); continue; }
    if (code) { const cmd = line.replace(/\s+#.*$/, '').replace(/\[(city|Stadt) \.\.\.\]/, '[…]').trim(); if (cmd && !cmd.startsWith('<iframe')) out.push(cmd); continue; }
    const h = /^(#+) /.exec(line);
    if (h) out.push(h[1]);
    else if (/^- /.test(line)) out.push('-');
    else if (/^\d+\. /.test(line)) out.push('1.');
    else if (/^\|/.test(line)) out.push('|');
  }
  return out;
}

for (const [a, b] of [['README.md', 'README.de.md'], ['CONTRIBUTING.en.md', 'CONTRIBUTING.md']]) {
  test(`${a} und ${b} sind gleich aufgebaut`, () => assert.deepEqual(shape(a), shape(b)));
}
