'use strict';
// R6-379 bis R6-385: Crawler-Regeln, Header, JSON-LD und llms.txt
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const read = f => fs.readFileSync(path.join(root, 'web', f), 'utf8');

test('R6-379: KI-Crawler sind in robots.txt genannt, begründet und erlaubt', () => {
  const r = read('robots.txt');
  for (const bot of ['GPTBot', 'ClaudeBot', 'Google-Extended', 'PerplexityBot']) assert.ok(r.includes(`User-agent: ${bot}\n`), bot);
  assert.match(r, /^#.*KI-Crawler/);
  assert.doesNotMatch(r, /^Disallow: \/$/m);
});
