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

  // Doppelgänger-Stadt (IDEEN 818): Viertel als Anzahlen im Umkreis. Verglichen wird die Wurzel, geteilt durch den Schnitt aller
  // Viertel, damit die vielen Restaurants nicht alles überstimmen. cities: { key: { name, price, areas: [[Name, …Anzahlen]] } }.
  const TWIN_CATS = ['party', 'food', 'chill', 'sights', 'shop', 'arts', 'transit'];
  const profileOf = counts => TWIN_CATS.map(k => counts[k] || 0);
  function scaleOf(cities) {
    const sum = TWIN_CATS.map(() => 0);
    let n = 0;
    for (const c of Object.values(cities)) for (const [, ...v] of c.areas) { n++; v.forEach((x, i) => { sum[i] += Math.sqrt(x); }); }
    return sum.map(x => x / (n || 1) || 1);
  }
  const distance = (a, b, scale) => Math.sqrt(a.reduce((s, x, i) => s + ((Math.sqrt(x) - Math.sqrt(b[i])) / scale[i]) ** 2, 0));
  const closest = (profile, areas, scale) => areas.reduce((best, [name, ...v]) => { const d = distance(profile, v, scale); return !best || d < best.d ? { name, d } : best; }, null);
  // wanted: Profile der besten Viertel hier. Nur Städte, deren Preisindex um mindestens CHEAPER darunter liegt.
  const CHEAPER = 0.1;
  function twinCities(wanted, price, data, skip, max = 3) {
    if (!wanted.length) return [];
    const scale = scaleOf(data);
    return Object.entries(data).filter(([key, c]) => key !== skip && c.price <= price - CHEAPER + 1e-9 && c.areas.length).map(([key, c]) => {
      const hits = wanted.map(p => closest(p, c.areas, scale));
      return { key, name: c.name, price: c.price, area: hits[0].name, d: hits.reduce((s, h) => s + h.d, 0) / hits.length };
    }).sort((a, b) => a.d - b.d).slice(0, max);
  }

  // Empfehlung über Reisen hinweg (IDEEN 819): Charakter eines Viertels relativ zu seiner Stadt (norm, 0..1 in Prozent)
  const likeOf = a => TWIN_CATS.map(k => Math.round((a.norm[k] || 0) * 100));
  const gap = (a, b) => Math.sqrt(a.reduce((s, x, i) => s + (x - (b[i] || 0)) ** 2, 0));
  // liked: [{ q, key, city, name, v }], neueste zuletzt. Je gemochtem Viertel aus einer anderen Stadt (höchstens max) das ähnlichste hier.
  const LIKE_FAR = 90; // darüber ist es nicht mehr ähnlich
  function likedMatches(liked, q, areas, max = 2) {
    const out = [], used = new Set();
    for (const l of [...liked].reverse()) {
      if (l.q === q || out.length >= max) continue;
      let best = null;
      for (const a of areas) { const d = gap(l.v, likeOf(a)); if (!used.has(a) && d <= LIKE_FAR && (!best || d < best.d)) best = { a, d }; }
      if (best) { used.add(best.a); out.push({ liked: l, area: best.a }); }
    }
    return out;
  }

  // Anreise-Art (IDEEN 822). Auto: Parkhäuser im Umkreis (bis PARK_FULL zählen) und Nähe zu Park and Ride. Zug: Nähe zum Bahnhof.
  const PARK_FULL = 3, PR_FAR = 5000, STATION_NEAR = 500, STATION_FAR = 4000;
  const parkingQuery = bbox => { const b = bbox.map(x => (+x).toFixed(4)).join(','); return `[out:csv(::lat,::lon,park_ride;false)][timeout:60];(nwr["amenity"="parking"]["parking"~"^(multi-storey|underground)$"]["access"!~"^(private|customers|no)$"](${b});nwr["amenity"="parking"]["park_ride"]["park_ride"!="no"](${b}););out center qt;`; };
  const stationQuery = bbox => `[out:csv(::lat,::lon,name;false)][timeout:60];nwr["railway"="station"]["station"!~"^(subway|light_rail|monorail|funicular)$"](${bbox.map(x => (+x).toFixed(4)).join(',')});out center qt;`;
  const nearest = (a, list) => list.reduce((best, p) => { const d = SM.distM(a, p); return !best || d < best.d ? { d: Math.round(d), p } : best; }, null);
  function arrivalOf(a, mode, points, r) {
    if (mode === 'train') {
      const s = nearest(a, points);
      return { value: s ? Math.max(0, Math.min(1, (STATION_FAR - s.d) / (STATION_FAR - STATION_NEAR))) : 0, station: s ? { m: s.d, name: s.p.name } : null };
    }
    const pr = p => p.park_ride && p.park_ride !== 'no';
    const garages = points.filter(p => !pr(p)), n = countNear(a, garages, r), g = nearest(a, garages), ride = nearest(a, points.filter(pr));
    return { value: 0.6 * Math.min(1, n / PARK_FULL) + 0.4 * (ride ? Math.max(0, 1 - ride.d / PR_FAR) : 0), garages: n, nearest: g ? g.d : null, ride: ride ? ride.d : null };
  }
  // Hängt den Wert an norm (nicht aufzählbar, wie der Ankerpunkt); ohne Anreise-Art oder Daten verschwindet er wieder
  function annotateArrival(areas, mode, points, r) {
    for (const a of areas) {
      if (a.norm) delete a.norm.arrive;
      a.arrival = (mode === 'car' || mode === 'train') && points && points.length ? arrivalOf(a, mode, points, r) : null;
      if (a.arrival && a.norm) Object.defineProperty(a.norm, 'arrive', { value: a.arrival.value, enumerable: false, configurable: true, writable: true });
    }
    return areas;
  }

  // Ankunftsplan (IDEEN 823). list: [{ name, at: 'JJJJ-MM-TTThh:mm' oder '', how }]. Nach Zeit sortiert, ohne Zeit zuletzt;
  // wait = Minuten, die jemand vor der Person mit dem Schlüssel da ist (sonst 0).
  const stamp = at => (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(at || '') ? Date.parse(at + 'Z') : NaN);
  function arrivalPlan(list, key) {
    const keyAt = stamp((list.find(x => x.name === key) || {}).at);
    return list.map(x => {
      const at = stamp(x.at);
      return { ...x, at: Number.isFinite(at) ? x.at : '', key: x.name === key, wait: x.name !== key && at < keyAt ? Math.round((keyAt - at) / 60000) : 0 };
    }).sort((a, b) => !a.at - !b.at || a.at.localeCompare(b.at)); // ohne Zeit zuletzt
  }

  // Was isst man hier? (IDEEN 824): die häufigsten cuisine-Werte im Umkreis. „regional“ sagt ohne Land nichts.
  const CUISINE_SKIP = new Set(['regional', 'yes', 'no', 'local', 'other', 'international', 'coffee_shop']);
  const cuisineQuery = bbox => `[out:csv(::lat,::lon,cuisine;false)][timeout:60];nwr["amenity"~"^(restaurant|fast_food|cafe)$"]["cuisine"](${bbox.map(x => (+x).toFixed(4)).join(',')});out center qt;`;
  function topCuisines(a, points, r, max = 3, min = 2) {
    const n = new Map();
    for (const p of points) {
      if (SM.distM(a, p) > r) continue;
      // ein Lokal zählt je Küche einmal
      for (const c of new Set(String(p.cuisine || '').toLowerCase().split(';').map(x => x.trim().replace(/ /g, '_')).filter(Boolean)))
        if (!CUISINE_SKIP.has(c)) n.set(c, (n.get(c) || 0) + 1);
    }
    return [...n].filter(([, x]) => x >= min).sort((x, y) => y[1] - x[1] || x[0].localeCompare(y[0])).slice(0, max).map(([c]) => c);
  }

  // Gruppenname aus dem Typ-Mix (IDEEN 825): „Die Feierabend-Kulturtruppe“. Der häufigste Typ gibt das Hauptwort, der zweite den
  // Vorsatz; n würfelt neu (gleiches n, gleicher Name).
  function groupName(people, n = 0) {
    const t = root.StayMatchI18n.t;
    const words = {
      party: [t('Feierabend'), t('Nachtschwärmer')], chill: [t('Hängematten'), t('Siesta')], sights: [t('Stadtplan'), t('Sehenswürdigkeiten')], foodie: [t('Gabel'), t('Feinschmecker')],
      family: [t('Familien'), t('Sandkasten')], nature: [t('Picknick'), t('Frischluft')], shopping: [t('Tragetaschen'), t('Schaufenster')], sport: [t('Turnschuh'), t('Muskelkater')], culture: [t('Kultur'), t('Museums')],
      photos: [t('Schnappschuss'), t('Kamera')], romantic: [t('Kerzenschein'), t('Sonnenuntergangs')], nightowl: [t('Nachteulen'), t('Mondschein')], earlybird: [t('Frühaufsteher'), t('Morgenrot')], backpacker: [t('Rucksack'), t('Hostel')],
      luxury: [t('Champagner'), t('Suiten')], daily: [t('Alltagshelden'), t('Bäcker')],
    };
    const crews = [t('truppe'), t('bande'), t('crew'), t('runde'), t('kommando')];
    const count = new Map();
    for (const p of people) { const k = Object.hasOwn(words, p.type) ? p.type : 'chill'; count.set(k, (count.get(k) || 0) + 1); }
    const [main, side] = [...count].sort((a, b) => b[1] - a[1]).map(([k]) => k);
    const i = Math.abs(Math.floor(n)) || 0;
    const first = side ? words[side][i % 2] : words[main][(i + 1) % 2];
    const second = words[main][side ? Math.floor(i / 2) % 2 : i % 2];
    return t('Die {a}-{b}{crew}', { a: first, b: second, crew: crews[i % crews.length] });
  }

  const api = { groupName, cuisineQuery, topCuisines, arrivalPlan, parkingQuery, stationQuery, arrivalOf, annotateArrival, likeOf, likedMatches, TWIN_CATS, profileOf, scaleOf, distance, closest, twinCities, parsePoints, countNear, risingAreas, risingQuery, yearsAgo };
  root.StayMatchPlan = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
