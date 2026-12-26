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
  // deren Werte sich dadurch nicht ändern. o: { r, geo, anchor, extras, checkin, ppl, fairness }. MIN_PLACES: darunter sagt die Wertung nichts.
  const MIN_PLACES = 10;
  function scorePoints(areas, pois, points, { r, geo, anchor, extras, checkin, ppl, fairness }) {
    const SM = root.StayMatch, pts = points.map(p => ({ lat: p.lat, lon: p.lon }));
    SM.scoreAreas(pts, pois, r, areas);
    SM.annotateCentre(pts, geo, r);
    SM.annotateAnchor(pts, anchor || null);
    SM.annotateBonus(pts, pois, extras || [], r, checkin);
    for (const a of pts) {
      a.group = SM.groupScore(a.norm, ppl, fairness);
      a.vetoes = SM.vetoes(a.norm, ppl, a.counts, a.nearest, r);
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

  // Einzelreisende (R5-162), alles Luftlinie und nur aus den geladenen Orten:
  // rail = nächste Bahn (bis 1,5 km) und Bars höchstens 60 m neben dem geraden Weg dorthin (Nachtbusse stehen nicht in den Daten);
  // night = Bars und Clubs im Umkreis von 150 m und daraus 0..100 (jede zieht 10 ab);
  // daily = nächste Wäscherei, Apotheke und Geldautomat bis 1,5 km, null wenn die Daten keine davon kennen (ältere Vorab-Dateien).
  const NIGHT_M = 150, WAY_M = 60, DAILY = ['laundry', 'pharmacy', 'atm'];
  function segmentDist(p, a, b) { // Abstand (m) von p zur Strecke a–b, eben gerechnet (kurze Wege)
    const ky = 111320, kx = ky * Math.cos(a.lat * Math.PI / 180);
    const bx = (b.lon - a.lon) * kx, by = (b.lat - a.lat) * ky, px = (p.lon - a.lon) * kx, py = (p.lat - a.lat) * ky;
    const u = Math.max(0, Math.min(1, (px * bx + py * by) / (bx * bx + by * by || 1)));
    return Math.hypot(px - u * bx, py - u * by);
  }
  const nearestOf = (a, list, max) => list.reduce((best, p) => { const d = root.StayMatch.distM(a, p); return d <= max && (!best || d < best.d) ? { d, p } : best; }, null);
  function soloFacts(a, pois, extras) {
    const bars = pois.filter(p => p.cat === 'party'), st = nearestOf(a, pois.filter(p => p.cat === 'transit'), 1500);
    const n = bars.filter(p => root.StayMatch.distM(a, p) <= NIGHT_M).length;
    const known = (extras || []).filter(x => DAILY.includes(x.kind));
    return {
      rail: st ? { m: Math.round(st.d), bars: bars.filter(p => segmentDist(p, a, st.p) <= WAY_M).length } : null,
      night: { bars: n, score: Math.max(0, 100 - 10 * n) },
      daily: known.length ? DAILY.map(kind => { const x = nearestOf(a, known.filter(e => e.kind === kind), 1500); return { kind, m: x ? Math.round(x.d) : null }; }) : null,
    };
  }

  // Stufenfrei, Hunde, Spielplätze (R5-163). Nur was in OpenStreetMap eingetragen ist: fehlt ein Eintrag, heißt das nicht „nein“.
  // stepFree: null, wenn die Daten gar keine wheelchair-Angaben haben (ältere Vorab-Dateien); sonst { m } oder { m: null }.
  function accessFacts(a, pois, r) {
    const tag = (p, k) => p.tags && p.tags[k];
    const near = pois.filter(p => root.StayMatch.distM(a, p) <= r);
    const st = pois.some(p => p.cat === 'transit' && tag(p, 'wheelchair'))
      ? { m: nearestOf(a, pois.filter(p => p.cat === 'transit' && tag(p, 'wheelchair') === 'yes'), 1500) } : null;
    const places = list => new Set(list.map(p => `${p.lat},${p.lon}`)).size; // ein Ort in zwei Kategorien zählt einmal
    return {
      stepFree: st && { m: st.m ? Math.round(st.m.d) : null },
      dogs: places(near.filter(p => tag(p, 'dog') === 'yes' || tag(p, 'dog') === 'leashed')),
      playgrounds: places(near.filter(p => tag(p, 'leisure') === 'playground')),
    };
  }

  // Unterkünfte laut OpenStreetMap im Umkreis (I-645): Zahl der Ferienwohnungen, Pensionen und Hostels. null = die Daten der Stadt
  // wurden ohne Ferienwohnungen und Pensionen geladen (ältere Vorab-Dateien): dann ist „keine“ keine Aussage.
  const STAYS = ['apartment', 'guest_house', 'hostel'];
  function lodging(a, extras, r) {
    if ((extras || []).filter(x => x.kind === 'apartment' || x.kind === 'guest_house').length < 5) return null;
    return extras.filter(x => STAYS.includes(x.kind) && root.StayMatch.distM(a, x) <= r).length;
  }

  // Hotel-Sterne (I-646) als grober Hinweis aufs Preisniveau: Median der Sterne („4“, „4S“) der Hotels im Umkreis, erst ab 3 Angaben.
  function hotelStars(a, extras, r) {
    const list = (extras || []).filter(x => x.kind === 'hotel' && root.StayMatch.distM(a, x) <= r)
      .map(x => parseInt(x.stars, 10)).filter(n => n >= 1 && n <= 5).sort((x, y) => x - y);
    if (list.length < 3) return null;
    const m = list.length >> 1;
    return { n: list.length, stars: list.length % 2 ? list[m] : (list[m - 1] + list[m]) / 2 };
  }

  // Stabilitäts-Check (I-648): mit 7/8 und 9/8 des Umkreises (bei 800 m: 700 und 900 m) neu rechnen. „Knapp“ ist ein gezeigtes
  // Viertel, dessen Rang sich dabei „stark“ ändert: um mindestens STAB_JUMP Plätze und um ein Viertel des Rangs. Gerechnet wird auf Kopien, je Daten und Umkreis einmal.
  const STAB_JUMP = 3, STAB = new WeakMap();
  function radiusRanks(v, d, o = {}) {
    const SM = root.StayMatch;
    let by = STAB.get(d.areas);
    if (!by) STAB.set(d.areas, by = new Map());
    if (!by.has(v.r)) by.set(v.r, [7, 9].map(f => {
      const r = Math.round(v.r * f / 8), copies = d.areas.map(a => ({ name: a.name, lat: a.lat, lon: a.lon, noise: a.noise, coast: a.coast, slope: a.slope, src: a }));
      SM.scoreAreas(copies, d.pois, r);
      return { r, copies };
    }));
    const ok = new Set(v.okAreas);
    return by.get(v.r).map(({ r, copies }) => {
      const list = copies.filter(c => ok.has(c.src));
      SM.annotateCentre(list, d.geo, r); SM.annotateAnchor(list, v.anchor); SM.annotateBonus(list, d.pois, d.extras, r, o.checkin);
      for (const c of list) c.group = SM.groupScore(c.norm, v.ppl, o.fairness);
      return { r, rank: new Map(SM.sortAreas(list, 'fair').map((c, i) => [c.src, i + 1])) };
    });
  }
  // → Map Viertel → [{ r, rank }] nur für die knappen unter den gezeigten
  function shaky(v, d, o) {
    const out = new Map();
    if (v.sortMode !== 'fair' || v.okAreas.length <= STAB_JUMP) return out;
    const alt = radiusRanks(v, d, o);
    for (const a of v.ranked) {
      const base = v.byTotal.indexOf(a) + 1;
      if (base && alt.some(x => Math.abs(x.rank.get(a) - base) >= Math.max(STAB_JUMP, Math.ceil(base / 4)))) out.set(a, alt.map(x => ({ r: x.r, rank: x.rank.get(a) })));
    }
    return out;
  }

  // Exporte (R5-164): die gezeigten Viertel als Punkte für Kartenprogramme. areas: beste zuerst, mit group.total.
  const ATTRIBUTION = '© OpenStreetMap contributors (ODbL)';
  const xml = s => String(s).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' }[c]));
  function toGeoJSON(areas, { city, radius }) {
    return JSON.stringify({ type: 'FeatureCollection', name: `StayMatch ${city}`, attribution: ATTRIBUTION,
      features: areas.map((a, i) => ({ type: 'Feature', geometry: { type: 'Point', coordinates: [a.lon, a.lat] }, properties: { name: a.name, rank: i + 1, score: a.group.total, radius_m: radius } })) }, null, 1);
  }
  function toKML(areas, { city }) {
    const marks = areas.map((a, i) => `<Placemark><name>${i + 1}. ${xml(a.name)}</name><description>${a.group.total}/100</description><Point><coordinates>${a.lon},${a.lat}</coordinates></Point></Placemark>`).join('\n');
    return `<?xml version="1.0" encoding="UTF-8"?>\n<kml xmlns="http://www.opengis.net/kml/2.2"><Document><name>${xml(`StayMatch ${city}`)}</name><description>${xml(ATTRIBUTION)}</description>\n${marks}\n</Document></kml>\n`;
  }

  // R7-623: Umweltzonen und ZTL. Abfrage erst auf Wunsch; is_in findet auch Zonen, die größer sind als die Suchfläche.
  const ZONE_RE = '^(low_emission_zone|limited_traffic_zone)$';
  function zoneQuery([s, w, n, e], { lat, lon }) {
    const f = `["boundary"~"${ZONE_RE}"]`, b = [s, w, n, e].map(x => x.toFixed(4)).join(',');
    return `[out:json][timeout:25];is_in(${lat.toFixed(4)},${lon.toFixed(4)})->.c;(nwr${f}(${b});way(pivot.c)${f};rel(pivot.c)${f};);out geom;`;
  }
  // Antwort → [{name, ztl, lines: [[[lat, lon], …], …]}]
  function parseZones(elements) {
    return (elements || []).map(el => {
      const ways = el.type === 'relation' ? (el.members || []).filter(m => m.type === 'way') : el.type === 'way' ? [el] : [];
      const lines = ways.map(w => (w.geometry || []).filter(Boolean).map(p => [p.lat, p.lon])).filter(l => l.length > 1);
      return { name: el.tags?.name || '', ztl: el.tags?.boundary === 'limited_traffic_zone', lines };
    }).filter(z => z.lines.length);
  }
  // Gerade Zahl Schnitte = außen. Alle Teilstücke zusammen: Löcher und in Stücke geteilte Ränder stimmen so ohne Zusammensetzen.
  function inZone(p, zone) {
    let inside = false;
    for (const l of zone.lines) for (let i = 1; i < l.length; i++) {
      const [ay, ax] = l[i - 1], [by, bx] = l[i];
      if ((ay > p.lat) !== (by > p.lat) && p.lon < ax + (p.lat - ay) / (by - ay) * (bx - ax)) inside = !inside;
    }
    return inside;
  }
  const zonesAt = (p, zones) => zones.filter(z => inZone(p, z));

  const api = { fairnessBands, rivals, scorePoints, heatGrid, soloFacts, accessFacts, lodging, hotelStars, shaky, STAB_JUMP, toGeoJSON, toKML, MIN_PLACES, zoneQuery, parseZones, zonesAt };
  root.StayMatchInsights = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
