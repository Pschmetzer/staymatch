// Runde 5, Paket „Plugin-Parser und Ranking“ (R5-79 bis R5-112). Nur synthetische Beispieltexte;
// wie Airbnb die Texte wirklich schreibt, ist hier NICHT geprüft.
const test = require('node:test');
const assert = require('node:assert/strict');
require('../extension/parse.js');
const P = globalThis.StayMatchParse;
const R = require('../extension/rank.js') && globalThis.StayMatchRank;

test('R5-79: Währungen R$, MX$, ¥, SEK, lei', () => {
  assert.equal(P.currency('R$ 350'), 'R$');
  assert.equal(P.currency('MX$ 2.400'), 'MX$');
  assert.equal(P.currency('120 SEK'), 'SEK');
  assert.equal(P.currency('450 lei'), 'lei');
  assert.equal(P.currency('¥12.000'), '¥');
  assert.equal(P.num('R$ 1.350'), 1350);
});

test('R5-80: durchgestrichener Preis gewinnt nicht', () => {
  assert.equal(P.priceOf('896 € 702 €').amount, 702);
  assert.equal(P.priceOf('702 € Gesamtpreis, ursprünglich 896 €').amount, 702);
  assert.equal(P.priceOf('120 € pro Nacht').amount, 120);
});

test('R5-81: „Nicht verfügbar“ ist kein Mehrfachangebot', () => {
  assert.equal(P.isMultiUnit('Nicht verfügbar'), false);
  assert.equal(P.isMultiUnit('3 Wohnungen verfügbar'), true);
  assert.equal(P.isMultiUnit('Not available'), false);
});

test('R5-82: Einheiten und Bewertungswort in weiteren Sprachen', () => {
  assert.ok(P.TOTAL_RE.test('€ 640 i alt'));
  assert.ok(P.TOTAL_RE.test('σύνολο 640 €'));
  assert.deepEqual(P.rating('4,8 · 12 avaliações'), { value: 4.8, count: 12 });
  assert.deepEqual(P.rating('4,8 · 12 değerlendirme'), { value: 4.8, count: 12 });
});

test('R5-84: Anzahl mit geschütztem Leerzeichen; Sterne aus aria-label', () => {
  assert.deepEqual(P.rating('4,92 (1 234)'), { value: 4.92, count: 1234 });
  assert.equal(P.ratingFromAria('4,92 von 5 Sternen'), 4.92);
  assert.equal(P.ratingFromAria('Note moyenne de 4,8 sur 5'), 4.8);
});

test('R5-85: „Neu“ ist erkennbar', () => {
  assert.equal(P.isNewLabel('Neu'), true);
  assert.equal(P.isNewLabel('4,9 (3)'), false);
});

test('R5-86/87: Bäder, Betten, mehr Sprachen, Kinderbett zählt nicht', () => {
  assert.equal(P.details(['1 gemeinsames Bad']).baths, 1);
  assert.equal(P.details(['1 Privatbad']).baths, 1);
  assert.equal(P.details(['2 slaapkamers', '3 bedden', '1 badkamer']).bedrooms, 2);
  assert.equal(P.details(['2 slaapkamers', '3 bedden', '1 badkamer']).beds, 3);
  assert.equal(P.details(['2 slaapkamers', '3 bedden', '1 badkamer']).baths, 1);
  assert.equal(P.details(['1 Queensize-Bett']).beds, 1);
  assert.equal(P.detailsExt(['1 Queensize-Bett', '1 Kinderbett']).sleeps, 2);
  assert.equal(P.details(['2 Betten', '1 Kinderbett']).beds, 2);
});

test('R5-86: Zimmer, Betten, Bäder in den weiteren Sprachen, Einzahl und Mehrzahl', () => {
  const rows = [
    ['2 slaapkamers', '3 bedden', '2 badkamers'], ['2 quartos', '3 camas', '2 casas de banho'], ['5 sypialni', '5 łóżek', '5 łazienek'],
    ['2 soveværelser', '3 senge', '2 badeværelser'], ['2 sovrum', '3 sängar', '2 badrum'], ['2 soverom', '3 senger', '2 bad'],
    ['2 makuuhuonetta', '3 vuodetta', '2 kylpyhuonetta'], ['2 υπνοδωμάτια', '3 κρεβάτια', '2 μπάνια'], ['1 υπνοδωμάτιο', '1 κρεβάτι', '1 μπάνιο'],
    ['5 ložnic', '5 postelí', '5 koupelen'], ['1 ložnice', '1 lůžko', '1 koupelna'],
  ];
  for (const r of rows) {
    const d = P.details(r);
    assert.deepEqual([d.bedrooms, d.beds, d.baths], r.map(x => parseInt(x, 10)), r.join(' · '));
  }
});

test('R5-87: Schlafcouch und Matratzen zählen, ein Sofa ersetzt keine Betten', () => {
  for (const x of ['1 Schlafcouch', '1 Ausziehsofa', '1 Bodenmatratze', '1 air mattress']) assert.equal(P.detailsExt([x]).sleeps, 1, x);
  assert.equal(P.detailsExt(['1 Kingsize-Bett', '1 Couch']).sleeps, 3);
  assert.deepEqual(P.detailsExt(['2 Betten', '1 Schlafsofa']), { sleeps: 3 });
  assert.equal(R.bedScore({ beds: 2, ...P.detailsExt(['2 Betten', '1 Schlafsofa']) }, 3), 1);
});

test('R5-88: Viertel auch mit Komma im Titel', () => {
  assert.equal(P.localityFromTitle('Wohnung in Gràcia, Barcelona'), 'Gràcia');
  assert.equal(P.localityFromTitle('Zimmer im Zentrum in Rom'), 'Rom');
});

test('R5-88: polnischer Ortsfall passt zum Grundnamen', () => {
  assert.equal(P.localityFromTitle('Apartament na Kazimierzu'), 'Kazimierzu');
  assert.equal(P.localityFromTitle('Mieszkanie we Wrocławiu'), 'Wrocławiu');
  for (const [title, name] of [['Mieszkanie w Krakowie', 'Kraków'], ['Apartament na Kazimierzu', 'Kazimierz'], ['Pokój w Warszawie', 'Warszawa'], ['Mieszkanie we Wrocławiu', 'Wrocław']]) {
    const a = R.areaFor({ kind: title, locality: P.localityFromTitle(title) }, [{ name, total: 70 }]);
    assert.equal(a?.name, name, title);
  }
  assert.equal(R.areaFor({ kind: 'Flat in Portu', locality: 'Portu' }, [{ name: 'Port', total: 70 }]), null);
});

test('R5-89/90: State rekursiv in beliebigem Block, Base64URL ohne Padding', () => {
  const id = Buffer.from('DemandStayListing:12345').toString('base64').replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_');
  assert.equal(P.decodeId(id), '12345');
  const obj = { a: [{ x: { staysSearch: { results: { searchResults: [1] } } } }] };
  assert.deepEqual(P.findKey(obj, 'staysSearch'), { results: { searchResults: [1] } });
  const els = [{ textContent: '{"other":1}' }, { textContent: JSON.stringify({ deep: { presentation: { staysSearch: { results: { searchResults: [{ propertyId: 'p1', demandStayListing: { id } }] } } } } }) }];
  const doc = { querySelectorAll: sel => (sel.startsWith('script[id^') ? els : []), getElementById: () => null };
  const out = P.fromState(doc);
  assert.equal(out.length, 1); assert.equal(out[0].id, '12345');
});

test('R5-91/92: Suchparameter ohne NaN, Kinder, flexible Daten', () => {
  const sp = P.searchParams('https://www.airbnb.de/s/x/homes?checkin=kaputt&checkout=2026-12-11&adults=2&children=2&infants=1&pets=1');
  assert.equal(sp.nights, null);
  assert.deepEqual([sp.children, sp.infants, sp.pets], [2, 1, 1]);
  assert.equal(sp.guests, 4); // Kinder brauchen ein Bett, Babys nicht
  assert.equal(P.searchParams('https://www.airbnb.de/s/x/homes?children=2').guests, null);
  assert.equal(P.searchParams('https://www.airbnb.de/s/x/homes?monthly_length=3&monthly_start_date=2026-12-01').flexible, true);
  assert.equal(P.searchParams('https://www.airbnb.de/s/x/homes?date_picker_type=flexible_dates').flexible, true);
});

test('R5-95: Badge-Art aus loggingContext, sonst fremdsprachiger Text', () => {
  assert.equal(P.normBadge({ text: 'Coup de cœur voyageurs' }), 'Gäste-Favorit');
  assert.equal(P.normBadge({ text: 'Preferito dagli ospiti' }), 'Gäste-Favorit');
  assert.equal(P.normBadge({ text: 'irgendwas', loggingContext: { badgeType: 'GUEST_FAVORITE' } }), 'Gäste-Favorit');
  assert.equal(P.normBadge({ text: 'x', loggingContext: { badgeType: 'SUPERHOST' } }), 'Superhost');
  assert.equal(P.normBadge({ text: 'Neu' }), 'Neu');
});

test('R5-96: Ruhezeit und Betrugs-Regex', () => {
  assert.deepEqual(P.houseRules('Ruhezeiten 22:00 bis 08:00').quietHours, { from: 22, to: 8 });
  assert.equal(P.houseRules('Quiet hours 22:00 to 08:00').quietHours.to, 8);
  assert.deepEqual(P.scamSignals('Das Signal vom Bahnhof ist gut, Telefon auf dem Tisch.'), []);
  // R8: Messenger allein nur Info, stark erst mit Zahlungswörtern
  assert.deepEqual(P.scamSignals('Schreib mir per Signal oder WhatsApp.'), []);
  assert.equal(P.scamInfos('Schreib mir per Signal oder WhatsApp.').length, 1);
  assert.equal(P.scamSignals('Bezahlung per WhatsApp, Anzahlung vorab.').length >= 1, true);
  assert.deepEqual(P.scamInfos('Bezahlung per WhatsApp, Anzahlung vorab.'), []);
});

test('R5-97: nur https-Bilder', () => {
  const doc = {
    querySelectorAll: s => (s === '[data-testid="card-container"]' ? [{
      querySelector: q => (q === 'img' ? { src: 'data:image/gif;base64,AAAA' } : q === 'a[href*="/rooms/"]' ? { getAttribute: () => '/rooms/9' } : null),
      querySelectorAll: () => [], innerText: 'Wohnung\n100 € pro Nacht',
    }] : []),
    getElementById: () => null,
  };
  assert.equal(P.fromCards(doc)[0].image, null);
});

test('R5-98: fehlender DOM-Preis → State-Preis als veraltet markiert', () => {
  const id = Buffer.from('DemandStayListing:7').toString('base64');
  const state = { textContent: JSON.stringify({ x: { staysSearch: { results: { searchResults: [{ propertyId: '7', demandStayListing: { id }, structuredDisplayPrice: { primaryLine: { accessibilityLabel: '500 € Gesamtpreis' } } }] } } } }) };
  const card = { querySelector: q => (q === 'a[href*="/rooms/"]' ? { getAttribute: () => '/rooms/7' } : null), querySelectorAll: () => [], innerText: 'Wohnung\nNeu' };
  const doc = { querySelectorAll: s => (s.startsWith('script') ? [state] : s === '[data-testid="card-container"]' ? [card] : []), getElementById: () => null };
  const l = P.parseSearch(doc)[0];
  assert.equal(l.totalPrice, 500); assert.equal(l.priceStale, true); assert.equal(l.isNew, true);
});

test('R5-92: Monatspreis wird erkannt und nicht als Nachtpreis gewertet', () => {
  for (const x of ['1.500 € monatlich', '€1,500 per month', '1 500 € par mois', '1.500 € / Monat']) {
    assert.equal(P.priceFields(x, P.priceOf(x), null).monthly, true, x);
  }
  for (const x of ['120 € pro Nacht', '900 € insgesamt · Monatsrabatt', '$900 total · monthly discount']) assert.equal(P.priceFields(x, P.priceOf(x), null).monthly, undefined, x);
  assert.equal(P.searchParams('https://www.airbnb.de/s/x/homes?date_picker_type=monthly_stay').flexible, true);
  const r = R.scoreListing({ id: 'm', totalPrice: 1500, currency: '€', isTotal: false, monthly: true, badges: [] }, { people: 2, nights: 30, budget: 800 });
  assert.equal(r.parts.price, null); assert.equal(r.stay, null);
  assert.ok(r.warn.some(w => /pro Monat: Preis nicht bewertet/.test(w)), r.warn.join('|'));
});

test('R5-93: Höchstpreis und „ganze Unterkunft“ aus den Filtern der Suche', () => {
  const f = P.searchFilters('https://www.airbnb.de/s/x/homes?price_max=120&room_types%5B%5D=Entire%20home%2Fapt');
  assert.deepEqual(f, { priceMax: 120, wholeOnly: true });
  assert.deepEqual(P.searchFilters('https://www.airbnb.de/s/x/homes?price_max=abc&room_types[]=Entire+home/apt&room_types[]=Private+room'), { priceMax: null, wholeOnly: false });
  assert.equal(R.WISHES.whole.check({ kind: 'Loft' }, { wholeOnly: true }), true);
  assert.equal(R.WISHES.whole.check({ kind: 'Privatzimmer in Rom' }, { wholeOnly: true }), false);
});

test('R5-94: Karte verschieben oder Blättern ändert den Sammlungs-Schlüssel nicht', () => {
  require('../extension/pool.js');
  const POOL = globalThis.StayMatchPool;
  const base = 'https://www.airbnb.de/s/x/homes?adults=2';
  for (const k of [...POOL.MAP_PARAMS, 'cursor', 'items_offset', 'page']) assert.equal(POOL.poolKey(`${base}&${k}=1`), POOL.poolKey(base), k);
  assert.notEqual(POOL.poolKey(`${base}&price_max=90`), POOL.poolKey(base));
});

// ---- Ranking ----
const L = (o = {}) => ({ id: 'a', rating: 4.8, reviewCount: 100, totalPrice: 600, currency: '€', isTotal: true, beds: 4, badges: [], ...o });

test('R5-100: Budget in €, Preis in £: Preisteil ausgesetzt', () => {
  const r = R.scoreListing(L({ currency: '£' }), { people: 2, nights: 4, budget: 800, budgetCurrency: '€' });
  assert.equal(r.parts.price, null);
  assert.ok(r.warn.some(w => /Budget in €/.test(w)));
  assert.notEqual(R.scoreListing(L(), { people: 2, nights: 4, budget: 800, budgetCurrency: '€' }).parts.price, null);
});

test('R5-101: Airbnb-Gästezahl hat Vorrang und meldet Abweichung', () => {
  const r = R.scoreListing(L({ beds: 2 }), { people: 2, adults: 4, nights: 4, budget: 800 });
  assert.equal(r.people, 4); assert.ok(r.warn.some(w => /Airbnb zeigt 4 Gäste/.test(w)));
});

test('R5-83: Preis ohne Einheitswort, der zu Nächte × Median passt, gilt als Gesamtpreis', () => {
  const base = [1, 2, 3, 4].map(i => L({ id: 'k' + i, totalPrice: 100, isTotal: false, priceWord: true }));
  const odd = L({ id: 'x', totalPrice: 400, isTotal: false, priceWord: false });
  const ranked = R.rankListings([...base, odd], { people: 2, nights: 4, budget: 600 });
  const x = ranked.find(l => l.id === 'x');
  assert.equal(x.isTotal, true); assert.equal(x.unitGuessed, true);
  assert.equal(x.rank.stay, 400);
  // bekannte Einheit bleibt unangetastet
  const known = R.rankListings([...base, { ...odd, priceWord: true }], { people: 2, nights: 4, budget: 600 }).find(l => l.id === 'x');
  assert.equal(known.isTotal, false);
});

test('R5-110: Preis unter 20 % des Medians ist unplausibel und nicht bewertet', () => {
  const base = [1, 2, 3, 4].map(i => L({ id: 'k' + i, totalPrice: 500 }));
  const x = R.rankListings([...base, L({ id: 'x', totalPrice: 30 })], { people: 2, nights: 4, budget: 800 }).find(l => l.id === 'x');
  assert.equal(x.priceImplausible, true); assert.equal(x.rank.parts.price, null);
});

test('R5-85: „neu“ und „nicht gelesen“ werden unterschieden', () => {
  const n = R.scoreListing(L({ rating: null, reviewCount: null, isNew: true }), { people: 2 });
  const u = R.scoreListing(L({ rating: null, reviewCount: null }), { people: 2 });
  assert.ok(n.warn.includes('neu, noch keine Bewertungen'));
  assert.ok(u.warn.includes('Bewertung nicht gelesen'));
});

test('R5-106: Paar mit einem Bett ist ok; Singular', () => {
  assert.equal(R.bedScore({ beds: 1 }, 2), 1);
  assert.equal(R.bedScore({ beds: 1 }, 3), 0.25);
  const r = R.scoreListing(L({ beds: 1 }), { people: 3, nights: 4 });
  assert.ok(r.warn.some(w => /1 Bett für 3/.test(w)), r.warn.join('|'));
});

test('R5-107: Favorit zählt nicht doppelt', () => {
  const a = R.scoreListing(L({ badges: ['Gäste-Favorit'] }), { people: 2 }).score;
  assert.equal(a, R.scoreListing(L(), { people: 2 }).score);
});

test('R5-108: „Entire rental unit“ zählt als ganze Unterkunft', () => {
  for (const k of ['Entire rental unit', 'Logement entier', 'Intero appartamento']) assert.equal(R.WISHES.whole.check({ kind: k }), true, k);
});

test('R5-99: Befunde der Unterkunftsseite fließen ins Ranking der Suche', () => {
  const known = new Map([['a', { scamSignals: ['Kontakt außerhalb der Plattform (Messenger) erwähnt'] }]]);
  const r = R.scoreListing(L(), { people: 2, known });
  assert.ok(r.warn.some(w => /Messenger/.test(w)));
});

test('R5-102: buildTaste rechnet je Währung', () => {
  const t = R.buildTaste([{ vote: 1, pricePerNight: 100, currency: '€' }, { vote: 1, pricePerNight: 900, currency: 'kr' }]);
  assert.equal(t.avgPricePerNightByCurrency['€'], 100); assert.equal(t.avgPricePerNightByCurrency.kr, 900);
});

test('R5-103: gleiches Datum in anderer Stadt ist nicht die Reise', () => {
  const trip = { city: 'Barcelona', checkin: '2026-05-01', areas: [{ name: 'Gràcia', lat: 41.4, lon: 2.16 }] };
  const fits = (o) => R.tripFits(trip, { checkin: '2026-05-01', listings: [], pathname: '/s/homes', ...o });
  // mit Koordinaten entscheidet die Lage, nicht die Schreibweise in der Adresse
  assert.equal(fits({ listings: [{ lat: 48.86, lon: 2.35 }] }), false);
  assert.equal(fits({ listings: [{ lat: 41.401, lon: 2.161 }], checkin: '2026-07-01' }), true);
  assert.equal(fits({ listings: [{ lat: 41.36, lon: 2.11 }] }), true); // gleiche Stadt, außerhalb der Viertel, gleiches Datum
  assert.equal(fits({ listings: [{ lat: 41.36, lon: 2.11 }], checkin: '2026-07-01' }), false);
  // ohne Koordinaten: Datum und Stadt
  assert.equal(fits({ pathname: '/s/Barcelona--Spanien/homes' }), true);
  assert.equal(fits({ pathname: '/s/Gr%C3%A0cia--Barcelona/homes' }), true);
  assert.equal(fits({ pathname: '/s/Paris/homes' }), false);
  assert.equal(fits({ pathname: '/s/Barcelona/homes', checkin: null }), false);
  assert.equal(fits({ pathname: '/wishlists/1' }), true); // Stadt unbekannt: Datum zählt wie bisher
  assert.equal(R.tripFits({ city: 'Lissabon', checkin: '2026-05-01' }, { checkin: '2026-05-01', pathname: '/s/Lisbon--Portugal/homes' }), true);
});

test('R5-104: Noten werden an der Streuung der Seite gemessen', () => {
  const page = [4.7, 4.8, 4.85, 4.9, 4.95].map((rating, i) => L({ id: 'n' + i, rating, reviewCount: 200 }));
  const part = (list, id) => R.rankListings(list, { people: 2 }).find(l => l.id === id).rank.parts.rating;
  const gap = list => part(list, 'n4') - part(list, 'n0');
  const fixedGap = R.ratingScore(4.95, 200, 4.85) - R.ratingScore(4.7, 200, 4.85);
  assert.ok(gap(page) > fixedGap * 1.5, `${gap(page)} vs ${fixedGap}`);
  // fast gleiche Noten bleiben fast gleich
  const flat = [4.9, 4.9, 4.9, 4.9, 4.91].map((rating, i) => L({ id: 'n' + i, rating, reviewCount: 200 }));
  assert.ok(gap(flat) < 0.05, String(gap(flat)));
  // unter 5 Noten: feste Skala
  assert.equal(part(page.slice(0, 4), 'n0'), R.ratingScore(4.7, 200, 4.6));
});

test('R7-130: Preiszeilen aus Betrag × Währung × Reihenfolge × Trennzeichen ergeben den Sollwert', () => {
  // fester Startwert: ein Fehlschlag lässt sich wiederholen
  let seed = 130; const rnd = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
  const amounts = [7, 99, 702, 1000, 1234, 9999, 12500, 123456, 1234567];
  for (let i = 0; i < 20; i++) amounts.push(1 + Math.floor(rnd() * 10 ** (1 + Math.floor(rnd() * 6))));
  const group = (n, sep) => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, sep);
  const indian = n => { const s = String(n); return s.length <= 3 ? s : s.slice(0, -3).replace(/\B(?=(\d{2})+(?!\d))/g, ',') + ',' + s.slice(-3); };
  // [Schreibweise der ganzen Zahl, Dezimalzeichen]
  const styles = [
    [n => String(n), ','], [n => String(n), '.'],
    [n => group(n, '.'), ','], [n => group(n, ','), '.'], [indian, '.'],
    ...[' ', '\u00a0', '\u202f', '\u2009', '\u2019', "'"].flatMap(sep => [[n => group(n, sep), ','], [n => group(n, sep), '.']]),
  ];
  const currencies = ['€', '$', 'US$', 'CA$', 'R$', 'MX$', '£', '¥', '₹', 'CHF', 'zł', 'Kč', 'Ft', 'SEK', 'lei', 'kr'];
  const orders = [(a, c, gap) => a + gap + c, (a, c, gap) => c + gap + a];
  const wraps = [x => x, x => `${x} pro Nacht`, x => `${x} Gesamtpreis`, x => `4 Nächte: ${x}`];
  const bad = [];
  let count = 0;
  for (const amount of amounts) for (const cur of currencies) for (const order of orders) for (const [fmt, dec] of styles) {
    const cents = rnd() < 0.3 ? 1 + Math.floor(rnd() * 99) : null;
    const want = cents == null ? amount : Number(`${amount}.${String(cents).padStart(2, '0')}`);
    const text = fmt(amount) + (cents == null ? '' : dec + String(cents).padStart(2, '0'));
    const line = wraps[count % wraps.length](order(text, cur, ['', ' ', '\u00a0', '\u202f'][Math.floor(rnd() * 4)]));
    const got = P.priceOf(line);
    count++;
    if (got.amount !== want || got.currency !== cur) bad.push(`${JSON.stringify(line)} → ${got.amount} ${got.currency}, erwartet ${want} ${cur}`);
  }
  assert.ok(count > 10000, String(count));
  assert.deepEqual(bad.slice(0, 10), [], `${bad.length} von ${count} falsch`);
});
