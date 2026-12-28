'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { bootHome, hasDom } = require('./helpers/startseite.js');
const skip = !hasDom && 'jsdom fehlt';

for (const [file, empty] of [['index.html', 'Niemand ausgewählt.'], ['en.html', 'Nobody selected.']]) {
  test(`${file}: Mini-Demo sortiert beim An- und Abwählen live um, leer mit Hinweis`, { skip }, () => {
    const w = bootHome(file), d = w.document;
    const [alex, sam, kim] = d.querySelectorAll('#mini-demo .who button');
    const rows = () => [...d.querySelectorAll('#mini-demo li')].map(li => li.querySelector('.name').textContent + ' ' + li.querySelector('b').textContent);
    assert.deepStrictEqual(rows(), ['Gòtic 96', 'Gràcia 82', 'Poblenou 40']);
    sam.click(); kim.click();
    assert.strictEqual(sam.getAttribute('aria-pressed'), 'true');
    assert.deepStrictEqual(rows(), ['Gràcia 76', 'Gòtic 53', 'Poblenou 47']);
    alex.click(); kim.click();
    assert.strictEqual(rows()[0], 'Poblenou 90');
    sam.click();
    assert.strictEqual(d.querySelector('#mini-demo ol').hidden, true);
    assert.strictEqual(d.getElementById('md-empty').hidden, false);
    assert.strictEqual(d.getElementById('md-out').textContent, empty);
    w.close();
  });
}
