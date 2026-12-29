// StayMatch – Suchseite: bewertet alle sichtbaren Unterkünfte, zeigt die Top 3 mit Filtern (Teil von content-*.js, siehe content-common.js).
(() => {
  const P = window.StayMatchParse, R = window.StayMatchRank, POOL = window.StayMatchPool, X = window.StayMatchExtras, G = window.StayMatchGames;
  const SMC = window.StayMatchContent;
  const { getTrip, allListings, h, panel, copyText, settings, themeClass, keys, T, REPORT_URL } = SMC;
  const AI = window.StayMatchAI, TR = window.StayMatchTranslate;
  const I18n = window.StayMatchI18n;
  const t = (k, v) => I18n.t(k, v);
  const GL = window.StayMatchGlossary;
  const tip = k => GL.tip(k, I18n.lang());

  const FILTER_KEYS = ['rating', 'budget', 'beds', 'fav', 'lux', 'lowFees', 'unseen'];
  const filterLabel = k => ({ rating: t('search.filter.rating'), budget: t('search.filter.budget'), beds: t('search.filter.beds'), fav: t('search.filter.fav'), lux: t('search.filter.lux'), lowFees: t('search.filter.lowFees'), unseen: t('search.filter.unseen') })[k]; // Labels erst zur Anzeigezeit übersetzen
  const HELP_VIEWS = 5;
  const ONBOARD = ['search.onboard.score', 'search.onboard.chips', 'search.onboard.save'];
  // R6-138: nur schreiben, wenn sich außer dem Zeitstempel etwas geändert hat. Nach 5 Minuten trotzdem (Ablauf der Sammlung,
  // Frische der Badge-Zahl). Schlüssel sortiert vergleichen: Chrome liefert gespeicherte Objekte mit anderer Reihenfolge zurück.
  const REWRITE_MS = 5 * 60e3;
  const stable = o => JSON.stringify(o, (k, v) => (v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).sort()) : v));
  // „at“ (auch je Unterkunft) ist nur ein Zeitstempel
  const timeless = o => stable(o).replace(/"at":\d+/g, '"at":0');
  const unchanged = (old, next) => !!old && next.at - old.at < REWRITE_MS && timeless(old) === timeless(next);
  let runNo = 0; // R6-159, R6-174: nur der jüngste (zuletzt gestartete) Lauf darf Ergebnisse übernehmen
  let lastSig = '', lastView = null, filters = {}, quick = { budgetNight: null, wishes: [] };
  let compareMode = false, flash = '';
  let cache = null; // R6-43: zuletzt gelesene Seite und Speicherstand; Chips bewerten nur daraus neu
  let onboardStep = 0; // R7-704: welcher der drei Hinweise beim ersten Panel gerade dasteht
  let filtersOpen = false; // „Wünsche & Filter“ bleibt über Neuaufbauten und neue Suchen so, wie man es gelassen hat
  let rejected = null; // zuletzt im Panel abgelehnt (für „Rückgängig“)
  let wishNote = false; // R6-72: Wünsche aus dem Viertel-Finder haben die Auswahl im Panel ersetzt
  // R6-63: wann die Preise dieser Seite zuletzt gelesen wurden (neu nur, wenn sich die gelesenen Daten ändern)
  let dataSig = '', dataAt = 0, shownAge = '';
  let memHidden = { key: '', ids: [] }, focusAfter = ''; // R6-65: ausgeblendete Unterkünfte (bei Spuren-Pause nur hier)
  const ageText = () => { const min = Math.floor((Date.now() - dataAt) / 60000); return min < 1 ? '' : min < 60 ? t('search.status.age', { n: min }) : t('search.status.ageH', { n: Math.floor(min / 60) }); };

  // Wann der Preis dieser Unterkunft gelesen wurde (auch auf früheren Seiten der Sammlung); alte Stände sind markiert
  const readAt = id => {
    const at = lastView.pool.items[id]?.at;
    if (!at) return null;
    const min = Math.floor((Date.now() - at) / 60000), old = Date.now() - at >= POOL.STALE;
    const text = min < 1 ? t('search.card.readNow') : min < 60 ? t('search.card.readMin', { n: min }) : t('search.card.readH', { n: Math.floor(min / 60) });
    return h('div', { class: old ? 'warn read-at' : 'muted read-at' }, old ? `⚠️ ${text} – ${t('search.card.readOld')}` : text);
  };

  // Link zur Unterkunft nur mit Reisedaten und Gästen: keine Such-ID, kein Kartenausschnitt im Gruppenchat.
  // Die Suche schreibt checkin/checkout, die Unterkunftsseite erwartet check_in/check_out.
  const ROOM_PARAMS = { check_in: ['check_in', 'checkin'], check_out: ['check_out', 'checkout'], adults: ['adults'], children: ['children'], infants: ['infants'], pets: ['pets'] };
  function roomUrl(id) {
    // R7-710: von Hand gemerkte Unterkünfte (im Vergleich) verlinken auf ihre eigene Seite
    const own = lastView?.items?.find(i => i.id === id && i.manual);
    if (own) return own.url;
    const from = new URLSearchParams(location.search), u = new URL(`${location.origin}/rooms/${id}`);
    for (const [name, keys] of Object.entries(ROOM_PARAMS)) { const v = keys.map(k => from.get(k)).find(Boolean); if (v) u.searchParams.set(name, v); }
    return u.href;
  }
  async function nextHint() {
    if (onboardStep < ONBOARD.length - 1) { onboardStep++; renderSearch(); SMC.say(t(ONBOARD[onboardStep])); return; } // Ansage über die dauerhafte Live-Region
    onboardStep = 0;
    await SMC.saveSetting({ onboarded: true });
  }
  // R7: eine Filterfunktion für Panel und Tests (rank.js); ohne bekanntes Budget sortiert „im Budget“ nichts aus
  // R5-175: Dealbreaker = gewählter Wunsch, der nachweislich nicht erfüllt ist. Unbekannt schließt nicht aus.
  const breaks = (l, k) => !!lastView && (R.WISHES[k]?.check(l, lastView.ctx) === false || (!!R.REVIEW_WISHES[k] && R.reviewConflicts(lastView.ctx.known.get(l.id)?.hints, [k], lastView.ctx.known.get(l.id)?.subRatings).length > 0));
  const musts = () => (quick.must || []).filter(k => quick.wishes.includes(k));
  const passes = l => !musts().some(k => breaks(l, k)) && passesFilters(l, filters);
  // A23: „nur neue“ blendet aus, was du schon geöffnet hast (dieselbe Grundlage wie der 👁-Marker)
  const passesFilters = (l, filters) => !(filters.unseen && lastView?.seenIds?.has(l.id)) && R.filterListings([l], { minRating: !!filters.rating, inBudget: !!filters.budget, enoughBeds: !!filters.beds, favorite: !!filters.fav, lux: !!filters.lux, luxUnknown: !!filters.luxUnknown, lowFees: !!filters.lowFees }).length === 1;
  // R7 E: woran StayMatch einen Wunsch erkennt (Tooltip an den Chips)
  const wishName = k => String(R.WISHES[k]?.label || R.REVIEW_WISHES[k]?.[0] || k).replace(/^\p{Extended_Pictographic}\S*\s/u, '');
  // „3 von 40 ausgeschlossen, weil …“: je Grund gezählt (eine Unterkunft kann mehrere haben)
  function exclusionText() {
    const all = lastView.ranked, out = all.filter(l => lastView.disliked.has(l.id) || !passes(l));
    if (!out.length) return '';
    const reasons = [[t('search.excluded.disliked'), l => lastView.disliked.has(l.id)],
      ...activeFilters().map(k => [filterLabel(k).replace(/^\S+\s/, ''), l => !passesFilters(l, { [k]: true, luxUnknown: filters.luxUnknown })]),
      ...musts().map(k => [t('search.excluded.must', { w: wishName(k) }), l => breaks(l, k)])]
      .map(([name, f]) => [name, out.filter(f).length]).filter(([, n]) => n);
    return t('search.excluded', { k: out.length, n: all.length, why: reasons.map(([name, n]) => `${name} (${n})`).join(', ') });
  }
  // Zweite Chance: 👎, die mindestens 14 Tage alt sind (ohne voteAt zählt der letzte Besuch)
  const SECOND_MS = 14 * 864e5;
  const secondChance = () => (lastView.items || []).filter(i => i.vote === -1 && Date.now() - (i.voteAt || i.lastSeen || Date.now()) >= SECOND_MS)
    .sort((a, b) => (a.voteAt || a.lastSeen) - (b.voteAt || b.lastSeen)).slice(0, 5);
  const WISH_SRC = k => ({ whole: () => t('search.wishSrc.whole'), trusted: () => t('search.wishSrc.trusted'), reviews: () => t('search.wishSrc.reviews'), luxury: () => t('search.wishSrc.luxury'), private: () => t('search.wishSrc.private') })[k]?.() || '';
  const activeFilters = () => FILTER_KEYS.filter(k => filters[k]);

  // R5-172: Kartenmitte aus der Adresse (center_lat/lng oder Mitte von ne/sw); ohne diese Angaben keine
  function mapCentre(url) {
    const q = new URL(url).searchParams, n = k => (q.get(k) ? Number(q.get(k)) : NaN);
    const mid = (a, b) => (n(a) + n(b)) / 2;
    const lat = Number.isFinite(n('center_lat')) ? n('center_lat') : mid('ne_lat', 'sw_lat');
    const lon = Number.isFinite(n('center_lng')) ? n('center_lng') : mid('ne_lng', 'sw_lng');
    return Number.isFinite(lat) && Number.isFinite(lon) ? { lat, lon } : null;
  }

  // Vergleich: eigene Auswahl (2 bis 4, auch aus dem Verlauf) oder die Top 3
  const MAX_CMP = 4;
  const fromItem = i => ({ id: i.id, title: i.title, kind: i.kind || null, locality: i.locality || null, rating: i.rating ?? null, reviewCount: i.reviewCount ?? null,
    totalPrice: i.pricePerNight ?? null, isTotal: false, currency: i.currency || null, lat: i.lat ?? null, lon: i.lon ?? null, beds: i.beds ?? null, sleeps: i.sleeps ?? null, bedKinds: i.bedKinds || null, bedrooms: i.bedrooms ?? null, baths: i.baths ?? null, maxGuests: i.maxGuests ?? null, badges: i.badges || [], image: i.image || null });
  function compareList() {
    const top = currentTop();
    const ids = (quick.compare || []).filter(Boolean);
    if (!lastView || ids.length < 2) return top;
    const out = [];
    for (const id of ids.slice(0, MAX_CMP)) {
      let l = lastView.ranked.find(x => x.id === id);
      if (!l) { const it = lastView.items?.find(x => x.id === id); if (it) l = R.rankListings([fromItem(it)], { ...lastView.ctx, pagePrices: R.pagePricesOf(lastView.listings, lastView.ctx) })[0]; }
      if (l) out.push(l);
    }
    return out.length >= 2 ? out : top;
  }
  function compareCandidates() {
    const seen = new Set(), out = [];
    for (const l of lastView.ranked.filter(x => !x.rank.disliked).slice(0, 12)) { seen.add(l.id); out.push({ id: l.id, title: l.title || l.kind || t('search.place') }); }
    for (const i of (lastView.items || []).filter(x => (x.visits || 0) > 0 && x.vote !== -1 && !seen.has(x.id)).sort((a, b) => (b.lastSeen || 0) - (a.lastSeen || 0)).slice(0, 12)) out.push({ id: i.id, title: i.title || t('search.place'), history: true });
    return out;
  }

  // Preis pro Kopf für den ganzen Aufenthalt, ohne Nächte-Angabe pro Kopf und Nacht; bei nur einer Person entfällt er
  function perHead(l, people) {
    if (!(people > 1)) return null;
    const from = p => l.multiUnit ? t('rank.price.from', { p }) : p;
    if (l.rank.stay != null) return t('print.img.perHead', { p: from(`${l.rank.stayEstimated ? '≈ ' : ''}${R.money(l.rank.stay / people, l.currency)}`) });
    return l.rank.ppn?.person != null ? t('print.img.perHeadNight', { p: from(R.money(l.rank.ppn.person, l.currency)) }) : null;
  }

  // Top 3 als druckbare Seite: Stand lokal speichern, den Tab öffnet der Service Worker (keine Anfrage ins Netz)
  async function printTop() {
    const top = currentTop(), v = lastView;
    if (!top.length) return;
    const items = top.map((l, i) => ({ rank: i + 1, title: l.title || l.kind, kind: l.kind || null, locality: l.locality || null, rating: l.rating ?? null, reviewCount: l.reviewCount ?? null, score: l.rank.score,
      price: ((p) => p && l.multiUnit ? t('rank.price.from', { p }) : p)(l.rank.stay != null ? `${l.rank.stayEstimated ? '≈ ' : ''}${R.money(l.rank.stay, l.currency)} ${t('search.unit.total')}` : l.totalPrice != null ? `${R.money(l.totalPrice, l.currency)} ${l.monthly ? t('search.unit.month') : l.isTotal ? t('search.unit.total') : t('search.unit.night')}` : null),
      why: l.rank.why.slice(0, 4), warn: warnings(l).slice(0, 3), url: `${location.origin}/rooms/${l.id}`,
      // Bild-Export: Viertel aus dem Viertel-Finder (sonst Airbnbs Ortsangabe), Preis pro Kopf, „eher nicht“-Hinweis
      area: l.rank.area?.name || l.locality || null, perHead: perHead(l, v.ctx.people), flag: notRecommended(l) }));
    await chrome.storage.local.set({ printTop: { at: Date.now(), people: v.ctx.people || null, nights: v.ctx.nights || null, count: v.count, items } });
    try { await chrome.runtime.sendMessage({ type: 'sm-print' }); flash = ''; } catch { flash = t('search.printFailed'); renderSearch(); SMC.say(flash); }
  }
  // A1: Top 3 (Standard) oder Top 5, gespeichert in den Einstellungen (topN)
  const topCount = () => settings.topN === 5 ? 5 : 3;
  // R6-50: ohne 👎 und mit Filtern; geeignete zuerst, ungeeignete (Schlafsaal, zu wenig Betten, weit über Budget) füllen nur auf
  const shortlist = (ranked, disliked) => {
    const ok = ranked.filter(l => !disliked.has(l.id) && passes(l));
    // R7-649: die Stammwohnung bleibt oben, auch wenn Filter oder Eignung sie sonst verschieben würden
    const home = ranked.filter(l => l.rank.home && !disliked.has(l.id)), rest = ok.filter(l => !l.rank.home);
    return [...home, ...rest.filter(l => !l.rank.unsuitable), ...rest.filter(l => l.rank.unsuitable)];
  };
  const notRecommended = l => l.rank.unsuitable && !l.rank.disliked ? t('search.notRecommended', { why: l.rank.unsuitableReasons[0] }) : null;
  const warnings = l => [notRecommended(l), ...l.rank.warn].filter(Boolean);
  // R7-563: Für diese Anreise schon gebucht: nicht weiter ranken, bis du es ausdrücklich willst (gilt je Suche)
  let searchAnywayKey = null;
  const stopped = () => !!lastView?.booked?.length && searchAnywayKey !== lastView.deltaKey;
  function currentTop() {
    if (!lastView) return [];
    return shortlist(lastView.ranked, lastView.disliked).slice(0, topCount());
  }

  // Budget im Kopiertext: Gesamtbetrag (Reise oder eigenes Gesamtbudget), sonst das Budget pro Nacht aus dem Panel
  function budgetLabel(ctx) {
    const v = n => `${Math.round(n)}${ctx.budgetCurrency ? ' ' + ctx.budgetCurrency : ''}`;
    if (ctx.budget) return t('search.budgetN', { v: v(R.effectiveBudget(ctx)) });
    return ctx.budgetPerNight ? t('search.share.budgetNight', { v: v(ctx.budgetPerNight) }) : null;
  }
  // R6-55: 👍/👎 direkt im Panel, mit den Daten der Suchkarte. Was die Unterkunftsseite schon genauer weiß, bleibt stehen.
  function searchData(l) {
    const night = l.priceImplausible ? null : R.perNight(l, lastView.ctx.nights);
    const data = { title: l.title || l.kind, kind: l.kind, locality: l.locality, rating: l.rating, reviewCount: l.reviewCount, image: l.image,
      pricePerNight: night == null ? null : Math.round(night), currency: night == null ? null : l.currency, lat: l.lat, lon: l.lon,
      beds: l.beds, bedrooms: l.bedrooms, baths: l.baths, badges: l.badges?.length ? l.badges : null, pro: l.pro || null, url: `${location.origin}/rooms/${l.id}` };
    const old = lastView.items.find(i => i.id === l.id);
    return Object.fromEntries(Object.entries(data).filter(([k, v]) => v != null && old?.[k] == null));
  }
  async function vote(id, value, data = {}) {
    // Eine Stimme ist kein Besuch: die Zeit des letzten Besuchs festhalten, bevor lastSeen neu gesetzt wird
    const cur = await SMC.getListing(id);
    const visit = cur && cur.visits !== 0 && cur.lastSeen && !cur.visitAt ? { visitAt: cur.lastSeen } : {};
    // R7-652: Stimme ohne Fotos merken, damit man sie nach dem Aufdecken vergleichen kann (0 = zurückgenommen)
    const blind = settings.blind ? { blindVote: value } : {};
    const item = await SMC.saveListing(id, { ...data, ...visit, ...blind, vote: value, voteAt: Date.now(), tasteProfile: quick.profile || null });
    lastSig = '';
    await handleSearch();
    return !item.failed;
  }
  // R7-605: Chrome lädt die Stimmenliste erst nach der ersten Anfrage, darum schon beim Start anfragen
  try { speechSynthesis.getVoices(); } catch {}
  // Rechtsklick-Menü „Mit StayMatch merken“: mit den Daten der Karte, wenn die Unterkunft auf dieser Seite gelesen wurde
  async function remember(id, url) {
    const l = lastView?.ranked.find(x => x.id === id);
    if (l && SMC.isList(location.pathname)) return vote(id, 1, searchData(l));
    return !(await SMC.saveListing(id, { url, vote: 1, voteAt: Date.now() })).failed;
  }
  // Der Panel-Neuaufbau verliert den Fokus: danach wieder auf den passenden Knopf setzen
  const focusIn = sel => SMC.rootOf('sm-search')?.querySelector(sel)?.focus();
  async function voteFromPanel(l, value) {
    const old = lastView.items.find(i => i.id === l.id)?.vote || 0, next = old === value ? 0 : value; // 2. Klick hebt auf
    const title = l.title || l.kind || t('search.place');
    const previous = rejected;
    rejected = next === -1 ? { id: l.id, title, before: old } : null;
    // nicht gespeichert: weder „Rückgängig“ anbieten noch Erfolg ansagen (die Speicher-Warnung steht schon da)
    if (!await vote(l.id, next, searchData(l))) { rejected = previous; renderSearch(); return; }
    SMC.say(t(next === -1 ? 'room.say.dislikeSet' : next === 1 ? 'room.say.likeSet' : 'room.say.likeRemoved'));
    focusIn(next === -1 ? '[data-undo]' : `[data-vote="${l.id}:${value}"]`);
  }
  async function undoReject() {
    const r = rejected;
    if (!r) return;
    rejected = null;
    // Inzwischen anders bewertet oder im Popup gelöscht: nichts überschreiben, nichts neu anlegen
    if ((await SMC.getListing(r.id))?.vote !== -1) { lastSig = ''; await handleSearch(); return; }
    if (!await vote(r.id, r.before)) { rejected = r; renderSearch(); return; }
    SMC.say(t('room.say.dislikeRemoved'));
    focusIn(`[data-vote="${r.id}:-1"]`);
  }
  const voteButtons = l => h('div', { class: 'row' }, [[1, 'room.like', 'search.vote.like'], [-1, 'room.dislike', 'search.vote.dislike']].map(([v, label, aria]) => {
    const on = lastView.items.find(i => i.id === l.id)?.vote === v;
    return h('button', { class: on ? 'on' : '', 'aria-pressed': String(on), 'aria-label': t(aria, { title: l.title || l.kind || t('search.place') }), 'data-vote': `${l.id}:${v}`,
      onclick: () => voteFromPanel(l, v).catch(e => console.debug('StayMatch:', e)) }, t(label));
  }));
  async function dropFriendPool() {
    await chrome.storage.local.remove('friendPool');
    delete cache.stored.friendPool;
    rescore();
  }
  // Link auf die Shortlist-Seite (web/shortlist.html) mit den Top 5. Alles steht hinter „#“, die Website bekommt davon nichts.
  const SHORTLIST_MAX = 5;
  function shortlistLink() {
    const top = shortlist(lastView.ranked, lastView.disliked).slice(0, SHORTLIST_MAX);
    if (!top.length) return null;
    const noPrices = !!settings.share?.noPrices;
    const price = l => noPrices ? '' : l.rank.stay != null ? `${l.rank.stayEstimated ? '≈ ' : ''}${R.money(l.rank.stay, l.currency)} ${t('search.unit.total')}`
      : l.totalPrice != null ? `${R.money(l.totalPrice, l.currency)} ${l.monthly ? t('search.unit.month') : l.isTotal ? t('search.unit.total') : t('search.unit.night')}` : '';
    const q = new URL(roomUrl(top[0].id)).search.slice(1); // Reisedaten und Gäste, für alle gleich
    const data = { h: location.hostname, q, l: top.map(l => [String(l.id), Array.from(`${l.rank.unsuitable ? `(${t('search.notRecommended.short')}) ` : ''}${l.title || l.kind || t('search.place')}`).slice(0, 80).join(''), l.rating ?? null, l.rank.score, price(l)]) };
    return { n: top.length, url: `${new URL('/shortlist', window.StayMatchCore.APP_URL).href}#s=${encodeURIComponent(JSON.stringify(data))}` };
  }
  async function copyLink() {
    const link = lastView && shortlistLink();
    if (!link) return;
    flash = (await copyText(link.url)) ? t('search.flash.linkCopied', { n: link.n }) : t('search.flash.copyFailed');
    renderSearch();
    SMC.say(flash);
    setTimeout(() => { flash = ''; if (lastView) renderSearch(); }, 3500);
  }
  // Der Text der Top-Liste, wie ihn „Kopieren“ nimmt; override ersetzt Kopier-Optionen
  function topText(top, override = {}) {
    const { ctx } = lastView;
    // R7 E: Kopier-Optionen aus dem Popup (ohne Preise, ohne Emojis, Markdown), Preisstand und Entscheidungsfragen
    const so = settings.share || {};
    return R.shareText(top.map(l => ({ ...l, title: shareTitle(l), score: l.rank.score, url: roomUrl(l.id) })), {
      title: ctx.people > 1 ? t('search.share.titleGroup') : t('search.share.titleSolo'),
      sub: [ctx.people && t('search.people', { n: ctx.people }), ctx.nights && t('search.nights', { n: ctx.nights }), !so.noPrices && budgetLabel(ctx)].filter(Boolean).join(' · '),
      noPrices: !!so.noPrices, noEmoji: !!so.noEmoji, markdown: !!so.markdown, stamp: Date.now(), questions: so.noQuestions ? [] : R.decisionQuestions(top), ...override,
    });
  }
  const shareTitle = l => l.rank.unsuitable ? `${l.title || l.kind} (${t('search.notRecommended.short')})` : l.title;
  // R7-684: derselbe Text in der Sprache der Freunde. Erst anzeigen, kopiert wird mit eigenem Klick (nichts ungelesen verschicken)
  const SHARE_LANGS = ['en', 'de', 'fr', 'es', 'it', 'nl', 'pt', 'pl', 'tr'];
  let shareLang = '', shareOpen = false;
  function translatedCopy(top) {
    if (!TR?.supported() || !AI) return null;
    const from = I18n.lang(), langs = SHARE_LANGS.filter(l => l !== from);
    const to = langs.includes(shareLang) ? shareLang : langs[0];
    const names = new Intl.DisplayNames([I18n.locale()], { type: 'language' });
    const pick = h('select', { 'data-key': 'sharelang' }, langs.map(l => h('option', { value: l, selected: l === to ? '' : null }, names.of(l))));
    pick.onchange = () => { shareLang = pick.value; renderSearch(); };
    // Markdown-Tabellen übersteht die Übersetzung nicht, darum hier immer als Liste; Preisstand = Zeit der gelesenen Daten
    const text = topText(top, { markdown: false, stamp: dataAt });
    const titles = top.map(l => String(shareTitle(l) || l.kind || '').replace(/\s+/g, ' ').trim());
    const view = out => {
      const area = h('textarea', { 'aria-label': t('ai.share.text'), rows: '8', style: 'width:100%' });
      area.value = out;
      return h('div', {}, area, h('button', { onclick: async e => { e.target.textContent = (await copyText(area.value)) ? t('panel.copied') : t('panel.notPossible'); } }, t('ai.share.copy')));
    };
    return h('details', { 'data-key': 'sharetr', open: shareOpen ? '' : null, ontoggle: e => { shareOpen = e.target.open; } },
      h('summary', { 'data-key': 'sharetrsum' }, t('ai.share.head')),
      h('label', {}, t('ai.share.lang'), ' ', pick),
      AI.box({ h, id: 'ai-share', label: t('ai.share.label'), data: { text, titles, from, to }, view, run: (d, o) => TR.translateShare(d, o) }));
  }
  async function copyTop() {
    const top = currentTop();
    if (!top.length) return;
    const text = topText(top);
    flash = (await copyText(text)) ? t('search.flash.copied') : t('search.flash.copyFailed');
    renderSearch();
    SMC.say(flash); // R6-51: Ansage über die dauerhafte Live-Region, nicht über den neu gebauten Text
    setTimeout(() => { flash = ''; if (lastView) renderSearch(); }, 3500);
  }

  // R7-651: die Spiele decken die Seite ab, damit keine Preise zu sehen sind; danach Fokus zurück auf den Knopf
  const gameButton = key => () => SMC.rootOf('sm-search')?.querySelector(`[data-key="${key}"]`);
  const gamePhoto = l => l.image && !settings.blind && settings.panelPhotos !== false ? image(l.image, 720, { alt: '' }) : null;
  const playPrices = () => G.openPriceGame({ list: lastView.ranked, nights: lastView.ctx.nights, perNight: R.perNight, money: R.money, photo: gamePhoto, returnFocus: gameButton('game-price') });

  async function handleSearch() {
    if (!SMC.alive()) return;
    const current = P.parseSearch(document);
    if (!current.length) return; // leeres Ergebnis meldet checkEmpty() nach einer Wartezeit
    // Signatur: auch nachgeladene Preise und Sterne ändern sie, sonst bleibt das Panel veraltet
    // R7: Einheit (isTotal) gehört dazu; pricePerNight gibt es auf der Suchseite nicht
    const sig = SMC.searchKey() + '|' + current.map(l => [l.id, l.totalPrice ?? '', l.isTotal ? 'T' : 'N', l.rating ?? ''].join(':')).join(',');
    if (sig === lastSig) { if (lastView) applyBadges(); return; } // Panel nicht neu bauen, aber Plaketten nach Airbnb-Neuaufbau wieder setzen
    lastSig = sig;
    if (sig !== dataSig) { dataSig = sig; dataAt = Date.now(); }
    const run = ++runNo; // R6-159, R6-174
    // R6-160: scheitert der Lauf, Signatur freigeben, sonst würde diese Seite nie neu bewertet
    try { await evaluate(current, run); }
    catch (e) { if (run === runNo) lastSig = ''; throw e; }
  }

  // R7-79: die Sammlung liegt in storage.session (leert sich beim Schließen des Browsers). Den Zugriff gibt background.js
  // frei; ohne ihn (Safari ohne setAccessLevel, Service Worker noch nicht gelaufen) bleibt storage.local.
  const poolArea = async () => { try { await chrome.storage.session.get('pool'); return chrome.storage.session; } catch { return chrome.storage.local; } };

  async function evaluate(current, run) {
    document.getElementById('sm-error')?.remove();

    const sp = P.searchParams(location.href), sf = P.searchFilters(location.href);
    // Seiten, die du nacheinander öffnest (Blättern), gemeinsam ranken. Nichts wird von selbst geladen.
    // R7: Speicher parallel lesen statt vier-, fünfmal nacheinander
    const area = await poolArea();
    const [stored, savedTrip, items, kept] = await Promise.all([chrome.storage.local.get(['filters', 'min:sm-search', 'pool', 'lastSearch', 'quick', 'priceLog', 'tasteIgnore', 'partnerTaste', 'friendLikes', 'friendPool', 'stats', 'visits', 'hints', 'myWarnWords', 'pot', 'home', 'tasteOff', 'tripIgnored', 'areaPrices']), getTrip(), allListings(), area === chrome.storage.local ? null : area.get('pool')]);
    if (run !== runNo) return; // R6-159: inzwischen läuft ein neuerer Lauf oder die Suche wurde verlassen (oder zurückgesetzt)
    if (kept) stored.pool = kept.pool;
    const pool = POOL.mergePool(stored.pool, location.href, current);
    // R7 E: Spuren-Pause: Sammlung, letzte Suche und Preis-Log nur im Speicher, nichts schreiben
    const paused = settings.pauseUntil > Date.now();
    // Schreiblast senken: Sammlung nur schreiben, wenn sie sich wirklich geändert hat
    if (!paused && !unchanged(stored.pool, pool)) area.set({ pool }).catch?.(() => {});
    // Preisniveau je Viertel (IDEEN 434) für den Viertel-Finder: nur Lage, Nachtpreis, Währung
    if (!paused) {
      const areaPrices = POOL.mergePrices(stored.areaPrices, current, sp.nights);
      const bare = o => JSON.stringify(Object.values(o || {}).map(e => e.slice(0, 4)));
      if (bare(areaPrices) !== bare(stored.areaPrices)) chrome.storage.local.set({ areaPrices }).catch?.(() => {});
    }
    cache = { current, sp, sf, stored, savedTrip, items, pool };
    SMC.recordQuality(current); // R5-174: nur beim Lesen der Seite, nicht bei jedem Chip-Klick
    rescore();
  }

  // Umgebung der Wertung (Reise, Personen, Budget, Wünsche, Geschmack): dieselbe für Suchseite und Unterkunftsseite
  function searchContext({ sp, sf, savedTrip, stored, items, listings, tripListings, quick }) {
    // Reise nur nutzen, wenn sie zu dieser Suche passt (gleiches Datum oder Unterkünfte nahe den Vierteln)
    // Vergangene Reise (Anreise liegt vor heute) gilt nicht mehr, sonst greift ein altes Budget still
    const tripStale = savedTrip?.checkin && sp.checkin !== savedTrip.checkin && String(savedTrip.checkin) < new Date().toISOString().slice(0, 10);
    // R5-103: gleiches Datum allein reicht nicht, die Stadt muss passen. Eine verworfene Reise wird im Panel genannt.
    const trip = savedTrip && !tripStale && R.tripFits(savedTrip, { checkin: sp.checkin, listings: tripListings, pathname: location.pathname }) ? savedTrip : null;
    const tripRejected = savedTrip && !tripStale && !trip ? savedTrip : null;
    const seen = new Set(items.filter(i => i.visits !== 0).map(i => i.id)); // nur im Panel bewertet (visits 0) ist nicht „angesehen“
    const disliked = new Set(items.filter(i => i.vote === -1).map(i => i.id));
    const known = new Map(items.map(i => [i.id, i]));
    // R7 E: Teilnehmer ±1 im Panel (Absage, Plus-Eins) ohne neue Suche
    const basePeople = trip?.people?.length || sp.guests || null;
    // gilt nur für dieselbe Suche (Pfad + Anreise), sonst rechnet eine neue Gruppe still mit der alten Zahl
    const deltaKey = location.pathname + '|' + (sp.checkin || '');
    const delta = basePeople && stored.quick?.deltaKey === deltaKey ? (stored.quick?.peopleDelta || 0) : 0;
    const people = basePeople ? Math.max(1, basePeople + delta) : null;
    const nights = sp.nights || trip?.nights || null;
    // R5-101: Gästezahl der Airbnb-Suche. R5-100: Reise-Budget ist immer in €. R5-92: flexible Daten/Monatsmiete → kein Preisvergleich. R5-102: Median-Profil je Währung
    // R7: tripNights, damit effectiveBudget das Reisebudget auf die Nächte dieser Suche umrechnet (Kopf und Rechnung gleich)
    // R7 E: Geschmack ohne Orte, die du im Popup gestrichen hast
    const ign = new Set((stored.tasteIgnore || []).map(x => String(x).toLowerCase()));
    // R7-574: die 👍-Liste eines Partners (im Popup geladen) zählt für den Geschmack mit
    const both = R.mergeTaste(items, stored.partnerTaste?.items);
    const tasteItems = ign.size ? both.map(i => ign.has(String(i.locality || '').toLowerCase()) ? { ...i, locality: null } : i) : both;
    // R5-170: Budget steht in einer anderen Währung als die Seite (Reise-Budget ist in €, das eigene in der Währung beim Eintippen): umrechnen
    const pageCurrency = X ? X.pageCurrency(listings) : null;
    const ownCur = trip?.budget ? trip.currency || '€' : quick.budgetCurrency;
    // R6-59: eigenes Budget gesamt statt pro Nacht (nur mit bekannter Nächtezahl, sonst gilt wieder der Wert pro Nacht)
    const totalMode = !trip?.budget && !!nights && quick.budgetMode === 'total';
    const ownValue = trip?.budget || (totalMode ? quick.budgetTotal : quick.budgetNight);
    const converted = ownValue && ownCur && pageCurrency && R.normCur(ownCur) !== R.normCur(pageCurrency) ? R.convertCurrency(ownValue, ownCur, pageCurrency) : null;
    const tripBudget = trip?.budget ? converted ?? trip.budget : totalMode ? converted ?? quick.budgetTotal ?? null : null;
    const nightBudget = !trip?.budget && !totalMode && converted != null ? converted : quick.budgetNight;
    const budgetCur = ownValue ? (converted != null ? pageCurrency : ownCur || pageCurrency || null) : null;
    // R7-642: Budget-Topf (Popup) geht vor Reise- und eigenem Budget; ohne Kurs für die Seitenwährung gilt er nicht
    const pot = sp.flexible ? null : R.potBudget(stored.pot, items, { checkin: sp.checkin, nights });
    const potValue = pot?.budget && pageCurrency ? R.convertCurrency(pot.budget, '€', pageCurrency) : null;
    const ctx = { ownBed: !!quick.ownBed, couples: !!quick.couples, children: sp.children, people, adults: delta ? people : sp.guests || null, nights, tripNights: totalMode ? null : trip?.nights || null, budget: tripBudget, budgetCurrency: budgetCur, priceUnsure: !!sp.flexible, wholeOnly: sf.wholeOnly, budgetPerNight: trip?.budget || totalMode ? null : nightBudget, budgetTotalMode: totalMode, budgetFrom: converted != null ? { value: ownValue, currency: R.normCur(ownCur) } : null, areas: trip?.areas || [], travellers: (trip?.people || []).map(p => p?.name || ''), weightTweak: R.cleanTweak(quick.weights), taste: R.dropTaste(R.buildTaste(tasteItems, quick.profile), stored.tasteOff), seen, disliked, known, wishes: X ? X.autoWishes(quick.wishes, { children: sp.children, infants: sp.infants, nights }) : quick.wishes, aiWords: stored.myWarnWords || [], aiPoints: settings.aiPoints === true }; // R7-582
    if (pot) ctx.pot = { ...pot, applied: !!potValue };
    ctx.homeId = stored.home?.id || null;
    if (potValue) Object.assign(ctx, { budget: potValue, tripNights: null, budgetPerNight: null, budgetCurrency: pageCurrency, budgetFrom: null });
    return { ctx, trip, tripRejected, basePeople, delta, deltaKey, people, nights };
  }
  // IDEEN 720: Passt-Wert direkt auf der Unterkunftsseite, gerechnet wie auf der Suchseite. Steht die Unterkunft noch in der
  // gesammelten Suche, zählen deren Preise und Noten zum Vergleich, sonst nur diese eine. Liest nur, schreibt nichts.
  async function scoreRoom({ item, data, sp }) {
    const [stored, savedTrip, items] = await Promise.all([chrome.storage.local.get(['quick', 'pool', 'tasteIgnore', 'partnerTaste', 'myWarnWords']), getTrip(), allListings()]);
    let q = { budgetNight: null, wishes: [], ...(stored.quick || {}) };
    if (Array.isArray(savedTrip?.wishes) && savedTrip.savedAt > (q.tripAt || 0)) q = { ...q, wishes: savedTrip.wishes.filter(k => R.WISHES[k] || R.REVIEW_WISHES[k]) };
    // Preis nur aus dem gerade Gelesenen: ein gespeicherter gilt vielleicht für andere Reisedaten
    const own = { id: item.id, title: item.title, kind: item.kind || null, locality: item.locality || null, rating: item.rating ?? null, reviewCount: item.reviewCount ?? null,
      totalPrice: data.stayTotal ?? data.pricePerNight ?? null, isTotal: data.stayTotal != null, currency: data.currency || null, lat: item.lat ?? null, lon: item.lon ?? null,
      beds: item.beds ?? null, sleeps: item.sleeps ?? null, bedKinds: item.bedKinds || null, bedrooms: item.bedrooms ?? null, baths: item.baths ?? null, maxGuests: item.maxGuests ?? null, badges: item.badges || [] };
    const pool = stored.pool && Date.now() - stored.pool.at < POOL.TTL && stored.pool.items?.[item.id] ? Object.values(stored.pool.items).filter(p => p.id !== item.id) : [];
    const listings = [own, ...pool];
    const known = [...items.filter(i => i.id !== item.id), item];
    const { ctx } = searchContext({ sp, sf: P.searchFilters(location.href), savedTrip, stored, items: known, listings, tripListings: listings, quick: q });
    const l = R.rankListings(listings, ctx).find(x => x.id === item.id);
    // unter zwei Angaben sagt die Zahl nichts
    return l && l.rank.coverage?.have >= 2 ? { score: l.rank.score, why: l.rank.why, coverage: l.rank.coverage } : null;
  }

  // Bewertet den gelesenen Stand (cache) neu und zeichnet; liest weder DOM noch Speicher
  function rescore() {
    const { current, sp, sf, stored, items, pool } = cache;
    // Im Panel „ignorieren“ gewählt: die gespeicherte Reise bleibt, zählt hier aber nicht
    const ignoredTrip = cache.savedTrip && stored.tripIgnored === SMC.tripKey(cache.savedTrip) ? cache.savedTrip : null;
    const savedTrip = ignoredTrip ? null : cache.savedTrip;
    const paused = settings.pauseUntil > Date.now();
    const byId = new Map(current.map(l => [l.id, l]));
    // Preis-Korrekturen gelten nur für diese Reisedaten (ein Mai-Preis darf im Dezember nicht weiterrechnen)
    const fixScope = `${sp.checkin || ''}|${sp.checkout || ''}`;
    // Preis-Korrekturen und -Ausschlüsse von Hand (quick.priceFix), gelten für diese Wertung und das Popup
    // R7-556: die eingelesene Sammlung eines Freundes wird mitgerankt, aber nie in die eigene geschrieben
    const friend = POOL.withFriend(pool, stored.friendPool, location.href);
    const friendIds = new Set(friend.ids);
    const allSeen = R.applyPriceFixes(Object.values(friend.items).map(p => byId.get(p.id) || p), stored.quick?.priceFix, fixScope);
    // R6-65: von dir ausgeblendete zählen nicht mit (kein 👎, kein Einfluss auf den Geschmack)
    const hidden = new Set(paused && memHidden.key === pool.key ? memHidden.ids : pool.hidden || []);
    const listings = allSeen.filter(l => !hidden.has(l.id));
    const hiddenCount = allSeen.length - listings.length;

    // „Seit deinem letzten Besuch“: Vergleich mit dem Stand dieser Suche beim vorigen Besuch (lokal, bei Pause nichts gespeichert).
    // Nur einmal je gelesener Seite, sonst wäre der Unterschied nach dem ersten Chip-Klick weg.
    if (cache.since === undefined && X?.sinceLastVisit) {
      const r = X.sinceLastVisit(stored.visits?.[pool.key], allSeen.filter(l => !friendIds.has(l.id)), pool.pages.length);
      cache.since = r.diff;
      if (!paused) chrome.storage.local.set({ visits: X.visitStore(stored.visits, pool.key, r.entry) }).catch?.(() => {});
    }

    // Direkt-Modus: ohne Viertel-Finder gelten Budget pro Nacht und Wünsche aus dem Panel
    quick = { budgetNight: null, wishes: [], ...(stored.quick || {}) };
    // Wünsche aus dem Viertel-Finder übernehmen, sobald dort neu gesucht wurde (danach gelten die Chips im Panel)
    if (Array.isArray(savedTrip?.wishes) && savedTrip.savedAt > (quick.tripAt || 0)) {
      const next = savedTrip.wishes.filter(k => R.WISHES[k] || R.REVIEW_WISHES[k] || X?.EXTRA_WISHES?.[k]);
      // nur melden, wenn sich die Auswahl wirklich ändert
      wishNote = next.length !== quick.wishes.length || next.some(k => !quick.wishes.includes(k));
      quick = { ...quick, wishes: next, tripAt: savedTrip.savedAt };
      chrome.storage.local.set({ quick });
    }
    const { ctx, trip, tripRejected, basePeople, delta, deltaKey, people, nights } = searchContext({ sp, sf, savedTrip, stored, items, listings, tripListings: Object.values(pool.items).map(p => byId.get(p.id) || p), quick });
    const seen = ctx.seen, disliked = ctx.disliked;
    const ranked = R.rankListings(listings, ctx);
    // R7-649: „nicht in den Ergebnissen“ nur, wenn die Suche in der Nähe der Stammwohnung liegt (sonst suchst du eine andere Stadt)
    const home = stored.home;
    const near = home && Number.isFinite(home.lat) && Number.isFinite(home.lon) && allSeen.some(l => Number.isFinite(l.lat) && window.StayMatchCore.distM(home, l) <= 30e3);
    const homeMissing = near && !allSeen.some(l => String(l.id) === String(home.id)) ? home : null;
    // R7 E: Merklisten von Freunden („Lena mag das“), nur aus dem, was du im Popup eingefügt hast
    const fl = stored.friendLikes || {};
    for (const l of ranked) if (fl[l.id]?.length) { const line = t('search.friendLikes', { names: fl[l.id].join(', '), n: fl[l.id].length }); l.rank.info.push(line); (l.rank.src ||= {})[line] = 'note'; }
    for (const l of ranked) if (friendIds.has(l.id)) l.rank.info.push(t('search.friendPool.item'));
    const centre = mapCentre(location.href);
    if (centre) for (const l of ranked) if (l.lat != null && l.lon != null) l.rank.info.push(t('search.mapDistance', { d: I18n.far(window.StayMatchCore.distM(centre, l)) }));
    // R7 E: Zähler „heute bewertet“ fürs Popup (nur Zahlen, nie gesendet)
    if (!(settings.pauseUntil > Date.now())) {
      const day = new Date().toISOString().slice(0, 10), st = stored.stats?.day === day ? stored.stats : { day, rated: 0, opened: 0, ids: [] };
      const seenIds = new Set(st.ids), fresh = current.filter(l => !seenIds.has(l.id)).map(l => l.id);
      if (fresh.length) {
        stored.stats = { ...st, rated: st.rated + fresh.length, opened: items.filter(i => i.visits !== 0 && i.lastSeen && new Date(i.visitAt || i.lastSeen).toISOString().slice(0, 10) === day).length, ids: [...st.ids, ...fresh].slice(-1000) };
        chrome.storage.local.set({ stats: stored.stats }).catch?.(() => {});
      }
    }

    filters = stored.filters || {};
    // R7 E: eigener Preisverlauf je Stadt (nur Median, Datum, Nächte; lokal) für „ungewöhnlich teuer“ und Wochenend-Aufschlag
    const anchor = X?.priceAnchor(ranked.filter(l => !friendIds.has(l.id)), ctx); // R7-556: Preisverlauf nur aus deiner Suche
    const now = anchor && sp.checkin ? { path: location.pathname, ci: sp.checkin, nights, med: Math.round(anchor.median), cur: anchor.currency } : null;
    const log = (stored.priceLog || []).filter(e => e && e.path);
    const history = X && now ? X.priceHistoryNotes(log, now) : [];
    const nextLog = X && now && !paused ? X.logPrice(log, { ...now, at: Date.now() }) : null;
    if (nextLog) { stored.priceLog = nextLog; chrome.storage.local.set({ priceLog: nextLog }).catch?.(() => {}); }
    const timeline = X?.priceTimeline(nextLog || log, now);
    if (timeline) history.push(timeline);
    if (X && now) history.push(...X.monthCompare(nextLog || log, now));
    const booked = items.filter(i => i.booked && sp.checkin && i.booked.checkin === sp.checkin);
    const lastYear = X && anchor ? X.lastYear(items.filter(i => i.booked && i.booked.checkin !== sp.checkin), location.pathname, anchor.median, anchor.currency) : null;
    SMC.reportStatus(P.pageStatus(/^\/wishlists\//.test(location.pathname) ? 'wishlist' : 'search', current.length, null));
    // R5-93: Höchstpreis aus dem Airbnb-Filter nur vorschlagen, nicht bei Monatsmiete / langen Aufenthalten (dort je Monat)
    const priceMax = sp.flexible || nights >= 28 ? null : sf.priceMax;
    // R6-57: Hilfezeilen nur in den ersten 5 Panelaufrufen (ein Aufruf je neuer Suche) oder bis „Verstanden“
    let help = lastView?.help;
    if (!lastView) {
      const seenHelp = stored.hints || {}, n = (seenHelp.n || 0) + 1;
      help = !seenHelp.off && n <= HELP_VIEWS;
      if (help && !paused) chrome.storage.local.set({ hints: { n } }).catch?.(() => {});
    }
    const friendNote = friend.reason ? t('search.friendPool.' + friend.reason)
      : friend.ids.length ? t('search.friendPool.added', { n: friend.ids.length }) + (stored.friendPool.adults && sp.adults && stored.friendPool.adults !== sp.adults ? t('search.friendPool.guests', { a: stored.friendPool.adults }) : '') : null;
    lastView = { homeMissing, sp, friendNote, help, priceMax, paused, hidden: [...hidden], hiddenCount, tripRejected, ignoredTrip, since: cache.since || null, seenIds: new Set(items.filter(i => (i.visits || 0) > 0).map(i => i.id)), ranked, ctx, disliked, trip, count: listings.length, pages: pool.pages.length, quality: P.quality(current), min: !!stored['min:sm-search'], pool, listings, history, booked, basePeople, delta, deltaKey, lastYear, openWishes: lastView?.openWishes, openMore: lastView?.openMore || new Set(), items, fixScope };
    // R7 E: Seiten-Auswertung einmal je Suche rechnen (nicht bei jedem Chip-Klick)
    const top0 = currentTop();
    lastView.anchor = X ? X.priceAnchor(ranked.filter(l => !l.rank.disliked), ctx) : null;
    lastView.totalHint = X ? X.totalSwitchHint(ranked.filter(l => !l.rank.disliked), ctx.nights) : null;
    lastView.mixed = X?.mixedUnits(pool) || null;
    lastView.insights = X ? X.pageInsights(ranked.filter(l => !l.rank.disliked), top0, ctx, { pool, history, lastYear, checkin: sp.checkin, listings: listings.length <= 300 ? listings : null, pick: r => shortlist(r, disliked) }) : [];

    // Empfehlungen für das Popup merken (nur die eigene Auswahl, lokal). R7: dieselbe Auswahl wie im Panel (ohne 👎, mit Filtern), Einheit dabei
    // Auch bei Filteränderungen neu schreiben (lastView.saveLast), sonst empfiehlt das Popup weiter ausgefilterte Unterkünfte
    let savedLast = stored.lastSearch;
    lastView.saveLast = () => {
      const next = { at: Date.now(), url: location.href, nights, people, order: shortlist(ranked, disliked).slice(0, 300).map(l => l.id), scores: shortlist(ranked, disliked).slice(0, 300).map(l => l.rank.score), centre, top: shortlist(ranked, disliked).slice(0, 10).map(l => ({ id: l.id, title: l.title, kind: l.kind, locality: l.locality, rating: l.rating, reviewCount: l.reviewCount, totalPrice: l.totalPrice, currency: l.currency, isTotal: !!l.isTotal, monthly: !!l.monthly, multiUnit: !!l.multiUnit, score: l.rank.score, why: l.rank.why, warn: warnings(l), stay: l.rank.stay, ppnPerson: l.rank.ppn?.person ?? null, image: l.image || null, lux: l.rank.luxury?.state === true, url: roomUrl(l.id), ...(l.rank.src && Object.keys(l.rank.src).length ? { src: l.rank.src } : {}) })) };
      if (paused || stopped() || unchanged(savedLast, next)) return;
      savedLast = next;
      chrome.storage.local.set({ lastSearch: next });
    };
    lastView.saveLast();

    applyBadges();
    renderSearch();
  }

  // Issue-Vorlage „Plugin erkennt die Seite nicht“ mit vorausgefüllten Feldern (Feld-IDs aus .github/ISSUE_TEMPLATE/plugin-erkennt-seite-nicht.yml).
  // GitHub füllt bei Issue-Formularen nur Textfelder über ihre ID, „body“ würde ignoriert. Keine Adresse, keine Seiteninhalte;
  // nur die Domain (R6-102), die Bestätigung (keine persönlichen Daten) setzt die Person selbst.
  const reportUrl = (ver, report) => `${REPORT_URL}?` + Object.entries({
    template: 'plugin-erkennt-seite-nicht.yml', title: t('search.report.title'), domain: `${location.hostname}, ${t('search.report.domain')}`,
    version: `StayMatch ${ver}`, what: t('search.report.what'), console: report,
  }).map(([k, v]) => `${k}=${encodeURIComponent(v)}`).join('&');

  // Nach einer Wartezeit noch keine Unterkünfte gelesen → klare Meldung statt leerem Panel
  function checkEmpty() {
    if (!SMC.alive()) return;
    if (!SMC.isList(location.pathname) || lastView) return;
    if (P.parseSearch(document).length) return handleSearch().catch(() => {}); // R7: erst prüfen, dann (teure) Diagnose
    const d = P.diagnose(document);
    const wish = /^\/wishlists\//.test(location.pathname);
    const none = !wish && P.noResults(d);
    SMC.reportStatus(P.pageStatus(wish ? 'wishlist' : 'search', 0, d));
    if (wish) return; // Wunschliste (Aufbau ungeprüft): still bleiben statt Fehlerseite, nur im Popup als „nicht erkannt“ vermerkt
    const retry = () => { document.getElementById('sm-error')?.remove(); lastSig = ''; if (P.parseSearch(document).length) handleSearch().catch(() => {}); else checkEmpty(); };
    // R6-103: leere Suche ist kein Fehler: Hinweis ohne Diagnose und ohne „Fehler melden“
    if (none) return panel('sm-error', t('search.none.title'), [
      h('div', {}, h('b', {}, t('search.none.head')), h('div', {}, t('search.none.text'))),
      h('div', { class: 'row' }, h('button', { onclick: retry }, t('search.error.retry'))),
    ]);
    const manifest = chrome.runtime?.getManifest?.();
    const ver = manifest?.version_name || manifest?.version || '?'; // R7-464: Bau zwischen Releases zeigt den Commit
    // R6-102: Domain und Seitensprache helfen beim Nachstellen; nur Buchstaben und Bindestrich aus html[lang]
    const lang = (document.documentElement.getAttribute('lang') || '').replace(/[^A-Za-z-]/g, '').slice(0, 15) || '?';
    const report = t('search.report.text', { ver, domain: location.hostname, lang, note: d.stateCode || d.stateNote, count: d.stateCount, cards: d.cards, links: d.roomLinks }) + (d.fields ? '\n' + t('search.error.fields', { ...d.fields, cards: d.cards }) : ''); // ohne URL und ohne Seiteninhalt
    panel('sm-error', t('search.error.title'), [
      h('div', { class: 'err' }, h('b', {}, t('search.error.head')), h('div', {}, P.diagnosisText(d))),
      h('div', { class: 'muted' }, t('search.error.stats', { note: d.stateNote, cards: d.cards, links: d.roomLinks })),
      // R6-100: welche Felder in den Karten noch gefunden werden
      d.fields ? h('div', { class: 'muted' }, t('search.error.fields', { ...d.fields, cards: d.cards })) : null,
      h('div', { class: 'row' },
        // R7: lädt die Seite nur langsam, hilft ein neuer Versuch ohne auf die nächste DOM-Änderung zu warten
        h('button', { onclick: retry }, t('search.error.retry')),
        h('button', { onclick: async e => { e.target.textContent = (await copyText(report)) ? t('panel.copied') : t('panel.notPossible'); } }, t('search.error.copy')),
        h('a', { class: 'btn', href: reportUrl(ver, report), target: '_blank', rel: 'noopener' }, t('search.error.report'))),
      h('div', { class: 'muted' }, t('search.error.note')),
    ]);
  }

  // R6-42: Die Budget-Zeile bleibt beim Neuaufbau dieselbe: Fokus, Cursor und halb getippter Betrag gehen nicht verloren
  function budgetField(box, pageCur, setQuick, ctx) {
    const row = box?.querySelector('[data-row="budget"]') || h('div', { 'data-row': 'budget', class: 'row', style: 'align-items:center;gap:8px' },
      h('span', { class: 'muted' }),
      h('input', { 'data-key': 'budget', 'data-sm': 'budget', type: 'number', min: '0', step: '1', inputmode: 'numeric', style: 'width:90px;border:1px solid var(--line);border-radius:8px;padding:3px 6px;background:var(--bg);color:var(--fg);font:calc(12px * var(--sm-scale, 1)) system-ui' }));
    const total = !!ctx.budgetTotalMode; // R6-59: Gesamtbudget statt pro Nacht
    const [label, input] = row.children;
    label.textContent = pageCur ? t(total ? 'search.budget.labelTotalCur' : 'search.budget.labelCur', { cur: pageCur }) : t(total ? 'search.budget.labelTotal' : 'search.budget.label');
    input.setAttribute('placeholder', t('search.budget.placeholder'));
    input.setAttribute('aria-label', pageCur ? t(total ? 'search.budget.ariaTotalCur' : 'search.budget.ariaCur', { cur: pageCur }) : t(total ? 'search.budget.ariaTotal' : 'search.budget.aria'));
    const saved = String((total ? (ctx.budgetFrom ? ctx.budget : quick.budgetTotal) : (ctx.budgetFrom ? ctx.budgetPerNight : quick.budgetNight)) || ''); // umgerechnet, wenn die Seite eine andere Währung hat
    // nur überschreiben, wenn sich der gespeicherte Wert geändert hat (sonst verschwände Getipptes)
    if (input.dataset.saved !== saved) { input.value = saved; input.dataset.saved = saved; }
    input.onchange = () => { const v = Math.round(Number(input.value)); input.dataset.saved = v > 0 ? String(v) : ''; // sonst überschriebe der Neuaufbau gleich danach Getipptes
      // beide Werte mitschreiben: der andere rechnet sich aus den Nächten, auch für Suchen ohne Daten
      setQuick({ budgetNight: v > 0 ? (total ? Math.round(v / ctx.nights) : v) : null, budgetTotal: v > 0 && ctx.nights ? (total ? v : v * ctx.nights) : null, budgetCurrency: v > 0 ? pageCur : null,
        ...(ctx.nights ? {} : { budgetMode: 'night' }) }); }; // ohne Daten gilt nur der Nachtpreis, sonst ginge er mit den Daten verloren
    // R5-114: auch ein nur getippter Betrag wird beim Verlassen übernommen (nach „change“ ist saved schon gleich)
    input.onblur = () => { if ((Math.round(Number(input.value)) || null) !== (Math.round(Number(input.dataset.saved)) || null)) input.onchange(); };
    return row;
  }

  // R6-23: Kachel mit Initialen und Art-Emoji. Sie liegt unter dem Foto und bleibt sichtbar, wenn es fehlt, noch lädt oder kaputt ist.
  const TYPES = [[/hotel|hostel|bed (?:and|&) breakfast|pension/i, '🏨'], [/zimmer|room|chambre|habitaci|stanza|quarto|kamer|pokój/i, '🛏️'],
    [/haus|villa|house|cottage|chalet|finca|maison|casa|huis|dom\b/i, '🏡']];
  const typeEmoji = kind => { const k = String(kind || '').split(/\s(?:in|à|en|a|w)\s/)[0]; return (TYPES.find(([re]) => re.test(k)) || [null, '🏢'])[1]; };
  const initials = l => (String(l.title || l.kind || '').match(/[\p{L}\p{N}]+/gu) || []).slice(0, 2).map(w => Array.from(w)[0].toUpperCase()).join('');
  // R6-26: je Karte wird nur das erste Foto geladen (lazy, niedrige Priorität); weitere erst in der großen Ansicht beim Blättern
  // R6-24: alt="" (dekorativ): den Namen sagt schon der Link direkt darunter
  // R6-25: 720 px reicht für 360 px Panelbreite bei doppelter Pixeldichte; scheitert die kleinere Fassung, gilt die ursprüngliche Adresse
  function image(url, width, attrs = {}, onFail) {
    const img = h('img', { ...attrs, referrerpolicy: 'no-referrer', src: P.sizedImage(url, width) });
    img.onerror = () => { if (img.getAttribute('src') !== url) img.setAttribute('src', url); else { img.remove(); onFail?.(); } };
    return img;
  }
  const photosOf = l => l.images?.length ? l.images : l.image ? [l.image] : [];
  // R6-28: Airbnbs Fototour direkt öffnen (ungeprüft live: der Parameter „modal“ kann sich ändern, dann öffnet nur die Unterkunft)
  const allPhotosLink = l => {
    const u = new URL(roomUrl(l.id));
    u.searchParams.set('modal', 'PHOTO_TOUR_SCROLLABLE');
    return h('a', { href: u.href, target: '_blank', rel: 'noopener', 'aria-label': t('photo.all.aria', { title: l.title || l.kind || '' }) }, t('photo.all'));
  };
  function openPhotos(l) {
    SMC.lightbox({
      start: shotAt.get(l.id) || 0,
      links: [allPhotosLink(l)],
      photos: photosOf(l), title: l.title || l.kind || t('search.place'),
      loadInto: (url, onload, onfail) => { const img = image(url, 1200, { decoding: 'async' }, onfail); img.onload = onload; return img; },
      returnFocus: () => [...(SMC.rootOf('sm-search')?.querySelectorAll('[data-shot]') || [])].find(b => b.getAttribute('data-shot') === String(l.id)),
    });
  }
  // R7-688: Bildbeschreibungen nur im Speicher, je Foto-Adresse (bei anderem Titelbild gilt die alte nicht mehr)
  const altTexts = new Map();
  const altFor = l => altTexts.has(l.image) ? t('ai.alt.text', { text: altTexts.get(l.image) }) : '';
  function altBox(top) {
    const prompt = window.StayMatchPrompts?.altText;
    const items = top.slice(0, 3).map((l, i) => ({ id: l.id, url: l.image, rank: i + 1, title: cut(l.title || l.kind || t('search.place'), 40) })).filter(x => x.url);
    if (!AI?.supported('LanguageModel') || !prompt || !items.length || settings.blind || settings.panelPhotos === false) return null;
    const run = async (d, o) => {
      const r = await AI.askPhotos(prompt, d.items.map(x => P.sizedImage(x.url, 720)), o);
      if (r.status !== 'done') return r;
      for (const x of r.value) altTexts.set(d.items[x.n - 1].url, x.value);
      // schon gezeigte Karten nachziehen, ohne das Panel neu zu bauen (Fokus bleibt)
      for (const x of d.items) {
        const img = SMC.rootOf('sm-search')?.querySelector(`[data-shot="${CSS.escape(String(x.id))}"]`)?.parentElement?.querySelector('img');
        if (img && altTexts.has(x.url)) img.alt = t('ai.alt.text', { text: altTexts.get(x.url) });
      }
      return r;
    };
    const view = list => h('ul', {}, list.map(x => h('li', {}, h('b', {}, `${items[x.n - 1].rank}. ${items[x.n - 1].title}: `), t('ai.alt.text', { text: x.value }))));
    return AI.box({ h, id: 'ai-alt', label: t('ai.alt.label'), data: { items }, view, run });
  }
  function photo(l) {
    const tile = h('span', { class: 'fallback', 'aria-hidden': 'true' }, h('span', { class: 'ini' }, initials(l)), h('span', {}, typeEmoji(l.kind)));
    if (!l.image || settings.blind || settings.panelPhotos === false) return [tile];
    // R6-27: Klick auf das Foto öffnet die große Ansicht; ohne weitere Fotos und mit kaputtem Bild gibt es nichts zu öffnen
    const open = h('button', { type: 'button', class: 'shot', 'data-shot': l.id, 'aria-label': t('photo.open', { title: l.title || l.kind || '' }), onclick: () => openPhotos(l) });
    const img = image(l.image, 720, { alt: altFor(l), loading: 'lazy', decoding: 'async', fetchpriority: 'low' }, () => { if (photosOf(l).length < 2) open.remove(); });
    return [tile, img, open];
  }

  // R6-20: Galerie auf der Karte (höchstens 6 Fotos): Pfeile, Punkte, Wischen und Pfeiltasten. Weitere Fotos laden erst beim Blättern (R6-26).
  const CARD_PHOTOS = 6;
  const shotAt = new Map(); // gezeigtes Foto je Unterkunft, übersteht den Neuaufbau des Panels
  function gallery(ph, l) {
    const shot = ph.querySelector('button.shot'), urls = photosOf(l).slice(0, CARD_PHOTOS);
    if (!shot || urls.length < 2) return ph;
    let img = ph.querySelector('img'), at = 0;
    const live = h('span', { class: 'gallery-live', role: 'status', 'aria-live': 'polite', style: 'position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap' });
    const dots = h('span', { class: 'dots', 'aria-hidden': 'true' }, urls.map(() => h('span', {})));
    const mark = () => [...dots.children].forEach((d, i) => d.classList.toggle('on', i === at));
    const show = (i, say = true) => {
      at = (i + urls.length) % urls.length;
      shotAt.set(l.id, at);
      const next = image(urls[at], 720, { alt: '', decoding: 'async' });
      img?.remove();
      shot.before(next);
      img = next;
      mark();
      if (say) live.textContent = t('photo.count', { i: at + 1, n: urls.length });
    };
    const nav = (cls, key, step, sign) => h('button', { type: 'button', class: `nav ${cls}`, 'aria-label': `${t(key)}: ${l.title || l.kind || ''}`, onclick: () => show(at + step) }, sign);
    ph.classList.add('gallery');
    ph.setAttribute('role', 'group');
    ph.setAttribute('aria-roledescription', t('photo.carousel'));
    ph.setAttribute('aria-label', t('photo.carousel.aria', { title: l.title || l.kind || '' }));
    ph.append(nav('prev', 'photo.prev', -1, '‹'), nav('next', 'photo.next', 1, '›'), dots, live);
    ph.addEventListener('keydown', e => {
      if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
      e.preventDefault(); e.stopPropagation(); // Airbnb soll die Pfeile hier nicht mitbekommen
      show(at + (e.key === 'ArrowLeft' ? -1 : 1));
    });
    // Wischen: waagrecht ab 40 px; der folgende Klick öffnet dann nicht die große Ansicht
    let from = null, swiped = false;
    ph.addEventListener('pointerdown', e => { from = { x: e.clientX, y: e.clientY }; swiped = false; });
    ph.addEventListener('pointercancel', () => { from = null; });
    ph.addEventListener('pointerup', e => {
      if (!from) return;
      const dx = e.clientX - from.x, dy = e.clientY - from.y;
      from = null;
      if (Math.abs(dx) < 40 || Math.abs(dx) < Math.abs(dy)) return;
      swiped = true;
      show(at + (dx < 0 ? 1 : -1));
    });
    ph.addEventListener('click', e => { if (swiped) { swiped = false; e.preventDefault(); e.stopPropagation(); } }, true);
    const kept = Math.min(shotAt.get(l.id) || 0, urls.length - 1);
    if (kept) show(kept, false); else mark();
    return ph;
  }

  // R6-30: Mini-Foto im Tabellenkopf; dekorativ (der Link nennt die Unterkunft), bei Blindverkostung weg
  const thumb = l => settings.blind ? null : h('span', { class: 'thumb', 'aria-hidden': 'true' },
    h('span', { class: 'fallback' }, typeEmoji(l.kind)), l.image && settings.panelPhotos !== false ? image(l.image, 240, { alt: '', loading: 'lazy', decoding: 'async' }) : null);

  // R6-33: Note in Worten; auf Airbnb liegt fast alles über 4,5, darum enge Schwellen. Unter 4,3 kein Wort.
  const ratingWord = r => r >= 4.8 ? t('search.rating.great') : r >= 4.6 ? t('search.rating.veryGood') : r >= 4.3 ? t('search.rating.good') : '';

  // R6-34: große Zahl = Preis pro Nacht (aus dem Gesamtpreis geteilt durch die Nächte), klein darunter Gesamtpreis und pro Person.
  // Nur ein Gesamtpreis ohne Nächtezahl: dann steht der groß da.
  // R5-176: Endpreis aus dem Buchungsbereich der Detailseite; gilt nur für dieselben Daten und Gäste
  function finalPriceLine(l) {
    const sp = P.searchParams(location.href);
    if (!sp.checkin || !sp.checkout || l.monthly) return null;
    const f = lastView?.items?.find(i => i.id === l.id)?.finalPrice;
    const same = f && f.checkin === sp.checkin && f.checkout === sp.checkout && (!f.guests || !sp.guests || f.guests === sp.guests);
    return h('div', { class: 'muted final' }, same ? t('search.final.known', { p: R.money(f.total, f.currency || l.currency), d: I18n.date(f.at, { day: '2-digit', month: '2-digit' }) }) : t('search.final.check'));
  }

  // R7-514: für Gruppen zusätzlich der Preis je echtem Schlafplatz (Schlafsofa halb); nur wenn die Bettarten bekannt sind
  function perBedLine(l, nights, M) {
    const n = lastView.ctx.people > 2 && nights && !l.monthly && l.rank.stay != null ? R.realSleeps(l) : null;
    return n ? h('div', { class: 'muted per-bed' }, t('search.perBed', { p: M(l.rank.stay / nights / n) })) : null;
  }

  function priceBlock(l, nights) {
    if (l.totalPrice == null) return null;
    const M = v => R.money(v, l.currency);
    const from = p => l.multiUnit ? t('rank.price.from', { p }) : p; // Mehrfach-Angebot: nur ein „ab“-Preis
    // R5-92: ein Monatspreis wird nie auf Nächte umgerechnet
    const perNight = l.monthly ? null : !l.isTotal ? l.totalPrice : nights ? Math.round(l.totalPrice / nights) : null;
    const total = perNight != null && l.rank.stay != null && (l.isTotal || nights) ? `${l.rank.stayEstimated ? '≈ ' : ''}${from(M(l.rank.stay))} ${t('search.unit.total')}` : null;
    return h('div', { class: 'price' }, h('b', {}, from(M(perNight ?? l.totalPrice))),
      h('div', { class: 'muted' }, [perNight != null ? t('search.unit.night') : l.monthly ? t('search.unit.month') : t('search.unit.total'), total,
        l.rank.ppn?.person ? t('search.perPerson', { p: M(l.rank.ppn.person) }) : null].filter(Boolean).join(' · '), l.discounted ? t('search.discount') : ''),
      perBedLine(l, nights, M),
      l.deal ? h('div', { class: 'muted deal' }, SMC.dealText(l.deal, lastView.sp)) : null);
  }
  const cut = (s, n) => { const a = Array.from(String(s || '')); return a.length > n ? a.slice(0, n).join('') + '…' : a.join(''); }; // R7: Emoji nicht zerschneiden
  // R7-692: die Gründe dieser Karte als ein Satz; ohne Summarizer steht kein Knopf da (ein Hinweis steht im Panel)
  function sentenceBox(l) {
    if (!AI?.supported('Summarizer') || l.rank.why.length < 2) return null;
    return AI.box({ h, id: `ai-why-${l.id}`, label: t('ai.rs.label'), prompt: window.StayMatchPrompts.reasonSentence, data: { reasons: l.rank.why }, view: s => h('div', {}, `${AI.MARK} ${s}`) });
  }
  // R7-691: Pro und Contra der ersten zwei Spalten; das Modell sieht nur die Zeilen der Vergleichstabelle
  function prosConsBox(pair, ctx) {
    if (!AI) return null;
    const data = { titles: pair.map(l => cut(l.title || l.kind, 40)), rows: R.compareRows(pair, ctx).map(r => ({ label: r.label, a: r.cells[0], b: r.cells[1] })) };
    const list = (mark, points) => points.map(p => h('li', {}, `${mark} ${p.text}`));
    return AI.box({ h, id: 'ai-proscons', label: t('ai.pc.label'), prompt: window.StayMatchPrompts.prosCons, data,
      view: sides => sides.map((s, i) => h('div', {}, h('b', {}, data.titles[i]), h('ul', {}, list('+', s.pro), list('−', s.con)))) });
  }

  // R6-35: je Karte nur die 3 wichtigsten Zeilen (eine Warnung zuerst gesichert, sonst Gründe), der Rest aufklappbar.
  // Betrugs-Hinweise stehen unter den Warnungen vorn; die Zahl versteckter Warnungen steht am Aufklapper.
  function splitLines(l, extra) {
    const scam = R.isScamWarning;
    const warn = noPrice(l, l.rank.warn).sort((a, b) => scam(b) - scam(a));
    const src = x => l.rank.src?.[x] || 'search';
    const why = noPrice(l, l.rank.why).map(x => ({ text: x, src: src(x) }));
    const bad = warn.map(x => ({ text: '⚠️ ' + x, cls: 'warn', src: src(x), scam: scam(x) }));
    const info = [...(l.rank.info || []), ...extra].map(x => ({ text: x, cls: 'muted', src: src(x) }));
    const good = why.slice(0, 3 - Math.min(1, bad.length));
    const top = [...good, ...bad.slice(0, 3 - good.length)];
    top.push(...info.slice(0, 3 - top.length));
    const rest = [...why, ...bad, ...info].filter(x => !top.includes(x));
    return { top, rest };
  }
  const lineList = lines => h('ul', {}, lines.map(x => h('li', { class: x.cls || null, title: x.text === t('rank.proHost') ? tip('proHost') : null }, SMC.sourceIcon(x.src), SMC.warnText(x.text), x.scam ? [' ', SMC.scamHelp()] : null)));

  // R6-37: Lagezeile wie bei Hotels. Nur mit Koordinaten (sonst dist null); Airbnb zeigt die Lage ungefähr (±500 m), darum „≈“ und 50-m-Schritte.
  function distanceLine(area) {
    if (area?.dist == null) return null;
    const m = Math.round(area.dist / 50) * 50;
    return h('div', { class: 'muted dist' }, t('search.distance', { d: m >= 1000 ? I18n.far(area.dist) : I18n.dist(m), name: area.name }));
  }
  // R7-496: bei 1 bis 2 Nächten der Fixkosten-Anteil; kleine Fixgebühr (bis 10 %) hervorgehoben. Ab 25 % warnt schon die Wertung.
  function feeLine(l, nights) {
    const share = l.rank.feeShare;
    if (share == null || !nights || nights > 2 || share >= 0.25) return null;
    const small = share <= 0.1;
    return h('div', { class: small ? 'fee-share small' : 'muted fee-share', style: small ? 'color:var(--good);font-weight:600' : null },
      t(small ? 'search.fees.small' : 'search.fees.share', { pct: Math.max(1, Math.round(share * 100)) }));
  }

  const trustLabel = l => (l.badges || []).filter(b => R.isTrusted({ badges: [b] })).map(R.badgeLabel).join(' · ');

  const noPrice = (l, list) => list.filter(x => x !== l.rank.priceLine?.text);

  // Welche Reise gerade mitrechnet, mit „ignorieren“; danach lässt sie sich wieder verwenden
  function tripLine() {
    const shown = lastView.trip || lastView.ignoredTrip;
    if (!shown) return null;
    const date = /^\d{4}-\d{2}-\d{2}$/.test(shown.checkin || '') ? I18n.date(Date.parse(shown.checkin), { day: '2-digit', month: '2-digit', timeZone: 'UTC' }) : null;
    const n = shown.people?.length || 0;
    const parts = [shown.city ? cut(shown.city, 40) : null, n ? t('search.people', { n }) : null, date ? t('search.trip.from', { date }) : null].filter(Boolean).join(', ') || t('search.trip.unnamed');
    const ignored = !lastView.trip;
    const toggle = async () => {
      const key = ignored ? null : SMC.tripKey(shown);
      cache.stored.tripIgnored = key;
      await (key ? chrome.storage.local.set({ tripIgnored: key }) : chrome.storage.local.remove('tripIgnored'));
      rescore();
    };
    return h('div', { class: 'muted trip-line', style: 'display:flex;gap:8px;align-items:center;justify-content:space-between;overflow-wrap:anywhere' },
      h('span', {}, t(ignored ? 'search.trip.ignored' : 'search.trip.active', { trip: parts })),
      h('button', { 'data-key': 'trip-ignore', 'aria-label': t(ignored ? 'search.trip.use.aria' : 'search.trip.ignore.aria', { trip: parts }), onclick: () => toggle().catch(e => console.debug('StayMatch:', e)) }, t(ignored ? 'search.trip.use' : 'search.trip.ignore')));
  }

  function renderSearch() {
    if (stopped()) return renderBooked();
    const { ctx, trip, count, pages, quality: q } = lastView;
    const old = SMC.rootOf('sm-search')?.querySelector('.box');
    const minimized = old ? old.classList.contains('min') : lastView.min;
    const top = currentTop();
    shownAge = ageText();
    const M = (v, l) => R.money(v, l.currency); // R7: keine erfundene „€“-Angabe
    // Teilweise erkannt? Dann ehrlich sagen, was fehlt.
    const lacking = q && q.n >= 3 ? [q.noPrice > q.n / 2 && t('search.lack.price'), q.noRating > q.n / 2 && t('search.lack.rating'), q.noBeds > q.n / 2 && t('search.lack.beds'), q.noTitle > q.n / 2 && t('search.lack.title')].filter(Boolean) : [];
    const af = activeFilters();
    const weightWord = (name, f) => f === 1 ? t('search.w.default') : t(f > 1 ? 'search.w.more' : 'search.w.less', { f: I18n.dec(String(f)) });
    const resetFilters = async () => { filters = {}; if (cache) cache.stored.filters = filters; await chrome.storage.local.set({ filters }); lastView.saveLast?.(); applyBadges(); renderSearch(); };
    // R7-56: ist die Liste leer, müssen auch die Dealbreaker weg (die Wünsche selbst bleiben)
    const resetAll = async () => { await resetFilters(); if (musts().length) await setQuick({ must: [] }); };
    const chip = label => { const m = String(label).match(/^(\S+)\s(.+)$/); return m && /\p{Extended_Pictographic}/u.test(m[1]) ? [h('span', { 'aria-hidden': 'true' }, m[1]), ' ', m[2]] : label; }; // R7: Emoji nicht vorlesen
    // R7: Punkte aus breakdown (summieren sich zum Grundwert) plus Abzüge, statt Rohwerte der Teile
    const partName = k => ({ area: t('search.part.area'), rating: t('search.part.rating'), price: t('search.part.price'), wishes: t('search.part.wishes'), beds: t('search.part.beds'), taste: t('search.part.taste') })[k] || k;
    // R6-36: je Teil ein Balken: erreichte von möglichen Punkten (möglich = Gewichtsanteil); Abzüge stehen darunter
    const meters = l => h('div', { class: 'meters', role: 'group', 'aria-label': t('search.breakdown') },
      h('div', { class: 'muted', 'aria-hidden': 'true' }, t('search.breakdown')),
      (l.rank.breakdown || []).map(b => {
        const name = partName(b.key), now = Math.round(b.points), max = Math.round(b.share * 100);
        return h('div', { class: 'meter', role: 'meter', 'aria-label': name, 'aria-valuemin': '0', 'aria-valuemax': String(max), 'aria-valuenow': String(Math.min(now, max)), 'aria-valuetext': t('search.meter.text', { n: now, max }) },
          h('span', {}, name), h('span', { class: 'track' }, h('span', { class: 'fill', style: `width:${Math.round(Math.max(0, Math.min(1, b.value)) * 100)}%` })), h('span', { class: 'num' }, `${now}/${max}`));
      }),
      l.rank.adjust ? h('div', { class: 'muted' }, t('search.deductions', { v: l.rank.adjust })) : null);
    // Datenlage: nur sagen, wenn Teile fehlen (dann ist der Passt-Wert weniger belastbar)
    const coverageText = l => { const c = l.rank.coverage; return c && c.have < c.of ? t('search.coverage', { have: c.have, of: c.of }) : ''; };
    const eb = R.effectiveBudget(ctx);
    const budgetKnown = !!(R.effectiveBudget(ctx) || ctx.budgetPerNight);
    const setQuick = async patch => { if (patch.wishes) wishNote = false; quick = { ...quick, ...patch }; if (cache) { cache.stored.quick = quick; rescore(); } await chrome.storage.local.set({ quick }); };
    // R6-42: „change“ kommt mitten im Tab-Wechsel; erst neu bauen, wenn der Fokus angekommen ist
    const setQuickLater = patch => setTimeout(() => setQuick(patch));
    const pageCur = ctx.budgetCurrency || (X ? X.pageCurrency(lastView.listings) : null); // Währung aus der Seite statt festem „€“
    const budgetRow = trip?.budget ? null : budgetField(old, pageCur, setQuickLater, ctx);
    const setBudgetMode = async total => { // eigener Neuaufbau, damit der Fokus auf dem Umschalter bleibt
      if (total === !!ctx.budgetTotalMode) return;
      // Nur aus den gespeicherten Beträgen (in ihrer Währung), nie aus dem gerundeten oder umgerechneten Feldwert:
      // passen beide zusammen, bleiben sie; sonst rechnet sich der andere aus dem bisher gültigen
      const { budgetNight: night, budgetTotal: sum } = quick, paired = night && sum && Math.round(sum / ctx.nights) === night;
      const other = paired ? {} : total ? (night ? { budgetTotal: night * ctx.nights } : {}) : sum ? { budgetNight: Math.round(sum / ctx.nights) } : {};
      quick = { ...quick, budgetMode: total ? 'total' : 'night', ...other };
      await chrome.storage.local.set({ quick });
      lastSig = '';
      await handleSearch();
      focusIn(`[data-budget-mode="${total ? 'total' : 'night'}"]`);
    };
    const budgetModeUi = ctx.nights ? h('div', { class: 'chips', role: 'group', 'aria-label': t('search.budget.mode'), style: 'margin:0' }, [false, true].map(total =>
      h('button', { class: total === !!ctx.budgetTotalMode ? 'on' : '', 'aria-pressed': String(total === !!ctx.budgetTotalMode), 'data-budget-mode': total ? 'total' : 'night', style: 'white-space:nowrap',
        onclick: () => setBudgetMode(total) }, t(total ? 'search.unit.total' : 'search.unit.night')))) : null;
    // R7 E: Zusatz-Bereiche (eingeklappt, damit das Panel übersichtlich bleibt)
    const toggleWish = k => setQuick({ wishes: quick.wishes.includes(k) ? quick.wishes.filter(x => x !== k) : [...quick.wishes, k] });
    const XW = X?.EXTRA_WISHES || {};
    const sentence = h('input', { type: 'text', placeholder: t('search.sentence.placeholder'), 'aria-label': t('search.sentence.aria'), style: 'width:100%;box-sizing:border-box;border:1px solid var(--line);border-radius:8px;padding:3px 6px;background:var(--bg);color:var(--fg);font:calc(12px * var(--sm-scale, 1)) system-ui' });
    sentence.onchange = () => { const r = X.wishesFromSentence(sentence.value); setQuickLater({ wishes: [...new Set([...quick.wishes, ...r.wishes])], ...(r.budgetNight && !trip?.budget ? { budgetNight: r.budgetNight, budgetMode: 'night', budgetCurrency: pageCur } : {}) }); };
    const xwOn = quick.wishes.filter(k => XW[k]).length;
    // R7 E: Kamin und Sauna nur Oktober bis März (Monat der Anreise, sonst heute)
    const mon = +(P.searchParams(location.href).checkin || new Date().toISOString()).slice(5, 7);
    // Halbkugel: Breite der Unterkünfte, sonst Länderendung der Airbnb-Domain (Südhalbkugel: .com.au, .co.nz, .com.br …); Tropen: nie „Winter“
    const at = (lastView?.ranked || []).find(l => l.lat != null), latOf = at?.lat;
    const hostLat = /\.(?:com\.au|co\.nz|com\.br|co\.za|com\.ar|cl|com\.pe|com\.py|co\.id)$/.test(location.hostname) ? -35 : null;
    const winter = X ? X.isColdSeason(latOf ?? hostLat, mon) : [10, 11, 12, 1, 2, 3].includes(mon);
    // R7-632: helle Nächte am Reiseziel: Wunsch „Verdunkelung“ vorschlagen (nur vorschlagen, nicht selbst setzen)
    const darkTip = XW.blackout && !quick.wishes.includes('blackout') && X.brightNights(latOf, P.searchParams(location.href).checkin)
      ? h('div', { class: 'row', style: 'align-items:center;gap:6px' }, h('span', { class: 'muted' }, t('search.darkHint')), h('button', { onclick: () => toggleWish('blackout') }, chip(t('search.darkAdd')))) : null;
    // R7-668: im Sommer mit Gruppe (ab 3) den Grill vorschlagen (nur vorschlagen, nicht selbst setzen)
    const grillTip = XW.grill && !quick.wishes.includes('grill') && ctx.people >= 3 && X.isSummer(latOf ?? hostLat, mon)
      ? h('div', { class: 'row', style: 'align-items:center;gap:6px' }, h('span', { class: 'muted' }, t('search.grillHint')), h('button', { onclick: () => toggleWish('grill') }, chip(t('search.grillAdd')))) : null;
    // R7-639: Skiraum/Skibus nur im Winter oder in Bergregionen; Gewähltes bleibt immer abwählbar
    const inSeason = (k, w) => quick.wishes.includes(k) || (w.season === 'winter' ? winter : w.season === 'snow' ? winter || X.inMountains(latOf, at?.lon) : true);
    // Eigene Gewichte: Regler 0,5 bis 2 (1 = Standard), gespeichert in quick.weights, wirken auf alle Wertungen
    const WLABEL = { price: t('search.part.price'), rating: t('search.part.rating'), area: t('search.part.area'), wishes: t('search.part.wishes'), beds: t('search.part.beds') };
    const weightsUi = h('div', { role: 'group', 'aria-label': t('search.weights.aria') }, h('div', { class: 'muted' }, t('search.weights.hint')),
      Object.entries(WLABEL).map(([k, name]) => {
        const cur = Number(quick.weights?.[k]) || 1;
        const inp = h('input', { type: 'range', min: '0.5', max: '2', step: '0.25', value: String(cur), 'aria-label': t('search.weights.slider', { name }), 'aria-valuetext': weightWord(name, cur), style: 'width:100%' });
        inp.onchange = () => { const v = Number(inp.value); const w = { ...(quick.weights || {}) }; if (v === 1) delete w[k]; else w[k] = v; setQuickLater({ weights: w }); };
        return h('label', { style: 'display:block' }, h('span', { class: 'muted' }, `${name}: ${weightWord(name, cur)}`), inp);
      }),
      quick.weights && Object.keys(quick.weights).length ? h('button', { onclick: () => setQuick({ weights: {} }) }, t('search.weights.reset')) : null);
    const moreWishes = X ? h('details', { open: lastView.openWishes ? '' : null, ontoggle: e => { lastView.openWishes = e.target.open; } }, h('summary', { 'data-key': 'morewishes' }, xwOn || Object.keys(quick.weights || {}).length ? t('search.moreWishesActive', { k: xwOn + Object.keys(quick.weights || {}).length }) : t('search.moreWishes')),
      h('div', { class: 'muted' }, t('search.amenityHint')),
      h('div', { class: 'chips', role: 'group', 'aria-label': t('search.profiles.aria') }, Object.entries(X.PROFILES).map(([k, p]) => h('button', { title: p.wishes.join(', '), onclick: () => setQuick({ wishes: p.wishes.filter(w => R.WISHES[w] || R.REVIEW_WISHES[w] || XW[w]), profile: k }) }, chip(p.label)))),
      h('div', { class: 'chips', role: 'group', 'aria-label': t('search.amenities.aria') }, Object.entries(XW).filter(([k, w]) => inSeason(k, w)).map(([k, w]) => h('button', { class: quick.wishes.includes(k) ? 'on' : '', 'aria-pressed': String(quick.wishes.includes(k)), title: t('search.source', { src: w.src }), onclick: () => toggleWish(k) }, chip(w.label)))),
      sentence,
      weightsUi,
      ctx.people ? h('div', { class: 'row', style: 'align-items:center;gap:6px' },
        h('span', { class: 'muted' }, lastView.delta ? t('search.guestsAdj', { p: ctx.people, base: lastView.basePeople }) : t('search.guests', { p: ctx.people })),
        h('button', { 'aria-label': t('search.fewer'), onclick: () => setQuick({ deltaKey: lastView.deltaKey, peopleDelta: Math.max(1 - (lastView.basePeople || 1), lastView.delta - 1) }) }, '−1'),
        h('button', { 'aria-label': t('search.more'), onclick: () => setQuick({ deltaKey: lastView.deltaKey, peopleDelta: lastView.delta + 1 }) }, '+1')) : null,
      h('div', { class: 'chips' },
        h('button', { class: quick.ownBed ? 'on' : '', 'aria-pressed': String(!!quick.ownBed), title: t('search.ownBed.title'), onclick: () => setQuick({ ownBed: !quick.ownBed, couples: false }) }, chip(t('search.ownBed'))),
        // R7-569: nur bei vier Personen sinnvoll; schließt „eigenes Bett“ aus
        ctx.people === 4 || quick.couples ? h('button', { class: quick.couples ? 'on' : '', 'aria-pressed': String(!!quick.couples), title: t('search.couples.title'), onclick: () => setQuick({ couples: !quick.couples, ownBed: false }) }, chip(t('search.couples'))) : null,
        h('button', { class: quick.smoker ? 'on' : '', 'aria-pressed': String(!!quick.smoker), title: t('search.smoker.title'), onclick: () => setQuick({ smoker: !quick.smoker }) }, chip(t('search.smoker'))))) : null;
    // Preis von Hand korrigieren (Nachtpreis) oder ausschließen; gespeichert in quick.priceFix, höchstens 200 Einträge
    const setFix = (id, fix) => { const k = `${id}|${lastView.fixScope}`; const f = { ...(quick.priceFix || {}) }; delete f[k]; if (fix) f[k] = fix; setQuick({ priceFix: Object.fromEntries(Object.entries(f).slice(-200)) }); };
    const priceFixUi = l => {
      const fx = (quick.priceFix || {})[`${l.id}|${lastView.fixScope}`];
      const inp = h('input', { type: 'number', min: '1', step: '1', inputmode: 'numeric', 'aria-label': t('search.fix.aria', { cur: l.currency || t('search.fix.yourCur'), title: cut(l.title || l.kind, 30) }), style: 'width:80px;font:inherit' });
      inp.value = fx?.price || (l.priceFixed ? l.totalPrice : '');
      const ok = () => { const v = Math.round(Number(inp.value)); if (v > 0) setFix(l.id, { price: v }); };
      inp.onkeydown = e => { if (e.key === 'Enter') ok(); };
      return h('details', { 'data-key': `fix-${l.id}`, open: l.priceImplausible && !l.priceExcluded ? '' : null }, h('summary', { 'data-key': `fixsum-${l.id}` }, fx ? (fx.exclude ? t('search.fix.excluded') : t('search.fix.corrected')) : t('search.fix.wrong')),
        h('div', { class: 'row', style: 'align-items:center' }, h('span', { class: 'muted' }, t('search.fix.label')), inp, h('button', { onclick: ok }, t('search.fix.apply'))),
        h('div', { class: 'row' }, h('button', { onclick: () => setFix(l.id, { exclude: true }) }, t('search.fix.exclude')), fx ? h('button', { onclick: () => setFix(l.id, null) }, t('search.fix.reset')) : null));
    };
    // R6-65: einzelne Unterkunft aus der Sammlung ausblenden bzw. alle wieder einblenden
    const setHidden = async ids => {
      memHidden = { key: lastView.pool.key, ids };
      focusAfter = ids.length ? 'restore' : 'hide';
      if (!lastView.paused) await (await poolArea()).set({ pool: { ...lastView.pool, hidden: ids } });
      lastSig = '';
      await handleSearch();
    };
    const cmp = compareMode ? compareList() : top;
    // Nummern wie bei Alt+Shift+1–3: Platz in der Liste, nicht Spalte der eigenen Auswahl
    const place = l => { const i = top.findIndex(x => x.id === l.id); return i < 0 ? '' : `${i + 1}. `; };
    const picked = new Set(quick.compare || []);
    const setCompare = ids => setQuick({ compare: ids });
    const cmpPick = h('details', { open: '' }, h('summary', { 'data-key': 'picksum' }, t(picked.size >= 2 ? 'search.pick.own' : 'search.pick.top', { c: cmp.length })),
      h('div', { class: 'muted' }, t('search.pick.hint', { max: MAX_CMP })),
      compareCandidates().map(c => { const on = picked.has(c.id); const cb = h('input', { type: 'checkbox', checked: on ? '' : null, disabled: !on && picked.size >= MAX_CMP ? '' : null, 'aria-label': t('search.pick.aria', { title: c.title }) });
        cb.onchange = () => { const cur = quick.compare || []; setTimeout(setCompare, 0, cur.includes(c.id) ? cur.filter(x => x !== c.id) : cur.length >= MAX_CMP ? cur : [...cur, c.id]); }; return h('label', { style: 'display:block' }, cb, ` ${c.history ? '👁 ' : ''}${cut(c.title, 40)}`); }),
      picked.size ? h('button', { onclick: () => setCompare([]) }, t('search.pick.back')) : null);
    const first = top[0];
    const cardLines = (l, i) => {
      const { top: shown, rest } = splitLines(l, i > 0 && X ? [X.gapToFirst(l, first)].filter(Boolean) : []);
      const open = lastView.openMore;
      // R7-604: Einfache Sprache zeigt die kurzen Sätze; die vollen Zeilen bleiben unter „Details“
      const plain = settings.plain ? [...l.rank.plain.good.map(x => ({ text: x })), ...l.rank.plain.bad.map(x => ({ text: '⚠️ ' + x, cls: 'warn' }))] : null;
      if (plain) { rest.unshift(...shown); shown.length = 0; }
      const hidden = rest.filter(x => x.cls === 'warn').length;
      return [plain ? lineList(plain) : shown.length ? lineList(shown) : null,
        h('details', { class: 'more', open: open.has(l.id) ? '' : null, ontoggle: e => { if (e.target.open) open.add(l.id); else open.delete(l.id); } },
          h('summary', {}, hidden ? t('search.card.moreWarn', { n: rest.length, w: hidden }) : rest.length ? t('search.card.more', { n: rest.length }) : t('search.card.details')),
          rest.length ? lineList(rest) : null,
          sentenceBox(l),
          meters(l),
          coverageText(l) ? h('div', { class: 'muted' }, t('search.dataCoverage', { cov: coverageText(l) })) : null)];
    };
    // „Warum nicht Platz 1?“: nach Klick auf die Plakette einer Karte
    const whyL = lastView.whyId && lastView.ranked.find(x => x.id === lastView.whyId);
    const whyOrder = shortlist(lastView.ranked, lastView.disliked).map(x => x.id);
    const whyBox = whyL && X ? h('div', { class: 'item', role: 'status' }, h('b', {}, t('search.why.title', { title: cut(whyL.title || whyL.kind, 34) })),
      // ein ungeeigneter Treffer kann mehr Punkte haben als Platz 1: dann ist der Grund die Antwort, nicht der Punkteabstand
      h('ul', {}, (notRecommended(whyL) ? [notRecommended(whyL)] : X.whyNotFirst(whyL, whyOrder[0] && lastView.ranked.find(x => x.id === whyOrder[0]), { rank: whyOrder.indexOf(whyL.id) + 1 || null, of: whyOrder.length })).map(x => h('li', {}, SMC.warnText(x)))),
      h('button', { onclick: () => { lastView.whyId = null; renderSearch(); } }, t('search.close'))) : null;
    const insights = lastView.insights || [];
    const shifts = X ? X.shiftLinks(location.href) : [];
    const fsug = X ? X.filterSuggestion(location.href, lastView.ranked, ctx.people) : null;
    const trav = P.searchParams(location.href), holidays = X?.holidayNote(settings.state, trav.checkin, trav.checkout); // R7-581
    const planB = X ? X.planB(location.href, lastView.ranked, ctx) : null;
    let speaking = false; // Sprache der Ansage = Sprache des Panels
    const stopSpeak = () => { try { speechSynthesis.cancel(); speaking = false; } catch {} };
    // R7-605: Titel, Preis und Gründe; nur Stimmen auf dem Gerät (localService), damit kein Text an einen Sprachdienst geht
    const speakText = () => top.map((l, i) => t('search.speak.item', { rank: i + 1, title: l.title || l.kind, score: l.rank.score, price: l.rank.priceLine?.text || t('search.speak.noPrice'), why: (settings.plain ? [...l.rank.plain.good, ...l.rank.plain.bad] : noPrice(l, l.rank.why).slice(0, 2)).join('. ') })).join(' ');
    const speak = () => { try {
      const lang = I18n.locale().slice(0, 2), voices = speechSynthesis.getVoices();
      const voice = voices.find(v => v.localService && v.lang.startsWith(lang));
      if (!voice) { SMC.say(t('search.speak.noVoice')); flash = t('search.speak.noVoice'); renderSearch(); return; }
      const u = new SpeechSynthesisUtterance(speakText()); u.voice = voice; u.lang = voice.lang; u.onend = () => { speaking = false; }; speechSynthesis.cancel(); speaking = true; speechSynthesis.speak(u);
      if (flash === t('search.speak.noVoice')) { flash = ''; renderSearch(); }
    } catch {} };
    const morePage = X && (insights.length || shifts.length || fsug) ? h('details', { 'data-key': 'page' }, h('summary', { 'data-key': 'pagesum' }, t('search.more.summary', { c: insights.length })),
      h('ul', {}, insights.map(x => h('li', {}, SMC.warnText(x)))),
      shifts.length || fsug ? h('div', { class: 'muted' }, t('search.more.open'), ...shifts.flatMap(x => [h('a', { href: x.url, target: '_blank', rel: 'noopener' }, x.label), ' · ']), fsug ? h('a', { href: fsug.url, target: '_blank', rel: 'noopener' }, fsug.text) : null) : null,
      null) : null;
    const speakRow = typeof speechSynthesis !== 'undefined' && top.length ? h('div', { class: 'row' }, h('button', { 'data-key': 'speak', onclick: speak }, t('search.speak.start')), h('button', { 'data-key': 'speakstop', onclick: stopSpeak, 'aria-label': t('search.speak.stop.aria') }, t('search.speak.stop'))) : null;
    const inBudget = lastView.ranked.filter(l => l.rank.parts.price != null && l.rank.parts.price >= R.PRICE_OK).length;
    const tn = topCount();
    // IDEEN 703: alles in der Liste über Budget offen sagen; „nichts im Budget“ nur, wenn auch weiter unten nichts passt
    const otherInBudget = lastView.ranked.filter(l => !lastView.disliked.has(l.id) && l.rank.parts.price != null && l.rank.parts.price >= R.PRICE_OK).length;
    const overBudget = top.length && top.every(l => l.rank.budgetKnown && l.rank.parts.price != null && l.rank.parts.price < R.PRICE_OK)
      ? t(otherInBudget ? 'search.overBudget.top' : 'search.overBudget.page', { k: otherInBudget }) : null;
    const activeCount = quick.wishes.filter(k => R.WISHES[k] || R.REVIEW_WISHES[k] || XW[k]).length + af.length;
    // R6-64: Sammlung über mehrere Seiten → „dieser Seite“ wäre falsch
    panel('sm-search', pages > 1 ? t('search.title.pool', { n: tn, count, pages }) : trip && ctx.people > 1 ? t('search.title.group', { n: tn }) : ctx.people === 1 ? t('search.title.solo', { n: tn }) : (/^\/wishlists\//.test(location.pathname) ? t('search.title.wishlist', { n: tn }) : t('search.title.page', { n: tn })), [
      h('div', { class: 'muted' }, `${pages > 1 ? t('search.status.pages', { count, pages }) : t('search.status.page', { count })}${ctx.people ? ` · ${t('search.people', { n: ctx.people })}${lastView.delta ? t('search.status.adjusted') : ''}` : ''}${ctx.nights ? ` · ${t('search.nights', { n: ctx.nights })}` : ''}${ctx.budget && eb ? ` · ${t('search.budgetN', { v: `${Math.round(eb)}${ctx.budgetCurrency ? ' ' + ctx.budgetCurrency : ''}` })}${ctx.nights ? t('search.forNights', { n: ctx.nights }) : ''}` : ''}${shownAge}`),
      // R7-508: Preisrahmen der Seite im Kopf, damit nicht der erste gesehene Preis zum Maßstab wird
      lastView.anchor ? h('div', { class: 'muted sm-anchor' }, lastView.anchor.text) : null,
      // R7-505: ohne „Gesamtpreis“ fehlen die Gebühren; das gehört sichtbar in den Kopf, nicht in „Mehr zu dieser Seite“
      lastView.totalHint ? h('div', { class: 'warn sm-totalswitch', role: 'status' }, SMC.warnText(lastView.totalHint)) : null,
      // IDEEN 827: kaum etwas im Budget im Top-Viertel: gleich die Suche in Platz 2 anbieten
      planB ? h('div', { class: 'warn sm-planb', role: 'status' }, t('search.planb', { n: planB.fit, first: planB.first }), ' ', h('a', { href: planB.url, target: '_blank', rel: 'noopener' }, t('search.planb.link', { second: planB.second }))) : null,
      quick.wishes.includes('luxury') ? h('div', { class: 'muted' }, t('search.lux.found', { k: lastView.ranked.filter(l => l.rank.luxury?.state === true).length, count }) + (lastView.ranked.some(l => l.rank.luxury?.state === true) ? '' : t('search.lux.none'))) : null,
      // R6-17: ohne erkannten Luxus bewegt der Wunsch kaum etwas; das sagen, statt wirkungslos auszusehen
      quick.wishes.includes('luxury') && !lastView.ranked.some(l => l.rank.luxury?.state === true) ? h('div', { class: 'err muted lux-noeffect', role: 'note' }, t('search.lux.noEffect')) : null,
      X?.visitText(lastView.since) ? h('div', { class: 'muted', role: 'status' }, X.visitText(lastView.since), (lastView.since.cheaper || []).slice(0, 3).map(c => { const l = lastView.ranked.find(x => x.id === c.id); return l ? h('div', {}, '↓ ', cut(l.title || l.kind, 34), ` ${M(c.from, l)} → ${M(c.to, l)}`) : null; })) : null,
      lastView.booked?.length ? h('div', { class: 'err', role: 'status' }, h('b', {}, chip(t('search.booked.head'))), lastView.booked.map(b => b.title || t('search.place')).join(', '), t('search.booked.tail')) : null,
      holidays ? h('div', { class: 'muted sm-holidays' }, holidays) : null,
      lastView.homeMissing ? h('div', { class: 'muted', role: 'status' }, t('search.home.missing', { title: cut(lastView.homeMissing.title || t('search.place'), 40) }), ' ',
        h('a', { href: `${location.origin}/rooms/${lastView.homeMissing.id}`, target: '_blank', rel: 'noopener' }, t('search.home.open'))) : null,
      wishNote ? h('div', { class: 'muted sm-wishnote', role: 'status' }, t('search.wishesFromFinder')) : null,
      X?.assistance(quick.wishes) ? SMC.assistanceNote() : null,
      overBudget ? h('div', { class: 'err sm-overbudget', role: 'status' }, overBudget) : null,
      tripLine(),
      lastView.tripRejected ? h('div', { class: 'err muted', role: 'status' }, h('b', {}, t('search.tripMismatch.head')), ' ', t('search.tripMismatch.body', { city: cut(lastView.tripRejected.city || '?', 40) })) : null,
      lastView.friendNote ? h('div', { class: 'muted', role: 'status' }, lastView.friendNote, ' ', h('button', { 'data-sm': 'friendpool', onclick: () => dropFriendPool().catch(e => console.debug('StayMatch:', e)) }, t('search.friendPool.remove'))) : null,
      // R7-517: gemischte Gesamt-/Nachtpreise über die Seiten gehören sichtbar ins Panel, nicht in „Mehr zu dieser Seite“
      lastView.mixed ? h('div', { class: 'warn sm-mixed', role: 'status' }, SMC.warnText('⚠️ ' + lastView.mixed)) : null,
      lacking.length ? h('div', { class: 'err muted' }, SMC.warnText(t('search.lacking', { list: lacking.join(', ') }))) : null,
      budgetRow,
      trip?.budget ? null : budgetModeUi,
      ctx.pot ? h('div', { class: 'muted', role: 'status' }, ctx.pot.budget && !ctx.pot.applied ? t('search.pot.noRate', { budget: R.money(ctx.pot.budget, '€') }) : ctx.pot.budget
        ? t('search.pot.line', { budget: R.money(ctx.budget, ctx.budgetCurrency), rest: R.money(ctx.pot.rest, '€') }) + (ctx.pot.saved > 0 ? t('search.pot.saved', { saved: R.money(ctx.pot.saved, '€') }) : '')
        : t('search.pot.empty'), ctx.pot.unknown ? t('search.pot.unknown', { n: ctx.pot.unknown }) : '') : null,
      ctx.budgetFrom ? h('div', { class: 'muted' }, t('search.budget.converted', { from: R.money(ctx.budgetFrom.value, ctx.budgetFrom.currency), to: R.money(ctx.budget || ctx.budgetPerNight, ctx.budgetCurrency) })) : null,
      !trip?.budget && !quick.budgetNight && lastView.priceMax ? h('button', { onclick: () => setQuick({ budgetNight: lastView.priceMax, budgetMode: 'night', budgetTotal: null, budgetCurrency: pageCur }) }, t('search.budget.fromFilter', { v: `${lastView.priceMax}${pageCur ? ' ' + pageCur : ''}` })) : null,
      darkTip,
      grillTip,
      h('details', { open: filtersOpen ? '' : null, ontoggle: e => { filtersOpen = e.target.open; } },
        h('summary', {}, activeCount ? t('search.filtersBox.active', { k: activeCount }) : t('search.filtersBox')),
      h('div', { class: 'chips', role: 'group', 'aria-label': t('search.wishes.aria') }, Object.entries(R.WISHES).map(([k, w]) => h('button', {
        class: quick.wishes.includes(k) ? 'on' : '', 'aria-pressed': String(quick.wishes.includes(k)),
        onclick: () => setQuick({ wishes: quick.wishes.includes(k) ? quick.wishes.filter(x => x !== k) : [...quick.wishes, k] }),
        title: WISH_SRC(k),
      }, chip(w.label))), Object.entries(R.REVIEW_WISHES).map(([k, w]) => h('button', {
        class: quick.wishes.includes(k) ? 'on' : '', 'aria-pressed': String(quick.wishes.includes(k)),
        title: t('search.reviewWish.title'),
        onclick: () => setQuick({ wishes: quick.wishes.includes(k) ? quick.wishes.filter(x => x !== k) : [...quick.wishes, k] }),
      }, chip(`${{ quiet: '🤫', clean: '🧽', wifi: '📶', aircon: '🌬️', stairs: '🪜', bed: '🛌', asListed: '📸' }[k]} ${w[0]}`)))),
      moreWishes,
      quick.wishes.some(k => R.WISHES[k] || R.REVIEW_WISHES[k]) ? h('div', { role: 'group', 'aria-label': t('search.must.aria'), class: 'muted' }, t('search.must.label'),
        quick.wishes.filter(k => R.WISHES[k] || R.REVIEW_WISHES[k]).map(k => { const cb = h('input', { type: 'checkbox', checked: musts().includes(k) ? '' : null }); cb.onchange = () => setQuickLater({ must: cb.checked ? [...musts(), k] : musts().filter(x => x !== k) }); return h('label', { style: 'display:inline-block;margin-inline-start:8px' }, cb, ' ', wishName(k)); })) : null,
      h('div', { class: 'chips', role: 'group', 'aria-label': t('search.filters.aria') }, FILTER_KEYS.map(k => h('button', {
        class: filters[k] ? 'on' : '', 'aria-pressed': String(!!filters[k]),
        // R7: aria-disabled statt disabled: bleibt fokussierbar, die Erklärung ist per aria-describedby erreichbar
        ...(k === 'budget' && !budgetKnown ? { 'aria-disabled': 'true', 'aria-describedby': 'sm-budget-hint', title: t('search.filter.noBudget'), style: 'opacity:.5;cursor:not-allowed' } : k === 'budget' ? { title: t('search.filter.budgetTitle') } : {}),
        onclick: async () => { if (k === 'budget' && !budgetKnown) return; filters[k] = !filters[k]; if (cache) cache.stored.filters = filters; await chrome.storage.local.set({ filters }); lastView.saveLast?.(); applyBadges(); renderSearch(); },
      }, chip(filterLabel(k))))),
      // R6-11: „unbekannt“ getrennt wählbar, nur solange „nur Luxus“ an ist
      filters.lux ? (() => { const cb = h('input', { type: 'checkbox', checked: filters.luxUnknown ? '' : null }); cb.onchange = async () => { filters.luxUnknown = cb.checked; if (cache) cache.stored.filters = filters; await chrome.storage.local.set({ filters }); lastView.saveLast?.(); applyBadges(); renderSearch(); }; return h('label', { class: 'muted', style: 'display:block' }, cb, ' ', t('search.filter.luxUnknown')); })() : null,
      !budgetKnown ? h('div', { class: 'muted', id: 'sm-budget-hint' }, t('search.filter.noBudgetHint')) : null),
      // R7: Filter gelten für jede Suche: sichtbar machen und mit einem Klick zurücksetzen
      af.length ? h('div', { class: 'muted' }, t('search.filter.active', { list: af.map(k => filterLabel(k).replace(/^\S+\s/, '')).join(', ') }), h('button', { onclick: resetFilters }, t('search.filter.reset'))) : null,
      top.length ? h('div', { class: 'row' },
        h('button', { class: compareMode ? 'on' : '', 'aria-pressed': String(compareMode), title: 'Alt+Shift+V', 'aria-keyshortcuts': 'Alt+Shift+V', onclick: () => { compareMode = !compareMode; renderSearch(); } }, t('search.compare')),
        h('button', { title: 'Alt+Shift+K', 'aria-keyshortcuts': 'Alt+Shift+K', onclick: copyTop }, t('search.copyTop', { n: tn })),
        h('button', { 'data-key': 'sharelink', onclick: copyLink }, t('search.copyLink', { n: Math.min(SHORTLIST_MAX, shortlist(lastView.ranked, lastView.disliked).length) })),
        h('button', { onclick: printTop }, t('search.printTop', { n: tn })),
        h('button', { 'data-key': 'topn', class: tn === 5 ? 'on' : '', 'aria-pressed': String(tn === 5), onclick: () => SMC.saveSetting({ topN: tn === 5 ? undefined : 5 }).catch(() => {}) }, t(tn === 5 ? 'search.top.show3' : 'search.top.show5'))) : null,
      speakRow,
      top.length ? translatedCopy(top) : null,
      top.length && !compareMode ? altBox(top) : null,
      top.length && G ? h('div', { class: 'row' }, h('button', { 'data-key': 'game-price', onclick: playPrices }, t('search.game.price')),
        h('button', { 'data-key': 'game-duel', onclick: () => G.openDuel({ list: lastView.ranked, nights: lastView.ctx.nights, perNight: R.perNight, money: R.money, photo: gamePhoto, returnFocus: gameButton('game-duel'), base: R.WEIGHTS,
          apply: factors => setQuick({ weights: R.cleanTweak({ ...quick.weights, ...factors }) }).then(() => SMC.say(t('search.game.applied'))) }) }, t('search.game.duel'))) : null,
      flash ? h('div', { class: 'muted' }, flash) : null,
      AI?.notice(h),
      rejected ? h('div', { class: 'row', style: 'align-items:center' }, h('span', { class: 'muted' }, t('search.vote.rejected', { title: cut(rejected.title, 40) })),
        h('button', { 'data-undo': '1', onclick: () => undoReject().catch(e => console.debug('StayMatch:', e)) }, t('search.vote.undo'))) : null,
      whyBox,
      top.length && compareMode ? cmpPick : null,
      // R7-704: Kennenlernen beim ersten Panel, drei Hinweise nacheinander (Punkte, Chips, Merken), danach nie wieder
      !settings.onboarded ? h('div', { class: 'err muted', role: 'note' }, h('div', {}, h('b', {}, t('search.onboard.head', { n: onboardStep + 1, of: ONBOARD.length })), t(ONBOARD[onboardStep])),
        h('button', { 'data-key': 'onboard', onclick: nextHint }, t(onboardStep < ONBOARD.length - 1 ? 'search.onboard.next' : 'search.onboard.ok'))) : null,
      top.length && compareMode
        // scrollbar und per Tastatur fokussierbar: bei 150 % Textgröße läuft die Tabelle sonst aus dem Panel
        ? h('div', { class: 'cmp-scroll', role: 'region', tabindex: '0', 'aria-label': t('search.cmpTable.aria') }, h('table', {}, h('caption', { class: 'sr' }, t('search.cmpTable.caption')), h('thead', {}, h('tr', {}, h('th', { scope: 'col' }, h('span', { class: 'sr' }, t('search.cmpTable.feature'))), cmp.map((l, i) => h('th', { scope: 'col' }, h('a', { href: roomUrl(l.id), target: '_blank', rel: 'noopener', style: 'color:inherit' }, thumb(l), `${place(l)}${cut(l.title || l.kind, 28)}`), l.rank.unsuitable ? h('div', { class: 'warn' }, t('search.notRecommended.short')) : null, readAt(l.id))))),
          h('tbody', {}, R.compareRows(cmp, ctx).map(r => h('tr', {}, h('th', { scope: 'row' }, r.label), r.cells.map((c, i) => h('td', {}, r.best[i] ? h('strong', { title: t('search.cmp.best'), style: 'color:var(--good)' }, c) : c)))))))
        : null,
      top.length && compareMode && cmp.length >= 2 ? prosConsBox(cmp.slice(0, 2), ctx) : null,
      top.length && !compareMode ? top.map((l, i) => h('div', { class: 'item hotel' },
        gallery(h('div', { class: 'ph' },
          photo(l),
          h('span', { class: 'rank' }, `${i + 1}`),
          h('span', { class: 'score', style: `background:${SMC.scoreColor(l.rank.score)}`, role: 'img', 'aria-label': t('search.score.aria', { s: l.rank.score }), title: coverageText(l) ? t('search.scoreTitleCov', { cov: coverageText(l) }) : t('search.scoreTitle') }, l.rank.score),
          h('span', { class: 'level', style: `background:${SMC.scoreColor(l.rank.score)}` }, R.scoreWord(l.rank.score)), // R6-133: Wort unter der Zahl, damit die Farbe nicht allein trägt
          // R6-38: untere Reihe auf dem Foto: Luxus links, Superhost/Gäste-Favorit rechts; wird es eng, stehen sie übereinander
          h('div', { class: 'tags' },
            l.rank.luxury?.state === true ? h('span', { class: 'lux', title: l.rank.luxury.words.join(', ') }, t('search.lux.badge') + (l.rank.luxury.words[0] ? ' · ' + l.rank.luxury.words[0] : '')) : null,
            trustLabel(l) ? h('span', { class: 'trust', title: (l.badges || []).some(b => /favorit/i.test(b)) ? tip('favorite') : null }, trustLabel(l)) : null)), l),
        h('div', { class: 'meta' },
          h('a', { class: 'name', href: roomUrl(l.id), target: '_blank', rel: 'noopener', onclick: e => nameClick(e, l.id), ...(i < 3 ? { title: `Alt+Shift+${i + 1}`, 'aria-keyshortcuts': `Alt+Shift+${i + 1}` } : {}) }, l.title || l.kind),
          h('button', { 'aria-label': t('search.showOnPage.aria', { title: l.title || l.kind }), title: t('search.showOnPage.title'), onclick: () => showOnPage(l.id) }, '📍'),
          l.rating != null ? h('span', { class: 'stars', role: 'img', 'aria-label': starsLabel(l), title: tip('bayes') }, `★ ${I18n.dec(String(l.rating))}${l.reviewCount ? ` (${l.reviewCount})` : ''}`,
            ratingWord(l.rating) ? h('span', { class: 'word' }, ratingWord(l.rating)) : null) : null),
        h('div', { class: 'muted' }, [l.kind, l.locality].filter(Boolean).join(' · '), l.wishlisted === true ? t('search.wishlisted') : ''),
        notRecommended(l) ? h('div', { class: 'warn' }, h('b', {}, notRecommended(l))) : null,
        // R6-13: Hotel-Art (und Sterne aus dem Titel, keine geprüfte Klassifizierung)
        l.rank.hotel ? h('div', { class: 'muted hotel-class' }, `🏨 ${t(`search.hotel.${l.rank.hotel.type}`)}${l.rank.hotel.stars ? ` · ${t('search.hotel.stars', { n: l.rank.hotel.stars })}` : ''}`) : null,
        ...SMC.areaLines(l.rank.area),
        SMC.spotLine(l, l.rank.area),
        R.outsideAreas(l, ctx.areas) ? h('div', { class: 'muted outside-areas' }, t('search.outsideAreas')) : null,
        l.rank.visitWarnings.length ? h('div', { class: 'warn visit-flag' }, t('search.visitFlag', { n: l.rank.visitWarnings.length })) : null,
        h('div', { class: 'muted all-photos' }, allPhotosLink(l)),
        // R6-34 (main): großer Preis pro Nacht; R6-123: der Preistext der Wertung steht nur hier, nicht doppelt in der Liste
        priceBlock(l, ctx.nights),
        readAt(l.id),
        finalPriceLine(l),
        feeLine(l, ctx.nights),
        // R6-12: „unbekannt“ sagen statt schweigen, aber nur, wenn nach Luxus gefragt ist; über den 3 Zeilen, damit es nie im Aufklapper verschwindet
        (quick.wishes.includes('luxury') || filters.lux) && l.rank.luxury?.state === null ? h('div', { class: 'muted lux-unknown' }, t('search.lux.unknown')) : null,
        voteButtons(l),
        l.rank.priceLine?.warn ? h('div', { class: 'warn' }, SMC.sourceIcon(l.rank.src?.[l.rank.priceLine.text]), SMC.warnText('⚠️ ' + l.rank.priceLine.text)) : null,
        priceFixUi(l),
        cardLines(l, i),
        h('button', { 'data-sm': 'hide', 'aria-label': t('search.hide.aria', { title: l.title || l.kind }), onclick: () => setHidden([...lastView.hidden, l.id]).catch(e => console.debug('StayMatch:', e)) }, t('search.hide'))))
        : !top.length ? h('div', { class: 'muted' }, t('search.noMatch'), af.length || musts().length ? h('button', { onclick: () => resetAll().catch(e => console.debug('StayMatch:', e)) }, t('search.filter.reset')) : null) : null,
      lastView.hiddenCount ? h('div', { class: 'muted' }, t('search.hidden', { n: lastView.hiddenCount }), ' ', h('button', { 'data-sm': 'restore', onclick: () => setHidden([]).catch(e => console.debug('StayMatch:', e)) }, t('search.hidden.restore'))) : null,
      exclusionText() ? h('div', { class: 'muted' }, exclusionText()) : null,
      secondChance().length ? h('details', { 'data-key': 'second' }, h('summary', { 'data-key': 'secondsum' }, t('search.second.head', { n: secondChance().length })), h('div', { class: 'muted' }, t('search.second.hint')),
        secondChance().map(i => h('div', { class: 'row', style: 'align-items:center' },
          h('a', { href: `${location.origin}/rooms/${i.id}`, target: '_blank', rel: 'noopener', style: 'color:inherit;flex:1' }, cut(i.title || t('search.place'), 40)),
          h('button', { 'aria-label': t('search.second.aria', { title: i.title || t('search.place') }), onclick: async () => { await SMC.saveListing(i.id, { vote: 0, voteAt: Date.now() }); lastSig = ''; handleSearch().catch(e => console.debug('StayMatch:', e)); } }, t('search.second.back'))))) : null,
      morePage,
      pages > 1 ? h('div', { class: 'row' }, h('button', { onclick: async () => { await (await poolArea()).remove('pool'); lastSig = ''; lastView = null; cache = null; SMC.route?.(); } }, t('search.clearPool'))) : null,
      // R7-701: Glossar; aufklappbar, damit es auch ohne Maus erreichbar ist
      h('details', { 'data-key': 'glossary' }, h('summary', { 'data-key': 'glossarysum' }, t('search.glossary')),
        h('dl', { class: 'glossary' }, GL.keys.map(k => { const e = GL.entry(k, I18n.lang()); return [h('dt', {}, h('b', {}, e.term)), h('dd', {}, e.text)]; }))),
      // R7 E: Kennenlernen beim ersten Panel, danach nie wieder
      !settings.onboarded ? h('div', { class: 'err muted', role: 'note' }, h('b', {}, t('search.onboard.head')), t('search.onboard.text'),
        h('button', { onclick: async () => { const { settings: st = {} } = await chrome.storage.local.get('settings'); await chrome.storage.local.set({ settings: { ...st, onboarded: true } }); } }, t('search.onboard.ok'))) : null,
      lastView.help ? h('div', { class: 'muted' }, h('div', {}, t('search.paging')), h('div', {}, t('search.keys')),
        h('button', { onclick: async () => { lastView.help = false; renderSearch(); await chrome.storage.local.set({ hints: { off: true } }); } }, t('search.help.ok'))) : null,
      !trip ? h('div', { class: 'muted' }, t('search.tip.a'), h('a', { href: window.StayMatchCore.APP_URL, target: '_blank', rel: 'noopener' }, t('search.tip.b')), t('search.tip.c')) : null,
    ], { minimized, wide: compareMode, mini: top[0] ? t('search.mini', { score: top[0].rank.score }) + (top[0].rank.ppn?.person ? ` · ${t('search.mini.pp', { p: M(top[0].rank.ppn.person, top[0]) })}` : '') : t('search.announce.none'), announce: (wishNote ? t('search.wishesFromFinder') + ' ' : '') + (top[0] ? t('search.announce', { title: cut(top[0].title || top[0].kind, 60), count }) + (budgetKnown ? t('search.announce.budget', { k: inBudget }) : '') + t('search.announce.best', { score: top[0].rank.score }) : t('search.announce.none')) }); // R7: Ansage für Screenreader
    // Tastatur: nach dem Neuaufbau nicht an den Seitenanfang zurückfallen
    if (focusAfter) { SMC.rootOf('sm-search')?.querySelector(`[data-sm="${focusAfter}"]`)?.focus({ preventScroll: true }); focusAfter = ''; }
  }

  // R6-81: „★ 4,9 (123)“ würde als „Schwarzer Stern …“ gelesen
  const starsLabel = l => [t('search.stars.aria', { r: I18n.dec(String(l.rating)) }), l.reviewCount ? t('search.stars.reviews', { n: l.reviewCount }) : ''].filter(Boolean).join(', ');

  // Punkte direkt an den Karten (abschaltbar im Popup). Markiert, damit der MutationObserver sie ignoriert.
  // Klick auf den Namen: steht die Karte auf dieser Seite, dorthin scrollen statt einen Tab zu öffnen.
  // Mit Strg, Cmd oder Umschalt, und für Unterkünfte von anderen Seiten, bleibt es beim neuen Tab.
  function nameClick(e, id) {
    if (!e.ctrlKey && !e.metaKey && !e.shiftKey && !e.altKey && showOnPage(id)) e.preventDefault();
  }
  // Klick im Panel: zur Karte auf der Airbnb-Seite scrollen (kurz blinken, ohne Bewegung bei „weniger Bewegung“)
  function showOnPage(id) {
    for (const card of P.cardNodes(document)) {
      if (card.querySelector(P.ROOM_LINKS)?.getAttribute('href')?.match(P.ROOM_RE)?.[1] !== id) continue;
      const calm = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
      card.scrollIntoView?.({ block: 'center', behavior: calm ? 'auto' : 'smooth' });
      card.style.boxShadow = '0 0 0 6px rgba(91,71,214,.45)'; setTimeout(() => { card.style.boxShadow = ''; }, 1600);
      return true;
    }
    return false;
  }
  // R6-67: links unten am Foto, nicht auf Herz und „Gäste-Favorit“ (oben). Ohne messbares Foto unter deren Zeile.
  function placeBadge(card, b) {
    const img = card.querySelector('img'), r = img?.getBoundingClientRect();
    if (img && !img.complete) img.addEventListener('load', () => { if (b.isConnected) placeBadge(card, b); }, { once: true });
    const measured = r && r.height > 0;
    b.style.top = measured ? `${Math.round(r.bottom - card.getBoundingClientRect().top - 12)}px` : '48px';
    b.style.transform = measured ? 'translateY(-100%)' : '';
  }
  // Begründung an der Karte: geschlossener Shadow Root (Airbnbs Skripte lesen ihn nicht), Namen der Mitreisenden trotzdem draußen
  const whyBoxes = new WeakMap();
  T.whyRoot = host => whyBoxes.get(host); // nur für Tests
  const removeWhy = card => card.querySelector('[data-staymatch-why]')?.remove();
  const publicReason = privateNames => x => !privateNames.some(n => x.includes(n) || /mag das|mögen das|likes this|like this/.test(x));
  const WHY_CSS = `:host { all: initial; }
    .why { max-height: 100%; overflow: auto; box-sizing: border-box; padding: 8px 10px; border-radius: 10px; font: 12px/1.4 system-ui, sans-serif; overflow-wrap: anywhere; --bg: #fff; --fg: #1d1d1f; --line: #e4e2dc; --warn: #9a5b00; --accent: #5b47d6; background: var(--bg); color: var(--fg); border: 1px solid var(--line); box-shadow: 0 6px 20px rgba(0,0,0,.3); }
    @media (prefers-color-scheme: dark) { .why:not(.light) { --bg: #1e1e22; --fg: #f2f2f4; --line: #34343a; --warn: #e0a040; --accent: #9d8cff; } }
    .why.dark { --bg: #1e1e22; --fg: #f2f2f4; --line: #34343a; --warn: #e0a040; --accent: #9d8cff; }
    .acts { position: sticky; bottom: -8px; margin: 0 -10px -8px; padding: 4px 10px 8px; background: var(--bg); display: flex; flex-wrap: wrap; gap: 6px; }
    ul { margin: 4px 0 6px; padding-inline-start: 16px; } li.warn { color: var(--warn); }
    button { font: inherit; color: inherit; background: none; border: 1px solid var(--line); border-radius: 8px; padding: 3px 8px; cursor: pointer; }
    button:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }`;
  function showWhy(card, badge, l, privateNames) {
    let host = card.querySelector('[data-staymatch-why]');
    if (!host || !whyBoxes.has(host)) {
      host?.remove();
      host = h('div', { 'data-staymatch-why': '1', 'data-staymatch': '1' });
      whyBoxes.set(host, host.attachShadow({ mode: 'closed' }));
      // Klicks und Tasten in der Begründung gehen nicht an den Link der Karte
      for (const type of ['click', 'keydown', 'pointerdown', 'mousedown']) host.addEventListener(type, e => { e.stopPropagation(); if (type === 'click') e.preventDefault(); });
      badge.after(host);
    }
    // Oberkante frei lassen (Herz-Knopf); die Plakette bleibt darunter erreichbar
    const h0 = card.getBoundingClientRect().height, top = parseFloat(badge.style.top) || 48;
    host.style.cssText = `position:absolute;inset-inline:8px;top:8px;z-index:4;height:${Math.max(120, h0 ? top - 36 : 220)}px;display:flex;flex-direction:column;justify-content:flex-end;pointer-events:none`;
    const root = whyBoxes.get(host), safe = publicReason(privateNames);
    const close = () => { lastView.openBadge = null; applyBadges(); badge.focus?.(); };
    const reasons = l.rank.why.filter(safe), warns = l.rank.warn.filter(safe);
    const box = h('div', { class: 'why' + themeClass(), role: 'group', 'aria-label': t('search.badge.why', { title: cut(l.title || l.kind, 40) }), style: 'pointer-events:auto' },
      h('b', {}, t('search.badge.why', { title: cut(l.title || l.kind, 40) })),
      reasons.length || warns.length ? h('ul', {}, reasons.map(x => h('li', {}, x)), warns.map(x => h('li', { class: 'warn' }, SMC.warnText('⚠️ ' + x)))) : h('div', {}, t('search.badge.noReason')),
      h('div', { class: 'acts' }, h('button', { 'data-why': 'panel', onclick: () => { lastView.openBadge = null; lastView.whyId = l.id; const panelBox = SMC.rootOf('sm-search')?.querySelector('.box'); if (panelBox) SMC.setMin(panelBox, 'sm-search', false); renderSearch(); applyBadges(); } }, t('search.badge.compare')),
      h('button', { 'data-why': 'close', onclick: close }, t('search.close'))));
    box.onkeydown = e => { if (e.key === 'Escape') { e.preventDefault(); close(); } };
    const had = root.activeElement?.getAttribute('data-why');
    root.replaceChildren(h('style', {}, WHY_CSS), box);
    if (had) root.querySelector(`[data-why="${had}"]`)?.focus({ preventScroll: true });
  }

  // Ausgrauen ohne die Plakette: Deckkraft an der ganzen Karte nähme ihr den Kontrast. Zurückgesetzt wird nur, was wir selbst gesetzt haben.
  function dimCard(card, badge, opacity) {
    for (const el of card.children) {
      if (el === badge) continue;
      if (opacity) { el.style.opacity = opacity; el.dataset.smDim = '1'; }
      else if (el.dataset.smDim) { el.style.opacity = ''; delete el.dataset.smDim; }
    }
  }
  let resizeFrame = 0;
  const onResize = () => { if (!SMC.alive()) return; cancelAnimationFrame(resizeFrame); resizeFrame = requestAnimationFrame(applyBadges); };
  window.addEventListener('resize', onResize);
  // Alles zurücknehmen, was die Wertung an den Karten verändert hat
  function clearCards() {
    for (const card of P.cardNodes(document)) {
      const b = card.querySelector('[data-staymatch-badge]');
      dimCard(card, b, ''); b?.remove();
      removeWhy(card);
      card.style.outline = '';
      for (const img of card.querySelectorAll('img')) img.style.visibility = '';
      const item = listItem(card);
      if (item.dataset.smHidden) { item.style.display = ''; delete item.dataset.smHidden; }
      if (item.dataset.smSorted) { item.style.order = ''; delete item.dataset.smSorted; }
    }
  }
  function renderBooked() {
    const old = SMC.rootOf('sm-search')?.querySelector('.box');
    const trips = lastView.booked.map(i => {
      const b = i.booked, cancel = b.cancel ? (b.cancel === 'ja' ? t('search.booked.free') : t('search.booked.freeUntil', { d: b.cancel })) : t('search.booked.notFree');
      return h('div', { class: 'item' }, h('b', {}, i.title || t('search.place')),
        h('div', {}, `${b.checkin}${b.checkout ? t('room.booked.to') + b.checkout : ''}${b.total ? ` · ${R.money(b.total, b.currency)}` : ''}`),
        h('div', { class: 'muted' }, cancel),
        h('a', { href: roomUrl(i.id), target: '_blank', rel: 'noopener', style: 'color:inherit;text-decoration:underline' }, t('search.booked.open')));
    });
    panel('sm-search', t('search.booked.title'), [
      h('div', { class: 'err', role: 'status' }, h('b', {}, t('search.booked.head')), lastView.booked.map(b => b.title || t('search.place')).join(', '), t('search.booked.tail')),
      ...trips,
      h('button', { 'data-key': 'anyway', onclick: () => { searchAnywayKey = lastView.deltaKey; lastView.saveLast?.(); applyBadges(); renderSearch(); } }, t('search.booked.anyway')),
    ], { minimized: old ? old.classList.contains('min') : lastView.min });
  }
  function applyBadges() {
    if (!lastView) return;
    if (stopped()) { clearCards(); return; }
    const byId = new Map(lastView.ranked.map(l => [l.id, l]));
    const topIds = new Set(currentTop().map(l => l.id)), seenIds = lastView.seenIds || new Set();
    const tr = lastView.trip || {};
    const privateNames = [...(tr.people || []).map(p => p?.name), ...(tr.areas || []).map(a => a?.minName)].filter(n => typeof n === 'string' && n.trim().length >= 2).map(n => n.trim());
    const off = !!settings.overlayOff; // Nr. 197
    for (const card of P.cardNodes(document)) {
      const id = card.querySelector(P.ROOM_LINKS)?.getAttribute('href')?.match(P.ROOM_RE)?.[1];
      const l = id && byId.get(id);
      let b = card.querySelector('[data-staymatch-badge]');
      if (off || !l || !settings.showBadges) { b?.remove(); removeWhy(card); dimCard(card, b, ''); card.style.outline = ''; continue; } // R7: Abdunkeln auch ohne Wertung zurücksetzen
      if (!b) {
        b = h('div', { 'data-staymatch-badge': '1', 'data-staymatch': '1' });
        if (getComputedStyle(card).position === 'static') card.style.position = 'relative';
        card.appendChild(b);
      }
      const s = l.rank.score, unfit = R.unfitShort(l);
      b.dataset.level = R.scoreLevel(s); // Aussehen: badge.css
      b.toggleAttribute('data-static', !!settings.scoreOnly);
      b.classList.toggle('readable', !!SMC.readableClass()); // R7-607: lesbare Schrift auch an der Plakette
      // R7-606: Textgröße aus den Einstellungen; inline nur, wenn größer als in badge.css
      if (SMC.scale() > 1) b.style.setProperty('font-size', `${12 * SMC.scale()}px`, 'important'); else b.style.removeProperty('font-size');
      placeBadge(card, b);
      // Klick klappt die Begründung direkt an der Karte auf, der zweite Klick wieder zu
      if (!settings.scoreOnly) b.onclick = e => { e.preventDefault(); e.stopPropagation(); lastView.openBadge = lastView.openBadge === l.id ? null : l.id; applyBadges(); };
      const pp = l.rank.ppn?.person;
      const rank = [...topIds].indexOf(l.id);
      // R7 E: Screenshot-Modus: nur die Punkte, ohne Preis und ohne Tooltip
      const seen = seenIds.has(l.id) && !settings.scoreOnly;
      // R6-68: kurz nur der Wert, damit wenig Foto verdeckt ist; die lange Form beim Überfahren oder mit Tastaturfokus
      const place = rank >= 0 && rank < 3 && !settings.scoreOnly ? `#${rank + 1} ` : ''; // Top 3 tragen ihre Rangnummer
      // IDEEN 539: Kurzgrund sichtbar in der Plakette, der Tooltip fehlt auf Touch-Geräten
      const why = !settings.scoreOnly && unfit ? ` · ${unfit}` : '';
      const short = `${place}${s}${seen ? ' 👁' : ''}${why}`;
      const full = settings.scoreOnly ? short : `${place}StayMatch ${s}${why}${pp ? ` · ${t('search.perPerson', { p: R.money(pp, l.currency) })}` : ''}${seen ? t('search.badge.seen') : ''}`;
      // R7-97: Airbnbs Skripte lesen title und aria-label: nur Passt-Wert und Preis. Gründe und Warnungen (Namen, Budget,
      // Wünsche) stehen allein im geschlossenen Panel, ein Klick auf die Plakette öffnet sie.
      const c = l.rank.coverage, parts = c && c.have < c.of ? t('search.badge.parts', { have: c.have, of: c.of }) : '';
      b.title = settings.scoreOnly ? '' : [t('search.badge.aria', { s }), pp ? t('search.perPerson', { p: R.money(pp, l.currency) }) : '', parts, t('search.badge.click')].filter(Boolean).join(' · ');
      // R5-129: ohne Maus erreichbar; Enter/Leertaste öffnet die Begründung im Panel (title gibt es nur beim Überfahren)
      if (settings.scoreOnly) { for (const n of ['role', 'tabindex', 'aria-label']) b.removeAttribute(n); b.onclick = b.onkeydown = null; }
      else {
        b.setAttribute('role', 'button'); b.setAttribute('tabindex', '0');
        b.onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') b.onclick(e); };
      }
      // Top-3 hervorgehoben, „schon angesehen“ (du hast die Unterkunftsseite geöffnet) als Zusatz an der Plakette
      card.style.outline = rank >= 0 && !settings.scoreOnly ? '3px solid #5b47d6' : '';
      card.style.outlineOffset = rank >= 0 ? '-3px' : '';
      if (rank >= 0) b.dataset.top = String(rank + 1); else delete b.dataset.top;
      // R5-171: Änderungen seit dem letzten Besuch dieser Suche (nur lokaler Vergleich), als zweite Zeile
      const cheaper = lastView.since?.cheaper.find(c => c.id === l.id);
      const news = settings.scoreOnly ? '' : lastView.since?.fresh.includes(l.id) ? t('search.badge.fresh') : cheaper ? t('search.badge.cheaper', { p: R.money(cheaper.from, l.currency) }) : '';
      b.toggleAttribute('data-news', !!news);
      // Tastatur: Fokus zeigt die lange Form, Enter/Leertaste öffnet die Begründung im Panel
      const show = () => { b.textContent = (b.matches(':focus') || b.dataset.hover ? full : short) + (news ? `\n${news}` : ''); };
      if (settings.scoreOnly) { b.removeAttribute('tabindex'); delete b.dataset.hover; b.onmouseenter = b.onmouseleave = b.onfocus = b.onblur = b.onkeydown = b.onclick = null; }
      else {
        b.setAttribute('tabindex', '0');
        b.onmouseenter = () => { b.dataset.hover = '1'; show(); };
        b.onmouseleave = () => { delete b.dataset.hover; show(); };
        b.onfocus = b.onblur = show;
        b.onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') b.onclick(e); };
      }
      show();
      const expanded = !settings.scoreOnly && lastView.openBadge === l.id;
      if (settings.scoreOnly) { removeWhy(card); b.removeAttribute('aria-expanded'); }
      else { b.setAttribute('aria-expanded', String(expanded)); if (expanded) showWhy(card, b, l, privateNames); else removeWhy(card); }
      // R6-69: Rolle und Name, sonst liest der Screenreader nur eine Zahl ohne Zusammenhang (anklickbar: button, sonst note)
      b.setAttribute('role', settings.scoreOnly ? 'note' : 'button');
      b.setAttribute('aria-label', [place ? t('search.badge.rank', { n: rank + 1 }) : '', t('search.badge.aria', { s }), ...(settings.scoreOnly ? [] : [R.scoreWord(s), unfit, pp ? t('search.perPerson', { p: R.money(pp, l.currency) }) : '', seen ? t('search.badge.seen').replace(/^[\s·👁]+/u, '') : '', news, parts, t('search.badge.click')])].filter(Boolean).join('. '));
      dimCard(card, b, l.rank.disliked ? '0.45' : unfit || !passes(l) ? '0.35' : '');
    }
    arrangeCards(byId);
    reportGood(countGood(byId));
    // R7 E: Blindverkostung: Fotos aller Karten ausblenden (rückgängig, wenn abgeschaltet)
    for (const img of P.cardNodes(document).flatMap(c => [...c.querySelectorAll('img')])) img.style.visibility = settings.blind && !off ? 'hidden' : '';
  }
  // Zahl am Toolbar-Symbol: gute Treffer unter den Karten dieser Seite (grüne Wertung, passend, nicht ausgefiltert).
  // Der Service Worker setzt sie nur für diesen Tab; null nimmt sie wieder weg.
  let sentGood = null;
  function reportGood(n) {
    const sig = n == null ? null : `${n}|${settings.badge !== false}`;
    if (sig === sentGood) return;
    sentGood = sig;
    try { chrome.runtime.sendMessage({ type: 'sm-good', n })?.catch?.(() => {}); } catch {}
  }
  function countGood(byId) {
    const ids = new Set(P.cardNodes(document).map(c => c.querySelector(P.ROOM_LINKS)?.getAttribute('href')?.match(P.ROOM_RE)?.[1]));
    return [...ids].filter(id => { const l = byId.get(id); return l && R.scoreLevel(l.rank.score) === 'good' && !l.rank.unsuitable && !l.rank.disliked && passes(l); }).length;
  }
  // R5-169: Treffer in Airbnbs Raster nach Passt-Wert sortieren (nur CSS order, das DOM bleibt) und Unpassende ausblenden.
  // Listenelement = Kind des ersten Vorfahren, der mehrere Karten enthält.
  function listItem(card) {
    for (let el = card; el.parentElement && el !== document.body; el = el.parentElement)
      if (P.cardNodes(el.parentElement).length > 1) return el;
    return card;
  }
  function arrangeCards(byId) {
    const place = new Map(lastView.ranked.map((l, i) => [l.id, i]));
    for (const card of P.cardNodes(document)) {
      const id = card.querySelector(P.ROOM_LINKS)?.getAttribute('href')?.match(P.ROOM_RE)?.[1];
      const l = id && byId.get(id), item = listItem(card);
      const hide = !!(!settings.overlayOff && settings.hideUnfit && l && (l.rank.disliked || !passes(l)));
      // nur zurücknehmen, was wir selbst gesetzt haben
      if (hide) { item.style.display = 'none'; item.dataset.smHidden = '1'; }
      else if (item.dataset.smHidden) { item.style.display = ''; delete item.dataset.smHidden; }
      if (!settings.overlayOff && settings.sortCards && l) {
        const unfit = l.rank.disliked || !passes(l) ? lastView.ranked.length : 0;
        item.style.order = String(place.get(id) + unfit - 2 * lastView.ranked.length); // negativ: vor allem, was keine Wertung hat
        item.dataset.smSorted = '1';
      } else if (item.dataset.smSorted) { item.style.order = ''; delete item.dataset.smSorted; }
    }
  }
  SMC.settingsListeners.push(() => {
    if (cache && lastView && (settings.aiPoints === true) !== lastView.ctx.aiPoints) rescore(); // R7-696: Schalter ändert Punkte
    applyBadges(); if (lastView && SMC.rootOf("sm-search")) renderSearch();
  });
  // R7: nach ✕ (Panel weg) bauen die Tasten es nicht wieder auf
  const open = () => !P.ROOM_RE.test(location.pathname) && lastView && !stopped() && !!SMC.rootOf('sm-search');
  keys.KeyV = () => { if (open()) { compareMode = !compareMode; renderSearch(); SMC.say(compareMode ? t('search.say.compareOn') : t('search.say.compareOff')); } };
  keys.KeyK = () => { if (open()) copyTop().catch(() => {}); };
  // IDEEN 416: Alt+Shift+J springt in die Top-Liste (K ist schon „kopieren“). Solange der Fokus auf einer Karte liegt,
  // blättern J/K und bewerten L/D ohne Zusatztasten; außerhalb der Liste gehören diese Tasten weiter Airbnb.
  const topCards = () => [...(SMC.rootOf('sm-search')?.querySelectorAll('.item.hotel') || [])];
  const focusedCard = () => { const el = SMC.rootOf('sm-search')?.activeElement; return el ? topCards().findIndex(c => c.contains(el)) : -1; };
  function focusCard(i) {
    const cards = topCards(), card = cards[Math.max(0, Math.min(i, cards.length - 1))];
    if (!card) return;
    card.querySelector('a.name')?.focus({ preventScroll: true });
    card.scrollIntoView?.({ block: 'nearest' });
  }
  keys.KeyJ = () => { if (!open() || compareMode) return; const box = SMC.rootOf('sm-search').querySelector('.box'); if (box.classList.contains('min')) SMC.setMin(box, 'sm-search', false); focusCard(focusedCard() + 1); };
  function onListKey(e) {
    if (e.altKey || e.shiftKey || e.ctrlKey || e.metaKey || e.repeat || !['KeyJ', 'KeyK', 'KeyL', 'KeyD'].includes(e.code)) return;
    if (!SMC.alive() || !open() || compareMode) return;
    const i = focusedCard(), field = SMC.rootOf('sm-search')?.activeElement;
    if (i < 0 || /^(INPUT|TEXTAREA|SELECT)$/.test(field.tagName)) return;
    e.preventDefault(); e.stopPropagation();
    if (e.code === 'KeyJ' || e.code === 'KeyK') return focusCard(i + (e.code === 'KeyJ' ? 1 : -1));
    const l = currentTop()[i], value = e.code === 'KeyL' ? 1 : -1;
    // nach 👎 verschwindet die Karte: weiter auf der, die an ihre Stelle rückt
    if (l) voteFromPanel(l, value).then(() => { if (value === -1) focusCard(i); }).catch(err => console.debug('StayMatch:', err));
  }
  document.addEventListener('keydown', onListKey, true);
  SMC.onStop(() => document.removeEventListener('keydown', onListKey, true));
  // R6-54: Alt+Shift+1/2/3 öffnet Platz 1 bis 3 in einem neuen Tab
  for (const i of [0, 1, 2]) keys['Digit' + (i + 1)] = () => {
    const l = open() ? currentTop()[i] : null;
    if (!l) return;
    window.open(roomUrl(l.id), SMC.linkTarget(roomUrl(l.id)), 'noopener');
    SMC.say(t('search.say.opened', { n: i + 1, title: l.title || l.kind || t('search.place') }));
  };
  // R6-43: Änderungen aus anderen Tabs und dem Popup in den gelesenen Stand übernehmen
  chrome.storage.onChanged?.addListener(changes => {
    if (!cache) return;
    // Topf, Stammwohnung und gestrichene Schlüsse ändern die Wertung: nach dem Übernehmen neu rechnen
    const again = ['pot', 'home', 'tasteOff'].some(k => k in changes);
    if (again) queueMicrotask(() => { if (cache) rescore(); });
    for (const [k, c] of Object.entries(changes)) {
      if (k.startsWith('l:')) {
        const id = k.slice(2), rest = cache.items.filter(i => i.id !== id);
        cache.items = c.newValue ? [...rest, SMC.migrateListing(c.newValue)] : rest;
        // R7-563: in einem anderen Tab gebucht oder zurückgenommen
        if (!c.newValue?.booked !== !c.oldValue?.booked) rescore();
      } else if (['filters', 'quick', 'friendLikes', 'friendPool', 'tasteIgnore', 'partnerTaste', 'pot', 'home', 'tasteOff', 'min:sm-search', 'myWarnWords', 'tripIgnored'].includes(k)) { cache.stored[k] = c.newValue; if (k === 'tripIgnored') rescore(); }
    }
    // R7-556: die Datei wird im Options-Tab eingelesen; die offene Suchseite rechnet gleich neu
    if (changes.friendPool && open()) rescore();
  });
  // R7: abgelaufene Sammlung (älter als 2 h) beim Start löschen, statt sie dauerhaft liegen zu lassen
  // R7-79: eine noch auf der Platte liegende Sammlung (ältere Version) wird dabei entfernt
  poolArea().then(async area => {
    if (area !== chrome.storage.local) await chrome.storage.local.remove('pool');
    const r = await area.get('pool');
    if (r.pool && !(Date.now() - r.pool.at < POOL.TTL)) await area.remove('pool');
  }).catch(() => {});

  // R6-63: Tab wieder sichtbar → neu auswerten, was die Seite inzwischen zeigt, und das Alter des Stands aktualisieren
  async function onVisible() {
    if (document.visibilityState !== 'visible' || !open()) return;
    if (Date.now() - dataAt >= POOL.TTL) lastSig = ''; // Sammlung abgelaufen: alles neu rechnen
    await handleSearch();
    const typing = /^(INPUT|TEXTAREA|SELECT)$/.test(SMC.rootOf('sm-search')?.activeElement?.tagName || '');
    if (open() && !typing && ageText() !== shownAge) renderSearch();
  }
  const onVisibility = () => { if (SMC.alive()) onVisible().catch(e => console.debug('StayMatch:', e)); };
  document.addEventListener('visibilitychange', onVisibility);
  SMC.onStop(() => {
    window.removeEventListener('resize', onResize);
    document.removeEventListener('visibilitychange', onVisibility);
    for (const b of document.querySelectorAll('[data-staymatch-badge]')) { dimCard(b.parentElement, b, ''); b.remove(); } // Klick darauf liefe ins Leere
  });

  // R6-44: nach ✕ aus dem gelesenen Stand wieder aufbauen, aufgeklappt
  function show() {
    if (!lastView || !SMC.isList(location.pathname)) return false;
    setMin(false); chrome.storage.local.set({ 'min:sm-search': false });
    renderSearch();
    return true;
  }
  const setMin = min => { if (lastView) lastView.min = min; if (cache) cache.stored['min:sm-search'] = min; };
  window.StayMatchContent.search = { scoreRoom, remember, setMin, show, handle: handleSearch, checkEmpty, reset() { reportGood(null); runNo++; SMC.rootOf('sm-search')?.querySelector('.box')?.setAttribute('data-stale', ''); lastSig = ''; lastView = null; cache = null; rejected = null; } };
})();
