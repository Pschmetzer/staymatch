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
    'lat', 'lon', 'multiUnit', 'beds', 'bedrooms', 'baths', 'badges', 'pro', 'sleeps', 'priceWord', 'isNew', 'priceStale', 'image', 'images', 'propertyId', 'discounted', 'nightPrice', 'allTotal', 'feesIncluded', 'bedKinds', 'wishlisted', 'monthly', 'maxGuests'];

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

  root.StayMatchPool = { poolKey, pageOf, mergePool, TTL, STALE, MAX, MAP_PARAMS };
})(typeof window !== 'undefined' ? window : globalThis);
