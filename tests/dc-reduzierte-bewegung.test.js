// I-143: Wer „Bewegung reduzieren“ einstellt, bekommt kein weiches Scrollen (CSS-Regeln allein erreichen Skripte nicht).
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { bootApp, hasDom } = require('./helpers/app-dom.js');

test('Klick auf ein beliebtes Ziel springt ohne Animation nach oben', { skip: !hasDom }, () => {
  const seen = [];
  const w = bootApp();
  w.matchMedia = q => ({ matches: q.includes('reduced-motion'), addEventListener() {}, removeEventListener() {} });
  w.scrollTo = o => seen.push(o.behavior);
  w.document.querySelector('#destGrid .dcard').click();
  assert.deepEqual(seen, ['auto']);
  w.close();
});

test('web/*.js: kein fest verdrahtetes weiches Scrollen', () => {
  const web = path.join(__dirname, '..', 'web');
  const bad = fs.readdirSync(web).filter(f => f.endsWith('.js'))
    .flatMap(f => fs.readFileSync(path.join(web, f), 'utf8').split('\n').map((l, i) => [`${f}:${i + 1}`, l]))
    .filter(([, l]) => /behavior:\s*'smooth'/.test(l)).map(([at]) => at);
  assert.deepEqual(bad, []);
});
