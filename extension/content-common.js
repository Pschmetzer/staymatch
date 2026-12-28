// StayMatch – läuft auf Airbnb-Seiten, die du selbst öffnest.
// Suchseite: bewertet alle sichtbaren Unterkünfte und zeigt die Top 3.
// Unterkunftsseite: merkt sich den Besuch, 👍/👎, Notiz, Bewertungs-Stichworte.
// Keine eigenen Anfragen an Airbnb, kein Abfangen von Airbnb-Daten, alles lokal.
// Dateien (Reihenfolge in manifest.json): core.js, parse.js, rank.js, hints.js, extras.js, pool.js, content-common.js, content-search.js, content-listing.js.
// content-common.js: Speicher, DOM-Helfer, Panel und Router. Die Seiten-Module tragen sich in window.StayMatchContent ein,
// content-listing.js startet zuletzt den Router.
(() => {
  const P = window.StayMatchParse;
  const I18n = window.StayMatchI18n;
  const t = (k, v) => I18n.t(k, v);
  const T = window.__STAYMATCH_TEST__ || {}; // nur in Tests gesetzt (Zeiten kürzen, Funktionen erreichen)
  const REPORT_URL = 'https://github.com/Pschmetzer/staymatch/issues/new';
  // Betrugsverdacht: Schritt-für-Schritt-Hilfe auf der Startseite (nur ein Link, das Plugin lädt dort nichts)
  // R7-552: die Seite in der Sprache der Oberfläche; ohne Referrer, damit sie nicht erfährt, woher man kommt
  const scamHelp = () => h('a', { href: I18n.lang() === 'en' ? 'https://staymatch.pro/en#verdacht' : 'https://staymatch.pro/#verdacht', target: '_blank', rel: 'noopener', referrerpolicy: 'no-referrer' }, t('room.scamHelp'));
  const KEY = id => 'l:' + id;

  // ---------- Speicher (ein Schlüssel pro Unterkunft, damit Tabs sich nicht überschreiben) ----------
  // Schemaversion der gespeicherten Einträge (l:*) und der Einstellungen. Gleiche Regeln wie import.js (Kopie: Content-Skripte laden import.js nicht).
  const SCHEMA = 2;
  function migrateListing(v) {
    if (!v || typeof v !== 'object' || v.schema >= SCHEMA) return v;
    const o = { ...v, schema: SCHEMA };
    o.visits = Number.isFinite(+o.visits) && +o.visits > 0 ? +o.visits : 1;
    if (o.priceHistory != null && !Array.isArray(o.priceHistory)) delete o.priceHistory;
    if (o.hints != null && !Array.isArray(o.hints)) delete o.hints;
    return o;
  }
  async function getListing(id) { const v = (await chrome.storage.local.get(KEY(id)))[KEY(id)]; return v ? migrateListing(v) : null; }
  // Schreibzugriffe je Unterkunft nacheinander (zwei schnelle Klicks in einem Tab überschreiben sich nicht);
  // zwischen Tabs wird direkt vor dem Schreiben frisch gelesen.
  const saveQueues = new Map();
  function saveListing(id, patch) {
    const run = () => doSave(id, patch);
    const p = (saveQueues.get(id) || Promise.resolve()).then(run, run);
    saveQueues.set(id, p);
    p.finally(() => { if (saveQueues.get(id) === p) saveQueues.delete(id); }).catch(() => {});
    return p;
  }
  // Sperre über alle Tabs derselben Herkunft (z. B. alle airbnb.de-Tabs); fehlt die Web-Locks-Schnittstelle oder dauert es zu lang, ohne Sperre weiter.
  // Offen bleibt: Popup ↔ Tab und airbnb.de ↔ airbnb.com (andere Herkunft, eigene Sperren).
  async function withLock(name, fn) {
    const L = typeof navigator !== 'undefined' ? navigator.locks : null;
    if (!L?.request || typeof AbortSignal === 'undefined' || !AbortSignal.timeout) return fn();
    let started = false;
    try { return await L.request(name, { signal: AbortSignal.timeout(2000) }, () => { started = true; return fn(); }); }
    catch (e) { if (started) throw e; return fn(); }
  }
  async function doSave(id, patch) {
    await SMC.ready; // Einstellungen (Pause!) sind geladen, bevor irgendetwas geschrieben wird
    return withLock('staymatch:' + KEY(id), () => doSaveLocked(id, patch));
  }
  // R7-540: Superhost oder Gäste-Favorit vorhanden und jetzt nicht mehr → badgeLost { names, at: erstmals bemerkt }.
  // roomBadges kommt nur von der Unterkunftsseite; null = Abschnitt nicht lesbar, dann bleibt der alte Stand.
  // Gäste-Favorit nur Seite gegen Seite (die Suchkarte schreibt ihn anders), Superhost auch gegen die Suchkarte.
  function trackBadges(old, item) {
    const was = {
      superhost: old.roomBadges?.superhost ?? (old.hostInfo?.superhost || old.badges?.includes('Superhost')),
      favorite: old.roomBadges?.favorite,
    };
    const lost = new Set(old.badgeLost?.names || []);
    const now = {};
    for (const [k, name] of [['superhost', 'Superhost'], ['favorite', window.StayMatchParse.BADGE_FAV]]) {
      const v = item.roomBadges[k];
      if (v === false && was[k]) lost.add(name);
      if (v === true) lost.delete(name);
      now[k] = v ?? was[k] ?? null;
    }
    item.roomBadges = now;
    if (lost.size) item.badgeLost = { names: [...lost], at: old.badgeLost?.at || Date.now() };
    else delete item.badgeLost;
  }
  async function doSaveLocked(id, patch) {
    if (!alive()) return { id, ...patch };
    const old = (await getListing(id)) || { id, firstSeen: Date.now(), visits: 0 };
    const item = { ...old, ...patch, id, lastSeen: Date.now(), schema: SCHEMA };
    if (patch.roomBadges) trackBadges(old, item);
    // Sterne und 👍/👎 widersprechen sich nie: eine neue Stimme ohne Sterne verwirft unpassende Sterne (4–5 = 👍, 1–2 = 👎, 3 = neutral)
    if (patch && 'vote' in patch && !('stars' in patch) && item.stars && Math.sign(item.stars - 3) !== (item.vote || 0)) delete item.stars;
    if (!item.stars) delete item.stars;
    // R6-135: früher gespeicherte Bewertungstexte beim nächsten Schreiben durch die Zählung ersetzen
    if (item.reviewTexts) { item.reviewDup ||= window.StayMatchRank.reviewDupStats(item.reviewTexts); delete item.reviewTexts; }
    // R7 E: Spuren-Pause (Popup): nichts speichern, also auch kein „schon gesehen“. Ausnahme: was du ausdrücklich klickst (👍/👎, Notiz, gebucht)
    const explicit = patch && ('vote' in patch || 'stars' in patch || 'note' in patch || 'booked' in patch || 'tags' in patch);
    if (isPaused() && !explicit) return { ...old, ...patch, id, paused: true }; // ohne neuen lastSeen
    try { await chrome.storage.local.set({ [KEY(id)]: item }); cacheChange(KEY(id), item); }
    catch (e) { console.debug('StayMatch: Speichern fehlgeschlagen (Speicher voll?)', e); SMC.saveFailed = true; storageWarning(e); return { ...item, failed: true }; }
    return item;
  }
  // Seitenstatus fürs Popup (Zahlen, keine Inhalte); nur schreiben, wenn sich etwas geändert hat. Fehler still ignorieren.
  let lastStatusJson = '';
  function reportStatus(st) {
    try {
      const j = JSON.stringify({ ...st, at: undefined });
      if (j === lastStatusJson) return; lastStatusJson = j;
      chrome.storage.local.set({ pageStatus: { ...st, at: Date.now() } }).catch?.(() => {});
    } catch {}
  }
  // R5-174: Wie vollständig wurde gelesen? Nur Zahlen, nur lokal: letzte Seite (pageQuality) und je Tag (parserHealth, 14 Tage).
  // Fehlende Felder je Unterkunft als Bitmaske; ein erneutes Lesen am selben Tag überschreibt sie (nachgeladene Preise zählen dann).
  const HEALTH_DAYS = 14;
  async function recordQuality(rows) {
    if (isPaused() || !rows.length) return;
    try {
      const gaps = l => [l.totalPrice ?? l.pricePerNight, l.rating, l.beds ?? l.bedrooms, l.lat].reduce((m, v, i) => m | (v == null ? 1 << i : 0), 0);
      const sum = masks => ({ n: masks.length, price: masks.filter(m => m & 1).length, stars: masks.filter(m => m & 2).length, beds: masks.filter(m => m & 4).length, coords: masks.filter(m => m & 8).length });
      const at = Date.now(), day = new Date(at).toISOString().slice(0, 10);
      const { parserHealth: h0 } = await chrome.storage.local.get('parserHealth');
      const ids = h0?.today?.day === day ? { ...h0.today.ids } : {};
      for (const l of rows) if (l.id && (l.id in ids || Object.keys(ids).length < 1000)) ids[l.id] = gaps(l);
      const days = Object.fromEntries(Object.entries({ ...(h0?.days || {}), [day]: sum(Object.values(ids)) }).sort().slice(-HEALTH_DAYS));
      await chrome.storage.local.set({ pageQuality: { at, ...sum(rows.map(gaps)) }, parserHealth: { today: { day, ids }, days } });
    } catch {}
  }
  const isPaused = () => settings.pauseUntil > Date.now();
  // Nr. 200: Fehler beim Lesen einer Seite nur lokal merken (die letzten 20), ansehen und leeren auf der Selbsttest-Seite.
  // Ohne Adressen und lange Zahlen (Unterkunfts-Nummern); nichts wird gesendet.
  const ERRORS = 20;
  let errorQueue = Promise.resolve();
  function logError(where, e) {
    console.debug('StayMatch:', e);
    const msg = String(e?.message || e).replace(/\bhttps?:\/\/\S+/g, '…').replace(/\d{5,}/g, '#').slice(0, 200);
    errorQueue = errorQueue.then(async () => {
      if (isPaused() || !chrome.runtime?.id) return;
      const { errorLog } = await chrome.storage.local.get('errorLog');
      const list = Array.isArray(errorLog) ? errorLog : [], last = list.at(-1);
      const same = last && last.where === where && last.msg === msg;
      const entry = { at: Date.now(), where, msg, n: same ? (last.n || 1) + 1 : 1 };
      await chrome.storage.local.set({ errorLog: [...(same ? list.slice(0, -1) : list), entry].slice(-ERRORS) });
    }).catch(() => {});
  }
  // Sichtbare Meldung (einmal je Seite), wenn Speichern scheitert: sonst glaubt man, Notiz oder 👍 seien gesichert
  let warned = false;
  function storageWarning(e) {
    if (warned) return; warned = true;
    const quota = /quota/i.test(String(e?.message || e));
    try {
      panel('sm-storage', quota ? t('panel.storage.fullTitle') : t('panel.storage.failedTitle'), [
        h('div', { class: 'err', role: 'alert' }, h('b', {}, t('panel.storage.unsaved')), h('div', {}, quota ? t('panel.storage.full') : t('panel.storage.denied')))]);
      SMC.say?.(t('panel.storage.say'));
    } catch {}
  }
  // R6-137: den ganzen Speicher nur einmal je Seite lesen; danach hält onChanged den Verlauf im Arbeitsspeicher aktuell
  // (eigene Schreibzugriffe, andere Tabs, Popup). Ohne onChanged wird jedes Mal gelesen.
  let listingCache = null; // Promise auf Map Schlüssel → Eintrag
  let loaded = null; // dieselbe Map, sobald gelesen (für flushListing, das nicht warten darf)
  function cacheChange(key, value) {
    listingCache?.then(m => { if (value === undefined) m.delete(key); else m.set(key, value); }).catch(() => {});
  }
  chrome.storage.onChanged?.addListener((ch, area) => {
    if (area && area !== 'local') return;
    for (const [k, c] of Object.entries(ch)) if (k.startsWith('l:')) cacheChange(k, c.newValue);
  });
  async function allListings() {
    let pending = listingCache;
    if (!pending) {
      pending = chrome.storage.local.get(null).then(all => (loaded = new Map(Object.entries(all).filter(([k]) => k.startsWith('l:')))));
      if (chrome.storage.onChanged) { listingCache = pending; pending.catch(() => { listingCache = null; }); } else loaded = null;
    }
    return [...(await pending).values()].map(migrateListing);
  }
  // R6-140: beim Verlassen der Seite bleibt keine Zeit für „lesen, dann schreiben“: ein einziger Aufruf, sofort.
  // Grundlage ist der aktuelle Stand im Arbeitsspeicher (sonst der übergebene). Nur für ausdrücklich Getipptes (Notiz).
  function flushListing(id, patch, fallback) {
    if (!alive()) return;
    const base = loaded?.get(KEY(id)) || fallback || {};
    const item = { ...migrateListing(base), ...patch, id, lastSeen: Date.now(), schema: SCHEMA };
    delete item.reviewTexts;
    cacheChange(KEY(id), item);
    chrome.storage.local.set({ [KEY(id)]: item }).catch?.(e => console.debug('StayMatch:', e));
  }
  // Nach dem Abreisetag gilt die Reise nicht mehr und wird gelöscht (mit den Namen der Mitreisenden)
  async function getTrip() {
    const trip = (await chrome.storage.local.get('trip')).trip || null;
    if (!window.StayMatchCore.tripOver(trip)) return trip;
    await chrome.storage.local.remove(['trip', 'tripFrom']);
    return null;
  }
  // „ignorieren“ im Panel merkt sich genau diesen Stand der Reise: eine neu gespeicherte Reise gilt wieder
  const tripKey = trip => [trip?.savedAt, trip?.city, trip?.checkin].map(x => x ?? '').join('|');

  // R6-86: zuletzt fokussiertes Element der Seite (nicht unseres), damit „Schließen“ den Fokus dorthin zurückgibt
  const ofPage = el => !!el && el !== document.body && el !== document.documentElement && !el.closest?.('[data-staymatch]');
  let pageFocus = ofPage(document.activeElement) ? document.activeElement : null;
  document.addEventListener('focusin', e => { if (ofPage(e.target)) pageFocus = e.target; }, true);
  // IDEEN 561: ✕ gilt für diese Seite (Suche samt Blättern und Kartenschieben bzw. Unterkunft), nicht nur bis zum nächsten Neuaufbau
  const closedOn = new Map();
  const pageId = () => P.ROOM_RE.test(location.pathname) ? location.pathname : window.StayMatchPool.poolKey(location.href);
  const reopen = id => closedOn.delete(id);
  function closePanel(id) {
    closedOn.set(id, pageId());
    const el = document.getElementById(id);
    if (!el) return;
    // nur eingreifen, wenn der Fokus im Panel lag (oder schon verloren war): sonst schreibst du gerade auf der Seite
    const lost = document.activeElement === el || document.activeElement === document.body;
    el.remove();
    if (lost && pageFocus?.isConnected) pageFocus.focus({ preventScroll: true });
  }

  // ---------- kleine DOM-Helfer: Airbnb-Texte immer über textContent ----------
  const URL_ATTRS = new Set(['href', 'src', 'action', 'formaction', 'xlink:href', 'srcset', 'poster', 'data']);
  const SAFE_URL = /^(https?:\/\/|blob:|#|\/(?!\/))/i;
  function h(tag, attrs = {}, ...kids) {
    const e = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs)) {
      if (v == null || v === false) continue; // null heißt „Attribut weglassen“ (sonst würde disabled="null" gelten)
      if (k === 'style') e.style.cssText = v;
      else if (k.startsWith('on')) { if (typeof v === 'function') e[k] = v; } // nie Text als Handler
      else if (URL_ATTRS.has(k.toLowerCase()) && !SAFE_URL.test(String(v))) continue; // kein javascript:/data: aus Seitendaten
      else e.setAttribute(k, v);
    }
    for (const k of kids.flat(Infinity)) if (k != null && k !== false) e.append(k instanceof Node ? k : String(k));
    if (tag === 'a' && attrs.target === '_blank') e.addEventListener('click', () => { e.target = linkTarget(e.href); });
    return e;
  }
  // Einstellung „gleicher Tab“: gilt nur für Links, die auf Airbnb bleiben (Hilfe, GitHub, Viertel-Finder öffnen weiter neu).
  // Erst beim Klick entschieden, so wirkt die Einstellung ohne Neuaufbau; Strg-/Mittelklick öffnet weiter einen neuen Tab.
  const linkTarget = url => (settings.sameTab && String(url).startsWith(location.origin + '/') ? '_self' : '_blank');

  // R6-82: „⚠️“ liest der Screenreader als Emoji-Namen vor: Zeichen verstecken, dafür „Warnung:“ nur für Screenreader
  const warnText = s => String(s).split(/⚠️?\s*/).flatMap((part, i) => (i ? [h('span', { 'aria-hidden': 'true' }, '⚠️ '), h('span', { class: 'sr' }, t('panel.warnPrefix')), part] : part ? [part] : []));

  // R7-703: Quellen-Symbol vor einer Begründung. Das Zeichen kommt aus dem CSS (textContent bleibt der reine Satz), Name für Maus und Screenreader
  const SOURCES = ['search', 'room', 'note', 'finder'];
  const sourceIcon = kind => { const k = SOURCES.includes(kind) ? kind : 'search'; const name = t('panel.source.' + k); return h('span', { class: 'src', 'data-src': k, role: 'img', 'aria-label': name, title: name }); };

  // Eine Farbskala für Plaketten und Panel (weiße Schrift darauf: mindestens 4,5:1)
  const SCORE_COLORS = { good: '#157a52', mid: '#9a5b00', weak: '#6b6b70' };
  const scoreColor = s => SCORE_COLORS[window.StayMatchRank.scoreLevel(s)];

  // Panel-Design: automatisch (System), hell oder dunkel – einstellbar im Popup
  const settings = { showBadges: true, theme: 'auto' };
  // IDEEN 418: „automatisch“ folgt auch einer dunklen Seite (Airbnb oder ein Abdunkler), nicht nur dem System. Helle Seite: wie bisher das System.
  function darkPage() {
    for (const e of [document.body, document.documentElement]) {
      const m = e && getComputedStyle(e).backgroundColor.match(/^rgba?\((\d+),\s*(\d+),\s*(\d+)(?:,\s*([\d.]+))?\)$/);
      if (m && (m[4] === undefined || +m[4] > 0.5)) return (0.2126 * m[1] + 0.7152 * m[2] + 0.0722 * m[3]) / 255 < 0.35; // durchsichtig: nächstes Element fragen
    }
    return false;
  }
  const themeClass = () => settings.theme === 'dark' ? ' dark' : settings.theme === 'light' ? ' light' : darkPage() ? ' dark' : '';
  // R7-607: Schrift erst laden, wenn sie gewünscht ist
  const readableClass = () => { if (!settings.readableFont) return ''; window.StayMatchFont?.load(); return ' readable'; };
  // Panel-Position: links/rechts angedockt (panelSide) oder frei verschoben (panelPos = linke obere Ecke in px); Standard rechts unten
  // R6-48: unter 520 px sitzt das Panel als Blatt am unteren Rand; eine gemerkte Position gilt dort nicht
  const narrow = () => innerWidth < 520;
  function placeBox(box) {
    const p = narrow() ? null : settings.panelPos, ok = p && Number.isFinite(p.x) && Number.isFinite(p.y);
    box.classList.toggle('left', !ok && settings.panelSide === 'left');
    for (const k of ['left', 'top', 'right', 'bottom', 'maxHeight']) box.style[k] = '';
    if (ok) { box.style.left = Math.max(0, Math.min(p.x, innerWidth - 80)) + 'px'; box.style.top = Math.max(0, Math.min(p.y, innerHeight - 40)) + 'px'; box.style.right = 'auto'; box.style.bottom = 'auto'; }
    else dodge(box); // selbst verschobene Panels bleiben, wo sie sind
  }
  // R6-49: Liegt unten in der Panel-Spalte etwas von der Seite (Cookie-Banner, Chat, Karten-Zoom), das Panel darüber schieben
  const CONTROL = 'button, [role="button"], input, select, iframe';
  function obstacleTop(x, y) {
    const hit = document.elementsFromPoint(x, y).find(e => !e.closest('[data-staymatch]'));
    let control = null, fixed = null, pinned = false;
    for (let e = hit; e && e !== document.body && e !== document.documentElement; e = e.parentElement) {
      const pos = getComputedStyle(e).position;
      if (!control && e.matches(CONTROL)) control = e;
      if (pos === 'fixed') fixed = e;
      if (pos === 'fixed' || pos === 'sticky') pinned = true;
    }
    // Knöpfe zählen nur in festen oder klebenden Bereichen (sonst wiche das Panel beim Scrollen jedem Herz-Knopf aus)
    for (const e of [fixed, pinned ? control : null]) {
      const r = e?.getBoundingClientRect();
      // nur was unten sitzt: Vollbild-Overlays und hohe Seitenleisten lassen sich nicht umgehen
      if (r && r.width && r.height && r.top > innerHeight * 0.4) return r.top;
    }
    return null;
  }
  function dodge(box) {
    if (!box.isConnected || typeof document.elementsFromPoint !== 'function') return;
    let bottom = 16;
    for (let pass = 0; pass < 3; pass++) { // Banner und Chat können übereinander liegen
      const r = box.getBoundingClientRect();
      if (!r.width) return;
      let top = Infinity;
      for (const x of [r.left + 12, r.left + r.width / 2, r.right - 12]) for (const up of [4, 40, 80]) top = Math.min(top, obstacleTop(x, innerHeight - bottom - up) ?? Infinity);
      const next = Math.round(innerHeight - top + 8);
      // nichts (mehr) im Weg, oder darüber bliebe zu wenig Platz: dann lieber überdecken
      if (!(next > bottom) || innerHeight - next < 220) return;
      bottom = next;
      box.style.bottom = bottom + 'px';
      box.style.maxHeight = `min(${narrow() ? 60 : 80}vh, calc(100vh - ${bottom + 42}px))`; // 16 px Rand oben + 26 px Innenabstand und Rahmen
    }
  }
  // Banner und Chat erscheinen oft erst nach dem Panel oder verschwinden wieder: neu messen (Scrollstand behalten)
  function reposition() {
    for (const id of ['sm-search', 'sm-room', 'sm-error', 'sm-storage']) {
      const box = rootOf(id)?.querySelector('.box');
      if (!box) continue;
      const y = box.scrollTop; placeBox(box); box.scrollTop = y;
    }
  }
  window.addEventListener('resize', reposition);
  async function saveSetting(patch) {
    const { settings: st = {} } = await chrome.storage.local.get('settings');
    const next = { ...st, ...patch };
    for (const k of Object.keys(next)) if (next[k] === undefined) delete next[k];
    await chrome.storage.local.set({ settings: next });
  }
  function makeDraggable(box, handle) {
    let drag = null;
    handle.addEventListener('pointerdown', e => {
      if (narrow() || e.button > 0 || e.target.closest?.('button, a')) return;
      const r = box.getBoundingClientRect();
      drag = { dx: e.clientX - r.left, dy: e.clientY - r.top };
      try { handle.setPointerCapture?.(e.pointerId); } catch {}
      e.preventDefault();
    });
    handle.addEventListener('pointermove', e => {
      if (!drag) return;
      settings.panelPos = { x: Math.max(0, Math.min(e.clientX - drag.dx, innerWidth - 80)), y: Math.max(0, Math.min(e.clientY - drag.dy, innerHeight - 40)) };
      placeBox(box);
    });
    const end = () => { if (drag) { drag = null; if (settings.panelPos) saveSetting({ panelPos: { x: Math.round(settings.panelPos.x), y: Math.round(settings.panelPos.y) } }).catch(() => {}); } };
    handle.addEventListener('pointerup', end); handle.addEventListener('pointercancel', end);
    handle.style.cursor = 'move'; handle.title = 'Ziehen zum Verschieben';
  }
  // R7-707: offene Seitenleiste ersetzt das Such-Panel (außer du willst beides); es wird weiter gebaut, nur nicht gezeigt
  let sideOpen = false;
  let sidePeek = false; // Alt+Shift+P zeigt das Panel auch bei offener Seitenleiste, bis man zurückspringt
  const applySide = () => { const el = document.getElementById('sm-search'); if (el) el.style.display = sideOpen && !settings.sideKeepPanel && !sidePeek ? 'none' : ''; };
  chrome.storage.local.get('sideOpen').then(r => { sideOpen = !!r.sideOpen; applySide(); }).catch(() => {});
  chrome.storage.onChanged?.addListener(ch => { if (ch.sideOpen) { sideOpen = !!ch.sideOpen.newValue; applySide(); } });
  function applyTheme() {
    applySide();
    for (const id of ['sm-search', 'sm-room', 'sm-error']) {
      const box = rootOf(id)?.querySelector('.box');
      if (box) { box.classList.toggle('dark', themeClass() === ' dark'); box.classList.toggle('light', settings.theme === 'light'); box.classList.toggle('readable', !!readableClass()); placeBox(box); box.style.setProperty('--sm-scale', String(scale())); }
    }
  }
  // R7 E: Textgröße 100–150 % (Popup)
  const scale = () => Math.min(1.5, Math.max(1, +settings.fontScale || 1));
  const settingsListeners = [];
  function setSettings(v) { for (const k of Object.keys(settings)) delete settings[k]; Object.assign(settings, { showBadges: true, theme: 'auto' }, v || {}); window.StayMatchI18n?.setLang(settings.lang); applyTheme(); settingsListeners.forEach(f => f(settings)); }
  chrome.storage.onChanged?.addListener(ch => {
    if (ch.settings) {
      const wasOff = !!settings.overlayOff;
      setSettings(ch.settings.newValue);
      if (settings.overlayOff) for (const id of ['sm-search', 'sm-room', 'sm-error', 'sm-game']) document.getElementById(id)?.remove();
      else if (wasOff) { SMC.search?.show(); SMC.room?.show(); }
    }
    // Neue Reise aus dem Viertel-Finder wirkt sofort, ohne die Airbnb-Seite neu zu laden
    // R6-162: nur bei geänderter Reise, sonst setzt jedes erneute Schreiben desselben Stands das Panel zurück
    if (ch.trip && SMC.route && JSON.stringify(ch.trip.oldValue) !== JSON.stringify(ch.trip.newValue)) {
      SMC.search?.reset(); SMC.route();
      // Unterkunftsseite: route() baut bei gleicher Adresse nichts neu, Viertel und Personen kämen erst nach Neuladen
      const room = location.pathname.match(P.ROOM_RE)?.[1];
      if (room) SMC.room?.reread(room);
    }
  });
  // Erst wenn die Einstellungen da sind, wird geschrieben (sonst gälten kurz die Standardwerte, auch bei aktiver Pause)
  const ready = chrome.storage.local.get('settings').then(r => setSettings(r.settings)).catch(() => {});

  async function copyText(text) {
    try { await navigator.clipboard.writeText(text); return true; } catch {}
    // Rückfall, falls die Seite die Zwischenablage-Schnittstelle sperrt.
    // R7: Textfeld im eigenen (geschlossenen) Shadow Root statt in Airbnbs DOM; Fokus danach zurückgeben.
    // R7-75: liegt der Fokus in einem Panel, nennt document.activeElement nur dessen Hülle: bis zum Knopf hinabsteigen
    let prev = document.activeElement;
    while (roots.get(prev)?.activeElement) prev = roots.get(prev).activeElement;
    let tmp = null;
    try {
      const root = host('sm-clip');
      tmp = document.getElementById('sm-clip');
      const ta = h('textarea', { 'aria-hidden': 'true', style: 'position:fixed;left:-999px;top:0' });
      ta.value = text; root.append(ta); ta.select();
      return document.execCommand('copy');
    } catch { return false; }
    finally { tmp?.remove(); try { prev?.focus?.({ preventScroll: true }); } catch {} }
  }

  // R7: geschlossener Shadow Root: Airbnbs Skripte kommen über el.shadowRoot nicht an Notiz, Budget und Gründe.
  // Die Referenz bleibt hier (WeakMap), Tests erreichen sie über T.shadow.
  const roots = new WeakMap();
  function rootOf(id) { const el = document.getElementById(id); return el ? roots.get(el) || null : null; }
  function host(id) {
    let el = document.getElementById(id);
    if (!el || !roots.has(el)) {
      el?.remove();
      el = h('div', { id, 'data-staymatch': '1' });
      roots.set(el, el.attachShadow({ mode: 'closed' }));
      document.documentElement.appendChild(el);
    }
    return roots.get(el);
  }
  T.shadow = rootOf;

  // R6-84: die reduced-motion-Regel gilt für alles im Panel, auch für Bewegung, die später dazukommt (Galerie)
  // IDEEN 716: Windows-Hochkontrast streicht Farbflächen und Schatten; Pillen, Kacheln und Punkte bekommen dort einen Rand (@media am Ende)
  const CSS = `
    :host { all: initial; }
    :host([data-sm-yield]) { display: none !important; }
    .box { position: fixed; right: 16px; bottom: 16px; z-index: 2147483647; width: 360px; max-width: calc(100vw - 32px); box-sizing: border-box; max-height: 80vh; overflow: auto;
      background: var(--bg); color: var(--fg); border: 1px solid var(--line); border-radius: 14px; padding: 12px 14px;
      font: 13px/1.45 system-ui, -apple-system, sans-serif; box-shadow: 0 8px 28px rgba(0,0,0,.18);
      --bg: #fff; --fg: #1d1d1f; --muted: #6b6b70; --line: #e4e2dc; --accent: #5b47d6; --accent-strong: #4a37bd; --good: #1f9d6b; --warn: #9a5b00; }
    @media (prefers-color-scheme: dark) { .box:not(.light) { --bg: #1e1e22; --fg: #f2f2f4; --muted: #a0a0a8; --line: #34343a; --warn: #e0a040; --accent: #9d8cff; } }
    .box.dark { --bg: #1e1e22; --fg: #f2f2f4; --muted: #a0a0a8; --line: #34343a; --warn: #e0a040; --accent: #9d8cff; }
    .box.left { right: auto; left: 16px; }
    .box.wide { width: min(560px, calc(100vw - 32px)); }
    .box:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
    .cmp-scroll { overflow-x: auto; max-width: 100%; } .cmp-scroll:focus-visible { outline: 2px solid var(--accent, #5b47d6); } .cmp-scroll table { min-width: max-content; }
    table { border-collapse: collapse; width: 100%; font-size: calc(12px * var(--sm-scale, 1)); margin: 6px 0; }
    th, td { text-align: start; vertical-align: top; padding: 4px 6px; border-top: 1px solid var(--line); }
    th { color: var(--muted); font-weight: 500; white-space: nowrap; }
    .thumb { display: block; position: relative; width: 64px; height: 48px; margin-bottom: 4px; border-radius: 8px; overflow: hidden; }
    .thumb img { position: relative; width: 100%; height: 100%; object-fit: cover; display: block; }
    .err { border: 1px solid var(--warn); border-radius: 8px; padding: 8px; margin: 6px 0; }
    a[href*="#verdacht"] { color: inherit; }
    a.btn { display: inline-block; font: inherit; color: inherit; border: 1px solid var(--line); border-radius: 8px; padding: 5px 8px; text-decoration: none; }
    .box.min .body, .box.min .foot { display: none; }
    .mini { display: none; font-weight: 600; margin-top: 4px; } .box.min .mini { display: block; }
    .sr { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; }
    .head { display: flex; justify-content: space-between; align-items: center; gap: 8px; }
    h2.brand { font: inherit; font-weight: 700; margin: 0; min-width: 0; } .brand span { color: var(--accent); }
    button { font: inherit; color: inherit; background: none; border: 1px solid var(--line); border-radius: 8px; padding: 5px 8px; cursor: pointer; }
    button.on { background: var(--accent-strong); color: #fff; border: 2px solid var(--accent-strong); padding: 4px 7px; font-weight: 600; }
    :where(.box.dark) button.on { border-color: var(--accent); }
    @media (prefers-color-scheme: dark) { :where(.box:not(.light)) button.on { border-color: var(--accent); } }
    @media (forced-colors: active) { button.on, button[aria-pressed="true"] { background: Highlight; color: HighlightText; border: 2px solid HighlightText; forced-color-adjust: none; } }
    button:focus-visible, a:focus-visible, textarea:focus-visible, input:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
    .muted { color: var(--muted); font-size: calc(12px * var(--sm-scale, 1)); }
    .sr { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; }
    .item { border-top: 1px solid var(--line); padding: 8px 0; }
    .item a { color: var(--fg); font-weight: 600; text-decoration: none; }
    .item .all-photos a { font-weight: 400; text-decoration: underline; color: inherit; }
    .score { float: inline-end; font-weight: 700; font-size: calc(16px * var(--sm-scale, 1)); }
    button.kw { padding: 0 4px; border-radius: 6px; max-width: 100%; text-align: start; overflow-wrap: anywhere; }
    .pill { display: inline-block; color: #fff; border-radius: 999px; padding: 0 8px; }
    ul { margin: 4px 0 0; padding-inline-start: 16px; } li.warn, div.warn { color: var(--warn); }
    .chips { display: flex; flex-wrap: wrap; gap: 6px; margin: 8px 0; } .chips button { font-size: calc(12px * var(--sm-scale, 1)); padding: 3px 8px; }
    textarea { width: 100%; box-sizing: border-box; height: 52px; border: 1px solid var(--line); border-radius: 8px; padding: 6px; font: calc(12px * var(--sm-scale, 1)) system-ui; background: var(--bg); color: var(--fg); }
    .item.hotel { border-top: 0; padding: 0 0 14px; }
    .item.hotel .ph { position: relative; aspect-ratio: 16/10; border-radius: 12px; overflow: hidden; background: var(--line); margin-bottom: 8px; }
    .item.hotel .ph img { position: relative; width: 100%; height: 100%; object-fit: cover; display: block; }
    .fallback { position: absolute; inset: 0; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 2px; color: #fff; font-size: calc(22px * var(--sm-scale, 1)); background: linear-gradient(135deg, #6b4a78, #b03a52); }
    .fallback .ini { font-weight: 700; font-size: calc(30px * var(--sm-scale, 1)); letter-spacing: .04em; }
    .item.hotel .ph .score { position: absolute; top: 8px; inset-inline-end: 8px; float: none; background: rgba(0,0,0,.72); color: #fff; border-radius: 999px; padding: 2px 10px; font-size: calc(14px * var(--sm-scale, 1)); }
    .item.hotel .ph .level { position: absolute; top: 38px; inset-inline-end: 8px; background: rgba(0,0,0,.72); color: #fff; border-radius: 999px; padding: 1px 8px; font-size: calc(11px * var(--sm-scale, 1)); font-weight: 700; }
    .item.hotel .ph .rank { position: absolute; top: 8px; inset-inline-start: 8px; background: #fff; color: #1d1d1f; border-radius: 999px; padding: 2px 9px; font-weight: 700; font-size: calc(12px * var(--sm-scale, 1)); }
    .item.hotel .ph .tags { position: absolute; inset-inline: 8px; bottom: 8px; display: flex; flex-wrap: wrap-reverse; justify-content: space-between; gap: 4px; pointer-events: none; }
    .item.hotel .ph .tags span { pointer-events: auto; border-radius: 999px; padding: 2px 9px; font-weight: 700; font-size: calc(11px * var(--sm-scale, 1)); }
    .item.hotel .ph .trust { margin-inline-start: auto; background: rgba(0,0,0,.72); color: #fff; }
    .item.hotel .ph .lux { background: linear-gradient(135deg,#d4af37,#f3dc8a); color: #4a3a00; }
    .item.hotel .name { display: block; font-size: calc(14px * var(--sm-scale, 1)); }
    .item.hotel .meta { display: flex; justify-content: space-between; gap: 8px; align-items: baseline; margin-top: 2px; }
    .item.hotel .stars { color: var(--fg); font-weight: 600; white-space: nowrap; text-align: end; }
    .item.hotel .stars .word { display: block; font-weight: 400; font-size: .92em; color: var(--muted); }
    .item.hotel .price { margin-top: 4px; }
    .meters { font-size: calc(12px * var(--sm-scale, 1)); margin-top: 4px; }
    .meter { display: grid; grid-template-columns: 7em 1fr auto; align-items: center; gap: 8px; margin-top: 2px; }
    .meter .track { height: 6px; border-radius: 3px; background: var(--line); overflow: hidden; }
    .meter .fill { display: block; height: 100%; border-radius: 0 3px 3px 0; background: var(--accent); }
    .meter .num { color: var(--muted); font-variant-numeric: tabular-nums; min-width: 3.5em; text-align: end; }
    @media (forced-colors: active) { .meter .track { border: 1px solid CanvasText; } .meter .fill { background: Highlight; forced-color-adjust: none; } }
    .item.hotel .price b { display: block; font-size: 1.55em; line-height: 1.2; }
    .item.hotel .ph button.shot { position: absolute; inset: 0; width: 100%; border: 0; border-radius: 12px; padding: 0; background: none; cursor: zoom-in; }
    .item.hotel .ph.gallery { touch-action: pan-y; }
    .item.hotel .ph button.nav { position: absolute; top: 50%; transform: translateY(-50%); width: 32px; height: 32px; padding: 0; border: 1px solid rgba(255,255,255,.7); border-radius: 50%; background: rgba(0,0,0,.6); color: #fff; font-size: calc(20px * var(--sm-scale, 1)); line-height: 1; cursor: pointer; }
    .item.hotel .ph button.nav.prev { left: 6px; } .item.hotel .ph button.nav.next { right: 6px; }
    .item.hotel .ph button.nav:focus-visible { outline: 3px solid #fff; outline-offset: 2px; box-shadow: 0 0 0 7px #5b47d6; }
    .item.hotel .ph .dots { position: absolute; top: 14px; left: 50%; transform: translateX(-50%); display: flex; gap: 4px; padding: 3px 5px; border-radius: 999px; background: rgba(0,0,0,.5); pointer-events: none; }
    .item.hotel .ph .dots span { width: 6px; height: 6px; border-radius: 50%; background: rgba(255,255,255,.45); } .item.hotel .ph .dots span.on { background: #fff; }
    .item.hotel .ph button.shot:focus-visible { outline: 3px solid #fff; outline-offset: -3px; box-shadow: inset 0 0 0 6px #5b47d6; }
    .lb { position: fixed; inset: 0; z-index: 2147483647; display: flex; flex-direction: column; gap: 8px; box-sizing: border-box; padding: 12px; background: rgba(10,10,12,.94); color: #fff; font: calc(14px * var(--sm-scale, 1))/1.4 system-ui, -apple-system, sans-serif; }
    .lb button, .lb a { color: #fff; border: 1px solid #8a8a90; }
    .lb button:focus-visible, .lb a:focus-visible { outline: 2px solid #fff; outline-offset: 2px; }
    .lb-head, .lb-foot { display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 8px; }
    .lb-head { flex-wrap: nowrap; align-items: flex-start; } .lb-head b { min-width: 0; overflow-wrap: anywhere; } .lb-close { flex: none; min-width: 40px; min-height: 40px; }
    .lb-body { flex: 1; min-height: 0; display: flex; align-items: center; gap: 8px; }
    .lb-stage { position: relative; flex: 1; min-width: 0; height: 100%; display: flex; align-items: center; justify-content: center; }
    .lb-stage img { max-width: 100%; max-height: 100%; object-fit: contain; }
    .lb-msg { position: absolute; color: #d0d0d6; }
    .lb-prev, .lb-next { font-size: calc(24px * var(--sm-scale, 1)); min-width: 40px; min-height: 44px; }
    .glossary { font-size: calc(12px * var(--sm-scale, 1)); margin: 4px 0; } .glossary dd { margin: 0 0 6px; }
    .src::before { display: inline-block; margin-inline-end: 4px; font-size: .9em; }
    .src[data-src="search"]::before { content: "🔎"; } .src[data-src="room"]::before { content: "🏠"; }
    .src[data-src="note"]::before { content: "📝"; } .src[data-src="finder"]::before { content: "🧭"; }
    .row { display: flex; gap: 6px; margin: 6px 0; } .row button { flex: 1; }
    .game { position: fixed; inset: 0; z-index: 2147483647; overflow: auto; box-sizing: border-box; padding: 12px; background: #141418; font: calc(14px * var(--sm-scale, 1))/1.4 system-ui, -apple-system, sans-serif; }
    .game-card { max-width: 720px; margin: 0 auto; box-sizing: border-box; padding: 14px; border-radius: 14px; overflow-wrap: anywhere; --bg: #fff; --fg: #1d1d1f; --muted: #6b6b70; --line: #e4e2dc; --accent: #5b47d6; --accent-strong: #4a37bd; background: var(--bg); color: var(--fg); }
    @media (prefers-color-scheme: dark) { .game-card:not(.light) { --bg: #1e1e22; --fg: #f2f2f4; --muted: #a0a0a8; --line: #34343a; --accent: #9d8cff; } }
    .game-card.dark { --bg: #1e1e22; --fg: #f2f2f4; --muted: #a0a0a8; --line: #34343a; --accent: #9d8cff; }
    .game-head { display: flex; justify-content: space-between; align-items: flex-start; gap: 8px; } .game-head h2 { font-size: 1.2em; margin: 0; min-width: 0; }
    .game-close { flex: none; min-width: 40px; min-height: 40px; }
    .game-cards { display: flex; flex-wrap: wrap; gap: 12px; margin: 10px 0; } .game-item { flex: 1 1 240px; min-width: 0; border: 1px solid var(--line); border-radius: 12px; padding: 8px; }
    .game-item img { display: block; width: 100%; aspect-ratio: 16/10; object-fit: cover; border-radius: 8px; margin-bottom: 6px; }
    .game-item button { width: 100%; min-height: 40px; margin-top: 6px; }
    .game input[type=number] { font: inherit; width: 9em; max-width: 100%; min-height: 36px; border: 1px solid var(--line); border-radius: 8px; padding: 4px 8px; background: var(--bg); color: var(--fg); }
    details { margin: 6px 0; } summary { cursor: pointer; color: var(--muted); font-size: calc(12px * var(--sm-scale, 1)); } details ul { font-size: calc(12px * var(--sm-scale, 1)); }
    .box { font-size: calc(13px * var(--sm-scale, 1)); }
    @media (forced-colors: active) {
      .box, .lb button, .err, .item.hotel .ph, .thumb { border: 1px solid CanvasText; }
      .item.hotel .ph .score, .item.hotel .ph .level, .item.hotel .ph .rank, .item.hotel .ph .tags span { border: 1px solid CanvasText; }
      .item.hotel .ph .dots span { border: 1px solid CanvasText; }
      .item.hotel .ph .dots span.on { background: Highlight; forced-color-adjust: none; }
    }
    @media (max-width: 519px) {
      .box, .box.left, .box.wide { left: 0; right: 0; bottom: 0; width: 100%; max-width: none; max-height: 60vh; border-radius: 14px 14px 0 0; border-width: 1px 0 0; }
      .head { flex-wrap: wrap; }
    }
    @media (prefers-reduced-motion: reduce) { *, *::before, *::after { animation: none !important; transition: none !important; scroll-behavior: auto !important; } }
    .box.readable, .lb.readable, .game-card.readable { font-family: 'StayMatch Lesbar', system-ui, sans-serif; }
    .box.readable input, .box.readable textarea { font-family: 'StayMatch Lesbar', system-ui, sans-serif !important; }
  `;

  let cssSheet;
  function sharedSheet() {
    if (cssSheet === undefined) { try { cssSheet = new CSSStyleSheet(); cssSheet.replaceSync(CSS); } catch { cssSheet = null; } }
    return cssSheet;
  }
  // R6-41: Ein Neuaufbau ersetzt fast alle Elemente. Die gerade bediente Stelle wird über data-key wiedergefunden
  // (ohne data-key über Name bzw. Beschriftung), samt Cursor, Scrollstand und aufgeklappten Abschnitten.
  const FOCUSABLE = 'button, a[href], input, textarea, select, summary, [tabindex]';
  const focusKey = e => e.dataset.key || `${e.tagName}|${e.type || ''}|${e.getAttribute('aria-label') || e.getAttribute('placeholder') || e.closest('label')?.textContent || e.textContent}`;
  function remember(root, box) {
    const a = root.activeElement, state = { scroll: box.scrollTop, open: new Map([...box.querySelectorAll('details[data-key]')].map(d => [d.dataset.key, d.open])) };
    if (a && box.contains(a)) {
      const key = focusKey(a);
      state.focus = { key, nth: [...box.querySelectorAll(FOCUSABLE)].filter(e => focusKey(e) === key).indexOf(a) };
      try { state.focus.sel = a.selectionStart == null ? null : [a.selectionStart, a.selectionEnd]; } catch {}
    }
    return state;
  }
  function restore(root, box, state) {
    for (const d of box.querySelectorAll('details[data-key]')) if (state.open.has(d.dataset.key)) d.open = state.open.get(d.dataset.key);
    box.scrollTop = state.scroll;
    const f = state.focus;
    if (!f) return;
    const all = [...box.querySelectorAll(FOCUSABLE)].filter(e => focusKey(e) === f.key);
    const target = all[f.nth] || all[0] || box; // Element weg (z. B. „Filter zurücksetzen“): im Panel bleiben
    target.focus({ preventScroll: true });
    if (f.sel && target !== box) { try { target.setSelectionRange(f.sel[0], f.sel[1]); } catch {} }
  }
  // R6-45: Einklappen immer merken, auch im Stand des Moduls (sonst käme beim nächsten Neuaufbau der alte zurück)
  function setMin(box, id, min) {
    box.classList.toggle('min', min);
    const btn = box.querySelector('.sm-toggle');
    if (btn) showMin(btn, min);
    chrome.storage.local.set({ ['min:' + id]: min });
    (id === 'sm-search' ? SMC.search : id === 'sm-room' ? SMC.room : null)?.setMin?.(min);
  }
  // R6-42: Kinder ersetzen, ohne Knoten anzufassen, die bleiben (Eingabefeld behält Cursor und Getipptes)
  function patch(parent, nodes) {
    const list = [nodes].flat(Infinity).filter(n => n != null).map(n => n instanceof Node ? n : document.createTextNode(String(n)));
    const keep = new Set(list);
    for (const c of [...parent.childNodes]) if (!keep.has(c)) c.remove();
    let at = parent.firstChild;
    for (const n of list) { if (n === at) at = at.nextSibling; else parent.insertBefore(n, at); }
  }
  // ---------- R6-27: große Fotoansicht. Eigener Shadow Root, damit ein Panel-Neuaufbau sie nicht schließt ----------
  const closeLightbox = () => { for (const id of ['sm-lightbox', 'sm-game']) document.getElementById(id)?.remove(); };
  // photos: Bild-Adressen; loadInto(url, onload, onfail) liefert das <img>; returnFocus() findet den Knopf, der geöffnet hat
  function lightbox({ photos, title, loadInto, returnFocus, links = [], start = 0 }) {
    closeLightbox();
    const root = host('sm-lightbox');
    const sheet = sharedSheet();
    let styled = false;
    if (sheet) { try { root.adoptedStyleSheets = [sheet]; styled = true; } catch {} }
    let at = 0;
    const stage = h('div', { class: 'lb-stage' });
    const counter = h('div', { class: 'lb-count', role: 'status', 'aria-live': 'polite' });
    const show = i => {
      at = (i + photos.length) % photos.length;
      const n = { i: at + 1, n: photos.length };
      counter.textContent = t('photo.count', n);
      const msg = h('div', { class: 'lb-msg' }, t('photo.loading'));
      // Nur das gezeigte Foto wird geladen (R6-26)
      const img = loadInto(photos[at], () => msg.remove(), () => { msg.textContent = t('photo.failed'); });
      img.setAttribute('alt', `${t('photo.count', n)}: ${title}`);
      stage.replaceChildren(msg, img);
    };
    const close = () => { closeLightbox(); returnFocus?.()?.focus?.(); };
    const closeBtn = h('button', { class: 'lb-close', 'aria-label': t('photo.close'), onclick: close }, '✕');
    const nav = (cls, key, step, sign) => photos.length > 1 ? h('button', { class: cls, 'aria-label': t(key), onclick: () => show(at + step) }, sign) : null;
    const dialog = h('div', { class: 'lb' + readableClass(), role: 'dialog', 'aria-modal': 'true', 'aria-label': t('photo.dialog', { title }), tabindex: '-1', lang: window.StayMatchI18n?.lang() || 'de' },
      h('div', { class: 'lb-head' }, h('b', {}, title), closeBtn),
      h('div', { class: 'lb-body' }, nav('lb-prev', 'photo.prev', -1, '‹'), stage, nav('lb-next', 'photo.next', 1, '›')),
      h('div', { class: 'lb-foot' }, counter, ...links));
    dialog.style.setProperty('--sm-scale', String(scale()));
    dialog.onclick = e => { if (e.target === dialog || e.target === stage || e.target.className === 'lb-body') close(); }; // Klick neben das Foto
    dialog.onkeydown = e => {
      e.stopPropagation(); // Airbnb soll Pfeile und Esc hier nicht mitbekommen
      if (e.key === 'Escape') { e.preventDefault(); close(); }
      else if ((e.key === 'ArrowLeft' || e.key === 'ArrowRight') && photos.length > 1) { e.preventDefault(); show(at + (e.key === 'ArrowLeft' ? -1 : 1)); }
      else if (e.key === 'Tab') { // Fokusfalle
        const els = [...dialog.querySelectorAll('button, a[href]')], i = els.indexOf(root.activeElement);
        e.preventDefault();
        els[i < 0 ? 0 : (i + (e.shiftKey ? -1 : 1) + els.length) % els.length].focus();
      }
    };
    root.replaceChildren(...(styled ? [] : [h('style', {}, CSS)]), dialog);
    show(start);
    closeBtn.focus();
  }

  // R7-651/653: Vollbild-Dialog für die Spiele (games.js). Er ist undurchsichtig, damit die Preise der Seite nicht durchscheinen.
  function overlay(label, returnFocus) {
    closeLightbox();
    const root = host('sm-game');
    const sheet = sharedSheet();
    let styled = false;
    if (sheet) { try { root.adoptedStyleSheets = [sheet]; styled = true; } catch {} }
    const close = () => { closeLightbox(); returnFocus?.()?.focus?.(); };
    const body = h('div', { class: 'game-body' });
    const closeBtn = h('button', { class: 'game-close', 'aria-label': t('game.close'), onclick: close }, '✕');
    const card = h('div', { class: 'game-card' + themeClass() + readableClass() }, h('div', { class: 'game-head' }, h('h2', {}, label), closeBtn), body);
    const dialog = h('div', { class: 'game', role: 'dialog', 'aria-modal': 'true', 'aria-label': label, lang: window.StayMatchI18n?.lang() || 'de' }, card);
    dialog.style.setProperty('--sm-scale', String(scale()));
    dialog.onkeydown = e => {
      e.stopPropagation(); // Airbnbs Tastenkürzel sollen hier nicht greifen
      if (e.key === 'Escape') { e.preventDefault(); close(); }
      else if (e.key === 'Tab') { // Fokusfalle
        const els = [...dialog.querySelectorAll('button:not([disabled]), input:not([disabled]), a[href]')], i = els.indexOf(root.activeElement);
        e.preventDefault();
        els[i < 0 ? 0 : (i + (e.shiftKey ? -1 : 1) + els.length) % els.length]?.focus();
      }
    };
    root.replaceChildren(...(styled ? [] : [h('style', {}, CSS)]), dialog);
    closeBtn.focus();
    return { body, close };
  }

  // R6-75: Einklappen-Knopf sagt seinen Zustand (aria-expanded) und was ein Klick tut
  function showMin(btn, min) {
    const label = t(min ? 'panel.expand' : 'panel.collapse');
    btn.setAttribute('aria-expanded', String(!min));
    btn.setAttribute('aria-label', label);
    btn.setAttribute('title', label);
    btn.textContent = min ? '+' : '–';
  }
  function toggleMin(box, id) {
    const min = !box.classList.contains('min');
    setMin(box, id, min);
    return min;
  }

  // Das Panel liegt mit dem höchsten z-index über allem: solange ein Airbnb-Dialog (Kalender, Fotogalerie) offen ist, weicht es.
  // Eigene Dialoge liegen im Shadow Root und zählen nicht. Eigenes Attribut, weil „:host { all: initial }“ hidden überstimmt
  // und style.display schon der Seitenleiste gehört.
  const DIALOGS = '[aria-modal="true"], [role="dialog"][data-testid*="dates"]';
  function yieldToDialog() {
    const open = [...document.querySelectorAll(DIALOGS)].some(d => !d.closest('[data-staymatch], [aria-hidden="true"], [hidden]') && d.checkVisibility?.({ visibilityProperty: true }) !== false);
    for (const id of ['sm-search', 'sm-room']) { const el = document.getElementById(id); el?.toggleAttribute('data-sm-yield', open); }
  }

  function panel(id, title, bodyNodes, opts = {}) {
    const { minimized = false } = opts;
    // Nr. 197: Overlay ausgeschaltet (Optionen): Such- und Unterkunfts-Panel nicht zeigen; Fehlermeldungen (Speicher) bleiben
    if (settings.overlayOff && (id === 'sm-search' || id === 'sm-room' || id === 'sm-error')) { document.getElementById(id)?.remove(); closeLightbox(); return; }
    if (closedOn.get(id) === pageId()) return;
    const root = host(id);
    // R7: Live-Region bleibt beim Neuaufbau bestehen, sonst sagt der Screenreader die Änderung nicht an
    const live = root.querySelector('.sr-live') || h('div', { class: 'sr-live', role: 'status', 'aria-live': 'polite', style: 'position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap' });
    const old = root.querySelector('.box');
    const before = old ? remember(root, old) : null;
    if (!live.isConnected) root.append(live);
    if (opts.announce != null && live.dataset.announce !== opts.announce) { live.dataset.announce = opts.announce; setTimeout(() => { live.textContent = opts.announce; }, 50); }
    // R6-42: Kasten und Inhalt bleiben stehen, nur was sich ändern kann, wird ersetzt
    // nach neuer Suche oder anderer Unterkunft (data-stale) beginnt das Panel neu und oben
    const fresh = !old || old.hasAttribute('data-stale');
    // nicht modales Panel: Landmarke „complementary“ mit eigener Überschrift (h2 im Kopf)
    const box = fresh ? h('div', { role: 'complementary', tabindex: '-1' }) : old;
    if (fresh && before) before.scroll = 0;
    box.className = 'box' + (minimized ? ' min' : '') + themeClass() + readableClass() + (opts.wide ? ' wide' : '');
    box.setAttribute('aria-label', opts.label || title);
    box.setAttribute('lang', window.StayMatchI18n?.lang() || 'de'); // R7: Panelsprache folgt der Sprache der Seite (i18n.js)
    box.style.setProperty('--sm-scale', String(scale()));
    placeBox(box);
    // R6-85: Kürzel an den Knöpfen ansagen und als Tooltip zeigen (Alt+Shift+M klappt nur Such- und Unterkunfts-Panel ein)
    const min = id === 'sm-search' || id === 'sm-room' ? 'Alt+Shift+M' : null;
    const toggle = h('button', { class: 'sm-toggle', 'data-key': 'toggle', 'aria-keyshortcuts': min, title: min, onclick: () => toggleMin(box, id) });
    showMin(toggle, minimized);
    const dock = h('button', { 'aria-label': t('panel.dock.label'), 'aria-keyshortcuts': 'Alt+Shift+D', title: t('panel.dock.title'), onclick: dockToggle }, '⇆');
    const close = h('button', { 'aria-label': t('panel.close'), onclick: () => closePanel(id) }, '✕');
    // CSS einmal parsen und an jeden Shadow Root hängen (statt bei jedem Panel-Neubau ein <style> neu zu parsen); Rückfall: <style>
    const sheet = sharedSheet();
    let styled = false;
    if (sheet) { try { root.adoptedStyleSheets = [sheet]; styled = true; } catch {} }
    const head = h('div', { class: 'head' }, h('h2', { class: 'brand' }, 'Stay', h('span', {}, 'Match'), ' · ', title), h('div', {}, dock, ' ', toggle, ' ', close));
    let body = box.querySelector(':scope > .body');
    if (!body) {
      body = h('div', { class: 'body' });
      // Hinweis „nicht mit Airbnb verbunden“ außerhalb von .body: patch() baut ihn nicht mit neu
      box.append(...(styled ? [] : [h('style', {}, CSS)]), head, body, ...(id === 'sm-search' || id === 'sm-room' ? [h('div', { class: 'foot muted' })] : []));
    } else box.querySelector(':scope > .head').replaceWith(head);
    box.querySelector(':scope > .mini')?.remove();
    if (opts.mini) box.insertBefore(h('div', { class: 'mini' }, opts.mini), body);
    patch(body, bodyNodes);
    const foot = box.querySelector(':scope > .foot');
    if (foot) foot.textContent = t('panel.unaffiliated'); // je Aufruf, damit ein Sprachwechsel wirkt
    makeDraggable(box, head);
    if (fresh) {
      old?.remove();
      // R6-47: Esc klappt ein, aber nur, wenn der Fokus im Panel ist (sonst gehört die Taste Airbnb)
      box.addEventListener('keydown', e => {
        if (e.key !== 'Escape' || e.isComposing || box.classList.contains('min')) return;
        e.preventDefault(); e.stopPropagation();
        setMin(box, id, true);
        box.querySelector('[data-key="toggle"]').focus({ preventScroll: true });
        say(t('panel.say.collapsed'));
      });
      root.append(box);
    }
    placeBox(box); // Ausweichen (R6-49) lässt sich erst messen, wenn das Panel in der Seite hängt
    if (id === 'sm-search') applySide();
    if (before) restore(root, box, before);
    yieldToDialog(); // neues Panel bei schon offenem Dialog
  }

  // ---------- R6-139: nach einem Update der Erweiterung wirft jeder chrome.*-Aufruf „Extension context invalidated“ ----------
  // Ein Wächter für alle Einstiege: beim ersten Fehlschlag alles anhalten und im Panel zum Neuladen auffordern.
  let dead = false;
  const stoppers = [];
  const onStop = f => stoppers.push(f);
  function alive() {
    if (dead) return false;
    if (chrome.runtime?.id) return true;
    dead = true;
    for (const f of stoppers.splice(0)) { try { f(); } catch {} }
    for (const id of ['sm-search', 'sm-room']) {
      const box = rootOf(id)?.querySelector('.box');
      if (!box) continue;
      // Knöpfe täten nichts mehr (außer ✕); der Notiztext bleibt lesbar und kopierbar
      for (const e of box.querySelectorAll('.body button, .body input, .head button:not(:last-child)')) e.disabled = true;
      for (const e of box.querySelectorAll('textarea')) e.readOnly = true;
      box.querySelector('.body').prepend(h('div', { class: 'err', role: 'alert' }, t('panel.stale')));
    }
    return false;
  }

  // ---------- Router: Airbnb wechselt Seiten ohne Neuladen ----------
  // ---------- Tastenkürzel (Alt+Shift+Buchstabe, nicht beim Tippen in Feldern). Module tragen ihre Tasten ein. ----------
  const keys = {};
  function onKey(e) {
    if (!alive()) return;
    if (!e.altKey || !e.shiftKey || e.ctrlKey || e.metaKey) return;
    if (e.repeat) return; // gehaltene Taste toggelt nicht im Dauertakt
    if (settings.overlayOff) return; // Nr. 197: ohne Overlay keine unsichtbaren 👍/👎
    const t = e.composedPath?.()[0] || e.target;
    if (t?.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t?.tagName || '')) return;
    const act = keys[e.code];
    if (act) { e.preventDefault(); act(); }
  }
  // Screenreader-Ansage für Tastenkürzel: dieselbe Live-Region wie die Panel-Ansage (kurz leeren, damit gleiche Texte wieder gelesen werden)
  function say(text) {
    const live = (rootOf('sm-search') || rootOf('sm-room'))?.querySelector('.sr-live');
    if (!live) return;
    live.textContent = '';
    setTimeout(() => { live.textContent = text; }, 50);
  }
  const dockToggle = () => saveSetting({ panelSide: settings.panelSide === 'left' && !settings.panelPos ? undefined : 'left', panelPos: undefined }).catch(() => {});
  keys.KeyD = () => { say(settings.panelSide === 'left' && !settings.panelPos ? t('panel.say.dockedRight') : t('panel.say.dockedLeft')); dockToggle(); };
  // R6-44: ein mit ✕ geschlossenes Panel wieder aufbauen (Alt+Shift+M); true, wenn jetzt eines da ist
  function showPanels() {
    if (['sm-search', 'sm-room'].some(id => rootOf(id)?.querySelector('.box'))) return true;
    closedOn.clear();
    return !!(SMC.search?.show() || SMC.room?.show());
  }
  keys.KeyM = () => {
    if (!['sm-search', 'sm-room'].some(id => rootOf(id)?.querySelector('.box'))) { if (showPanels()) say(t('panel.say.expanded')); return; }
    for (const id of ['sm-search', 'sm-room']) { const box = rootOf(id)?.querySelector('.box'); if (box) { say(toggleMin(box, id) ? t('panel.say.collapsed') : t('panel.say.expanded')); } }
  };
  // I-144: Alt+Shift+P springt ins Panel und wieder zurück auf die Seite (es liegt am Ende des Dokuments, mit Tab ist es weit)
  keys.KeyP = () => {
    if (!showPanels()) return;
    const id = ['sm-search', 'sm-room'].find(i => rootOf(i)?.querySelector('.box'));
    const box = rootOf(id).querySelector('.box');
    if (document.activeElement === document.getElementById(id)) { // Fokus liegt im Panel
      sidePeek = false; applySide();
      if (pageFocus?.isConnected) pageFocus.focus({ preventScroll: true });
      else document.getElementById(id).blur();
      return;
    }
    if (id === 'sm-search' && document.getElementById(id).style.display === 'none') { sidePeek = true; applySide(); } // in der Seitenleiste: hier einblenden
    (box.classList.contains('min') ? box.querySelector('[data-key="toggle"]') : box).focus({ preventScroll: true });
  };
  document.addEventListener('keydown', onKey, true);
  onStop(() => { document.removeEventListener('keydown', onKey, true); window.removeEventListener('resize', reposition); });
  // R5-124: dieselben Aktionen über chrome.commands, mit selbst gewählten Tasten (Alt+Shift wechselt bei manchen das Tastaturlayout)
  const COMMANDS = { like: 'KeyL', dislike: 'KeyN', minimize: 'KeyM', dock: 'KeyD', compare: 'KeyV', copy: 'KeyK', focus: 'KeyP' };
  // Popup „Panel wieder einblenden“: geschlossene neu aufbauen, eingeklappte aufklappen (nie einklappen wie Alt+Shift+M)
  function revealPanels() {
    if (settings.overlayOff || !showPanels()) return false; // Nr. 197: Overlay aus, es gibt nichts einzublenden
    for (const id of ['sm-search', 'sm-room']) { const box = rootOf(id)?.querySelector('.box'); if (box?.classList.contains('min')) setMin(box, id, false); }
    say(t('panel.say.expanded'));
    return true;
  }
  chrome.runtime?.onMessage?.addListener((msg, sender, respond) => {
    // Rechtsklick-Menü „Mit StayMatch merken“ (background.js): die Antwort kommt später, darum „return true“
    if (msg?.type === 'sm-remember' && sender.id === chrome.runtime.id) {
      if (!alive() || !/^\d+$/.test(msg.id)) { respond?.({ saved: false }); return; }
      Promise.resolve(SMC.search ? SMC.search.remember(msg.id, msg.url) : saveListing(msg.id, { url: msg.url, vote: 1, voteAt: Date.now() }).then(i => !i.failed))
        .then(saved => { if (saved) { say(t('room.say.likeSet')); const room = location.pathname.match(P.ROOM_RE)?.[1]; if (room === msg.id) SMC.room?.reread(room); } respond?.({ saved }); },
          e => { logError('remember', e); respond?.({ saved: false }); });
      return true;
    }
    if (msg?.type === 'sm-command' && sender.id === chrome.runtime.id) {
      if (msg.command === 'show') respond?.({ shown: alive() && revealPanels() });
      else if (!settings.overlayOff) keys[COMMANDS[msg.command]]?.(); // Nr. 197: auch Browser-Kürzel
    }
  });

  // Kartenverschieben und Zoomen ändert nur diese Parameter (Liste in pool.js); das ist keine neue Suche (Panel und Budgeteingabe bleiben)
  // R5-114: ändert Airbnb beim Verschieben mit (search_type=user_map_move); echte Filter haben eigene Parameter
  const MAP_PARAMS_EXTRA = ['search_type', 'bbox', 'screen_size', 'federated_search_session_id'];
  // Trefferlisten: Suche (/s/…) und Wunschliste (/wishlists/<id>), beide werden gelesen und bewertet
  // R6-104: Die Reiter „Entdeckungen“ und „Services“ (/s/…/experiences, /s/…/services) sind keine Unterkunftssuche
  const isList = path => (/^\/s\//.test(path) && !/^\/s\/(?:[^/]+\/)*(?:experiences|services)(?:\/|$)/.test(path)) || /^\/wishlists\/[^/]+/.test(path);
  // Kartenverschieben ist keine neue Suche (Panel und Budgeteingabe bleiben); Liste in pool.js
  const searchKey = () => { const u = new URL(location.href); [...window.StayMatchPool.MAP_PARAMS, ...MAP_PARAMS_EXTRA].forEach(k => u.searchParams.delete(k)); u.hash = ''; return u.href; };
  // R7-603: Erklärung mit Link, solange der Wunsch „Assistenzhund“ an ist (Adresse auf der Airbnb-Domain, auf der du gerade bist)
  const assistanceNote = () => h('div', { class: 'muted sm-assist', role: 'note' }, t('extras.assist.note'),
    h('a', { href: location.origin + window.StayMatchExtras.ASSISTANCE_ARTICLE, target: '_blank', rel: 'noopener', style: 'color:inherit' }, t('extras.assist.link')));

  // Entfernung der Unterkunft zu den Highlights ihres Viertels (aus dem Viertel-Finder): je Art das nähere, höchstens 2 km.
  // Airbnb zeigt die Lage nur ungefähr, darum „≈“ und 50-m-Schritte.
  const SPOT_ICONS = { party: '🍸', chill: '🌳', sights: '🏛️' }, SPOT_MAX_M = 2000;
  function spotLine(listing, area) {
    if (listing.lat == null || listing.lon == null) return null;
    const near = Object.keys(SPOT_ICONS).map(k => (area?.spots || []).filter(s => s.k === k && Number.isFinite(s.lat) && Number.isFinite(s.lon))
      .map(s => ({ ...s, d: window.StayMatchCore.distM(listing, s) })).sort((a, b) => a.d - b.d)[0]).filter(s => s && s.d <= SPOT_MAX_M);
    if (!near.length) return null;
    const dist = d => { const m = Math.max(50, Math.round(d / 50) * 50); return m >= 1000 ? `${I18n.dec((m / 1000).toFixed(1))} km` : `${m} m`; };
    return h('div', { class: 'muted spots' }, t('spots.line', { list: near.map(s => `${SPOT_ICONS[s.k]} ${t('spots.' + s.k)} ${s.name} ≈ ${dist(s.d)}`).join(' · ') }));
  }
  // R6-37, R8-A9: Lage zum Viertel. Abstand nur mit Koordinaten; Airbnb zeigt die Lage ungefähr (±500 m), darum „≈“ und 50-m-Schritte.
  function areaLines(area) {
    const far = m => m >= 1000 ? `${I18n.dec((m / 1000).toFixed(1))} km` : `${m} m`;
    return [
      area?.dist != null ? h('div', { class: 'muted dist' }, t('search.distance', { d: far(Math.round(area.dist / 50) * 50), name: area.name })) : null,
      // Die Sehenswürdigkeit gehört zum Viertel, ihr Abstand zählt ab dessen Zentrum (nicht ab der Unterkunft)
      area?.poi ? h('div', { class: 'muted poi' }, t(area.poiM != null ? 'area.poiAt' : 'area.poi', { name: area.poi, area: area.name, d: far(Math.round(area.poiM / 50) * 50) })) : null,
    ];
  }

  // R7-501: Rabatt-Hinweis mit den Daten, für die er gilt
  function dealText(kind, sp) {
    if (kind !== 'lastMinute' && kind !== 'earlyBird') return null;
    const deal = t('deal.' + kind), day = d => I18n.date(new Date(d + 'T12:00:00'), { day: 'numeric', month: 'short' });
    return sp?.checkin && sp?.checkout ? t('deal.dates', { deal, from: day(sp.checkin), to: day(sp.checkout) }) : t('deal.noDates', { deal });
  }

  const SMC = window.StayMatchContent = { scale, readableClass, assistanceNote, reopen, logError, areaLines, spotLine, alive, onStop, setMin, warnText, sourceIcon, dealText, recordQuality, reportStatus, say, isList, ready, isPaused, scamHelp, SCHEMA, migrateListing, rootOf, searchKey, getListing, saveListing, flushListing, allListings, getTrip, tripKey, h, linkTarget, scoreColor, themeClass, panel, lightbox, closeLightbox, overlay, copyText, settings, saveSetting, settingsListeners, keys, T, REPORT_URL, search: null, room: null, start };
  let started = false;
  // R7-76: start() ruft content-listing.js auf. Fehlt genau diese Datei, meldet sich sonst niemand: nach kurzer Zeit selbst prüfen
  const startGuard = setTimeout(() => { if (!started && alive()) start(); }, T.startGuard ?? 3000);
  function start() {
    started = true;
    clearTimeout(startGuard);
    // R7: fehlt ein Seiten-Modul (Syntaxfehler, halbes Update), nicht in jedem route() stumm werfen
    if (!SMC.search || !SMC.room) {
      console.debug('StayMatch: Modul fehlt', { search: !!SMC.search, room: !!SMC.room });
      if (isList(location.pathname) || P.ROOM_RE.test(location.pathname)) panel('sm-error', t('panel.incomplete.title'), [h('div', { class: 'err' }, t('panel.incomplete.text'))]);
      return;
    }
    let lastUrl = '', lastKey = '', lastRoom = '', debounce = null, emptyTimer = null, roomTimer = null, waiting = null;
    // Unterkunft lesen, sobald die Seite so weit ist; spätestens nach 10 s mit dem, was da ist
    const readRoom = () => {
      if (!waiting) return;
      const { id } = waiting;
      waiting = null; clearTimeout(roomTimer);
      SMC.room.handle(id).catch(e => logError('room', e));
    };
    const relevant = () => isList(location.pathname) || P.ROOM_RE.test(location.pathname);
    // R5-113: die Seite nur auf Trefferlisten und Unterkunftsseiten beobachten, sonst ist der Observer abgehängt.
    // Die Skripte bleiben auf der ganzen Domain geladen: Airbnb wechselt ohne Neuladen dorthin.
    let observer = null, watching = false;
    function watch() {
      const on = relevant() && !document.hidden; // R6-161
      if (!observer || on === watching) return;
      watching = on;
      if (on) observer.observe(document.body, { childList: true, subtree: true }); else observer.disconnect();
    }
    function route() {
      if (!alive()) return;
      watch();
      reposition();
      const path = location.pathname;
      const roomId = path.match(P.ROOM_RE)?.[1];
      if (location.href !== lastUrl) {
        const key = searchKey();
        lastUrl = location.href;
        if (key !== lastKey) { lastKey = key; closeLightbox(); SMC.search.reset(); } else if (isList(path)) { SMC.search.handle().catch(e => logError('search', e)); return; }
        clearTimeout(emptyTimer); clearTimeout(roomTimer); // R6-158: kein Raum-Panel für eine schon verlassene Seite
        waiting = null;
        if (!roomId) document.getElementById('sm-room')?.remove();
        if (!isList(path)) { closeLightbox(); document.getElementById('sm-search')?.remove(); document.getElementById('sm-error')?.remove(); }
        if (roomId) {
          const old = lastRoom ? SMC.room.stamp() : {};
          waiting = { id: roomId, other: lastRoom && lastRoom !== roomId ? old.title : null, same: lastRoom === roomId ? old.book : null };
          roomTimer = setTimeout(readRoom, T.roomDelay ?? 10000);
        }
        else if (isList(path)) emptyTimer = setTimeout(() => SMC.search.checkEmpty(), T.diagDelay ?? 9000);
        lastRoom = roomId || '';
      }
      if (isList(path)) SMC.search.handle().catch(e => logError('search', e));
      else if (roomId) { if (!waiting) SMC.room.refresh(roomId); else if (SMC.room.ready(waiting)) readRoom(); }
    }
    SMC.route = route;
    // Erst wenn die Einstellungen (Pause!) geladen sind: sonst schreibt die Suchseite schon mit den Standardwerten
    const hook = () => {
    observer = new MutationObserver(muts => {
      if (!alive()) return;
      // eigene Änderungen ignorieren
      const ours = n => n?.nodeType === 1 && !!n.closest('[data-staymatch]');
      if (muts.every(m => ours(m.target) || (m.addedNodes.length && [...m.addedNodes].every(ours)))) return;
      yieldToDialog(); // sofort, nicht erst nach der Wartezeit
      clearTimeout(debounce); debounce = setTimeout(route, T.debounce ?? 700);
    });
    // Seitenwechsel ohne Neuladen: Navigation API (Chrome 102+), sonst Rückfall auf langsames Abfragen
    // R7: mit Navigation API kein zusätzliches popstate (sonst lief route() bei Zurück doppelt)
    const onNav = () => route(), onEntry = () => watch();
    const hasNav = !!window.navigation?.addEventListener;
    if (hasNav) {
      window.navigation.addEventListener('navigatesuccess', onNav);
      window.navigation.addEventListener('currententrychange', onEntry); // auch wenn die Navigation der Seite nicht „erfolgreich“ endet
      onStop(() => { window.navigation.removeEventListener('navigatesuccess', onNav); window.navigation.removeEventListener('currententrychange', onEntry); });
    }
    else window.addEventListener('popstate', onNav);
    // R6-161: im verdeckten Tab weder beobachten noch abfragen; beim Zurückkommen einmal nachholen
    let poll = null;
    const startPoll = () => { if (!hasNav) poll = setInterval(() => { if (alive() && location.href !== lastUrl) route(); }, T.poll ?? 1000); };
    const onVisibility = () => {
      clearInterval(poll);
      if (document.hidden) { clearTimeout(debounce); watch(); } else { startPoll(); route(); }
    };
    document.addEventListener('visibilitychange', onVisibility);
    onStop(() => { clearInterval(poll); window.removeEventListener('popstate', onNav); document.removeEventListener('visibilitychange', onVisibility); });
    onStop(() => { observer.disconnect(); watching = false; clearTimeout(debounce); clearTimeout(emptyTimer); });
    // Symbol in der Leiste farbig (Backlog 713); nach „Zurück“ aus dem Seitenspeicher erneut, Chrome hat es dann zurückgesetzt
    const colorIcon = () => { try { chrome.runtime.sendMessage?.({ type: 'sm-airbnb' })?.catch?.(() => {}); } catch {} };
    colorIcon();
    window.addEventListener('pageshow', colorIcon);
    onStop(() => window.removeEventListener('pageshow', colorIcon));
    route(); // auch ein im Hintergrund geöffneter Tab wird einmal gelesen
    if (!document.hidden) startPoll();
    };
    T.api = { route, handleSearch: () => SMC.search.handle(), handleRoom: id => SMC.room.handle(id), checkEmpty: () => SMC.search.checkEmpty(), onKey };
    ready.then(hook);
  }
})();
