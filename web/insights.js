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
    SM.annotateCentre(pts, geo, r);
    SM.annotateAnchor(pts, anchor || null);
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

  // Offline-Karte eines Viertels (I-327): eigenständige SVG-Datei aus den geladenen Orten, ohne Kartenkacheln.
  // (Die Kachel-Richtlinie von OpenStreetMap verbietet das Herunterladen für unterwegs; Straßen zeigt die Karte darum nicht.)
  // o: { r, title, sub, note, scale, north, center, groups: [[Kategorie, Überschrift, Höchstzahl]], name: poi => Anzeigename }
  const MAP_COLORS = { transit: '#2b86c5', sights: '#6f5be0', food: '#c77f12', party: '#d0334a', chill: '#1f9468', daily: '#8a6d3b' };
  function offlineMap(area, pois, o) {
    const SM = root.StayMatch, W = 720, M = 20, S = W - 2 * M, TOP = 84;
    const ky = 111320, kx = ky * Math.cos(area.lat * Math.PI / 180), px = S / (2 * o.r);
    const at = p => [(M + S / 2 + (p.lon - area.lon) * kx * px).toFixed(1), (TOP + S / 2 - (p.lat - area.lat) * ky * px).toFixed(1)];
    const near = pois.filter(p => MAP_COLORS[p.cat]).map(p => ({ p, d: SM.distM(area, p) })).filter(x => x.d <= o.r).sort((a, b) => a.d - b.d);
    const dots = near.map(({ p }) => { const [x, y] = at(p); return `<circle cx="${x}" cy="${y}" r="3" fill="${MAP_COLORS[p.cat]}" opacity=".55"/>`; }).join('');
    let n = 0, marks = '';
    // Nummern dürfen sich nicht verdecken: belegte Stelle → spiralförmig ausweichen, ein Strich zeigt zum wahren Ort
    const taken = [];
    const place = (x, y) => {
      for (let i = 0; ; i++) {
        const d = i ? 14 + i * 2 : 0, qx = x + d * Math.cos(i * 1.3), qy = y + d * Math.sin(i * 1.3);
        if (i > 60 || taken.every(([a, b]) => Math.hypot(a - qx, b - qy) >= 19)) { taken.push([qx, qy]); return [qx.toFixed(1), qy.toFixed(1)]; }
      }
    };
    const lists = o.groups.map(([cat, head, max]) => {
      const seen = new Set(), items = [];
      for (const { p, d } of near) {
        const name = p.cat === cat && p.name ? String(o.name ? o.name(p) : p.name) : '';
        if (!name || seen.has(name) || items.length >= max) continue;
        seen.add(name);
        const [tx, ty] = at(p), [x, y] = place(+tx, +ty); n++;
        if (x !== tx || y !== ty) marks += `<path d="M${tx} ${ty}L${x} ${y}" stroke="${MAP_COLORS[cat]}"/>`;
        marks += `<circle cx="${x}" cy="${y}" r="9" fill="${MAP_COLORS[cat]}"/><text x="${x}" y="${+y + 3.5}" class="num">${n}</text>`;
        items.push(`${n}. ${name.length > 32 ? name.slice(0, 31) + '…' : name} (${Math.round(d / 10) * 10} m)`);
      }
      return { cat, head, items };
    }).filter(l => l.items.length);
    // Legende in zwei Spalten: jede Gruppe kommt in die bisher kürzere
    const col = [TOP + S + 66, TOP + S + 66];
    const legend = lists.map(l => {
      const c = col[1] < col[0] ? 1 : 0, x = M + c * S / 2; let y = col[c];
      const out = `<circle cx="${x + 6}" cy="${y - 5}" r="6" fill="${MAP_COLORS[l.cat]}"/><text x="${x + 18}" y="${y}" class="h">${xml(l.head)}</text>`
        + l.items.map(t => `<text x="${x}" y="${(y += 20)}">${xml(t)}</text>`).join('');
      col[c] = y + 34;
      return out;
    }).join('');
    const H = Math.max(...col) + 40, step = [50, 100, 200, 500, 1000].reduce((best, m) => (m * px <= S / 3 ? m : best), 50), mid = TOP + S / 2;
    return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="${xml(o.title)}">
<title>${xml(o.title)}</title>
<style>svg{background:#fbfaf8;font:14px system-ui,sans-serif}text{fill:#17171a}.t{font-size:24px;font-weight:700}.h{font-weight:700}.m{fill:#5c5c66;font-size:13px}.num{fill:#fff;font-size:10px;font-weight:700;text-anchor:middle}.g{fill:none;stroke:#b9b7b0}@media (prefers-color-scheme:dark){svg{background:#0f0f12}text{fill:#f2f2f4}.m{fill:#a9a9b3}.num{fill:#fff}.g{stroke:#4a4a54}}</style>
<text x="${M}" y="40" class="t">${xml(o.title.length > 52 ? o.title.slice(0, 51) + '…' : o.title)}</text>
<text x="${M}" y="66" class="m">${xml(o.sub)}</text>
<rect x="${M}" y="${TOP}" width="${S}" height="${S}" class="g"/>
<circle cx="${M + S / 2}" cy="${mid}" r="${S / 2}" class="g" stroke-dasharray="6 6"/>
<circle cx="${M + S / 2}" cy="${mid}" r="${S / 4}" class="g" stroke-dasharray="2 6"/>
<path d="M${M + S / 2 - 9} ${mid}h18M${M + S / 2} ${mid - 9}v18" class="g" stroke-width="2"/>
<text x="${M + S - 12}" y="${TOP + S - 12}" class="m" text-anchor="end">${xml(o.center)} ${area.lat.toFixed(5)}, ${area.lon.toFixed(5)}</text>
<text x="${M + S - 12}" y="${TOP + 22}" class="h" text-anchor="end">↑ ${xml(o.north)}</text>
<path d="M${M + 12} ${TOP + S - 14}h${(step * px).toFixed(1)}m0 -6v12M${M + 12} ${TOP + S - 20}v12" class="g" stroke-width="2"/>
<text x="${M + 12}" y="${TOP + S - 26}" class="m">${step} m</text>
${dots}${marks}
<text x="${M}" y="${TOP + S + 28}" class="m">${xml(o.note)}</text>
${legend}
<text x="${M}" y="${H - 16}" class="m">${xml(ATTRIBUTION)}</text>
</svg>
`;
  }

  const api = { fairnessBands, rivals, scorePoints, heatGrid, soloFacts, accessFacts, toGeoJSON, toKML, offlineMap, MIN_PLACES };
  root.StayMatchInsights = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
