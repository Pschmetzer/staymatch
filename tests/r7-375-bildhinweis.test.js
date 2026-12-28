'use strict';
const { test } = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');

// Seiten mit KI-generierten Bildern nennen das in der Fußzeile und verlinken den Hinweis
test('R7-375: Fußzeile nennt KI-generierte Bilder und verlinkt NOTICE.md', () => {
  for (const [file, text] of [['index.html', 'Bilder KI-generiert'], ['app.html', 'Bilder KI-generiert'], ['en.html', 'Images AI-generated'], ['en/app.html', 'Images AI-generated']]) {
    const html = fs.readFileSync(path.join(__dirname, '..', 'web', file), 'utf8');
    const footer = html.slice(html.lastIndexOf('<footer'), html.lastIndexOf('</footer>'));
    assert.ok(footer.includes(text), `${file}: ${text}`);
    assert.match(footer, /href="https:\/\/github\.com\/Pschmetzer\/staymatch\/blob\/main\/web\/media\/NOTICE\.md"/, file);
  }
});
