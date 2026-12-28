const { APP_URL } = window.StayMatchCore;
const I18n = window.StayMatchI18n;
const t = (k, v) => I18n.t(k, v);
// Sprache aus den Einstellungen ('auto' = Airbnb-Seite bzw. Browser), statische Texte per data-i18n
function applyLang(l) { I18n.setLang(l); I18n.apply(document); document.documentElement.lang = I18n.lang(); }
const langReady = chrome.storage.local.get('settings').then(r => { applyLang(r.settings?.lang); $('aiInfo').textContent = aiStatus(self); }).catch(() => {});
// IDEEN 390: „Neue Version“ für die von Hand geladene Erweiterung (update.js); aus dem Store kommt nichts davon
async function showUpdate() {
  const U = window.StayMatchUpdate, manual = !!U?.manual();
  $('optUpdateRow').hidden = !manual;
  if (!manual) return;
  await langReady;
  const latest = await U.check(), box = $('update');
  box.hidden = !latest;
  if (!latest) return;
  box.querySelector('b').textContent = t('popup.update.new', { v: latest });
  box.querySelector('a').href = new URL(I18n.lang() === 'en' ? '/en#plugin' : '/#plugin', APP_URL).href;
}
const cnt = (key, n) => typeof n === 'number' ? t(key, { n }) : t(key + '.other', { n });
document.getElementById('app').href = APP_URL;
let tagFilter = '', tab = 'top', listings = {}, lastSearch = null, trip = null, query = '', extraKeys = {}, sortBy = 'seen', onlyBooked = false;
const I = window.StayMatchImport;
const X = window.StayMatchExtras || null; // R7 E: Popup-Werkzeuge (in alten Tests nicht geladen)
const LIMIT = 100, STALE_MS = 24 * 3600 * 1000;
// R7: gleiche Hostprüfung wie isRoomUrl (Regex ließ „www.airbnb.evil.com“ durch)
const safeSearchUrl = u => { const x = parseUrl(u); const d = StayMatchCore.AIRBNB_DOMAINS; return x && x.protocol === 'https:' && d.some(h => x.hostname === h || x.hostname === 'www.' + h) && x.pathname.startsWith('/s/') ? u : null; };

const $ = id => document.getElementById(id);
// R6-82: „⚠️“ nicht vorlesen, dafür „Warnung:“ nur für Screenreader
const warnText = s => String(s).split(/⚠️?\s*/).flatMap((part, i) => (i ? [h('span', { 'aria-hidden': 'true' }, '⚠️ '), h('span', { class: 'sr' }, I18n.t('panel.warnPrefix')), part] : part ? [part] : []));
function h(tag, attrs = {}, ...kids) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k === 'class') e.className = v;
    else if (k.startsWith('on')) { if (typeof v === 'function') e[k] = v; }
    else if (['href', 'src', 'action', 'formaction', 'srcset', 'poster', 'data'].includes(k.toLowerCase()) && !/^(https?:\/\/|blob:|#|\/(?!\/))/i.test(String(v))) continue; // kein javascript:/data:
    else e.setAttribute(k, v);
  }
  for (const k of kids.flat(Infinity)) if (k != null && k !== false) e.append(k instanceof Node ? k : String(k));
  return e;
}
const avg = a => a.length ? a.reduce((x, y) => x + y, 0) / a.length : null;
const parseUrl = u => { try { return new URL(String(u || '')); } catch { return null; } };
// Nur echte Airbnb-Unterkunftsseiten (Host exakt aus der Domainliste, nicht per Regex)
const isRoomUrl = u => { const x = parseUrl(u); const d = StayMatchCore.AIRBNB_DOMAINS; return !!x && x.protocol === 'https:' && d.some(h => x.hostname === h || x.hostname === 'www.' + h) && /^\/(?:rooms|luxury\/listing)\//.test(x.pathname); };
const safeUrl = u => isRoomUrl(u) ? u : '#';
// Bilder nur vom Airbnb-CDN (verhindert Tracking-Pixel über importierte Dateien)
const isCdnImage = u => { const x = parseUrl(u); return !!x && x.protocol === 'https:' && (x.hostname === 'muscache.com' || x.hostname.endsWith('.muscache.com')); };

// R7: nur die nötigen Schlüssel lesen (nicht Pool, Bewertungstexte usw.), wenn der Browser getKeys kennt (Chrome 130+)
async function readStore() {
  const s = chrome.storage.local;
  if (typeof s.getKeys !== 'function') return s.get(null);
  const keys = (await s.getKeys()).filter(k => k.startsWith('l:') || ['lastSearch', 'trip', 'settings', 'stats', 'tasteIgnore', 'tasteOff', 'pot', 'partnerTaste', 'friendLikes', 'quick', 'pageStatus', 'pageQuality', 'parserHealth'].includes(k));
  return keys.length ? s.get(keys) : {};
}
// Tab, Sortierung und Scrollposition merken (Sitzungsspeicher, sonst lokal); das Popup schließt sich bei jedem Klick daneben
const uiStore = () => chrome.storage.session || chrome.storage.local;
let uiRestored = false, savedScroll = 0;
async function restoreUi() {
  try {
    const u = (await uiStore().get('popupUi')).popupUi || {};
    if (['top', 'all', 'liked', 'disliked'].includes(u.tab)) tab = u.tab;
    if (['seen', 'price', 'rating', 'booked'].includes(u.sort)) sortBy = u.sort;
    onlyBooked = !!u.onlyBooked; savedScroll = +u.scroll || 0;
    const b = tabs.find(x => x.dataset.tab === tab);
    if (b) tabs.forEach(x => { x.classList.toggle('on', x === b); x.setAttribute('aria-selected', String(x === b)); x.tabIndex = x === b ? 0 : -1; });
    if (b) $('list').setAttribute('aria-labelledby', b.id);
    $('sort').value = sortBy; $('onlyBooked').checked = onlyBooked;
  } catch {}
}
function restoreScroll() { if (savedScroll) $('list').scrollTop = savedScroll; }
let saveUiT = null;
function saveUi() {
  clearTimeout(saveUiT);
  saveUiT = setTimeout(() => { try { Promise.resolve(uiStore().set({ popupUi: { tab, sort: sortBy, onlyBooked, scroll: $('list').scrollTop } })).catch(() => {}); } catch {} }, 150);
}
async function load() {
  await langReady;
  const all = await readStore();
  listings = Object.fromEntries(Object.entries(all).filter(([k, v]) => k.startsWith('l:') && v && v.id).map(([, v]) => [v.id, I.migrateListing(v)]));
  lastSearch = all.lastSearch || null; trip = all.trip || null;
  renderPot(all.pot);
  if (globalThis.StayMatchCore.tripOver(trip)) { trip = null; await chrome.storage.local.remove(['trip', 'tripFrom']); } // Reise vorbei
  extraKeys = { quick: all.quick || {}, settings: all.settings || {}, stats: all.stats || null, tasteIgnore: all.tasteIgnore || [], tasteOff: all.tasteOff || [], friendLikes: all.friendLikes || {}, partnerTaste: all.partnerTaste || null, pageStatus: all.pageStatus || null, pageQuality: all.pageQuality || null, parserHealth: all.parserHealth || null };
  if (!uiRestored) { await restoreUi(); await restoreUndo(); }
  render();
  if (!uiRestored) { uiRestored = true; restoreScroll(); }
}

// R7-642: Budget-Topf über Etappen; gespeichert unter „pot“, leeres Gesamtbudget schaltet ihn aus
function renderPot(pot) {
  $('potTotal').value = pot?.total || ''; $('potNights').value = pot?.nights || ''; $('potFrom').value = pot?.from || '';
}
for (const id of ['potTotal', 'potNights', 'potFrom']) $(id).onchange = async () => {
  const total = Math.round(Number($('potTotal').value)), nights = Math.round(Number($('potNights').value));
  if (total > 0 && nights > 0) await chrome.storage.local.set({ pot: { total, nights, from: $('potFrom').value || I.localDay() } });
  else await chrome.storage.local.remove('pot');
};

function profile(all) {
  const prof = extraKeys.quick?.profile; // R7-597: Geschmack des gewählten Wunsch-Profils
  const items = window.StayMatchRank.tasteItemsFor(all, prof);
  const liked = items.filter(i => window.StayMatchRank.tasteVote(i) === 1);
  // Dieselben Eingaben wie die Wertung: mit der Liste eines Partners, ohne gestrichene Orte
  const gone = new Set((extraKeys.tasteIgnore || []).map(x => String(x).toLowerCase()));
  const basis = window.StayMatchRank.mergeTaste(all, extraKeys.partnerTaste?.items).map(i => gone.has(String(i.locality || '').toLowerCase()) ? { ...i, locality: null } : i);
  const learned = window.StayMatchRank.buildTaste(basis, prof);
  if (!learned) return [t('popup.profile.empty')];
  // R7-650: jeder gelernte Schluss steht einzeln da und lässt sich streichen (Preis je Währung wie im Ranking)
  const R0 = window.StayMatchRank;
  const off = extraKeys.tasteOff || [];
  const taste = R0.dropTaste(learned, off);
  // Ab welcher Note das Ranking 👍 erwartet: Median minus 0,05 (rank.js buildTaste), nicht der Durchschnitt
  const r = taste.minRating;
  const prices = Object.entries(taste.avgPricePerNightByCurrency || {}).map(([c, v]) => t('popup.perNight', { n: Math.round(v), c })).join(' · ');
  const disliked = [...(taste.dislikedLocalities || []), ...(taste.dislikedKinds || []).map(k => t('popup.taste.' + k)),
    ...Object.entries(taste.dislikedPricePerNightByCurrency || {}).map(([c, v]) => t('popup.perNight', { n: Math.round(v), c }))];
  const facts = [
    ['price', prices],
    ['rating', r != null && t('popup.minRating', { r: I18n.dec(r.toFixed(2)) })],
    ['kind', R0.learnedKinds(taste).map(k => t('popup.taste.' + k)).join(', ')],
    ['lux', taste.luxShare >= 0.5 && t('popup.taste.lux')],
    ['dislike', disliked.length > 0 && t('popup.disliked', { list: disliked.join(', ') })],
  ].filter(([, text]) => text);
  const setOff = async next => { await chrome.storage.local.set({ tasteOff: next }); extraKeys.tasteOff = next; render(); };
  const factNodes = facts.flatMap(([k, text], i) => [i ? ' · ' : '', text, h('button', { title: t('popup.dropTitle', { p: text }), 'aria-label': t('popup.dropAria', { p: text }), onclick: () => setOff([...off, k]) }, '✕')]);
  // R7 E: Geschmack korrigieren: Orte einzeln streichen (zählen dann nicht mehr für den Geschmack)
  const ign = new Set((extraKeys.tasteIgnore || []).map(x => String(x).toLowerCase()));
  const places = [...new Set(liked.map(i => i.locality).filter(Boolean))].filter(p => !ign.has(p.toLowerCase())).slice(0, 4);
  const drop = p => async () => { const next = [...(extraKeys.tasteIgnore || []), p]; await chrome.storage.local.set({ tasteIgnore: next }); extraKeys.tasteIgnore = next; render(); };
  return [h('b', {}, t('popup.profile.taste')), t('popup.profile.from', { n: liked.length }), factNodes,
    places.length ? [t('popup.places'), ...places.flatMap((p, i) => [i ? ', ' : '', p, h('button', { title: t('popup.dropTitle', { p }), 'aria-label': t('popup.dropAria', { p }), onclick: drop(p) }, '✕')])] : null,
    ign.size ? h('div', { class: 'muted' }, t('popup.struck', { list: [...ign].join(', ') }), h('button', { onclick: async () => { await chrome.storage.local.set({ tasteIgnore: [] }); extraKeys.tasteIgnore = []; render(); } }, t('popup.reset'))) : null,
    off.length ? h('div', { class: 'muted' }, t('popup.struck', { list: off.map(k => t('popup.fact.' + k)).join(', ') }), h('button', { onclick: () => setOff([]) }, t('popup.reset'))) : null];
}

// R5-178: nach der Abreise einmal fragen, ob der Passt-Wert stimmte; Antwort bleibt lokal und zählt fürs Geschmacksprofil
const FITS = [[1, 'popup.retro.yes'], [0, 'popup.retro.partly'], [-1, 'popup.retro.no']];
const pendingRetro = items => items.filter(i => !i.retro && DATE.test(i.booked?.checkout || '') && i.booked.checkout <= I.localDay())
  .sort((a, b) => b.booked.checkout.localeCompare(a.booked.checkout));
function renderRetro(items) {
  const i = pendingRetro(items)[0];
  $('retro').hidden = !i;
  if (!i) return $('retro').replaceChildren();
  const answer = fit => async () => {
    const retro = { fit, at: Date.now(), ...(i.booked.score != null ? { score: i.booked.score } : {}) };
    try { await chrome.storage.local.set({ ['l:' + i.id]: { ...i, retro } }); } catch { $('retroInfo').textContent = t('popup.notPossible'); return; }
    listings[i.id] = { ...i, retro };
    render();
    $('retroInfo').textContent = t('popup.retro.saved');
    ($('retro').querySelector('button') || $('tab-' + tab)).focus();
  };
  const title = i.title || t('popup.stay');
  $('retro').replaceChildren(
    h('b', { id: 'retroQ' }, i.booked.score != null ? t('popup.retro.askScore', { title, n: i.booked.score }) : t('popup.retro.ask', { title })),
    h('div', { role: 'group', 'aria-labelledby': 'retroQ' }, FITS.map(([fit, key]) => h('button', { class: 'lnk', 'data-fit': fit, onclick: answer(fit) }, t(key)))));
}

// R7: gemerkte Reisedaten an den Link hängen (Preis und Verfügbarkeit gleich sichtbar), nur gültige, nicht vergangene Daten
const DATE = /^\d{4}-\d{2}-\d{2}$/;
function roomLink(i) {
  // R7-710: von Hand gemerkte Unterkünfte liegen auf anderen Seiten
  if (i.manual) return window.StayMatchManual?.webUrl(i.url) || '#';
  const u = safeUrl(i.url);
  if (u === '#' || !DATE.test(i.checkin || '') || !DATE.test(i.checkout || '') || i.checkout <= i.checkin || i.checkin < I.localDay()) return u;
  const x = new URL(u); x.searchParams.set('check_in', i.checkin); x.searchParams.set('check_out', i.checkout);
  return x.href;
}

// R6-167: in den letzten 24 Stunden relativ („vor 3 Std.“), davor Datum mit Uhrzeit, damit mehrere Besuche am Tag unterscheidbar sind
function seenAt(ts, now = Date.now()) {
  const full = I18n.dateTime(ts, { dateStyle: 'medium', timeStyle: 'short' });
  const min = Math.floor(Math.max(0, now - ts) / 60000);
  if (min >= 24 * 60) return h('time', { datetime: new Date(ts).toISOString() }, full);
  const f = new Intl.RelativeTimeFormat(I18n.locale(), { numeric: 'auto', style: 'short' });
  const rel = min < 1 ? f.format(0, 'second') : min < 60 ? f.format(-min, 'minute') : f.format(-Math.floor(min / 60), 'hour');
  return h('time', { datetime: new Date(ts).toISOString(), title: full }, rel);
}

// 727: ein einzelner Eintrag; zurück geht es wie beim Löschen über „Rückgängig“ (auch mehrere nacheinander)
async function removeEntry(id) {
  const key = 'l:' + id, cur = (await chrome.storage.local.get(key))[key];
  if (cur) {
    undoSnap = { ...undoSnap, [key]: cur };
    await undoCopy('set', { wipeUndo: { snap: undoSnap, until: Date.now() + UNDO_MS } });
    await chrome.storage.local.remove(key);
  }
  await load();
  $('list').querySelector('[data-undo]')?.focus();
}
// 730: Notiz im Popup bearbeiten. Der Entwurf übersteht das Neuzeichnen (Suche, Sortierung, Tab).
let editing = null; // { id, text }
const focusNote = id => $('list').querySelector(`[data-note="${CSS_ID(id)}"]`)?.focus();
const CSS_ID = id => String(id).replace(/["\\]/g, '\\$&');
function openNote(i) {
  editing = editing?.id === i.id ? null : { id: i.id, text: i.note || '' };
  render();
  if (editing) $('noteEdit')?.focus(); else focusNote(i.id);
}
function closeNote() { const { id } = editing; editing = null; render(); focusNote(id); }
async function saveNote() {
  const { id, text } = editing, key = 'l:' + id;
  const cur = (await chrome.storage.local.get(key))[key]; // frisch lesen: eine offene Unterkunftsseite kann inzwischen geschrieben haben
  editing = null;
  if (cur) {
    const next = { ...cur, note: text.trim() };
    if (!next.note) delete next.note;
    try { await chrome.storage.local.set({ [key]: next }); } catch { editing = { id, text, failed: true }; return render(); }
  }
  await load(); focusNote(id);
}
function noteEditor() {
  const area = h('textarea', { id: 'noteEdit', rows: 3, maxlength: 5000, 'aria-label': t('popup.note.aria') });
  area.value = editing.text;
  area.oninput = () => { editing.text = area.value; };
  area.onkeydown = e => {
    if (e.key === 'Escape') { e.preventDefault(); closeNote(); } // preventDefault: Chrome schlösse sonst das Popup
    else if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); saveNote(); }
  };
  return h('div', { class: 'noteedit' }, area,
    h('div', {}, h('button', { class: 'lnk', onclick: saveNote }, t('popup.note.save')), ' · ', h('button', { class: 'lnk', onclick: closeNote }, t('popup.note.cancel'))),
    editing.failed ? h('div', { class: 'warn', role: 'alert' }, t('popup.note.failed')) : null);
}
function itemRow(i) {
  const name = i.title || t('popup.stay');
  const open = editing?.id === i.id;
  return h('div', { class: 'entry' }, itemLink(i), open ? noteEditor() : null, h('div', { class: 'acts' },
    h('button', { class: 'lnk', 'data-note': i.id, 'aria-expanded': String(open), 'aria-label': t('popup.note.editAria', { name }), onclick: () => openNote(i) }, t(i.note ? 'popup.note.edit' : 'popup.note.add')),
    h('button', { class: 'lnk', 'data-del': i.id, 'aria-label': t('popup.delete.aria', { name }), onclick: () => removeEntry(i.id) }, t('popup.delete'))));
}
// 733: Preisverlauf als kleine Linie. Wie beim Preisalarm nur Preise derselben Reise (Währung, Anreise, Nächte) wie der jüngste.
function priceLine(i) {
  const all = (Array.isArray(i.priceHistory) ? i.priceHistory : []).filter(e => e && Number.isFinite(e.p) && Number.isFinite(e.t));
  const last = all.at(-1);
  if (!last) return null;
  const same = all.filter(e => e.c === last.c && e.ci === last.ci && e.n === last.n).sort((a, b) => a.t - b.t);
  if (same.length < 2) return null;
  const W = 72, H = 18, M = 2, ps = same.map(e => e.p), lo = Math.min(...ps), span = Math.max(...ps) - lo, t0 = same[0].t, dt = same.at(-1).t - t0;
  const x = (e, n) => M + (W - 2 * M) * (dt ? (e.t - t0) / dt : n / (same.length - 1));
  const y = e => span ? H - M - (H - 2 * M) * (e.p - lo) / span : H / 2;
  const M$ = v => window.StayMatchRank.money(v, last.c);
  const label = t('popup.line.aria', { n: same.length, from: M$(same[0].p), to: M$(same.at(-1).p), min: M$(lo), max: M$(Math.max(...ps)) });
  const title = svg('title'); title.textContent = label;
  return h('div', { class: 'muted line' },
    svg('svg', { class: 'spark', width: W, height: H, viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': label }, title,
      svg('polyline', { fill: 'none', stroke: 'currentColor', 'stroke-width': '1.5', points: same.map((e, n) => `${x(e, n).toFixed(1)},${y(e).toFixed(1)}`).join(' ') })),
    h('span', { 'aria-hidden': 'true' }, ` ${M$(same[0].p)} → ${M$(same.at(-1).p)}`));
}
function itemLink(i) {
  return h('a', { class: 'item', href: roomLink(i), target: '_blank', rel: 'noopener' },
    h('div', {},
      h('div', {}, (i.booked ? '✅ ' : '') + (i.stars ? '★'.repeat(i.stars) + '☆'.repeat(5 - i.stars) + ' ' : i.vote === 1 ? '👍 ' : i.vote === -1 ? '👎 ' : '') + (i.title || t('popup.stay'))),
      h('div', { class: 'muted' }, [i.rating && '⭐ ' + i.rating, i.pricePerNight && window.StayMatchRank.money(i.pricePerNight, i.currency) + t('popup.nightSuffix'), i.locality, i.visits !== 0 && t('popup.seenTimes', { n: i.visits || 1 }), i.lastSeen && seenAt(i.lastSeen)].filter(Boolean).flatMap((x, n) => (n ? [' · ', x] : [x]))),
      priceLine(i),
      i.vote === 1 && i.priceDrop ? h('div', { class: 'drop' }, h('span', { 'aria-hidden': 'true' }, '📉 '), t('popup.priceDrop', { from: window.StayMatchRank.money(i.priceDrop.from, i.priceDrop.c), to: window.StayMatchRank.money(i.priceDrop.to, i.priceDrop.c), d: I18n.date(i.priceDrop.t, { day: '2-digit', month: '2-digit' }) })) : null,
      i.lastSeen && Date.now() - i.lastSeen > STALE_MS && i.pricePerNight ? h('div', { class: 'muted warn' }, t('popup.stale', { d: I18n.date(i.lastSeen, { day: '2-digit', month: '2-digit' }) })) : null,
      i.retro ? h('div', { class: 'muted' }, t('popup.retro.was', { a: t(FITS.find(([v]) => v === i.retro.fit)?.[1] || 'popup.retro.partly') })) : null,
      i.finalPrice ? h('div', { class: 'muted' }, t('popup.final', { p: window.StayMatchRank.money(i.finalPrice.total, i.finalPrice.currency || i.currency), a: I18n.date(i.finalPrice.checkin, { timeZone: 'UTC' }), b: I18n.date(i.finalPrice.checkout, { timeZone: 'UTC' }) })) : null,
      i.hints?.length ? h('div', { class: 'muted' }, warnText(i.hints.slice(0, 4).map(window.StayMatchHints.hintLabel).join(' · '))) : null,
      i.tags?.length ? h('div', { class: 'muted' }, i.tags.map(g => (Array.isArray(i.aiTags) && i.aiTags.includes(g) ? '🤖 ' : '🏷 ') + g).join(' · ')) : null,
      i.note ? h('div', { class: 'muted' }, '📝 ' + i.note) : null));
}

// R7: Einheit aus der Suche; ältere Einträge ohne isTotal: Reisesumme (stay) falls bekannt, sonst ohne Einheit
function topPrice(l) {
  const M = v => { const p = window.StayMatchRank.money(v, l.currency); return l.multiUnit ? t('rank.price.from', { p }) : p; };
  if (l.monthly) return `${M(l.totalPrice)} ${t('search.unit.month')}`;
  if (l.isTotal === true) return t('popup.price.total', { p: M(l.totalPrice) });
  if (l.isTotal === false) return t('popup.price.night', { p: M(l.totalPrice) });
  return l.stay != null ? t('popup.price.total', { p: M(l.stay) }) : M(l.totalPrice);
}

// R7-552: Schritte bei Betrugsverdacht, in der Sprache der Oberfläche, ohne Referrer
const scamLink = key => h('a', { href: I18n.lang() === 'en' ? 'https://staymatch.pro/en#verdacht' : 'https://staymatch.pro/#verdacht', target: '_blank', rel: 'noopener', referrerpolicy: 'no-referrer' }, t(key));

// R6-165: Vorschaubild nur vom Airbnb-CDN und nur, wenn Fotos an sind (bei Blindverkostung nie); kaputt → weg
function topPhoto(l) {
  const st = extraKeys.settings || {};
  if (st.panelPhotos === false || st.blind || !isCdnImage(l.image)) return null;
  const u = new URL(l.image);
  if (u.searchParams.has('im_w')) u.searchParams.set('im_w', '240'); // 56 px breit: kleine Fassung genügt
  const img = h('img', { alt: '', width: 56, height: 56, loading: 'lazy', decoding: 'async', referrerpolicy: 'no-referrer', class: 'pic', src: u.href });
  img.onerror = () => img.remove();
  return img;
}

function topRow(l, n) {
  const row = h('a', { class: 'item', href: safeUrl(l.url), target: '_blank', rel: 'noopener' },
    topPhoto(l),
    h('div', { class: 'body' },
      h('span', { class: 'score' }, l.score),
      h('div', {}, `${n}. ${l.title || l.kind || t('popup.stay')}`),
      l.lux ? h('div', { class: 'lux' }, t('search.lux.badge')) : null,
      h('div', { class: 'muted' }, [l.locality, l.rating && '⭐ ' + l.rating, l.totalPrice && topPrice(l)].filter(Boolean).join(' · ')),
      h('div', { class: 'muted' }, (l.why || []).slice(0, 2).join(' · ')),
      (l.warn || []).length ? h('div', { class: 'muted warn' }, warnText('⚠️ ' + l.warn.slice(0, 2).join(' · '))) : null));
  // Die Zeile ist selbst ein Link, darum steht die Hilfe darunter
  return (l.warn || []).some(window.StayMatchRank.isScamWarning) ? [row, h('div', { class: 'item muted' }, scamLink('room.scamHelp'))] : row;
}

// R5-173: „Gefällt mir“: zwei Einträge vergleichen und eine Lageskizze der Pins (SVG, keine Kacheln, kein Netz)
let cmpIds = ['', ''];
function svg(tag, attrs = {}, ...kids) {
  const e = document.createElementNS('http://www.w3.org/2000/svg', tag);
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v);
  e.append(...kids);
  return e;
}
const PINS = 20;
function miniMap(entries) {
  const pts = entries.filter(i => Number.isFinite(i.lat) && Number.isFinite(i.lon)).slice(0, PINS);
  if (!pts.length) return [h('div', { class: 'muted' }, t('popup.map.none'))];
  const k = Math.cos(avg(pts.map(i => i.lat)) * Math.PI / 180);
  const xs = pts.map(i => i.lon * k), ys = pts.map(i => -i.lat);
  const W = 300, H = 160, M = 14, x0 = Math.min(...xs), y0 = Math.min(...ys), dx = Math.max(...xs) - x0, dy = Math.max(...ys) - y0;
  const f = Math.min((W - 2 * M) / (dx || 1), (H - 2 * M) / (dy || 1));
  const at = i => [dx ? W / 2 + (xs[i] - x0 - dx / 2) * f : W / 2, dy ? H / 2 + (ys[i] - y0 - dy / 2) * f : H / 2];
  const map = svg('svg', { viewBox: `0 0 ${W} ${H}`, role: 'group', 'aria-label': t('popup.map.aria', { n: pts.length }) });
  pts.forEach((i, n) => {
    const [x, y] = at(n), url = roomLink(i), name = i.title || t('popup.stay');
    const num = svg('text', { x, y: y + 3.5, 'text-anchor': 'middle' }); num.textContent = String(n + 1);
    const title = svg('title'); title.textContent = `${n + 1}. ${name}`;
    map.append(svg('a', { ...(url === '#' ? {} : { href: url, target: '_blank', rel: 'noopener' }), class: cmpIds.includes(i.id) ? 'on' : '', 'aria-label': `${n + 1}. ${name}` }, title, svg('circle', { cx: x, cy: y, r: 9 }), num));
  });
  return [map, h('ol', {}, pts.map(i => h('li', {}, i.title || t('popup.stay'))))];
}
function compareTable(a, b) {
  const money = i => i.pricePerNight ? window.StayMatchRank.money(i.pricePerNight, i.currency) : '–';
  const rows = [['popup.cmp.price', money], ['popup.cmp.rating', i => i.rating ? `${I18n.dec(String(i.rating))}${i.reviewCount ? ` (${i.reviewCount})` : ''}` : '–'],
    ['popup.cmp.place', i => i.locality || '–'], ['popup.cmp.beds', i => i.beds ?? '–'], ['popup.cmp.bedrooms', i => i.bedrooms ?? '–'],
    ['popup.cmp.tags', i => (i.tags || []).join(', ') || '–'], ['popup.cmp.note', i => i.note || '–']];
  return h('table', {}, h('tr', {}, h('td', {}), [a, b].map(i => h('th', { scope: 'col' }, i.title || t('popup.stay')))),
    rows.map(([key, f]) => h('tr', {}, h('th', { scope: 'row' }, t(key)), h('td', {}, String(f(a))), h('td', {}, String(f(b))))));
}
function renderLikedTools(shown) {
  const box = $('likedTools');
  box.hidden = tab !== 'liked' || !Object.values(listings).some(i => i.vote === 1);
  if (box.hidden) return;
  const liked = Object.values(listings).filter(i => i.vote === 1);
  cmpIds = cmpIds.map(id => liked.some(i => i.id === id) ? id : '');
  const [a, b] = cmpIds.map(id => liked.find(i => i.id === id));
  const open = !!box.querySelector('details')?.open; // Aufklappzustand über den Neuaufbau retten
  const pick = n => h('select', { id: 'cmp' + n, 'aria-label': t('popup.cmp.pick', { n: n + 1 }), onchange: e => { cmpIds[n] = e.target.value; render(); $('cmp' + n).focus(); } },
    h('option', { value: '' }, t('popup.cmp.choose')), liked.map(i => h('option', { value: i.id }, i.title || t('popup.stay'))));
  const picks = [pick(0), pick(1)];
  box.replaceChildren(h('div', {}, h('a', { id: 'cardsLink', href: 'cards.html', target: '_blank', rel: 'noopener' }, t('cards.open'))), h('details', {}, h('summary', {}, t('popup.cmp.summary')),
    ...picks, a && b && a !== b ? compareTable(a, b) : h('div', { class: 'muted' }, t('popup.cmp.hint')), ...miniMap(shown)));
  picks.forEach((s, n) => { s.value = cmpIds[n]; });
  box.querySelector('details').open = open;
}

// R7: ein Einstiegstext, Direktweg zuerst
const startText = () => t('popup.start');
const DIAG_FRESH_MS = 30 * 60e3; // ältere Diagnose gilt als unbekannt
// Diagnose: hat die zuletzt geöffnete Airbnb-Seite etwas ergeben? Nur Zahlen; älter als 30 Minuten gilt als unbekannt.
function pageStatusText(st, now = Date.now()) {
  if (!st || !Number.isFinite(st.at) || now - st.at > DIAG_FRESH_MS) return '';
  const kind = t(st.kind === 'room' ? 'popup.kind.room' : st.kind === 'wishlist' ? 'popup.kind.wishlist' : 'popup.kind.search');
  if (st.empty) return t('popup.status.empty', { kind });
  return st.ok ? (st.kind === 'room' ? t('popup.status.ok', { kind }) : t('popup.status.okN', { kind, found: st.found })) : t('popup.status.fail', { kind });
}
// R5-174: Ampel je Feld für die zuletzt gelesene Seite und Zähler über Tage. Wort plus Zeichen, nicht nur Farbe.
const FIELDS = ['price', 'stars', 'beds', 'coords'];
const light = share => (share >= 0.8 ? ['🟢', 'good'] : share >= 0.5 ? ['🟡', 'part'] : ['🔴', 'bad']);
// Einbruch: der jüngste Tag liest ein Feld mindestens 30 Prozentpunkte seltener als die Tage davor (genug Fälle auf beiden Seiten)
function healthDrops(days) {
  const keys = Object.keys(days || {}).sort(), last = days?.[keys.at(-1)], before = keys.slice(0, -1).map(k => days[k]);
  const n = before.reduce((a, d) => a + d.n, 0);
  if (!last || last.n < 10 || n < 30) return [];
  return FIELDS.filter(f => before.reduce((a, d) => a + d[f], 0) / n + 0.3 <= last[f] / last.n);
}
function renderCheck(now = Date.now()) {
  if ($('checkPage').getAttribute('aria-expanded') !== 'true') { $('checkOut').replaceChildren(); return; }
  const q = extraKeys.pageQuality, days = extraKeys.parserHealth?.days || {}, drops = healthDrops(days);
  const fresh = q?.n > 0 && now - q.at <= DIAG_FRESH_MS;
  const week = Object.keys(days).sort().slice(-7).reverse();
  $('checkOut').replaceChildren(
    fresh ? h('ul', { style: 'list-style:none;padding:0;margin:4px 0' }, FIELDS.map(f => { const have = q.n - q[f], [icon, word] = light(have / q.n);
      return h('li', {}, h('span', { 'aria-hidden': 'true' }, icon + ' '), t('popup.check.line', { field: t('popup.check.' + f), have, n: q.n, state: t('popup.check.' + word) })); }))
      : h('div', { class: 'muted' }, t('popup.check.none')),
    drops.length ? h('div', { class: 'warn', role: 'alert' }, warnText('⚠️ ' + t('popup.check.drop', { fields: drops.map(f => t('popup.check.' + f)).join(', ') }))) : null,
    week.length ? h('details', {}, h('summary', {}, t('popup.check.history')), h('ul', {}, week.map(d => h('li', {}, t('popup.check.day', { d: I18n.date(Date.parse(d)), n: days[d].n,
      gaps: FIELDS.map(f => `${t('popup.check.' + f)} ${days[d][f]}`).join(', ') }))))) : null);
}
// Fragt das Panel im aktiven Tab; ohne Antwort (andere Seite, Tab vor der Installation geöffnet) sagt das Popup, was zu tun ist. Ohne Recht „tabs“.
$('showPanel').onclick = async () => {
  if (extraKeys.settings?.overlayOff) { $('showPanelInfo').textContent = t('popup.overlayOff'); return; }
  let shown = false;
  try {
    shown = !!(await chrome.runtime.sendMessage({ type: 'sm-show' }))?.shown; // die Tabs fragt der Service Worker
  } catch {}
  $('showPanelInfo').textContent = t(shown ? 'popup.showPanel.done' : 'popup.showPanel.none');
};
$('checkPage').onclick = async () => {
  const open = $('checkPage').getAttribute('aria-expanded') !== 'true';
  $('checkPage').setAttribute('aria-expanded', String(open));
  if (open) { const r = await chrome.storage.local.get(['pageQuality', 'parserHealth']); extraKeys.pageQuality = r.pageQuality || null; extraKeys.parserHealth = r.parserHealth || null; }
  renderCheck();
};

function render() {
  $('pageStatus').textContent = extraKeys.settings?.overlayOff ? t('popup.overlayOff') : pageStatusText(extraKeys.pageStatus);
  const items = Object.values(listings).sort((a, b) => (b.lastSeen || 0) - (a.lastSeen || 0));
  $('profile').replaceChildren(h('span', {}, profile(items)));
  $('retroInfo').textContent = '';
  renderRetro(items);
  const chain = X?.chainNotes?.(items) || [];
  $('tripChain').replaceChildren(...chain.map(x => h('div', { class: 'warn' }, warnText('⚠️ ' + x))));
  renderPartner(items);
  $('trip').replaceChildren(trip
    ? t('popup.trip', { city: trip.city || '?', people: cnt('popup.people', trip.people?.length || '?'), nights: trip.nights || '?', budget: trip.budget ? ` · ${trip.budget} ${trip.currency || '€'}` : '', areas: trip.areas?.length || 0 })
    : startText());
  let rows, likedShown = [];
  if (tab === 'top') {
    rows = lastSearch?.top?.length
      ? [h('div', { class: 'item muted', style: 'display:block' }, t('popup.lastSearch', { d: I18n.dateTime(lastSearch.at) }),
          safeSearchUrl(lastSearch.url) ? [' · ', h('a', { href: safeSearchUrl(lastSearch.url), target: '_blank', rel: 'noopener' }, t('popup.reopen'))] : null), ...lastSearch.top.map((l, n) => topRow(l, n + 1))]
      : [h('div', { class: 'item muted' }, trip ? startText() : t('popup.noSearch'))];
  } else {
    const q = query.trim().toLowerCase();
    const SORTS = { seen: (a, b) => (b.lastSeen || 0) - (a.lastSeen || 0), price: (a, b) => (a.pricePerNight ?? Infinity) - (b.pricePerNight ?? Infinity), rating: (a, b) => (b.rating || 0) - (a.rating || 0), booked: (a, b) => (b.booked?.at || 0) - (a.booked?.at || 0) };
    const shown = items.filter(i => (tab === 'all' || (tab === 'liked' ? i.vote === 1 : i.vote === -1)) && (!onlyBooked || i.booked) && (!tagFilter || (i.tags || []).includes(tagFilter)) &&
      (!q || [i.title, i.locality, i.note, ...(i.tags || [])].some(s => (s || '').toLowerCase().includes(q)))).sort(SORTS[sortBy] || SORTS.seen);
    likedShown = shown;
    rows = shown.length ? shown.slice(0, LIMIT).map(itemRow) : [h('div', { class: 'item muted' }, t(tab === 'liked' && !items.some(i => i.vote === 1) ? 'popup.liked.empty' : 'popup.nothing'))];
    if (shown.length > LIMIT) rows.push(h('div', { class: 'item muted' }, t('popup.moreRows', { n: shown.length - LIMIT })));
  }
  const allTags = [...new Set(items.flatMap(i => i.tags || []))].sort();
  if (tagFilter && !allTags.includes(tagFilter)) tagFilter = '';
  $('tagFilter').replaceChildren(h('option', { value: '' }, t('popup.tag.all')), ...allTags.map(g => h('option', { value: g }, g)));
  $('tagFilter').value = tagFilter; $('tagFilter').parentElement.hidden = !allTags.length;
  $('search').hidden = tab === 'top'; $('sortbar').hidden = tab === 'top';
  $('list').replaceChildren(...(undoSnap ? [undoRow()] : []), ...rows.flat()); // R6-168: übersteht Tab-Wechsel und Neuzeichnen
  renderLikedTools(likedShown);
  renderExtras(items);
  renderFriends();
}
// Bilanz über den Verlauf. visits === 0: nur auf der Suchseite bewertet, nie angesehen. Ø getrennt je Währung.
function totalsText(items) {
  const seen = items.filter(i => i.visits !== 0), liked = items.filter(i => i.vote === 1).length;
  if (!seen.length && !liked) return '';
  const byCur = Object.create(null); // Währung kann aus Importdateien stammen („toString“)
  for (const i of seen) if (i.pricePerNight > 0) (byCur[window.StayMatchRank.normCur(i.currency) || '€'] ||= []).push(i.pricePerNight);
  const prices = Object.entries(byCur).map(([c, v]) => t('popup.totals.avg', { p: window.StayMatchRank.money(Math.round(avg(v)), c) + t('popup.nightSuffix') }));
  return [t('popup.totals', { seen: seen.length, liked }), ...prices].join(', ');
}
// R7 E: Backup-Erinnerung (alle 3 Monate, ab 5 Einträgen) und Zähler „heute bewertet“
const BACKUP_MS = 90 * 864e5;
function renderExtras(items) {
  const st = extraKeys.settings || {};
  const due = items.length >= 5 && Date.now() - (st.lastBackup || st.firstUse || 0) > BACKUP_MS && st.firstUse;
  $('backup').hidden = !due;
  if (due) $('backup').replaceChildren(t('popup.backup'), h('button', { class: 'lnk', onclick: () => exportJson(true) }, t('popup.backupBtn')));
  if (!st.firstUse) setSetting({ firstUse: Date.now() });
  $('totals').textContent = totalsText(items);
  const today = I.localDay(), stt = extraKeys.stats;
  $('stats').textContent = stt?.day === today && stt.rated ? t('popup.stats', { rated: stt.rated, opened: stt.opened || 0 }) : '';
  // R7-652: erst nach dem Aufdecken, sonst verrät die Zahl schon etwas
  const blind = items.filter(i => i.blindVote);
  $('blindStats').textContent = !st.blind && blind.length ? t('popup.blindStats', { n: blind.length, k: blind.filter(i => i.vote !== i.blindVote).length }) : '';
  const pu = st.pauseUntil || 0;
  $('pauseInfo').textContent = pu > Date.now() ? t('popup.pause.until', { t: new Date(pu).toLocaleTimeString(I18n.locale(), { hour: '2-digit', minute: '2-digit' }) }) : '';
  $('pause').textContent = pu > Date.now() ? t('popup.pause.end') : t('popup.pause.start');
}

const tabs = [...document.querySelectorAll('nav button')];
function selectTab(b, focus) {
  tabs.forEach(x => { x.classList.toggle('on', x === b); x.setAttribute('aria-selected', String(x === b)); x.tabIndex = x === b ? 0 : -1; });
  $('list').setAttribute('aria-labelledby', b.id);
  tab = b.dataset.tab; render(); saveUi(); if (focus) b.focus();
}
tabs.forEach((b, i) => {
  b.onclick = () => selectTab(b);
  b.onkeydown = e => { // Pfeiltasten wechseln die Tabs
    const d = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
    if (d) { e.preventDefault(); selectTab(tabs[(i + d + tabs.length) % tabs.length], true); }
    else if (e.key === 'Home') { e.preventDefault(); selectTab(tabs[0], true); }
    else if (e.key === 'End') { e.preventDefault(); selectTab(tabs.at(-1), true); }
  };
});
$('search').oninput = e => { query = e.target.value; render(); };
$('tagFilter').onchange = e => { tagFilter = e.target.value; render(); };
$('sort').onchange = e => { sortBy = e.target.value; render(); saveUi(); };
$('onlyBooked').onchange = e => { onlyBooked = e.target.checked; render(); saveUi(); };
$('list').addEventListener('scroll', saveUi, { passive: true });
function download(name, text, type) {
  const url = URL.createObjectURL(new Blob([text], { type })), a = h('a', { href: url, download: name }); a.click();
  setTimeout(() => URL.revokeObjectURL?.(url), 1000); // R6-146: erst nach dem Start des Downloads freigeben
}
// R6-145: Auswahlmenü mit Bestätigungsknopf statt confirm/prompt. Ein Feld für CSV, JSON und Löschen; Esc oder „Abbrechen“ schließt.
let askFor = null;
function closeAsk(focus) {
  const b = askFor && $(askFor.id);
  askFor = null; $('ask').hidden = true; b?.setAttribute('aria-expanded', 'false'); if (focus) b?.focus();
}
function openAsk(id, { title, ok, choices, hint = () => '', backup = () => false, run }) {
  const again = askFor?.id === id;
  closeAsk();
  if (again) return;
  askFor = { id, run, backup };
  const sel = $('askChoice'), update = () => { $('askHint').textContent = hint(sel.value); $('askBackupRow').hidden = !backup(sel.value); };
  $('askTitle').textContent = title; $('askOk').textContent = ok;
  sel.replaceChildren(...choices.map(([value, label]) => h('option', { value }, label)));
  sel.value = choices[0][0]; sel.onchange = update; update();
  $('askBackup').checked = true; $('ask').hidden = false;
  $(id).setAttribute('aria-expanded', 'true'); sel.focus();
}
$('askOk').onclick = async () => {
  if (!askFor) return;
  const { run, backup } = askFor, v = $('askChoice').value, save = backup(v) && $('askBackup').checked;
  closeAsk(true);
  await run(v, save);
};
$('askCancel').onclick = () => closeAsk(true);
$('ask').onkeydown = e => { if (e.key === 'Escape') { e.preventDefault(); closeAsk(true); } }; // preventDefault: Chrome schlösse sonst das Popup
$('export').onclick = () => openAsk('export', { title: t('popup.ask.json'), ok: t('popup.ask.download'),
  choices: [['clean', t('popup.ask.json.clean')], ['full', t('popup.ask.json.full')]],
  hint: v => t(v === 'full' ? 'popup.ask.json.fullHint' : 'popup.ask.json.cleanHint'), run: v => exportJson(v === 'full') });
// Notizen, Namen, Reisedaten, Preisverlauf, Buchungen und Gastgeber-Kennungen sind persönlich: nur auf Wunsch mitnehmen
async function exportJson(withPrivate) {
  const own = withPrivate ? await chrome.storage.local.get(['pot', 'home', 'tasteOff']) : {};
  const ls = withPrivate ? I.dropReviews(listings) : I.sanitizeListings(listings);
  const tr = withPrivate ? trip : I.sanitizeTrip(trip);
  // R7 E: offenes Format mit Kennung und Version, damit andere Werkzeuge die Datei lesen können
  // R7-663: Aufbau dokumentiert in merkliste.schema.json (JSON Schema); bei neuen Feldern dort nachtragen
  download('staymatch.json', JSON.stringify({ format: I.FORMAT, version: I.EXPORT_VERSION, exportedAt: new Date().toISOString(), ...(tr?.areas?.length ? { attribution: 'Areas: © OpenStreetMap contributors (ODbL), https://www.openstreetmap.org/copyright' } : {}), listings: ls, trip: tr, ...(withPrivate ? { friendLikes: extraKeys.friendLikes || {}, ...own } : {}) }, null, 2), 'application/json');
  setSetting({ lastBackup: Date.now() });
};
$('csv').onclick = () => openAsk('csv', { title: t('popup.ask.csv'), ok: t('popup.ask.download'),
  choices: [['without', t('popup.ask.csv.without')], ['with', t('popup.ask.csv.with')]], run: v => exportCsv(v === 'with') });
// R7: wie beim JSON-Export Notizen nur auf Wunsch; Datum und Art als eigene Spalten (ISO-Datum)
function exportCsv(withNotes) {
  const iso = ts => ts ? I.localDay(new Date(ts)) : '';
  const cols = ['title', 'kind', 'locality', 'rating', 'reviewCount', 'pricePerNight', 'currency', 'checkin', 'checkout', 'lastSeen', 'vote', 'stars', 'visits', ...(withNotes ? ['note'] : []), 'url'];
  const esc = v => { let t = String(v ?? ''); if (/^[=+\-@\t\r]/.test(t)) t = "'" + t; return `"${t.replace(/"/g, '""')}"`; };
  // R6-147: deutsches Excel liest „4.9“ als Datum oder Text: Zahlen mit dem Dezimalzeichen der Sprache
  const val = (i, c) => c === 'lastSeen' ? iso(i.lastSeen) : ['rating', 'pricePerNight'].includes(c) && typeof i[c] === 'number' ? I18n.dec(i[c]) : i[c];
  download('staymatch.csv', '\ufeff' + [cols.join(';'), ...Object.values(listings).map(i => cols.map(c => esc(val(i, c))).join(';'))].join('\n'), 'text/csv;charset=utf-8');
}
// Chrome schließt das Popup oft, sobald der Dateidialog aufgeht: Import läuft in einem eigenen Tab (options.html).
$('import').onclick = () => {
  const url = chrome.runtime?.getURL?.('options.html');
  if (url) window.open(url, '_blank'); else $('file').click(); // window.open: keine zusätzliche Berechtigung nötig
};
// R7-707: Seitenleiste öffnen (Chrome ab 116). Das Fenster wird vorher ermittelt: sidePanel.open braucht den Klick selbst.
if (chrome.sidePanel?.open && chrome.windows?.getCurrent) chrome.windows.getCurrent().then(win => {
  $('sideOpen').hidden = false;
  $('sideOpen').onclick = () => chrome.sidePanel.open({ windowId: win.id }).then(() => window.close?.()).catch(e => console.debug('StayMatch:', e));
}).catch(() => {});
// R7-710: „Hier merken“ für Seiten ohne Parser. Ohne Tab-Angaben (kein activeTab) oder auf Airbnb-Unterkünften bleibt der Knopf weg.
const M = window.StayMatchManual;
if (M && chrome.tabs?.query) chrome.tabs.query({ active: true, currentWindow: true }).then(async ([tabInfo]) => {
  const url = M.webUrl(tabInfo?.url);
  if (!url || isRoomUrl(url)) return;
  await langReady;
  const key = 'l:' + M.manualId(url);
  const old = (await chrome.storage.local.get(key))[key];
  $('keepTitle').value = old?.title || tabInfo.title || '';
  if (old) { $('keepPrice').value = old.stayTotal || old.pricePerNight || ''; $('keepCurrency').value = old.currency || '€'; $('keepUnit').value = old.stayTotal ? 'total' : 'night';
    if (old.stayTotal) $('keepNights').value = Math.round(old.stayTotal / old.pricePerNight); $('keepPlace').value = old.locality || ''; $('keepNote').value = old.note || ''; }
  const unit = () => { $('keepNightsRow').hidden = $('keepUnit').value !== 'total'; };
  $('keepUnit').onchange = unit; unit();
  $('keepHere').hidden = false;
  $('keepOpen').onclick = () => {
    const open = $('keepForm').hidden;
    $('keepForm').hidden = !open; $('keepOpen').setAttribute('aria-expanded', String(open));
    if (open) $('keepPrice').focus();
  };
  $('keepForm').onsubmit = async e => {
    e.preventDefault();
    const entry = M.manualEntry((await chrome.storage.local.get(key))[key], { url, title: $('keepTitle').value, price: $('keepPrice').value, currency: $('keepCurrency').value,
      total: $('keepUnit').value === 'total', nights: $('keepNights').value, locality: $('keepPlace').value, note: $('keepNote').value });
    if (!entry) { $('keepInfo').textContent = t('popup.keep.missing'); return; }
    try { await chrome.storage.local.set({ [key]: entry }); } catch { $('keepInfo').textContent = t('popup.keep.failed'); return; }
    $('keepInfo').textContent = t('popup.keep.saved');
    await load();
  };
}).catch(() => {});
$('options').onclick = () => { try { chrome.runtime.openOptionsPage(); } catch { $('import').click(); } };
$('file').onchange = async e => {
  if (e.target.files && !e.target.files.length) return; // R6-144: Dateidialog abgebrochen, keine Meldung
  try {
    const text = await I.readFileText(e.target.files[0]);
    const friendPool = window.StayMatchPool?.parsePool(text); // R7-556: Suchergebnisse eines Freundes
    if (friendPool) {
      const n = Object.keys(friendPool.items).length;
      if (!n) throw new Error(t('imp.poolEmpty'));
      await chrome.storage.local.set({ friendPool });
      $('list').prepend(h('div', { class: 'item muted', role: 'status' }, t('imp.pool', { n })));
      e.target.value = '';
      return;
    }
    const parsed = I.parseImport(text, { isRoomUrl, isCdnImage });
    const { entries, skipped } = parsed;
    const r = await I.applyImport(chrome.storage.local, entries);
    await I.applyExtras(chrome.storage.local, parsed);
    await load();
    // R7: Rückmeldung, was übernommen wurde (neue und zusammengeführte Einträge)
    $('list').prepend(h('div', { class: 'item muted', role: 'status' }, t('popup.imported', { n: entries.length, skipped, added: r.added, merged: r.merged })));
  } catch (err) { alert(err?.message || t('popup.readFail')); }
  e.target.value = ''; // R7: dieselbe Datei lässt sich erneut wählen
};
// R7-574: Export eines Partners laden; liegt getrennt unter „partnerTaste“, die eigene Liste bleibt unberührt
let partnerMsg = '';
function renderPartner(items) {
  const R = window.StayMatchRank, p = extraKeys.partnerTaste;
  const liked = p?.items || [], own = items.filter(i => i.vote === 1);
  const file = h('input', { type: 'file', accept: 'application/json,.json', id: 'partnerFile', hidden: '' });
  file.onchange = async () => {
    const f = file.files?.[0];
    if (!f) return;
    partnerMsg = '';
    try {
      const got = R.partnerItems(I.parseImport(await I.readFileText(f), { isRoomUrl, isCdnImage }).entries);
      if (!got.length) partnerMsg = t('popup.partner.none');
      else {
        extraKeys.partnerTaste = { items: got, at: Date.now() };
        await chrome.storage.local.set({ partnerTaste: extraKeys.partnerTaste });
      }
    } catch (err) { partnerMsg = err?.message || t('popup.readFail'); }
    render();
  };
  const remove = async () => { await chrome.storage.local.remove('partnerTaste'); extraKeys.partnerTaste = null; partnerMsg = ''; render(); };
  $('partner').replaceChildren(
    ...(liked.length ? [h('div', {}, t('popup.partner.loaded', { n: liked.length, all: R.mergeTaste(own, liked).filter(i => i.vote === 1).length }))] : []),
    h('button', { class: 'lnk', onclick: () => file.click() }, t(liked.length ? 'popup.partner.replace' : 'popup.partner.load')), file,
    ...(liked.length ? [' · ', h('button', { class: 'lnk', onclick: remove }, t('popup.partner.remove'))] : []),
    ...(partnerMsg ? [h('div', { class: 'warn', role: 'alert' }, partnerMsg)] : []),
    ...(liked.length ? [tasteCompare(items, liked)] : []));
}
// R7-575: beide Geschmacksprofile nebeneinander, die Unterschiede als Gesprächsstart
let compareOpen = false;
function tasteCompare(items, liked) {
  const R = window.StayMatchRank, ign = new Set((extraKeys.tasteIgnore || []).map(x => String(x).toLowerCase()));
  const clean = list => list.map(i => ign.has(String(i.locality || '').toLowerCase()) ? { ...i, locality: null } : i);
  const a = R.buildTaste(clean(items)), b = R.buildTaste(clean(liked));
  const kind = k => k ? t('popup.diff.kind.' + k) : '–';
  const price = p => Object.entries(p.avgPricePerNightByCurrency).map(([c, v]) => t('popup.perNight', { n: Math.round(v), c })).join(', ') || '–';
  const rows = a && b ? [
    ['places', p => p.localities.slice(0, 4).join(', ') || '–'],
    ['price', price],
    ['rating', p => p.minRating != null ? I18n.dec(p.minRating.toFixed(2)) : '–'],
    ['kind', p => kind(R.topKind(p))],
    ['lux', p => Math.round(p.luxShare * 100) + ' %'],
  ] : [];
  const value = (d, side) => d.key === 'places' ? d[side].join(', ') : d.key === 'price' ? t('popup.perNight', { n: d[side], c: d.cur }) : d.key === 'kind' ? kind(d[side]) : t(d[side] ? 'popup.diff.lux.yes' : 'popup.diff.lux.no');
  const diffs = R.tasteDiff(a, b);
  const body = !a ? [h('div', { class: 'muted' }, t('popup.diff.noOwn'))] : [
    h('table', { style: 'width:100%;table-layout:fixed;overflow-wrap:anywhere;text-align:left' },
      h('thead', {}, h('tr', {}, h('td', {}), h('th', { scope: 'col' }, t('popup.diff.you')), h('th', { scope: 'col' }, t('popup.diff.partner')))),
      h('tbody', {}, rows.map(([k, f]) => h('tr', {}, h('th', { scope: 'row' }, t('popup.diff.row.' + k)), h('td', {}, f(a)), h('td', {}, f(b)))))),
    diffs.length
      ? h('div', {}, h('b', {}, t('popup.diff.talk')), h('ul', { style: 'margin:4px 0;padding-left:18px' }, diffs.map(d => h('li', {}, t('popup.diff.line', { a: value(d, 'a'), b: value(d, 'b') })))))
      : h('div', { class: 'muted' }, t('popup.diff.same')),
  ];
  const el = h('details', {}, h('summary', {}, t('popup.diff.title')), ...body);
  el.open = compareOpen;
  el.ontoggle = () => { compareOpen = el.open; };
  return el;
}
// R6-166: ein von Hand verschobenes Panel wird als „frei verschoben“ angezeigt; eine Ecke zu wählen dockt es wieder an
function showSide(st) {
  const free = !!st.panelPos, o = $('optSide').querySelector('[value="free"]');
  o.hidden = o.disabled = !free;
  $('optSide').value = free ? 'free' : st.panelSide === 'left' ? 'left' : 'right';
}
chrome.storage.local.get('settings').then(r => {
  const st = r.settings || {};
  $('optBadges').checked = st.showBadges !== false;
  $('optSortCards').checked = !!st.sortCards;
  $('optHideUnfit').checked = !!st.hideUnfit;
  $('optTheme').value = st.theme || 'auto';
  $('optScale').value = String(st.fontScale || 1);
  $('optScoreOnly').checked = !!st.scoreOnly;
  $('optPlain').checked = !!st.plain;
  $('optFont').checked = !!st.readableFont;
  $('optBlind').checked = !!st.blind;
  $('optPhotos').checked = st.panelPhotos !== false;
  $('optUpdate').checked = st.updateCheck !== false;
  $('optTopN').value = st.topN === 5 ? '5' : '3';
  showSide(st);
  $('optNoPrices').checked = !!st.share?.noPrices;
  $('optNoEmoji').checked = !!st.share?.noEmoji;
  $('optMarkdown').checked = !!st.share?.markdown;
  $('optLang').value = ['de', 'en'].includes(st.lang) ? st.lang : 'auto';
});
// Schreibzugriffe auf „settings“ nacheinander und direkt vor dem Schreiben frisch lesen, damit zwei schnelle Klicks sich nicht überschreiben
let settingsQueue = Promise.resolve();
function setSetting(patch) {
  const run = async () => {
    const { settings = {} } = await chrome.storage.local.get('settings');
    const next = { ...I.migrateSettings(settings), ...patch };
    for (const k of Object.keys(next)) if (next[k] === undefined) delete next[k];
    await chrome.storage.local.set({ settings: next });
    extraKeys.settings = next;
  };
  return (settingsQueue = settingsQueue.then(run, run));
}
$('optBadges').onchange = e => setSetting({ showBadges: e.target.checked });
$('optSortCards').onchange = e => setSetting({ sortCards: e.target.checked });
$('optHideUnfit').onchange = e => setSetting({ hideUnfit: e.target.checked });
$('optTopN').onchange = e => setSetting({ topN: e.target.value === '5' ? 5 : undefined });
$('optSide').onchange = async e => { await setSetting({ panelSide: e.target.value === 'left' ? 'left' : undefined, panelPos: undefined }); showSide(extraKeys.settings); };
$('optTheme').onchange = e => setSetting({ theme: e.target.value });
$('optScale').onchange = e => setSetting({ fontScale: +e.target.value || 1 });
$('optFont').onchange = e => setSetting({ readableFont: e.target.checked || undefined });
$('optPlain').onchange = e => setSetting({ plain: e.target.checked || undefined });
$('optScoreOnly').onchange = e => setSetting({ scoreOnly: e.target.checked });
$('optBlind').onchange = async e => { await setSetting({ blind: e.target.checked }); render(); };
$('optUpdate').onchange = async e => { await setSetting({ updateCheck: e.target.checked ? undefined : false }); showUpdate().catch(() => {}); };
$('optPhotos').onchange = async e => { await setSetting({ panelPhotos: e.target.checked }); render(); };
// Sprache: speichern ('auto' = Schlüssel entfernen), dann Seite neu beschriften und rendern
$('optLang').onchange = async e => {
  const v = e.target.value;
  await setSetting({ lang: v === 'de' || v === 'en' ? v : undefined });
  applyLang(v); $('aiInfo').textContent = aiStatus(self); render(); renderWishProfile();
};
const shareOpts = () => ({ noPrices: $('optNoPrices').checked, noEmoji: $('optNoEmoji').checked, markdown: $('optMarkdown').checked });
for (const id of ['optNoPrices', 'optNoEmoji', 'optMarkdown']) $(id).onchange = () => setSetting({ share: shareOpts() });
$('pause').onclick = async () => {
  const { settings = {} } = await chrome.storage.local.get('settings');
  const pu = settings.pauseUntil > Date.now() ? 0 : Date.now() + 3600e3;
  await setSetting({ pauseUntil: pu }); render();
};
$('linkCheck').oninput = e => {
  const v = e.target.value.trim(), r = v && X ? X.linkCheck(v, StayMatchCore.AIRBNB_DOMAINS) : null;
  // Nachbau-Verdacht: Hilfe auf der Startseite verlinken (nur ein Link, nichts wird geladen)
  const help = r && (r.scam || /KEINE Airbnb-Adresse/.test(r.text)) ? [' ', scamLink('popup.scam')] : [];
  $('linkResult').replaceChildren(r ? r.text : '', ...help);
};
// R7-556: die gesammelten Suchergebnisse als Datei für einen Freund
$('poolExport').onclick = async () => {
  const { pool } = await chrome.storage.local.get('pool');
  const file = window.StayMatchPool?.exportPool(pool);
  if (file) download('staymatch-suche.json', JSON.stringify(file), 'application/json');
  $('poolInfo').textContent = file ? t('popup.pool.saved', { n: file.items.length }) : t('popup.pool.none');
};
$('friendAdd').onclick = async () => {
  const ids = X ? X.friendIds($('friendText').value) : [];
  if (!ids.length) { $('friendInfo').textContent = t('popup.friend.none'); return; }
  const name = (prompt(t('popup.friend.prompt'), '') || t('popup.friend.default')).trim().slice(0, 30);
  const { friendLikes = {} } = await chrome.storage.local.get('friendLikes');
  for (const id of ids) friendLikes[id] = [...new Set([...(friendLikes[id] || []), name])];
  await chrome.storage.local.set({ friendLikes }); extraKeys.friendLikes = friendLikes; renderFriends();
  $('friendInfo').textContent = t('popup.friend.info', { n: ids.length, name });
  $('friendText').value = '';
};
// Namen und Listen der Freunde ansehen und einzeln entfernen
function renderFriends() {
  const fl = extraKeys.friendLikes || {}, by = {};
  for (const [id, names] of Object.entries(fl)) for (const n of [].concat(names)) (by[n] ||= []).push(id);
  const box = $('friendList'); if (!box) return;
  box.replaceChildren(...Object.entries(by).map(([n, ids]) => h('div', {}, t('popup.friend.row', { name: n, n: ids.length }),
    h('button', { class: 'lnk', 'aria-label': t('popup.friend.delAria', { name: n }), onclick: async () => {
      const cur = (await chrome.storage.local.get('friendLikes')).friendLikes || {};
      for (const k of Object.keys(cur)) { cur[k] = [].concat(cur[k]).filter(x => x !== n); if (!cur[k].length) delete cur[k]; }
      if (Object.keys(cur).length) await chrome.storage.local.set({ friendLikes: cur }); else await chrome.storage.local.remove('friendLikes');
      extraKeys.friendLikes = cur; renderFriends();
    } }, t('popup.friend.del')))));
}
$('trips').onclick = async () => {
  const text = X ? X.tripsText(Object.values(listings)) : '';
  if (!text) { $('trips').textContent = t('popup.trips.none'); return; }
  try { await navigator.clipboard.writeText(text); $('trips').textContent = t('popup.copied'); } catch { $('trips').textContent = t('popup.notPossible'); }
  setTimeout(() => { $('trips').textContent = t('popup.trips'); }, 2500);
};
$('ics').onclick = () => {
  const text = window.StayMatchReminders?.ics(listings) || '';
  if (!text) { $('ics').textContent = t('popup.ics.none'); setTimeout(() => { $('ics').textContent = t('popup.ics'); }, 2500); return; }
  download('staymatch-etappen.ics', text, 'text/calendar;charset=utf-8');
};
// R7-79: die Sammlung der Suchseiten liegt in storage.session
const sessionPool = async () => { try { return (await chrome.storage.session?.get('pool')) || {}; } catch { return {}; } };
// 732: belegter Speicher laut Browser (Firefox kann das nicht: dann sagt die Zeile das)
async function usageText() {
  const s = chrome.storage.local;
  try {
    const bytes = await s.getBytesInUse(null);
    const mb = n => I18n.num(n / 1048576, { maximumFractionDigits: 1 });
    const size = bytes < 1024 * 102 ? t('popup.usage.kb', { n: I18n.num(Math.ceil(bytes / 1024)) }) : t('popup.usage.mb', { n: mb(bytes) });
    const max = s.QUOTA_BYTES;
    return max > 0 ? t('popup.usage.of', { size, max: t('popup.usage.mb', { n: mb(max) }), p: Math.ceil(bytes / max * 100) }) : t('popup.usage', { size });
  } catch { return t('popup.usage.unknown'); }
}
$('dataInfo').onclick = async () => {
  const [local, usage, sess] = await Promise.all([chrome.storage.local.get(null), usageText(), sessionPool()]);
  const all = { ...local, ...sess };
  $('dataOut').replaceChildren(...[usage, ...(X ? X.storageSummary(all) : [])].map(s => h('div', {}, s)));
};
// Merkliste (👍) als Text zum Teilen (Preis pro Person nur, wenn mehrere reisen)
$('share').onclick = async () => {
  const liked = Object.values(listings).filter(i => i.vote === 1).sort((a, b) => (b.rating || 0) - (a.rating || 0));
  if (!liked.length) { $('share').textContent = t('popup.share.none'); return; }
  const n = trip?.people?.length || 0;
  // R7: private Notizen gehen nur auf Wunsch in den Gruppenchat
  const notes = liked.some(i => i.note) && !!confirm(t('popup.share.notes'));
  const text = window.StayMatchRank.shareText(liked.map(i => ({ ...i, stay: null, ppnPerson: n > 1 && i.pricePerNight ? Math.round(i.pricePerNight / n) : null })), { title: n > 1 ? t('popup.share.titleGroup') : t('popup.share.titleSolo'), notes, ...(extraKeys.settings?.share || {}) });
  try { await navigator.clipboard.writeText(text); $('share').textContent = t('popup.copied'); } catch { $('share').textContent = t('popup.notPossible'); }
  setTimeout(() => { $('share').textContent = t('popup.share'); }, 2500);
};
// Löschen getrennt nach Art; Einstellungen bleiben immer erhalten
// Vor „verlauf“ und „alles“ Sicherung anbieten; danach ein Rückgängig-Knopf, solange das Popup offen ist.
// R6-168: schließt sich das Popup, bietet es innerhalb von 10 Sekunden beim erneuten Öffnen weiter an. Die Zwischenkopie
// liegt nur im Sitzungsspeicher (Arbeitsspeicher), nie auf der Platte; ohne ihn bleibt es beim Knopf im offenen Popup.
let undoSnap = null;
const UNDO_MS = 10000;
const undoCopy = async (op, arg) => { try { return await chrome.storage.session?.[op](arg); } catch {} };
async function restoreUndo() {
  const u = (await undoCopy('get', 'wipeUndo'))?.wipeUndo;
  if (!u) return;
  const left = u.until - Date.now();
  if (!(left > 0)) return undoCopy('remove', 'wipeUndo');
  undoSnap = u.snap;
  setTimeout(() => { if (undoSnap !== u.snap) return; undoSnap = null; undoCopy('remove', 'wipeUndo'); render(); }, left);
}
function undoRow() {
  return h('div', { class: 'item muted', role: 'status' }, t('popup.wipe.done', { n: Object.keys(undoSnap).length }), h('button', { class: 'lnk', 'data-undo': '', onclick: async () => {
    const snap = undoSnap;
    if (!snap) return;
    undoSnap = null;
    await chrome.storage.local.set(snap); await undoCopy('remove', 'wipeUndo'); await load();
  } }, t('popup.undo')));
}
// Nur geänderte Schlüssel zurückgeben: was ohne die Reise mit Anreise „checkin“ übrig bleibt
function otherTrips(all, checkin) {
  const out = {}, log = all.priceLog || [], visits = Object.entries(all.visits || {});
  const rest = log.filter(e => e?.ci !== checkin), stay = visits.filter(([key]) => !new RegExp(`[?&]check_?in=${checkin}(&|$)`).test(key));
  if (rest.length !== log.length) out.priceLog = rest;
  if (stay.length !== visits.length) out.visits = Object.fromEntries(stay);
  return out;
}
$('wipe').onclick = () => openAsk('wipe', { title: t('popup.ask.wipe'), ok: t('popup.ask.delete'),
  choices: [['verlauf', t('opts.wipe.verlauf')], ['zwischenspeicher', t('opts.wipe.zwischenspeicher')], ['reise', t('opts.wipe.reise')], ['diese reise', t('popup.ask.wipe.this')], ['alles', t('opts.wipe.alles')]],
  hint: k => k === 'diese reise' ? t('popup.ask.wipe.thisHint') : '', backup: k => k === 'verlauf' || k === 'alles', run: wipe });
async function wipe(k, backup) {
  const all = await chrome.storage.local.get(null);
  const keys = Object.keys(all);
  const pick = {
    verlauf: I.WIPE.verlauf,
    zwischenspeicher: I.WIPE.zwischenspeicher,
    reise: I.WIPE.reise,
    // R7 E: „Reise vergessen“: Reise, Sammlung und die Unterkünfte mit diesem Anreisedatum; der Rest bleibt
    'diese reise': x => x === 'trip' || x === 'pool' || x === 'friendPool' || x === 'lastSearch' || (x.startsWith('l:') && !!trip?.checkin && listings[x.slice(2)]?.checkin === trip.checkin),
    alles: x => x !== 'settings',
  }[k];
  const del = keys.filter(pick);
  const pooled = pick('pool') && (await sessionPool()).pool ? 1 : 0;
  if (pooled) await chrome.storage.session.remove('pool'); // R7-79: nur Zwischenstand, ohne Rückgängig
  // R7-728: Preisverlauf und Besuchsstand gelten für alle Reisen; nur die Einträge mit diesem Anreisedatum gehen
  const keep = k === 'diese reise' && trip?.checkin ? otherTrips(all, trip.checkin) : {};
  if (!del.length && !pooled && !Object.keys(keep).length) return;
  if (backup) exportJson(true);
  const snap = Object.fromEntries([...del, ...Object.keys(keep)].map(x => [x, all[x]]));
  await undoCopy('set', { wipeUndo: { snap, until: Date.now() + UNDO_MS } });
  if (Object.keys(keep).length) await chrome.storage.local.set(keep);
  await chrome.storage.local.remove(del);
  undoSnap = snap; await load();
}
// R7 E: ehrlich anzeigen, ob Chromes eingebaute KI-Schnittstellen hier vorhanden sind (nur Erkennung, kein Download)
function aiStatus(g) {
  const apis = ['LanguageModel', 'Summarizer', 'Translator', 'LanguageDetector'].filter(k => k in g);
  return apis.length ? t('popup.ai.yes', { apis: apis.join(', ') }) : t('popup.ai.no');
}
$('aiInfo').textContent = aiStatus(self);
// R7-597: Wunsch-Profile Arbeit und Urlaub. Ein Klick setzt das Arbeits-Profil (WLAN, Arbeitsplatz, ruhig, Self-Check-in),
// der nächste wechselt zu Urlaub und wieder zurück. Schreibt in „quick“ wie die Profil-Chips im Panel (Budget bleibt erhalten),
// nur Wünsche, die das Plugin kennt. Die offene Suchseite übernimmt es bei der nächsten Bewertung (kein Doppel-Durchlauf).
const R = window.StayMatchRank || null;
const PROFILE_CYCLE = ['work', 'holiday'];
const knownWish = w => !!(R?.WISHES?.[w] || R?.REVIEW_WISHES?.[w] || X?.EXTRA_WISHES?.[w]);
async function renderWishProfile(note) {
  await langReady;
  if (!X?.PROFILES || !R) return;
  const { quick = {} } = await chrome.storage.local.get('quick');
  const cur = PROFILE_CYCLE.includes(quick.profile) ? quick.profile : null;
  const next = PROFILE_CYCLE[(PROFILE_CYCLE.indexOf(cur) + 1) % PROFILE_CYCLE.length];
  const b = $('profileBtn');
  b.textContent = cur ? t('popup.wp.active', { cur: X.PROFILES[cur].label, next: X.PROFILES[next].label }) : t('popup.wp.set', { work: X.PROFILES.work.label });
  b.setAttribute('aria-pressed', String(!!cur));
  b.title = X.PROFILES[next].wishes.filter(knownWish).join(', ');
  b.onclick = async () => {
    const { quick: q = {} } = await chrome.storage.local.get('quick');
    await chrome.storage.local.set({ quick: { budgetNight: null, ...q, wishes: X.PROFILES[next].wishes.filter(knownWish), profile: next } });
    extraKeys.quick = { ...q, profile: next };
    render();
    renderWishProfile(t('popup.wp.note'));
  };
  $('profileInfo').textContent = note || '';
  $('wishProfile').hidden = false;
}
renderWishProfile();
load();
showUpdate().catch(() => {});
