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

  const api = { num, splitCents, rentBySize, rentAuction };
  root.SMPlan = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
