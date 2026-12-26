// StayMatch Viertel-Finder: Reiseplanung (IDEEN 817–825). Reine Rechnung ohne DOM, in Node testbar (StayMatchPlan).
(function (root) {
  if (!root.StayMatch && typeof require === 'function') require('./scoring.js');
  const SM = root.StayMatch;

  // Antwort von Overpass als CSV ohne Kopfzeile, Spalten mit Tabulator: lat, lon, weitere. Unbrauchbare Zeilen fallen weg.
  function parsePoints(text, names = []) {
    const out = [];
    for (const line of String(text || '').split('\n')) {
      const [lat, lon, ...rest] = line.split('\t');
      if (!lat || !lon || !Number.isFinite(+lat) || !Number.isFinite(+lon)) continue;
      const p = { lat: +lat, lon: +lon };
      names.forEach((n, i) => { p[n] = (rest[i] || '').trim(); });
      out.push(p);
    }
    return out;
  }
  const countNear = (a, list, r) => list.reduce((n, p) => n + (SM.distM(a, p) <= r ? 1 : 0), 0);

  // Kommende Viertel (IDEEN 817): Cafés und Bars heute gegen den Stand vor zwei Jahren. OpenStreetMap wächst auch durch Nachtragen,
  // deshalb zählt nur, was stärker wächst als die ganze Stadt: mindestens RISE_MIN mehr als erwartet.
  const RISE_MIN = 3;
  function risingAreas(areas, then, now, r, max = 3) {
    if (!then.length || !now.length) return [];
    const growth = now.length / then.length;
    return areas.map(a => {
      const before = countNear(a, then, r), after = countNear(a, now, r);
      return { area: a, before, after, extra: after - before * growth };
    }).filter(x => x.extra >= RISE_MIN && x.after - x.before >= RISE_MIN).sort((a, b) => b.extra - a.extra).slice(0, max);
  }
  const yearsAgo = (years, now = new Date()) => { const d = new Date(now); d.setUTCFullYear(d.getUTCFullYear() - years); return d.toISOString().slice(0, 10) + 'T00:00:00Z'; };
  const risingQuery = (bbox, date) => `[out:csv(::lat,::lon;false)][timeout:60]${date ? `[date:"${date}"]` : ''};nwr["amenity"~"^(cafe|bar|pub)$"](${bbox.map(x => (+x).toFixed(4)).join(',')});out center qt;`;

  const api = { parsePoints, countNear, risingAreas, risingQuery, yearsAgo };
  root.StayMatchPlan = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
