// StayMatch: Zwischenspeicher der live geladenen Städte (I-148). IndexedDB statt localStorage: viel größer und blockiert die Seite nicht.
// Ohne IndexedDB (alter oder privater Browser) wie früher localStorage, ist der voll, sessionStorage. Ein Eintrag: { t, n, fields, text } (vor R7-165: rows).
(function (root) {
  const PREFIX = 'sm_osm4_', DB = 'sm-cache', STORE = 'cities';
  let dbP = null;
  const gone = new Map(); let cleared = 0; // zählt Löschungen: ein noch laufendes Speichern darf Gelöschtes nicht zurückbringen
  const stamp = key => `${cleared}.${gone.get(key) || 0}`;
  const open = () => dbP || (dbP = new Promise(resolve => {
    try {
      const req = root.indexedDB.open(DB, 1);
      req.onupgradeneeded = () => req.result.createObjectStore(STORE);
      req.onsuccess = () => resolve(req.result);
      req.onerror = req.onblocked = () => resolve(null);
      setTimeout(() => resolve(null), 2000); // Safari lässt open() selten hängen: dann lieber ohne
    } catch { resolve(null); }
  }));
  // Eine Transaktion; liefert das Ergebnis der Anfrage, ohne IndexedDB undefined
  async function tx(mode, fn) {
    const db = await open();
    if (!db) return undefined;
    return new Promise((resolve, reject) => {
      const tr = db.transaction(STORE, mode), req = fn(tr.objectStore(STORE));
      tr.oncomplete = () => resolve(req && req.result);
      tr.onerror = tr.onabort = () => reject(tr.error);
    });
  }
  const parse = v => { try { return JSON.parse(v) || null; } catch { return null; } };

  // I-149: in der Datenbank gzip-gepackt (Stadtdaten schrumpfen auf etwa ein Viertel). Ohne CompressionStream bleibt es Klartext.
  const pipe = (blob, stream) => new Response(blob.stream().pipeThrough(stream)).blob();
  async function pack(json) {
    if (!root.CompressionStream) return json;
    try { return await (await pipe(new Blob([json]), new root.CompressionStream('gzip'))).arrayBuffer(); } catch { return json; }
  }
  async function unpack(data) {
    if (typeof data === 'string') return data; // unkomprimiert gespeichert
    try { return await (await pipe(new Blob([data]), new root.DecompressionStream('gzip'))).text(); } catch { return null; }
  }
  const local = () => { try { return Object.keys(localStorage).filter(k => /^sm_osm\d*_/.test(k)); } catch { return []; } };
  const drop = key => { try { localStorage.removeItem(key); sessionStorage.removeItem(key); } catch {} };
  // Alle Einträge der Datenbank als [Schlüssel, Satz]
  async function records() {
    try {
      // Schlüssel und Sätze aus derselben Transaktion: ein anderer Tab kann nicht dazwischen löschen
      return await tx('readonly', s => { const k = s.getAllKeys(), v = s.getAll(); return { get result() { return k.result.map((key, i) => [key, v.result[i]]); } }; }) || [];
    } catch { return []; }
  }

  async function get(key) {
    let rec; try { rec = await tx('readonly', s => s.get(key)); } catch {}
    const found = [rec && parse(await unpack(rec.data))];
    try { found.push(parse(sessionStorage.getItem(key)), parse(localStorage.getItem(key))); } catch {}
    return found.filter(Boolean).sort((a, b) => b.t - a.t)[0] || null; // der neueste Stand gewinnt
  }

  async function put(key, value, was = stamp(key)) {
    const data = await pack(JSON.stringify(value)), rec = { t: value.t, n: value.n, size: data.byteLength ?? data.length, data };
    for (let i = 0; i < 4; i++) {
      try {
        if (!await open()) return false;
        // nur schreiben, wenn inzwischen nicht gelöscht wurde und nichts Neueres dasteht
        await tx('readwrite', s => { if (was !== stamp(key)) return; const r = s.get(key); r.onsuccess = () => { if (!(r.result && r.result.t > rec.t)) s.put(rec, key); }; });
        return true;
      } catch { // Platz knapp: älteste Stadt löschen, dann erneut versuchen
        const oldest = (await records()).filter(([k]) => k !== key).sort((a, b) => a[1].t - b[1].t)[0];
        if (!oldest) return false;
        try { await tx('readwrite', s => s.delete(oldest[0])); } catch { return false; }
      }
    }
    return false;
  }

  async function set(key, value) {
    const was = stamp(key);
    if (await put(key, value, was)) { drop(key); return; }
    if (was !== stamp(key)) return;
    const v = JSON.stringify(value);
    for (let i = 0; i < 4; i++) {
      try { localStorage.setItem(key, v); return; } catch {
        // älteste Stadt löschen (sm_trip bleibt), dann erneut versuchen
        const oldest = local().filter(k => k.startsWith(PREFIX)).sort((a, b) => (parse(localStorage.getItem(a))?.t || 0) - (parse(localStorage.getItem(b))?.t || 0))[0];
        if (!oldest) break;
        drop(oldest);
      }
    }
    try { sessionStorage.setItem(key, v); } catch {}
  }

  // Beim Start: alte Versionen und abgelaufene Städte entfernen, den Rest aus localStorage in die Datenbank umziehen
  async function prune(maxAge) {
    try { // abgelaufene Antworten der Ortssuche
      const all = geoAll(), keep = Object.entries(all).filter(([, e]) => fresh(e));
      if (!keep.length) root.localStorage.removeItem(GEO_KEY);
      else if (keep.length < Object.keys(all).length) root.localStorage.setItem(GEO_KEY, JSON.stringify(Object.fromEntries(keep)));
    } catch {}
    const expired = t => !(Date.now() - t < maxAge);
    for (const k of local()) {
      const v = k.startsWith(PREFIX) ? parse(localStorage.getItem(k)) : null;
      if (!v || expired(v.t) || !(Array.isArray(v.rows) || typeof v.text === 'string')) drop(k);
    }
    for (const k of local()) { // liegt in sessionStorage ein neuerer Stand (Speicher war voll), zieht der um
      let v; try { v = [parse(localStorage.getItem(k)), parse(sessionStorage.getItem(k))].filter(Boolean).sort((a, b) => b.t - a.t)[0]; } catch {}
      if (v && await put(k, v)) drop(k);
    }
    for (const [k, rec] of await records()) if (expired(rec.t)) { try { await tx('readwrite', s => s.delete(k)); } catch {} }
  }

  // Für „Gespeicherte Städte“: Schlüssel, Name, Zeitpunkt, belegte Größe
  async function list() {
    const out = new Map();
    for (const k of local()) { const v = localStorage.getItem(k), c = parse(v) || {}; out.set(k, { key: k, t: c.t, n: c.n, size: v.length }); }
    for (const [k, rec] of await records()) out.set(k, { key: k, t: rec.t, n: rec.n, size: rec.size });
    return [...out.values()];
  }
  // del/clear: false heißt, die Datenbank hat das Löschen abgebrochen – die Seite darf dann nicht „gelöscht“ melden
  async function del(key) { gone.set(key, (gone.get(key) || 0) + 1); drop(key); try { await tx('readwrite', s => s.delete(key)); return true; } catch { return false; } }
  async function clear() { cleared++; drop(GEO_KEY); for (const k of local()) drop(k); try { await tx('readwrite', s => s.clear()); return true; } catch { return false; } }

  // Ortssuche (Nominatim): die Nutzungsregeln verlangen Zwischenspeichern. Nur gefundene Orte, 30 Tage, höchstens 40 Anfragen.
  const GEO_KEY = 'sm_geo', GEO_URL = 'https://nominatim.openstreetmap.org/search?';
  const GEO_AGE = 30 * 864e5, GEO_MAX = 40, GEO_CHARS = 60_000; // größere Antworten (lange Grenzverläufe) nicht behalten
  const fresh = e => !!e && Date.now() - e.t < GEO_AGE;
  const geoAll = () => parse(root.localStorage.getItem(GEO_KEY)) || {};
  function geoStore(key, body) {
    const list = parse(body);
    if (!Array.isArray(list) || !list.length || body.length > GEO_CHARS) return;
    const all = geoAll(); all[key] = { t: Date.now(), b: body };
    const keep = Object.entries(all).filter(([, e]) => fresh(e)).sort((a, b) => b[1].t - a[1].t).slice(0, GEO_MAX);
    root.localStorage.setItem(GEO_KEY, JSON.stringify(Object.fromEntries(keep)));
  }
  // Umhüllt fetch: nur Anfragen an die Ortssuche, alles andere geht unverändert durch. Ein Treffer fragt nicht beim Server an.
  function geoCache(fetchFn) {
    return async (input, init) => {
      if (typeof input !== 'string' || !input.startsWith(GEO_URL) || init?.signal?.aborted) return fetchFn(input, init);
      const key = `${init?.headers?.['Accept-Language'] || ''} ${input}`, was = cleared;
      let hit; try { hit = geoAll()[key]; } catch {}
      if (fresh(hit)) return new root.Response(hit.b, { status: 200, headers: { 'Content-Type': 'application/json' } });
      const res = await fetchFn(input, init);
      // Speichern nebenbei; wurde inzwischen „alles löschen“ gewählt oder ist der Speicher voll, bleibt es weg
      if (res.ok && res.clone) res.clone().text().then(body => { if (was === cleared) geoStore(key, body); }).catch(() => {});
      return res;
    };
  }

  root.SMCache = { get, set, prune, list, del, clear, geoCache };
})(window);
