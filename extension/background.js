// StayMatch – kleiner Service Worker: (1) Zahl am Toolbar-Symbol, (2) Erinnerung vor Ablauf der kostenlosen Stornierung (Opt-in).
// Lokal, keine Anfragen (der Opt-in-Abgleich der Einstellungen läuft über Chrome selbst, sync.js). Benachrichtigungen nur mit der optionalen Berechtigung „notifications“, die du in den Optionen erteilst.
// Chrome/Edge/Safari: Service Worker lädt selbst nach. Firefox: kein Service Worker, die Dateien stehen in background.scripts (scripts/build-firefox.sh).
if (typeof importScripts === 'function') importScripts('core.js', 'i18n.js', 'strings.js', 'rank.js', 'badge.js', 'reminders.js', 'retention.js', 'sync.js');
const I18n = self.StayMatchI18n;
async function refresh() {
  try {
    let st = await chrome.storage.local.get(['lastSearch', 'settings']);
    if (st.settings?.badgeCount === 'likes') st = await chrome.storage.local.get(null); // braucht Reise und alle Unterkünfte
    I18n.setLang(st.settings?.lang); // Sprache aus den Optionen, sonst Browsersprache
    const b = self.StayMatchBadge.badgeState(st);
    await chrome.action.setBadgeText({ text: b.text });
    await chrome.action.setBadgeBackgroundColor({ color: '#5b47d6' });
    await chrome.action.setTitle({ title: b.title });
  } catch {}
}
// Gute Treffer auf der gerade offenen Suchseite, nur für deren Tab. null (Seite verlassen) oder abgeschaltet: zurück zur allgemeinen Zahl.
async function showGood(tabId, n) {
  try {
    const st = await chrome.storage.local.get(['lastSearch', 'settings']);
    I18n.setLang(st.settings?.lang);
    const on = st.settings?.badge !== false && Number.isInteger(n) && n >= 0;
    await chrome.action.setBadgeText({ tabId, text: on ? String(Math.min(n, 99)) : null });
    await chrome.action.setTitle({ tabId, title: on ? I18n.t('bg.good', { n }) : self.StayMatchBadge.badgeState(st).title });
  } catch {}
}
// R5-16: Verlauf nach der gewählten Frist löschen (nur wenn in den Optionen eingeschaltet)
async function pruneHistory() {
  try {
    const all = await chrome.storage.local.get(null);
    const keys = self.StayMatchRetention.expiredKeys(all, all.settings?.retentionMonths);
    if (keys.length) await chrome.storage.local.remove(keys);
  } catch {}
}
// R6-135: gespeicherte Bewertungstexte (bis 30 × 600 Zeichen je Unterkunft) durch die Dubletten-Zählung ersetzen
async function slimReviews() {
  try {
    const all = await chrome.storage.local.get(null), out = {};
    for (const [k, v] of Object.entries(all)) {
      if (!k.startsWith('l:') || !v?.reviewTexts) continue;
      const { reviewTexts, ...rest } = v;
      out[k] = Array.isArray(reviewTexts) && reviewTexts.length ? { ...rest, reviewDup: self.StayMatchRank.reviewDupStats(reviewTexts) } : rest;
    }
    if (Object.keys(out).length) await chrome.storage.local.set(out);
  } catch {}
}
// R7-80: Umzug vom alten Format (v0.1: ein großes Objekt „listings“) beim Update, nicht erst beim Öffnen des Popups.
// Schon vorhandene l:-Einträge sind neuer und gewinnen Feld für Feld. Scheitert das Schreiben, bleibt „listings“ liegen.
async function migrateOldListings() {
  try {
    const { listings } = await chrome.storage.local.get('listings');
    if (!listings) return;
    const have = await chrome.storage.local.get(Object.keys(listings).map(id => 'l:' + id));
    const moved = Object.fromEntries(Object.entries(listings).map(([id, v]) => ['l:' + id, { ...v, ...have['l:' + id], id }]));
    await chrome.storage.local.set(moved);
    await chrome.storage.local.remove('listings');
  } catch {}
}
// Wecker abgleichen: Storno-Frist (nur wenn die Erinnerung eingeschaltet ist) und „morgen nochmal ansehen“ (je Klick)
async function syncAlarms() {
  try {
    const R = self.StayMatchReminders, all = await chrome.storage.local.get(null);
    const listings = Object.fromEntries(Object.entries(all).filter(([k]) => k.startsWith('l:')));
    const on = all.settings?.remind === true;
    const want = [
      ...(on ? R.plan(listings, Date.now(), all.remindDone) : []).map(w => ({ ...w, name: R.alarmName(w.id) })),
      ...R.planRevisit(listings).map(w => ({ ...w, name: R.revisitName(w.id) })),
    ];
    const have = await chrome.alarms.getAll();
    const keep = new Set(want.map(w => w.name));
    for (const a of have) if ((R.idOfAlarm(a.name) || R.idOfRevisit(a.name)) && !keep.has(a.name)) await chrome.alarms.clear(a.name);
    const now = Date.now();
    for (const w of want) {
      // Überfällig (when = jetzt + 1 Min.): einen schon geplanten, früheren Wecker nicht bei jeder Speicheränderung nach hinten schieben
      const soon = w.when - now <= 61e3;
      if (!have.some(a => a.name === w.name && (Math.abs(a.scheduledTime - w.when) < 1000 || (soon && a.scheduledTime <= w.when)))) await chrome.alarms.create(w.name, { when: w.when });
    }
  } catch {}
}
// „alarms“ und „notifications“ sind optional (Optionen → Erinnerung). Der Hörer wird gesetzt, sobald die Berechtigung da ist.
let alarmHooked = false;
function hookAlarms() {
  if (alarmHooked || !chrome.alarms?.onAlarm) return;
  alarmHooked = true;
  chrome.alarms.onAlarm.addListener(onAlarm);
}
// Wecker nacheinander abarbeiten: sonst lesen zwei gleichzeitige Wecker dasselbe remindDone und überschreiben sich gegenseitig
let alarmQueue = Promise.resolve();
function onAlarm(al) { return (alarmQueue = alarmQueue.then(() => handleAlarm(al), () => handleAlarm(al))); }
async function handleAlarm(al) {
  try {
    const R = self.StayMatchReminders, id = R.idOfAlarm(al.name);
    if (R.idOfRevisit(al.name)) return await remindRevisit(al.name, R.idOfRevisit(al.name));
    if (!id) return;
    if (!(await chrome.permissions.contains({ permissions: ['notifications'] }))) return;
    const st = await chrome.storage.local.get(['l:' + id, 'remindDone', 'settings']);
    I18n.setLang(st.settings?.lang);
    const p = st['l:' + id] && R.plan({ [id]: st['l:' + id] }, Date.now(), st.remindDone)[0];
    if (!p) return;
    try {
      await chrome.notifications.create('sm-cancel-' + id, { type: 'basic', iconUrl: 'icons/128.png', title: I18n.t('rem.title'), message: I18n.t('rem.body', { title: p.title, date: R.fmtDay(p.day) }) });
    } catch {
      // Nicht angezeigt: nicht als erledigt merken, in 5 Minuten nochmal versuchen
      try { await chrome.alarms.create(al.name, { when: Date.now() + 5 * 60e3 }); } catch {}
      return;
    }
    // Merken, damit der Wecker für diese Frist nicht neu angelegt wird (Chrome löscht ihn nach dem Klingeln, die Frist läuft aber noch)
    const today = new Date().toISOString().slice(0, 10);
    const cur = (await chrome.storage.local.get(['remindDone'])).remindDone || {};
    const done = Object.fromEntries(Object.entries(cur).filter(([, d]) => d >= today));
    await chrome.storage.local.set({ remindDone: { ...done, [id]: p.day } });
  } catch {}
}
// R7-79: die Sammlung der Suchseiten liegt in storage.session, die Content-Scripts brauchen dafür die Freigabe
try { chrome.storage.session?.setAccessLevel?.({ accessLevel: 'TRUSTED_AND_UNTRUSTED_CONTEXTS' })?.catch?.(() => {}); } catch {}
// Einstellungs-Abgleich (Opt-in, sync.js)
const prefs = chrome.storage.sync ? self.StayMatchSync.create(chrome) : null;
if (prefs) chrome.storage.onChanged.addListener(prefs.onChanged);
// R7-518: „Schau nochmal bei …“; danach ist die Nachschau erledigt
async function remindRevisit(name, id) {
  if (!(await chrome.permissions.contains({ permissions: ['notifications'] }))) return;
  const st = await chrome.storage.local.get(['l:' + id, 'settings']);
  I18n.setLang(st.settings?.lang);
  const rec = st['l:' + id], p = rec && self.StayMatchReminders.planRevisit({ [id]: rec })[0];
  if (!p) return;
  try {
    await chrome.notifications.create('sm-revisit-' + id, { type: 'basic', iconUrl: 'icons/128.png', title: I18n.t('rem.revisit.title'), message: I18n.t('rem.revisit.body', { title: p.title }) });
  } catch {
    try { await chrome.alarms.create(name, { when: Date.now() + 5 * 60e3 }); } catch {}
    return;
  }
  const cur = (await chrome.storage.local.get(['l:' + id]))['l:' + id];
  if (cur) await chrome.storage.local.set({ ['l:' + id]: { ...cur, revisit: null } });
}
// Rechtsklick auf einen Unterkunfts-Link: „Mit StayMatch merken“ (dasselbe wie 👍 im Panel). Nur Links zu Airbnb-Unterkünften.
const MENU = 'sm-remember';
async function setupMenu() {
  if (!chrome.contextMenus) return; // z. B. Safari auf dem iPhone
  try {
    const { settings } = await chrome.storage.local.get('settings');
    I18n.setLang(settings?.lang);
    await chrome.contextMenus.removeAll();
    chrome.contextMenus.create({ id: MENU, title: I18n.t('menu.remember'), contexts: ['link'],
      targetUrlPatterns: self.StayMatchCore.AIRBNB_DOMAINS.flatMap(d => [`https://*.${d}/rooms/*`, `https://*.${d}/luxury/listing/*`]) });
  } catch {}
}
function roomOfLink(url) {
  try {
    const u = new URL(url), id = u.pathname.match(/^\/(?:rooms\/(?:[a-z]+\/)?|luxury\/listing\/)(\d+)/)?.[1];
    const ours = self.StayMatchCore.AIRBNB_DOMAINS.some(d => u.hostname === d || u.hostname.endsWith('.' + d));
    return id && ours && u.protocol === 'https:' ? { id, url: `${u.origin}/rooms/${id}` } : null;
  } catch { return null; }
}
async function remember(info, tab) {
  const room = info.menuItemId === MENU && roomOfLink(info.linkUrl);
  if (!room) return;
  // Auf einer Airbnb-Seite merkt sie das Content-Skript selbst: es kennt Titel, Preis und Sterne der Karte
  let done = false;
  try { done = !!(await chrome.tabs.sendMessage(tab.id, { type: 'sm-remember', ...room }))?.saved; } catch {}
  if (!done) {
    try {
      const key = 'l:' + room.id, old = (await chrome.storage.local.get(key))[key] || { firstSeen: Date.now(), visits: 0 };
      const item = { ...old, id: room.id, url: old.url || room.url, vote: 1, voteAt: Date.now(), lastSeen: Date.now(), schema: 2 };
      if (item.stars && item.stars <= 3) delete item.stars; // Sterne und 👍 widersprechen sich nie
      await chrome.storage.local.set({ [key]: item });
      done = true;
    } catch {}
  }
  // sichtbare Rückmeldung am Symbol, danach wieder die normale Zahl
  try {
    await chrome.action.setBadgeText({ text: done ? '✓' : '!' });
    setTimeout(refresh, 2000);
  } catch {}
}
chrome.contextMenus?.onClicked.addListener(remember);
chrome.storage.onChanged.addListener(ch => { if (ch.settings && ch.settings.oldValue?.lang !== ch.settings.newValue?.lang) setupMenu(); });
chrome.runtime.onStartup.addListener(setupMenu);
chrome.runtime.onInstalled.addListener(setupMenu);
hookAlarms();
chrome.permissions?.onAdded?.addListener(() => { hookAlarms(); syncAlarms(); });
chrome.permissions?.onRemoved?.addListener(() => { try { chrome.alarms?.clearAll?.(); } catch {} });
// R5-124: frei belegbare Tastenkürzel (chrome://extensions/shortcuts) an den Airbnb-Tab weiterreichen, in dem sie gedrückt wurden
chrome.commands?.onCommand.addListener((command, tab) => {
  if (tab?.id != null) chrome.tabs.sendMessage(tab.id, { type: 'sm-command', command }).catch(() => {}); // Tab ohne StayMatch: nichts tun
});
// Nachrichten nur von der eigenen Erweiterung:
// sm-airbnb: Symbol dieses Tabs farbig.
// sm-print: Druckseite der Top 3 öffnen (das Panel auf Airbnb darf keine Erweiterungsseite öffnen).
// sm-show: Popup „Panel auf der Seite einblenden“ an den aktiven Tab weiterreichen. Die Antwort kommt später, darum „return true“.
chrome.runtime.onMessage?.addListener((msg, sender, respond) => {
  if (!(sender.id === chrome.runtime.id && msg)) return;
  if (msg.type === 'sm-good' && sender.tab?.id != null) showGood(sender.tab.id, msg.n);
  // Backlog 713: auf Airbnb-Seiten (dort meldet sich das Content-Skript) ist das Symbol farbig, sonst grau (Manifest).
  // Je Tab gesetzt; Chrome setzt es beim Verlassen der Seite selbst zurück. Braucht keine Berechtigung für Adressen.
  if (msg.type === 'sm-airbnb' && sender.tab?.id != null) {
    Promise.resolve(chrome.action.setIcon?.({ tabId: sender.tab.id, path: { 16: 'icons/16.png', 32: 'icons/32.png', 48: 'icons/48.png' } })).catch(() => {}); // Tab schon zu
  }
  if (msg.type === 'sm-print') chrome.tabs.create({ url: chrome.runtime.getURL('print.html') });
  if (msg.type === 'sm-options') chrome.runtime.openOptionsPage();
  // R7-518: Content-Skripte können Berechtigungen nicht selbst abfragen
  if (msg.type === 'sm-revisit-status') {
    Promise.resolve(chrome.permissions?.contains?.({ permissions: ['alarms', 'notifications'] })).then(ok => respond({ ok: !!ok }), () => respond({ ok: false }));
    return true;
  }
  if (msg.type !== 'sm-show') return;
  chrome.tabs.query({ active: true, currentWindow: true })
    .then(([active]) => chrome.tabs.sendMessage(active.id, { type: 'sm-command', command: 'show' }))
    .then(r => respond({ shown: !!r?.shown }), () => respond({ shown: false })); // Tab ohne StayMatch
  return true;
});
// Nr. 192: Preisalarm. Die Senkung schreibt die Unterkunftsseite (priceDrop), hier wird nur gemeldet.
async function priceAlerts(ch) {
  try {
    const hits = Object.entries(ch).filter(([k, c]) => k.startsWith('l:') && c.newValue?.vote === 1 && c.newValue.priceDrop && c.oldValue && c.newValue.priceDrop.t !== c.oldValue.priceDrop?.t
      && Date.now() - c.newValue.priceDrop.t < 60000); // nur beim Besuch eben gesehen, nicht durch Import oder Rückgängig
    if (!hits.length) return;
    const { settings } = await chrome.storage.local.get('settings');
    if (settings?.priceAlert !== true || !(await chrome.permissions.contains({ permissions: ['notifications'] }))) return;
    I18n.setLang(settings.lang);
    for (const [, c] of hits) {
      const l = c.newValue, d = l.priceDrop, money = v => self.StayMatchRank.money(v, d.c);
      await chrome.notifications.create('sm-price-' + l.id, { type: 'basic', iconUrl: 'icons/128.png', title: I18n.t('price.title'), message: I18n.t('price.body', { title: String(l.title || '').slice(0, 80), from: money(d.from), to: money(d.to) }) });
    }
  } catch {}
}
chrome.storage.onChanged.addListener((ch, area) => { if (!area || area === 'local') priceAlerts(ch); });
// R7-707: Ist die Seitenleiste offen (in irgendeinem Fenster), pausiert das Panel auf der Seite (sideOpen)
let sidePorts = 0;
chrome.runtime.onConnect?.addListener(port => {
  if (port.name !== 'sm-side') return;
  sidePorts++;
  chrome.storage.local.set({ sideOpen: true });
  port.onDisconnect.addListener(() => { if (--sidePorts === 0) chrome.storage.local.set({ sideOpen: false }); });
});
chrome.runtime.onStartup.addListener(() => chrome.storage.local.set({ sideOpen: false }));
chrome.storage.onChanged.addListener(ch => {
  const listing = Object.keys(ch).some(k => k.startsWith('l:'));
  if (ch.lastSearch || ch.settings || ch.trip || listing) refresh();
  if (ch.settings || listing) syncAlarms();
});
chrome.runtime.onStartup.addListener(() => { prefs?.reconcile(); migrateOldListings().then(pruneHistory); refresh(); syncAlarms(); });
chrome.runtime.onInstalled.addListener(() => { migrateOldListings().then(pruneHistory).then(slimReviews); refresh(); syncAlarms(); });
pruneHistory(); refresh(); syncAlarms();
