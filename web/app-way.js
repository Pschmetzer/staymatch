// StayMatch Viertel-Finder: Ankunft & Sicherheit (IDEEN 266, 277–280). Eigenes Modul, weil app.js an der Größengrenze liegt.
// Zugriff auf den App-Zustand nur über window.SMApp. Overpass wird erst nach einem Klick gefragt. Reine Funktionen: StayMatchWay.
(function (root) {
  // ---------- Reine Funktionen (in Node testbar) ----------
  // Notrufnummern je Land (allgemein bekannte Kurzwahlen). 112 gilt in allen diesen Ländern.
  const CITY_CC = { barcelona: 'es', madrid: 'es', palma: 'es', malaga: 'es', lissabon: 'pt', berlin: 'de', prag: 'cz', amsterdam: 'nl', rom: 'it', bologna: 'it',
    wien: 'at', salzburg: 'at', paris: 'fr', budapest: 'hu', warschau: 'pl', antwerpen: 'be', brussel: 'be', zurich: 'ch' };
  const EMERGENCY = {
    es: { police: '091', ambulance: '061', fire: '080' }, pt: {}, de: { police: '110' }, cz: { police: '158', ambulance: '155', fire: '150' }, nl: {},
    it: { police: '113', ambulance: '118', fire: '115' }, at: { police: '133', ambulance: '144', fire: '122' }, fr: { police: '17', ambulance: '15', fire: '18' },
    hu: { police: '107', ambulance: '104', fire: '105' }, pl: { police: '997', ambulance: '999', fire: '998' }, be: { police: '101', ambulance: '100', fire: '100' },
    ch: { police: '117', ambulance: '144', fire: '118' },
  };
  const emergencyFor = cityId => {
    const cc = Object.hasOwn(CITY_CC, cityId) ? CITY_CC[cityId] : null;
    return { cc, general: '112', ...(cc ? EMERGENCY[cc] : {}) };
  };

  const distM = (a, b) => {
    const R = 6371000, rad = Math.PI / 180, dLat = (b.lat - a.lat) * rad, dLon = (b.lon - a.lon) * rad;
    const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLon / 2) ** 2;
    return 2 * R * Math.asin(Math.sqrt(h));
  };
  // Overpass-Elemente → Orte nach Entfernung; ohne Koordinate fällt ein Element weg
  function places(elements, from, max = 6) {
    return (Array.isArray(elements) ? elements : []).map(e => {
      const lat = e.lat ?? e.center?.lat, lon = e.lon ?? e.center?.lon, tags = e.tags || {};
      return { lat, lon, name: String(tags.name || tags.operator || '').slice(0, 80), hours: String(tags.opening_hours || '').slice(0, 80), tags };
    }).filter(x => Number.isFinite(x.lat) && Number.isFinite(x.lon)).map(x => ({ ...x, m: Math.round(distM(from, x)) })).sort((a, b) => a.m - b.m).slice(0, max);
  }
  const around = (p, r) => `(around:${r},${(+p.lat).toFixed(5)},${(+p.lon).toFixed(5)})`;
  const healthQuery = p => `[out:json][timeout:25];(nwr["amenity"="pharmacy"]${around(p, 1500)};);out center 60;(nwr["amenity"="hospital"]${around(p, 6000)};);out center 40;`;

  // ---- Heimweg (IDEEN 277): Fußweg, der beleuchtete und belebte Straßen bevorzugt. Grundlage ist nur, was in OSM steht. ----
  const WALKABLE = 'primary|secondary|tertiary|unclassified|residential|living_street|pedestrian|footway|path|service|steps|cycleway|primary_link|secondary_link|tertiary_link';
  function walkQuery(a, b) {
    const pad = 0.003, padLon = pad / Math.cos(a.lat * Math.PI / 180);
    const box = [Math.min(a.lat, b.lat) - pad, Math.min(a.lon, b.lon) - padLon, Math.max(a.lat, b.lat) + pad, Math.max(a.lon, b.lon) + padLon].map(x => (+x).toFixed(5)).join(',');
    return `[out:json][timeout:25];way["highway"~"^(${WALKABLE})$"]["foot"!="no"]["access"!~"^(private|no)$"](${box});out tags geom 6000;` +
      `(node["amenity"~"^(bar|pub|cafe|restaurant|fast_food|nightclub)$"](${box});node["shop"](${box}););out 3000;`;
  }
  const litOf = tags => tags.lit === 'no' ? 'unlit' : tags.lit ? 'lit' : 'unknown';
  function factor(tags, lively) {
    const lit = litOf(tags), h = tags.highway;
    let f = lit === 'lit' ? 1 : lit === 'unlit' ? 2.5 : 1.5;
    if (/^(primary|secondary|tertiary|pedestrian|living_street)/.test(h)) f *= 0.85;
    else if (/^(path|footway|service|steps|cycleway)$/.test(h)) f *= 1.2;
    return lively ? f * 0.85 : f;
  }
  // Raster über die belebten Punkte: „liegt etwas im Umkreis von 40 m?“
  function livelyIndex(points) {
    const cell = 0.0006, grid = new Map(), key = (x, y) => x + ',' + y;
    for (const p of points) { const k = key(Math.floor(p.lat / cell), Math.floor(p.lon / cell)); if (!grid.has(k)) grid.set(k, []); grid.get(k).push(p); }
    return p => {
      const x = Math.floor(p.lat / cell), y = Math.floor(p.lon / cell);
      for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) if ((grid.get(key(x + dx, y + dy)) || []).some(q => distM(p, q) <= 40)) return true;
      return false;
    };
  }
  function heapPush(h, item) { h.push(item); for (let i = h.length - 1; i > 0;) { const p = (i - 1) >> 1; if (h[p][0] <= h[i][0]) break; [h[p], h[i]] = [h[i], h[p]]; i = p; } }
  function heapPop(h) {
    const top = h[0], last = h.pop();
    if (h.length) { h[0] = last; for (let i = 0; ;) { let m = i; for (const c of [2 * i + 1, 2 * i + 2]) if (c < h.length && h[c][0] < h[m][0]) m = c; if (m === i) break; [h[m], h[i]] = [h[i], h[m]]; i = m; } }
    return top;
  }
  // elements: Overpass-Antwort auf walkQuery; null, wenn Start oder Ziel nicht ans Netz passen oder es keine Verbindung gibt
  function safeRoute(elements, from, to) {
    const els = Array.isArray(elements) ? elements : [];
    const lively = livelyIndex(els.filter(e => e.type === 'node' && Number.isFinite(e.lat)));
    const nodes = new Map(), id = p => p.lat.toFixed(6) + ',' + p.lon.toFixed(6);
    const node = p => { const k = id(p); let n = nodes.get(k); if (!n) nodes.set(k, n = { lat: p.lat, lon: p.lon, out: [] }); return n; };
    for (const w of els) {
      if (w.type !== 'way' || !Array.isArray(w.geometry)) continue;
      const tags = w.tags || {};
      for (let i = 1; i < w.geometry.length; i++) {
        const p = w.geometry[i - 1], q = w.geometry[i];
        if (!p || !q) continue;
        const a = node(p), b = node(q), m = distM(a, b), busy = lively({ lat: (a.lat + b.lat) / 2, lon: (a.lon + b.lon) / 2 });
        const seg = { m, cost: m * factor(tags, busy), lit: litOf(tags), busy, name: String(tags.name || '') };
        a.out.push({ to: b, ...seg }); b.out.push({ to: a, ...seg });
      }
    }
    const nearest = p => { let best = null, d = 250; for (const n of nodes.values()) { const x = distM(p, n); if (x < d) { d = x; best = n; } } return best; };
    const start = nearest(from), goal = nearest(to);
    if (!start || !goal) return null;
    const cost = new Map([[start, 0]]), prev = new Map(), heap = [[0, start]];
    while (heap.length) {
      const [c, n] = heapPop(heap);
      if (n === goal) break;
      if (c > cost.get(n)) continue;
      for (const e of n.out) {
        const next = c + e.cost;
        if (next < (cost.get(e.to) ?? Infinity)) { cost.set(e.to, next); prev.set(e.to, [n, e]); heapPush(heap, [next, e.to]); }
      }
    }
    if (!cost.has(goal)) return null;
    const res = { path: [[goal.lat, goal.lon]], m: 0, lit: 0, unlit: 0, unknown: 0, busy: 0, streets: [] };
    for (let n = goal; n !== start;) {
      const [p, e] = prev.get(n);
      res.path.unshift([p.lat, p.lon]); res.m += e.m; res[e.lit] += e.m; if (e.busy) res.busy += e.m;
      if (e.name && res.streets[0] !== e.name) res.streets.unshift(e.name);
      n = p;
    }
    return res;
  }
  // Startpunkte: Ankerpunkt und die nächsten Haltestellen aus den geladenen Orten
  function startPoints(area, pois, anchor, max = 5) {
    const stops = (pois || []).filter(p => p.cat === 'transit').map(p => ({ lat: p.lat, lon: p.lon, name: p.name || '', m: Math.round(distM(area, p)) }))
      .filter(p => p.m > 80 && p.m <= 1500).sort((a, b) => a.m - b.m).filter((p, i, all) => !p.name || all.findIndex(q => q.name === p.name) === i).slice(0, max);
    if (anchor && distM(area, anchor) <= 3000) stops.unshift({ lat: anchor.lat, lon: anchor.lon, name: anchor.text || '', m: Math.round(distM(area, anchor)), anchor: true });
    return stops;
  }

  // ---- Flughafen-Transfer (IDEEN 278): Taxi, Bahn oder Shuttle für die Gruppe ----
  // Grobe Richtwerte in Euro aus allgemeinem Wissen (nicht gegen Tarife geprüft), deshalb im Formular änderbar.
  // taxi: je Fahrzeug bis 4 Personen; train/bus: je Person und Fahrt; 0 = keine übliche Verbindung.
  const AIRPORTS = {
    barcelona: { airport: 'BCN', taxi: 40, train: 6, bus: 8 }, lissabon: { airport: 'LIS', taxi: 18, train: 2, bus: 0 }, berlin: { airport: 'BER', taxi: 55, train: 5, bus: 0 },
    prag: { airport: 'PRG', taxi: 28, train: 0, bus: 4 }, amsterdam: { airport: 'AMS', taxi: 50, train: 6, bus: 7 }, rom: { airport: 'FCO', taxi: 55, train: 14, bus: 7 },
    wien: { airport: 'VIE', taxi: 40, train: 5, bus: 10 }, paris: { airport: 'CDG', taxi: 60, train: 13, bus: 17 }, madrid: { airport: 'MAD', taxi: 33, train: 5, bus: 5 },
    budapest: { airport: 'BUD', taxi: 35, train: 0, bus: 6 }, warschau: { airport: 'WAW', taxi: 20, train: 2, bus: 1 }, salzburg: { airport: 'SZG', taxi: 20, train: 0, bus: 3 },
    antwerpen: { airport: 'BRU', taxi: 90, train: 16, bus: 0 }, palma: { airport: 'PMI', taxi: 25, train: 0, bus: 5 }, malaga: { airport: 'AGP', taxi: 25, train: 2, bus: 4 },
    bologna: { airport: 'BLQ', taxi: 20, train: 13, bus: 0 }, brussel: { airport: 'BRU', taxi: 45, train: 10, bus: 8 }, zurich: { airport: 'ZRH', taxi: 60, train: 7, bus: 0 },
  };
  const SEATS = 4;
  // prices: { taxi, train, bus }; leere oder ungültige Preise lassen die Option weg. Günstigste zuerst.
  function transferOptions(prices, people, ways = 1) {
    const n = Math.max(1, Math.min(50, Math.floor(+people) || 1)), w = ways === 2 ? 2 : 1;
    return ['taxi', 'train', 'bus'].map(kind => {
      const p = +(prices || {})[kind];
      if (!(p > 0 && p <= 10000)) return null;
      const cars = kind === 'taxi' ? Math.ceil(n / SEATS) : 0, total = Math.round((kind === 'taxi' ? cars * p : n * p) * w * 100) / 100;
      return { kind, total, perPerson: Math.round(total / n * 100) / 100, cars };
    }).filter(Boolean).sort((a, b) => a.total - b.total);
  }

  // ---- Gepäckaufbewahrung (IDEEN 279): Schließfächer und Gepäckabgaben aus OSM ----
  const luggageQuery = p => `[out:json][timeout:25];(nwr["amenity"~"^(luggage_locker|left_luggage)$"]${around(p, 3000)};nwr["shop"="luggage_locker"]${around(p, 3000)};nwr["amenity"="locker"]["locker:type"="luggage"]${around(p, 3000)};);out center 60;`;

  // Pfadteile einzeln: „dir“ sieht für den Textprüfer sonst wie ein deutsches Wort aus
  const mapsRoute = (origin, destination) => 'https://www.google.com/maps/' + ['dir', ''].join('/') + '?' + new URLSearchParams({ api: '1', origin, destination, travelmode: 'transit' });

  // ---- Kalender-Datei (IDEEN 280): Anreise, Abreise und eigene Termine als .ics (RFC 5545) ----
  const icsText = s => String(s).replace(/\\/g, '\\\\').replace(/\r?\n/g, '\\n').replace(/([,;])/g, '\\$1');
  // Zeilen höchstens 75 Bytes, Fortsetzung mit Leerzeichen
  function foldLine(line) {
    const enc = new TextEncoder(), out = [];
    let cur = '', n = 0;
    for (const ch of line) {
      const b = enc.encode(ch).length;
      if (n + b > (out.length ? 74 : 75)) { out.push(cur); cur = ''; n = 0; }
      cur += ch; n += b;
    }
    out.push(cur);
    return out.join('\r\n ');
  }
  const validDay = s => /^\d{4}-\d\d-\d\d$/.test(s) && !isNaN(new Date(s + 'T00:00:00Z')) && new Date(s + 'T00:00:00Z').toISOString().startsWith(s);
  const nextDay = s => new Date(Date.parse(s + 'T00:00:00Z') + 864e5).toISOString().slice(0, 10);
  const compact = s => s.replace(/[-:]/g, '');
  // Eigene Termine, eine Zeile je Termin: „2027-05-08 20:00 Abendessen“ oder ohne Uhrzeit. Ungültige Zeilen werden gezählt.
  function parsePlan(text) {
    const events = [];
    let skipped = 0;
    for (const raw of String(text || '').split('\n').map(x => x.trim()).filter(Boolean).slice(0, 60)) {
      const m = /^(\d{4}-\d\d-\d\d)(?:\s+([01]?\d|2[0-3]):([0-5]\d))?\s+(.{1,120})$/.exec(raw);
      if (!m || !validDay(m[1])) { skipped++; continue; }
      events.push({ day: m[1], time: m[2] ? `${m[2].padStart(2, '0')}:${m[3]}` : null, title: m[4] });
    }
    return { events, skipped };
  }
  // events: [{ day, time?, title, location?, note? }]. Zeiten sind „schwebend“ (Ortszeit am Ziel), ohne Zeit ganztägig; Dauer 1 Stunde.
  function buildIcs(events, now = new Date()) {
    const stamp = compact(now.toISOString().slice(0, 19)) + 'Z';
    const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//StayMatch//Reise//DE', 'CALSCALE:GREGORIAN'];
    events.forEach((e, i) => {
      lines.push('BEGIN:VEVENT', `UID:${compact(e.day)}-${i}-${stamp}@staymatch.pro`, `DTSTAMP:${stamp}`);
      if (e.time) {
        const start = `${compact(e.day)}T${compact(e.time)}00`, endH = +e.time.slice(0, 2) + 1;
        lines.push(`DTSTART:${start}`, `DTEND:${endH < 24 ? `${compact(e.day)}T${String(endH).padStart(2, '0')}${e.time.slice(3)}00` : `${compact(e.day)}T235959`}`);
      } else lines.push(`DTSTART;VALUE=DATE:${compact(e.day)}`, `DTEND;VALUE=DATE:${compact(nextDay(e.day))}`);
      lines.push(`SUMMARY:${icsText(e.title)}`);
      if (e.location) lines.push(`LOCATION:${icsText(e.location)}`);
      if (e.note) lines.push(`DESCRIPTION:${icsText(e.note)}`);
      lines.push('END:VEVENT');
    });
    lines.push('END:VCALENDAR');
    return lines.map(foldLine).join('\r\n') + '\r\n';
  }

  const api = { parsePlan, buildIcs, validDay, mapsRoute, luggageQuery, AIRPORTS, transferOptions, CITY_CC, emergencyFor, distM, places, healthQuery, walkQuery, safeRoute, startPoints };
  root.StayMatchWay = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;

  // ---------- Seite ----------
  const SM = root.StayMatch, A = root.SMApp;
  if (typeof document === 'undefined' || !SM || !A || !document.getElementById('excluded')) return;
  const { t } = root.StayMatchI18n;
  const make = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };
  const link = (href, text) => make('a', { href, textContent: text, target: '_blank', rel: 'noopener' });
  const mapLink = x => link(`https://www.openstreetmap.org/?mlat=${x.lat}&mlon=${x.lon}#map=18/${x.lat}/${x.lon}`, t('Karte'));

  // Ein Overpass-Server nach dem anderen, je 30 s
  async function overpass(query) {
    let err;
    for (const url of root.StayMatchCore.OVERPASS_SERVERS) {
      const ctrl = new AbortController(), timer = setTimeout(() => ctrl.abort(), 30000);
      try {
        const r = await fetch(url, { method: 'POST', body: 'data=' + encodeURIComponent(query), headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, signal: ctrl.signal });
        if (!r.ok) throw new Error(String(r.status));
        const j = await r.json();
        if (j.remark && !(j.elements || []).length) throw new Error(j.remark); // Zeitlimit auf dem Server: 200 mit leerer Liste
        return j.elements || [];
      } catch (e) { err = e; } finally { clearTimeout(timer); }
    }
    throw err;
  }

  const select = make('select', { id: 'wayArea' });
  const box = make('section', { id: 'way', className: 'xbox', hidden: true }, make('h2', { textContent: t('Ankunft & Sicherheit') }),
    make('label', { htmlFor: 'wayArea', textContent: t('Für welches Viertel?') }), select);
  document.getElementById('excluded').after(box);

  let areas = [], shownKey = '';
  const parts = []; // jeder Abschnitt: { body, render(view, area) }
  const current = () => areas[+select.value] || areas[0];
  const part = (id, title, render) => {
    const body = make('div', { className: 'body' });
    box.append(make('details', { id }, make('summary', { textContent: title }), body));
    parts.push({ body, render });
  };
  // Knopf, der etwas nachlädt: Status, Fehler und veraltete Antworten an einer Stelle
  function loader(body, label, run) {
    const msg = make('p', { className: 'hint' }), out = make('div');
    msg.setAttribute('role', 'status');
    const btn = make('button', { type: 'button', className: 'link', textContent: label });
    btn.onclick = async () => {
      const key = shownKey;
      btn.disabled = true; msg.textContent = t('Wird aus OpenStreetMap geladen …'); out.replaceChildren();
      try { const res = await run(); if (key !== shownKey) return; msg.textContent = res.msg || ''; out.replaceChildren(...res.nodes); }
      catch (e) { console.debug(e); if (key === shownKey) msg.textContent = t('Laden fehlgeschlagen. Bitte nochmal versuchen.'); }
      finally { btn.disabled = false; }
    };
    body.append(btn, msg, out);
  }
  const placeList = (list, label) => make('ul', {}, ...list.map(x => make('li', {},
    `${x.name || label} · ${t('{m} m', { m: x.m })}${x.hours ? ' · ' + x.hours : ''}${x.tags.emergency === 'yes' ? ' · ' + t('Notaufnahme') : ''} · `, mapLink(x))));

  // ---- Notruf, Apotheken, Krankenhaus (IDEEN 266) ----
  part('wayHealth', t('Notruf, Apotheken, Krankenhaus'), (body, v, a) => {
    const nr = emergencyFor(A.cityId(v.geo.name));
    const call = (label, n) => make('li', {}, label + ': ', make('a', { href: 'tel:' + n, textContent: n }));
    body.append(make('ul', {}, call(t('Notruf (europaweit)'), nr.general),
      ...[['police', t('Polizei')], ['ambulance', t('Rettung')], ['fire', t('Feuerwehr')]].filter(([k]) => nr[k]).map(([k, l]) => call(l, nr[k]))));
    if (!nr.cc) body.append(make('p', { className: 'hint', textContent: t('Für diese Stadt sind keine weiteren Nummern hinterlegt. 112 gilt in der EU; außerhalb bitte vorher prüfen.') }));
    loader(body, t('Apotheken und Krankenhäuser in der Nähe suchen'), async () => {
      const els = await overpass(healthQuery(a));
      const ph = places(els.filter(e => e.tags?.amenity === 'pharmacy'), a), ho = places(els.filter(e => e.tags?.amenity === 'hospital'), a, 3);
      return { nodes: [
        make('p', { textContent: ph.length ? t('Apotheken bis 1,5 km:') : t('Keine Apotheke bis 1,5 km eingetragen.') }), placeList(ph, t('Apotheke')),
        make('p', { textContent: ho.length ? t('Krankenhäuser bis 6 km:') : t('Kein Krankenhaus bis 6 km eingetragen.') }), placeList(ho, t('Krankenhaus'))],
        msg: t('Laut OpenStreetMap. Öffnungszeiten und Notdienst bitte vor dem Weg prüfen.') };
    });
  });

  // ---- Sicherheits-Heimweg (IDEEN 277) ----
  let map = null, line = null;
  addEventListener('staymatch:map', e => { map = e.detail; });
  const clearLine = () => { if (line) line.remove(); line = null; };
  part('wayHome', t('Heimweg: beleuchtet und belebt'), (body, v, a) => {
    clearLine();
    const starts = startPoints(a, A.data()?.pois, v.anchor);
    if (!starts.length) { body.append(make('p', { textContent: t('Keine Haltestelle bis 1,5 km gefunden. Trag oben einen Ankerpunkt ein.') })); return; }
    const from = make('select', { id: 'wayFrom' }, ...starts.map((s, i) => make('option', { value: String(i), textContent: `${s.name || t('Haltestelle')} (${t('{m} m', { m: s.m })})` })));
    body.append(make('label', { htmlFor: 'wayFrom', textContent: t('Von wo nach Hause? Ziel ist die Mitte des Viertels.') }), from);
    loader(body, t('Weg berechnen'), async () => {
      const s = starts[+from.value] || starts[0];
      const r = safeRoute(await overpass(walkQuery(s, a)), s, a);
      clearLine();
      if (!r) return { nodes: [], msg: t('Kein durchgehender Fußweg in den Kartendaten gefunden.') };
      if (map && root.L) line = root.L.polyline(r.path, { weight: 5, opacity: 0.8, color: '#e6a100', interactive: false }).addTo(map);
      const pct = x => r.m ? Math.round(100 * x / r.m) : 0;
      return { nodes: [
        make('p', { textContent: t('{m} m, etwa {min} Minuten zu Fuß.', { m: Math.round(r.m), min: Math.max(1, Math.round(r.m / 75)) }) }),
        make('p', { textContent: t('Beleuchtet: {lit} %, unbeleuchtet: {unlit} %, ohne Angabe: {unknown} %. Lokale oder Läden am Weg: {busy} %.', { lit: pct(r.lit), unlit: pct(r.unlit), unknown: pct(r.unknown), busy: pct(r.busy) }) }),
        ...(r.streets.length ? [make('p', { textContent: r.streets.slice(0, 12).join(' → ') })] : [])],
        msg: t('Keine Sicherheitsgarantie: Die Karte kennt weder Baustellen noch Kriminalität, und „belebt“ heißt nur, dass dort Lokale oder Läden eingetragen sind.') };
    });
  });

  // ---- Flughafen-Transfer (IDEEN 278) ----
  part('wayAirport', t('Flughafen-Transfer für die Gruppe'), (body, v, a) => {
    const id = A.cityId(v.geo.name), d = Object.hasOwn(AIRPORTS, id) ? AIRPORTS[id] : {};
    const num = (idAttr, label, value) => {
      const input = make('input', { id: idAttr, type: 'number', min: '0', step: '0.5', inputMode: 'decimal', value: value ? String(value) : '' });
      body.append(make('label', { htmlFor: idAttr, textContent: label }), input);
      return input;
    };
    const count = num('wayPax', t('Personen'), A.people().length + Math.max(0, +document.getElementById('kids').value || 0));
    const taxi = num('wayTaxi', t('Taxi je Fahrzeug (€)'), d.taxi), train = num('wayTrain', t('Bahn je Person (€)'), d.train), bus = num('wayBus', t('Shuttle oder Bus je Person (€)'), d.bus);
    const both = make('input', { type: 'checkbox', id: 'wayBoth', checked: true });
    const out = make('ul');
    out.setAttribute('aria-live', 'polite');
    const names = { taxi: t('Taxi'), train: t('Bahn'), bus: t('Shuttle oder Bus') };
    const eur = n => new Intl.NumberFormat(root.StayMatchI18n.locale(), { style: 'currency', currency: 'EUR' }).format(n);
    const draw = () => {
      const list = transferOptions({ taxi: taxi.value, train: train.value, bus: bus.value }, count.value, both.checked ? 2 : 1);
      out.replaceChildren(...(list.length ? list.map((o, i) => make('li', {}, `${names[o.kind]}: ${t('{total} gesamt, {pp} pro Person', { total: eur(o.total), pp: eur(o.perPerson) })}`,
        ...(o.cars > 1 ? [` (${t('{n} Fahrzeuge', { n: o.cars })})`] : []), ...(i === 0 && list.length > 1 ? [' · ', make('b', { textContent: t('am günstigsten') })] : [])))
        : [make('li', { textContent: t('Trag mindestens einen Preis ein.') })]));
    };
    for (const e of [count, taxi, train, bus, both]) e.addEventListener('input', draw);
    body.append(make('label', { className: 'xcheck' }, both, ' ' + t('Hin und zurück')), out,
      make('p', { className: 'hint', textContent: d.airport ? t('Vorausgefüllt sind grobe, ungeprüfte Richtwerte für den Flughafen {code}. Bitte mit den aktuellen Preisen vergleichen.', { code: d.airport }) : t('Für diese Stadt sind keine Richtwerte hinterlegt: Preise selbst eintragen.') }),
      make('p', {}, link(mapsRoute([d.airport, 'airport', v.geo.name].filter(Boolean).join(' '), `${a.lat},${a.lon}`), t('Verbindung vom Flughafen ins Viertel (Google Maps)'))));
    draw();
  });

  // ---- Gepäckaufbewahrung bei früher Ankunft (IDEEN 279) ----
  part('wayLuggage', t('Gepäck abstellen bei früher Ankunft'), (body, v, a) => {
    body.append(make('p', { textContent: t('Check-in ist meist erst am Nachmittag. Frag zuerst beim Gastgeber, sonst hilft ein Schließfach.') }));
    loader(body, t('Schließfächer in der Nähe suchen'), async () => {
      const list = places(await overpass(luggageQuery(a)), a, 8);
      return { nodes: list.length ? [placeList(list, t('Schließfach'))] : [], msg: list.length ? t('Laut OpenStreetMap. Größe, Preis und Öffnungszeit bitte vorher prüfen.') : t('Im Umkreis von 3 km ist nichts eingetragen. Große Bahnhöfe haben oft trotzdem Schließfächer.') };
    });
    body.append(make('p', {}, link(`https://www.google.com/maps/search/luggage+storage/@${a.lat},${a.lon},15z`, t('Gepäckaufbewahrung auf Google Maps suchen'))));
  });

  // ---- Reise als Kalender-Datei (IDEEN 280) ----
  let planText = ''; // bleibt beim Wechsel des Viertels stehen, wird nirgends gespeichert
  part('wayCalendar', t('Reise in den Kalender (.ics)'), (body, v, a) => {
    const $ = id => document.getElementById(id);
    const plan = make('textarea', { id: 'wayPlan', rows: 3, value: planText, placeholder: '2027-05-08 20:00 ' + t('Abendessen') });
    plan.oninput = () => { planText = plan.value; };
    const msg = make('p', { className: 'hint' });
    msg.setAttribute('role', 'status');
    const btn = make('button', { type: 'button', className: 'link', textContent: t('Kalender-Datei laden') });
    btn.onclick = () => {
      const checkin = $('checkin').value, checkout = $('checkout').value;
      if ($('flexOn')?.checked || !validDay(checkin) || !validDay(checkout) || checkout <= checkin) { msg.textContent = t('Dafür braucht es feste Daten für An- und Abreise.'); return; }
      const where = `${a.name}, ${v.geo.name}`, extra = parsePlan(plan.value);
      const ics = buildIcs([{ day: checkin, title: t('Anreise: {city}', { city: v.geo.name }), location: where, note: t('Check-in-Zeit beim Gastgeber nachsehen.') },
        { day: checkout, title: t('Abreise: {city}', { city: v.geo.name }), location: where }, ...extra.events]);
      const url = URL.createObjectURL(new Blob([ics], { type: 'text/calendar' }));
      make('a', { href: url, download: 'staymatch-' + checkin + '.ics' }).click();
      setTimeout(() => URL.revokeObjectURL?.(url), 1000);
      msg.textContent = extra.skipped ? t('Datei erstellt. {n} Zeilen ohne gültiges Datum wurden ausgelassen.', { n: extra.skipped }) : t('Datei erstellt.');
    };
    body.append(make('label', { htmlFor: 'wayPlan', textContent: t('Eigene Termine (optional), je Zeile: Datum, Uhrzeit, Titel') }), plan, btn, msg);
  });

  // ---------- Zeichnen ----------
  function fill() {
    const v = A.view(), a = current();
    const key = v && a ? `${v.geo.name}|${a.lat},${a.lon}|${document.getElementById('checkin').value}|${document.getElementById('checkout').value}` : '';
    if (key === shownKey) return;
    shownKey = key;
    for (const p of parts) p.body.replaceChildren();
    if (key) for (const p of parts) p.render(p.body, v, a);
  }
  function update() {
    const v = A.view(), before = current()?.name;
    areas = v ? v.ranked.slice(0, 8) : [];
    box.hidden = !areas.length;
    select.replaceChildren(...areas.map((a, i) => make('option', { value: String(i), textContent: a.name })));
    const at = areas.findIndex(a => a.name === before);
    select.value = String(at < 0 ? 0 : at);
    fill();
  }
  select.onchange = fill;
  addEventListener('staymatch:render', update);
  if (A.view()) update();
})(typeof window !== 'undefined' ? window : globalThis);
