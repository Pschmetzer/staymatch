// StayMatch Viertel-Finder: besondere Gruppenreisen (IDEEN 809–813). Zugriff auf den App-Zustand nur über window.SMApp, Helfer aus app-runde.js.
// Netz nur auf Knopfdruck (Ortssuche und OpenStreetMap); die Reiseart selbst bleibt im Browser.
(function (root) {
  const R = root.SMRunde; if (!R) return;
  const { h, t, $ } = R, A = root.SMApp, SM = root.StayMatch;
  const api = {};
  const kinds = [], select = h('select', { id: 'trKind' }, h('option', { value: '' }, t('keine besondere')));
  const body = h('div', { id: 'trBody' });
  const box = h('details', { id: 'reiseart', class: 'xbox' }, h('summary', {}, t('🧳 Besondere Gruppenreise')), h('label', {}, t('Reiseart') + ' ', select), body);
  $('runde').after(box);
  // kind: { id, name, hint, parts: () => [Elemente] }
  const add = kind => { kinds.push(kind); select.append(h('option', { value: kind.id }, kind.name)); if (A.store.get('sm_reiseart', '') === kind.id) { select.value = kind.id; draw(); } };
  function draw() {
    const k = kinds.find(x => x.id === select.value);
    R.tripRenders.clear(); // die Listen der vorigen Reiseart nicht weiter zeichnen
    body.replaceChildren(...(k ? [h('p', { class: 'hint' }, k.hint), ...k.parts()] : []));
  }
  select.onchange = () => { A.store.set('sm_reiseart', select.value); draw(); };
  root.addEventListener('staymatch:render', () => { for (const fn of R.tripRenders) fn(); });
  R.tripRenders = new Set();

  // Gewichte für die ganze Gruppe setzen, mit „Rückgängig“
  const weights = (name, custom) => h('p', {}, h('button', { type: 'button', class: 'btn', 'data-weights': true, onclick: () => {
    A.offerUndo(t('Gewichte für „{name}“ übernommen.', { name }), true);
    A.setPeople(A.people().map(p => ({ ...p, custom: { ...custom }, type2: undefined })));
    A.rescore();
  } }, t('Passende Gewichte für alle übernehmen')));

  // Airbnb nimmt höchstens 16 Gäste je Buchung: große Gruppen auf mehrere Unterkünfte verteilen
  api.split = (total, size) => {
    const n = Math.max(1, Math.min(500, Math.floor(total) || 1)), per = Math.max(1, Math.min(16, Math.floor(size) || 1)), units = Math.ceil(n / per);
    return { n, units, adults: Math.ceil(n / units) };
  };
  const stay = (at, name, city, adults, radius) => SM.airbnbUrl({ lang: root.StayMatchI18n.lang(), lat: +at.lat, lon: +at.lon, name, city, checkin: $('checkin').value, checkout: $('checkout').value, adults, currency: $('currency').value, ...(radius && { radius }) });
  const out = url => ({ href: url, target: '_blank', rel: 'noopener noreferrer' });
  const number = (id, value, max) => h('input', { id, type: 'number', min: 1, max, value, inputmode: 'numeric' });
  const bigGroup = perDefault => {
    const total = number('trTotal', 30, 500), per = number('trPer', perDefault, 16), line = h('p', { id: 'trSplit' }), list = h('ul', { id: 'trLinks' });
    const paint = () => {
      const s = api.split(+total.value, +per.value), v = A.view();
      line.textContent = t('{n} Personen: {units} Unterkünfte mit je bis zu {adults} Personen.', s);
      list.replaceChildren(...(v?.ranked || []).slice(0, 3).map(a => h('li', {}, h('a', out(stay(a, a.name, v.geo.name, s.adults)), t('Unterkünfte für {adults} in {area} ↗', { adults: s.adults, area: a.name })))));
    };
    total.oninput = per.oninput = paint;
    R.tripRenders.add(paint); paint();
    return [h('p', {}, h('label', {}, t('Teilnehmende') + ' ', total), ' ', h('label', {}, t('je Unterkunft') + ' ', per)), line, list,
      h('p', { class: 'hint' }, t('Die Links stehen nach der Suche bereit. Mehrere Unterkünfte nah beieinander bucht ihr am besten nacheinander.'))];
  };
  R.trip = { api, add, weights, bigGroup, stay, out, number };

  add({ id: 'erasmus', name: t('Erasmus und Studienreise'), hint: t('Für ESN-Sektionen und Studierendengruppen: günstig, gut angebunden, abends etwas los.'), parts: () => [
    weights(t('Erasmus und Studienreise'), { party: 0.8, food: 0.7, transit: 1, daily: 0.8, sights: 0.4, chill: 0.2 }),
    h('p', {}, h('button', { type: 'button', class: 'link', id: 'trPerPerson', onclick: () => { $('budgetMode').value = 'pp'; $('budgetMode').dispatchEvent(new root.Event('change', { bubbles: true })); } }, t('Budget pro Person rechnen'))),
    ...bigGroup(6),
    h('p', {}, h('a', out('https://www.esn.org/'), t('Erasmus Student Network (ESN): Sektion vor Ort finden ↗'))),
  ] });
})(typeof window !== 'undefined' ? window : globalThis);

// ---------- Ein Ort statt eines Viertels: Location (IDEEN 810), Festivalgelände (811), Stadion (812) ----------
(function (root) {
  const R = root.SMRunde, T = R?.trip; if (!T) return;
  const { h, t, $ } = R, A = root.SMApp, SM = root.StayMatch, C = root.StayMatchCore;
  // Nur auf Knopfdruck: der eingetippte Ort geht an Nominatim (OpenStreetMap), zusammen mit der Stadt
  async function locate(place) {
    const city = $('city').value.trim(), ask = async q => {
      const r = await fetch(C.nominatimUrl(q, root.StayMatchI18n.lang(), 1));
      if (!r.ok) throw new Error(String(r.status));
      return (await r.json())[0];
    };
    let hit = city && await ask(`${place}, ${city}`);
    if (!hit) { if (city) await new Promise(done => setTimeout(done, 1100)); hit = await ask(place); } // Nominatim: höchstens eine Anfrage je Sekunde
    if (!hit || !Number.isFinite(+hit.lat) || !Number.isFinite(+hit.lon)) return null;
    const parts = C.cleanText(String(hit.display_name || place)).split(',').map(x => x.trim());
    return { lat: +hit.lat, lon: +hit.lon, name: parts[0] || place, town: city || parts[parts.length - 2] || parts[0] };
  }
  // Eingabefeld + Knopf; found(venue, ausgabe) zeigt das Ergebnis
  T.venue = (label, found) => {
    const input = h('input', { id: 'trPlace', type: 'text', maxlength: 120 }), out = h('div', { id: 'trVenue' }), msg = h('p', { id: 'trMsg', role: 'status' });
    let seq = 0;
    const go = async () => {
      const place = input.value.trim(), id = ++seq;
      if (!place) return;
      msg.textContent = t('Suche den Ort …'); out.replaceChildren(); R.tripRenders.clear();
      try {
        const venue = await locate(place);
        if (id !== seq) return;
        msg.textContent = venue ? t('Gefunden: {name}', { name: venue.name }) : t('Ort nicht gefunden. Versuch es mit Straße und Stadt.');
        if (venue) await found(venue, out, () => id === seq);
      } catch (e) { console.debug(e); if (id === seq) msg.textContent = t('Die Ortssuche ist gerade nicht erreichbar. Bitte gleich nochmal versuchen.'); }
    };
    input.onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); go(); } };
    return [h('p', {}, h('label', {}, label + ' ', input), ' ', h('button', { type: 'button', class: 'btn', id: 'trFind', onclick: go }, t('Ort suchen'))), msg, out];
  };

  // Hochzeit: die Location ist das Viertel, die Airbnb-Karte liegt rund um sie
  T.add({ id: 'wedding', name: t('Hochzeit: Unterkünfte für Gäste'), hint: t('Kein Viertel nötig: die Suche liegt direkt rund um die Location.'), parts: () => {
    const radius = h('select', { id: 'trRadius' }, ...[1000, 3000, 8000, 15000].map(m => h('option', { value: m, selected: m === 3000 }, t('bis {km} km', { km: m / 1000 }))));
    const guests = T.number('trGuests', 2, 16);
    let venue = null, box = null;
    const paint = () => {
      if (!venue) return;
      const url = T.stay(venue, venue.name, venue.town, Math.max(1, Math.min(16, +guests.value || 2)), +radius.value);
      const copy = h('button', { type: 'button', class: 'link', id: 'trCopy', onclick: async () => {
        try { await root.navigator.clipboard.writeText(url); copy.textContent = t('✅ Kopiert'); }
        catch { copy.replaceWith(h('input', { class: 'linkbox', readonly: true, value: url, 'aria-label': 'Link' })); }
      } }, t('Link für die Einladung kopieren'));
      box.replaceChildren(h('p', {}, h('a', { id: 'trStay', ...T.out(url) }, t('Unterkünfte rund um {name} bei Airbnb ↗', { name: venue.name }))), h('p', {}, copy));
    };
    radius.onchange = guests.oninput = paint;
    return [h('p', {}, h('label', {}, t('Umkreis') + ' ', radius), ' ', h('label', {}, t('Gäste je Buchung') + ' ', guests)),
      ...T.venue(t('Location der Feier'), (v, out) => { venue = v; box = out; paint(); }),
      h('p', { class: 'hint' }, t('Reisedaten und Währung kommen aus dem Formular oben.'))];
  } });
})(typeof window !== 'undefined' ? window : globalThis);

// ---------- Viertel nach Anbindung ans Gelände ordnen (IDEEN 811 Festival, 812 Auswärtsfahrt) ----------
// „Direkt“ heißt: eine Bus-, Tram- oder Bahnlinie aus OpenStreetMap hält beim Gelände und im Viertel. Fahrpläne kennt StayMatch nicht.
(function (root) {
  const R = root.SMRunde, T = R?.trip; if (!T) return;
  const { h, t, $ } = R, A = root.SMApp, SM = root.StayMatch, C = root.StayMatchCore;
  const AT_VENUE = 800, AT_AREA = 600;
  T.api.linesQuery = (venue, [s, w, n, e]) => `[out:json][timeout:25];node(around:${AT_VENUE},${venue.lat.toFixed(5)},${venue.lon.toFixed(5)})[~"^(public_transport|highway|railway)$"~"^(stop_position|platform|stop|bus_stop|tram_stop|station|halt)$"];rel(bn)["route"~"^(subway|light_rail|tram|train|bus|trolleybus|monorail|ferry)$"];out body;node(r)(${s.toFixed(4)},${w.toFixed(4)},${n.toFixed(4)},${e.toFixed(4)});out skel qt;`;
  // Antwort → Linien mit ihren Haltepunkten; Hin- und Rückrichtung zählen als eine Linie
  T.api.parseLines = json => {
    const els = Array.isArray(json?.elements) ? json.elements : [];
    const nodes = new Map(els.filter(e => e.type === 'node' && Number.isFinite(e.lat) && Number.isFinite(e.lon)).map(e => [e.id, e]));
    const lines = new Map();
    for (const rel of els.filter(e => e.type === 'relation')) {
      const name = C.cleanText(rel.tags?.ref || rel.tags?.name || '').slice(0, 30);
      if (!name) continue;
      const key = `${rel.tags.route} ${name}`, stops = lines.get(key)?.stops || [];
      for (const m of rel.members || []) if (m.type === 'node' && nodes.has(m.ref)) stops.push(nodes.get(m.ref));
      lines.set(key, { name, stops });
    }
    return [...lines.values()];
  };
  // pubs: Auswärtsfahrt zählt neben der Anbindung die Kneipen und Bars
  T.api.rankByVenue = (areas, venue, lines, pubs = false) => areas.map(a => ({
    area: a, dist: SM.distM(a, venue), lines: lines.filter(l => l.stops.some(s => SM.distM(a, s) <= AT_AREA)).map(l => l.name),
    pubs: a.counts?.party || 0,
  })).sort((x, y) => !!y.lines.length - !!x.lines.length
    || (pubs ? (Math.min(y.pubs, 30) / 30 - y.dist / 10000) - (Math.min(x.pubs, 30) / 30 - x.dist / 10000) : x.dist - y.dist)).slice(0, 5);

  const cache = new Map();
  async function fetchLines(q) {
    if (cache.has(q)) return cache.get(q);
    for (const url of C.OVERPASS_SERVERS) {
      const ctrl = new AbortController(), timer = setTimeout(() => ctrl.abort(), 30000);
      try {
        const r = await fetch(url, { method: 'POST', body: 'data=' + encodeURIComponent(q), headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, signal: ctrl.signal });
        if (!r.ok) throw new Error(String(r.status));
        const j = await r.json();
        if (j.remark && !j.elements?.length) throw new Error(j.remark);
        const lines = T.api.parseLines(j);
        cache.set(q, lines);
        return lines;
      } catch (e) { console.debug(e); } finally { clearTimeout(timer); }
    }
    return null;
  }

  T.byVenue = (label, pubs) => T.venue(label, async (venue, out, current) => {
    const areas = A.view()?.okAreas;
    if (!areas?.length) return out.replaceChildren(h('p', { class: 'hint' }, t('Erst oben die Stadt suchen, dann nochmal auf „Ort suchen“.')));
    out.replaceChildren(h('p', {}, t('Suche Linien am Gelände …')));
    const lats = areas.map(a => +a.lat), lons = areas.map(a => +a.lon);
    const lines = await fetchLines(T.api.linesQuery(venue, [Math.min(...lats, venue.lat) - 0.01, Math.min(...lons, venue.lon) - 0.01, Math.max(...lats, venue.lat) + 0.01, Math.max(...lons, venue.lon) + 0.01]));
    if (!current()) return;
    let shown = null;
    const paint = () => {
      const v = A.view(); if (!v || v.okAreas === shown) return;
      shown = v.okAreas;
      const ranked = T.api.rankByVenue(v.okAreas, venue, lines || [], pubs);
      const row = x => {
        const parts = [t('{km} km Luftlinie', { km: (x.dist / 1000).toLocaleString(root.StayMatchI18n.locale(), { maximumFractionDigits: 1 }) })];
        if (x.lines.length) parts.push(t('direkt mit {lines}', { lines: x.lines.slice(0, 5).join(', ') }));
        else if (lines) parts.push(t('keine direkte Linie gefunden'));
        if (pubs) parts.push(t('{n} Kneipen und Bars', { n: x.pubs }));
        const stays = T.stay(x.area, x.area.name, v.geo.name, Math.max(1, Math.min(16, A.people().length)));
        return h('li', {}, h('b', {}, x.area.name), ': ' + parts.join(' · ') + ' ', h('a', T.out(stays), t('Airbnb ↗')));
      };
      out.replaceChildren(...[
        !lines && h('p', { class: 'warn' }, t('Die Linien ließen sich nicht laden. Sortiert nur nach Entfernung.')),
        ranked[0]?.dist > 30000 && h('p', { class: 'warn' }, t('Der Ort liegt weit weg von den Vierteln. Stimmt die Stadt?')),
        h('ol', { id: 'trRank' }, ...ranked.map(row)),
        h('p', { class: 'hint' }, t('Linien und Haltestellen aus OpenStreetMap. Fahrzeiten, Nachtverkehr und Sonderzüge vorher beim Verkehrsbetrieb prüfen.')),
      ].filter(Boolean));
    };
    R.tripRenders.add(paint); paint();
  });

  T.add({ id: 'festival', name: t('Festival'), hint: t('Welche Viertel kommen gut ans Gelände? Zuerst die Stadt suchen, dann das Gelände eintragen.'), parts: () => [
    T.weights(t('Festival'), { transit: 1, food: 0.7, daily: 0.8, chill: 0.6, party: 0.2 }),
    ...T.byVenue(t('Festivalgelände'), false),
  ] });
})(typeof window !== 'undefined' ? window : globalThis);

// ---------- Auswärtsfahrt der Fans (IDEEN 812): Stadion-Anbindung und Kneipen ----------
(function (root) {
  const R = root.SMRunde, T = R?.trip; if (!T) return;
  const { t } = R;
  T.add({ id: 'away', name: t('Auswärtsfahrt zum Spiel'), hint: t('Viertel mit Linie zum Stadion und vielen Kneipen. Zuerst die Stadt suchen, dann das Stadion eintragen.'), parts: () => [
    T.weights(t('Auswärtsfahrt zum Spiel'), { party: 0.9, food: 0.6, transit: 1, sights: 0.2 }),
    ...T.byVenue(t('Stadion'), true),
  ] });
})(typeof window !== 'undefined' ? window : globalThis);

// ---------- Abschlussfahrten und Vereinsreisen (IDEEN 813) ----------
(function (root) {
  const R = root.SMRunde, T = R?.trip; if (!T) return;
  const { h, t } = R;
  T.add({ id: 'club', name: t('Abschlussfahrt und Vereinsreise'), hint: t('Für Klassen, Jahrgänge und Vereine: ruhige Nächte, gute Bahn, viel zu sehen.'), parts: () => [
    T.weights(t('Abschlussfahrt und Vereinsreise'), { transit: 1, sights: 0.9, chill: 0.6, food: 0.5, party: -0.6 }),
    ...T.bigGroup(8),
    h('ul', { id: 'trTips' },
      h('li', {}, t('Bei Airbnb bucht nur, wer volljährig ist. Plant je Unterkunft eine Aufsichtsperson ein.')),
      h('li', {}, t('Fragt vor dem Buchen beim Gastgeber, ob Gruppen und die Zahl der Gäste passen. Feiern sind oft verboten.')),
      h('li', {}, t('Für große Gruppen lohnt der Vergleich mit Jugendherbergen und Hostels, die Gruppenpreise anbieten.'))),
  ] });
})(typeof window !== 'undefined' ? window : globalThis);
