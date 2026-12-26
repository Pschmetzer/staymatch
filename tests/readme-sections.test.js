// R5-150: README.md und README.de.md bleiben Abschnitt für Abschnitt gleich aufgebaut.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

// Je Abschnitt: Listenpunkte, nummerierte Schritte und die Befehle in den bash-Blöcken (ohne Kommentare und Platzhalter)
function shape(file) {
  const sections = [{ items: 0, steps: 0, commands: [] }];
  let fence = null;
  for (const line of fs.readFileSync(path.join(__dirname, '..', file), 'utf8').split('\n')) {
    const f = /^\s*```(\w*)/.exec(line);
    if (f) { fence = fence === null ? f[1] : null; continue; }
    const s = sections[sections.length - 1];
    if (fence !== null) {
      const cmd = line.replace(/\s+#.*$/, '').replace(/\[[^\]]*\]/g, '[…]').trim();
      if (fence === 'bash' && cmd) s.commands.push(cmd);
    } else if (/^## /.test(line)) sections.push({ items: 0, steps: 0, commands: [] });
    else if (/^- /.test(line)) s.items++;
    else if (/^\d+\. /.test(line)) s.steps++;
  }
  return sections;
}

test('R5-150: beide READMEs haben dieselben Abschnitte, Listen und Befehle', () => {
  assert.deepEqual(shape('README.de.md'), shape('README.md'));
});
