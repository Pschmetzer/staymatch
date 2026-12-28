// StayMatch Viertel-Finder: Rechnungen rund um die Reise (Anlass, Alter, Rollen, Tagesplan, Orte am Abend, Bewertungen).
// Ohne DOM und in Node testbar (StayMatchTrip). Anzeige in reise-ui.js.
(function (root) {
  // ---------- Anlass-Vorlagen ----------
  // size: Gruppengröße, wenn noch allein geplant wird (sonst bleiben Namen und Anzahl); types: reihum verteilt
  const OCCASIONS = {
    bachelor: { size: 6, types: ['party', 'party', 'nightowl', 'party', 'foodie', 'sights'], wishes: ['whole'] },
    birthday: { size: 5, types: ['foodie', 'party', 'chill', 'sights', 'foodie'], wishes: ['whole'] },
    offsite: { size: 6, types: ['role:work', 'role:meeting', 'role:wifi'], wishes: ['wifi'] },
    family: { size: 2, types: ['family', 'family', 'chill'], wishes: ['whole', 'quiet'], kids: 2 },
    couple: { size: 2, types: ['romantic'], wishes: ['whole', 'quiet'] },
  };
  const MAX_PEOPLE = 30;
  // ---------- Rollen statt Typen (Firmen-Offsite) ----------
  // Wie „Ruhig“ im Kern: Typ chill mit eigenen Gewichten. So bleiben Teilen-Links, Plugin und Wertung unverändert.
  const none = { party: 0, chill: 0, sights: 0, food: 0, transit: 0, shop: 0, sport: 0, kids: 0, arts: 0, photo: 0, lux: 0, clubs: 0, daily: 0, car: 0 };
  const ROLES = {
    work: { ...none, chill: 0.9, food: 0.5, transit: 0.8, daily: 0.4, party: -0.5, clubs: -0.3 }, // ruhig arbeiten: Cafés, Bahn, Versorgung
    meeting: { ...none, transit: 1, food: 0.8, chill: 0.4, sights: 0.2, arts: 0.3, party: -0.2, clubs: -0.2 }, // alle kommen gut hin, Essen danach
    wifi: { ...none, chill: 1, food: 0.3, transit: 0.3, daily: 0.2, party: -0.4, clubs: -0.2 }, // Cafés zum Sitzen
  };
  // 'role:work' → Personen-Felder, sonst null
  const rolePerson = v => { const k = String(v).startsWith('role:') ? String(v).slice(5) : ''; return Object.hasOwn(ROLES, k) ? { type: 'chill', custom: { ...ROLES[k] } } : null; };
  const roleOf = p => (p && p.type === 'chill' && !p.type2 && p.custom && Object.keys(ROLES).find(r => Object.entries(ROLES[r]).every(([k, v]) => (p.custom[k] || 0) === v))) || null;
  // Neue Gruppe für einen Anlass. name(n): Name der n-ten neuen Person. Eigene Regler und Vetos der Personen entfallen mit dem neuen Typ.
  function occasionGroup(id, people, name) {
    const o = Object.hasOwn(OCCASIONS, id) ? OCCASIONS[id] : null;
    if (!o) return null;
    const n = people.length > 1 ? Math.min(people.length, MAX_PEOPLE) : o.size;
    const list = Array.from({ length: n }, (_, i) => {
      const type = o.types[i % o.types.length], who = people[i] ? people[i].name : name(i + 1);
      return { name: who, ...(rolePerson(type) || { type }) };
    });
    return { people: list, wishes: o.wishes, kids: o.kids || 0 };
  }

  // ---------- Altersgerecht: Kinder, Babys, Großeltern ----------
  const lib = () => { if (!root.StayMatch && typeof require === 'function') require('./scoring.js'); return root.StayMatch; };
  // Nächster Ort mit passenden Tags in Metern (Luftlinie), null = keiner
  function nearestM(from, places, ok) {
    let best = Infinity;
    for (const p of places) if (ok(p)) best = Math.min(best, lib().distM(from, p));
    return best === Infinity ? null : Math.round(best);
  }
  const isPharmacy = p => p.kind === 'pharmacy' || !!(p.tags && p.tags.amenity === 'pharmacy');
  const isPlayground = p => !!(p.tags && p.tags.leisure === 'playground');
  const LOUD = 15; // ab so vielen Bars und Clubs im Umkreis kann es abends laut werden
  // Kennzahlen eines Viertels für junge und alte Mitreisende. score 0..100: je höher, desto passender (nur zum Vergleich untereinander).
  function ageFacts(a, places, r, { kids = 0, babys = 0, seniors = 0 } = {}) {
    if (!(kids || babys || seniors)) return null;
    const c = a.counts || {}, bars = (c.party || 0) + (c.clubs || 0), transit = a.nearest ? a.nearest.transit : null;
    const playgrounds = places.filter(p => isPlayground(p) && lib().distM(a, p) <= r).length;
    const pharmacy = nearestM(a, places, isPharmacy);
    const near = (m, good, bad) => m == null ? 0 : Math.max(0, Math.min(1, (bad - m) / (bad - good)));
    const parts = [1 - Math.min(1, bars / (2 * LOUD)), near(pharmacy, 200, 1200)];
    if (kids || babys) parts.push(Math.min(1, playgrounds / 5));
    if (seniors) parts.push(near(transit, 200, 1000));
    return { kids: kids + babys, seniors, bars, loud: bars >= LOUD, playgrounds, pharmacy, transit, score: Math.round(100 * parts.reduce((x, y) => x + y, 0) / parts.length) };
  }

  // ---------- Nachträgliche Bewertung: „Wie zufrieden wart ihr?“ ----------
  const VISIT_MAX = 30, TASTE = 0.6, TASTE_MIN = 0.05;
  const cats = () => Object.keys(lib().CATEGORIES);
  // Gespeicherte Besuche nie blind benutzen
  const cleanVisits = list => (Array.isArray(list) ? list : []).filter(v => v && typeof v.name === 'string' && typeof v.city === 'string' && v.norm && typeof v.norm === 'object'
    && /^\d{4}-\d{2}-\d{2}$/.test(v.checkout)).slice(-VISIT_MAX);
  // Viertel merken (Klick auf Airbnb oder „Wir waren dort“). Gleiches Viertel: Werte erneuern, eine Bewertung bleibt.
  function addVisit(list, city, area, checkout) {
    const all = cleanVisits(list), i = all.findIndex(v => v.city === city && v.name === area.name), old = all[i];
    if (old) all.splice(i, 1);
    const norm = Object.fromEntries(cats().map(k => [k, Math.round((+area.norm[k] || 0) * 100) / 100]));
    return [...all, { city, name: area.name, checkout, norm, ...(old && old.stars ? { stars: old.stars } : {}) }].slice(-VISIT_MAX);
  }
  // Nach der Abreise und noch nicht bewertet; today: JJJJ-MM-TT
  const dueVisit = (list, today) => cleanVisits(list).find(v => !v.stars && v.checkout < today) || null;
  // Gelernter Geschmack aus den Sternen (1–5, 3 = neutral): was ein gelobtes Viertel besonders viel hatte, zählt etwas mehr,
  // was ein enttäuschendes viel hatte, etwas weniger. Höchstens ±0,3 je Kategorie.
  function taste(list) {
    const rated = cleanVisits(list).filter(v => v.stars >= 1 && v.stars <= 5);
    const out = {};
    for (const k of rated.length ? cats() : []) {
      const d = TASTE * rated.reduce((x, v) => x + (v.stars - 3) / 2 * ((+v.norm[k] || 0) - 0.5), 0) / rated.length;
      if (Math.abs(d) >= TASTE_MIN) out[k] = Math.round(d * 100) / 100;
    }
    return { n: rated.length, w: out };
  }
  const withTaste = (w, t) => !t || !t.n ? w : Object.fromEntries(Object.entries({ ...w }).map(([k, v]) => [k, Math.max(-1, Math.min(1, v + (t.w[k] || 0)))]));

  // ---------- Aktivitäten je Tag (Vormittag Sehenswertes, Nachmittag Strand oder Grün, Abend Essen und Bar) ----------
  const DAYS_MAX = 5, BEACH_M = 4000;
  const meanW = (ppl, k) => ppl.length ? ppl.reduce((x, p) => x + ((p.w || {})[k] || 0), 0) / ppl.length : 0;
  // Orte mit Namen um das Viertel, je Ort nur einmal; bekannte (Wikidata) zuerst, dann die näheren
  function around(area, places, r, ok) {
    const seen = new Set();
    return places.filter(p => p.name && p.tags && ok(p) && lib().distM(area, p) <= r)
      .map(p => ({ p, d: lib().distM(area, p) }))
      .sort((a, b) => (b.p.tags.wikidata ? 1 : 0) - (a.p.tags.wikidata ? 1 : 0) || a.d - b.d)
      .map(x => x.p).filter(p => !seen.has(p.name) && seen.add(p.name));
  }
  const is = (key, ...values) => p => values.includes(p.tags[key]);
  const either = (...tests) => p => tests.some(f => f(p));
  const SIGHT = either(is('tourism', 'attraction', 'museum', 'gallery', 'viewpoint'), is('historic', 'monument', 'castle', 'memorial', 'ruins'));
  const PARK = is('leisure', 'park', 'garden');
  // ages wie bei ageFacts. Ergebnis: [{ day, slots: [{ slot, kind, place }] }], ohne doppelte Orte; leere Zeitfenster fallen weg.
  function dayPlan({ area, places, r, ppl, nights = 1, ages = {} }) {
    const near = Math.max(r, 800) * 1.5, kids = !!(ages.kids || ages.babys), seniors = !!ages.seniors;
    const used = new Set();
    const pool = (ok, radius = near) => around(area, places, radius, ok);
    const sights = pool(SIGHT), parks = pool(PARK), food = pool(is('amenity', 'restaurant'));
    const beach = pool(is('natural', 'beach'), BEACH_M), play = pool(either(is('leisure', 'playground'), is('tourism', 'zoo', 'theme_park')));
    const shop = pool(either(is('shop', 'mall', 'department_store'), is('amenity', 'marketplace'))), sport = pool(is('leisure', 'sports_centre'));
    const cafes = pool(is('amenity', 'cafe')), bars = pool(is('amenity', 'bar', 'pub', 'biergarten')), clubs = pool(is('amenity', 'nightclub'));
    const take = list => { const p = list.find(x => !used.has(x.name)); if (p) used.add(p.name); return p; };
    const first = options => { for (const [kind, list] of options) { const place = take(list); if (place) return { kind, place }; } return null; };
    const nightlife = !kids && meanW(ppl, 'party') > 0.2, clubbing = !kids && !seniors && (meanW(ppl, 'clubs') > 0.3 || meanW(ppl, 'party') > 0.7);
    const days = [];
    for (let day = 1; day <= Math.max(1, Math.min(DAYS_MAX, Math.floor(nights) || 1)); day++) {
      const morning = first([['sight', sights], ['park', parks]]);
      const extra = [...(kids ? [['play', play]] : []), ...(meanW(ppl, 'shop') >= 0.3 ? [['shop', shop]] : []), ...(meanW(ppl, 'sport') >= 0.3 ? [['sport', sport]] : [])];
      // Strand jeden zweiten Tag, dazwischen das, was die Gruppe sonst sucht
      const noon = first(day % 2 ? [['beach', beach], ...extra, ['park', parks], ['sight', sights]] : [...extra, ['park', parks], ['beach', beach], ['sight', sights]]);
      const dinner = first([['food', food]]);
      const later = clubbing && day === 2 ? first([['club', clubs], ['bar', bars]]) : nightlife ? first([['bar', bars]]) : first([['cafe', cafes]]);
      const slots = [['morning', morning], ['noon', noon], ['evening', dinner], ['late', kids ? null : later]].filter(x => x[1]).map(([slot, x]) => ({ slot, ...x }));
      if (slots.length) days.push({ day, slots });
    }
    return days;
  }

  // ---------- Tagesroute zu Fuß zwischen Highlights ----------
  const ROUTE_M = 1500;
  // Länge eines Weges von start über die Orte (Luftlinie)
  const pathM = (start, list) => list.reduce((x, p, i) => x + lib().distM(i ? list[i - 1] : start, p), 0);
  // Kurze Reihenfolge: erst immer zum nächsten Ort, dann Kreuzungen auflösen (2-opt). Start bleibt fest, das Ende ist frei.
  function orderStops(start, list) {
    const rest = [...list], out = [];
    for (let at = start; rest.length; at = out[out.length - 1]) {
      let i = 0; rest.forEach((p, j) => { if (lib().distM(at, p) < lib().distM(at, rest[i])) i = j; });
      out.push(...rest.splice(i, 1));
    }
    for (let better = true; better;) {
      better = false;
      for (let i = 0; i < out.length - 1; i++) for (let j = i + 1; j < out.length; j++) {
        const next = [...out.slice(0, i), ...out.slice(i, j + 1).reverse(), ...out.slice(j + 1)];
        if (pathM(start, next) < pathM(start, out) - 1) { out.splice(0, out.length, ...next); better = true; }
      }
    }
    return out;
  }
  // start: Unterkunft (Ankerpunkt) oder Viertelmitte. Gehstrecke = Luftlinie × 1,3; mit Großeltern weniger Stopps und langsamer.
  function walkRoute({ start, places, ages = {} }) {
    const max = ages.seniors ? 4 : ages.kids || ages.babys ? 5 : 7, pace = ages.seniors ? 60 : 80; // m je Minute
    const list = around(start, places, ROUTE_M, either(SIGHT, PARK, is('natural', 'beach'))).slice(0, max);
    if (list.length < 2) return null;
    let at = start, total = 0;
    const stops = orderStops(start, list).map(place => {
      const m = Math.round(lib().distM(at, place) * 1.3), from = at;
      at = place; total += m;
      return { place, from, m, min: Math.max(1, Math.round(m / pace)) };
    });
    return { stops, m: total, min: Math.max(1, Math.round(total / pace)) };
  }

  // ---------- Orte mit Details (Öffnungszeiten, Reservierung, Eintritt): eigene kleine Abfrage um einen Punkt ----------
  // Die Vorab-Daten haben diese Angaben nicht. Abgefragt wird erst auf Knopfdruck, in Gehweite (Clubs und Museen etwas weiter).
  const AROUND = { eat: 800, club: 2000, museum: 2500 };
  function detailsQuery({ lat, lon }) {
    const at = r => `(around:${r},${(+lat).toFixed(4)},${(+lon).toFixed(4)})`;
    return `[out:json][timeout:25];(nwr${at(AROUND.eat)}["amenity"~"^(bar|pub|biergarten|restaurant)$"];nwr${at(AROUND.club)}["amenity"="nightclub"];nwr${at(AROUND.museum)}["tourism"~"^(museum|gallery)$"];);out center 2000;`;
  }
  // Antwort → Orte mit Namen; Entfernung in Metern Luftlinie zum Start
  function parseDetails(json, start) {
    return (json && Array.isArray(json.elements) ? json.elements : []).map(e => {
      const lat = +(e.lat ?? e.center?.lat), lon = +(e.lon ?? e.center?.lon), tags = e.tags || {};
      return Number.isFinite(lat) && Number.isFinite(lon) && tags.name ? { lat, lon, name: String(tags.name), tags } : null;
    }).filter(Boolean).map(p => ({ ...p, m: Math.round(lib().distM(start, p)) })).sort((a, b) => a.m - b.m);
  }
  // Nacheinander die Server probieren
  async function fetchDetails(start, fetcher) {
    const body = 'data=' + encodeURIComponent(detailsQuery(start));
    let error;
    for (const url of (root.StayMatchCore || require('./core.js')).OVERPASS_SERVERS) {
      const ctrl = new AbortController(), timer = setTimeout(() => ctrl.abort(), 30000);
      try {
        const r = await fetcher(url, { method: 'POST', body, signal: ctrl.signal });
        if (!r.ok) throw new Error(String(r.status));
        return parseDetails(await r.json(), start);
      } catch (e) { error = e; } finally { clearTimeout(timer); }
    }
    throw error;
  }
  // Nur http(s): Adressen aus OpenStreetMap kann jede Person eintragen
  const webLink = tags => { const u = String(tags.website || tags['contact:website'] || ''); return /^https?:\/\/[^\s"'<>]+$/i.test(u) ? u : ''; };
  const phoneLink = tags => { const n = String(tags.phone || tags['contact:phone'] || '').split(';')[0].trim(); return /^\+?[\d\s()/.-]{5,25}$/.test(n) ? n : ''; };

  // ---------- Öffnungszeiten (gängiger Teil der OSM-Schreibweise) ----------
  const WEEK = ['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'];
  const DAY = '(?:Mo|Tu|We|Th|Fr|Sa|Su|PH)';
  const RULE = new RegExp(`^(?:(${DAY}(?:-${DAY})?(?:\\s*,\\s*${DAY}(?:-${DAY})?)*)\\s+)?(off|closed|24/7|\\d\\d?:\\d\\d.*)$`);
  const SPAN = /^(\d\d?):(\d\d)(?:-(\d\d?):(\d\d)(\+)?|(\+))$/;
  function daysOf(text) {
    const out = [];
    for (const part of text.split(',')) {
      const [a, b] = part.trim().split('-').map(d => WEEK.indexOf(d));
      if (a < 0) continue; // Feiertage (PH) kennen wir nicht
      for (let d = a; ; d = (d + 1) % 7) { out.push(d); if (b === undefined || b < 0 || d === b) break; }
    }
    return out;
  }
  // Woche als 7 Listen [von, bis] in Minuten (bis > 1440 = nach Mitternacht, null = offenes Ende). null = nicht lesbar.
  function parseHours(value) {
    const text = String(value || '').trim();
    if (!text) return null;
    if (text === '24/7') return WEEK.map(() => [[0, 2880]]);
    const week = WEEK.map(() => []);
    // „;“ ersetzt frühere Angaben derselben Tage, „, Fr 10:00-22:00“ ergänzt weitere Tage
    for (const rule of text.split(new RegExp(`;|,\\s*(?=${DAY}[-\\s,])(?<=\\d\\+?,\\s*)`))) {
      if (!rule.trim()) continue;
      const m = RULE.exec(rule.trim());
      if (!m) return null;
      const days = m[1] ? daysOf(m[1]) : [0, 1, 2, 3, 4, 5, 6];
      let spans = [];
      if (m[2] === '24/7') spans = [[0, 2880]];
      else if (m[2] !== 'off' && m[2] !== 'closed') {
        for (const part of m[2].split(',')) {
          const s = SPAN.exec(part.trim());
          if (!s) return null;
          const from = +s[1] * 60 + +s[2];
          let to = s[3] === undefined ? null : +s[3] * 60 + +s[4];
          if (to !== null && to <= from) to += 1440;
          spans.push([from, to]);
        }
      }
      for (const d of days) week[d] = spans;
    }
    return week;
  }
  const clock = min => `${String(Math.floor(min / 60) % 24).padStart(2, '0')}:${String(min % 60).padStart(2, '0')}`;
  // weekday 0 = Montag; minute ab 0 Uhr dieses Tages (1 Uhr nachts = 1500). null = unbekannt
  function openAt(value, weekday, minute) {
    const week = parseHours(value);
    if (!week) return null;
    const span = week[weekday].find(([from, to]) => minute >= from && (to === null || minute < to));
    return span ? { open: true, until: span[1] === null || span[1] >= 2880 ? '' : clock(span[1]) } : { open: false };
  }

  // ---------- Heute Abend: offene Bars in Laufweite ----------
  const BAR = is('amenity', 'bar', 'pub', 'biergarten');
  // { open: offene Bars, unknown: Bars ohne (lesbare) Öffnungszeiten }
  function tonight(list, weekday, minute, limit = 8) {
    const bars = list.filter(p => BAR(p) && p.m <= AROUND.eat).map(p => ({ ...p, at: openAt(p.tags.opening_hours, weekday, minute) }));
    return { open: bars.filter(p => p.at && p.at.open).slice(0, limit), unknown: bars.filter(p => !p.at).slice(0, 5) };
  }

  // ---------- Restaurants für Gruppen ----------
  const BIG = 5; // ab so vielen lohnt die Reservierung besonders
  // 'yes' | 'required' | 'recommended' → möglich; 'no' → keine; sonst unbekannt
  const booking = t => ['yes', 'required', 'recommended', 'members_only'].includes(t.reservation) ? t.reservation : t.reservation === 'no' ? 'no' : '';
  // Restaurants in Gehweite, die für size Personen am ehesten taugen: genug Plätze eingetragen, Reservierung möglich,
  // erreichbar (Telefon oder Website). Zu kleine (capacity < size) fallen weg, „keine Reservierung“ steht hinten.
  function groupRestaurants(list, size, limit = 8) {
    const rows = list.filter(p => p.tags.amenity === 'restaurant' && p.m <= AROUND.eat).map(p => {
      const seats = /^\d+$/.test(p.tags.capacity || '') ? +p.tags.capacity : null, book = booking(p.tags), reach = !!(phoneLink(p.tags) || webLink(p.tags));
      const score = (seats != null && seats >= size ? 4 : 0) + (book === 'no' ? -4 : book ? 3 : 0) + (reach ? 2 : 0) + (p.tags.outdoor_seating === 'yes' ? 1 : 0);
      return { ...p, seats, book, reach, score };
    }).filter(p => p.seats == null || p.seats >= size);
    return rows.sort((a, b) => b.score - a.score || a.m - b.m).slice(0, limit);
  }

  // ---------- Clubs: Dresscode, Eintritt, Alter, soweit eingetragen ----------
  const feeOf = t => ({ amount: t.charge || (t.fee && !['yes', 'no'].includes(t.fee) ? t.fee : ''), free: t.fee === 'no', paid: t.fee === 'yes' });
  function clubs(list, limit = 8) {
    return list.filter(p => p.tags.amenity === 'nightclub' && p.m <= AROUND.club)
      .map(p => ({ ...p, dress: p.tags.dress_code || '', fee: feeOf(p.tags), age: /^\d{2}$/.test(p.tags.min_age || '') ? +p.tags.min_age : null, hours: p.tags.opening_hours || '' }))
      .slice(0, limit);
  }

  // ---------- Kostenlos: Museen und Galerien, Free-Walking-Tours ----------
  // „no @ (Su[1] 10:00-14:00)“ in fee:conditional = zu diesen Zeiten frei
  const freeWhen = t => String(t['fee:conditional'] || '').split(';').map(s => /^\s*no\s*@\s*\(?([^)]*)\)?\s*$/i.exec(s)).filter(Boolean).map(m => m[1].trim()).filter(Boolean).join('; ');
  // always: immer frei; times: zu bestimmten Zeiten frei; ask: nichts eingetragen, aber mit Website zum Nachsehen
  function freeCulture(list, limit = 8) {
    const spots = list.filter(p => (p.tags.tourism === 'museum' || p.tags.tourism === 'gallery') && p.m <= AROUND.museum).map(p => ({ ...p, when: freeWhen(p.tags) }));
    return {
      always: spots.filter(p => p.tags.fee === 'no').slice(0, limit),
      times: spots.filter(p => p.tags.fee !== 'no' && p.when).slice(0, limit),
      ask: spots.filter(p => !p.tags.fee && !p.when && p.tags.tourism === 'museum' && webLink(p.tags)).slice(0, 4),
    };
  }
  // Touren stehen nicht in OpenStreetMap: Suche im Netz, erst beim Klick
  const tourSearch = city => 'https://duckduckgo.com/?q=' + encodeURIComponent(`free walking tour ${city}`);

  const api = { freeCulture, tourSearch, clubs, BIG, groupRestaurants, detailsQuery, parseDetails, fetchDetails, webLink, phoneLink, parseHours, openAt, tonight, walkRoute, around, dayPlan, cleanVisits, addVisit, dueVisit, taste, withTaste, OCCASIONS, ROLES, rolePerson, roleOf, occasionGroup, ageFacts, nearestM };
  root.StayMatchTrip = Object.assign(root.StayMatchTrip || {}, api); // app-trip.js und app-reise.js ergänzen dasselbe Objekt
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
