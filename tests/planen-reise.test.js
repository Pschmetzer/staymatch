// Reiseplaner: Roadtrip, Zusatznacht, Treffpunkt-Bar, Kochplan, Checklisten, Lieblingsorte (IDEEN 793–802)
const test = require('node:test');
const assert = require('node:assert/strict');
const C = require('../web/planen-core.js');
const { planen, skip, D } = require('./helpers/planen.js');
test.after(D.closeAll);

test('793: Etappen schließen nahtlos an', () => {
  assert.deepEqual(C.stopDates('2027-05-01', [{ nights: 2 }, { nights: 3 }]), [
    { nights: 2, checkin: '2027-05-01', checkout: '2027-05-03' }, { nights: 3, checkin: '2027-05-03', checkout: '2027-05-06' }]);
  assert.deepEqual(C.stopDates('', [{ nights: 0 }]), [{ nights: 1, checkin: '', checkout: '' }]);
});

test('793: zwei Städte mit Daten, Links und Viertel je Stopp', { skip }, async () => {
  const p = planen({ plan: { trip: { checkin: '2027-05-01' }, stops: [{ id: 's1', city: 'Lissabon', nights: 2, type: 'party' }, { id: 's2', city: 'Porto Santo', nights: 3 }] } });
  assert.match(p.out('roadtrip'), /Lissabon · 2 Nächte.*Porto Santo · 3 Nächte/);
  const links = [...p.$('out-roadtrip').querySelectorAll('a')].map(a => a.getAttribute('href'));
  assert.equal(links[0], '/app?c=Lissabon&t=party&i=2027-05-01&o=2027-05-03');
  assert.match(links[3], /checkin=2027-05-03&checkout=2027-05-06/);
  p.$('sv-s1').click();
  await D.until(() => p.$('sa-s1-0'), 60000);
  p.$('sa-s1-0').click();
  assert.ok(p.stored().stops[0].area);
  assert.match(p.out('roadtrip'), new RegExp('Viertel: ' + p.stored().stops[0].area));
  p.$('sv-s2').click();
  await D.until(() => /keine vorab geladenen Daten/.test(p.out('roadtrip')));
});

test('794: Zusatznacht pro Person und Budget', () => {
  assert.equal(C.extraNight({ total: 600, nights: 3, people: 4 }).perPerson, 50);
  const r = C.extraNight({ total: 600, nights: 3, daily: 30, people: 3, maxes: [220, 400, 400] });
  assert.equal(r.newTotal, 800);
  assert.equal(Math.round(r.perPerson * 100), 9667);
  assert.deepEqual([r.fits, r.over], [true, [0]]);
  assert.equal(C.extraNight({ total: 600, nights: 3, people: 2, maxes: [300, 350] }).short, 150);
  assert.equal(C.extraNight({ total: 600, people: 2 }), null, 'ohne Nächte und Preis keine Schätzung');
});

test('794: Anzeige folgt den Eingaben', { skip }, () => {
  const p = planen({ plan: { people: [{ id: 'a', name: 'Lena', max: 400 }, { id: 'b', name: 'Tom', max: 400 }], trip: { checkin: '2027-05-01', checkout: '2027-05-04' }, rent: { total: 600 } } });
  assert.match(p.out('nacht'), /100,00.€ pro Person.*800,00.€.*auch wenn alle gleich viel zahlen/s);
  p.type('moreNight', '260');
  assert.match(p.out('nacht'), /Es fehlen 60,00/);
});

test('798: die fairste Bar liegt zwischen beiden, jede nur einmal', () => {
  const a = { lat: 41.38, lon: 2.16 }, b = { lat: 41.40, lon: 2.16 };
  const bar = (name, lat) => ({ cat: 'party', name, lat, lon: 2.16 });
  const found = C.meetBars(a, b, [bar('Nah bei A', 41.381), bar('Mitte', 41.390), bar('Mitte', 41.391), bar('', 41.39), { ...bar('Café', 41.39), cat: 'food' }]);
  assert.deepEqual(found.map(p => p.name), ['Mitte', 'Nah bei A']);
  assert.ok(Math.abs(found[0].a.min - found[0].b.min) <= 1);
  assert.match(C.osmLink(found[0]), /^https:\/\/www\.openstreetmap\.org\/\?mlat=41\.39000&mlon=2\.16000/);
});

test('798: Viertel laden, zwei wählen, Bars sehen', { skip }, async () => {
  const p = planen({ plan: { trip: { city: 'Barcelona' } } });
  p.$('splitLoad').click();
  await D.until(() => p.$('splitA'), 60000);
  const names = [...p.$('splitA').options].map(o => o.value).filter(Boolean);
  p.type('splitA', names[0]);
  p.type('splitB', names[1]);
  assert.equal(p.$('out-treffen').querySelectorAll('li').length, 5);
  assert.match(p.out('treffen'), /Min\. von/);
});

test('799/801: reihum verteilen, vorhandene Zuteilung bleibt', () => {
  assert.deepEqual(C.share(['1', '2', '3', '4'], ['a', 'b'], { 2: 'a', 3: 'weg' }), { 1: 'b', 2: 'a', 3: 'a', 4: 'b' });
  assert.deepEqual(C.share(['1'], []), {});
});

test('799: ein Abend je Nacht, verteilen und speichern', { skip }, () => {
  const p = planen({ plan: { people: [{ id: 'a', name: 'Lena' }, { id: 'b', name: 'Tom' }], trip: { checkin: '2027-05-01', checkout: '2027-05-04' } } });
  assert.equal(p.$('form-kochen').querySelectorAll('li').length, 3);
  p.$('cookShare').click();
  assert.deepEqual(Object.values(p.stored().cook).map(c => c.who), ['a', 'b', 'a']);
  p.type('cd-n0', 'Pasta');
  assert.equal(p.stored().cook.n0.dish, 'Pasta');
  p.type('checkout', '2027-05-03');
  assert.equal(p.$('form-kochen').querySelectorAll('li').length, 2);
});

test('800: Foto-Liste abhaken, gemeinsamer Stand wird vereint', { skip }, () => {
  const p = planen();
  p.tick('ar-meters');
  assert.deepEqual(p.stored().arrive.done, { meters: true });
  assert.match(p.$('out-einzug').parentElement.textContent, /Zählerstände.*Kaution|Kaution.*Zählerstände/s);
  assert.deepEqual(C.merge({ arrive: { done: { meters: true } } }, { arrive: { done: { door: true } } }).arrive.done, { meters: true, door: true });
});

test('801: Aufgaben reihum auf die Personen', { skip }, () => {
  const p = planen({ plan: { people: [{ id: 'a', name: 'Lena' }, { id: 'b', name: 'Tom' }] } });
  p.type('lw-keys', 'b');
  p.$('leaveShare').click();
  const who = p.stored().leave.who;
  assert.equal(Object.keys(who).length, 9);
  assert.equal(who.keys, 'b');
  assert.deepEqual(['a', 'b'].map(id => Object.values(who).filter(x => x === id).length).sort(), [4, 5]);
});

test('802: Orte aus Koordinaten und Kartenlinks', () => {
  const want = { lat: 41.403, lon: 2.174 };
  for (const text of ['41.403, 2.174', 'https://www.openstreetmap.org/?mlat=41.403&mlon=2.174#map=17/1/1', 'https://www.openstreetmap.org/#map=17/41.403/2.174',
    'https://www.google.com/maps/place/X/@41.5,2.3,17z/data=!3d41.403!4d2.174', 'https://maps.google.com/?q=41.403%2C2.174']) assert.deepEqual(C.parsePoint(text), want, text);
  for (const text of ['', 'bei der Kirche', '95, 2', 'https://maps.app.goo.gl/abc']) assert.equal(C.parsePoint(text), null, text);
});

test('802: Tipps erscheinen auf der Skizze und kommen über den Link dazu', { skip }, () => {
  const mine = { id: 'trip1', people: [{ id: 'a', name: 'Lena' }], tips: [{ id: 't1', name: '<b>Bar</b>', by: 'a', place: '41.40, 2.17' }] };
  const shared = { id: 'trip1', people: [{ id: 'a', name: 'Lena' }], tips: [{ id: 't2', name: 'Eisdiele', note: 'Pistazie', place: 'um die Ecke' }] };
  const p = planen({ plan: mine, hash: '#p=' + encodeURIComponent(JSON.stringify(shared)) });
  assert.deepEqual(p.stored().tips.map(t => t.id), ['t1', 't2']);
  assert.equal(p.doc.querySelectorAll('.tipmap circle').length, 1);
  assert.match(p.out('tipps'), /<b>Bar<\/b> \(Lena\).*Eisdiele – Pistazie · Ort nicht erkannt/);
  assert.equal(p.doc.querySelector('#out-tipps b'), null);
});
