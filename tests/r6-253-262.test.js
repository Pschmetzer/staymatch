// R6-253 bis R6-262: Leistung, Transparenz und Gruppenfunktionen im Viertel-Finder
const test = require('node:test');
const assert = require('node:assert/strict');
require('../web/scoring.js');
const SM = globalThis.StayMatch;

const at = { lat: 48.2, lon: 16.37 };
const poi = (name, cat, dLat = 0, tags = {}) => ({ name, cat, lat: at.lat + dLat, lon: at.lon, tags });

test('R6-254: „In der Nähe“ wird je Viertel, Umkreis und Kategorien nur einmal gesucht', () => {
  const a = { ...at };
  const pois = [poi('Bar B', 'party', 0.001), poi('Bar A', 'party', 0.002, { wikidata: 'Q1' }), poi('Bar A', 'party'), poi('Park', 'chill'), poi('Fern', 'party', 0.1)];
  const names = (cats, r, list = pois) => SM.highlightGroups(a, list, cats, r).flatMap(([, l]) => l.map(p => p.name));
  const first = SM.highlightGroups(a, pois, ['party'], 800);
  assert.deepEqual(first[0][1].map(p => p.name), ['Bar A', 'Bar B']);
  assert.equal(SM.highlightGroups(a, pois, ['party'], 800), first, 'gleiche Eingaben: abgelegtes Ergebnis');
  assert.deepEqual(names(['chill'], 800), ['Park']);
  assert.deepEqual(names(['party'], 100), ['Bar A'], 'anderer Umkreis: neu gesucht');
  assert.deepEqual(names(['party'], 100, []), [], 'neue Daten: neu gesucht');
});

const { bootApp, hasDom } = require('./helpers/app-dom.js');
const dom = { skip: !hasDom && 'jsdom fehlt (npm ci --prefix tests)' };
const saved = (w, k) => JSON.parse(w.localStorage.getItem(k));

test('R6-255: Deeplink übernimmt mehrere Typen und Wünsche', dom, () => {
  const w = bootApp({ url: 'http://localhost/app?c=Lissabon&t=party,chill,quiet&w=luxury,quiet' });
  const p = saved(w, 'sm_people');
  assert.deepEqual(p.map(x => x.type), ['party', 'chill', 'chill']);
  assert.ok(p[2].custom, '„quiet“ bringt die Ruhe-Regler mit');
  assert.deepEqual(saved(w, 'sm_wishes'), ['whole', 'luxury', 'quiet']);
  assert.equal(w.document.querySelector('#wishes input[value="luxury"]').checked, true);
  assert.equal(w.location.search, '?c=Lissabon');
});

test('R6-255: unbekannte Typen und Wünsche werden verworfen, n bleibt gültig', dom, () => {
  const w = bootApp({ url: 'http://localhost/app?c=Lissabon&n=3&t=__proto__,foodie&w=pool,<script>' });
  assert.deepEqual(saved(w, 'sm_people').map(x => x.type), ['foodie', 'chill', 'chill']);
  assert.equal(saved(w, 'sm_wishes'), null);
  assert.deepEqual(w.errors, []);
});

test('R6-256: „Wenig Daten“-Schwelle wächst mit der Fläche', () => {
  assert.deepEqual([500, 800, 1200, 2000].map(SM.thinMin), [12, 30, 68, 188]);
  const a = { counts: { food: 20 } };
  assert.equal(SM.thinShare([a], 500), 0);
  assert.equal(SM.thinShare([a]), 1, 'ohne Umkreis gilt 800 m');
  const pois = Array.from({ length: 20 }, (_, i) => poi('Ort ' + i, 'food'));
  assert.equal(SM.confidence({ ...at }, pois, 500).level, 'mid');
  assert.equal(SM.confidence({ ...at }, pois, 800).level, 'low');
});

test('R6-257: die Punkte im Chip ergeben genau den Wert (auch Ruhe, Ankerpunkt, nur Abneigungen)', () => {
  const keys = Object.keys(SM.CATEGORIES), sum = parts => parts.reduce((x, y) => x + y.pts, 0);
  const persons = [...Object.keys(SM.PRESETS).map(type => ({ type })), SM.typePerson('quiet'), { type: 'chill', custom: { party: -1, food: -0.4 } }];
  let seed = 7;
  const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  for (let n = 0; n < 200; n++) {
    const norm = Object.fromEntries(keys.map(k => [k, rnd()]));
    if (n % 2) Object.defineProperty(norm, 'quiet', { value: rnd() });
    if (n % 3 === 0) Object.defineProperty(norm, 'anchor', { value: rnd() });
    for (const raw of persons) {
      const p = { name: 'A', ...raw }, w = SM.weightsOf(p), score = SM.groupScore(norm, [p]).total;
      assert.equal(sum(SM.breakdown(norm, w, score, p)), score, `${n} ${JSON.stringify(raw)}`);
    }
  }
  assert.deepEqual(SM.breakdown({}, {}, 0, { name: 'A', type: 'chill' }), [], 'nichts gewählt: keine Zeilen');
});

test('R6-258: „Muss“ schließt Viertel ohne den Ort in 500 m aus und reist in Links mit', () => {
  const ppl = [{ name: 'Mia', must: ['transit', 'chill'] }];
  assert.deepEqual(SM.vetoes({}, ppl, {}, { transit: 500, chill: 120 }), []);
  assert.deepEqual(SM.vetoes({}, ppl, {}, { transit: 501, chill: null }).map(v => [v.cat, v.must]), [['transit', true], ['chill', true]]);
  assert.deepEqual(SM.cleanPerson({ name: 'X', must: ['transit', 'transit', '__proto__', 'nix'] }).must, ['transit']);
  assert.equal(SM.cleanPerson({ name: 'X', must: 'transit' }).must, undefined);
  const st = { c: 'Rom', fairness: 0.6, people: [{ name: 'Mia', type: 'chill', must: ['transit'] }], wishes: [] };
  assert.deepEqual(SM.shareDecode(SM.shareEncode(st)).people[0].must, ['transit']);
  require('../web/gruppe.js');
  const G = globalThis.StayMatchGroup;
  assert.deepEqual(G.decodePerson(G.encodePerson(st.people[0])).must, ['transit']);
});

test('R6-258: Häkchen „Muss“ in den Wünschen, „Nie“ derselben Kategorie geht aus', dom, () => {
  const w = bootApp({ storage: { sm_people: [{ name: 'Mia', type: 'chill', veto: ['kids'] }] } });
  const $ = s => w.document.querySelector(s);
  $('.tunebtn').click();
  const must = $('input[data-must="kids"]');
  must.checked = true; must.dispatchEvent(new w.Event('change'));
  assert.deepEqual(saved(w, 'sm_people')[0].must, ['kids']);
  assert.equal(saved(w, 'sm_people')[0].veto, undefined);
  assert.equal($('input[data-veto="kids"]').checked, false);
});

test('R6-260: jede Karte zeigt bei Gruppen die Spannweite, allein nicht', () => {
  const card = ppl => {
    const a = { name: 'X', lat: 48, lon: 11, centerDist: 500, tier: 2, nearest: { transit: 100 }, counts: Object.fromEntries(Object.keys(SM.CATEGORIES).map(k => [k, 10])),
      norm: { party: 1, chill: 0.2, food: 0.5, transit: 0.5, sights: 0.2 } };
    a.group = SM.groupScore(a.norm, ppl);
    return { a, html: SM.cardHtml(a, 0, { ranked: [a], pois: [], ppl: ppl.map(p => ({ ...p, w: SM.weightsOf(p) })), r: 800, pool: [a], stats: {}, medCentre: 0, awards: [[]], minDist: 1200, relevant: [], byTotal: [a] }, { url: '#', key: 'X', sortMode: 'fair' }) };
  };
  const two = card([{ name: 'A', type: 'party' }, { name: 'B', type: 'chill' }]);
  assert.ok(two.html.includes(`Zufriedenheit in der Gruppe: ${Math.min(...two.a.group.scores)}–${Math.max(...two.a.group.scores)}`));
  assert.ok(!card([{ name: 'A', type: 'party' }]).html.includes('Zufriedenheit in der Gruppe'));
});

require('../web/gruppe.js');
const G = globalThis.StayMatchGroup;
const scored = (name, ...scores) => ({ name, group: { scores } });

test('R6-261: dominierte Viertel werden mit einem besseren genannt, Gleichstand nicht', () => {
  const areas = [scored('Eixample', 50, 50), scored('Gràcia', 70, 55), scored('Born', 90, 30), scored('Zwilling', 70, 55), scored('Sants', 40, 50)];
  const d = G.dominators(areas);
  assert.deepEqual([...d].map(([a, b]) => [a.name, b.name]).sort(), [['Eixample', 'Gràcia'], ['Sants', 'Gràcia']]);
  assert.equal(G.dominators([]).size, 0);
});

const place = (name, dLat, scores, transit = 200) => ({ name, lat: 48 + dLat, lon: 11, nearest: { transit }, group: { scores, min: Math.min(...scores), total: Math.round(0.6 * Math.min(...scores) + 0.4 * (scores[0] + scores[1]) / 2) } });
const duo = [{ name: 'Ana', type: 'chill' }, { name: 'Ben', type: 'party' }];

test('R6-262: gespaltene Gruppe bekommt Basislager und nahes Ausflugsviertel', () => {
  const base = place('Ruheviertel', 0, [90, 30]), bars = place('Kneipen', 0.015, [20, 85]), far = place('Weit', 0.1, [20, 99]);
  const r = G.baseAndTrip([base, bars, far], duo, 0.6);
  assert.equal(r.base.name, 'Ruheviertel'); assert.equal(r.trip.name, 'Kneipen'); assert.equal(r.rail, true); assert.ok(r.min <= 15);
  assert.deepEqual(r.who, [{ name: 'Ben', at: 30, there: 85 }]);
});

test('R6-262: kein Vorschlag ohne Gegensatz, ohne Gewinn, ohne Bahn oder allein', () => {
  const base = place('Ruheviertel', 0, [90, 30]), bars = place('Kneipen', 0.015, [20, 85]);
  assert.equal(G.baseAndTrip([base, place('Kneipen', 0.015, [20, 85], null)], duo), null, 'ohne Bahn zu weit zu Fuß');
  assert.equal(G.baseAndTrip([place('Gut', 0, [80, 75]), place('Nebenan', 0.015, [70, 80])], duo), null, 'kein deutlicher Gewinn');
  assert.equal(G.baseAndTrip([base, bars], [duo[0], { name: 'Cem', type: 'chill' }]), null, 'kein Gegensatz');
  assert.equal(G.baseAndTrip([base], [duo[0]]), null);
});

test('R6-261/262: Schalter und Hinweise erscheinen in der App', dom, async () => {
  const { search, until } = require('./helpers/app-dom.js');
  const w = bootApp({ storage: { sm_people: [{ name: 'Ana', type: 'party' }, { name: 'Ben', type: 'family' }] } });
  w.eval(require('node:fs').readFileSync(require('node:path').join(__dirname, '../web/gruppe.js'), 'utf8'));
  await search(w, 'Wien');
  const $ = id => w.document.getElementById(id);
  await until(() => $('results').querySelector('article'));
  const only = $('onlyPareto');
  assert.equal(only.closest('label').hidden, false);
  only.checked = true; only.dispatchEvent(new w.Event('change'));
  await new Promise(r => setTimeout(r, 600));
  assert.ok($('results').querySelector('article'));
  assert.equal($('results').querySelector('.pareto'), null, 'ausgeblendet: keine überholte Karte mehr');
  assert.deepEqual(w.errors, []);
});

test('R6-258: Teilen-Link trägt „Muss“ und Personengewicht nebeneinander', () => {
  const st = { c: 'Rom', fairness: 0.6, wishes: [], people: [{ name: 'A', type: 'chill', must: ['transit'], times: 2 }, { name: 'B', type: 'party', times: 3 }, { name: 'C', type: 'chill', must: ['kids'] }] };
  const back = SM.shareDecode(SM.shareEncode(st)).people;
  assert.deepEqual(back.map(p => [p.times, p.must]), [[2, ['transit']], [3, undefined], [undefined, ['kids']]]);
});
