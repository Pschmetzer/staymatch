// StayMatch – Optionen (eigener Tab): Panel-Position, Import, Export, Löschen. Keine Anfragen; Abgleich der Einstellungen nur als Opt-in (sync.js).
// Manifest: "options_ui": { "page": "options.html", "open_in_tab": true }
const { AIRBNB_DOMAINS } = window.StayMatchCore, I = window.StayMatchImport;
const host = u => { try { return new URL(String(u || '')); } catch { return null; } };
const roomOk = u => { const x = host(u); return !!x && x.protocol === 'https:' && AIRBNB_DOMAINS.some(d => x.hostname === d || x.hostname === 'www.' + d) && /^\/(?:rooms|luxury\/listing)\//.test(x.pathname); };
const cdnOk = u => { const x = host(u); return !!x && x.protocol === 'https:' && (x.hostname === 'muscache.com' || x.hostname.endsWith('.muscache.com')); };
const $ = id => document.getElementById(id);
const I18n = window.StayMatchI18n;
const t = (k, v) => I18n.t(k, v);
// Sprache aus den Einstellungen ('auto' = Browser), statische Texte per data-i18n
function applyLang(l) { I18n.setLang(l); I18n.apply(document); document.documentElement.lang = I18n.lang(); }
const langReady = chrome.storage.local.get('settings').then(r => { applyLang(r.settings?.lang); $('lang').value = ['de', 'en'].includes(r.settings?.lang) ? r.settings.lang : 'auto'; }).catch(() => {});
const out = $('out');

// Einstellungen nacheinander schreiben, direkt vor dem Schreiben frisch lesen
let q = Promise.resolve();
const setSetting = patch => (q = q.then(async () => {
  const { settings = {} } = await chrome.storage.local.get('settings');
  const next = { ...I.migrateSettings(settings), ...patch };
  for (const k of Object.keys(next)) if (next[k] === undefined) delete next[k];
  await chrome.storage.local.set({ settings: next });
}));

// Anzeigen, was gilt; auch wenn der Abgleich (sync.js) die Einstellungen ändert, während die Seite offen ist
function showSynced(s) { $('badge').checked = s?.badge !== false; $('badgeCount').value = s?.badgeCount === 'likes' ? 'likes' : 'search'; $('side').value = s?.panelSide === 'left' ? 'left' : 'right'; $('sync').checked = s?.sync === true; }
chrome.storage.local.get('settings').then(r => { showSynced(r.settings); $('remind').checked = r.settings?.remind === true; });
chrome.storage.onChanged.addListener(ch => {
  const s = ch.settings?.newValue;
  if (!s) return;
  showSynced(s);
  const l = ['de', 'en'].includes(s.lang) ? s.lang : 'auto';
  if (l !== $('lang').value) { $('lang').value = l; applyLang(l); }
});
chrome.storage.local.get('settings').then(r => { $('retention').value = String(window.StayMatchRetention.months(r.settings?.retentionMonths)); });
$('retention').onchange = async e => { const m = window.StayMatchRetention.months(e.target.value); await setSetting({ retentionMonths: m || undefined }); $('wipeOut').textContent = t('opts.saved'); };
$('side').onchange = async e => { await setSetting({ panelSide: e.target.value === 'left' ? 'left' : undefined, panelPos: undefined }); $('panelInfo').textContent = t('opts.saved'); };
$('resetPos').onclick = async () => { await setSetting({ panelPos: undefined, panelSide: undefined }); $('side').value = 'right'; $('panelInfo').textContent = t('opts.posReset'); };

// R7-581: Bundesland für den Ferien-Hinweis
chrome.storage.local.get('settings').then(r => { $('state').value = r.settings?.state || ''; });
$('state').onchange = e => setSetting({ state: e.target.value || undefined });

$('sync').onchange = async e => { const on = e.target.checked; await setSetting({ sync: on ? true : undefined }); $('syncInfo').textContent = t(on ? 'opts.sync.on' : 'opts.sync.off'); };
// Nr. 197: Overlay und Punkte an/aus
chrome.storage.local.get('settings').then(r => { $('overlay').checked = r.settings?.overlayOff !== true; $('showBadges').checked = r.settings?.showBadges !== false; $('showBadges').disabled = !$('overlay').checked; });
$('overlay').onchange = async e => { const on = e.target.checked; $('showBadges').disabled = !on; await setSetting({ overlayOff: on ? undefined : true }); $('ovInfo').textContent = t('opts.saved'); };
$('showBadges').onchange = async e => { await setSetting({ showBadges: e.target.checked ? undefined : false }); $('ovInfo').textContent = t('opts.saved'); };

// R7-695: eigene Warnwörter ansehen und einzeln entfernen
async function renderWarnWords() {
  await langReady;
  const { myWarnWords = [] } = await chrome.storage.local.get('myWarnWords');
  const item = (text, ...kids) => { const li = document.createElement('li'); li.append(text, ...kids); return li; };
  $('warnWords').replaceChildren(...(myWarnWords.length ? myWarnWords.map(w => {
    const del = document.createElement('button');
    del.textContent = t('opts.ai.del'); del.setAttribute('aria-label', t('opts.ai.delAria', { word: w }));
    del.onclick = async () => {
      const { myWarnWords: cur = [] } = await chrome.storage.local.get('myWarnWords');
      await chrome.storage.local.set({ myWarnWords: cur.filter(x => x !== w) });
      renderWarnWords();
    };
    return item(`🤖 ${w} `, del);
  }) : [item(t('opts.ai.empty'))]));
}
renderWarnWords();

chrome.storage.local.get('settings').then(r => { $('aiPoints').checked = r.settings?.aiPoints === true; });
$('aiPoints').onchange = e => setSetting({ aiPoints: e.target.checked ? true : undefined });

chrome.storage.local.get('settings').then(r => { $('sameTab').checked = r.settings?.sameTab === true; });
$('sameTab').onchange = async e => { await setSetting({ sameTab: e.target.checked ? true : undefined }); $('panelInfo').textContent = t('opts.saved'); };

$('badge').onchange = e => setSetting({ badge: e.target.checked ? undefined : false });
$('badgeCount').onchange = e => setSetting({ badgeCount: e.target.value === 'likes' ? 'likes' : undefined });
$('lang').onchange = async e => {
  const v = e.target.value;
  await setSetting({ lang: v === 'de' || v === 'en' ? v : undefined });
  applyLang(v); renderWarnWords();
  calInit();
  for (const id of ['panelInfo', 'syncInfo', 'remInfo', 'alertInfo', 'ovInfo', 'wipeOut', 'out']) $(id).textContent = '';
};
$('file').onchange = async e => {
  if (e.target.files && !e.target.files.length) return; // R6-144: Dateidialog abgebrochen, keine Meldung
  try {
    const text = await I.readFileText(e.target.files[0]);
    const friendPool = window.StayMatchPool?.parsePool(text); // R7-556: Suchergebnisse eines Freundes
    if (friendPool) {
      const n = Object.keys(friendPool.items).length;
      if (!n) throw new Error(t('imp.poolEmpty'));
      await chrome.storage.local.set({ friendPool });
      out.textContent = t('imp.pool', { n });
      e.target.value = '';
      return;
    }
    const parsed = I.parseImport(text, { isRoomUrl: roomOk, isCdnImage: cdnOk });
    const { entries, skipped } = parsed;
    const r = await I.applyImport(chrome.storage.local, entries);
    await I.applyExtras(chrome.storage.local, parsed);
    out.textContent = t('opts.imported', { n: entries.length, skipped, added: r.added, merged: r.merged });
  } catch (err) { out.textContent = err?.message || t('opts.readFail'); }
  e.target.value = '';
};

// R6-146: ein Weg für beide Downloads; die Blob-Adresse nach dem Start wieder freigeben
function download(name, text, type) {
  const url = URL.createObjectURL(new Blob([text], { type })), a = document.createElement('a');
  a.href = url; a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL?.(url), 1000);
}
async function readAll() {
  const all = await chrome.storage.local.get(null);
  const listings = Object.fromEntries(Object.entries(all).filter(([k, v]) => k.startsWith('l:') && v && v.id).map(([, v]) => [v.id, I.migrateListing(v)]));
  return { all, listings };
}
async function exportJson(withPrivate) {
  const { all, listings } = await readAll();
  const body = { format: I.FORMAT, version: I.EXPORT_VERSION, exportedAt: new Date().toISOString(), listings: withPrivate ? I.dropReviews(listings) : I.sanitizeListings(listings), trip: withPrivate ? all.trip || null : I.sanitizeTrip(all.trip || null), ...(withPrivate ? { friendLikes: all.friendLikes || {}, pot: all.pot, home: all.home, tasteOff: all.tasteOff } : {}) };
  download('staymatch.json', JSON.stringify(body, null, 2), 'application/json');
  if (withPrivate) await setSetting({ lastBackup: Date.now() });
  $('wipeOut').textContent = withPrivate ? t('opts.backupDone') : t('opts.cleanDone');
}
$('exportFull').onclick = () => exportJson(true);
$('exportClean').onclick = () => exportJson(false);

$('wipe').onclick = async () => {
  const k = $('wipeKind').value;
  const pick = { verlauf: I.WIPE.verlauf, zwischenspeicher: I.WIPE.zwischenspeicher, reise: I.WIPE.reise, alles: x => x !== 'settings' }[k];
  const del = Object.keys(await chrome.storage.local.get(null)).filter(pick);
  // R7-79: die Sammlung der Suchseiten liegt in storage.session
  const pooled = pick('pool') && (await chrome.storage.session?.get('pool'))?.pool ? 1 : 0, n = del.length + pooled;
  if (!n) { $('wipeOut').textContent = t('opts.nothing'); return; }
  if (!confirm(t('opts.confirm', { n, kind: t('opts.kind.' + k) }))) return;
  await chrome.storage.local.remove(del);
  if (pooled) await chrome.storage.session.remove('pool');
  $('wipeOut').textContent = t('opts.deleted', { n });
};

// Erinnerung (Opt-in): Berechtigung „notifications“ erst jetzt anfragen, beim Klick
$('remind').onchange = async e => {
  const on = e.target.checked;
  if (on) {
    let ok = false;
    try { ok = await chrome.permissions.request({ permissions: ['alarms', 'notifications'] }); } catch {}
    if (!ok) { e.target.checked = false; $('remInfo').textContent = t('opts.rem.denied'); return; }
  }
  await setSetting({ remind: on ? true : undefined });
  $('remInfo').textContent = on ? t('opts.rem.on') : t('opts.rem.off');
};
// Nr. 192: Preisalarm (Opt-in), gleiche Berechtigung wie die Erinnerung, ebenfalls erst beim Klick
chrome.storage.local.get('settings').then(r => { $('priceAlert').checked = r.settings?.priceAlert === true; });
$('priceAlert').onchange = async e => {
  const on = e.target.checked;
  if (on) {
    let ok = false;
    try { ok = await chrome.permissions.request({ permissions: ['notifications'] }); } catch {}
    if (!ok) { e.target.checked = false; $('alertInfo').textContent = t('opts.rem.denied'); return; }
  }
  await setSetting({ priceAlert: on ? true : undefined });
  $('alertInfo').textContent = on ? t('opts.alert.on') : t('opts.alert.off');
};
$('icsBtn').onclick = async () => {
  const { listings } = await readAll();
  const text = window.StayMatchReminders.ics(listings);
  if (!text) { $('remInfo').textContent = t('opts.ics.none'); return; }
  download('staymatch-etappen.ics', text, 'text/calendar;charset=utf-8');
  $('remInfo').textContent = t('opts.ics.saved');
};

// Erinnerung steht auf „an“, aber die Erlaubnis fehlt (z. B. nach dem Update, nach Entzug in Chrome): Schalter ehrlich zurücksetzen
langReady.then(() => chrome.permissions?.contains?.({ permissions: ['alarms', 'notifications'] })).then(async ok => {
  if (ok === false && $('priceAlert').checked && !(await chrome.permissions.contains({ permissions: ['notifications'] }))) {
    $('priceAlert').checked = false; await setSetting({ priceAlert: undefined });
    $('alertInfo').textContent = t('opts.rem.missing');
  }
  if (ok !== false || !$('remind').checked) return;
  $('remind').checked = false; await setSetting({ remind: undefined });
  $('remInfo').textContent = t('opts.rem.missing');
}).catch(() => {});

// ---------- Preis-Kalender (IDEEN 281) ----------
const Cal = window.StayMatchPriceCal;
let calLog = [];
const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };
const calMoney = (n, cur) => `${I18n.num(Math.round(n))} ${cur}`;
function calMonths() {
  const now = new Date(), list = [];
  for (let i = 0; i < 12; i++) {
    const d = new Date(now.getFullYear(), now.getMonth() + i, 1);
    list.push(el('option', { value: `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`, textContent: I18n.date(d, { month: 'long', year: 'numeric' }) }));
  }
  return list;
}
const calPlace = () => Cal.places(calLog).find(p => p.key === $('calPlace').value);
function calDraw() {
  const p = calPlace(), box = $('calOut');
  if (!p) return box.replaceChildren();
  const c = Cal.monthCalendar(calLog, p.key, $('calMonth').value);
  if (!c.observed) return box.replaceChildren(el('p', { textContent: t('cal.noMonth') }), ...calBest(p));
  const heads = [1, 2, 3, 4, 5, 6, 7].map(d => el('th', { scope: 'col', textContent: I18n.date(new Date(2024, 0, d), { weekday: 'short' }) }));
  const rows = c.weeks.map(w => el('tr', {}, ...w.map(x => !x ? el('td') : el('td', { className: x.level || '', title: x.med ? t('cal.seen', { date: x.at ? I18n.date(x.at) : '?', n: x.nights }) : '' }, String(x.day),
    ...(x.med ? [el('b', { textContent: calMoney(x.med, p.cur) }), ...(x.level ? [el('span', { textContent: t('cal.' + x.level) })] : [])] : [])))));
  box.replaceChildren(el('table', {}, el('thead', {}, el('tr', {}, ...heads)), el('tbody', {}, ...rows)), ...calBest(p));
}
// Günstigster Zeitraum (IDEEN 282): beobachtete Zeiträume, dazu Such-Links für die noch fehlenden
function calBest(p) {
  const month = $('calMonth').value, nights = +$('calNights').value, n = new Date();
  const today = `${n.getFullYear()}-${String(n.getMonth() + 1).padStart(2, '0')}-${String(n.getDate()).padStart(2, '0')}`;
  const day = s => I18n.date(s + 'T12:00:00', { weekday: 'short', day: 'numeric', month: 'short' });
  const range = w => `${day(w.ci)} – ${day(w.co)}`;
  const a = (w, text) => el('a', { href: Cal.searchUrl(p.path, w, I18n.lang()), target: '_blank', rel: 'noopener', textContent: text });
  const list = Cal.windows(calLog, p.key, month, nights, today).slice(0, 3), open = Cal.candidates(calLog, p.key, month, nights, today);
  const out = [el('h3', { textContent: t('cal.best', { n: nights }) })];
  out.push(list.length ? el('ol', {}, ...list.map(w => el('li', {}, a(w, range(w)), ' · ' + t('cal.price', { total: calMoney(w.total, p.cur), med: calMoney(w.med, p.cur) }))))
    : el('p', { textContent: t('cal.noWindow', { n: nights }) }));
  if (open.length) out.push(el('p', { textContent: t('cal.open') }), el('ul', {}, ...open.map(w => el('li', {}, a(w, range(w))))));
  return out;
}
async function calInit() {
  if (!Cal) return;
  const { priceLog } = await chrome.storage.local.get('priceLog');
  calLog = Array.isArray(priceLog) ? priceLog : [];
  const list = Cal.places(calLog), keep = $('calPlace').value, month = $('calMonth').value;
  $('calEmpty').hidden = !!list.length;
  $('calBody').hidden = !list.length;
  $('calPlace').replaceChildren(...list.map(p => el('option', { value: p.key, textContent: `${p.name} (${p.cur}, ${p.n})` })));
  if (list.some(p => p.key === keep)) $('calPlace').value = keep;
  $('calMonth').replaceChildren(...calMonths());
  // Vorauswahl: der erste Monat ab heute, zu dem es für den Ort Daten gibt
  const first = [...$('calMonth').options].find(o => list.length && Cal.latest(calLog, $('calPlace').value, o.value).length);
  $('calMonth').value = month || (first || $('calMonth').options[0]).value;
  calDraw();
}
for (const id of ['calPlace', 'calMonth', 'calNights']) $(id)?.addEventListener('input', calDraw);
langReady.then(calInit).catch(e => console.debug('StayMatch:', e));
