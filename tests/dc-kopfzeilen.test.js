// [dc-task:1606433012] favicon.svg als Datei und apple-touch-icon auf jeder Seite.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

const web = path.join(__dirname, '..', 'web');
// widget.html steckt als iframe in fremden Seiten, dort gibt es kein Tab- und Homescreen-Symbol
const pages = fs.readdirSync(web, { recursive: true }).filter(n => n.endsWith('.html') && n !== 'widget.html' && !n.startsWith('vendor'));
const head = f => fs.readFileSync(path.join(web, f), 'utf8').split('</head>')[0];

test('jede Seite: Favicon als Datei und apple-touch-icon', () => {
  for (const f of pages) {
    assert.match(head(f), /<link rel="icon" href="\/favicon\.svg" type="image\/svg\+xml">/, f);
    assert.match(head(f), /<link rel="apple-touch-icon" href="\/apple-touch-icon\.png">/, f);
  }
  for (const n of ['favicon.svg', 'apple-touch-icon.png']) assert.ok(fs.existsSync(path.join(web, n)), n);
});

// [dc-task:0420325833] Inter wird vorab geladen
test('jede Seite mit Inter: Schrift per preload', () => {
  for (const f of pages) assert.match(head(f), /<link rel="preload" href="\/?fonts\/inter-4\.001-latin\.woff2" as="font" type="font\/woff2" crossorigin>/, f);
});
