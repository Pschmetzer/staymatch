// StayMatch – sammelt die Unterkünfte der Suchseiten, die DU nacheinander öffnest (Blättern),
// damit alle Seiten gemeinsam gerankt werden. Es wird keine Seite von selbst geladen.
// Reine Funktionen ohne chrome.*, der Speicher liegt in content-search.js.
(function (root) {
  const TTL = 2 * 3600e3, MAX = 300;
  const STALE = 30 * 60e3; // ein so altes „gelesen“ gilt als veraltet: Airbnb ändert Preise
  // R5-94: die eine Liste dieser Parameter (content-common.js nutzt MAP_PARAMS mit).
  // Kartenverschieben und Zoomen: keine neue Suche, das Panel bleibt
  const MAP_PARAMS = ['ne_lat', 'ne_lng', 'sw_lat', 'sw_lng', 'zoom', 'zoom_level', 'center_lat', 'center_lng', 'search_by_map', 'map_toggle', 'viewport_width', 'viewport_height', 'update_selected_filters'];
  // Sammlung: auch Blättern und Sitzungskennungen ändern die Suche selbst nicht
  const PAGING = [...MAP_PARAMS, 'items_offset', 'cursor', 'pagination_search', 'section_offset', 'federated_search_session_id', 'search_type',
    'screen_size', 'page', 'federated_search_id', 'tab_id', 'source', 'search_mode', 'bbox', '_set_bev_on_new_domain'];
  const KEEP = ['id', 'title', 'kind', 'locality', 'rating', 'reviewCount', 'totalPrice', 'currency', 'isTotal',
    'lat', 'lon', 'multiUnit', 'beds', 'bedrooms', 'baths', 'badges', 'pro', 'sleeps', 'priceWord', 'isNew', 'priceStale', 'image', 'images', 'propertyId', 'discounted', 'nightPrice', 'allTotal', 'feesIncluded', 'bedKinds', 'wishlisted', 'monthly', 'maxGuests', 'deal'];

  function poolKey(url) {
    const u = new URL(url);
    for (const k of PAGING) u.searchParams.delete(k);
    u.searchParams.sort();
    return u.origin + u.pathname + '?' + u.searchParams.toString();
  }
  function pageOf(url) {
    const q = new URL(url).searchParams;
    return q.get('items_offset') || q.get('cursor') || q.get('page') || '0';
  }
  const MAX_POOL_IMAGES = 3; // R6-22: Speicher schonen
  const slim = l => Object.fromEntries(KEEP.filter(k => l[k] != null).map(k => [k, k === 'images' ? l[k].slice(0, MAX_POOL_IMAGES) : l[k]]));

  // pool: { key, at, pages: [..], items: { id: slim + page + at (wann gelesen) } } oder null → neuer Stand
  function mergePool(pool, url, listings, now = Date.now()) {
    const key = poolKey(url), page = pageOf(url);
    let p = pool && pool.key === key && now - pool.at < TTL ? pool : { key, at: now, pages: [], items: {} };
    const items = { ...p.items };
    for (const l of listings) if (l.id) items[l.id] = { ...slim(l), page, at: now };
    // R5-123: eine erneut geöffnete Seite ist wieder die jüngste, nicht die mit dem ersten Einfügen
    const pages = [...p.pages.filter(x => x !== page), page];
    // bei Überlauf die ältesten Seiten zuerst verwerfen. R7: nach Seitenreihenfolge, nicht nach Object.keys
    // (das sortiert kurze, numerische Ids immer nach vorn)
    const ids = Object.keys(items);
    if (ids.length > MAX) {
      const cur = new Set(listings.map(l => l.id));
      const age = i => { const k = pages.indexOf(items[i].page); return k < 0 ? -1 : k; };
      const drop = ids.filter(i => !cur.has(i)).sort((a, b) => age(a) - age(b)).slice(0, ids.length - MAX);
      for (const i of drop) delete items[i];
    }
    return { key, at: now, pages, items, ...(p.hidden?.length ? { hidden: p.hidden } : {}) }; // R6-65: ausgeblendete bleiben, solange die Sammlung lebt
  }

  // R7-556: die Sammlung als Datei an Freunde geben und deren Datei mitranken. Sie liegt getrennt unter „friendPool“:
  // so überlebt sie eine neue Suche und wandert nie in die eigene Sammlung oder deren Export zurück.
  const FORMAT = 'staymatch-pool', VERSION = 1;
  const FRIEND_TTL = 7 * 24 * 3600e3, FAR_M = 40e3, MAX_FILE = 5 * 1024 * 1024;
  const NUM = ['rating', 'reviewCount', 'totalPrice', 'lat', 'lon', 'beds', 'bedrooms', 'baths', 'sleeps', 'maxGuests', 'nightPrice', 'allTotal'];
  const FLAG = ['isTotal', 'multiUnit', 'pro', 'priceWord', 'isNew', 'priceStale', 'discounted', 'feesIncluded', 'monthly'];
  const STR = ['title', 'kind', 'locality', 'currency', 'propertyId'];
  const DATE = /^\d{4}-\d{2}-\d{2}$/;
  const day = v => (typeof v === 'string' && DATE.test(v) ? v : '');
  const cdn = v => typeof v === 'string' && v.length < 500 && /^https:\/\/([a-z0-9-]+\.)*muscache\.com\//i.test(v);
  const isObj = v => !!v && typeof v === 'object' && !Array.isArray(v);
  // Die Datei ist fremd: nur bekannte Felder mit passendem Typ. „wishlisted“ (dein Herz bei Airbnb) geht nicht mit.
  function cleanItem(v) {
    if (!isObj(v) || !/^\d{1,20}$/.test(String(v.id ?? ''))) return null;
    const o = { id: String(v.id) };
    for (const k of NUM) if (typeof v[k] === 'number' && Number.isFinite(v[k])) o[k] = v[k];
    for (const k of FLAG) if (typeof v[k] === 'boolean') o[k] = v[k];
    for (const k of STR) if (typeof v[k] === 'string' || (k === 'propertyId' && typeof v[k] === 'number')) o[k] = String(v[k]).slice(0, 300);
    if (Array.isArray(v.badges)) o.badges = v.badges.filter(x => typeof x === 'string').slice(0, 10).map(x => x.slice(0, 60));
    if (isObj(v.bedKinds)) o.bedKinds = Object.fromEntries(['double', 'single', 'sofa', 'bunk', 'other'].filter(k => Number.isFinite(v.bedKinds[k])).map(k => [k, v.bedKinds[k]]));
    if (cdn(v.image)) o.image = v.image;
    if (Array.isArray(v.images)) o.images = v.images.filter(cdn).slice(0, MAX_POOL_IMAGES);
    return o;
  }
  // → Datei-Inhalt oder null, wenn es keine frische Sammlung gibt. Ohne Such-Adresse: nur Reisedaten und Gästezahl.
  function exportPool(pool, now = Date.now()) {
    if (!pool?.key || !(now - pool.at < TTL)) return null;
    const hidden = new Set(pool.hidden || []);
    const items = Object.values(pool.items || {}).filter(x => !hidden.has(x.id)).map(cleanItem).filter(Boolean);
    if (!items.length) return null;
    const q = new URL(pool.key).searchParams;
    return { format: FORMAT, version: VERSION, exportedAt: new Date(now).toISOString(),
      checkin: day(q.get('checkin') || q.get('check_in')), checkout: day(q.get('checkout') || q.get('check_out')), adults: +q.get('adults') || null, items };
  }
  // → null, wenn es keine Pool-Datei ist (dann ist es etwa eine Merkliste); sonst der zu speichernde Stand
  function parsePool(text, now = Date.now()) {
    if (typeof text !== 'string' || text.length > MAX_FILE) return null;
    let j; try { j = JSON.parse(text); } catch { return null; }
    if (!isObj(j) || j.format !== FORMAT) return null;
    const items = Array.isArray(j.items) && j.version === VERSION ? j.items.slice(0, MAX).map(cleanItem).filter(Boolean) : [];
    return { at: now, checkin: day(j.checkin), checkout: day(j.checkout), adults: Number.isInteger(j.adults) && j.adults > 0 ? j.adults : null, items: Object.fromEntries(items.map(x => [x.id, x])) };
  }
  const middle = a => a.sort((x, y) => x - y)[a.length >> 1];
  // Eigene und Freundes-Sammlung zusammen. Gleiche Unterkunft: dein Stand gilt (frischere Preise).
  // reason: 'dates' (andere Reisedaten) oder 'area' (andere Gegend) → nichts von der Datei wird mitgerankt.
  function withFriend(pool, friend, url, now = Date.now()) {
    const none = { items: pool.items, ids: [], reason: null };
    if (!friend?.items || !(now - friend.at < FRIEND_TTL)) return none;
    const q = new URL(url).searchParams;
    if (day(q.get('checkin') || q.get('check_in')) !== friend.checkin || day(q.get('checkout') || q.get('check_out')) !== friend.checkout) return { ...none, reason: 'dates' };
    const located = x => Number.isFinite(x.lat) && Number.isFinite(x.lon);
    const own = Object.values(pool.items).filter(located);
    const centre = own.length ? { lat: middle(own.map(x => x.lat)), lon: middle(own.map(x => x.lon)) } : null;
    const near = x => !centre || !located(x) || root.StayMatchCore.distM(centre, x) <= FAR_M;
    const theirs = Object.values(friend.items);
    const add = theirs.filter(x => !pool.items[x.id] && near(x));
    if (!add.length) return { ...none, reason: theirs.length && !theirs.some(near) ? 'area' : null };
    return { items: { ...pool.items, ...Object.fromEntries(add.map(x => [x.id, x])) }, ids: add.map(x => x.id), reason: null };
  }

  // Preisniveau je Viertel (IDEEN 434): Nachtpreise der gesehenen Suchtreffer mit Lage, je Unterkunft nur der neueste.
  // store: { id: [lat, lon, preis, währung, zeit] }. Unsichere Preise (monatlich, alt, unklare Einheit) zählen nicht.
  const PRICE_TTL = 180 * 864e5, PRICE_MAX = 600;
  function mergePrices(store, listings, nights, now = Date.now()) {
    const out = {};
    for (const [id, e] of Object.entries(store || {})) if (Array.isArray(e) && now - e[4] < PRICE_TTL) out[id] = e;
    for (const l of listings) {
      if (!l.id || !Number.isFinite(l.lat) || !Number.isFinite(l.lon) || !(l.totalPrice > 0) || l.monthly || l.priceStale || l.priceWord === false) continue;
      const night = l.isTotal ? (nights > 0 ? l.totalPrice / nights : null) : l.totalPrice;
      if (night != null) out[l.id] = [+l.lat.toFixed(3), +l.lon.toFixed(3), Math.round(night), l.currency || '€', now];
    }
    const ids = Object.keys(out);
    if (ids.length > PRICE_MAX) for (const id of ids.sort((a, b) => out[a][4] - out[b][4]).slice(0, ids.length - PRICE_MAX)) delete out[id];
    return out;
  }

  root.StayMatchPool = { mergePrices, PRICE_MAX, poolKey, pageOf, mergePool, exportPool, parsePool, withFriend, TTL, FRIEND_TTL, STALE, MAX, MAP_PARAMS };
})(typeof window !== 'undefined' ? window : globalThis);
