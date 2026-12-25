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

  const api = { fairnessBands };
  root.StayMatchInsights = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
