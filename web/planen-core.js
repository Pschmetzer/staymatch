// StayMatch – Reiseplaner: reine Rechnung (planen.html), ohne DOM und ohne Netz. Anzeige in planen.js.
(function (root) {
  'use strict';
  const num = v => { const n = Number(v); return Number.isFinite(n) && n > 0 ? n : 0; };
  const sum = a => a.reduce((s, x) => s + x, 0);

  // Betrag in Cent nach Gewichten aufteilen; die Summe stimmt immer genau (Rest an die größten Bruchteile).
  function splitCents(total, weights) {
    const all = sum(weights);
    const w = all > 0 ? weights : weights.map(() => 1), W = all > 0 ? all : weights.length;
    const exact = w.map(x => total * x / W), out = exact.map(Math.floor);
    let rest = total - sum(out);
    exact.map((x, i) => [x - out[i], i]).sort((a, b) => b[0] - a[0] || a[1] - b[1]).forEach(([, i]) => { if (rest > 0) { out[i]++; rest--; } });
    return out;
  }

  // Nach Zimmergröße: ein Anteil der Miete (Küche, Bad, Wohnzimmer) zählt für alle gleich, der Rest nach m².
  function rentBySize(total, rooms, commonShare) {
    const cents = Math.round(num(total) * 100), c = Math.min(Math.max(Number(commonShare) || 0, 0), 1);
    if (!rooms.length) return [];
    const heads = rooms.map(r => Math.max(1, Math.round(num(r.people)) || 1)), H = sum(heads);
    const sizes = rooms.map(r => num(r.size)), S = sum(sizes);
    const weights = rooms.map((r, i) => c * heads[i] / H + (1 - c) * (S ? sizes[i] / S : heads[i] / H));
    return splitCents(cents, weights).map(x => x / 100);
  }

  // Zimmer-Auktion: values[i][r] = was Person i Zimmer r wert ist. Ergebnis: Zuteilung mit größtem Gesamtwert und Preise,
  // bei denen niemand lieber ein anderes Zimmer zu dessen Preis hätte (neidfrei). Höchstens 10 Personen (Bitmasken).
  function rentAuction(total, values) {
    const n = values.length;
    if (!n || n > 10 || values.some(v => v.length !== n)) return null;
    const v = values.map(row => row.map(x => Math.round(num(x) * 100)));
    const best = new Array(1 << n).fill(-1), pick = new Array(1 << n);
    best[0] = 0;
    for (let m = 0; m < (1 << n); m++) {
      let i = 0;
      for (let b = m; b; b &= b - 1) i++;
      if (i === n) continue;
      for (let r = 0; r < n; r++) {
        if (m & (1 << r)) continue;
        const next = m | (1 << r), val = best[m] + v[i][r];
        if (val > best[next]) { best[next] = val; pick[next] = r; }
      }
    }
    const room = new Array(n);
    for (let m = (1 << n) - 1, i = n - 1; i >= 0; i--) { room[i] = pick[m]; m &= ~(1 << pick[m]); }
    // Neidfrei heißt: p[eigen] − p[r] ≤ v[i][eigen] − v[i][r]. Das sind kürzeste Wege (Bellman-Ford); der Mittelwert
    // über alle Startzimmer liegt in der Mitte des erlaubten Bereichs.
    const prices = new Array(n).fill(0);
    for (let start = 0; start < n; start++) {
      const d = new Array(n).fill(Infinity);
      d[start] = 0;
      for (let pass = 0; pass < n; pass++) for (let i = 0; i < n; i++) {
        const own = room[i];
        for (let r = 0; r < n; r++) if (r !== own && d[r] + v[i][own] - v[i][r] < d[own]) d[own] = d[r] + v[i][own] - v[i][r];
      }
      const shift = (Math.round(num(total) * 100) - sum(d)) / n;
      for (let r = 0; r < n; r++) prices[r] += (d[r] + shift) / n;
    }
    const cents = prices.map(Math.floor);
    let rest = Math.round(num(total) * 100) - sum(cents);
    for (let r = 0; rest > 0; r = (r + 1) % n, rest--) cents[r]++;
    return { room, price: cents.map(x => x / 100) };
  }

  // Wer schläft wo: Strafpunkte je Paar im selben Zimmer. people[i] = { snore, light, early, late, partner: Index oder -1 }.
  const SNORE_LIGHT = 10, SNORE = 4, RHYTHM = 5, APART = 20, WITH_COUPLE = 6;
  function pairCost(people, i, j) {
    const a = people[i], b = people[j];
    if (a.partner === j || b.partner === i) return 0; // Paare haben sich ausgesucht
    let c = 0;
    if ((a.snore && b.light) || (b.snore && a.light)) c += SNORE_LIGHT;
    else if (a.snore !== b.snore) c += SNORE;
    if ((a.early && b.late) || (b.early && a.late)) c += RHYTHM;
    if (a.partner >= 0 || b.partner >= 0) c += WITH_COUPLE;
    return c;
  }
  // Zimmer je Person mit den wenigsten Strafpunkten (Suche mit Abschneiden; nach LIMIT Schritten gilt das beste bisherige).
  function assignRooms(people, beds) {
    const n = people.length, free = beds.map(b => Math.max(1, Math.round(num(b)) || 1));
    if (!n || sum(free) < n) return null;
    const paired = (i, j) => people[i].partner === j || people[j].partner === i;
    // Paare direkt nacheinander setzen, damit früh feststeht, ob sie zusammen liegen
    const order = [];
    people.forEach((p, i) => { if (!order.includes(i)) { order.push(i); people.forEach((q, j) => { if (j !== i && paired(i, j) && !order.includes(j)) order.push(j); }); } });
    const room = new Array(n).fill(-1);
    let best = null, bestCost = Infinity, steps = 0;
    const LIMIT = 200000;
    const walk = (k, cost) => {
      if (cost >= bestCost || (best && ++steps > LIMIT)) return;
      if (k === n) { best = room.slice(); bestCost = cost; return; }
      const i = order[k], tried = new Set();
      for (let r = 0; r < free.length; r++) {
        if (!free[r]) continue;
        const mates = order.slice(0, k).filter(j => room[j] === r);
        if (!mates.length) { if (tried.has(free[r])) continue; tried.add(free[r]); } // gleich große leere Zimmer sind gleichwertig
        let add = mates.reduce((s, j) => s + pairCost(people, i, j), 0);
        add += order.slice(0, k).filter(j => room[j] !== r && paired(i, j)).length * APART;
        room[i] = r; free[r]--;
        walk(k + 1, cost + add);
        room[i] = -1; free[r]++;
      }
    };
    walk(0, 0);
    return { room: best, cost: bestCost };
  }
  // Was an der Zuteilung nicht aufgeht, als Liste [art, i, j]
  function conflicts(people, room) {
    const out = [];
    for (let i = 0; i < people.length; i++) for (let j = i + 1; j < people.length; j++) {
      const a = people[i], b = people[j], pair = a.partner === j || b.partner === i;
      if (pair) { if (room[i] !== room[j]) out.push(['apart', i, j]); continue; }
      if (room[i] !== room[j]) continue;
      if (a.snore !== b.snore || (a.snore && (a.light || b.light))) out.push(['snore', i, j]);
      if ((a.early && b.late) || (b.early && a.late)) out.push(['rhythm', i, j]);
      if (a.partner >= 0 || b.partner >= 0) out.push(['couple', i, j]);
    }
    return out;
  }

  // Gemeinsame Kosten in Cent. costs[i] = { amount, payer: Index, for: [Index …] }. Ohne Beteiligte zählt die Ausgabe nicht.
  function nets(n, cost) {
    const net = new Array(n).fill(0), cents = Math.round(num(cost.amount) * 100), who = cost.for.filter(i => i >= 0 && i < n);
    if (!cents || !who.length || !(cost.payer >= 0 && cost.payer < n)) return net;
    splitCents(cents, who.map(() => 1)).forEach((x, k) => { net[who[k]] -= x; });
    net[cost.payer] += cents;
    return net;
  }
  const balances = (n, costs) => costs.reduce((b, c) => nets(n, c).map((x, i) => x + b[i]), new Array(n).fill(0));
  // Wenige Überweisungen: jeweils größter Schuldner an größten Gläubiger (höchstens n − 1)
  function settle(balance) {
    const b = balance.slice(), out = [];
    for (let guard = 0; guard < b.length; guard++) {
      const from = b.indexOf(Math.min(...b)), to = b.indexOf(Math.max(...b));
      const amount = Math.min(-b[from], b[to]);
      if (!(amount > 0)) break;
      out.push({ from, to, amount });
      b[from] += amount; b[to] -= amount;
    }
    return out;
  }
  // CSV mit den Spalten des Splitwise-Exports (je Person ihr Saldo aus der Ausgabe). Zellen gegen Formeln in Tabellen entschärft.
  function csvCell(v) {
    let s = String(v ?? '');
    if (/^[=+\-@\t\r]/.test(s) && !/^-?\d+(\.\d+)?$/.test(s)) s = `'${s}`;
    return /[",;\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  }
  function splitwiseCsv(names, costs, date) {
    const rows = [['Date', 'Description', 'Category', 'Cost', 'Currency', ...names]];
    for (const c of costs) {
      const net = nets(names.length, c);
      if (net.some(x => x)) rows.push([date, c.what || 'StayMatch', 'General', (Math.round(num(c.amount) * 100) / 100).toFixed(2), 'EUR', ...net.map(x => (x / 100).toFixed(2))]);
    }
    return rows.map(r => r.map(csvCell).join(',')).join('\r\n') + '\r\n';
  }

  // Budget je Person (Höchstbetrag für die Unterkunft, ganze Reise). equal: alle zahlen gleich viel; capped: so teuer wie alle zusammen können.
  const budgets = maxes => maxes.length && maxes.every(m => num(m) > 0) ? { equal: Math.min(...maxes.map(num)) * maxes.length, capped: sum(maxes.map(num)) } : null;
  // Preis aufteilen: möglichst gleich, aber niemand über seinem Höchstbetrag. null, wenn es zusammen nicht reicht.
  function fairShares(price, maxes) {
    const max = maxes.map(m => Math.round(num(m) * 100)), share = new Array(max.length).fill(0);
    let rest = Math.round(num(price) * 100);
    if (!max.length || rest > sum(max)) return null;
    const open = max.map((m, i) => i).sort((a, b) => max[a] - max[b] || a - b);
    open.forEach((i, k) => { share[i] = Math.min(max[i], Math.ceil(rest / (open.length - k))); rest -= share[i]; });
    return share.map(x => x / 100);
  }
  const DATE = /^\d{4}-\d\d-\d\d$/;
  const isDate = d => DATE.test(d) && !Number.isNaN(Date.parse(d)) && new Date(d + 'T00:00:00Z').toISOString().slice(0, 10) === d;
  const addDays = (d, n) => new Date(Date.parse(d + 'T00:00:00Z') + n * 864e5).toISOString().slice(0, 10);
  const nightsBetween = (a, b) => isDate(a) && isDate(b) && b > a ? Math.round((Date.parse(b) - Date.parse(a)) / 864e5) : 0;
  // Airbnb-Suche für Stadt, Zeitraum, Gäste und Höchstpreis je Nacht (nur ein Link, nichts wird abgerufen)
  function airbnbSearch({ lang, city, checkin, checkout, adults, total }) {
    const q = new URLSearchParams(), nights = nightsBetween(checkin, checkout);
    if (nights) { q.set('checkin', checkin); q.set('checkout', checkout); }
    if (adults) q.set('adults', adults);
    if (nights && num(total)) { q.set('price_max', Math.floor(num(total) / nights)); q.set('currency', 'EUR'); }
    return `https://www.airbnb.${lang === 'en' ? 'com' : 'de'}/s/${encodeURIComponent(city || '')}/homes?${q}`;
  }

  // Grobe Stadtkoordinaten (für Luftlinien): Name|englisch|Breite|Länge|z = Reiseziel, m = am Meer
  const CITIES = `Amsterdam||52.37|4.89|z
Antwerpen|Antwerp|51.22|4.40|z
Athen|Athens|37.98|23.73|zm
Barcelona||41.38|2.18|zm
Basel||47.56|7.59|
Belgrad|Belgrade|44.82|20.46|z
Berlin||52.52|13.40|z
Bern||46.95|7.45|
Bologna||44.49|11.34|z
Bordeaux||44.84|-0.58|
Bremen||53.08|8.80|
Brüssel|Brussels|50.85|4.35|z
Budapest||47.50|19.04|z
Bukarest|Bucharest|44.43|26.10|
Dresden||51.05|13.74|
Dublin||53.35|-6.26|z
Düsseldorf||51.23|6.77|
Edinburgh||55.95|-3.19|z
Florenz|Florence|43.77|11.26|z
Frankfurt||50.11|8.68|
Genf|Geneva|46.20|6.14|
Graz||47.07|15.44|
Hamburg||53.55|9.99|z
Hannover|Hanover|52.37|9.73|
Helsinki||60.17|24.94|z
Innsbruck||47.27|11.39|
Istanbul||41.01|28.98|zm
Kopenhagen|Copenhagen|55.68|12.57|z
Köln|Cologne|50.94|6.96|z
Krakau|Krakow|50.06|19.94|z
Leipzig||51.34|12.37|
Linz||48.31|14.29|
Lissabon|Lisbon|38.71|-9.14|zm
Ljubljana||46.05|14.51|z
London||51.51|-0.13|z
Lyon||45.76|4.84|
Madrid||40.42|-3.70|z
Mailand|Milan|45.46|9.19|z
Málaga|Malaga|36.72|-4.42|zm
Manchester||53.48|-2.24|
Marseille||43.30|5.37|zm
München|Munich|48.14|11.58|z
Münster|Muenster|51.96|7.63|
Neapel|Naples|40.85|14.27|zm
Nizza|Nice|43.70|7.27|zm
Nürnberg|Nuremberg|49.45|11.08|
Oslo||59.91|10.75|z
Palma|Palma de Mallorca|39.57|2.65|zm
Paris||48.86|2.35|z
Porto||41.15|-8.61|zm
Prag|Prague|50.09|14.42|z
Riga||56.95|24.11|z
Rom|Rome|41.89|12.48|z
Salzburg||47.80|13.05|z
Sevilla|Seville|37.39|-5.99|z
Sofia||42.70|23.32|z
Split||43.51|16.44|zm
Stockholm||59.33|18.07|z
Straßburg|Strasbourg|48.57|7.75|
Stuttgart||48.78|9.18|
Tallinn||59.44|24.75|z
Valencia||39.47|-0.38|zm
Venedig|Venice|45.44|12.32|zm
Vilnius||54.69|25.28|z
Warschau|Warsaw|52.23|21.01|z
Wien|Vienna|48.21|16.37|z
Zagreb||45.81|15.98|z
Zürich|Zurich|47.37|8.54|z`.split('\n').map(l => { const [name, alias, lat, lon, f] = l.split('|'); return { name, alias, lat: +lat, lon: +lon, dest: f.includes('z'), coast: f.includes('m') }; });
  const fold = s => String(s || '').trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/ß/g, 'ss').replace(/ue/g, 'u').replace(/oe/g, 'o').replace(/ae/g, 'a');
  const findCity = q => { const f = fold(q); return f ? CITIES.find(c => fold(c.name) === f || (c.alias && fold(c.alias) === f)) || null : null; };
  function km(a, b) {
    const r = x => x * Math.PI / 180, h = Math.sin(r(b.lat - a.lat) / 2) ** 2 + Math.cos(r(a.lat)) * Math.cos(r(b.lat)) * Math.sin(r(b.lon - a.lon) / 2) ** 2;
    return 12742 * Math.asin(Math.sqrt(h));
  }
  // Schätzung je Richtung aus der Luftlinie: bis 600 km Bahn (Umweg 25 %, 90 km/h), sonst Flug (750 km/h plus 3 h Drumherum). CO₂ hin und zurück in kg.
  function leg(from, to) {
    const d = km(from, to);
    if (d < 15) return { km: 0, mode: 'home', hours: 0, co2: 0 };
    const mode = d <= 600 ? 'train' : 'flight';
    return { km: Math.round(d), mode, hours: mode === 'train' ? d * 1.25 / 90 + 0.5 : d / 750 + 3, co2: Math.round(2 * d * (mode === 'train' ? 1.25 * 0.035 : 0.2)) };
  }
  // Ziele nach Fairness: zuerst die längste Anreise klein, dann die Summe
  function meetingPoints(homes, count = 5) {
    if (!homes.length) return [];
    return CITIES.filter(c => c.dest).map(city => {
      const legs = homes.map(h => leg(h, city));
      return { city, legs, worst: Math.max(...legs.map(l => l.hours)), total: sum(legs.map(l => l.hours)), co2: sum(legs.map(l => l.co2)) };
    }).sort((a, b) => Math.round(a.worst * 2) - Math.round(b.worst * 2) || a.total - b.total || a.city.name.localeCompare(b.city.name)).slice(0, count);
  }

  // Termin-Umfrage: people[i] = [[von, bis], …] (bis = späteste Abreise). Je Starttag zählt, wer alle Nächte Zeit hat.
  // Reihenfolge: meiste Personen, dann eingetragener Preis, dann wenige Fr/Sa-Nächte (meist teurer), dann früh.
  function dateWindows(people, nights, prices = {}, count = 6) {
    const n = Math.min(Math.max(Math.round(num(nights)) || 0, 0), 30);
    const ranges = people.map(r => r.filter(([a, b]) => isDate(a) && isDate(b) && b > a));
    const starts = new Set();
    if (n) for (const r of ranges) for (const [a, b] of r) for (let d = a, k = 0; k < 370 && addDays(d, n) <= b; d = addDays(d, 1), k++) starts.add(d);
    const all = [...starts].map(start => {
      const end = addDays(start, n);
      const who = ranges.map((r, i) => (r.some(([a, b]) => a <= start && b >= end) ? i : -1)).filter(i => i >= 0);
      let weekend = 0;
      for (let k = 0; k < n; k++) { const day = new Date(addDays(start, k) + 'T12:00:00Z').getUTCDay(); if (day === 5 || day === 6) weekend++; }
      return { start, end, who, weekend, price: num(prices[start]) };
    }).sort((x, y) => y.who.length - x.who.length || (x.price || Infinity) - (y.price || Infinity) || x.weekend - y.weekend || x.start.localeCompare(y.start));
    // Fast gleiche Zeiträume mit denselben Personen nur einmal zeigen
    const out = [];
    for (const w of all) {
      if (out.length >= count) break;
      if (w.price || !out.some(o => o.who.join() === w.who.join() && w.start < o.end && o.start < w.end)) out.push(w);
    }
    return out;
  }

  // Kalender zur Umfrage: je Monat mit mindestens einer freien Nacht die Tage und wer in dieser Nacht kann (Anreisetag zählt, Abreisetag nicht).
  // lead = leere Felder vor dem 1. (Woche ab Montag).
  function calendar(people, maxMonths = 6) {
    const free = new Map();
    people.forEach((ranges, i) => {
      for (const [a, b] of ranges) if (nightsBetween(a, b)) for (let d = a, k = 0; k < 370 && d < b; d = addDays(d, 1), k++) (free.get(d) || free.set(d, new Set()).get(d)).add(i);
    });
    return [...new Set([...free.keys()].map(d => d.slice(0, 7)))].sort().slice(0, maxMonths).map(month => {
      const first = new Date(month + '-01T12:00:00Z'), length = new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + 1, 0)).getUTCDate();
      return { month, lead: (first.getUTCDay() + 6) % 7, days: Array.from({ length }, (_, k) => {
        const date = `${month}-${String(k + 1).padStart(2, '0')}`;
        return { date, who: [...(free.get(date) || [])].sort((x, y) => x - y) };
      }) };
    });
  }

  // Zwei Stände desselben Plans zusammenführen (Antwort aus dem Gruppenchat): Einträge nach Kennung vereinen, der Link gilt.
  function merge(mine, shared) {
    const byId = (a = [], b = [], keep) => [...a.map(x => { const y = b.find(z => z.id === x.id); return y ? (keep ? keep(x, y) : y) : x; }), ...b.filter(y => !a.some(x => x.id === y.id))].slice(0, 100);
    const deep = (a = {}, b = {}) => Object.fromEntries([...new Set([...Object.keys(a), ...Object.keys(b)])].map(k => [k, { ...a[k], ...b[k] }]));
    const orMine = k => (shared[k]?.length ? shared[k] : mine[k]) || [];
    const filled = o => Object.fromEntries(Object.entries(o || {}).filter(([, v]) => v !== '' && v !== false && !(Array.isArray(v) && !v.length)));
    return {
      ...mine, ...shared,
      people: byId(mine.people, shared.people, (x, y) => ({ ...y, ...{ name: y.name || x.name, home: y.home || x.home, max: y.max || x.max, free: y.free?.length ? y.free : x.free } })).slice(0, 12),
      rooms: byId(mine.rooms, shared.rooms).slice(0, 12),
      costs: byId(mine.costs, shared.costs),
      tasks: byId(mine.tasks, shared.tasks),
      tips: byId(mine.tips, shared.tips).slice(0, 40),
      pack: mine.pack, // jede Person packt für sich
      arrive: { done: { ...mine.arrive?.done, ...shared.arrive?.done } },
      leave: { who: { ...mine.leave?.who, ...filled(shared.leave?.who) }, done: { ...mine.leave?.done, ...shared.leave?.done } },
      split: { ...mine.split, ...filled(shared.split) },
      cook: Object.fromEntries([...new Set([...Object.keys(mine.cook || {}), ...Object.keys(shared.cook || {})])].map(k => [k, { ...mine.cook?.[k], ...filled(shared.cook?.[k]) }])),
      stops: orMine('stops'), // die Reihenfolge ist Teil der Route, deshalb ganz oder gar nicht
      trip: { ...mine.trip, ...filled(shared.trip) },
      rent: { ...mine.rent, ...filled(shared.rent), bids: deep(mine.rent?.bids, shared.rent?.bids) },
      poll: { nights: shared.poll?.nights || mine.poll?.nights, prices: { ...mine.poll?.prices, ...shared.poll?.prices } },
    };
  }

  // Packliste nach Ziel, Reisemonat, Dauer und Aktivitäten. Einträge: [Kennung, deutsch, englisch]
  const SOUTH = /^(athen|barcelona|istanbul|lissabon|madrid|malaga|neapel|nizza|palma|porto|rom|sevilla|split|valencia|marseille)$/;
  function packingList({ city, month, nights, acts = {} }) {
    const c = findCity(city), m = Math.round(num(month)), south = c ? SOUTH.test(fold(c.name)) : false;
    const season = !m ? '' : m >= 6 && m <= 8 ? 'summer' : m >= 11 || m <= 3 ? (south ? 'mild' : 'winter') : south && (m === 5 || m === 9) ? 'summer' : 'mild';
    const n = Math.min(Math.max(Math.round(num(nights)) || 3, 1), 7), more = num(nights) > 7;
    const out = [];
    const group = (de, en, items) => { if (items.length) out.push({ de, en, items }); };
    group('Immer dabei', 'Always', [['id', 'Ausweis oder Pass', 'ID or passport'], ['card', 'Karte und etwas Bargeld', 'Card and some cash'], ['phone', 'Handy und Ladekabel', 'Phone and charger'],
      ['insurance', 'Krankenkassenkarte', 'Health insurance card'], ['meds', 'Medikamente', 'Medication'], ['wash', 'Zahnbürste und Waschzeug', 'Toothbrush and toiletries'],
      ...(c && /^(london|dublin|edinburgh|manchester)$/.test(fold(c.name)) ? [['adapter', 'Steckdosen-Adapter (Typ G)', 'Plug adapter (type G)']] : []),
      ...(c && /^(basel|bern|genf|zurich)$/.test(fold(c.name)) ? [['adapter', 'Adapter für Schweizer Steckdosen', 'Adapter for Swiss sockets']] : [])]);
    group('Kleidung', 'Clothes', [['shirts', `${n} Oberteile`, `${n} tops`], ['underwear', `${n + 1}× Unterwäsche und Socken`, `${n + 1}× underwear and socks`], ['sleep', 'Schlafsachen', 'Sleepwear'], ['shoes', 'Bequeme Schuhe', 'Comfortable shoes'],
      ...(season === 'summer' ? [['light', 'Luftige Kleidung', 'Light clothes'], ['sun', 'Sonnencreme, Kappe, Sonnenbrille', 'Sunscreen, cap, sunglasses']] : []),
      ...(season === 'winter' ? [['coat', 'Warme Jacke', 'Warm coat'], ['hat', 'Mütze, Schal, Handschuhe', 'Hat, scarf, gloves']] : []),
      ...(season === 'mild' || season === '' ? [['layer', 'Pulli und leichte Jacke', 'Sweater and light jacket']] : []),
      ...(season !== 'summer' ? [['rain', 'Regenschutz', 'Rain gear']] : []),
      ...(more ? [['laundry', 'Waschmittel (Waschmaschine prüfen)', 'Detergent (check for a washing machine)']] : [])]);
    if (acts.beach) group('Strand', 'Beach', [['swim', 'Badesachen', 'Swimwear'], ['towel', 'Strandtuch', 'Beach towel'], ['flipflops', 'Badeschlappen', 'Flip-flops'], ['sun', 'Sonnencreme, Kappe, Sonnenbrille', 'Sunscreen, cap, sunglasses']].filter(x => !(x[0] === 'sun' && season === 'summer')));
    if (acts.hike) group('Wandern', 'Hiking', [['boots', 'Wanderschuhe', 'Hiking boots'], ['daypack', 'Tagesrucksack', 'Daypack'], ['bottle', 'Trinkflasche', 'Water bottle'], ['plaster', 'Blasenpflaster', 'Blister plasters']]);
    if (acts.party) group('Ausgehen', 'Night out', [['outfit', 'Ausgeh-Outfit', 'Going-out outfit'], ['earplugs', 'Ohrstöpsel', 'Earplugs']]);
    if (acts.sights) group('Sightseeing', 'Sightseeing', [['powerbank', 'Powerbank', 'Power bank'], ['modest', 'Schultern und Knie bedeckbar (Kirchen)', 'Something to cover shoulders and knees (churches)'], ['tickets', 'Tickets für gefragte Sehenswürdigkeiten vorab', 'Tickets for popular sights in advance']]);
    if (acts.sport) group('Sport', 'Sport', [['sportswear', 'Sportsachen', 'Sports kit'], ['trainers', 'Sportschuhe', 'Trainers']]);
    if (acts.work) group('Arbeiten', 'Work', [['laptop', 'Laptop und Netzteil', 'Laptop and power supply'], ['headset', 'Headset', 'Headset']]);
    if (acts.kids) group('Mit Kindern', 'With kids', [['kidid', 'Ausweis fürs Kind', 'ID for the child'], ['toy', 'Lieblingsspielzeug und Unterhaltung', 'Favourite toy and entertainment'], ['snacks', 'Snacks für unterwegs', 'Snacks for the way']]);
    return out;
  }

  // Roadtrip: Etappen nacheinander ab dem Starttag. Ohne gültigen Start bleiben die Daten leer.
  function stopDates(start, stops) {
    let day = isDate(start) ? start : '';
    return stops.map(s => {
      const nights = Math.min(Math.max(Math.round(num(s.nights)) || 1, 1), 30);
      const checkin = day, checkout = day ? addDays(day, nights) : '';
      day = checkout;
      return { nights, checkin, checkout };
    });
  }

  // Eine Nacht mehr: night = Preis der Zusatznacht für alle (leer = Schnitt der gebuchten Nächte), daily = Ausgaben je Person und Tag.
  // Das Budget (maxes) gilt nur für die Unterkunft: fits = zusammen reicht es (ungleich geteilt), over = wer bei gleicher Teilung drüber läge.
  function extraNight({ total, nights, night, daily, people, maxes = [] }) {
    const n = Math.round(num(people)), price = num(night) || (num(nights) ? num(total) / num(nights) : 0);
    if (!n || !price) return null;
    const stay = price / n, out = { night: price, stay, perPerson: stay + num(daily), newTotal: null, fits: null, short: 0, over: [] };
    if (!num(total)) return out;
    out.newTotal = num(total) + price;
    const b = maxes.length === n ? budgets(maxes) : null;
    if (b) {
      out.short = Math.max(0, Math.round((out.newTotal - b.capped) * 100) / 100);
      out.fits = !out.short;
      out.over = maxes.map((m, i) => (num(m) < out.newTotal / n - 0.005 ? i : -1)).filter(i => i >= 0);
    }
    return out;
  }

  // Wiedertreffen nach dem Aufteilen: Bars, deren längerer Weg von a oder b am kürzesten ist. Meter und Gehminuten sind
  // aus der Luftlinie geschätzt (Umweg 30 %, 80 m je Minute).
  const walk = (a, b) => { const m = km(a, b) * 1300; return { m: Math.round(m), min: Math.max(1, Math.round(m / 80)) }; };
  function meetBars(a, b, pois, count = 5) {
    const seen = new Set();
    return pois.filter(p => p.cat === 'party' && p.name).map(p => ({ name: p.name, lat: p.lat, lon: p.lon, a: walk(a, p), b: walk(b, p) }))
      .sort((x, y) => Math.max(x.a.m, x.b.m) - Math.max(y.a.m, y.b.m) || x.a.m + x.b.m - y.a.m - y.b.m || x.name.localeCompare(y.name))
      .filter(p => !seen.has(p.name) && seen.add(p.name)).slice(0, count);
  }
  const osmLink = p => `https://www.openstreetmap.org/?mlat=${p.lat.toFixed(5)}&mlon=${p.lon.toFixed(5)}#map=17/${p.lat.toFixed(5)}/${p.lon.toFixed(5)}`;

  // Reihum verteilen: leere Plätze bekommen, wer bisher am wenigsten hat. assigned = { Platz: Person }, Unbekannte zählen als leer.
  function share(slots, ids, assigned = {}) {
    const out = {}, count = new Map(ids.map(id => [id, 0]));
    for (const s of slots) if (count.has(assigned[s])) { out[s] = assigned[s]; count.set(assigned[s], count.get(assigned[s]) + 1); }
    if (!ids.length) return out;
    for (const s of slots) {
      if (out[s]) continue;
      const next = ids.reduce((best, id) => (count.get(id) < count.get(best) ? id : best), ids[0]);
      out[s] = next; count.set(next, count.get(next) + 1);
    }
    return out;
  }

  // Ort aus Text: „41.40, 2.17“ oder ein Kartenlink (OpenStreetMap: mlat/mlon oder #map=, Google Maps: !3d!4d, ?q=, @). null, wenn nichts passt.
  function parsePoint(text) {
    const s = String(text || '').trim(), N = '(-?\\d{1,3}(?:\\.\\d+)?)', sep = '(?:,|%2C)\\s*';
    const tries = [`[?&]mlat=${N}&mlon=${N}`, `!3d${N}!4d${N}`, `[?&](?:q|query|ll)=${N}${sep}${N}`, `@${N},${N}`, `#map=\\d+/${N}/${N}`, `^${N}\\s*[,;]\\s*${N}$`];
    for (const re of tries) {
      const m = s.match(new RegExp(re));
      if (!m) continue;
      const lat = Number(m[1]), lon = Number(m[2]);
      if (Math.abs(lat) <= 90 && Math.abs(lon) <= 180) return { lat, lon };
    }
    return null;
  }

  const api = { parsePoint, share, meetBars, osmLink, extraNight, stopDates, packingList, dateWindows, calendar, merge, CITIES, findCity, km, leg, meetingPoints, num, splitCents, rentBySize, rentAuction, assignRooms, conflicts, balances, settle, splitwiseCsv,
    budgets, fairShares, isDate, addDays, nightsBetween, airbnbSearch };
  root.SMPlan = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
