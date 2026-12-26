// Kurz erklärt je Vorab-Stadt (city-info.js + city-info.json)
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path');
const { bootApp, until, search, hasDom, web } = require('./helpers/app-dom.js');
const info = require('../web/city-info.json');
const index = require('../web/data/index.json');
const dom = { skip: !hasDom && 'jsdom fehlt' };

test('jede Vorab-Stadt hat einen Text in beiden Sprachen', () => {
  for (const file of new Set(Object.values(index))) {
    const c = info.cities[file.replace('.json', '')];
    assert.ok(c?.intro.de && c.intro.en, file);
    const night = info.countries[c.country]?.night;
    assert.ok(night?.de && night.en, `${file}: Ausgeh-Zeiten`);
  }
});

function boot() {
  const w = bootApp({ fetch: async u => u === '/city-info.json' ? { ok: true, status: 200, json: async () => info } : undefined });
  for (const f of ['insights.js', 'app-more.js', 'city-info.js']) w.eval(fs.readFileSync(path.join(web, f), 'utf8'));
  return w;
}

test('App: nach der Suche steht der Aufbau der Stadt da, aufklappbar, und wechselt mit der Stadt', dom, async () => {
  const w = boot(), $ = id => w.document.getElementById(id);
  assert.equal($('cityInfo').hidden, true);
  await search(w, 'Barcelona');
  await until(() => !$('cityInfo').hidden);
  assert.match($('cityInfo').querySelector('summary').textContent, /Barcelona kurz erklärt/);
  assert.match($('cityInfo').textContent, /Eixample/);
  assert.match($('cityInfo').textContent, /Ausgehen in Spanien: .*Mitternacht/);
  $('cityInfo').open = true;
  await search(w, 'Wien');
  await until(() => /Wien/.test($('cityInfo').textContent));
  assert.doesNotMatch($('cityInfo').textContent, /Eixample/);
  assert.deepEqual(w.errors, []);
  w.close();
});

test('jeder Name mit Aussprache steht in den Daten der Stadt', () => {
  require('../shared/core.js'); require('../web/scoring.js');
  const SM = globalThis.StayMatch;
  for (const [slug, c] of Object.entries(info.cities)) {
    if (!c.say) continue;
    const names = new Set(SM.buildData(SM.fromFile(require(`../web/data/${slug}.json`)).rows).areas.map(a => a.name));
    assert.ok(c.lang, slug);
    for (const [name, de, en] of c.say) assert.ok(names.has(name) && de && en, `${slug}: ${name}`);
  }
});

test('App: Aussprache steht mit Sprachkennzeichen in der Liste', dom, async () => {
  const w = boot(), $ = id => w.document.getElementById(id);
  await search(w, 'Barcelona');
  await until(() => !$('cityInfo').hidden);
  const b = [...$('cityInfo').querySelectorAll('li b')].find(x => x.textContent === 'el Raval');
  assert.equal(b.lang, 'ca');
  assert.match(b.parentElement.textContent, /el Raval: ra-BALL/);
  w.close();
});
