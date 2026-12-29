// StayMatch Viertel-Finder: weitere Rechnungen (Runde 5), ohne DOM und in Node testbar (StayMatchInsights).
(function (root) {
  if (!root.StayMatch && typeof require === 'function') require('./scoring.js');

  // Fairness-Streifen (R5-159): welches Viertel liegt bei welcher Reglerstellung vorn? areas: bewertete Viertel mit group.scores.
  // Rechnung wie groupScore (SM.combine), in Schritten des Reglers (10 %). Ohne Wirkung des Reglers (Nash) gibt es keine Streifen.
  // Ergebnis: [{ from, to, area }] in Prozent, lückenlos von 0 bis 100. Bei Gleichstand wie in der Liste: höherer Durchschnitt, dann Leximin.
  function fairnessBands(areas, ppl) {
    const SM = root.StayMatch;
    if (!areas.length || ppl.length < 2 || SM.getMode() === 'nash') return [];
    const { share, lowScore } = SM, n = ppl.reduce((x, p) => x + share(p), 0);
    const rows = areas.map(a => ({ a, min: lowScore(a.group.scores, ppl), avg: a.group.scores.reduce((x, s, i) => x + s * share(ppl[i]), 0) / n }));
    const out = [];
    for (let p = 0; p <= 100; p += 10) {
      const f = p / 100;
      let best = areas[0], top = -1;
      for (const a of areas) { const s = a.group.exact?.scores || a.group.scores, v = SM.combine(s, ppl, f).total; if (v > top || (v === top && SM.rankOrder({ group: { ...a.group, total: v } }, { group: { ...best.group, total: v } }) < 0)) { top = v; best = a; } }
      const last = out[out.length - 1];
      if (last && last.area === best) last.to = p; else out.push({ from: p, to: p, area: best });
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
  const LGBTQ_OK = /^(yes|primary|only|welcome|friendly|designated)$/;
  function accessFacts(a, pois, r) {
    const tag = (p, k) => p.tags && p.tags[k];
    const near = pois.filter(p => root.StayMatch.distM(a, p) <= r);
    const st = pois.some(p => p.cat === 'transit' && tag(p, 'wheelchair'))
      ? { m: nearestOf(a, pois.filter(p => p.cat === 'transit' && tag(p, 'wheelchair') === 'yes'), 1500) } : null;
    const places = list => new Set(list.map(p => `${p.lat},${p.lon}`)).size; // ein Ort in zwei Kategorien zählt einmal
    // Vegan/vegetarisch (diet:*=yes|only) unter den Lokalen; wer vegan kocht, kocht auch vegetarisch
    const eats = near.filter(p => ['restaurant', 'fast_food', 'cafe'].includes(tag(p, 'amenity')));
    const offers = (p, k) => tag(p, k) === 'yes' || tag(p, k) === 'only';
    // Rollstuhl: Orte (ohne Haltestellen, die stehen in stepFree) mit wheelchair-Angabe; „limited“ zählt nur als bekannt
    const rated = near.filter(p => p.cat !== 'transit' && ['yes', 'limited', 'no'].includes(tag(p, 'wheelchair')));
    // Rauchen in Bars, Kneipen und Clubs: smoking=no|outside ist drinnen rauchfrei, alles mit Angabe zählt als bekannt
    const bars = near.filter(p => ['bar', 'pub', 'biergarten', 'nightclub'].includes(tag(p, 'amenity')));
    const smoke = values => places(bars.filter(p => values.includes(tag(p, 'smoking'))));
    // LGBTQ+: nur ausdrücklich Eingetragenes (lgbtq=*, auch „lgbtq=primary“ für Szeneorte). „no“ und Unbekanntes zählen nicht.
    const queer = [...new Map(near.filter(p => LGBTQ_OK.test(tag(p, 'lgbtq') || '')).map(p => [`${p.lat},${p.lon}`, p])).values()];
    return {
      smoking: { free: smoke(['no', 'outside']), room: smoke(['separated', 'isolated']), inside: smoke(['yes', 'dedicated']) },
      wheelchair: { yes: places(rated.filter(p => tag(p, 'wheelchair') === 'yes')), known: places(rated) },
      vegan: places(eats.filter(p => offers(p, 'diet:vegan'))),
      vegetarian: places(eats.filter(p => offers(p, 'diet:vegetarian') || offers(p, 'diet:vegan'))),
      lgbtq: { n: queer.length, names: [...new Set(queer.map(p => root.StayMatch.placeName(p)).filter(Boolean))].slice(0, 3) },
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

  // „Vor Ort nachsehen“: Zählungen rund um ein Viertel, erst auf Knopfdruck per Overpass. Nur Anzeige, zählt nie in die Wertung.
  // r = Umkreis in Metern, q(um) = Abfrage mit je einem „out count;“ (Anzahl) oder „make stat len=…;out;“ (Meter) pro Zahl, line(Zahlen) = Ergebniszeile.
  const t = (s, p) => root.StayMatchI18n ? root.StayMatchI18n.t(s, p) : s.replace(/\{(\w+)\}/g, (m, k) => (p && k in p ? p[k] : m));
  const NEEDS = [
    { id: 'pools', icon: '🏊', r: 2000, label: () => t('Freibäder und Hallenbäder'),
      q: um => `(nwr["leisure"~"^(sports_centre|water_park)$"]["sport"~"swimming"]["access"!~"^(private|no)$"]${um};nwr["amenity"="public_bath"]["access"!~"^(private|no)$"]${um};);out count;nwr["leisure"="swimming_pool"]["access"~"^(yes|public|permissive)$"]${um};out count;`,
      line: ([a, b]) => t('Schwimmbäder und Badeanstalten: {a}, öffentlich markierte Becken: {b}', { a, b }) },
    { id: 'halal', icon: '🥙', r: 800, label: () => t('Halal und koscher'),
      q: um => ['halal', 'kosher'].map(d => `nwr["amenity"~"^(restaurant|fast_food|cafe)$"]["diet:${d}"~"^(yes|only)$"]${um};out count;`).join(''),
      line: ([h, k]) => t('Lokale mit Angabe halal: {h}, koscher: {k}', { h, k }) },
    { id: 'gluten', icon: '🌾', r: 800, label: () => t('Glutenfrei'),
      q: um => `nwr["amenity"~"^(restaurant|fast_food|cafe)$"]["diet:gluten_free"~"^(yes|only)$"]${um};out count;nwr["shop"]["diet:gluten_free"~"^(yes|only)$"]${um};out count;`,
      line: ([e, s]) => t('Mit Angabe glutenfrei: {e} Lokale, {s} Läden. Bei Zöliakie trotzdem vor Ort nachfragen.', { e, s }) },
    { id: 'worship', icon: '🛐', r: 1500, label: () => t('Gotteshäuser'),
      q: um => ['christian', 'muslim', 'jewish'].map(x => `nwr["amenity"="place_of_worship"]["religion"="${x}"]${um};out count;`).join('')
        + `nwr["amenity"="place_of_worship"]["religion"!~"^(christian|muslim|jewish)$"]${um};out count;`,
      line: ([c, m, j, o]) => t('Gotteshäuser: {c} Kirchen, {m} Moscheen, {j} Synagogen, {o} weitere. Zeiten vorher prüfen.', { c, m, j, o }) },
    { id: 'seniors', icon: '🪑', r: 800, label: () => t('Für Ältere: Bänke, Apotheken, Treppen'),
      q: um => `nwr["amenity"="bench"]${um};out count;nwr["amenity"="pharmacy"]${um};out count;way["highway"="steps"]${um};out count;`,
      line: ([b, p, s]) => t('Sitzbänke: {b}, Apotheken: {p}, Treppen im Wegenetz: {s}. Wie steil es ist, sagt diese Zählung nicht.', { b, p, s }) },
    { id: 'blind', icon: '🦯', r: 800, label: () => t('Sehbehinderung: Ampeln mit Tonsignal'),
      q: um => `node["traffic_signals:sound"~"^(yes|locate|walk)$"]${um};out count;node["highway"="crossing"]["crossing"="traffic_signals"]${um};out count;node["highway"="crossing"]["traffic_signals:sound"="no"]${um};out count;`,
      line: ([y, all, no]) => t('Tonsignal eingetragen: {y}, ohne Ton: {no}, Ampelübergänge insgesamt: {all}. Fehlende Angaben heißen nicht „ohne Ton“.', { y, no, all }) },
    { id: 'water', icon: '🚰', r: 800, label: () => t('Trinkwasser'),
      q: um => `nwr["amenity"="drinking_water"]["access"!~"^(private|no)$"]${um};out count;`,
      line: ([n]) => t('Trinkwasserstellen: {n}', { n }) },
    { id: 'toilets', icon: '🚻', r: 800, label: () => t('Öffentliche Toiletten an der Partymeile'),
      q: um => `nwr["amenity"~"^(bar|pub|nightclub)$"]${um}->.bars;nwr["amenity"="toilets"]["access"!~"^(private|customers|no)$"](around.bars:150);out count;nwr["amenity"="toilets"]["access"!~"^(private|customers|no)$"]${um};out count;`,
      line: ([near, all]) => t('Öffentliche Toiletten: {near} höchstens 150 m von Bars und Clubs, {all} im ganzen Umkreis. Nachts oft geschlossen.', { near, all }) },
    { id: 'shade', icon: '🌳', r: 800, label: () => t('Schatten für Hitzetage: Bäume und Parks'),
      q: um => `node["natural"="tree"]${um};out count;way["natural"="tree_row"]${um};out count;(nwr["natural"="wood"]${um};nwr["landuse"="forest"]${um};);out count;nwr["leisure"="park"]${um};out count;`,
      line: ([n, rows, woods, parks]) => t('Eingetragene Bäume: {n}, Baumreihen: {rows}, Waldstücke: {woods}, Parks: {parks}. Bäume sind je Stadt sehr ungleich erfasst: nur Viertel derselben Stadt vergleichen.', { n, rows, woods, parks }) },
    { id: 'laundry', icon: '🧺', r: 1500, label: () => t('Waschsalons (für längere Reisen)'),
      q: um => `(nwr["shop"="laundry"]${um};nwr["amenity"="washing_machine"]${um};);out count;`,
      line: ([n]) => t('Waschsalons und Waschmaschinen: {n}', { n }) },
    { id: 'craftbeer', icon: '🍺', r: 1500, label: () => t('Craft-Beer'),
      q: um => `(nwr["craft"="brewery"]${um};nwr["microbrewery"="yes"]${um};);out count;`,
      line: ([n]) => t('Brauereien und Lokale, die selbst brauen: {n}', { n }) },
    { id: 'wine', icon: '🍷', r: 800, label: () => t('Weinbars und Weinläden'),
      q: um => `nwr["bar"="wine"]${um};out count;nwr["shop"="wine"]${um};out count;`,
      line: ([b, s]) => t('Weinbars: {b}, Weinläden: {s}', { b, s }) },
    { id: 'coffee', icon: '☕', r: 800, label: () => t('Kaffee: Cafés mit Schwerpunkt Kaffee'),
      q: um => `nwr["amenity"="cafe"]["cuisine"~"(^|;) *coffee_shop *(;|$)"]${um};out count;`,
      line: ([n]) => t('Cafés mit Schwerpunkt Kaffee: {n}. Auch Ketten sind so eingetragen.', { n }) },
    { id: 'streetart', icon: '🎨', r: 800, label: () => t('Street-Art'),
      q: um => `nwr["tourism"="artwork"]["artwork_type"="mural"]${um};out count;nwr["tourism"="artwork"]${um};out count;`,
      line: ([m, all]) => t('Wandbilder (Murals): {m}, Kunstwerke im Freien insgesamt: {all}', { m, all }) },
    { id: 'architecture', icon: '🏛️', r: 800, label: () => t('Architektur und Denkmalschutz'),
      q: um => `nwr["heritage"]${um};out count;nwr["building:architecture"]${um};out count;`,
      line: ([h, a]) => t('Als Denkmal eingetragen: {h}, Gebäude mit Angabe zum Baustil: {a}. Die Erfassung ist je Stadt sehr verschieden.', { h, a }) },
    { id: 'vintage', icon: '🧥', r: 800, label: () => t('Vintage und Second Hand'),
      q: um => `nwr["shop"~"^(second_hand|vintage)$"]${um};out count;`,
      line: ([n]) => t('Second-Hand- und Vintage-Läden: {n}', { n }) },
    { id: 'records', icon: '📀', r: 800, label: () => t('Plattenläden und Buchläden'),
      q: um => `nwr["shop"="music"]${um};out count;nwr["shop"="books"]${um};out count;`,
      line: ([m, b]) => t('Musik- und Plattenläden: {m}, Buchläden: {b}', { m, b }) },
    { id: 'boardgames', icon: '🎲', r: 1500, label: () => t('Brettspiel- und Spielecafés'),
      q: um => `(nwr["cafe"="board_game"]${um};nwr["amenity"~"^(cafe|bar|pub)$"][~"^board_games?$"~"^yes$"]${um};);out count;nwr["shop"="games"]${um};out count;`,
      line: ([c, s]) => t('Cafés und Bars mit Brettspielen: {c}, Spieleläden: {s}. Selten eingetragen, vorher nachsehen.', { c, s }) },
    { id: 'cycling', icon: '🚲', r: 800, label: () => t('Radwege: Anteil der Straßen'),
      q: um => `way["highway"~"^(primary|secondary|tertiary|unclassified|residential|living_street)$"]${um}->.roads;way["highway"="cycleway"]${um}->.paths;`
        + `(way.roads[~"^cycleway(:(left|right|both))?$"~"^(lane|track|opposite_lane|opposite_track)$"];.paths;);make stat len=sum(length());out;(.roads;.paths;);make stat len=sum(length());out;`,
      line: ([bike, all]) => all ? t('Radwege und Radspuren: etwa {p} % von {km} km Straßen und Radwegen. Grob: Abschnitte am Rand zählen ganz.', { p: Math.round(100 * bike / all), km: Math.round(all / 1000) })
        : t('Keine Straßen oder Radwege eingetragen.') },
  ];
  const numbers = n => n.q('').match(/out count;|out;/g).length;
  const chosen = ids => NEEDS.filter(n => ids.includes(n.id));
  function needsQuery(ids, a) {
    return '[out:json][timeout:25];' + chosen(ids).map(n => n.q(`(around:${n.r},${a.lat.toFixed(4)},${a.lon.toFixed(4)})`)).join('');
  }
  // Antwort → Zeilen in Reihenfolge von NEEDS. Fehlen Zahlen (Zeitlimit auf dem Server), ist es ein Fehler und kein „0“.
  function needsLines(ids, json) {
    const counts = (json && json.elements || []).filter(e => e.type === 'count' || e.type === 'stat').map(e => +(e.type === 'count' ? e.tags.total : e.tags.len));
    let at = 0;
    return chosen(ids).map(n => {
      const size = numbers(n), got = counts.slice(at, at += size);
      if (got.length !== size || !got.every(Number.isFinite)) throw new Error((json && json.remark) || 'incomplete');
      return { id: n.id, icon: n.icon, r: n.r, text: n.line(got) };
    });
  }

  const api = { NEEDS, needsQuery, needsLines, fairnessBands, rivals, scorePoints, heatGrid, soloFacts, accessFacts, lodging, hotelStars, shaky, STAB_JUMP, toGeoJSON, toKML, offlineMap, MIN_PLACES, zoneQuery, parseZones, zonesAt };
  root.StayMatchInsights = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
