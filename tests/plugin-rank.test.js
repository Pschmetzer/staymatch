// Läuft mit: node --test tests/*.test.js
const test = require('node:test');
const assert = require('node:assert/strict');
require('../extension/rank.js');
const R = globalThis.StayMatchRank;

test('Preiswertung ist stetig und fällt über dem Budget', () => {
  let prev = null;
  for (let r = 0.05; r <= 1.5; r += 0.01) {
    const s = R.priceScore(r * 1000, 1000);
    if (prev !== null) assert.ok(Math.abs(s - prev) < 0.1, `Sprung bei ${r.toFixed(2)}`);
    prev = s;
  }
  assert.ok(R.priceScore(1500, 1000) < R.priceScore(1000, 1000));
  assert.equal(R.priceScore(null, 1000), null);
});

test('Sterne: viele Bewertungen schlagen wenige', () => {
  assert.ok(R.ratingScore(4.9, 300) > R.ratingScore(5.0, 3));
  assert.equal(R.ratingScore(null, 0), null);
});

test('Betten unbekannt ist nicht 0', () => {
  assert.equal(R.bedScore({}, 5), null);
  assert.equal(R.bedScore({ beds: 5 }, 5), 1);
});

test('Namensabgleich: Artikel und Akzente egal, mehrere Teil-Viertel = Mittelwert', () => {
  const areas = [
    { name: 'Gràcia', lat: 1, lon: 1, total: 60, min: 50 },
    { name: "la Dreta de l'Eixample", lat: 2, lon: 2, total: 70, min: 60 },
    { name: "la Nova Esquerra de l'Eixample", lat: 3, lon: 3, total: 50, min: 40 },
  ];
  assert.equal(R.areaFor({ locality: 'Vila de Gracia' }, areas).total, 60);
  const e = R.areaFor({ locality: "l'Eixample" }, areas);
  assert.equal(e.total, 60); assert.equal(e.approx, true);
  assert.equal(R.areaFor({ locality: 'Sarrià' }, areas), null);
});

test('Viertel-Zuordnung: nah per Koordinate, sonst per Name', () => {
  const areas = [{ name: 'Gràcia', lat: 41.403, lon: 2.157, total: 70 }];
  assert.equal(R.areaFor({ lat: 41.404, lon: 2.158 }, areas).name, 'Gràcia');
  assert.equal(R.areaFor({ lat: 41.5, lon: 2.3, locality: 'gracia' }, areas).dist, null);
  assert.equal(R.areaFor({ lat: 41.5, lon: 2.3 }, areas), null);
});

// Direkt-Modus: Wünsche und Solo-Texte
test('Direkt-Modus: Wünsche heben passende Unterkünfte, Solo ohne Pro-Kopf', () => {
  const room = { id: 'a', kind: 'Privatzimmer in Wohnung', rating: 4.9, reviewCount: 5, totalPrice: 100, currency: '€', badges: [] };
  const flat = { id: 'b', kind: 'Wohnung', rating: 4.8, reviewCount: 80, totalPrice: 100, currency: '€', badges: ['Gäste-Favorit'] };
  const ctx = { people: 1, nights: 2, budgetPerNight: 120, wishes: ['whole', 'trusted', 'reviews'] };
  const [first, second] = R.rankListings([room, flat], ctx);
  assert.equal(first.id, 'b');
  assert.equal(first.rank.parts.wishes, 1);
  assert.equal(second.rank.parts.wishes, 0);
  assert.ok(second.rank.warn.some(w => w.includes('nur ein Zimmer')));
  assert.ok(!first.rank.why.some(w => w.includes('pro Person')));
  // ohne Wünsche kein Wunsch-Teil
  assert.equal(R.scoreListing(flat, { people: 2, nights: 2 }).parts.wishes, null);
  // unbekannte Wünsche werden ignoriert
  assert.equal(R.wishScore(flat, ['gibtsnicht']).value, null);
});

test('Direkt-Modus: Budget pro Nacht wirkt auch ohne Reisedaten, Hotelzimmer ist keine ganze Unterkunft', () => {
  const cheap = { id: 'c', kind: 'Wohnung', totalPrice: 90, currency: '€', rating: 4.8, reviewCount: 30 };
  const pricey = { id: 'd', kind: 'Wohnung', totalPrice: 300, currency: '€', rating: 4.8, reviewCount: 30 };
  const ctx = { people: 2, budgetPerNight: 120 };
  const a = R.scoreListing(cheap, ctx), b = R.scoreListing(pricey, ctx);
  assert.ok(a.parts.price >= 0.75 && b.parts.price < 0.3);
  assert.ok(a.budgetKnown);
  assert.ok(b.warn.some(w => w.includes('über Budget') && !w.includes('NaN')));
  assert.equal(R.WISHES.whole.check({ kind: 'Hotelzimmer in Lissabon' }), false);
  assert.equal(R.WISHES.whole.check({ kind: 'Zimmer in Hotel' }), false);
  assert.equal(R.WISHES.whole.check({ kind: 'Unterkunft' }), null);
  assert.equal(R.WISHES.whole.check({ kind: 'Loft in Gràcia' }), true);
});

test('Wunsch „ganze Unterkunft“: Schlafzimmer im Titel ist kein Zimmer-Angebot', () => {
  assert.equal(R.WISHES.whole.check({ kind: 'Wohnung', title: '2 Schlafzimmer in Gràcia' }), true);
  assert.equal(R.WISHES.whole.check({ kind: 'Apartment', title: '1 bedroom in Soho' }), true);
  assert.equal(R.WISHES.whole.check({ kind: '', title: 'Zimmer in Berlin' }), false);
});

test('Wunsch „Luxus“: stark/schwach, Zimmer nie, unbekannt bleibt unbekannt', () => {
  const { WISHES, luxuryInfo } = R;
  assert.equal(WISHES.luxury.check({ kind: 'Wohnung', title: 'Penthouse mit Pool' }), true);
  assert.equal(WISHES.luxury.check({ kind: 'Privatzimmer in Bangkok', title: 'Luxus-Zimmer' }), false);
  assert.equal(WISHES.luxury.check({ kind: 'Wohnung', title: 'Gemütliches Studio' }), null);
  assert.equal(WISHES.luxury.check({ kind: 'Zimmer', title: 'Premium-Zimmer, Designer-Möbel' }), null, 'ein schwaches Wort allein reicht nicht');
  assert.equal(luxuryInfo({ kind: 'Wohnung', title: 'Suite mit Sauna' }).state, true, 'zwei schwache Wörter');
  assert.equal(luxuryInfo({ kind: 'Wohnung', title: 'Neu', badges: ['Luxe'] }).state, true);
  assert.ok(luxuryInfo({ title: 'Villa am Meerblick' }).words.includes('Villa'));
  assert.equal(luxuryInfo({ kind: 'Wohnung', title: 'Schöne Wohnung', totalPrice: 500, currency: '€' }, { medianNight: { '€': 100 } }).state, null, 'Preis allein genügt nie');
});

test('Zimmer-Erkennung: Wortgrenzen bei „kamer“ und „dorm“', () => {
  const w = R.WISHES.whole;
  assert.equal(w.check({ kind: 'Appartement met 2 slaapkamers' }), true, '„slaapkamers“ ist kein Privatzimmer');
  assert.equal(w.check({ kind: 'Kamer in Amsterdam' }), false);
  assert.equal(w.check({ kind: 'Dorm bed in Hostel' }), false);
});

// R6-169: Messlatte für die Luxus-Regex. Vor einer Änderung die Zahlen ansehen; wird sie besser, die Grenzen senken.
test('R6-169: Luxus-Korpus, 80 Titel in 8 Sprachen: Fehltreffer-Quote wird nicht schlechter', t => {
  const corpus = require('./fixtures/luxus-titel.js');
  const got = s => (s === true ? 'ja' : s === false ? 'nein' : 'unbekannt');
  const wrong = corpus.map(([lang, kind, title, want]) => ({ lang, title, want, got: got(R.luxuryInfo({ kind, title }).state) })).filter(x => x.got !== x.want);
  const falseLux = wrong.filter(x => x.got === 'ja'), missed = wrong.filter(x => x.want === 'ja'), rooms = wrong.filter(x => x.want === 'nein' && x.got !== 'ja');
  t.diagnostic(`Fehltreffer ${wrong.length}/${corpus.length} (${(wrong.length / corpus.length * 100).toFixed(1)} %): ${falseLux.length}× fälschlich Luxus, ${missed.length}× Luxus übersehen, ${rooms.length}× Zimmer nicht erkannt`);
  assert.equal(corpus.length, 80);
  assert.equal(new Set(corpus.map(c => c[0])).size, 8);
  const list = xs => xs.map(x => `${x.lang}: „${x.title}“ → ${x.got}`).join('\n');
  assert.ok(falseLux.length <= 7, list(falseLux));
  assert.ok(missed.length <= 6, list(missed));
  // 7 seit R6-118 (#172): mit Art zählt der Titel nicht mehr, „Room · Bed in 6-bed dorm“ bleibt unbekannt (vorher 1)
  assert.ok(rooms.length <= 7, list(rooms));
});

test('R6-170: „slaapkamers“ und „dormitorios“ sind weder Privatzimmer noch Schlafsaal', () => {
  const whole = kind => R.WISHES.whole.check({ kind });
  const room = kind => R.luxuryInfo({ kind }).state === false; // PRIVATE_ROOM oder SHARED_ROOM
  for (const kind of ['Appartement met 2 slaapkamers', 'Woning met 3 slaapkamers', 'Appartement, 1 slaapkamer', 'Piso con 3 dormitorios', 'Apartamento de 2 dormitorios', 'Casa con dormitorio principal']) {
    assert.equal(room(kind), false, kind);
    assert.equal(whole(kind), true, kind);
    assert.ok(!R.scoreListing({ kind }, { people: 4, areas: [], wishes: [] }).unsuitable, kind);
  }
  // Gegenprobe: echte Zimmer bleiben erkannt
  for (const kind of ['Kamer in Utrecht', 'Gedeelde kamer in Utrecht', 'Habitación privada en Sevilla', 'Habitación compartida en Sevilla', 'Dorm in Madrid']) {
    assert.equal(room(kind), true, kind);
    assert.equal(whole(kind), false, kind);
  }
});
