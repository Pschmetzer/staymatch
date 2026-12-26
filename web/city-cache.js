// StayMatch: Zwischenspeicher der live geladenen Städte (I-148). IndexedDB statt localStorage: viel größer und blockiert die Seite nicht.
// Ohne IndexedDB (alter oder privater Browser) wie früher localStorage, ist der voll, sessionStorage. Ein Eintrag: { t, n, fields, rows }.
(function (root) {
  const PREFIX = 'sm_osm4_', DB = 'sm-cache', STORE = 'cities';
  let dbP = null;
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
      const keys = await tx('readonly', s => s.getAllKeys()) || [];
      return await Promise.all(keys.map(async k => [k, await tx('readonly', s => s.get(k))]));
    } catch { return []; }
  }

  async function get(key) {
    let rec; try { rec = await tx('readonly', s => s.get(key)); } catch {}
    const found = [rec && parse(await unpack(rec.data))];
    try { found.push(parse(sessionStorage.getItem(key)), parse(localStorage.getItem(key))); } catch {}
    return found.filter(Boolean).sort((a, b) => b.t - a.t)[0] || null; // der neueste Stand gewinnt
  }

  async function put(key, value) {
    const data = await pack(JSON.stringify(value)), rec = { t: value.t, n: value.n, size: data.byteLength ?? data.length, data };
    for (let i = 0; i < 4; i++) {
      try {
        if (!await open()) return false;
        await tx('readwrite', s => s.put(rec, key));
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
    if (await put(key, value)) { drop(key); return; }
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
    const expired = t => !(Date.now() - t < maxAge);
    for (const k of local()) {
      const v = k.startsWith(PREFIX) ? parse(localStorage.getItem(k)) : null;
      if (!v || expired(v.t) || !Array.isArray(v.rows)) drop(k);
    }
    for (const k of local()) { const v = parse(localStorage.getItem(k)); if (v && await put(k, v)) drop(k); }
    for (const [k, rec] of await records()) if (expired(rec.t)) { try { await tx('readwrite', s => s.delete(k)); } catch {} }
  }

  // Für „Gespeicherte Städte“: Schlüssel, Name, Zeitpunkt, belegte Größe
  async function list() {
    const out = new Map();
    for (const k of local()) { const v = localStorage.getItem(k), c = parse(v) || {}; out.set(k, { key: k, t: c.t, n: c.n, size: v.length }); }
    for (const [k, rec] of await records()) out.set(k, { key: k, t: rec.t, n: rec.n, size: rec.size });
    return [...out.values()];
  }
  async function del(key) { drop(key); try { await tx('readwrite', s => s.delete(key)); } catch {} }
  async function clear() { for (const k of local()) drop(k); try { await tx('readwrite', s => s.clear()); } catch {} }

  root.SMCache = { get, set, prune, list, del, clear };
})(window);
