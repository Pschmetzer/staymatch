// StayMatch Viertel-Finder: weitere Rechnungen (Runde 5), ohne DOM und in Node testbar (StayMatchInsights).
(function (root) {
  if (!root.StayMatch && typeof require === 'function') require('./scoring.js');

  // Fairness-Streifen (R5-159): welches Viertel liegt bei welcher Reglerstellung vorn? areas: bewertete Viertel mit group.scores.
  // Rechnung wie groupScore (f × unzufriedenste Person + (1 − f) × gewichteter Schnitt), in Schritten des Reglers (10 %).
  // Ergebnis: [{ from, to, area }] in Prozent, lückenlos von 0 bis 100. Bei Gleichstand gewinnt wie in der Liste das frühere Viertel.
  function fairnessBands(areas, ppl) {
    if (!areas.length || ppl.length < 2) return [];
    const n = ppl.reduce((x, p) => x + (p.times || 1), 0);
    const rows = areas.map(a => ({ a, min: Math.min(...a.group.scores), avg: a.group.scores.reduce((x, s, i) => x + s * (ppl[i].times || 1), 0) / n }));
    const out = [];
    for (let p = 0; p <= 100; p += 10) {
      const f = p / 100;
      let best = rows[0], top = -1;
      for (const r of rows) { const v = Math.round(f * r.min + (1 - f) * r.avg); if (v > top) { top = v; best = r; } }
      const last = out[out.length - 1];
      if (last && last.area === best.a) last.to = p; else out.push({ from: p, to: p, area: best.a });
    }
    return out;
  }

  // Gegenspieler (R5-160): das Paar mit den verschiedensten Gewichten und das Viertel, das beide am wenigsten ärgert
  // (kleinster größter Verlust gegenüber dem je besten Viertel, bei Gleichstand kleinste Summe). null, wenn alle ähnlich wünschen.
  const OPPOSED = 1; // Mindestabstand der Gewichte (Summe über alle Kategorien)
  function rivals(areas, ppl) {
    if (!areas.length || ppl.length < 2) return null;
    let pair = null, far = OPPOSED;
    for (let i = 0; i < ppl.length; i++) for (let j = i + 1; j < ppl.length; j++) {
      const d = Object.keys(root.StayMatch.CATEGORIES).reduce((x, k) => x + Math.abs((ppl[i].w[k] || 0) - (ppl[j].w[k] || 0)), 0);
      if (d > far) { far = d; pair = [i, j]; }
    }
    if (!pair) return null;
    const best = pair.map(i => Math.max(...areas.map(a => a.group.scores[i])));
    let area = null, worst = Infinity, sum = Infinity;
    for (const a of areas) {
      const [x, y] = pair.map((i, k) => best[k] - a.group.scores[i]), w = Math.max(x, y);
      if (w < worst || (w === worst && x + y < sum)) { area = a; worst = w; sum = x + y; }
    }
    return { area, people: pair.map((i, k) => ({ name: ppl[i].name, at: area.group.scores[i], best: best[k] })) };
  }

  // Punkt-Check (R5-161): beliebige Stellen wie Viertel bewerten. Bezug für die Normierung sind die schon bewerteten Viertel,
  // deren Werte sich dadurch nicht ändern. o: { r, geo, anchor, ppl, fairness }. MIN_PLACES: darunter sagt die Wertung nichts.
  const MIN_PLACES = 10;
  function scorePoints(areas, pois, points, { r, geo, anchor, ppl, fairness }) {
    const SM = root.StayMatch, pts = points.map(p => ({ lat: p.lat, lon: p.lon }));
    SM.scoreAreas(pts, pois, r, areas);
    SM.annotateCentre(pts, geo);
    SM.annotateAnchor(pts, anchor || null);
    for (const a of pts) {
      a.group = SM.groupScore(a.norm, ppl, fairness);
      a.vetoes = SM.vetoes(a.norm, ppl, a.counts);
      a.places = Object.values(a.counts).reduce((x, y) => x + y, 0);
    }
    return pts;
  }
  // Raster über einen Ausschnitt [s, w, n, e] für die Kompromiss-Heatmap: Mittelpunkte und Zellen
  function heatGrid([s, w, n, e], size = 24) {
    const dy = (n - s) / size, dx = (e - w) / size, out = [];
    if (!(dy > 0 && dx > 0)) return out;
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) out.push({ lat: s + (y + 0.5) * dy, lon: w + (x + 0.5) * dx, cell: [[s + y * dy, w + x * dx], [s + (y + 1) * dy, w + (x + 1) * dx]] });
    return out;
  }

  const api = { fairnessBands, rivals, scorePoints, heatGrid, MIN_PLACES };
  root.StayMatchInsights = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
