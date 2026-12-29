// StayMatch – Import, Merge, Teilen-Export und Schema-Migration (reine Funktionen, kein chrome.*).
// Genutzt von popup.js und options.js. Die Schemaversion steht auch in content-common.js (dort als Kopie, weil Content-Skripte diese Datei nicht laden).
(function (root) {
  const I18n = root.StayMatchI18n || (typeof require === 'function' ? require('./i18n.js') : null);
  const t = (k, v) => I18n.t(k, v);
  const SCHEMA = 2;
  const FORMAT = 'staymatch-merkliste', EXPORT_VERSION = 1;
  const isObj = v => !!v && typeof v === 'object' && !Array.isArray(v);
  // Grenzen für Importdateien (Schutz vor riesigen oder bösartigen Dateien)
  const MAX_FILE_BYTES = 5 * 1024 * 1024, MAX_ENTRIES = 5000, MAX_STR = 5000, MAX_ARR = 200, MAX_KEYS = 200, MAX_DEPTH = 6;
  const BAD_KEYS = new Set(['__proto__', 'constructor', 'prototype']);
  // Fremde Daten auf reines JSON-Gut zurechtstutzen: keine Prototyp-Schlüssel, begrenzte Tiefe, Länge und Anzahl. Liefert undefined, wenn nichts übrig bleibt.
  function sanitizeDeep(v, depth = 0) {
    if (v === null || typeof v === 'boolean') return v;
    if (typeof v === 'number') return Number.isFinite(v) ? v : undefined;
    if (typeof v === 'string') return v.slice(0, MAX_STR);
    if (depth >= MAX_DEPTH) return undefined;
    if (Array.isArray(v)) return v.slice(0, MAX_ARR).map(x => sanitizeDeep(x, depth + 1)).filter(x => x !== undefined);
    if (isObj(v)) {
      const o = {};
      for (const k of Object.keys(v).slice(0, MAX_KEYS)) { if (BAD_KEYS.has(k)) continue; const x = sanitizeDeep(v[k], depth + 1); if (x !== undefined) o[k] = x; }
      return o;
    }
    return undefined;
  }
  // R6-143: Feld-Whitelist. Nur was das Plugin selbst speichert, mit passendem Typ; alles andere in der Datei wird verworfen.
  const num = v => (typeof v === 'number' || (typeof v === 'string' && v.trim() !== '')) && Number.isFinite(+v) ? +v : undefined;
  const flag = v => typeof v === 'boolean' ? v : undefined;
  const str = n => v => typeof v === 'string' ? v.slice(0, n) : undefined;
  const strs = (max, n) => v => Array.isArray(v) ? v.filter(x => typeof x === 'string').slice(0, max).map(x => x.slice(0, n)) : undefined;
  const obj = v => isObj(v) ? sanitizeDeep(v) : undefined;
  // R7-112: Bewertungshinweise als { key, positive, negated, n }; ältere Dateien enthalten noch Texte
  const hintList = v => Array.isArray(v) ? v.map(x => typeof x === 'string' ? x.slice(0, 300)
    : isObj(x) && typeof x.positive === 'boolean' ? pick({ key: str(60), text: str(300), positive: flag, negated: flag, guests: flag, old: flag, n: num }, x) : undefined).filter(x => x !== undefined).slice(0, 30) : undefined;
  const pick = (spec, v) => Object.fromEntries(Object.entries(spec).map(([k, f]) => [k, Object.hasOwn(v, k) ? f(v[k]) : undefined]).filter(([, x]) => x !== undefined));
  const PRICE_DROP = { from: num, to: num, c: str(10), ci: str(10), n: num, t: num };
  const PRICE_POINT = { t: num, p: num, c: str(10), ci: str(10), n: num };
  const BOOKED = { at: num, score: num, checkin: str(10), checkout: str(10), nights: num, people: num, total: num, currency: str(10), why: strs(5, 300), cancel: str(60) };
  const LISTING_FIELDS = {
    title: str(300), kind: str(120), locality: str(120), city: str(120), country: str(60), hostId: str(20),
    rating: num, reviewCount: num, lat: num, lon: num, pricePerNight: num, stayTotal: num, wasPrice: num, photoCount: num, reviewsRead: num, hostReviews: num, hostRating: num,
    beds: num, bedrooms: num, baths: num, sleeps: num, maxGuests: num, visits: num, vote: num, blindVote: num, stars: v => ([1, 2, 3, 4, 5].includes(v) ? v : undefined), voteAt: num, firstSeen: num, lastSeen: num, visitAt: num, schema: num,
    currency: str(10), checkin: str(10), checkout: str(10), note: str(MAX_STR), pro: flag, tasteProfile: str(20),
    hints: hintList, scamSignals: strs(30, 300), luxuryAmenities: strs(30, 60), tags: strs(20, 40),
    reviewDup: obj, houseRules: obj, amenities: obj, cancellation: obj, checkinWindow: obj, hostInfo: obj, touristTax: obj, extra: obj, bedKinds: obj, subRatings: obj,
    roomBadges: obj, badgeLost: v => isObj(v) ? pick({ names: strs(2, 40), at: num }, v) : undefined,
    manual: flag,
    lastMinute: v => flag(v) ?? obj(v) ?? str(300)(v),
    priceDrop: v => v === null ? null : isObj(v) ? pick(PRICE_DROP, v) : undefined, // null: Senkung ist überholt
    priceHistory: v => Array.isArray(v) ? v.filter(isObj).slice(-30).map(e => pick(PRICE_POINT, e)) : undefined,
    booked: v => isObj(v) ? pick(BOOKED, v) : undefined,
    retro: v => isObj(v) && [-1, 0, 1].includes(v.fit) ? pick({ fit: num, at: num, score: num }, v) : undefined,
    finalPrice: v => isObj(v) ? pick({ total: num, currency: str(10), checkin: str(10), checkout: str(10), guests: num, at: num }, v) : undefined,
  };
  // R7-550: Stationen, Strände und abgefragte Fläche der Reise überstehen die Sicherung
  const coords = max => v => Array.isArray(v) && v.length <= max ? v.filter(p => Array.isArray(p) && p.length === 2 && p.every(x => num(x) !== undefined)).map(p => p.map(Number)) : undefined;
  const TRIP_FIELDS = {
    stations: coords(4000), beaches: coords(500), bbox: v => Array.isArray(v) && v.length === 4 && v.every(x => num(x) !== undefined) ? v.map(Number) : undefined,
    savedAt: num, city: str(80), checkin: str(10), checkout: str(10), arrival: str(5), nights: num, budget: num, wishes: strs(30, 40),
    people: v => Array.isArray(v) ? v.slice(0, 30).map(p => isObj(p) ? pick({ name: str(40), type: str(20) }, p) : typeof p === 'string' ? { name: p.slice(0, 40), type: '' } : undefined).filter(Boolean) : undefined,
    areas: v => Array.isArray(v) ? v.filter(isObj).slice(0, 300).map(a => pick({ name: str(80), lat: num, lon: num, total: num, min: num, minName: str(40), poi: str(60), poiM: num, scores: x => Array.isArray(x) && x.length <= 30 && x.every(n => num(n) !== undefined) ? x.map(Number) : undefined, spots: x => Array.isArray(x) ? x.filter(s => isObj(s) && ['party', 'chill', 'sights'].includes(s.k)).slice(0, 6).map(s => pick({ k: str(10), name: str(60), lat: num, lon: num }, s)) : undefined }, a)).filter(a => a.total !== undefined) : undefined,
  };

  // Datei vor dem Lesen auf Größe prüfen (File.size), dann Text liefern
  async function readFileText(file) {
    if (!file) throw new Error(t('imp.noFile'));
    if (file.size > MAX_FILE_BYTES) throw new Error(t('imp.tooBig', { mb: MAX_FILE_BYTES / 1048576 }));
    return file.text();
  }
  // Speicher voll? Chrome meldet „QUOTA_BYTES quota exceeded“ bzw. QuotaExceededError
  const isQuotaError = e => /quota/i.test(String(e?.message || '') + ' ' + String(e?.name || '') + ' ' + (typeof e === 'string' ? e : ''));
  const quotaMsg = () => t('imp.quota');
  async function safeSet(local, obj) {
    try { await local.set(obj); } catch (e) { throw new Error(isQuotaError(e) ? quotaMsg() : t('imp.saveFailed', { msg: String(e?.message || e).slice(0, 120) })); }
  }

  // Alte Einträge (ohne schema) auf den aktuellen Stand heben. Idempotent, verändert das Original nicht.
  // Etiketten („Plan A“): höchstens 5, je 1–20 Zeichen, nur Text, ohne Doppelte
  const cleanTags = t => Array.isArray(t) ? [...new Set(t.filter(x => typeof x === 'string').map(x => x.replace(/[\u0000-\u001f<>]/g, '').trim().slice(0, 20)).filter(Boolean))].slice(0, 5) : [];
  function migrateListing(v) {
    if (!isObj(v)) return v;
    if (v.tags != null) { const t = cleanTags(v.tags); v = t.length ? { ...v, tags: t } : (({ tags, ...r }) => r)(v); }
    if (v.schema >= SCHEMA) return v;
    const o = { ...v, schema: SCHEMA };
    o.visits = Number.isFinite(+o.visits) && +o.visits > 0 ? +o.visits : 1;
    if (o.priceHistory != null && !Array.isArray(o.priceHistory)) delete o.priceHistory;
    if (o.hints != null && !Array.isArray(o.hints)) delete o.hints;
    return o;
  }
  function migrateSettings(s) {
    const o = isObj(s) ? { ...s } : {};
    if (o.schema >= SCHEMA) return o;
    o.schema = SCHEMA;
    if (o.share != null && !isObj(o.share)) delete o.share;
    return o;
  }

  // R7-642/649/650: Budget-Topf, Stammwohnung und gestrichene Schlüsse aus der vollen Sicherung, nur gültige Werte
  function prefsOf(j) {
    const out = {}, p = j.pot, h = j.home, num = v => Number.isFinite(v);
    if (isObj(p) && num(p.total) && p.total > 0 && num(p.nights) && p.nights > 0 && /^\d{4}-\d{2}-\d{2}$/.test(p.from)) out.pot = { total: p.total, nights: p.nights, from: p.from };
    if (isObj(h) && /^\d{1,20}$/.test(String(h.id ?? ''))) out.home = { id: String(h.id), title: String(h.title || '').slice(0, 120), lat: num(h.lat) ? h.lat : null, lon: num(h.lon) ? h.lon : null };
    if (Array.isArray(j.tasteOff)) out.tasteOff = ['price', 'rating', 'kind', 'lux', 'dislike'].filter(k => j.tasteOff.includes(k));
    return out;
  }

  // Datei lesen und prüfen: Kennung und Version, nur gültige Einträge. Wirft Error mit deutscher Meldung.
  function parseImport(text, { isRoomUrl = () => true, isCdnImage = () => true } = {}) {
    let j;
    if (typeof text !== 'string' || text.length > MAX_FILE_BYTES) throw new Error(t('imp.notText'));
    try { j = JSON.parse(text); } catch { throw new Error(t('imp.badJson')); }
    if (!isObj(j)) throw new Error(t('imp.badFormat'));
    if (j.format !== undefined && j.format !== FORMAT) throw new Error(t('imp.wrongKind', { id: String(j.format).slice(0, 30) }));
    if (j.version !== undefined && !(Number.isInteger(j.version) && j.version >= 1)) throw new Error(t('imp.badVersion'));
    if (j.version > EXPORT_VERSION) throw new Error(t('imp.newer', { v: j.version }));
    const src = j.format ? j.listings : (j.listings || j); // ältere Dateien ohne Kennung: Objekt direkt mit Einträgen
    if (!isObj(src)) throw new Error(t('imp.noList'));
    const all = Object.values(src);
    if (all.length > MAX_ENTRIES) throw new Error(t('imp.tooMany', { max: MAX_ENTRIES }));
    const entries = all.filter(v => isObj(v) && /^\d{1,20}$/.test(String(v.id ?? '')))
      .map(v => migrateListing({ ...pick(LISTING_FIELDS, v), id: String(v.id), ...(isCdnImage(v.image) ? { image: String(v.image).slice(0, 1000) } : {}), ...(isRoomUrl(v.url) || (v.manual === true && /^https?:\/\//i.test(String(v.url))) ? { url: String(v.url).slice(0, 1000) } : {}) }));
    return { entries, skipped: all.length - entries.length, friendLikes: isObj(j.friendLikes) ? sanitizeDeep(j.friendLikes) : null, trip: isObj(j.trip) ? pick(TRIP_FIELDS, j.trip) : null, prefs: prefsOf(j) };
  }

  // Zwei Stände derselben Unterkunft zusammenführen: der Eintrag mit neuerem lastSeen liefert die Felder,
  // Notiz, Stimme, Gebucht-Status fehlen dort? Dann zählt der andere. Besuche: Maximum, Preisverlauf: Vereinigung.
  function mergeListing(a, b) {
    if (!a) return b; if (!b) return a;
    const [old, cur] = (a.lastSeen || 0) > (b.lastSeen || 0) ? [b, a] : [a, b]; // cur = neuer
    const out = { ...old };
    for (const [k, v] of Object.entries(cur)) if (!BAD_KEYS.has(k) && v !== undefined && v !== null && !(Array.isArray(v) && !v.length)) out[k] = v;
    if (cur.priceDrop === null) out.priceDrop = null;
    for (const k of ['note', 'booked', 'retro']) if (!cur[k] && old[k]) out[k] = old[k];
    if (!cur.vote && !cur.stars && old.vote) out.vote = old.vote; // 0/fehlt = keine Stimme (3 Sterne sind eine: neutral)
    if (out.stars && Math.sign(out.stars - 3) !== (out.vote || 0)) delete out.stars; // alte Sterne widersprechen der neueren Stimme
    // visits 0 auf beiden Seiten: nur im Suchpanel bewertet, nie besucht
    out.visits = a.visits === 0 && b.visits === 0 ? 0 : Math.max(+a.visits || 0, +b.visits || 0) || 1;
    out.firstSeen = Math.min(...[a.firstSeen, b.firstSeen].filter(Boolean)) || cur.firstSeen || old.firstSeen;
    out.lastSeen = Math.max(a.lastSeen || 0, b.lastSeen || 0) || undefined;
    const ph = new Map();
    for (const e of [...(a.priceHistory || []), ...(b.priceHistory || [])]) if (e && Number.isFinite(e.t)) ph.set(e.t + '|' + e.p, e);
    const hist = [...ph.values()].sort((x, y) => x.t - y.t).slice(-30);
    if (hist.length) out.priceHistory = hist; else delete out.priceHistory;
    for (const k of Object.keys(out)) if (out[k] === undefined) delete out[k];
    return out;
  }

  // Einträge mit vorhandenen zusammenführen und in den Speicher schreiben (local = chrome.storage.local)
  async function applyImport(local, entries) {
    const keys = entries.map(v => 'l:' + v.id);
    const have = keys.length ? await local.get(keys) : {};
    let merged = 0, added = 0;
    const out = {};
    for (const v of entries) {
      const k = 'l:' + v.id, ex = have[k] ? migrateListing(have[k]) : null;
      if (ex) merged++; else added++;
      out[k] = migrateListing(mergeListing(ex, v));
    }
    if (keys.length) await safeSet(local, out);
    return { added, merged };
  }
  // Volle Sicherung (JSON mit Persönlichem): Freundes-Listen zusammenführen, Reise nur übernehmen, wenn keine gespeichert ist
  async function applyExtras(local, parsed) {
    const out = {};
    const cur = await local.get(['friendLikes', 'trip', 'pot', 'home', 'tasteOff']);
    if (parsed.friendLikes) {
      const fl = { ...(cur.friendLikes || {}) };
      for (const [id, names] of Object.entries(parsed.friendLikes).slice(0, 5000)) if (/^\d{1,20}$/.test(id) && Array.isArray(names)) fl[id] = [...new Set([...(fl[id] || []), ...names.filter(n => typeof n === 'string').map(n => n.slice(0, 30))])];
      out.friendLikes = fl;
    }
    for (const [k, v] of Object.entries(parsed.prefs || {})) if (!cur[k]) out[k] = v; // wie bei der Reise: Gespeichertes bleibt
    if (parsed.trip && !cur.trip && Number.isFinite(+parsed.trip.savedAt)) out.trip = parsed.trip;
    if (Object.keys(out).length) await safeSet(local, out);
    return Object.keys(out);
  }

  // Teilen-Export: alles Persönliche raus (Notiz, Gastgeber-Kennung, Preisverlauf mit Reisedaten, Buchung,
  // Reisedaten, Besuchsspuren, fremde Bewertungstexte).
  const PRIVATE_FIELDS = ['note', 'hostId', 'priceHistory', 'priceDrop', 'booked', 'checkin', 'checkout', 'firstSeen', 'lastSeen', 'visitAt', 'visits', 'reviewTexts', 'friendLikes', 'stayTotal', 'wasPrice', 'tags', 'finalPrice', 'retro'];
  function sanitizeListings(ls) {
    return Object.fromEntries(Object.entries(ls || {}).map(([k, v]) => [k, Object.fromEntries(Object.entries(v || {}).filter(([f]) => !PRIVATE_FIELDS.includes(f)))]));
  }
  // R6-134: Bewertungstexte Dritter (mit Namen und Daten) verlassen den Browser in keinem Export, auch nicht in der vollen Sicherung
  const dropReviews = ls => Object.fromEntries(Object.entries(ls || {}).map(([k, v]) => { const { reviewTexts, ...rest } = v || {}; return [k, rest]; }));
  function sanitizeTrip(t) {
    if (!t) return t;
    const { checkin, checkout, arrival, savedAt, ...rest } = t;
    return { ...rest, people: (t.people || []).map(p => ({ type: p?.type })), areas: (t.areas || []).map(({ minName, scores, ...a }) => a) };
  }

  // Lokales Datum (nicht UTC): Tagesgrenze um Mitternacht des Nutzers
  const localDay = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

  // Welche Schlüssel gehören zu welcher Löschart? (persönliche Spuren vollständig)
  const WIPE = {
    verlauf: x => x.startsWith('l:') || ['listings', 'friendLikes', 'friendPool', 'partnerTaste', 'stats', 'tasteIgnore', 'tasteOff', 'home', 'priceLog', 'areaPrices', 'visits', 'remindDone', 'pageStatus', 'pageQuality', 'parserHealth', 'errorLog'].includes(x),
    zwischenspeicher: x => ['lastSearch', 'pageStatus', 'pageQuality', 'parserHealth', 'errorLog', 'printTop', 'pool', 'friendPool', 'quick', 'filters', 'priceLog', 'areaPrices', 'visits', 'updateCheck'].includes(x) || x.startsWith('min:'),
    reise: x => x === 'trip' || x === 'pot' || x === 'tripIgnored',
  };

  root.StayMatchImport = { MAX_FILE_BYTES, MAX_ENTRIES, sanitizeDeep, readFileText, isQuotaError, get QUOTA_MSG() { return quotaMsg(); }, safeSet, cleanTags, SCHEMA, FORMAT, EXPORT_VERSION, migrateListing, migrateSettings, parseImport, mergeListing, applyImport, applyExtras, sanitizeListings, dropReviews, sanitizeTrip, localDay, WIPE, PRIVATE_FIELDS, LISTING_FIELDS };
})(typeof window !== 'undefined' ? window : globalThis);
