// „Vor Ort“ (IDEEN 267–276): web/app-trip.js und web/reisewissen.json
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { bootApp, until, search, hasDom, web } = require('./helpers/app-dom.js');
const dom = { skip: !hasDom && 'jsdom nicht installiert (npm install --prefix tests)' };

const wissen = JSON.parse(fs.readFileSync(path.join(web, 'reisewissen.json'), 'utf8'));
const boot = ({ fetch: own, ...opt } = {}) => {
  const w = bootApp({ ...opt, fetch: async (u, o) => {
    if (u.endsWith('/reisewissen.json')) return { ok: true, status: 200, json: async () => wissen };
    return own && own(u, o);
  } });
  w.eval(fs.readFileSync(path.join(web, 'app-trip.js'), 'utf8') + '\n//# sourceURL=app-trip.js');
  return w;
};
const $ = (w, id) => w.document.getElementById(id);
const open = (w, id) => { $(w, id).open = true; $(w, id).dispatchEvent(new w.Event('toggle')); };

test('267: jede Vorab-Stadt hat ein Land, jede Sprache alle Sätze', () => {
  const index = require('../web/data/index.json');
  for (const key of Object.keys(index)) assert.ok(wissen.countries[wissen.cities[key]], key);
  for (const c of Object.values(wissen.countries)) assert.equal(wissen.languages[c.lang].phrases.length, wissen.meaning.length, c.lang);
});

test('267: Spickzettel folgt der Stadt, nennt die Gruppengröße und lädt erst beim Aufklappen', dom, async () => {
  const w = boot();
  await search(w, 'Barcelona');
  assert.equal($(w, 'trip').hidden, false);
  assert.ok(!w.requests.some(u => u.includes('reisewissen')));
  open(w, 'tripTalk');
  await until(() => /Una mesa para \d+, por favor/.test($(w, 'tripPhrases').textContent));
  assert.equal($(w, 'tripCountry').value, 'es');
  $(w, 'tripCountry').value = 'it'; $(w, 'tripCountry').dispatchEvent(new w.Event('change'));
  await until(() => /Il conto/.test($(w, 'tripPhrases').textContent));
  assert.deepEqual(w.errors, []);
});
