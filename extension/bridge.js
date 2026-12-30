// StayMatch – Brücke: übernimmt Wünsche, Personen, Budget und Viertel-Wertungen aus dem Viertel-Finder ins Plugin.
// Läuft nur auf der StayMatch-Website. Liest dort localStorage (gleiche Herkunft) und speichert lokal im Plugin.
// Nur bekannte Felder mit begrenzter Länge werden übernommen (kein blindes Kopieren der ganzen Seite).
(() => {
  const str = (v, n) => typeof v === 'string' ? v.slice(0, n) : undefined;
  // R7: nur Zahl oder Zahl-Text (true wäre sonst 1)
  const num = (v, lo, hi) => (typeof v === 'number' || (typeof v === 'string' && v.trim() !== '')) && Number.isFinite(+v) && +v >= lo && +v <= hi ? +v : undefined;
  const list = (v, max, fn) => Array.isArray(v) ? v.slice(0, max).map(fn).filter(x => x !== undefined) : undefined;
  // R7-84: nur bekannte Typen und Wünsche. Die Listen stehen hier, weil die Brücke ohne core.js und rank.js läuft;
  // tests/r7-bridge-listen.test.js hält sie gleich mit PRESETS (shared/core.js) und WISHES/REVIEW_WISHES (rank.js).
  const TYPES = ['party', 'chill', 'sights', 'foodie', 'family', 'nature', 'shopping', 'sport', 'culture', 'photos', 'daily', 'romantic', 'nightowl', 'earlybird', 'backpacker', 'luxury', 'locals'];
  const WISHES = ['whole', 'trusted', 'reviews', 'luxury', 'private', 'quiet', 'clean', 'wifi', 'aircon', 'stairs', 'bed', 'asListed'];
  const type = v => TYPES.includes(v) ? v : '';
  // Orte für die Unterkunftsseite: nur Koordinaten [lat, lon] (mit Namen [lat, lon, name]), begrenzt
  const point = v => Array.isArray(v) && num(v[0], -90, 90) !== undefined && num(v[1], -180, 180) !== undefined ? [+v[0], +v[1], ...(str(v[2], 60) ? [str(v[2], 60)] : [])] : undefined;
  function cleanPlaces(p) {
    if (!p || typeof p !== 'object') return undefined;
    const strip = point(p.strip);
    const key = k => typeof k === 'string' && /^[a-z]{2,12}$/.test(k) ? k : null;
    const wants = list(p.wants, 30, key);
    const around = list(p.around, 20, point);
    const cats = p.cats && typeof p.cats === 'object' ? Object.fromEntries(Object.entries(p.cats).slice(0, 14).filter(([k]) => key(k)).map(([k, v]) => [k, list(v, 900, point) || []])) : undefined;
    const radius = num(p.radius, 100, 5000);
    const own = list(p.own, 10, point);
    return Object.fromEntries(Object.entries({ strip, radius, around, wants, cats, own }).filter(([, v]) => v !== undefined));
  }
  /** @returns {Trip | null} */
  function clean(t) {
    if (!t || typeof t !== 'object' || !num(t.savedAt, 1, 1e14)) return null;
    const out = {
      savedAt: +t.savedAt, city: str(t.city, 80), checkin: /^\d{4}-\d{2}-\d{2}$/.test(t.checkin || '') ? t.checkin : undefined,
      arrival: /^([01]\d|2[0-3]):[0-5]\d$/.test(t.arrival || '') ? t.arrival : undefined,
      nights: num(t.nights, 1, 365), budget: num(t.budget, 0, 1e6), currency: str(t.currency, 4),
      checkout: /^\d{4}-\d{2}-\d{2}$/.test(t.checkout || '') ? t.checkout : undefined,
      people: list(t.people, 30, p => p && typeof p === 'object' ? { name: str(p.name, 40) || '', type: type(p.type) } : typeof p === 'string' ? { name: p.slice(0, 40), type: '' } : undefined),
      wishes: list(t.wishes, 30, w => WISHES.includes(w) ? w : undefined),
      places: cleanPlaces(t.places),
      // R7-550: Stationen und Strände aus dem Viertel-Finder, nur Koordinaten
      // zu lange Listen ganz weglassen: ein gekürzter Teil ergäbe falsche „zu weit“-Warnungen
      stations: t.stations?.length > 4000 ? undefined : list(t.stations, 4000, point), beaches: t.beaches?.length > 500 ? undefined : list(t.beaches, 500, point),
      bbox: Array.isArray(t.bbox) && t.bbox.length === 4 && t.bbox.every(x => num(x, -180, 180) !== undefined) ? t.bbox.map(Number) : undefined,
      // R7: ohne Wert (total) ist ein Viertel nutzlos und machte den Passt-Wert NaN
      areas: list(t.areas, 300, a => a && typeof a === 'object' && num(a.total, 0, 100) !== undefined ? Object.fromEntries(Object.entries({
        name: str(a.name, 80), lat: num(a.lat, -90, 90), lon: num(a.lon, -180, 180),
        total: num(a.total, 0, 100), min: num(a.min, 0, 100), minName: str(a.minName, 40),
        spots: list(a.spots, 6, s => s && typeof s === 'object' && ['party', 'chill', 'sights'].includes(s.k) && str(s.name, 60) && num(s.lat, -90, 90) !== undefined && num(s.lon, -180, 180) !== undefined ? { k: s.k, name: str(s.name, 60), lat: +s.lat, lon: +s.lon } : undefined),
        poi: str(a.poi, 60), poiM: num(a.poiM, 0, 5000),
        // A10: Wertung je Mitreisendem, gleiche Reihenfolge wie people; ungültige Einträge → ganze Liste verworfen
        scores: Array.isArray(a.scores) && a.scores.length <= 30 && a.scores.every(x => num(x, 0, 100) !== undefined) ? a.scores.map(Number) : undefined,
      }).filter(([, v]) => v !== undefined)) : undefined),
    };
    return /** @type {Trip} */ (Object.fromEntries(Object.entries(out).filter(([, v]) => v !== undefined)));
  }
  let lastJson = '';
  // R6-148: „tripFrom“ merkt, welche Website-Adresse die Reise geschrieben hat. Nur sie darf sie auch wieder löschen,
  // sonst räumte ein Besuch der zweiten Adresse (ohne Reise) die Reise oder eine importierte Sicherung weg.
  const here = typeof location !== 'undefined' ? location.origin : '';
  const failed = () => { lastJson = ''; };
  function forget(store) {
    lastJson = '';
    if (typeof store.get !== 'function') return;
    Promise.resolve(store.get(['trip', 'tripFrom'])).then(r => { if (r?.trip && r.tripFrom === here) return store.remove(['trip', 'tripFrom']); }).catch(failed);
  }
  function sync() {
    try {
      const raw = localStorage.getItem('sm_trip'), store = chrome.storage.local;
      if (raw === null) return forget(store); // in der Web-App entfernt, gelöscht oder abgelaufen
      const trip = clean(JSON.parse(raw));
      if (!trip) return;
      // Nur schreiben, wenn sich etwas geändert hat: jedes set() der Reise löst in allen Airbnb-Tabs eine Neuberechnung aus
      const json = JSON.stringify(trip);
      if (json === lastJson) return;
      lastJson = json;
      if (typeof store.get !== 'function') { store.set({ trip, tripFrom: here }); return; }
      Promise.resolve(store.get(['trip', 'tripFrom'])).then(r => {
        if (JSON.stringify(r?.trip ?? null) !== json) return store.set({ trip, tripFrom: here });
        if (r.tripFrom !== here) return store.set({ tripFrom: here });
      }).catch(failed);
    } catch {}
  }
  // „Mal was Neues“ (I-652), nur auf Wunsch (sm_fresh): Lage der Unterkünfte, deren Seite du vor mehr als 14 Tagen angesehen hast,
  // als gerundete Koordinaten an die Website geben (keine Titel, keine IDs). Jüngere zählen nicht: das ist die laufende Planung.
  const RECENT_MS = 14 * 864e5;
  function visited() {
    try {
      const done = () => window.dispatchEvent(new Event('staymatch:visited'));
      if (localStorage.getItem('sm_fresh') !== 'true') {
        if (localStorage.getItem('sm_visited') !== null) { localStorage.removeItem('sm_visited'); done(); }
        return;
      }
      Promise.resolve(chrome.storage.local.get(null)).then(all => {
        const seen = new Set();
        for (const [k, v] of Object.entries(all || {})) {
          if (!k.startsWith('l:') || !(v?.visits > 0) || !(Date.now() - (v.visitAt || v.lastSeen) > RECENT_MS)) continue;
          const lat = num(v.lat, -90, 90), lon = num(v.lon, -180, 180);
          if (lat !== undefined && lon !== undefined) seen.add(JSON.stringify([+lat.toFixed(3), +lon.toFixed(3)]));
        }
        localStorage.setItem('sm_visited', `[${[...seen].slice(-500).join(',')}]`);
        done();
      }).catch(() => {});
    } catch {}
  }
  // Preisniveau je Viertel (IDEEN 434): Nachtpreise aus deinen Suchseiten (gerundete Lage, keine Titel, keine IDs) an die Website geben
  function prices() {
    try {
      Promise.resolve(chrome.storage.local.get('areaPrices')).then(r => {
        const list = Object.values(r?.areaPrices || {}).filter(Array.isArray).slice(-600)
          .map(([la, lo, p, c]) => [num(la, -90, 90), num(lo, -180, 180), num(p, 1, 1e7), str(c, 4)])
          .filter(e => e.every(x => x !== undefined));
        const json = list.length ? JSON.stringify(list) : null;
        if (json === localStorage.getItem('sm_prices')) return;
        if (json) localStorage.setItem('sm_prices', json); else localStorage.removeItem('sm_prices');
        window.dispatchEvent(new Event('staymatch:prices'));
      }).catch(() => {});
    } catch {}
  }
  sync();
  visited();
  prices();
  window.addEventListener('staymatch:trip', prices);
  window.addEventListener('staymatch:fresh', visited);
  window.addEventListener('staymatch:trip', sync); // Web-App feuert das nach jeder Suche
  // R7: in einem anderen Tab der Web-App gerechnet → kommt als storage-Event an
  window.addEventListener('storage', e => { if (!e || e.key === 'sm_trip' || e.key === null) sync(); });
  document.documentElement.dataset.staymatchExtension = '1'; // Web-App kann anzeigen: Plugin verbunden
})();
