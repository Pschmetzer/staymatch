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
