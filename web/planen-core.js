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

  const api = { num, splitCents, rentBySize, rentAuction, assignRooms, conflicts, balances, settle, splitwiseCsv,
    budgets, fairShares, isDate, addDays, nightsBetween, airbnbSearch };
  root.SMPlan = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
