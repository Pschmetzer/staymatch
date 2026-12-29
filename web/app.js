const SM = window.StayMatch, C = window.StayMatchCore;
const { t } = window.StayMatchI18n; // Texte: deutscher Text als Schlüssel, englisch aus i18n-en-app.js
// Namen aus core.js (Typen, Kategorien) am Verwendungsort übersetzen; Bekanntes wird nachgeschlagen, alles andere bleibt unverändert
const PRE_T = { daily: t('🛒 Alltag'), party: t('🎉 Party'), chill: t('🌿 Chill'), sights: t('🏛️ Sightseeing'), foodie: t('🍝 Foodie'), family: t('👨‍👩‍👧 Familie'), nature: t('🌲 Natur'), shopping: t('🛍️ Shopping'), sport: t('🏃 Sport'), culture: t('🎭 Kultur'), photos: t('📸 Fotospots'), romantic: t('🕯️ Romantik'), nightowl: t('🦉 Nachteule'), earlybird: t('🌅 Frühaufsteher'), backpacker: t('🎒 Backpacker'), locals: t('🏘️ Locals'), luxury: t('✨ Luxus/Komfort') };
const LBL = {};
for (const v of Object.values(SM.CATEGORIES)) LBL[v.label] = t(v.label);
for (const [k, v] of Object.entries(SM.PRESETS)) if (PRE_T[k]) LBL[v.label] = PRE_T[k];
const lab = l => Object.hasOwn(LBL, l) ? LBL[l] : l;
const nightsTxt = n => n === 1 ? t('1 Nacht') : t('{n} Nächte', { n });
// Unerwarteter Fehler: Hinweis statt toter Seite, mit Weg zum Zurücksetzen der gespeicherten Eingaben
const crash = e => {
  console.error(e); const el = document.getElementById('crash'); if (!el || !el.hidden) return; el.hidden = false;
  el.querySelector('button').onclick = () => { try { Object.keys(localStorage).filter(k => k.startsWith('sm_')).forEach(k => localStorage.removeItem(k)); } catch {} Promise.resolve(window.SMCache?.clear()).finally(() => location.reload()); };
};
addEventListener('error', e => crash(e.error || e.message)); addEventListener('unhandledrejection', e => crash(e.reason));
const $ = id => document.getElementById(id);
const store = {
  get(k, d) { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch { if (!store.warned) { store.warned = 1; const m = document.getElementById('shareMsg'); if (m) m.textContent = t('Dein Browser speichert gerade nichts (privater Modus?). Nutze den Teilen-Link, um deine Eingaben zu behalten.'); } return false; } },
};
const clone = o => JSON.parse(JSON.stringify(o));
// R6-224: Live-Regionen nur bei neuem Inhalt beschreiben, sonst liest der Screenreader denselben Satz erneut
const say = (el, txt) => { if (el.textContent !== txt) el.textContent = txt; };
const reduceMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const { escapeHtml } = SM;

// Standard: eine Person (du). Mitreisende sind optional.
const arr = (v, n = 30) => Array.isArray(v) ? v.slice(0, n) : []; // gespeicherte Listen nie blind benutzen
let people = arr(store.get('sm_people', null)).map(SM.cleanPerson).filter(Boolean);
if (!people.length) people = [{ name: t('Du'), type: 'sights' }];
const heads = () => SM.heads(people), solo = () => heads() === 1;
// Wünsche an die Unterkunft (Schlüssel wie extension/rank.js: WISHES und REVIEW_WISHES)
const WISH_KEYS = ['whole', 'luxury', 'private', 'trusted', 'reviews', 'quiet', 'clean', 'wifi', 'aircon', 'kitchen', 'stairs', 'bed', 'asListed'];
const cleanWishes = w => Array.isArray(w) ? WISH_KEYS.filter(k => w.includes(k)) : [];
let wishes = cleanWishes(store.get('sm_wishes', ['whole']));
// R6-182: Haken „Luxus“ wählt die Sortierung „Gehobene Lage“ vor, ohne eine eigene Wahl zu überschreiben
// Zustand der Ergebnisansicht an einer Stelle: lesen über state.x, ändern nur über setState
const state = {
  map: null, layer: null, poiLayer: null, bboxLayer: null, circles: [], // Karte
  lastData: null, lastView: null, // geladene Viertel + Orte (Neuberechnung ohne Netz) und zuletzt gezeigte Ansicht
  cmp: [], sortMode: 'fair', shown: 8,
};
const setState = patch => {
  for (const k in patch) if (!Object.hasOwn(state, k)) throw new Error('Unbekannter Zustand: ' + k); // Tippfehler fallen sofort auf
  Object.assign(state, patch);
};
let luxSorted = false;
function syncLuxSort() {
  const lux = wishes.includes('luxury');
  if (lux === luxSorted) return;
  luxSorted = lux;
  if (lux ? state.sortMode === 'fair' : state.sortMode === 'upscale') setState({ sortMode: lux ? 'upscale' : 'fair' });
}
// R6-294: „Ganze Unterkunft“ sortiert Hotelzimmer aus, obwohl Hotel-Suiten bei Airbnb als Zimmer laufen
const suiteHint = () => say($('suiteHint'), wishes.includes('whole') && wishes.includes('luxury') ? t('Hotel-Suiten zählen auf Airbnb als Zimmer. Mit „Ganze Unterkunft“ fallen sie heraus.') : '');
function renderWishes() {
  syncLuxSort(); suiteHint();
  document.querySelectorAll('#wishes input[type=checkbox]').forEach(cb => {
    cb.checked = wishes.includes(cb.value);
    cb.onchange = () => { wishes = WISH_KEYS.filter(k => document.querySelector(`#wishes input[value="${k}"]`)?.checked); store.set('sm_wishes', wishes); syncLuxSort(); suiteHint(); wishesChanged(); if (state.lastView) compute(); }; // R6-179: Wunsch wirkt sofort sichtbar (wishesChanged: Kopf/Budget/Liste; compute rechnet neu und speichert die Reise)
  });
}
// Manche Wünsche ändern auch hier etwas (Budget-Hinweis, Liste), nicht nur im Plugin
function wishesChanged() {
  updateBudget();
  if (!state.lastView) return;
  saveTrip(state.lastData.geo, state.lastView.byTotal, state.lastView.ppl);
  state.lastView.awards = areaAwards(state.lastView.ranked, state.lastView.ppl);
  state.lastView.stay = stayNow();
  renderHead(); renderResults();
}
const areaAwards = (ranked, ppl) => SM.awards(ranked, ppl, { luxury: wishes.includes('luxury') });
let fairness = SM.cleanFairness(store.get('sm_fair', 0.6)); // Gewicht der unzufriedensten Person (Rest: Schnitt)
const openTune = new WeakSet(); // welche Personen haben das Regler-Feld offen
const openExpert = new WeakSet(), openLimits = new WeakSet(); // R6-296: darin „Experte“ und „Ausschließen“
const openWhy = new WeakSet(); // welche Personen haben das Gewichte-Fenster offen
// Kurzbeschreibung je Typ unter dem Auswahlfeld (passend zu SM.PRESETS in core.js)
const TYPE_D = { daily: t('Supermarkt, Bäcker und Apotheke ums Eck, für Selbstkocher.'), party: t('Bars, Clubs, Nachtleben. Stört nichts.'), chill: t('Parks, Cafés, Ruhe. Partylärm stört.'), sights: t('Sehenswürdigkeiten und gute Bahnanbindung.'), foodie: t('Restaurants und Cafés ums Eck.'), family: t('Spielplätze, Parks, Ruhe. Nachtleben stört.'), nature: t('Parks, Gärten, Grün. Nachtleben stört etwas.'), shopping: t('Einkaufszentren und Märkte.'), sport: t('Fitness- und Sportzentren in der Nähe.'), culture: t('Museen, Galerien, Denkmäler, gut erreichbar.'), photos: t('Aussichtspunkte und Kunstwerke im Freien (Murals, Skulpturen).'), romantic: t('Ruhige Ecken, Restaurants, Schönes zum Ansehen.'), nightowl: t('Spät unterwegs: Bars, Essen, kurze Wege zur Bahn.'), earlybird: t('Morgens ruhig: Parks, Cafés, Sport, wenig Nachtleben.'), backpacker: t('Günstig unterwegs: Bahn, Imbisse und Lokale, etwas Nachtleben.'), locals: t('Alltag, Cafés und Essen wie die Nachbarschaft. Viel Sehenswertes bei wenig Läden für den Alltag zieht Punkte ab.'), luxury: t('Gutes Essen und Einkaufen, Sehenswertes und Ruhe. Partylärm stört etwas.'), quiet: t('Wie Chill, dazu die Ruhe-Schätzung: weniger Bars und Clubs, nah an der Bahn.') };
// Offsite-Rollen (reise.js)
const ROLE_T = { work: [t('💻 Arbeitsplatz'), t('Ruhige Cafés, Bahn und Versorgung zum Arbeiten.')], meeting: [t('🗣️ Meetingraum'), t('Gut erreichbar für alle, Essen in der Nähe.')], wifi: [t('📶 WLAN'), t('Viele Cafés und Parks zum Sitzen. WLAN selbst steht selten in den Daten.')] };
const roleOf = p => window.StayMatchTrip?.roleOf?.(p) || null;
const roleGroup = t('Rollen fürs Offsite');
const roleOptions = p => store.get('sm_occasion', '') === 'offsite' || people.some(roleOf) ? `<optgroup label="${roleGroup}">${Object.entries(ROLE_T).map(([k, v]) => `<option value="role:${k}" ${roleOf(p) === k ? 'selected' : ''}>${v[0]}</option>`).join('')}</optgroup>` : '';

// ---- Rückgängig für Gruppenänderungen (Entfernen, Beispiel, Text, Vorlage) ----
// Stapel der letzten Schritte (neuester am Ende); Strg+Z bzw. ⌘Z nimmt sie nacheinander zurück
const UNDO_MAX = 5, undoStack = [];
let undoTimer = null, undoSticky = false;
// full: auch Wünsche, Fairness und Formular sichern (Teilen-Link); bleibt dann bis zur nächsten eigenen Änderung
function offerUndo(msg, full) {
  undoStack.push({ msg, people: clone(people), ...(full && { wishes: [...wishes], fairness, mode: SM.getMode(), form: formState() }) });
  if (undoStack.length > UNDO_MAX) undoStack.shift();
  undoSticky = !!full; $('undoMsg').textContent = msg; $('undo').hidden = false;
  armUndo();
}
// Eigene Eingabe irgendwo im Formular beendet das dauerhafte Rückgängig nach einem Teilen-Link
const endSticky = () => { if (undoSticky) { undoSticky = false; armUndo(); } };
// Eigene Formular-Änderung: alten Teilen-Link aus der Adresszeile nehmen, sonst stellt ein Neuladen die alten Werte wieder her
const dropShareHash = () => { // auch ein ?c= mit anderer Stadt: es gewänne sonst beim Neuladen (R7-153)
  const c = new URLSearchParams(location.search).get('c'), q = c && c.trim() !== $('city').value.trim() ? '' : location.search, h = location.hash.startsWith('#t=') ? '' : location.hash;
  if (q + h !== location.search + location.hash) history.replaceState(null, '', location.pathname + q + h);
};
const formEdit = () => { endSticky(); dropShareHash(); };
$('f').addEventListener('input', formEdit); $('f').addEventListener('change', formEdit);
const armUndo = () => { clearTimeout(undoTimer); if (!undoSticky) undoTimer = setTimeout(() => { $('undo').hidden = true; }, 15000); };
// Toast bleibt, solange Maus oder Fokus darauf liegen (WCAG 2.2.1)
$('undo').addEventListener('mouseenter', () => clearTimeout(undoTimer)); $('undo').addEventListener('focusin', () => clearTimeout(undoTimer));
$('undo').addEventListener('mouseleave', armUndo); $('undo').addEventListener('focusout', armUndo);
function undo() {
  const u = undoStack.pop();
  if (!u) return false;
  // Gibt es noch einen Schritt davor, bleibt der Hinweis mit dessen Text stehen
  const prev = undoStack[undoStack.length - 1];
  undoSticky = false; $('undo').hidden = !prev; if (prev) { $('undoMsg').textContent = prev.msg; armUndo(); }
  people = u.people.map(SM.cleanPerson).filter(Boolean);
  if (u.form) {
    wishes = u.wishes; store.set('sm_wishes', wishes); renderWishes();
    fairness = u.fairness; store.set('sm_fair', fairness); updateFair(); SM.useMode?.(u.mode);
    applyForm(u.form); syncMin(false); saveForm(); updateBudget();
  }
  save(); renderPeople();
  return true;
}
$('undoBtn').onclick = undo;
// In Textfeldern bleibt Strg+Z beim Browser (Tippen zurücknehmen)
document.addEventListener('keydown', e => {
  if (!(e.ctrlKey || e.metaKey) || e.shiftKey || e.altKey || e.key.toLowerCase() !== 'z') return;
  if (e.target.matches?.('textarea, [contenteditable], input:not([type=checkbox], [type=radio], [type=range], [type=button])')) return;
  if (undo()) e.preventDefault();
});

// Standard-Zeitraum: in 4 Wochen, 4 Nächte
const ymd = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const d0 = new Date(Date.now() + 28 * 864e5), d1 = new Date(d0.getTime() + 4 * 864e5);
$('checkin').value = ymd(d0);
$('checkout').value = ymd(d1);
// Wochentage (IDEEN 636) zählen erst bei gewählten Daten, nicht beim vorbelegten Zeitraum (sonst je nach Besuchstag andere Werte)
const tripStart = () => $('flexOn').checked || ($('checkin').value === ymd(d0) && $('checkout').value === ymd(d1)) ? '' : $('checkin').value;
$('checkin').min = ymd(new Date());

// ---- Formular merken (Stadt, Zeitraum, Budget, Umkreis …) ----
// Kinder und Babys überall gleich begrenzen (Formular, Kopfzeile, Airbnb-Link)
const guests = () => ({ k: Math.max(0, Math.min(10, Math.floor(+$('kids').value || 0))), y: Math.max(0, Math.min(5, Math.floor(+$('babys').value || 0))) });
['kids', 'babys'].forEach(id => $(id).addEventListener('change', () => { const g = guests(); $('kids').value = g.k; $('babys').value = g.y; }));
const pets = () => Math.max(0, Math.min(5, Math.floor(+$('pets').value || 0))); // nur für die Airbnb-Suche, keine Gäste
$('pets').addEventListener('change', () => { $('pets').value = pets(); });
const seniors = () => Math.max(0, Math.min(10, Math.floor(+$('seniors').value || 0))); // Teil der Personen, kein zusätzlicher Gast
$('seniors').addEventListener('change', () => { $('seniors').value = seniors(); });
function formState() {
  return { c: $('city').value.trim(), i: $('checkin').value, o: $('checkout').value, b: budgetVal(), bm: $('budgetMode').value, cur: $('currency').value,
    r: $('radius').value, mc: $('maxcenter').value, mt: $('maxtransit').value, mf: $('minfood').value, so: state.sortMode, an: $('anchor').value.trim().slice(0, 80), ...guests(), pe: pets(), se: seniors(), bd: $('beds').checked, bk: $('onlyBeach').checked, sb: $('onlySubway').checked, fee: $('fees').checked, fx: $('flexOn').checked ? $('flexMonth').value : '', mh: deskMapHidden };
}
const saveForm = () => store.set('sm_form', formState());
// R6-277: am Handy (≤ 900 px) ist die Karte zu, bis jemand „Karte“ wählt (sm_mapm). Am Desktop gilt wie bisher „Karte ausblenden“.
const narrowMq = matchMedia('(max-width:900px)');
let deskMapHidden = false;
const syncMapPref = () => setMapHidden(narrowMq.matches ? store.get('sm_mapm', false) !== true : deskMapHidden);
let bmPrev = $('budgetMode').value; // Einheit, aus der „Pro Nacht / Gesamt“ umgerechnet wird; applyForm hält sie synchron
function applyForm(f, { dates = true } = {}) {
  if (!f || typeof f !== 'object') return;
  const pick = (el, v, ok) => { if (v != null && ok(v)) el.value = v; };
  if (typeof f.c === 'string' && f.c) $('city').value = f.c.slice(0, 80);
  // Gespeicherte Daten nur, wenn sie nicht in der Vergangenheit liegen
  if (dates && /^\d{4}-\d{2}-\d{2}$/.test(f.i) && /^\d{4}-\d{2}-\d{2}$/.test(f.o) && f.i >= ymd(new Date()) && f.o > f.i) { $('checkin').value = f.i; $('checkout').value = f.o; }
  if (f.b != null && Number.isFinite(+f.b)) $('budget').value = +f.b > 0 ? f.b : ''; // 0 = nichts eingetragen: Feld bleibt leer
  pick($('budgetMode'), f.bm, v => [...$('budgetMode').options].some(o => o.value === v));
  bmPrev = $('budgetMode').value;
  pick($('radius'), f.r, v => [...$('radius').options].some(o => o.value === String(v))); pick($('maxcenter'), f.mc, v => [...$('maxcenter').options].some(o => o.value === String(v)));
  ['maxtransit', 'minfood'].forEach((id, j) => pick($(id), j ? f.mf : f.mt, v => [...$(id).options].some(o => o.value === String(v))));
  pick($('kids'), Math.max(0, Math.min(10, +f.k || 0)), () => true); pick($('babys'), Math.max(0, Math.min(5, +f.y || 0)), () => true); $('seniors').value = Math.max(0, Math.min(10, Math.floor(+f.se) || 0));
  pick($('pets'), Math.max(0, Math.min(5, +f.pe || 0)), () => true);
  // R6-267: gewählte Sortierung; sie gilt auch dann, wenn der Luxus-Wunsch eine andere vorwählen würde
  if (/^(fair|avg|transit|center|cheap|upscale|quiet|local|own|p:\d{1,2})$/.test(f.so)) { setState({ sortMode: f.so }); luxSorted = wishes.includes('luxury'); }
  if (typeof f.an === 'string') $('anchor').value = f.an.slice(0, 80);
  $('beds').checked = !!f.bd;
  $('onlyBeach').checked = !!f.bk; $('onlySubway').checked = !!f.sb;
  $('fees').checked = !!f.fee;
  $('currency').value = SM.curCode(f.cur);
  window.syncRadiusSeg?.();
  if (typeof f.fx === 'string' && [...$('flexMonth').options].some(o => o.value === f.fx)) { $('flexMonth').value = f.fx; $('flexOn').checked = true; setFlex(); }
  if (typeof f.mh === 'boolean') { deskMapHidden = f.mh; syncMapPref(); } // „Karte ausblenden“ merken
}
// „Flexible Daten“: Monatsliste ab heute, der Wert ist der englische Monatsname für Airbnb
const FLEX = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'];
const monthName = new Intl.DateTimeFormat(window.StayMatchI18n.locale(), { month: 'long', year: 'numeric', timeZone: 'UTC' });
(function () { const n = new Date(); for (let k = 0; k < 12; k++) { const d = new Date(Date.UTC(n.getFullYear(), n.getMonth() + k, 1)); const o = document.createElement('option'); o.value = FLEX[d.getUTCMonth()]; o.textContent = monthName.format(d); $('flexMonth').appendChild(o); } })();
function setFlex() { $('flexMonth').hidden = !$('flexOn').checked; }
$('flexOn').addEventListener('change', () => { setFlex(); refreshLinks(); });
$('flexMonth').addEventListener('change', refreshLinks);
applyForm(store.get('sm_form', null));
syncMapPref();
if (narrowMq.addEventListener) narrowMq.addEventListener('change', () => { syncMapPref(); redrawMap(); });

const LANG = document.documentElement.lang || 'de'; // Sprache der Seite für Ortsnamen (Nominatim) und Airbnb
const LOC = window.StayMatchI18n.locale(); // Zahlen und Datum: 'de' bzw. 'en-GB'
const wd = new Intl.DateTimeFormat(LOC, { weekday: 'short', day: '2-digit', month: '2-digit', timeZone: 'UTC' }); // new Date('YYYY-MM-DD') ist UTC
function updateDates(msg) {
  const a = new Date($('checkin').value), b = new Date($('checkout').value);
  $('dateInfo').className = 'hint' + (msg ? ' err' : '');
  $('checkout').setAttribute('aria-invalid', msg && /Abreise|check-out/i.test(msg) ? 'true' : 'false');
  $('dateInfo').textContent = msg || (isNaN(a) || isNaN(b) ? '' : `${wd.format(a)} → ${wd.format(b)}`);
}
let stayN = 1; // zuletzt gültige Aufenthaltsdauer: bleibt erhalten, wenn die Anreise verschoben wird
const addDays = (s, n) => ymd(new Date(new Date(s + 'T12:00:00').getTime() + n * 864e5));
function syncMin(fixed) {
  const c = new Date($('checkin').value);
  if (isNaN(c)) return;
  let msg = '';
  if ($('checkin').value < ymd(new Date())) { // per Tastatur eingetippt: min greift nur im Kalender
    const n = Math.max(1, SM.nights($('checkin').value, $('checkout').value) || stayN);
    $('checkin').value = ymd(new Date()); $('checkout').value = addDays($('checkin').value, n);
    msg = t('Die Anreise lag in der Vergangenheit. Wir haben heute eingesetzt.');
  }
  $('checkout').min = addDays($('checkin').value, 1);
  if ($('checkout').value <= $('checkin').value) { $('checkout').value = addDays($('checkin').value, fixed ? stayN : 1); msg += ' ' + (fixed && stayN > 1 ? t('Die Abreise lag nicht nach der Anreise. Wir haben {n} Nächte eingesetzt.', { n: stayN }) : t('Die Abreise lag nicht nach der Anreise. Wir haben den Folgetag eingesetzt.')); }
  stayN = Math.max(1, SM.nights($('checkin').value, $('checkout').value) || 1);
  updateDates(fixed ? msg.trim() : '');
}
$('checkin').addEventListener('change', () => syncMin(true));
$('checkout').addEventListener('change', () => syncMin(true));
syncMin(false);

// Namensvorschläge aus gespeicherten und früheren Gruppen (nur im Browser, nichts verlässt das Gerät)
function nameSuggestions() {
  const seen = new Set(), out = [];
  [...arr(store.get('sm_groups', [])), store.get('sm_prevgroup', null)].forEach(g => arr(g && g.people).forEach(p => {
    const n = p && typeof p.name === 'string' ? p.name.trim().slice(0, 40) : '';
    if (n && !/^\S+ \d+$/.test(n) && !seen.has(n.toLowerCase())) { seen.add(n.toLowerCase()); out.push(n); }
  }));
  return out.slice(0, 20);
}
// R6-223: #whatif erst beim Verlassen des Namensfelds ansagen, nicht je Buchstabe
let typingName = false;
function nameDone() {
  if (!typingName) return;
  typingName = false;
  const el = $('whatif'); el.setAttribute('aria-live', 'polite');
  if (el.smMissed) setTimeout(() => { el.smMissed = false; el.innerHTML = el.innerHTML; }, 150); // eslint-disable-line no-self-assign -- neu einsetzen, damit Screenreader es vorlesen
}
function renderPeople() {
  let dl = $('nameSuggest');
  if (!dl) { dl = document.createElement('datalist'); dl.id = 'nameSuggest'; document.body.appendChild(dl); }
  dl.innerHTML = nameSuggestions().map(n => `<option value="${escapeHtml(n)}">`).join('');
  // Die Liste entsteht neu: merken, welches Bedienelement den Fokus hatte (Person + Position bzw. id)
  const act = document.activeElement, box = act?.closest('#people .pbox'), FOCUSABLE = 'input, select, button';
  const at = box && { box: [...$('people').children].indexOf(box), id: act.id, n: [...box.querySelectorAll(FOCUSABLE)].indexOf(act) };
  $('people').innerHTML = '';
  updateFair();
  $('peopleLabel').textContent = solo() ? t('Was ist dir in der Gegend wichtig?') : t('Wer reist mit? ({n} Personen)', { n: heads() });
  $('addPerson').textContent = solo() ? t('+ Mitreisende hinzufügen') : people.length < 30 ? t('+ Person hinzufügen') : t('Höchstens 30 Personen');
  $('addPerson').disabled = people.length >= 30;
  people.forEach((p, i) => {
    const box = document.createElement('div');
    box.className = 'pbox';
    const row = document.createElement('div');
    row.className = 'person';
    const tuneLbl = t('Wünsche von {name} feinjustieren', { name: escapeHtml(p.name) }), tuneTitle = t('Wünsche feinjustieren');
    row.innerHTML = `<input value="${escapeHtml(p.name)}" maxlength="40" autocomplete="off" list="nameSuggest" aria-label="${t('Name Person {n}', { n: i + 1 })}">
      <select aria-label="${t('Typ von {name}', { name: escapeHtml(p.name) })}">${roleOptions(p)}${Object.entries(SM.PRESETS).map(([k, v]) => `<option value="${k}" ${k === SM.typeKey(p) && !roleOf(p) ? 'selected' : ''}>${lab(v.label)}</option>`).join('')}${SM.extraTypes(p)}</select>
      <button type="button" class="tunebtn" aria-expanded="${openTune.has(p)}" aria-label="${tuneLbl}" title="${tuneTitle}">⚙️</button>
      <button type="button" title="${t('Entfernen')}" aria-label="${t('{name} entfernen', { name: escapeHtml(p.name) })}">✕</button>`;
    row.children[0].oninput = e => { p.name = e.target.value; typingName = true; save(); };
    const dedupe = () => window.SMDedupe?.(row.children[0], p, people, save);
    row.children[0].onblur = () => { dedupe(); nameDone(); };
    // Enter im Namensfeld: neue Person darunter, Fokus dorthin
    row.children[0].onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); dedupe(); addPerson(); } };
    row.children[1].onchange = e => { const q = window.StayMatchTrip?.rolePerson?.(e.target.value); if (q) { p.type = q.type; if (p.type2 === p.type) delete p.type2; delete p.custom; if (q.custom) p.custom = q.custom; } else SM.setType(p, e.target.value); save(); renderPeople(); };
    row.children[2].onclick = () => { openTune.has(p) ? openTune.delete(p) : openTune.add(p); renderPeople(); };
    row.children[3].onclick = () => { offerUndo(t('{name} entfernt.', { name: p.name })); removePerson(i); };
    if (solo()) { row.classList.add('solo'); row.children[0].hidden = row.children[3].hidden = true; }
    else row.classList.add(SM.personColor(i)); // R6-297: Farbstreifen am Namen, gleiche Farbe wie in den Ergebnissen
    box.appendChild(row);
    window.SMTypes?.(box, row.children[1], p.name);
    box.appendChild(typeInfo(p, i));
    if (openTune.has(p)) box.appendChild(tunePanel(p, i));
    window.SMSleep?.(box, p, i, { save, renderPeople, solo: solo() });
    window.SMPeople?.(box, p, i, { save, renderPeople, movePerson, solo: solo() }); // Paar, Avatar, Reihenfolge: app-people.js
    $('people').appendChild(box);
  });
  const nb = at && $('people').children[at.box];
  if (nb) {
    const el = at.id ? document.getElementById(at.id) : nb.querySelectorAll(FOCUSABLE)[at.n];
    (el && !el.closest('[hidden]') ? el : nb.querySelector('.tunebtn')).focus({ preventScroll: true }); // z. B. „Auf Typ zurücksetzen“ verschwindet
  }
  updateBudget();
}
// R6-306: Kinder reisen mit, aber für niemanden zählen Spielplätze: Hinweis mit Knopf
const kidsCandidate = () => guests().k && !people.some(p => SM.weightsOf(p).kids >= 0.5) && people.find(p => !(p.veto || []).includes('kids') && !SM.isQuiet(p)); // „Ruhig“ bliebe sonst nicht ruhig
function kidsHint() {
  const p = kidsCandidate(), box = $('kidsHint');
  box.hidden = !p;
  if (!p) return;
  say(box.querySelector('span'), t('Kinder reisen mit, aber für niemanden zählen Spielplätze und andere Kinderorte. Soll jemand sie wichtig finden?'));
  say($('kidsFamily'), solo() ? t('Ja, Kinderorte berücksichtigen') : t('Ja, für {name}', { name: p.name }));
}
$('kidsFamily').onclick = () => {
  const p = kidsCandidate(); if (!p) return;
  offerUndo(solo() ? t('Kinderorte zählen jetzt mit.') : t('Kinderorte zählen jetzt für {name}.', { name: p.name }));
  p.custom = { ...SM.weightsOf(p), kids: 1 }; // nur dieses Gewicht, der Rest bleibt
  save(); renderPeople();
  $('people').querySelectorAll('.tunebtn')[people.indexOf(p)]?.focus(); // der Knopf selbst ist jetzt weg
};
// Airbnb: höchstens 16 Gäste (Erwachsene + Kinder) pro Unterkunft
function guestWarn() {
  kidsHint();
  const g = heads() + guests().k;
  $('peopleWarn').textContent = g > 16 ? t('{n} Gäste: Airbnb erlaubt meist nur 16 pro Unterkunft. Sucht dann zwei Unterkünfte nebeneinander.', { n: g }) : '';
}
// Indizes hinter der gelöschten Person rücken nach: „Beste für Lena“ und „Karte zeigt: Lena“ bleiben bei Lena
function removePerson(i) {
  const shift = v => v === i ? null : v > i ? v - 1 : v;
  const m = /^p:(\d+)$/.exec(state.sortMode); if (m) { const k = shift(+m[1]); setState({ sortMode: k == null ? 'fair' : `p:${k}` }); saveForm(); }
  const mw = $('mapWho'), k = /^\d+$/.test(mw.value) ? shift(+mw.value) : null;
  if (/^\d+$/.test(mw.value)) mw.innerHTML = `<option value="${k == null ? 'g' : k}"></option>`; // buildMapBar übernimmt den Wert
  people.splice(i, 1); save(); renderPeople();
  const xs = $('people').querySelectorAll('.person > button:nth-child(4):not([hidden])');
  (xs[Math.min(i, xs.length - 1)] || $('addPerson')).focus();
}
// Reihenfolge ändern (Ziehen oder Pfeiltasten): „Beste für Lena“ und „Karte zeigt: Lena“ bleiben bei Lena
function movePerson(from, to) {
  if (from === to || !people[from] || !people[to]) return false;
  const order = people.map((_, i) => i);
  order.splice(to, 0, ...order.splice(from, 1));
  const m = /^p:(\d+)$/.exec(state.sortMode); if (m) { setState({ sortMode: `p:${order.indexOf(+m[1])}` }); saveForm(); }
  const mw = $('mapWho');
  if (/^\d+$/.test(mw.value)) mw.innerHTML = `<option value="${order.indexOf(+mw.value)}"></option>`; // buildMapBar übernimmt den Wert
  people = order.map(i => people[i]); save(); renderPeople();
  return true;
}
// Kurzbeschreibung des Typs, dazu ein Info-Fenster mit den Gewichten (−10 bis +10, dieselben Werte wie die Regler)
function typeInfo(p, n) {
  const el = document.createElement('div'), open = openWhy.has(p), w = SM.weightsOf(p);
  const role = roleOf(p), kind = SM.isQuiet(p) ? t('🤫 Ruhig') : lab(SM.PRESETS[p.type].label), desc = role ? ROLE_T[role][1] + ' ' : p.custom && !SM.isQuiet(p) || p.type2 ? '' : SM.kindText(p) ? `${SM.kindText(p)} ` : `<b>${kind}</b>: ${TYPE_D[SM.typeKey(p)]} `;
  const word = v => v > 0 ? t('wichtig') : v < 0 ? t('stört') : t('egal');
  const rows = Object.entries(SM.CATEGORIES).map(([k, c]) => { const v = Math.round(w[k] * 10); return `<li>${lab(c.label)} <b>${v > 0 ? '+' : v < 0 ? '−' : ''}${Math.abs(v)}</b> <span class="muted">${word(v)}</span></li>`; }).join('');
  const aria = t('Gewichte von {name}', { name: escapeHtml(p.name) }), expl = t('Von −10 (stört) bis +10 (wichtig); ein Minus senkt Viertel mit vielen solchen Orten. Dieselben Werte stellt ⚙️ ein.');
  el.className = 'tinfo';
  el.innerHTML = `<p class="muted">${desc}<button type="button" class="link" aria-expanded="${open}" aria-controls="why-${n}">${t('Gewichte')}</button></p>` + (open ? `<div class="twhy" id="why-${n}" role="group" aria-label="${aria}"><p class="muted">${expl}</p><ul>${rows}</ul></div>` : '');
  el.querySelector('button').onclick = () => { openWhy.has(p) ? openWhy.delete(p) : openWhy.add(p); renderPeople(); $('people').querySelectorAll('.tinfo button')[n].focus(); };
  return el;
}
// Feinjustieren pro Person (R6-296): je Kategorie ein Chip „egal → wichtig → sehr wichtig → stört“, Grenzen „lieber nicht“ → „Nie“ (R6-298).
// Unter „Experte“: Regler (-10..+10) für dieselben Gewichte.
const vt = v => t('{n} von 10: {w}', { n: Math.round(v), w: v > 0 ? t('wichtig') : v < 0 ? t('stört') : t('egal') });
const STEPS = [[0, t('egal')], [0.5, t('wichtig')], [1, t('sehr wichtig')], [-0.7, t('stört')]];
const stepOf = v => v < 0 ? 3 : v >= 0.8 ? 2 : v > 0 ? 1 : 0;
const limitOf = (p, k) => (p.must || []).includes(k) ? 3 : (p.veto || []).includes(k) ? 2 : (p.soft || []).includes(k) ? 1 : 0;
const LIMITS = ['–', t('lieber nicht'), t('nie'), t('Muss')];
function tunePanel(p, n) {
  const who = escapeHtml(p.name), cats = Object.entries(SM.CATEGORIES);
  const el = document.createElement('div');
  el.className = 'tune';
  const shareOpt = x => `<option value="${x}" ${(p.mix || 50) === x ? 'selected' : ''}>${t('{n} % {typ}', { n: x, typ: lab(SM.PRESETS[p.type2].label) })}</option>`;
  const shareSel = p.type2 ? `<div class="trow mix"><label for="share-${n}">${t('Anteil')}</label><select id="share-${n}" data-share>${[20, 30, 40, 50, 60, 70, 80].map(shareOpt).join('')}</select></div>` : '';
  const wishLbl = t('Wünsche von {name}', { name: who }), limitLbl = t('Grenzen von {name}', { name: who });
  el.innerHTML = `<p class="muted">${t('Was ist {name} wichtig? Antippen wechselt: egal, wichtig, sehr wichtig, stört.', { name: who })}<span data-cust ${p.custom ? '' : 'hidden'}> ${t('<b>Eigene Werte</b> (Typ und Mischtyp gelten nicht mehr).')} <button type="button" class="link" data-reset>${t('Auf Typ zurücksetzen')}</button></span></p><p class="warn" data-warn role="status"></p><span class="sr" data-said role="status"></span>
    <div class="wchips" role="group" aria-label="${wishLbl}">${cats.map(([k]) => `<button type="button" class="wchip" data-w="${k}"></button>`).join('')}</div>
    <div class="trow mix"><label for="mix-${n}">${t('Mischtyp')}<small> ${t('überschrieben')}</small></label>
    <select id="mix-${n}" data-mix><option value="">${t('kein zweiter Typ')}</option>${Object.entries(SM.PRESETS).filter(([k]) => k !== p.type).map(([k, v]) => `<option value="${k}" ${k === p.type2 ? 'selected' : ''}>${t('plus {typ}', { typ: lab(v.label) })}</option>`).join('')}</select></div>${shareSel}
    <details data-limits ${openLimits.has(p) || p.veto || p.soft || p.must ? 'open' : ''}><summary>${t('Grenzen: „lieber nicht“, „Nie“ oder „Muss“')}</summary>
      <p class="muted">${t('Antippen wechselt. „Lieber nicht“ zieht bei viel davon Punkte ab, „Nie“ schließt das Viertel ganz aus.')} ${t('„Muss“ schließt Viertel ohne einen solchen Ort in 500 m aus.')} ${t('„Ab“ zählt die Orte im Umkreis.')}</p>
      <div class="wchips" role="group" aria-label="${limitLbl}">${cats.map(([k]) => `<button type="button" class="wchip limit" data-veto="${k}"></button>`).join('')}</div></details>
    <details data-expert ${openExpert.has(p) ? 'open' : ''}><summary>${t('Experte: Regler')}</summary>
      <div class="ends tend" aria-hidden="true"><span>← ${t('stört')}</span><span>${t('wichtig')} →</span></div>` +
    cats.map(([k, c]) => `<div class="trow"><label for="t-${k}-${n}">${lab(c.label)}</label><input type="range" id="t-${k}-${n}" data-k="${k}" min="-10" max="10" step="1"><output></output></div>`).join('') + '</details>';
  const paint = () => {
    const w = SM.weightsOf(p);
    el.querySelector('[data-cust]').hidden = !p.custom;
    for (const [k, c] of cats) {
      const b = el.querySelector(`[data-w="${k}"]`), i = stepOf(w[k]);
      b.dataset.s = i; b.innerHTML = `${lab(c.label)}: <b>${STEPS[i][1]}</b>`;
      const r = el.querySelector(`[data-k="${k}"]`), v = Math.round(w[k] * 10);
      r.value = v; r.setAttribute('aria-valuetext', vt(v)); r.nextElementSibling.textContent = v;
      const l = el.querySelector(`[data-veto="${k}"]`), m = limitOf(p, k), state = m === 1 || m === 2 ? t('{state} (ab {n})', { state: LIMITS[m], n: SM.vetoLimit(k, radius()) }) : LIMITS[m];
      l.dataset.l = m; l.innerHTML = m ? `${lab(c.label)}: <b>${state}</b>` : lab(c.label);
      l.setAttribute('aria-label', t('Grenze {cat} für {name}: {state}', { cat: lab(c.label), name: p.name, state: m ? state : t('keine') }));
    }
    say(el.querySelector('[data-warn]'), (p.veto || []).filter(k => w[k] > 0).map(k => t('{label} ist wichtig und zugleich „Nie“: Das „Nie“ gewinnt.', { label: lab(SM.CATEGORIES[k].label) })).join(' '));
  };
  if (!solo()) { // Gewicht im Schnitt (×2: Geburtstagskind)
    el.querySelector('.mix').insertAdjacentHTML('afterend', `<div class="trow mix"><label for="times-${n}">${t('Gewicht')}</label><select id="times-${n}" data-times>${[0.5, 1, 2, 3].map(x => `<option value="${x}" ${(p.times || 1) === x ? 'selected' : ''}>${x === 1 ? t('zählt wie alle') : x < 1 ? t('vielleicht dabei (zählt halb)') : t('zählt ×{n}', { n: x })}</option>`).join('')}</select></div>`);
    el.querySelector('[data-times]').onchange = e => { +e.target.value === 1 ? delete p.times : p.times = +e.target.value; save(); };
  }
  window.SMSea?.(el, p, save);
  el.querySelector('[data-mix]').onchange = e => { e.target.value ? p.type2 = e.target.value : delete p.type2; delete p.mix; delete p.custom; save(); renderPeople(); };
  el.querySelector('[data-share]')?.addEventListener('change', e => { +e.target.value === 50 ? delete p.mix : p.mix = +e.target.value; delete p.custom; save(); renderPeople(); });
  const setWeights = (w, keep) => { p.custom = SM.cleanWeights(w); paint(); save(true, keep); };
  el.querySelectorAll('[data-w]').forEach(b => {
    b.onclick = () => {
      const k = b.dataset.w;
      setWeights({ ...SM.weightsOf(p), [k]: STEPS[(+b.dataset.s + 1) % STEPS.length][0] });
      el.querySelector('[data-said]').textContent = b.textContent;
    };
  });
  el.querySelectorAll('input[type=range]').forEach(r => { r.oninput = () => setWeights({ ...SM.weightsOf(p), [r.dataset.k]: +r.value / 10 }, false); r.onchange = () => store.set('sm_people', people); }); // R6-243: speichern erst beim Loslassen
  // Eine Kategorie hat höchstens eine Grenze: –, „lieber nicht“, „Nie“, „Muss“ (der Reihe nach angetippt)
  el.querySelectorAll('[data-veto]').forEach(c => {
    c.onclick = () => {
      const k = c.dataset.veto, next = (limitOf(p, k) + 1) % LIMITS.length;
      for (const [key, at] of [['soft', 1], ['veto', 2], ['must', 3]]) {
        const set = new Set(p[key] || []); next === at ? set.add(k) : set.delete(k);
        p[key] = [...set]; if (!set.size) delete p[key];
      }
      paint(); save();
      el.querySelector('[data-said]').textContent = c.getAttribute('aria-label');
    };
  });
  for (const [sel, set] of [['[data-expert]', openExpert], ['[data-limits]', openLimits]]) { const d = el.querySelector(sel); d.addEventListener('toggle', () => { d.open ? set.add(p) : set.delete(p); }); }
  el.querySelector('[data-reset]').onclick = () => { delete p.custom; save(); renderPeople(); };
  paint();
  return el;
}
function save(own = true, keep = true) {
  if (own) endSticky();
  if (own && $('undo').hidden) undoStack.length = 0; // Hinweis abgelaufen und neu geändert: Strg+Z soll das nicht überschreiben
  if (keep) store.set('sm_people', people);
  kidsHint();
  rescore();
  // Änderungen gelten ab jetzt: alten Teilen-Link aus der Adresszeile nehmen, sonst überschreibt ein Neuladen die Eingaben
  if (own && location.hash.startsWith('#t=')) history.replaceState(null, '', location.pathname + location.search);
}

// R6-291: Gruppe aus einem anderen Tab übernehmen, ohne sie zurückzuschreiben (leer = dort gelöscht)
function syncPeople(list) {
  const next = list.length ? list : [{ name: t('Du'), type: 'sights' }];
  if (JSON.stringify(next) === JSON.stringify(people)) return;
  next.forEach((p, i) => { for (const set of [openTune, openWhy, openExpert, openLimits]) if (people[i] && set.has(people[i])) set.add(p); });
  const fields = () => [...$('people').querySelectorAll('input, select, button')], at = fields().indexOf(document.activeElement);
  people = next; undoSnap = null; $('undo').hidden = true; // ein Rückgängig brächte den alten Stand zurück
  dropShareHash(); renderPeople(); rescore();
  if (at >= 0) fields()[at]?.focus();
}
function budgetNums() {
  return SM.budgetSplit(budgetVal(), $('budgetMode').value, SM.nights($('checkin').value, $('checkout').value), heads());
}
const LUX_ROOM_NIGHT = 150; // darunter ist Hotel-Stil pro Nacht und Zimmer meist knapp (Schätzung)
// Mit Luxus-Wunsch blendet die Airbnb-Suche Unterkünfte unter dem halben Budget aus
// Zwei je Schlafzimmer; Kinder zählen mit (Babys nicht, sie sind für Airbnb keine Gäste)
const bedroomsFor = (adults, kids = guests().k) => Math.max(1, Math.ceil((adults + kids) / 2));
// Gäste und Budget, wie sie in die Ansicht eingehen: Kopfzeile und Airbnb-Links lesen nur state.lastView.stay, nicht das Formular
const stayNow = () => ({ ...guests(), budget: budgetNums() });
const luxMinNight = perNight => wishes.includes('luxury') ? Math.round(perNight / 2) : 0;
function updateBudget() {
  guestWarn();
  window.SMBudgetSync?.(); // Schieberegler (app-budget.js) folgt dem Feld, auch wenn der Code es setzt
  const b = budgetNums(), { k: kids, y: babys } = guests();
  const none = $('budget').value === ''; // nichts eingetragen: weder Rechnung noch Warnung
  const warn = !b.n || none ? '' : b.total === 0 ? t('Budget 0: In der Airbnb-Suche wird dann kein Preisfilter gesetzt.')
    : b.perPersonNight < inCur(25) ? t('⚠ Unter {m} pro Person und Nacht wird es in den meisten Städten knapp.', { m: money(inCur(25)) })
    : wishes.includes('luxury') && b.perNight / Math.max(1, Math.ceil(heads() / 2)) < inCur(luxRoomNight()) ? t('⚠ Für Hotel-Stil knapp: unter {m} pro Nacht und Zimmer.', { m: money(inCur(luxRoomNight())) }) : '';
  $('budgetInfo').innerHTML = (b.n
    ? none ? nightsTxt(b.n) : `${nightsTxt(b.n)} · ${t('{m} pro Nacht', { m: money(b.perNight) })}${solo() ? '' : ` · ${t('{m} pro Person', { m: money(b.perPerson) })} · ${t('{m} pro Person und Nacht', { m: money(b.perPersonNight) })}`}`
    : t('Zeitraum wählen')) + ($('fees').checked && b.perNight ? '<div>' + t('Die Airbnb-Suche filtert bis {m} pro Nacht (Gebühren abgezogen).', { m: money(searchNight(b.perNight)) }) + '</div>' : '') + (luxMinNight(searchNight(b.perNight), wishes) ? '<div>' + t('Mit Luxus sucht Airbnb erst ab {m} pro Nacht.', { m: money(luxMinNight(searchNight(b.perNight), wishes)) }) + '</div>' : '') + (warn ? `<div class="warn">${warn}</div>` : '') + '<div>' + t('Das Budget filtert nur die Airbnb-Suche, die Viertel-Wertung ändert es nicht.') + '</div>';
  $('bedsLabel').textContent = t('Mindestens {n} Schlafzimmer in die Airbnb-Suche übernehmen', { n: bedroomsFor(heads(), kids) }) + (kids + babys ? ' ' + (kids + babys > 1 ? t('({n} Kinder zählen als Gäste auf Airbnb mit)', { n: kids + babys }) : t('(1 Kind zählt als Gast auf Airbnb mit)')) : '');
}
// Nur Links und Kopfzeile neu setzen, wenn sich Budget/Zeitraum/Gäste ändern (die Wertung bleibt gleich)
// Nur Airbnb-Links tauschen: offene Aufschlüsselung und Fokus bleiben erhalten
function refreshLinks() {
  updateBudget(); saveForm(); updateDates();
  if (!state.lastView) return;
  if (SM.seasonChanged($, FLEX, state.lastData) || stayKey() !== state.stayKey) return compute(); // anderer Reisemonat oder andere Gewichte
  state.lastView.stay = stayNow();
  saveTrip(state.lastData.geo, state.lastView.byTotal, state.lastView.ppl); renderHead();
  wishes.includes('luxury') ? renderResults() : refreshHrefs(); // R6-317: die Budget-Passung auf den Karten folgt dem Budget
}
function refreshHrefs() {
  state.lastView.ranked.forEach((a, i) => {
    const l = document.querySelector(`#area-${i} a.btn`); if (l) l.href = airbnbFor(a);
    const o = document.querySelector(`#area-${i} .others`); if (o) o.innerHTML = SM.otherSearchesHtml(othersFor(a), a.name);
  });
  dispatchEvent(new Event('staymatch:links'));
}
let linkTimer = null;
['checkin', 'checkout', 'budget', 'kids', 'babys', 'pets', 'seniors'].forEach(id => $(id).addEventListener('input', () => { updateBudget(); clearTimeout(linkTimer); linkTimer = setTimeout(refreshLinks, 300); }));
// Fokussiertes Zahlenfeld ändert sich sonst beim Scrollen mit dem Mausrad
document.querySelectorAll('input[type=number]').forEach(el => el.addEventListener('wheel', () => el.blur(), { passive: true }));
$('budgetMode').addEventListener('change', () => {
  const v = budgetVal(), to = $('budgetMode').value;
  if (v) $('budget').value = SM.convertBudget(v, bmPrev, to, SM.nights($('checkin').value, $('checkout').value), heads());
  bmPrev = to; refreshLinks();
  if (v) $('budgetInfo').insertAdjacentHTML('afterbegin', `<div class="warn">${t('Umgerechnet: {from} → {to} ({mode}).', { from: money(v), to: money(budgetVal()), mode: $('budgetMode').selectedOptions[0].text })}</div>`);
});
$('beds').addEventListener('change', refreshLinks);
$('fees').addEventListener('change', refreshLinks);
$('currency').addEventListener('change', () => { refreshLinks(); flushTrip(); }); // der Betrag bleibt, er gilt in der gewählten Währung
$('radius').addEventListener('change', () => { saveForm(); renderPeople(); rescore(); }); // die Grenzen im ⚙️-Feld hängen am Umkreis
['maxcenter', 'maxtransit', 'minfood', 'onlyBeach', 'onlySubway'].forEach(id => $(id).addEventListener('change', () => { saveForm(); setState({ shown: 8 }); rescore(); }));
// Ankerpunkt (optional, z. B. „Hauptbahnhof“ oder „Flughafen“): wird in der gesuchten Stadt gesucht; die Nähe zählt zu 20 % in die Wertung,
// dazu der Ankunftswert mit Gepäck. Ohne Treffer bleibt er aus (Hinweis), die Suche selbst scheitert nie daran.
let anchorPt = null, anchorCtrl = null;
const anchorKey = () => state.lastData ? `${state.lastData.q}|${(+state.lastData.geo.lat).toFixed(2)},${(+state.lastData.geo.lon).toFixed(2)}` : ''; // Stadtname und gewählter Treffer
const anchorOk = () => !!anchorPt && anchorPt.k === anchorKey() && anchorPt.text === $('anchor').value.trim();
async function resolveAnchor(quiet, outer) {
  const txt = $('anchor').value.trim(), info = $('anchorInfo'), err = $('anchorErr');
  err.textContent = '';
  if (anchorCtrl) anchorCtrl.abort();
  if (!txt || !state.lastData) { anchorPt = null; info.textContent = txt ? t('Gilt ab der nächsten Suche.') : ''; if (!quiet) rescore(); return; }
  if (anchorOk()) { if (!quiet) rescore(); return; }
  const ctrl = anchorCtrl = new AbortController(), stop = () => ctrl.abort(), timer = setTimeout(stop, 8000); // Abbruch der Suche und Zeitgrenze beenden auch diese Abfrage
  if (outer) outer.addEventListener('abort', stop, { once: true });
  info.textContent = t('Suche Ankerpunkt …');
  try {
    const hits = (await geocode(`${txt}, ${state.lastData.geo.name}`, ctrl.signal)).map(h => C.geoFromNominatim(h)).filter(Boolean);
    const near = hits.find(h => C.distM(h, state.lastData.geo) < 40000) || null; // nur Treffer in der Nähe der Stadt
    anchorPt = near ? { k: anchorKey(), text: txt, lat: near.lat, lon: near.lon, name: near.name } : null;
    if (anchorPt) store.set('sm_anchor', anchorPt);
    info.textContent = near ? t('Ankerpunkt: {name}', { name: near.name }) : '';
    if (!near) err.textContent = t('Ankerpunkt nicht gefunden – ohne ihn gerechnet.');
  } catch (e) {
    if (outer && outer.aborted) return; // Suche abgebrochen: nichts mehr tun
    if (ctrl !== anchorCtrl) return; // eine neuere Abfrage hat übernommen
    anchorPt = null; info.textContent = ''; err.textContent = t('Ankerpunkt nicht gefunden – ohne ihn gerechnet.');
  } finally { clearTimeout(timer); if (outer) outer.removeEventListener('abort', stop); }
  if (!quiet) rescore();
}
$('anchor').addEventListener('change', () => { saveForm(); setState({ shown: 8 }); resolveAnchor(false); });
function updateFair() { const f = Math.round(fairness * 100); const v = { f, avg: 100 - f }; $('fairOut').textContent = people.length < SM.BIG_GROUP ? t('{f} % unzufriedenste Person · {avg} % Schnitt', v) : t('{f} % zwei Unzufriedenste · {avg} % Schnitt', v); $('fair').value = f; $('fair').setAttribute('aria-valuetext', $('fairOut').textContent); $('fairWrap').hidden = solo(); } // R6-320: allein ohne Wirkung
$('fair').addEventListener('input', () => { fairness = SM.cleanFairness(+$('fair').value / 100); updateFair(); rescore(); });
$('fair').addEventListener('change', () => store.set('sm_fair', fairness));
updateFair();
function addPerson() {
  if (people.length >= 30) return; // mehr lehnt der Teilen-Link ab
  people.push(...window.SMNumberNames([{ name: t('Person {n}', { n: people.length + 1 }), type: 'chill' }], people));
  save(); renderPeople();
  const inputs = $('people').querySelectorAll('.person input'); const last = inputs[inputs.length - 1];
  if (last) { last.focus(); last.select(); }
}
$('addPerson').onclick = addPerson;
$('example').onclick = () => {
  offerUndo(t('Beispiel geladen.'));
  people = [{ name: 'Party 1', type: 'party' }, { name: 'Party 2', type: 'party' }, { name: 'Chill 1', type: 'chill' }, { name: 'Chill 2', type: 'chill' }, { name: 'Sights', type: 'sights' }];
  save(); renderPeople();
};
// add = anhängen statt ersetzen
function takePaste(add) {
  const list = SM.parseGroup($('paste').value).map(SM.cleanPerson).filter(Boolean);
  if (!list.length) { $('pasteMsg').textContent = t('Kein Name erkannt. Beispiel: Lena Party, Tom Chill'); return; }
  const taken = add ? list.slice(0, Math.max(0, 30 - people.length)) : list, left = list.length - taken.length;
  $('pasteMsg').textContent = left ? t('{n} Personen passen nicht mehr dazu (höchstens 30).', { n: left }) : '';
  if (!taken.length) return;
  offerUndo(add ? t('{n} Personen aus dem Text hinzugefügt.', { n: taken.length }) : t('{n} Personen aus dem Text übernommen.', { n: taken.length }));
  people = add ? [...people, ...window.SMNumberNames(taken, people)] : window.SMNumberNames(taken, []); $('paste').value = ''; save(); renderPeople();
}
$('pasteGo').onclick = () => takePaste(false);
$('pasteAdd').onclick = () => takePaste(true);
// R6-273: Gegenstück zum Einfügen. Ohne Zwischenablage landet der Text markiert im Feld.
$('pasteCopy').onclick = async () => {
  const text = SM.groupText(people);
  try { await navigator.clipboard.writeText(text); $('pasteMsg').textContent = t('✅ Text kopiert. Eigene Regler und „Nie“ stehen nicht darin.'); }
  catch { $('paste').value = text; $('paste').select(); $('pasteMsg').textContent = t('Kopieren nicht möglich. Kopiere den Text aus dem Feld.'); }
};
// ---- Gespeicherte Gruppen ----
// Gespeicherte Vorlagen nie blind benutzen: kaputte Einträge verwerfen, sonst steht die ganze App
const TPL_MAX = 20; // gespeicherte Auswahlen; die älteste fällt heraus, mit Hinweis
const groups = () => arr(store.get('sm_groups', []), TPL_MAX).filter(g => g && typeof g.name === 'string' && Array.isArray(g.people) && g.people.some(SM.cleanPerson));
// Automatische Sicherung der eigenen Gruppe (vor einem Teilen-Link) liegt getrennt von den selbst verwalteten Gruppen: kein Verdrängen, kein Überschreiben
const prevGroup = () => { const g = store.get('sm_prevgroup', null); return g && typeof g.name === 'string' && Array.isArray(g.people) && g.people.some(SM.cleanPerson) ? g : null; };
function renderTpl() {
  const p = prevGroup();
  $('tpl').innerHTML = '<option value="">' + t('Auswahl …') + '</option>' + groups().map((g, i) => `<option value="${i}">${escapeHtml(g.name)} (${g.people.length})</option>`).join('')
    + (p ? `<option value="prev">${escapeHtml(p.name)} (${p.people.length})</option>` : '');
}
let tplLast = null, tplLastPrev = false;
const tplUnsure = () => { delete $('tplDel').dataset.sure; $('tplDel').textContent = t('Auswahl löschen'); };
$('tpl').onchange = () => {
  tplUnsure();
  const isPrev = $('tpl').value === 'prev', g = isPrev ? prevGroup() : groups()[+$('tpl').value];
  if (!g) return;
  const list = (g.people || []).map(SM.cleanPerson).filter(Boolean);
  if (!list.length) return;
  offerUndo(t('Auswahl „{name}“ geladen.', { name: g.name })); people = list; save(); renderPeople();
  tplLast = g.name; tplLastPrev = isPrev; $('tpl').value = ''; // dieselbe Auswahl lässt sich gleich nochmal laden; Löschen merkt sich den Namen
};
$('tplSave').onclick = () => {
  // Eingabefeld statt prompt(): In-App-Browser (Instagram, WhatsApp) unterdrücken Dialoge
  tplUnsure();
  const name = ($('tplName').value.trim() || people.slice(0, 3).map(p => p.name).join(', ')).slice(0, 40);
  const l = groups(), same = l.findIndex(g => g.name === name);
  if (same >= 0) l.splice(same, 1); // gleicher Name: ersetzen statt doppelt anlegen
  const next = [...l, { name, people: clone(people) }], gone = next.splice(0, Math.max(0, next.length - TPL_MAX));
  store.set('sm_groups', next); renderTpl();
  $('tplName').value = ''; $('tplMsg').textContent = (same >= 0 ? t('„{name}“ ersetzt.', { name }) : t('„{name}“ gespeichert.', { name }))
    + (gone.length ? ' ' + t('Die älteste Auswahl „{name}“ wurde dafür entfernt (höchstens {n}).', { name: gone[0].name, n: TPL_MAX }) : '');
};
$('tplDel').onclick = () => {
  // Ohne confirm(): erster Klick fragt nach, zweiter löscht die zuletzt geladene Auswahl
  const b = $('tplDel'), l = groups(), pg = prevGroup(), g = tplLastPrev ? (pg && pg.name === tplLast ? pg : null) : l.find(x => x.name === tplLast);
  if (!g) { $('tplMsg').textContent = l.length ? t('Erst eine Auswahl laden, dann löschen.') : t('Noch nichts gespeichert.'); return; }
  if (!b.dataset.sure) { b.dataset.sure = '1'; b.textContent = t('„{name}“ wirklich löschen?', { name: g.name }); return; }
  if (g === pg) store.set('sm_prevgroup', null); else store.set('sm_groups', l.filter(x => x !== g));
  renderTpl(); tplLast = null; tplLastPrev = false;
  delete b.dataset.sure; b.textContent = t('Auswahl löschen'); $('tplMsg').textContent = t('„{name}“ gelöscht.', { name: g.name });
};
renderTpl();
// Kurzbeschreibung der Typen (aus den Gewichten erzeugt, damit sie nie von der Wertung abweicht)
$('typeInfo').innerHTML = '<ul>' + SM.typeSummary().map(([l, d]) => `<li><b>${l.replace(/^(\p{Extended_Pictographic}\S*)/u, '<span aria-hidden="true">$1</span>')}</b>: ${d}</li>`).join('') + '</ul><p>' + t('Mit ⚙️ an jeder Person stellst du alles einzeln ein oder mischst zwei Typen.') + '</p>';
// Schnellwahl beliebter Ziele
// Städte stehen einmal in app.html (Kacheln), die Schnellwahl entsteht daraus
$('cityChips').innerHTML = [...document.querySelectorAll('#destGrid .dcard')].map(b => `<button type="button" data-city="${escapeHtml(b.dataset.city)}">${escapeHtml((b.querySelector('b') || b).textContent.trim() || b.dataset.city)}</button>`).join('');
$('destGrid').onclick = e => { const b = e.target.closest('.dcard'); if (b) { $('city').value = b.dataset.city; dropShareHash(); saveForm(); window.scrollTo({ top: 0, behavior: reduceMotion() ? 'auto' : 'smooth' }); run(); } };
$('cityChips').onclick = e => { const b = e.target.closest('button'); if (b) { $('city').value = b.dataset.city || b.textContent; dropShareHash(); saveForm(); run(); } };

// Fehler, bei denen „Nochmal versuchen“ nichts bringt (sprachunabhängig markiert, nicht am Text erkannt)
const noRetry = m => SM.failure('empty', m, { noRetry: true });
// Netzfehler von fetch (TypeError) bekommen hier ihre Klasse; alles andere geht unverändert weiter
const netFail = e => { throw e instanceof TypeError ? SM.failure('network', e.message) : e; };
// Eine Stelle für die Anzeige: Fehlerklasse → Text. Nur ein Netzfehler hat einen eigenen Text; sonst gilt der Text des Werfers.
// Blockiert die Content-Security-Policy einen Abruf, wirft fetch denselben TypeError wie bei einem Netzfehler; nur das Ereignis verrät den Unterschied
let cspBlock = null;
document.addEventListener('securitypolicyviolation', ev => { if (ev.violatedDirective && ev.violatedDirective.startsWith('connect-src')) cspBlock = { at: Date.now(), host: String(ev.blockedURI || '').replace(/^https?:\/\//, '').split('/')[0].slice(0, 80) }; });
const errorText = e => {
  if (SM.errorKind(e) !== 'network') return e.message;
  if (cspBlock && Date.now() - cspBlock.at < 60000) return t('Der Browser hat einen Abruf blockiert (Sicherheitsrichtlinie, {host}). Das ist kein Netzfehler. Bitte melde es uns.', { host: cspBlock.host || '?' });
  return t('Keine Verbindung zum Kartendienst. Internet prüfen und nochmal versuchen.');
};
// Nutzungsregeln von Nominatim: höchstens 1 Anfrage pro Sekunde, Ergebnisse zwischenspeichern (hier: solange die Seite offen ist)
const GEO_GAP_MS = 1100, geoCache = new Map();
let geoNext = 0;
async function nominatim(city, signal) {
  const url = C.nominatimUrl(city, LANG, 5); // Sprache als Parameter, wie beim Vorabladen (gleiche Stadtnamen)
  if (geoCache.has(url)) return geoCache.get(url);
  while (Date.now() < geoNext) await new Promise(ok => setTimeout(ok, geoNext - Date.now()));
  if (signal.aborted) throw new DOMException('Abgebrochen', 'AbortError');
  geoNext = Date.now() + GEO_GAP_MS;
  const r = await fetch(url, { signal });
  if (!r.ok) throw SM.failure('server', t('Ortssuche gerade nicht erreichbar ({status}) – bitte gleich nochmal versuchen.', { status: r.status }));
  const results = await r.json();
  geoCache.set(url, results);
  return results;
}
const GEOCODE_MS = 15000; // R6-238: sonst hängt „Schritt 1 von 3“ (ohne AbortSignal.any: ältere Browser)
async function geocode(city, signal, accept) { // accept: nur solche Treffer (Reiseziel); der Ankerpunkt sucht auch Bahnhöfe
  const ctrl = new AbortController(), stop = () => ctrl.abort();
  let late = false;
  const timer = setTimeout(() => { late = true; stop(); }, GEOCODE_MS);
  if (signal) { if (signal.aborted) stop(); signal.addEventListener('abort', stop); }
  let results;
  try {
    results = await nominatim(city, ctrl.signal);
  } catch (e) {
    if (late) throw SM.failure('server', t('Die Ortssuche antwortet nicht – bitte gleich nochmal versuchen.'));
    netFail(e);
  } finally { clearTimeout(timer); if (signal) signal.removeEventListener('abort', stop); }
  const choices = SM.placeChoices(results, 4, accept);
  if (!choices.length) {
    const [top] = SM.placeChoices(results);
    throw noRetry(!top ? t('Stadt nicht gefunden') : SM.isRegion(top) ? t('Bitte eine Stadt eingeben. „{name}“ ist ein ganzes Land oder eine Region.', { name: city })
      : t('Bitte eine Stadt eingeben. „{name}“ ist eine Straße oder ein einzelner Ort.', { name: city }));
  }
  return choices;
}
// Zentrum und Suchfläche: Logik und Mindestgröße stehen in shared/core.js
const geoFrom = res => C.geoFromNominatim(res);

const overpass = (bbox, outer, onTry, onBytes) => SM.overpassFetch(bbox, outer, onTry, { onBytes, proxy: location.protocol === 'https:' && '/api/overpass' });

// Vorab geladene Städte (scripts/prefetch-cities.mjs → web/data/). Der Index wird nur einmal geladen.
const normCity = C.normCity;
let indexPromise = null, indexData = null;
// Kanonischer Städteschlüssel (Dateiname der Vorab-Stadt): „Rom“, „Roma“ und „Rom, Italien“ teilen Favoriten und Stimmen. Unbekannte Städte: normierter Text.
// hasOwn: ein Stadtname wie „constructor“ darf keine Objekt-Eigenschaft treffen (R6-209)
const cityFile = (idx, c) => SM.cityKeys(c).map(k => Object.hasOwn(idx, k) ? idx[k] : null).find(Boolean);
const cityId = c => { const f = indexData && cityFile(indexData, c); return f ? String(f).replace(/\.json$/, '') : normCity(c); };
const fetchIndex = () => fetch('/data/index.json').then(r => { if (!r.ok) throw new Error(r.status); return r.json(); });
const loadIndex = () => indexPromise = indexPromise || fetchIndex()
  .catch(e => { indexPromise = null; throw e; }); // beim nächsten Mal neu versuchen
// R6-241: Zeigt jemand auf eine Stadt (Maus, Fokus, Finger) oder tippt sie ein, lädt der Browser ihre Daten schon vor. Nicht im Datensparmodus.
// Eigener Index: ein offline vorgewärmter alter Stand darf der Suche (und damit migrateKeys) nicht untergeschoben werden.
const warmed = new Set();
let warmIndex = null;
async function warmCity(city) {
  if (!city || navigator.connection?.saveData) return;
  try {
    const file = cityFile(await (indexPromise || (warmIndex = warmIndex || fetchIndex())), city);
    if (!file || warmed.has(file)) return;
    warmed.add(file);
    document.head.appendChild(Object.assign(document.createElement('link'), { rel: 'prefetch', href: '/data/' + file }));
  } catch { warmIndex = null; } // nur Vorwärmen: die Suche meldet Fehler selbst
}
for (const type of ['pointerover', 'focusin']) for (const id of ['destGrid', 'cityChips']) $(id).addEventListener(type, e => { const b = e.target.closest('button[data-city]'); if (b) warmCity(b.dataset.city); });
$('city').addEventListener('change', () => warmCity($('city').value.trim()));
async function prefetched(city, signal) {
  try {
    const idx = await loadIndex();
    indexData = idx;
    const file = cityFile(idx, city);
    if (!file) return null;
    const r = await fetch('/data/' + file, { signal });
    if (!r.ok) throw new Error(r.status);
    const d = await r.json();
    // Datei aus älterem Format: eine fehlende Spalte zählte ihre Kategorie still als null
    const missing = C.FIELDS.filter(f => !d.fields.includes(f) && !C.OPTIONAL_FIELDS.includes(f)); // nur Anzeige-Spalten (R5-163) dürfen fehlen
    if (missing.length) throw new Error('Spalten fehlen: ' + missing.join(', '));
    return SM.fromFile(d);
  } catch (e) {
    if (signal && signal.aborted) throw e;
    console.warn('Vorab-Daten nicht lesbar, lade live', e); if (setBusy.note) setBusy.note(t('Vorab-Daten nicht lesbar, lade live.')); return null;
  }
}

// Ergebnis pro Stadt einen Tag lang im Browser merken (spart die langsame Abfrage)
const CACHE = 'sm_osm4_'; // Version 4: Zeilen als Text (R7-165); ältere Einträge mit Arrays bleiben lesbar
// Die Zeilen liegen als Text (R7-165): je Wert nur ein Trennzeichen, leere Spalten am Ende fallen weg. So ist der Eintrag
// etwa halb so groß wie Arrays oder Objekte. Die Trennzeichen (Private-Use) schreibt JSON ohne Zusatzzeichen.
const COL = '\uE000', ROW = '\uE001';
const CACHE_FRESH = 864e5, CACHE_KEEP = 30 * 864e5; // frisch: ein Tag; als Rückfall bei Serverausfall: 30 Tage
async function cacheGet(k, maxAge = CACHE_FRESH) {
  try {
    const c = await SMCache.get(k); // IndexedDB, siehe city-cache.js
    if (!c || !(Date.now() - c.t < maxAge)) return null;
    const rows = typeof c.text === 'string' ? (c.text ? c.text.split(ROW).map(l => l.split(COL)) : []) : c.rows; // rows: vor R7-165 gespeichert
    return Array.isArray(rows) ? { t: c.t, b: c.b, rows: C.rowsToTags(c.fields, rows) } : null;
  } catch { return null; }
}
// Speichert die Zeilen als Text (R7-165) in IndexedDB; Platz wie bisher nicht mehr über localStorage begrenzt
const cacheSet = (k, rows, n, b) => {
  const line = r => C.FIELDS.map(f => String(r[f] ?? '').replace(/[\uE000\uE001]/g, '')).join(COL).replace(/\uE000+$/, '');
  return SMCache.set(k, { t: Date.now(), n, b, fields: C.FIELDS, text: rows.map(line).join(ROW) }).catch(e => console.debug(e));
};

// alte Versionen und abgelaufene Städte entfernen (sonst bleiben sie liegen, bis der Speicher voll ist)
SMCache.prune(CACHE_KEEP).catch(e => console.debug(e));

const CMP_MAX = 4;
const radius = () => +$('radius').value || C.RADIUS.area;
const MAP_DOTS_MAX = 1500; // Orte als Punkte auf der Karte

let runCtrl = null, tick = null, ldShow = null, ldPrev = null;
const LD_TIPS = [...$('ldTips').children].map(li => li.textContent);
const LD_SLOW = 75; // ab so vielen Sekunden ohne Daten: Hinweis, dass OpenStreetMap ausgelastet ist
function setBusy(on, msg, ttl0) {
  $('go').disabled = on; $('cancel').hidden = !on; clearInterval(tick); clearTimeout(ldShow);
  $('results').setAttribute('aria-busy', String(on)); $('results').classList.toggle('dim', on && !!$('results').innerHTML); $('results').inert = on;
  if (!on) {
    $('loader').hidden = true; $('status').classList.remove('sr');
    if (ldPrev && !$('results').innerHTML.trim()) { $('intro').hidden = ldPrev[0]; $('dest').hidden = ldPrev[1]; }
    ldPrev = null; return;
  }
  const t0 = Date.now(); let base = msg, title = ttl0 || msg, step = 1, t2 = 0, slow = false, got = 0, tipI = Math.floor(Math.random() * LD_TIPS.length);
  setBusy.set = (m, n, live, ttl) => { base = m; title = ttl || m; if (n && n !== step) { step = n; if (n === 2) { t2 = Date.now(); slow = !!live; } } draw(); };
  setBusy.note = m => { $('ldNote').textContent = m; };
  // Empfangene Bytes statt geschätzter Restzeit. Maximum: parallel gefragte Server zählen jeder für sich
  setBusy.bytes = n => { got = Math.max(got, n); if (step === 2 && slow) amount(); };
  const amount = () => { $('ldTime').textContent = `${(got / 1e6).toLocaleString(LOC, { maximumFractionDigits: 1 })} MB`; $('ldUnit').textContent = t('empfangen'); };
  $('ldNote').textContent = '';
  const fmt = s => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
  const draw = () => {
    const s = Math.round((Date.now() - t0) / 1000);
    // Sekunden nur alle 15 s in die Live-Region: Screenreader lesen sonst jede Sekunde vor
    const st = s % 15 === 0 ? `${base} (${s} s)` : base;
    if ($('status').textContent !== st) $('status').textContent = st;
    $('ldTitle').textContent = title;
    [...$('ldSteps').children].forEach((li, i) => { li.className = i + 1 < step ? 'ok' : i + 1 === step ? 'on' : ''; });
    const live = step === 2 && slow; // Dauer unbekannt: der Ring dreht sich, statt Fortschritt vorzutäuschen
    $('ldRing').classList.toggle('spin', live);
    $('ldRing').style.strokeDashoffset = String(100 - (live ? 25 : step === 1 ? 6 : step === 2 ? 50 : 95));
    if (live && got) amount();
    else { $('ldTime').textContent = fmt(s); $('ldUnit').textContent = t('vergangen'); }
    if (live && !got && !$('ldNote').textContent && Date.now() - t2 >= LD_SLOW * 1000) $('ldNote').textContent = t('OpenStreetMap ist gerade gut ausgelastet. Die Daten kommen gleich.');
    if (s % 7 === 0) { const el = $('ldTip'); el.textContent = '💡 ' + LD_TIPS[tipI++ % LD_TIPS.length]; }
  };
  draw(); tick = setInterval(draw, 1000);
  // Erst nach kurzer Zeit zeigen: vorgeladene Städte sind sofort fertig und sollen nicht flackern
  ldShow = setTimeout(() => {
    ldPrev = [$('intro').hidden, $('dest').hidden];
    $('intro').hidden = true; $('dest').hidden = true; $('loader').hidden = false; $('status').classList.add('sr');
    $('loader').scrollIntoView({ block: 'nearest', behavior: reduceMotion() ? 'auto' : 'smooth' });
  }, 400);
}
$('cancel').onclick = () => { if (runCtrl) runCtrl.abort(); };
// R6-279: Fehler und „nicht gefunden“ stehen in der role=alert-Zeile (sofort vorgelesen); die Statuszeile wird dabei leer
function showAlert(msg) { $('errMsg').textContent = msg; if (msg) { const st = $('status'); st.classList.remove('sr'); st.textContent = ''; } }
function showError(msg, retry = true) { showAlert(t('Fehler: {msg}', { msg })); $('retry').hidden = !retry; }

// Bildschirm anlassen, solange live geladen wird (R6-290): im Hintergrund hält das Handy den Abruf an.
// Beim Verlassen des Tabs gibt der Browser die Sperre selbst frei, darum bei der Rückkehr neu anfordern. Ohne Wake Lock passiert nichts.
function keepAwake() {
  let lock = null, done = false;
  const get = async () => {
    if (done || document.visibilityState !== 'visible' || !navigator.wakeLock) return;
    try { const l = await navigator.wakeLock.request('screen'); if (done) await l.release(); else lock = l; } catch {} // z. B. Stromsparmodus
  };
  document.addEventListener('visibilitychange', get);
  get();
  return () => { done = true; document.removeEventListener('visibilitychange', get); if (lock) lock.release().catch(() => {}); };
}

// Schritt-Meldung für die Statuszeile; der kurze Titel steht in der Ladeanzeige
const stepMsg = (n, title, slow) => t('Schritt {n} von 3: {txt}', { n, txt: slow ? t('{txt}, kann bis zu 2 Minuten dauern', { txt: title }) : title });
// Vorab-Daten, die älter sind, bekommen einen Hinweis mit Angebot zum Live-Laden (R6-199)
const PRE_OLD = 120 * 864e5;
// Hinweis über den Ergebnissen: andere Stadt im Feld, älterer Rückfallstand oder alte Vorab-Daten
function renderStale() {
  const box = $('stale'), L = state.lastData, other = !!L && cityId($('city').value) !== L.input;
  const age = L && !L.staleNote && L.oldSince ? t('Diese Daten sind vom {date} und damit über 4 Monate alt.', { date: new Date(L.oldSince).toLocaleDateString(LOC) }) : '';
  const pseudo = L && L.areas.some(a => a.pseudo) ? t('OpenStreetMap kennt hier keine Viertel. Wir vergleichen stattdessen Gegenden rund um bekannte Orte.') : '';
  const text = !L ? '' : other ? t('Die Ergebnisse unten gehören zu „{city}“. Mit „Passende Viertel finden“ suchst du die neue Stadt.', { city: L.geo.name })
    : [pseudo, L.staleNote || age].filter(Boolean).join(' ');
  box.hidden = !text;
  if (box.dataset.text === text) return; // Live-Region: nur bei neuem Inhalt ansagen, Fokus auf dem Knopf bleibt
  box.dataset.text = text; box.textContent = text;
  if (age && !other) {
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'link'; b.textContent = t('Jetzt live laden');
    b.onclick = () => run(null, false, null, true);
    box.append(' ', b);
  }
}
// 1. Daten laden. null: mehrere Orte gefunden, die Person wählt erst.
async function loadData(city, pick, signal, ready, live) {
  // 1) vorab geladene Stadt (sofort, ohne Anfrage an OpenStreetMap-Server)
  let geo, rows = null, at = Date.now(), staleNote = '', cacheKey = null, moved;
  if (ready && !indexData) indexData = await loadIndex().catch(() => null); // sonst bekäme eine Vorab-Stadt nach dem Neuladen einen anderen Speicherschlüssel
  const pre = ready || (pick || live ? null : await prefetched(city, signal));
  let meta = null;
  if (pre) { geo = pre.geo; rows = pre.rows; at = pre.at || at; meta = pre.meta; cacheKey = pre.key || null; }
  // 2) sonst: Ort suchen (bei mehreren gleich wichtigen Treffern nachfragen) und Daten holen (Tageszwischenspeicher im Browser)
  if (!rows) {
    let res = pick;
    if (!res) {
      const guess = SM.suggestCity(city, Object.keys(indexData || {}));
      const choices = await geocode(city, signal, SM.isDestination).catch(e => { if (guess && e.noRetry) return []; throw e; });
      if (guess && !choices.some(c => normCity(c.name || c.display_name.split(',')[0]) === normCity(city.split(',')[0]))) { showSuggestion(city, guess, choices); return null; }
      if (choices.length > 1) { showChoices(choices); return null; }
      res = choices[0];
    }
    geo = geoFrom(res);
    previewMap(geo); // Karte zeigt schon die Stadt, während die Orte laden
    cacheKey = CACHE + SM.placeKey(res, geo.bbox);
    const near = c => SM.sameArea(c, geo.bbox);
    const hit = near(await cacheGet(cacheKey));
    if (signal.aborted) throw new DOMException('Abgebrochen', 'AbortError');
    if (hit) { rows = hit.rows; at = hit.t; moved = String(hit.b) !== String(geo.bbox); }
    let oldHit = null; // älterer Stand desselben Ortes: Rückfall, wenn die Abfrage scheitert
    const t2 = (rows ? t('Nutze gespeicherte Daten für {name}', { name: geo.name }) : t('Lade Orte in {name} aus OpenStreetMap', { name: geo.name }))
      + (geo.widened ? ' ' + t('Wir suchen in ganz {city}, nicht nur in diesem Viertel.', { city: geo.wide }) : '');
    setBusy.set(stepMsg(2, t2, !rows), 2, !rows, t2);
    if (!rows) {
      const release = keepAwake();
      SM.overpassWait(signal).then(s => { if (s > 0 && !rows && runCtrl?.signal === signal) setBusy.note(t('Der OpenStreetMap-Server ist belegt. Ein Platz wird in etwa {s} s frei.', { s })); });
      try { rows = await overpass(geo.bbox, signal, i => setBusy.note && setBusy.note(t('Server {i} antwortet langsam, frage zusätzlich Server {n} an.', { i, n: i + 1 })), n => setBusy.bytes(n)); }
      catch (e) {
        // Server nicht erreichbar: lieber ältere gespeicherte Daten mit Hinweis als gar nichts (abgebrochen heißt abgebrochen)
        oldHit = signal.aborted || e.name === 'AbortError' ? null : near(await cacheGet(cacheKey, CACHE_KEEP));
        if (signal.aborted) throw new DOMException('Abgebrochen', 'AbortError');
        if (!oldHit) throw e;
        rows = oldHit.rows; at = oldHit.t;
      }
      finally { release(); }
      if (!oldHit) { cacheSet(cacheKey, rows, geo.name, geo.bbox); at = Date.now(); }
      else staleNote = t('Die Server sind gerade nicht erreichbar. Wir zeigen gespeicherte Daten vom {date}.', { date: new Date(at).toLocaleDateString(LOC) });
    }
  }
  return { geo, rows, at, meta, staleNote, snapshot: (!!pre && !cacheKey) || !!moved, cacheKey, oldSince: pre && Date.now() - at > PRE_OLD ? at : 0 };
}
// 2. Bewerten: Viertel und Orte aus den Zeilen bauen und als lastData merken (compute() rechnet die Wertung).
function prepareData(city, { geo, rows, at, meta, staleNote, snapshot, oldSince }, ready) {
  const { areas, grid, pois, extras, beaches } = SM.buildData(rows, geo); // dieselben Orte als Punkt und Gebäude, Bahnhofseingänge: nur einmal zählen
  if (!areas.length) throw noRetry(t('Keine Viertel in OpenStreetMap gefunden – andere Stadt versuchen.'));
  // Speicherschlüssel je Stadt, nicht je Eingabe (R6-208): Datei der Vorab-Stadt, sonst gefundener Ortsname mit Lage („Paris, Texas“ bleibt getrennt)
  const q = indexData && cityFile(indexData, city) ? cityId(city) : `${normCity(geo.name)}@${(+geo.lat).toFixed(1)},${(+geo.lon).toFixed(1)}`;
  setState({ lastData: { areas, grid, pois, extras, beaches, geo, label: city, q, input: cityId(city), qOld: normCity(city), at, meta, staleNote, snapshot, oldSince } });
  // nach dem Neuladen (geschah schon bei der Suche) und beim Live-Rückfall einer Vorab-Stadt bleibt Gespeichertes unangetastet
  state.lastData.keepStored = !!ready || (!state.lastData.snapshot && !!(indexData && cityFile(indexData, city)));
  if (!staleNote) migrateKeys(state.lastData); // älterer Rückfallstand darf gespeicherte Favoriten und Stimmen nicht umschreiben
}
// 3. Anzeigen: Hinweise setzen, rechnen lassen, zur Liste springen.
async function showData(signal, city, ready, cacheKey) {
  setState({ cmp: [], lastView: null, shown: 8 }); renderMap.key = null;
  renderStale(); // Hinweise: andere Stadt im Feld („Ergebnisse gehören zur alten Stadt“), älterer Rückfallstand, alte Vorab-Daten
  await resolveAnchor(true, signal);
  if (signal.aborted) throw new DOMException('Abgebrochen', 'AbortError');
  await compute(); // bei großen Städten rechnet ein Worker; erst danach gibt es lastView
  if (state.lastView) store.set('sm_last', { city: normCity(city), key: cacheKey, geo: cacheKey ? geo : null });
  // Auf dem Handy liegt das Ergebnis unter dem Formular: Formular einklappen und dorthin scrollen
  const anchored = $('results').querySelector('article.linked'); // R6-274: dann bleibt die Seite beim verlinkten Viertel
  if (matchMedia('(max-width:900px)').matches && state.lastView) {
    $('formBody').classList.add('collapsed'); $('formToggle').classList.add('on'); $('formToggle').setAttribute('aria-expanded', 'false');
    if (anchored) resultsEl.querySelectorAll('article').forEach(x => x.getAnimations && x.getAnimations().forEach(a => a.cancel()));
    if (!ready || anchored) (anchored || $('status')).scrollIntoView({ block: 'start', behavior: anchored || reduceMotion() ? 'auto' : 'smooth' });
  }
  // Fokus auf die Zusammenfassung („8 Viertel …, Platz 1: X“), sonst bleibt er auf dem Suchknopf, der Ergebnisse aber weiter unten stehen (R5-68)
  if (state.lastView && !ready) $('status').focus({ preventScroll: true });
  if (anchored) { $('results').inert = false; anchored.focus({ preventScroll: true }); } // während der Suche ist die Liste inert
}
// R6-246: fehlende Stadt am Feld zeigen, nicht nur als Meldung
function markCity(bad) {
  const c = $('city');
  c.setAttribute('aria-invalid', String(bad)); bad ? c.setAttribute('aria-describedby', 'errMsg') : c.removeAttribute('aria-describedby');
  if (bad) { if ($('formBody').classList.contains('collapsed')) $('formToggle').click(); c.focus(); }
}
async function run(pick, auto, ready, live) { // ready: letzter Stand aus dem Zwischenspeicher (nach dem Neuladen), ohne neue Abfrage; live: Vorab-Daten auslassen („Jetzt live laden“)
  if ($('go').disabled) return; // läuft schon (z. B. Enter während der Suche)
  const city = $('city').value.trim();
  $('retry').hidden = true; $('choices').hidden = true; $('choices').innerHTML = '';
  showAlert(''); markCity(false);
  if (!city || !people.length) { window.smShowStep?.($(city ? 'people' : 'city')); showAlert(t('Bitte Stadt und mindestens eine Person angeben.')); if (!city) markCity(true); return; }
  if (!ready) saveForm();
  dispatchEvent(new Event('staymatch:run'));
  runCtrl = new AbortController();
  const signal = runCtrl.signal;
  setBusy(true, stepMsg(1, t('Suche Stadt')), t('Suche Stadt'));
  // Alte Ergebnisse bleiben stehen, bis neue da sind (bei einem Fehler gehen sie nicht verloren)
  try {
    const loaded = await loadData(city, pick, signal, ready, live);
    if (!loaded) return;
    setBusy.set(stepMsg(3, t('Bewerte Viertel')), 3, false, t('Bewerte Viertel'));
    prepareData(city, loaded, ready);
    await showData(signal, city, ready, loaded.cacheKey);
  } catch (e) {
    restoreMap();
    if (e.name === 'AbortError' || signal.aborted) $('status').textContent = t('Suche abgebrochen. Du kannst es jederzeit nochmal starten.');
    else if (!navigator.onLine) showError(t('Du bist offline. Internet prüfen und nochmal versuchen.'));
    else { showError(errorText(e), !e.noRetry); if (e.busy && !auto) dispatchEvent(new Event('staymatch:busy')); } // R6-288: nur einmal von selbst
  } finally { setBusy(false); runCtrl = null; }
}
$('formToggle').onclick = () => {
  const c = $('formBody').classList.toggle('collapsed');
  $('formToggle').setAttribute('aria-expanded', String(!c)); $('formToggle').textContent = c ? t('Wünsche und Einstellungen ändern') : t('Einstellungen einklappen');
};
// Mehrdeutiger Ortsname („Paris“): Person wählt
const choiceLabel = c => c.display_name.split(',').map(x => x.trim()).filter((_, j, a) => j === 0 || j >= a.length - 2).join(', ');
function showChoices(choices) {
  $('status').textContent = t('Mehrere Orte gefunden. Welcher ist gemeint?');
  const box = $('choices'); box.hidden = false;
  box.innerHTML = choices.map((c, i) => `<button type="button" data-i="${i}">${escapeHtml(choiceLabel(c))}</button>`).join('');
  box.insertAdjacentHTML('beforeend', '<button type="button" class="link" data-none>' + t('Keiner davon, Suchbegriff ändern') + '</button>');
  box.onclick = e => {
    const b = e.target.closest('button'); if (!b) return;
    box.hidden = true;
    if (b.hasAttribute('data-none')) { window.smShowStep?.($('city')); $('city').focus(); $('city').select(); }
    else {
      // Gewählten Ort ins Feld übernehmen („Paris, Texas“): sonst speichern Formular und Teilen-Link nur „Paris“ und die Suche landet wieder in Frankreich
      $('city').value = choiceLabel(choices[+b.dataset.i]); saveForm();
      run(choices[+b.dataset.i]);
    }
  };
  box.querySelector('button').focus();
}
// Gefragt wird nur, wenn kein Treffer so heißt wie getippt (Parma bleibt Parma, trotz Palma)
function showSuggestion(typed, guess, choices) {
  const ask = t('Meintest du „{name}“?', { name: guess }), box = $('choices');
  $('status').textContent = ask; box.hidden = false;
  box.innerHTML = `<button type="button" data-yes>${escapeHtml(ask)}</button>`
    + (choices.length ? `<button type="button" class="link">${escapeHtml(t('Nein, „{name}“ suchen', { name: typed }))}</button>` : '');
  box.onclick = e => {
    const b = e.target.closest('button'); if (!b) return;
    box.hidden = true;
    if (b.hasAttribute('data-yes')) { $('city').value = guess; saveForm(); run(); }
    else if (choices.length > 1) showChoices(choices);
    else run(choices[0]);
  };
  box.querySelector('button').focus();
}
$('retry').onclick = () => run();

// IDEEN 654: nach dem Neuladen das letzte Ergebnis zeigen, nur aus Zwischenspeicher bzw. Vorab-Dateien, sonst nichts
async function restoreLast() {
  const last = store.get('sm_last', null), city = $('city').value.trim();
  if (!last || !city || last.city !== normCity(city) || location.hash.startsWith('#t=')) return;
  let ready = null;
  if (last.key) {
    const hit = last.geo && await cacheGet(last.key, CACHE_KEEP);
    if (hit) ready = { geo: last.geo, rows: hit.rows, at: hit.t, key: last.key };
  } else ready = await prefetched(city);
  // inzwischen selbst gesucht oder die Stadt geändert: nichts überschreiben
  if (ready && !state.lastData && !runCtrl && $('city').value.trim() === city) { anchorPt = store.get('sm_anchor', null); run(undefined, true, ready); } // gilt nur, wenn Text und Stadt noch passen (anchorOk)
}
document.addEventListener('DOMContentLoaded', restoreLast, { once: true });

// Wertung neu rechnen, wenn Gruppe, Umkreis, Fairness oder Sortierung sich ändern (kein neuer Abruf nötig)
const areaKey = a => `${a.name}@${a.lat.toFixed(4)}`;
// Ablage je Stadtschlüssel: ohne Prototyp, damit kein Schlüssel eine Objekt-Eigenschaft trifft (R6-209)
const dict = v => Object.assign(Object.create(null), v && typeof v === 'object' && !Array.isArray(v) ? v : null);
const favStore = () => dict(store.get('sm_fav', null));
// Alte Favoriten/Stimmen übernehmen: früher je eingetipptem Namen („rom“, „roma“) gespeichert, und der Schlüssel (Name@Breite) wandert bei neuen Daten um einige Meter.
// Beim Laden der Daten alles unter den kanonischen Städteschlüssel und auf die aktuellen Schlüssel umschreiben.
function migrateKeys(d) {
  if (d.keepStored) return;
  try {
    const own = new Set(d.areas.map(areaKey));
    const fix = ks => SM.remapKeys(ks, d.areas, areaKey).filter(k => d.snapshot || own.has(k)); // Schlüssel, die es nicht mehr gibt, fallen weg; ein Vorab-Stand kann älter sein und löscht nichts
    for (const name of ['sm_fav', 'sm_hidden', 'sm_votes']) {
      const all = dict(store.get(name, null));
      const srcs = [...new Set([d.q, d.input, d.qOld, ...Object.keys(all).filter(k => cityId(k) === d.input)])].filter(q => all[q]);
      if (!srcs.length) continue;
      if (name !== 'sm_votes') all[d.q] = [...new Set(srcs.flatMap(q => fix(all[q])))].slice(0, 200);
      else {
        const out = Object.create(null);
        for (const q of srcs) for (const [n, ks] of Object.entries(SM.cleanVotes(all[q]))) out[n] = [...new Set([...(out[n] || []), ...fix(ks)])].slice(0, 20);
        all[d.q] = SM.cleanVotes(out);
      }
      for (const q of srcs) if (q !== d.q) delete all[q];
      store.set(name, all);
    }
  } catch (e) { console.debug(e); }
}
const favSet = () => new Set(arr(favStore()[state.lastData && state.lastData.q], 200));
// R6-272: „Nicht interessiert“, je Stadt, nur in diesem Browser (nicht im Teilen-Link)
const hidStore = () => dict(store.get('sm_hidden', null));
const hidSet = () => new Set(arr(hidStore()[state.lastData && state.lastData.q], 200));
function toggleHidden(i) {
  const a = state.lastView && state.lastView.ranked[i];
  if (!a) return;
  const all = hidStore(), q = state.lastData.q, set = new Set(arr(all[q], 200)), k = areaKey(a), hide = !set.has(k);
  if (hide) set.add(k); else set.delete(k);
  all[q] = [...set].slice(-200); store.set('sm_hidden', all);
  $('cmpMsg').textContent = hide ? t('{name} ausgeblendet. Mit „Ausgeblendete zeigen“ holst du es zurück.', { name: a.name }) : t('{name} wird wieder gezeigt.', { name: a.name });
  Promise.resolve(compute()).then(() => ($('area-' + Math.min(i, state.lastView.ranked.length - 1)) || $('status')).focus({ preventScroll: true }));
}
// R6-265: Knöpfe unter der Meldung zur leeren Liste; ohne Einträge verschwindet der Block
function emptyActions(list) {
  let box = $('emptyActions');
  if (!list.length) { box?.remove(); return; }
  if (!box) { box = document.createElement('div'); box.id = 'emptyActions'; box.className = 'choices'; box.setAttribute('role', 'group'); box.setAttribute('aria-label', t('Vorschläge')); $('errMsg').after(box); }
  box.innerHTML = '';
  for (const [label, act] of list) {
    const b = document.createElement('button'); b.type = 'button'; b.textContent = label;
    b.onclick = () => act();
    box.appendChild(b);
  }
}
// Ein Knopf ändert eine Einstellung: wie eine eigene Eingabe behandeln, Fokus auf die neue Meldung (der Knopf ist gleich weg)
function loosen(id, value) {
  $(id).value = value; window.syncRadiusSeg?.(); formEdit(); saveForm(); setState({ shown: 8 });
  $('status').focus({ preventScroll: true }); compute();
}
function emptyChoices() {
  const r = radius(), out = [];
  const wider = [1200, 2000].find(x => x > r);
  if (wider) out.push([wider === 1200 ? t('Umkreis 1,2 km') : t('Umkreis 2 km'), () => loosen('radius', String(wider))]);
  if (+$('maxcenter').value) out.push([t('Zentrumsfilter aufheben'), () => loosen('maxcenter', '0')]);
  if (+$('maxtransit').value) out.push([t('Bahn-Filter aufheben'), () => loosen('maxtransit', '0')]);
  if (+$('minfood').value) out.push([t('Restaurant-Filter aufheben'), () => loosen('minfood', '0')]);
  const uncheck = id => { $(id).checked = false; loosen(id, 'on'); };
  if ($('onlyBeach').checked) out.push([t('Strand-Filter aufheben'), () => uncheck('onlyBeach')]);
  if ($('onlySubway').checked) out.push([t('U-Bahn-Filter aufheben'), () => uncheck('onlySubway')]);
  return out;
}
function removeVetoes() {
  offerUndo(t('Vetos entfernt.'));
  people.forEach(p => delete p.veto); setState({ shown: 8 });
  $('status').focus({ preventScroll: true }); save(); renderPeople();
}
// R6-266: öffnet das Regler-Feld der Person, deren „Nie“ Viertel ausschließt, und setzt den Fokus auf den Grenz-Knopf
function openVetoes(p) {
  const i = people.indexOf(p);
  if (i < 0) return;
  openTune.add(p); renderPeople();
  if ($('formBody').classList.contains('collapsed')) $('formToggle').click();
  window.smShowStep?.($('people'));
  const el = $('people').children[i];
  const box = el?.querySelector('[data-veto][data-l="2"]') || el?.querySelector('[data-veto][data-l="3"]'); // „Nie“ vor „Muss“
  if (box) { box.focus(); box.scrollIntoView({ block: 'center', behavior: reduceMotion() ? 'auto' : 'smooth' }); }
}
function clearResults(msg, keepHead) {
  emptyActions([]);
  $('results').innerHTML = ''; $('compare').innerHTML = ''; $('whatif').innerHTML = $('whatif').smHtml = ''; if ($('linkFavs')) $('linkFavs').hidden = true; $('reshead').hidden = !keepHead; $('more').hidden = true;
  for (const l of [state.layer, state.poiLayer]) if (l) l.remove(); // alte Kreise, Pins und Orte weg
  setState({ layer: null, poiLayer: null, circles: [] }); renderMap.key = null;
  if (!keepHead) setState({ lastView: null });
  renderExcluded([]);
  if (msg) showAlert(msg);
  dispatchEvent(new Event('staymatch:render'));
}
// scoreAreas im Web Worker, nur bei großen Städten (Viertel × Orte) und nur, wo es Worker gibt; sonst und bei jedem Fehler wie bisher im Hauptthread.
const WORKER_MIN = 200000;
let scoreWorker = null, scoreSeq = 0, scoreSent = null;
function scoreInWorker(data, r) {
  return new Promise((resolve, reject) => {
    try {
      if (!scoreWorker) {
        const src = n => { const el = document.querySelector(`script[src^="${n}"], script[src^="/${n}"]`); return el ? el.src : new URL('/' + n, document.baseURI).href; }; // /en/app bindet mit führendem „/“ ein
        const v = (/[?&]v=([0-9a-f]+)/.exec(src('app.js')) || [])[1] || ''; // Inhalts-Hash des Builds, damit ein alter Worker nie zu neuen Skripten läuft
        scoreWorker = new Worker(`/score-worker.js?v=${v}&core=${encodeURIComponent(src('core.js'))}&scoring=${encodeURIComponent(src('scoring.js'))}`);
      }
      if (scoreSent !== data) { scoreWorker.postMessage({ type: 'data', sites: data.pois.sites, areas: data.areas.map(a => ({ lat: a.lat, lon: a.lon })), pois: data.pois.map(p => ({ lat: p.lat, lon: p.lon, cat: p.cat, cafe: !!(p.tags && p.tags.amenity === 'cafe'), junction: !!(p.tags && p.tags.highway === 'motorway_junction'), f: p.f })) }); scoreSent = data; }
      const id = ++scoreSeq, w = scoreWorker;
      const done = (e) => {
        if (!e.data || e.data.id !== id) return;
        w.removeEventListener('message', done); w.removeEventListener('error', fail);
        if (e.data.type === 'error') reject(new Error(e.data.message));
        else { data.areas.forEach((a, i) => Object.assign(a, e.data.res[i])); resolve(); }
      };
      const fail = (e) => { w.removeEventListener('message', done); w.removeEventListener('error', fail); scoreWorker = null; scoreSent = null; reject(new Error(e.message || 'worker')); };
      w.addEventListener('message', done); w.addEventListener('error', fail);
      w.postMessage({ type: 'score', id, radius: r });
    } catch (err) { scoreWorker = null; scoreSent = null; reject(err); }
  });
}
let computeToken = 0;
const away = new Set();
const riding = (on = people.filter(p => !away.has(p))) => on[0] ? on : people;
function compute() {
  if (!state.lastData) return;
  const { areas, pois } = state.lastData;
  if (!people.length) { computeToken++; clearResults(t('Mindestens eine Person nötig. Füge links jemanden hinzu.')); return; }
  const r = radius(), token = ++computeToken;
  if (SM.applySeason($, FLEX, state.lastData)) state.lastData.scoredR = scoreSent = null;
  if (state.lastData.scoredR === r) return computeRest(r);
  if (typeof Worker === 'undefined' || areas.length * pois.length < WORKER_MIN) { SM.scoreAreas(areas, pois, r); state.lastData.scoredR = r; return computeRest(r); }
  const data = state.lastData;
  $('status').textContent = t('Bewerte Viertel');
  return scoreInWorker(data, r).then(() => { data.scoredR = r; }, (e) => { console.error(e); SM.scoreAreas(data.areas, data.pois, r); data.scoredR = r; })
    .then(() => { if (token === computeToken && data === state.lastData) computeRest(r); })
    .catch((e) => { console.error(e); showAlert(t('Die Neuberechnung ist fehlgeschlagen. Die Liste unten kann veraltet sein. Seite neu laden oder die Suche erneut starten.')); });
}
// R4-906: Nächtezahl und Wochentage ändern die Gewichte; refreshLinks() erkennt daran, ob neu gewertet werden muss
const stayKey = () => JSON.stringify(riding().map(p => SM.stayWeights(p, SM.weightsOf(p), budgetNums().n, tripStart())));
function computeRest(r) {
  const { areas, pois, geo } = state.lastData;
  showAlert('');
  SM.annotateCentre(areas, geo, r);
  SM.annotateAnchor(areas, anchorOk() ? anchorPt : null);
  window.SMArrive?.(areas, r);
  SM.annotateBonus(areas, pois, state.lastData.extras, r, $('checkin').value);
  const T = window.StayMatchTrip, taste = T?.taste && store.get('sm_learn', true) ? T.taste(store.get('sm_visits', [])) : null;
  const hush = wishes.includes('quiet') ? SM.quietWish : w => w; // R6-318
  const ppl = riding().map(p => { const w = hush(SM.stayWeights(p, SM.weightsOf(p), budgetNums().n, tripStart())); return { ...p, stay: budgetNums().n, name: p.name.trim() || t('Person {n}', { n: people.indexOf(p) + 1 }), hill: wishes.includes('stairs'), w: taste ? T.withTaste(w, taste) : w }; }); // Kurztrip/lange Reise passt Gewichte leicht an
  for (const a of areas) { a.group = SM.groupScore(a.norm, ppl, fairness); a.vetoes = SM.vetoes(a.norm, ppl, a.counts, a.nearest, r); }
  // Viertel ohne nennenswerte Infrastruktur ausblenden, auch ohne die Orte, die die Gruppe sucht. Viertel mit Veto und zu weit vom Zentrum ebenso.
  state.stayKey = stayKey();
  const eligible = SM.eligibleAreas(areas, ppl, (+$('maxcenter').value || 0) * 1000), { relevant, empty } = eligible;
  // Harte Filter (R6-264): ohne Bahn im Messbereich fällt ein Viertel beim Bahn-Filter weg
  const maxT = +$('maxtransit').value, minF = +$('minfood').value;
  const beach = $('onlyBeach').checked, subway = $('onlySubway').checked;
  const withData = SM.placeFilter(eligible.withData.filter(a => (!maxT || (a.nearest.transit != null && a.nearest.transit <= maxT)) && a.counts.food >= minF), pois, { beach, subway });
  const emptyNote = empty.length ? ' ' + t('Für {cats} hat OpenStreetMap hier kaum Daten; das zählt beim Ausblenden nicht mit.', { cats: empty.map(k => lab(SM.CATEGORIES[k].label)).join(', ') }) : '';
  const noDaily = areas[0]?.norm.noData && ppl.some(p => p.w.daily) ? ' ' + t('Für „Alltag“ (Supermarkt, Bäcker, Apotheke) liegen hier noch keine Daten vor; das fließt nicht in die Wertung ein.') : '';
  const okAll = withData.filter(a => !a.vetoes.length);
  const vetoed = withData.length - okAll.length;
  const hid = hidSet(), seen = a => $('showHidden').checked || !hid.has(areaKey(a));
  const okAreas = okAll.filter(seen);
  const vetoNote = vetoed ? ' ' + t('{n} Viertel ausgeschlossen ({list}).', { n: vetoed, list: [...new Set(withData.flatMap(a => a.vetoes.map(v => (v.must ? t('{name}: ohne {label} in 500 m', { name: v.name, label: lab(v.label) }) : t('{name}: nie {label}', { name: v.name, label: lab(v.label) })))))].slice(0, 3).join(', ') }) : '';
  const thinNote = SM.thinShare(withData, r) >= 0.4 ? ' ' + t('Für viele Viertel hat OpenStreetMap hier wenig Daten (Daten dünn): die Wertung ist unsicher.') : '';
  const byTotal = SM.sortAreas(okAreas, 'fair');
  if ((/^p:(\d+)$/.test(state.sortMode) && +state.sortMode.slice(2) >= ppl.length) || (ppl.length === 1 && /^(avg|p:)/.test(state.sortMode))) setState({ sortMode: 'fair' });
  const mine = arr(store.get('sm_places', []), 500); // R7-716: importierte Orte (app-extra.js)
  if (state.sortMode === 'own' && !mine.length) setState({ sortMode: 'fair' });
  for (const a of okAreas) a.own = SM.placesNear(a, mine, r).length;
  const sorted = SM.sortAreas(okAreas, state.sortMode);
  const favs = favSet(), onlyFav = $('onlyFav').checked;
  const better = window.StayMatchGroup && ppl.length > 1 ? window.StayMatchGroup.dominators(okAreas) : null; // R6-261, gruppe.js
  const pool = onlyFav ? sorted.filter(a => favs.has(areaKey(a))) : better && window.StayMatchGroup.onlyPareto() ? sorted.filter(a => !better.has(a)) : sorted;
  const minDist = SM.gap(state.lastData.grid, r);
  const ranked = onlyFav ? pool.slice(0, state.shown) : SM.pickDiverse(pool, state.shown, minDist); // Favoriten nicht zusammenfassen
  // Platzwechsel gegenüber der letzten Rechnung (nur bei gleichen Daten)
  const prev = state.lastView && state.lastView.data === state.lastData && state.lastView.sortMode === state.sortMode ? new Map(state.lastView.ranked.map((a, i) => [areaKey(a), i])) : null;
  ranked.forEach((a, i) => { a.delta = prev && prev.has(areaKey(a)) ? prev.get(areaKey(a)) - i : null; });
  setState({ lastView: { data: state.lastData, sortMode: state.sortMode, better, ranked, pool, okAreas, byTotal, ppl, r, pois, geo, minDist, stats: SM.cityStats(SM.withPlaces(areas)), medCentre: SM.quantile(okAreas.map(a => a.centerDist), 0.75),
    awards: areaAwards(ranked, ppl), relevant, anchor: anchorOk() ? anchorPt : null, stay: stayNow() } });
  const excluded = SM.sortAreas(withData.filter(a => a.vetoes.length), 'fair');
  if (!ranked.length) {
    clearResults('', true); renderHead(); renderExcluded(excluded);
    if (okAll.length && !okAreas.length) { // nur noch Ausgeblendete übrig
      say($('status'), t('Alle passenden Viertel sind ausgeblendet.'));
      emptyActions([[t('Ausgeblendete zeigen'), () => { $('showHidden').checked = true; setState({ shown: 8 }); $('status').focus({ preventScroll: true }); compute(); }]]);
      return;
    }
    say($('status'), onlyFav ? t('Noch keine Favoriten. Markiere Viertel mit dem Herz.') : '');
    const absent = subway && !pois.some(p => p.tags && p.tags.railway === 'subway_entrance') ? t('In OpenStreetMap ist hier keine U-Bahn verzeichnet.') + ' '
      : beach && !pois.some(p => p.tags && p.tags.natural === 'beach') ? t('In OpenStreetMap ist hier kein Strand verzeichnet.') + ' ' : '';
    if (!onlyFav) showAlert(absent ? absent + t('Hebe den Filter auf.') : (beach || subway) && !vetoed ? t('Kein Viertel passt zum Strand- oder U-Bahn-Filter.') : vetoed ? t('Alle Viertel sind durch ein Veto ausgeschlossen.') + vetoNote + ' ' + t('Nimm ein „Nie“ oder „Muss“ heraus oder mach daraus „lieber nicht“.')
      : t('Keine passenden Viertel mit genug Orten gefunden. Versuche eine größere Stadt, einen größeren Umkreis, weniger strenge Entfernung zum Zentrum oder einen anderen Ortsnamen.'));
    // ppl ist eine Kopie von people in gleicher Reihenfolge
    const culprits = vetoed ? riding().filter((p, i) => withData.some(a => a.vetoes.some(v => v.name === ppl[i].name))).slice(0, 3) : [];
    if (!onlyFav) emptyActions([...culprits.map(p => [solo() ? t('Meine Vetos öffnen') : t('Vetos von {name} lösen', { name: p.name }), () => openVetoes(p)]),
      ...emptyChoices(), ...(vetoed ? [[solo() ? t('Vetos entfernen') : t('Alle Vetos entfernen'), removeVetoes]] : [])]);
    return;
  }
  emptyActions([]);
  // Werden nicht alle gezeigt, steht die Zahl der gezeigten vorne („Top 8 von 251“)
  const counts = { n: ranked.length, a: okAreas.length, p: pois.length }, cut = ranked.length < okAreas.length, notes = SM.gridNote(state.lastData.grid) + vetoNote + emptyNote + noDaily + thinNote;
  if (cut) say($('status'), (solo() ? t('Top {n} von {a} Vierteln für dich ({p} Orte ausgewertet).', counts) : t('Top {n} von {a} Vierteln für eure Gruppe ({p} Orte ausgewertet).', counts)) + notes);
  else say($('status'), t('{a} Viertel und {p} Orte ausgewertet.', { a: okAreas.length, p: pois.length }) + notes + ' ' + (solo() ? t('Die besten für dich:') : t('Die besten für eure Gruppe:')));
  $('intro').hidden = true; $('dest').hidden = true;
  if (/Chrome\//.test(navigator.userAgent) && !/Mobile|Android/.test(navigator.userAgent)) $('extHint').hidden = false; // Edge und Opera installieren Chrome-Erweiterungen; erst nach den Ergebnissen, nie in der Wartezeit
  if (document.documentElement.dataset.staymatchExtension) extText();
  saveTrip(geo, byTotal, ppl);
  renderHead();
  renderWhatIf(byTotal, SM.sortAreas(withData.filter(seen), 'fair'), ppl, r);
  renderLinkFavs();
  renderResults(); renderExcluded(excluded, byTotal[0]);
  const left = (onlyFav ? pool.length : SM.pickDiverse(pool, Infinity, minDist).length) - ranked.length; // nur, was „Mehr“ wirklich zeigen kann
  $('more').hidden = !(ranked.length >= state.shown && left > 0);
  $('more').textContent = t('{n} weitere Viertel anzeigen ({left} übrig)', { n: Math.min(8, left), left });
  renderCompare();
  renderMap(ranked, geo, r, pois);
  dispatchEvent(new Event('staymatch:render'));
  showLinked();
}
let rescoreTimer = null;
const rescore = () => { clearTimeout(rescoreTimer); rescoreTimer = setTimeout(() => { try { compute(); } catch (e) { console.error(e); showAlert(t('Die Neuberechnung ist fehlgeschlagen. Die Liste unten kann veraltet sein. Seite neu laden oder die Suche erneut starten.')); } }, 250); };
$('more').onclick = () => {
  const first = state.lastView ? state.lastView.ranked.length : 0;
  setState({ shown: state.shown + 8 }); renderMap.keep = true; // Karte springt bei „Mehr“ nicht weg
  // R6-268: die Karten werden neu gezeichnet; Fokus und Blick auf die erste neue (compute rechnet ggf. erst im Worker)
  Promise.resolve(compute()).then(() => {
    const el = $('area-' + first); if (!el) return;
    el.focus({ preventScroll: true }); el.scrollIntoView({ block: 'start', behavior: reduceMotion() ? 'auto' : 'smooth' });
  });
};
['onlyFav', 'showHidden'].forEach(id => $(id).addEventListener('change', () => { setState({ shown: 8 }); compute(); }));

// R6-299: per „Nie“ ausgeschlossene Viertel auf Wunsch mit Grund zeigen, sonst fehlt das beste Viertel still
const EXCL_MAX = 8;
let excl = [[]];
function renderExcluded(list, best) {
  excl = [list, best];
  const box = $('excluded');
  $('exclWrap').hidden = !list.length; $('exclCount').textContent = String(list.length);
  box.hidden = !list.length || !$('showExcl').checked;
  const higher = t('Hätte eine höhere Wertung als Platz 1.'), more = t('Die {n} mit der höchsten Wertung von {all}.', { n: EXCL_MAX, all: list.length });
  const item = a => {
    const why = a.vetoes.map(v => t('{name}: nie {label}', { name: v.name, label: lab(v.label) })).join(', ');
    const note = best && a.group.total > best.group.total ? `<br><span class="warn">${higher}</span>` : '';
    return `<li><b>${escapeHtml(a.name)}</b> · ${t('{n}/100', { n: a.group.total })}<br>${escapeHtml(why)}${note}</li>`;
  };
  const head = t('Ausgeschlossen durch „Nie“');
  box.innerHTML = box.hidden ? '' : `<h3>${head}</h3><ul class="excl">${list.slice(0, EXCL_MAX).map(item).join('')}</ul>` + (list.length > EXCL_MAX ? `<p class="muted">${more}</p>` : '');
}
$('showExcl').addEventListener('change', () => renderExcluded(...excl)); // nur diese Liste, offene Details der Karten bleiben

// Kopfzeile: was wurde berechnet, Sortierung, Datenstand
function renderHead() {
  const { budget: b, k: kids, y: babys } = state.lastView.stay, g = SM.heads(state.lastView.ppl);
  const at = state.lastData && state.lastData.at ? new Date(state.lastData.at) : null;
  const stamp = at ? (at.toDateString() === new Date().toDateString() ? t('heute geladen') : t('Stand {date}', { date: at.toLocaleDateString(LOC) })) : '';
  $('resSummary').textContent = t('Für {who}{kids}, {nights}{price}. OpenStreetMap-Daten, {stamp}.', { who: g === 1 ? t('1 Person') : t('{n} Personen', { n: g }), kids: kids + babys ? ' + ' + (kids + babys > 1 ? t('{n} Kinder', { n: kids + babys }) : t('1 Kind')) : '',
    nights: nightsTxt(b.n || '?'), price: b.perNight ? ', ' + t('{m} pro Nacht', { m: money(b.perNight) }) : '', stamp })
    + (wishes.includes('luxury') ? ' ' + t('✨ Luxus: Hier zählt nur die Lage (Schätzung). Ob die Unterkunft selbst gehoben ist, prüft erst das Plugin.') : '');
  // Namen wie neben den Haken (schon übersetzt), ohne den Zusatz in Klammern
  const wished = wishes.map(k => [...document.querySelector(`#wishes input[value="${k}"]`).parentElement.childNodes].filter(n => n.nodeType === 3).map(n => n.textContent).join('').trim());
  if (wished.length) $('resSummary').textContent += ' ' + t('Wünsche: {list}.', { list: wished.join(' · ') });
  const opts = [['fair', solo() ? t('Beste Wertung (Standard)') : t('Fairste Wahl (Standard)')], ...(solo() ? [] : [['avg', t('Höchster Schnitt')], ...riding().map((p, i) => [`p:${i}`, t('Beste für {name}', { name: p.name })])]), ['transit', t('Nächste Bahn')], ['center', t('Nah am Zentrum')], ['cheap', t('Günstigere Lage (Schätzung)')], ['upscale', t('Gehobene Lage (Schätzung)')], ['quiet', t('Ruhigste Lage (Schätzung)')], ['local', t('Locals-Tipp: wenig Trubel, gut versorgt (Schätzung)')], ...(arr(store.get('sm_places', []), 1).length ? [['own', t('Nah an deinen Orten')]] : [])];
  const sel = $('sort');
  if (sel.dataset.sig !== JSON.stringify(opts)) { sel.innerHTML = opts.map(([v, l]) => `<option value="${v}">${escapeHtml(l)}</option>`).join(''); sel.dataset.sig = JSON.stringify(opts); }
  sel.value = state.sortMode;
  $('favCount').textContent = String(favSet().size);
  const n = hidSet().size;
  $('hidCount').textContent = String(n); $('showHiddenWrap').hidden = !n;
  if (!n) $('showHidden').checked = false;
  $('reshead').hidden = false;
}
$('sort').addEventListener('change', () => { setState({ sortMode: $('sort').value, shown: 8 }); formEdit(); saveForm(); compute(); });

// „Ohne Tom wäre …“: zeigt, wo der Kompromiss steckt
function renderWhatIf(byTotal, all, ppl, r) { // all: auch die per Veto ausgeschlossenen
  const el = $('whatif');
  if (ppl.length < 2 || !byTotal.length) { el.innerHTML = el.smHtml = ''; return; }
  const list = SM.whatIfWithout(all, ppl, fairness, byTotal[0], r).slice(0, 3);
  let html = list.length ? '💡 ' + list.map(x => t('Ohne <b>{name}</b> wäre <b>{area}</b> Platz 1.', { name: escapeHtml(x.name), area: escapeHtml(x.area) })).join(' ') : '💡 ' + t('Das beste Viertel ändert sich nicht, wenn eine einzelne Person fehlt. Die Wahl ist stabil.');
  html += SM.switchNote(escapeHtml, all, ppl, fairness, byTotal[0], r, budgetNums().n);
  if (el.smHtml === html && el.innerHTML) return; // gleicher Text: nicht neu setzen, sonst wird er erneut vorgelesen
  el.setAttribute('aria-live', typingName ? 'off' : 'polite'); el.smMissed = typingName;
  el.innerHTML = el.smHtml = html;
}

function airbnbFor(a, o = {}) {
  const { ppl, geo, r, stay } = state.lastView || { ppl: people, geo: { name: $('city').value.trim() }, r: radius(), stay: stayNow() }, b = stay.budget, n = o.adults || SM.heads(ppl), price = searchNight(b.perNight && b.perNight * n / SM.heads(ppl)), g = o.adults ? {} : stay;
  const link = { lang: LANG, cc: SM.cityCountry(state.lastData && state.lastData.qOld || geo.name), lat: a.lat, lon: a.lon, name: o.name ?? (a.pseudo || a.grid ? '' : a.name), city: geo.name, checkin: o.checkin || $('checkin').value, checkout: o.checkout || $('checkout').value, flexMonth: $('flexOn').checked && !o.checkin ? $('flexMonth').value : '', flexNights: stayN, adults: n,
    children: g.k, infants: g.y, pets: o.adults ? 0 : pets(), minBedrooms: $('beds').checked ? (o.adults ? Math.ceil(n / 2) : bedroomsFor(n, g.k)) : 0, priceMaxNight: price, priceMinNight: luxMinNight(price, wishes), currency: $('currency').value, wholeOnly: wishes.includes('whole'), superhost: wishes.includes('trusted'), wifi: wishes.includes('wifi'), radius: r, ...o };
  return SM.airbnbUrl(window.SMApp?.linkOpts ? window.SMApp.linkOpts(link) : link); // app-stay.js ergänzt Sofortbuchung u. a.
}
function othersFor(a) {
  const { ppl, geo, stay } = state.lastView, b = stay.budget, flex = $('flexOn').checked;
  return SM.otherSearches({ name: a.name, city: geo.name, checkin: flex ? '' : $('checkin').value, checkout: flex ? '' : $('checkout').value, adults: ppl.length, children: stay.k, infants: stay.y,
    perPersonNight: b.perPersonNight, backpacker: ppl.some(p => !p.custom && (p.type === 'backpacker' || p.type2 === 'backpacker')) });
}
// R6-274: Anker „#a=gracia“. wantArea wartet auf die erste Liste, linked bleibt hervorgehoben (auch nach dem Neuzeichnen).
let wantArea = SM.hashAnchor(location.hash), linked = '';
function showLinked() {
  if (!wantArea || !state.lastView || !state.lastView.ranked.length) return;
  const same = a => SM.areaSlug(a.name) === wantArea;
  let i = state.lastView.ranked.findIndex(same);
  if (i < 0 && state.lastView.pool.some(same)) { // weiter unten oder zur selben Gegend zusammengefasst
    const a = state.lastView.pool.find(same), list = [...state.lastView.ranked, a];
    i = list.length - 1; state.lastView.ranked = list; a.delta = null; state.lastView.awards = areaAwards(list, state.lastView.ppl); renderResults(); renderMap(list, state.lastData.geo, state.lastView.r, state.lastData.pois);
  }
  const slug = wantArea; wantArea = '';
  if (i < 0) { $('status').textContent += ' ' + t('Das verlinkte Viertel „{name}“ ist in dieser Wertung nicht dabei.', { name: slug }); return; }
  linked = areaKey(state.lastView.ranked[i]); renderResults();
  const el = $('area-' + i);
  // Ohne Animationen springen: verschobene Karten (Platzwechsel) und sanftes Scrollen würden das Ziel verfehlen
  const jump = () => {
    const card = resultsEl.querySelector('article.linked'); if (!card) return; // jedes Mal neu suchen: Neuzeichnen ersetzt die Karten
    resultsEl.querySelectorAll('article').forEach(x => x.getAnimations && x.getAnimations().forEach(a => a.cancel())); card.scrollIntoView({ block: 'start' });
  };
  jump(); el.focus({ preventScroll: true });
  // Kurz nachführen, solange sich darüber noch etwas aufbaut (Karte, Zusatzfelder); jede eigene Eingabe beendet das sofort
  if (typeof ResizeObserver !== 'function') return;
  const ro = new ResizeObserver(jump), events = ['wheel', 'touchstart', 'pointerdown', 'keydown'];
  const stop = () => { ro.disconnect(); events.forEach(e => removeEventListener(e, stop, true)); };
  events.forEach(e => addEventListener(e, stop, true)); ro.observe(document.body); setTimeout(stop, 4000);
}
function renderResults() {
  if (!state.lastView) return;
  const favs = favSet(), lux = wishes.includes('luxury') ? { room: Math.round(state.lastView.stay.budget.perNight / Math.ceil(state.lastView.ppl.length / 2) / SM.CURRENCIES[SM.curCode($('currency').value)][1]) } : null; // R6-317: zwei je Zimmer, Schwellen in Euro
  // Platzwechsel sichtbar machen (FLIP): alte Lage merken, neu zeichnen, Karten von der alten Lage an ihren Platz gleiten lassen
  const keyOf = el => { const c = el.querySelector('input[data-k]'); return c && c.dataset.k; };
  const before = new Map(); $('results').querySelectorAll('article').forEach(el => { const k = keyOf(el); if (k) before.set(k, el.getBoundingClientRect().top); });
  const focused = document.activeElement && document.activeElement.matches('#results article') ? document.activeElement.querySelector('input[data-k]').dataset.k : '';
  $('results').innerHTML = state.lastView.ranked.map((a, i) => { const k = areaKey(a); return '<li>' + SM.cardHtml(a, i, state.lastView, { url: airbnbFor(a), others: othersFor(a), key: k, fav: favs.has(k), cmp: state.cmp.includes(k), sortMode: state.sortMode, lux }) + '</li>'; }).join('');
  $('results').querySelectorAll('[data-w]').forEach(el => el.style.setProperty('--w', el.dataset.w + '%')); // Balkenbreiten per CSSOM: die CSP verbietet style=
  $('results').querySelectorAll('article').forEach((el, i) => el.classList.toggle('linked', areaKey(state.lastView.ranked[i]) === linked));
  // Neuzeichnen nimmt der fokussierten Karte (Kartenpin, Anker-Link) sonst den Fokus
  if (focused) { const i = state.lastView.ranked.findIndex(a => areaKey(a) === focused); if (i >= 0) $('area-' + i).focus({ preventScroll: true }); }
  const hid = hidSet(); // Knopf neben dem Herz (R6-272)
  state.lastView.ranked.forEach((a, i) => {
    const art = $('area-' + i), off = hid.has(areaKey(a)), b = document.createElement('button');
    b.type = 'button'; b.className = 'fav nope'; b.dataset.hide = i; // Zeichen kommt aus dem CSS: der Kartenkopf behält als Text nur den Namen
    b.title = off ? t('Wieder anzeigen') : t('Nicht interessiert');
    b.setAttribute('aria-label', off ? t('{name} wieder anzeigen', { name: a.name }) : t('{name}: nicht interessiert, ausblenden', { name: a.name }));
    art.classList.toggle('off', off); art.querySelector('.fav').after(' ', b);
  });
  if (before.size && !reduceMotion()) $('results').querySelectorAll('article').forEach(el => {
    const k = keyOf(el), was = before.get(k); if (was == null || typeof el.animate !== 'function') return;
    const dy = was - el.getBoundingClientRect().top; if (Math.abs(dy) < 4) return;
    el.animate([{ transform: `translateY(${dy}px)` }, { transform: 'none' }], { duration: 350, easing: 'ease-out' });
  });
}

// Karte ↔ Liste verbinden: Hover/Fokus auf Karte hebt den Kreis hervor, Klick auf Kreis springt zur Karte
const resultsEl = $('results');
const hi = (i, on) => {
  const c = state.circles[i]; if (c) c.setStyle({ weight: on ? 5 : 2, fillOpacity: on ? 0.3 : 0.12 });
  const f = document.activeElement && document.activeElement.closest('#results article'); // Maus weg: zurück zur fokussierten Karte, sonst Platz 1
  aimBox(on ? i : f ? +f.dataset.i : 0);
};
// R6-304: das gestrichelte Rechteck der Airbnb-Suche folgt der gewählten Karte
let searchBox = null, boxAreas = [], boxR = C.RADIUS.area;
const boxBounds = a => { const dLat = boxR / 111320, dLon = boxR / (111320 * Math.cos(a.lat * Math.PI / 180)); return [[a.lat - dLat, a.lon - dLon], [a.lat + dLat, a.lon + dLon]]; };
const boxTip = i => t('Airbnb-Suchausschnitt für Platz {n}', { n: i + 1 });
function aimBox(i) { const a = boxAreas[i]; if (!searchBox || !a) return; searchBox.setBounds(boxBounds(a)); searchBox.setTooltipContent(boxTip(i)); }
resultsEl.addEventListener('mouseover', e => { const a = e.target.closest('article'); if (a) hi(+a.dataset.i, true); });
resultsEl.addEventListener('mouseout', e => { const a = e.target.closest('article'); if (a) hi(+a.dataset.i, false); });
resultsEl.addEventListener('focusin', e => { const a = e.target.closest('article'); if (a) hi(+a.dataset.i, true); });
resultsEl.addEventListener('focusout', e => { const a = e.target.closest('article'); if (a) hi(+a.dataset.i, false); });
resultsEl.addEventListener('change', e => {
  const c = e.target.closest('input[data-k]'); if (!c) return;
  let gone = '';
  if (c.checked) { setState({ cmp: [...state.cmp, c.dataset.k] }); if (state.cmp.length > CMP_MAX) { const [old, ...rest] = state.cmp; setState({ cmp: rest }); gone = t('{old} aus dem Vergleich genommen.', { old: old.split('@')[0] }); resultsEl.querySelectorAll('input[data-k]').forEach(x => { if (x.dataset.k === old) x.checked = false; }); } }
  else setState({ cmp: state.cmp.filter(x => x !== c.dataset.k) });
  renderCompare(gone);
});
function showOnMap(i) {
  if (!state.lastView || !state.lastView.ranked[i]) return;
  const a = state.lastView.ranked[i];
  if ($('mapWrap').hidden) chooseMap(false); // auch die am Handy zugeklappte Karte geht dafür auf
  loadLeaflet().then(() => {
    if (!state.lastView) return;
    renderMap(state.lastView.ranked, state.lastData.geo, state.lastView.r, state.lastData.pois);
    const reduce = reduceMotion(), box = state.map.getContainer();
    box.scrollIntoView({ block: 'center', behavior: reduce ? 'auto' : 'smooth' }); box.focus({ preventScroll: true });
    if (reduce) state.map.setView([a.lat, a.lon], 15, { animate: false }); else state.map.flyTo([a.lat, a.lon], 15);
  }).catch(e => console.debug(e)); // ohne Leaflet bleibt der OSM-Link daneben
}
resultsEl.addEventListener('click', e => {
  const fav = e.target.closest('button[data-fav]');
  if (fav) {
    const all = favStore(), q = state.lastData.q, set = new Set(arr(all[q], 200));
    set.has(fav.dataset.fav) ? set.delete(fav.dataset.fav) : set.add(fav.dataset.fav);
    all[q] = [...set]; store.set('sm_fav', all);
    if ($('onlyFav').checked) compute(); else { fav.setAttribute('aria-pressed', String(set.has(fav.dataset.fav))); fav.textContent = set.has(fav.dataset.fav) ? '♥' : '♡'; $('favCount').textContent = String(set.size); }
    return;
  }
  const nope = e.target.closest('button[data-hide]');
  if (nope) { toggleHidden(+nope.dataset.hide); return; }
  const link = e.target.closest('button[data-link]');
  if (link) { copyAreaLink(link); return; }
  const on = e.target.closest('button[data-map]'); // R6-269: Viertel auf der eigenen Karte zeigen
  if (on) { showOnMap(+on.dataset.map); return; }
  const ll = e.target.closest('button[data-ll]'); // Nachbarviertel auf der Karte zeigen
  if (ll) { // eine zugeklappte Karte geht dafür auf
    if ($('mapWrap').hidden) chooseMap(false);
    loadLeaflet().then(() => {
      if (!state.lastView) return;
      renderMap(state.lastView.ranked, state.lastData.geo, state.lastView.r, state.lastData.pois);
      state.map.setView(ll.dataset.ll.split(',').map(Number), 15); $('map').scrollIntoView({ block: 'center', behavior: reduceMotion() ? 'auto' : 'smooth' });
    }).catch(e => console.debug(e));
    return;
  }
  const chip = e.target.closest('button.chip[data-p]');
  if (chip && state.lastView) {
    const i = +chip.dataset.i, j = +chip.dataset.p, box = $('bd-' + i), open = chip.getAttribute('aria-expanded') === 'true';
    box.parentElement.querySelectorAll('button.chip').forEach(x => x.setAttribute('aria-expanded', 'false'));
    if (open) { box.hidden = true; return; }
    chip.setAttribute('aria-expanded', 'true');
    const a = state.lastView.ranked[i], p = state.lastView.ppl[j];
    const parts = SM.breakdown(a.norm, p.w, a.group.scores[j], p);
    box.className = 'breakdown ' + SM.personColor(j);
    box.innerHTML = SM.personBadge(p, j) + t('<b>{name}: {score} von 100.</b>', { name: escapeHtml(p.name), score: a.group.scores[j] }) + ' ' + (parts.length
      ? parts.map(x => `${lab(x.label)} <b class="${x.pts > 0 ? 'pos' : 'neg'}">${x.pts > 0 ? '+' : ''}${x.pts}</b>`).join(' · ') : t('Hier gibt es nichts, was diese Person sucht oder stört.'));
    box.hidden = false;
  }
});

resultsEl.addEventListener('keydown', e => {
  if (e.key !== 'Escape') return;
  const chip = resultsEl.querySelector('button.chip[aria-expanded="true"]');
  if (chip) { chip.setAttribute('aria-expanded', 'false'); $('bd-' + chip.dataset.i).hidden = true; chip.focus(); }
});
$('compare').addEventListener('keydown', e => { if (e.key === 'Escape' && $('cmpClose')) $('cmpClose').click(); });
// Zwei bis vier Viertel nebeneinander (R6-271)
function renderCompare(gone = '') { // gone: welches Viertel gerade herausgefallen ist (R7-219)
  const el = $('compare');
  if (state.lastView) setState({ cmp: state.cmp.filter(k => state.lastView.okAreas.some(a => areaKey(a) === k)) }); // R6-322: auch außerhalb der Top-Liste
  if (!state.lastView || state.cmp.length < 2) { renderCompare.last = null; el.innerHTML = state.cmp.length === 1 ? '<p class="muted">' + t('Wähle ein zweites Viertel zum Vergleichen.') + '</p>' : ''; return; }
  const { okAreas, ppl } = state.lastView;
  const areas = state.cmp.map(k => okAreas.find(a => areaKey(a) === k)), two = areas.length === 2;
  const pair = new Map(), vs = (i, j) => pair.get(`${i},${j}`) || pair.set(`${i},${j}`, SM.compareAreas(areas[i], areas[j], ppl)).get(`${i},${j}`);
  const head = vs(0, 1);
  // Eine Zeile: pick holt die Zelle aus einem Paarvergleich; ✓ bekommen alle, die mit der besten Spalte gleichauf sind (nie alle)
  const row = (label, pick, badge = '') => {
    let best = 0;
    areas.forEach((a, i) => { if (i && pick(vs(best, i)).win === 2) best = i; });
    const vals = areas.map((a, i) => i ? pick(vs(0, i)).b : pick(head).a), wins = areas.map((a, i) => i === best || pick(vs(best, i)).win === 0), all = wins.every(Boolean);
    return `<tr><th scope="row">${badge}${escapeHtml(label)}</th>${vals.map((v, i) => wins[i] && !all ? `<td class="win">${v} ✓</td>` : `<td>${v}</td>`).join('')}</tr>`;
  };
  const list = areas.map(a => a.name).join(', '), names = { a: areas[0].name, b: areas[1].name };
  const msg = two ? t('Vergleich {a} gegen {b} geöffnet.', names) : t('Vergleich geöffnet: {list}.', { list });
  if (renderCompare.last !== msg) { renderCompare.last = msg; $('cmpMsg').textContent = gone ? `${gone} ${msg}` : msg; }
  const title = two ? t('Vergleich: {a} gegen {b}', { a: escapeHtml(names.a), b: escapeHtml(names.b) }) : t('Vergleich: {list}', { list: escapeHtml(list) });
  el.innerHTML = `<div class="card">${gone ? `<p class="hint">${escapeHtml(gone)}</p>` : ''}<div class="cmp-scroll" role="region" tabindex="0" aria-label="${t('Vergleichstabelle, seitlich scrollbar')}"><table class="cmp-table"><caption>${title}</caption>
    <thead><tr><td></td>${areas.map(a => `<th scope="col">${escapeHtml(a.name)}</th>`).join('')}</tr></thead>
    <tbody>${row(solo() ? t('Gesamtwert') : t('Gruppenwert'), c => c.total)}
    ${head.persons.map((p, k) => row(t('Zufriedenheit {name}', { name: p.name }), c => c.persons[k], solo() ? '' : SM.personBadge(p, k))).join('')}
    ${head.cats.map((x, k) => row(t('{label} (Anzahl)', { label: lab(x.label) }), c => c.cats[k])).join('')}
    ${SM.compareFacts(areas).map(f => `<tr><th scope="row">${f.label}</th>${f.cells.map((v, i) => f.wins[i] ? `<td class="win">${v} ✓</td>` : `<td>${v}</td>`).join('')}</tr>`).join('')}</tbody></table></div>
    <button type="button" class="link" id="cmpClose">${t('Vergleich schließen')}</button></div>`;
  $('cmpClose').onclick = () => { setState({ cmp: [] }); resultsEl.querySelectorAll('input[data-k]').forEach(x => { x.checked = false; }); renderCompare(); };
}

// Kartenfilter (Person, Orte) einmal aufbauen
function buildMapBar(ppl) {
  const sel = $('mapWho'), keep = sel.value;
  sel.innerHTML = '<option value="g">' + t('Gruppe') + '</option>' + ppl.map((p, i) => `<option value="${i}">${escapeHtml(p.name)}</option>`).join('');
  const want = mapPending ? mapPending.mw : keep;
  if ([...sel.options].some(o => o.value === want)) sel.value = want;
  $('mapWhoWrap').hidden = ppl.length < 2; // allein: Auswahl ist sinnlos
  if (!$('poiToggles').children.length) {
    $('poiToggles').innerHTML = Object.entries(SM.CATEGORIES).map(([k, c]) => `<label><input type="checkbox" data-poi="${k}"> ${SMMap.icon(k)} ${lab(c.label)}<span class="cnt muted"></span></label>`).join('');
    $('poiToggles').onchange = () => state.lastView && renderMap(state.lastView.ranked, state.lastData.geo, state.lastView.r, state.lastData.pois);
  }
  if (mapPending) { buildMapBar.seeded = true; $('poiToggles').querySelectorAll('input').forEach(x => { x.checked = mapPending.m.includes(x.dataset.poi); }); }
  else if (!buildMapBar.seeded && ppl.length) { // erste Ansicht: Orte der Kategorien zeigen, die der Gruppe wichtig sind (R5-74); danach gilt die Wahl der Person
    buildMapBar.seeded = true;
    const want = new Set(ppl.flatMap(p => Object.entries(p.w || {}).filter(([, v]) => v > 0).map(([k]) => k)).filter(k => k !== 'transit' && k !== 'food'));
    $('poiToggles').querySelectorAll('input').forEach(x => { x.checked = want.has(x.dataset.poi); });
  }
  mapPending = null;
}
$('mapWho').addEventListener('change', () => state.lastView && renderMap(state.lastView.ranked, state.lastData.geo, state.lastView.r, state.lastData.pois));
function setMapHidden(hide) { // nur DOM: läuft schon beim Start (applyForm), bevor die Karte existiert
  $('mapWrap').hidden = hide;
  $('mapToggle').textContent = hide ? t('Karte einblenden') : t('Karte ausblenden'); $('mapToggle').setAttribute('aria-expanded', String(!hide));
  $('mapSection').classList.toggle('closed', hide);
  $('viewList').setAttribute('aria-pressed', String(hide)); $('viewMap').setAttribute('aria-pressed', String(!hide));
}
// Sichtbar gewordene Karte neu zeichnen (Größe und Ausschnitt stimmen erst jetzt)
function redrawMap() {
  if ($('mapWrap').hidden) return;
  setTimeout(() => { if (state.map) state.map.invalidateSize(); renderMap.key = null; if (state.lastView && !$('mapWrap').hidden) renderMap(state.lastView.ranked, state.lastData.geo, state.lastView.r, state.lastData.pois); }, 0);
}
// Theme gewechselt: Karte in den neuen Farben zeichnen (der Ausschnitt bleibt)
new MutationObserver(() => { if (state.map && state.lastView && !$('mapWrap').hidden) renderMap(state.lastView.ranked, state.lastData.geo, state.lastView.r, state.lastData.pois); }).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
function chooseMap(hide) {
  setMapHidden(hide);
  if (narrowMq.matches) store.set('sm_mapm', !hide); else { deskMapHidden = hide; saveForm(); }
  redrawMap();
}
$('mapToggle').onclick = () => chooseMap(!$('mapWrap').hidden);
$('viewList').onclick = () => chooseMap(true);
$('viewMap').onclick = () => chooseMap(false);

// R5-11: Kacheln (IP an OSM) erst nach Klick; gilt bis zum Neuladen, wird nicht gespeichert.
let tilesOn = false, tileLayer = null, tilesDone = null; // tilesDone: Anzeige R5-168
function syncTileAsk() {
  $('tileAsk').hidden = tilesOn;
  if (!tilesOn || !state.map || tileLayer) return;
  tileLayer = L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>' })
    .on('tileerror', () => { $('tileMsg').hidden = false; }).on('tileload', () => { $('tileMsg').hidden = true; })
    .on('loading', function () { if (window.netTrack) tilesDone = window.netTrack(new URL(this._url).host); }).on('load', () => { if (tilesDone) tilesDone(); }).addTo(state.map);
}
$('tileLoad').onclick = () => { tilesOn = true; syncTileAsk(); };

function ensureMap() {
  if (!window.L || state.map) return !!state.map;
  // Mausrad scrollt die Seite; nach Klick in die Karte zoomt es. Am Handy scrollt auch ein Finger die Seite, zwei Finger bewegen die Karte (R6-314)
  const calm = reduceMotion(); // Zoom-, Blend- und Schwunganimationen rechnet Leaflet selbst, die CSS-Regel erreicht sie nicht
  setState({ map: L.map('map', { scrollWheelZoom: false, dragging: !L.Browser.mobile, zoomAnimation: !calm, fadeAnimation: !calm, markerZoomAnimation: !calm, inertia: !calm }) });
  state.map.on('click', () => state.map.scrollWheelZoom.enable()); state.map.on('mouseout', () => state.map.scrollWheelZoom.disable());
  syncTileAsk();
  dispatchEvent(new CustomEvent('staymatch:map', { detail: state.map })); // app-more.js: Punkt-Check und Heatmap
  // Knopf: Ausschnitt der besten Viertel wiederherstellen
  const Fit = L.Control.extend({ onAdd: () => { const b = L.DomUtil.create('button', 'mapfit'); b.type = 'button'; b.textContent = '⤢'; b.title = b.ariaLabel = t('Ausschnitt zurücksetzen');
    L.DomEvent.disableClickPropagation(b); b.onclick = () => { renderMap.key = null; if (state.lastView) renderMap(state.lastView.ranked, state.lastData.geo, state.lastView.r, state.lastData.pois); }; return b; } });
  new Fit({ position: 'topleft' }).addTo(state.map);
  return true;
}
// Ausgewertete Fläche als gestrichelter Rahmen
function drawBBox(geo) {
  if (state.bboxLayer) state.bboxLayer.remove();
  const [s, w, n, e] = geo.bbox;
  setState({ bboxLayer: L.rectangle([[s, w], [n, e]], { color: '#888', weight: 1, dashArray: '6 6', fill: false, interactive: false }).addTo(state.map) });
}
// Schon während des Ladens die Stadt zeigen (die Orte brauchen bis zu 2 Minuten)
function previewMap(geo) {
  if ($('mapWrap').hidden) return; // zugeklappte Karte: auch bei der Live-Suche kein Leaflet laden (R6-233, R6-277)
  if (!window.L) { const ctrl = runCtrl; loadLeaflet().then(() => { if (ctrl && runCtrl === ctrl) previewMap(geo); }).catch(() => {}); return; } // Suche schon vorbei: renderMap/restoreMap zeigen den richtigen Stand
  $('mapSection').hidden = false;
  if (!ensureMap()) return;
  state.map.invalidateSize(); drawBBox(geo);
  state.map.fitBounds([[geo.bbox[0], geo.bbox[1]], [geo.bbox[2], geo.bbox[3]]]);
}

// Suche gescheitert oder abgebrochen: Rahmen und Ausschnitt der angezeigten Ergebnisse wiederherstellen
function restoreMap() {
  if (!state.map) return;
  if (state.lastView) { renderMap.key = null; renderMap(state.lastView.ranked, state.lastData.geo, state.lastView.r, state.lastData.pois); }
  else if (state.bboxLayer) { state.bboxLayer.remove(); setState({ bboxLayer: null }); }
}
// Leaflet erst beim ersten Kartenbedarf laden (spart beim Start Skript und Stylesheet). Erst fertig, wenn auch das Stylesheet da ist, sonst misst die Karte falsch.
let leafletP = null;
function loadLeaflet() {
  if (window.L) return Promise.resolve();
  const add = (tag, props) => new Promise((ok, no) => { const el = Object.assign(document.createElement(tag), props, { onload: ok, onerror: () => { el.remove(); no(new Error('Leaflet')); } }); document.head.appendChild(el); });
  leafletP = leafletP || Promise.all([add('link', { rel: 'stylesheet', href: '/vendor/leaflet/leaflet.css' }), add('script', { src: '/vendor/leaflet/leaflet.js' })]).catch(e => { leafletP = null; throw e; });
  return leafletP;
}
function renderMap(ranked, geo, r = C.RADIUS.area, pois = []) {
  // Zugeklappte Karte: nur die Leiste zeigen, Leaflet und Kreise erst beim Öffnen (R6-277)
  if ($('mapWrap').hidden) { $('mapSection').hidden = false; buildMapBar(state.lastView ? state.lastView.ppl : []); return; }
  if (!window.L) { loadLeaflet().then(() => state.lastView && renderMap(state.lastView.ranked, state.lastData.geo, state.lastView.r, state.lastData.pois)).catch(() => { $('mapSection').hidden = false; $('tileAsk').hidden = true; $('tileMsg').hidden = false; }); return; }
  $('mapSection').hidden = false;
  buildMapBar(state.lastView ? state.lastView.ppl : []);
  ensureMap();
  state.map.invalidateSize();
  drawBBox(geo);
  // Ausschnitt nur ändern, wenn sich die Auswahl ändert (sonst springt die Karte bei jeder Änderung zurück); verborgen: später einpassen
  const key = ranked.map(a => a.name).join('|');
  if (renderMap.keep && renderMap.key) renderMap.key = key;
  renderMap.keep = false;
  if (key !== renderMap.key && !$('mapWrap').hidden) {
    renderMap.key = key;
    let bounds = L.latLngBounds(ranked.map(a => [a.lat, a.lon]));
    // Weit gestreut: auf die Top 3 zoomen
    if (ranked.length > 3 && bounds.getNorthEast().distanceTo(bounds.getSouthWest()) > 12000) bounds = L.latLngBounds(ranked.slice(0, 3).map(a => [a.lat, a.lon]));
    state.map.fitBounds(bounds.pad(0.3), { maxZoom: 14 });
  }
  const who = $('mapWho').value, pi = who === 'g' ? -1 : +who;
  const score = a => pi < 0 ? a.group.total : a.group.scores[pi];
  const css = getComputedStyle(document.documentElement), col = k => css.getPropertyValue('--' + k).trim() || '#888'; // Farben aus dem Theme
  const color = (a, i) => pi < 0 ? (i === 0 ? col('accent') : '#888') : (score(a) >= 70 ? col('good') : score(a) < 40 ? col('warn') : '#888');
  $('mapLegend').textContent = pi < 0 ? t('Nummern = beste Viertel, Platz 1 farbig. Kleine Punkte = weitere bewertete Viertel (grün gut, rot schwach). Gestrichelt: ausgewertete Fläche.')
    : t('Kreise für {name}: grün ab 70, orange unter 40, grau dazwischen. Kleine Punkte = weitere Viertel (grün gut, rot schwach).', { name: state.lastView.ppl[pi].name });
  if (L.Browser.mobile) $('mapLegend').textContent = t('Mit zwei Fingern bewegen.') + ' ' + $('mapLegend').textContent;
  $('mapLegend').textContent += ' ' + t('Raute = Zentrum (Annahme): von dort sind Entfernung und Preislage gerechnet.');
  $('mapLegend').textContent += ' ' + t('Kreis = {d} Luftlinie, etwa {min} Min. zu Fuß (Luftlinie × 1,3).', { d: window.StayMatchI18n.dist(r), min: SM.walkMin(r) });
  if (pi >= 0) $('mapLegend').insertAdjacentHTML('afterbegin', SM.personBadge(state.lastView.ppl[pi], pi)); // R6-297: Pins in der Farbe der Person
  // Weitere bewertete Viertel als kleine Punkte (grün gut, rot schwach)
  const rest = (state.lastView ? state.lastView.okAreas : []).filter(a => !ranked.includes(a)).sort((x, y) => score(y) - score(x)).slice(0, 150);
  const on = [...$('poiToggles').querySelectorAll('input:checked')].map(x => x.dataset.poi);
  // R6-307: Schichten nur neu bauen, wenn sich etwas Gezeichnetes ändert, nicht bei jeder Neuberechnung (z. B. Tippen im Namensfeld)
  const mark4 = a => [a.name, a.lat, a.lon, score(a)];
  const sig = JSON.stringify([geo.lat, geo.lon, r, pi < 0 ? '' : state.lastView.ppl[pi].name, pi, on, col('accent'), col('good'), col('warn'), ranked.map(mark4), rest.map(mark4)]);
  if (state.layer && sig === renderMap.sig && pois === renderMap.pois) return;
  renderMap.sig = sig; renderMap.pois = pois;
  if (state.layer) state.layer.remove();
  if (state.poiLayer) state.poiLayer.remove();
  setState({ poiLayer: null });
  const goto = i => { if (document.documentElement.dataset.pointcheck) return; const el = $('area-' + i); if (el) { el.scrollIntoView({ block: 'center', behavior: reduceMotion() ? 'auto' : 'smooth' }); el.focus({ preventScroll: true }); } };
  const mark = (i, on) => { const el = $('area-' + i); if (el) el.classList.toggle('hl', on); };
  // Kreis = Wertungsradius (gleich wie in der Wertung und im Airbnb-Ausschnitt)
  setState({ circles: ranked.map((a, i) => {
    const c = L.circle([a.lat, a.lon], { radius: r, color: color(a, i), weight: 2, fillOpacity: 0.12 }); // Tooltip nur am Pin
    c.on('click', () => goto(i)); c.on('mouseover', () => { mark(i, true); aimBox(i); }); c.on('mouseout', () => { mark(i, false); aimBox(0); });
    return c;
  }) });
  const pins = ranked.map((a, i) => {
    const m = L.marker([a.lat, a.lon], { icon: L.divIcon({ className: '', html: `<div class="numpin ${pi >= 0 ? SM.personColor(pi) : i ? 'n' : ''}">${i + 1}</div>`, iconSize: [24, 24] }), keyboard: false })
      .bindTooltip(`${i + 1}. ${escapeHtml(a.name)} (${pi < 0 ? '' : escapeHtml(state.lastView.ppl[pi].name) + ': '}${score(a)})`);
    m.on('click', () => goto(i)); return m;
  });
  const others = rest.map(a =>
    L.circleMarker([a.lat, a.lon], { radius: 5, weight: 1, color: `hsl(${Math.round(Math.max(0, Math.min(100, score(a))) * 1.2)},65%,45%)`, fillOpacity: 0.7 }).bindTooltip(`${escapeHtml(a.name)} (${score(a)})`));
  // Suchausschnitt der Airbnb-Suche: Platz 1, folgt der Karte unter Maus oder Fokus (aimBox)
  boxAreas = ranked; boxR = r;
  const box = searchBox = L.rectangle(boxBounds(ranked[0]), { color: col('accent'), weight: 1, dashArray: '4 4', fill: false, interactive: false }).bindTooltip(boxTip(0));
  // R6-270: der Punkt, von dem „km zum Zentrum“ und die Preislage ausgehen (Ortssuche bzw. Vorab-Datei, also eine Annahme)
  const centre = L.marker([geo.lat, geo.lon], { icon: L.divIcon({ className: '', html: '<div class="centrepin"></div>', iconSize: [16, 16] }), keyboard: false, interactive: false, zIndexOffset: 1000 })
    .bindTooltip(t('Zentrum (Annahme)'), { permanent: true, direction: 'bottom', offset: [0, 6], className: 'centretip' });
  setState({ layer: L.layerGroup([...others, ...state.circles, box, ...pins, centre]).addTo(state.map) });
  // Orte als Punkte (nur in den gezeigten Vierteln, höchstens 1500)
  const { dots, cnt } = SMMap.pick(pois, ranked, r, on);
  $('poiToggles').querySelectorAll('input').forEach(x => { const n = x.parentElement.querySelector('.cnt'); if (n) n.textContent = ` (${(cnt[x.dataset.poi] || 0).toLocaleString(document.documentElement.lang || undefined)})`; });
  if (on.length) {
    const canvas = renderMap.canvas = renderMap.canvas || L.canvas({ padding: 0.3 }); // einmal anlegen, sonst wächst die Kartenebene
    setState({ poiLayer: L.layerGroup(dots.map(p => {
      const m = SMMap.marker(p, canvas);
      if (p.name) m.bindTooltip(escapeHtml(SM.placeName(p)));
      return m;
    })).addTo(state.map) });
  }
}

$('f').addEventListener('submit', e => { e.preventDefault(); run(); });
// Auswahlfelder schicken bei Enter von sich aus nicht ab
$('f').addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.tagName === 'SELECT') { e.preventDefault(); $('f').requestSubmit(); } });

// ---- Reise per Link teilen (alles steht im Teil nach #, wird nie an einen Server geschickt) ----
const mapState = () => ({ m: [...$('poiToggles').querySelectorAll('input:checked')].map(x => x.dataset.poi), mw: $('mapWho').value || 'g' });
const shareState = () => ({ ...formState(), ...mapState(), fairness, people, wishes, votes: window.SMExtra && SMExtra.votes(),
  favs: state.lastData && cityId($('city').value) === state.lastData.input ? [...favSet()] : [],
  results: state.lastView && cityId($('city').value) === state.lastData.input ? state.lastView.ranked.slice(0, 8).map(a => ({ name: a.name, lat: a.lat, lon: a.lon, total: a.group.total, scores: a.group.scores })) : [] });
// Gemerkte Viertel aus einem Teilen-Link (R6-210): angezeigt, aber erst auf Knopfdruck eigene Favoriten (und damit Stimmen)
let linkFavs = null;
function renderLinkFavs() {
  let el = $('linkFavs');
  if (!el) { el = document.createElement('div'); el.id = 'linkFavs'; el.className = 'hint'; $('whatif').before(el); }
  const here = linkFavs && state.lastData && cityId(linkFavs.c) === state.lastData.input, mine = favSet();
  const found = here ? SM.remapKeys(linkFavs.keys, state.lastData.areas, areaKey).map(k => state.lastData.areas.find(a => areaKey(a) === k)).filter(Boolean) : [];
  el.hidden = !found.some(a => !mine.has(areaKey(a)));
  if (el.hidden) { el.innerHTML = ''; return; }
  const list = found.map(a => `<b>${escapeHtml(a.name)}</b>`).join(', '), take = t('Als Favoriten übernehmen');
  el.innerHTML = '📌 ' + t('Im Link gemerkt: {list}', { list }) + ` <button type="button" class="link">${take}</button>`;
  el.querySelector('button').onclick = () => {
    const all = favStore(), q = state.lastData.q;
    all[q] = [...new Set([...arr(all[q], 200), ...found.map(areaKey)])].slice(0, 200);
    store.set('sm_fav', all); compute();
  };
}
let mapPending = null; // Kartenzustand aus einem Teilen-Link, wird beim ersten Zeichnen übernommen
let sharedPast = false;
// Vor einem Teilen-Link die eigene Gruppe als „Vorherige Gruppe“ sichern
let keptOwn = false;
function keepOwnGroup(incoming) {
  keptOwn = false;
  if (people.length < 2 || JSON.stringify(people) === JSON.stringify(incoming)) return; // eine einzelne Standardperson ist nichts Eigenes
  keptOwn = store.set('sm_prevgroup', { name: t('Vorherige Gruppe'), people: clone(people) }); renderTpl();
}
function applyShared(s, msg) {
  try {
    if (!s) return false;
    keepOwnGroup(s.people);
    offerUndo((msg || t('Reise aus dem Link geladen. Deine bisherigen Eingaben kannst du zurückholen.')) + (keptOwn ? ' ' + t('Deine bisherige Gruppe liegt unter „Vorherige Gruppe“ in den gespeicherten Gruppen.') : ''), true); // ganzer Zustand, bis zur nächsten eigenen Änderung
    people = s.people;
    if (s.wishes) { wishes = cleanWishes(s.wishes); store.set('sm_wishes', wishes); renderWishes(); } // alte Links ohne Wünsche bleiben gültig
    if (s.fairness != null) { fairness = s.fairness; store.set('sm_fair', fairness); updateFair(); }
    SM.useMode?.(s.mode);
    applyForm(s.form); mapPending = s.map; linkFavs = { c: s.form.c, keys: s.favs };
    if (s.form.i && s.form.i < ymd(new Date())) { sharedPast = true; $('undoMsg').textContent += ' ' + t('Die Reisedaten im Link lagen in der Vergangenheit, wir haben Standarddaten eingesetzt.'); } // der Hinweis bleibt im Rückgängig-Feld stehen, auch wenn die Suche die Statuszeile überschreibt
    syncMin(false);
    save(false); renderPeople(); updateBudget(); saveForm();
    return true;
  } catch { return false; }
}
// Teilen-Link; „ohne Namen“ und „nur Initialen“ gelten auch für den Link auf ein einzelnes Viertel
function shareUrl(short) {
  const anon = $('shareAnon') && $('shareAnon').checked;
  const initials = !anon && !!($('shareInit') && $('shareInit').checked); // „nur Initialen“: A. B. statt Klarname; „ohne Namen“ hat Vorrang
  const link = SM.shareLink({ ...shareState(), anon, initials, ...(short && { results: null }) }).then(h => location.origin + location.pathname + '#t=' + h);
  return { anon, initials, link };
}
// Safari erlaubt das Kopieren nur direkt im Klick: die Zwischenablage darf auf den Text warten
async function copyWhenReady(text) {
  if (window.ClipboardItem && navigator.clipboard.write) try { return await navigator.clipboard.write([new ClipboardItem({ 'text/plain': text.then(u => new Blob([u], { type: 'text/plain' })) })]); } catch {}
  await navigator.clipboard.writeText(await text);
}
async function copyAreaLink(btn) {
  const name = btn.dataset.link.split('@')[0], link = shareUrl().link.then(u => u + '&a=' + encodeURIComponent(SM.areaSlug(name)));
  if (await window.SMShare?.link(link, false, $('cmpMsg'))) return;
  try { await copyWhenReady(link); btn.textContent = t('✅ Kopiert'); $('cmpMsg').textContent = t('Link zu {name} kopiert.', { name }); }
  catch {
    const url = await link;
    let box = btn.parentElement.querySelector('input.linkbox');
    if (!box) { box = document.createElement('input'); box.className = 'linkbox'; box.readOnly = true; box.setAttribute('aria-label', t('Link zu {name}', { name })); btn.after(box); }
    box.value = url; box.select(); $('cmpMsg').textContent = t('Kopieren nicht möglich. Kopiere den Link aus dem Feld.');
  }
}
$('share').onclick = async () => {
  const { anon, initials, link } = shareUrl();
  const sent = await window.SMShare?.link(link, !anon && !initials && !solo(), $('shareMsg')); // Handy: Teilen-Menü
  if (sent === 'cancel') return;
  if (!sent) try { await copyWhenReady(link); $('shareMsg').textContent = initials && !solo() ? t('✅ Link kopiert, mit den Initialen der Mitreisenden.') : !solo() && !anon ? t('✅ Link kopiert, mit den Namen der Mitreisenden. Wer den Link hat, sieht sie. Für einen Link ohne Namen: „Ohne Namen teilen“ ankreuzen.') : solo() ? t('✅ Link kopiert. Damit öffnest du deine Suche auch auf einem anderen Gerät.') : t('✅ Link kopiert. Schick ihn in den Gruppenchat.'); }
  catch {
    // Der erzeugte Link (auch der anonyme) steht in einem markierbaren Feld; er kommt nicht in die Adresszeile
    let box = $('shareFallback');
    if (!box) { box = document.createElement('input'); box.id = 'shareFallback'; box.readOnly = true; box.setAttribute('aria-label', 'Link'); $('shareMsg').after(box); }
    box.value = await link; box.select();
    $('shareMsg').textContent = t('Kopieren nicht möglich. Kopiere den Link aus dem Feld.');
  }
  // R8-E4: der Link kommt nie in die Adresszeile, sonst stünden die Namen in Verlauf, Lesezeichen und Bildschirmfotos
};
// Alle lokalen Daten löschen (Namen, Gruppen, Favoriten, Reise, Städte-Cache): alles unter sm_, nach Rückfrage
const clearStored = (keep = []) => { dropTrip(); try { Object.keys(localStorage).filter(k => k.startsWith('sm_') && !keep.includes(k)).forEach(k => localStorage.removeItem(k)); } catch {} };
const reloadClean = query => { history.replaceState(null, '', location.pathname + query); $('wipeMsg').textContent = t('Gelöscht. Die Seite wird neu geladen.'); setTimeout(() => location.reload(), 600); };
const cacheStays = ok => { if (!ok) alert(t('Die gespeicherten Städte ließen sich nicht löschen. Entferne sie in den Browser-Einstellungen (Website-Daten löschen).')); };
$('wipeAll').onclick = () => {
  if (!confirm(t('Alle lokal gespeicherten Daten dieser Seite löschen (Reisende, Gruppen, Favoriten, Reisen)? Das lässt sich nicht rückgängig machen.'))) return;
  clearStored(); SMCache.clear().then(ok => { cacheStays(ok); reloadClean(location.search); });
};
// R6-295: Neu beginnen. ?c= fällt auch weg, sonst stünde die alte Stadt gleich wieder da
$('restart').onclick = () => {
  if (!confirm(t('Neu beginnen? Reisende, gespeicherte Gruppen und Reisen, Wünsche, Budget und alle Einstellungen werden zurückgesetzt. Favoriten und Erinnerungen bleiben.'))) return;
  clearStored(['sm_fav', 'sm_memories']); SMCache.clear().then(ok => { cacheStays(ok); reloadClean(''); });
};
// Beim Hineinspringen alles markieren: die gemerkte Stadt lässt sich sofort überschreiben
{
  let first = false; // erster Klick ins Feld: die Markierung nicht durch das Loslassen der Maus aufheben
  $('city').addEventListener('mousedown', () => { first = document.activeElement !== $('city'); });
  $('city').addEventListener('mouseup', e => { if (first) e.preventDefault(); first = false; });
  $('city').addEventListener('focus', () => $('city').select());
}
// Stadt im Feld geändert, Ergebnisse gehören aber zur alten Stadt
$('city').addEventListener('input', () => {
  $('choices').hidden = true; saveForm(); markCity(false);
  renderStale();
});
// Deeplink von der Startseite: ?c=Lissabon&i=2026-05-01&o=2026-05-05&n=2&t=party,chill&w=luxury
{
  const q = new URLSearchParams(location.search), n = Math.floor(+q.get('n'));
  if (!location.hash.startsWith('#t=') && q.get('c')) {
    applyForm({ c: q.get('c'), i: q.get('i'), o: q.get('o') }); syncMin(false);
    // ?t=party,chill: je ein Typ pro Person (auch „quiet“), Unbekanntes fällt weg; ?w=luxury,quiet: Wünsche zusätzlich anhaken
    const list = k => String(q.get(k) || '').split(',');
    const tps = list('t').map(SM.typePerson).filter(Boolean).slice(0, 16), count = Math.max(n > 1 && n <= 16 ? n : 1, tps.length);
    if (tps[0]) people[0] = SM.cleanPerson({ name: people[0].name, ...tps[0] }) || people[0];
    if (count > 1 && people.length === 1) people = Array.from({ length: count }, (_, i) => i ? SM.cleanPerson({ name: t('Person {n}', { n: i + 1 }), ...tps[i] }) : people[0]);
    const extra = cleanWishes(list('w'));
    if (extra.length) { wishes = cleanWishes([...wishes, ...extra]); store.set('sm_wishes', wishes); }
    saveForm(); store.set('sm_people', people);
  }
  window.SMDeepLink = q; // k (Kinder) und b (Budget pro Nacht) übernimmt app-extra.js
  // Nur ?c= bleibt stehen (Lesezeichen, R6-289); die übrigen Parameter würden sonst bei jedem Neuladen wieder gewinnen
  if (location.search) history.replaceState(null, '', location.pathname + (q.get('c') ? '?c=' + encodeURIComponent(q.get('c')) : '') + location.hash);
}
function openShared() {
  if (!location.hash.startsWith('#t=')) return;
  const token = () => location.hash.slice(3).split('&')[0], h = token(); // „&a=…“ ist der Anker auf ein Viertel
  if (!h.startsWith('z.')) return showShared(SM.shareDecode(h)); // ungepackt (alte Links): sofort
  SM.shareRead(h).then(s => { if (token() === h) showShared(s); }); // inzwischen geändert: nicht mehr anwenden
}
function showShared(s) {
  sharedPast = false;
  if (applyShared(s)) {
    window.SMShared = s; dispatchEvent(new Event('staymatch:shared')); // app-top.js zeigt das mitgeschickte Ergebnis
    showAlert('');
    $('status').textContent = t('Reise aus dem Link geladen. Die Suche startet gleich, du kannst dich danach selbst eintragen.');
    if (sharedPast) $('status').textContent += ' ' + t('Die Reisedaten im Link lagen in der Vergangenheit, wir haben Standarddaten eingesetzt.');
    if ($('city').value.trim()) setTimeout(() => run(), 0);
  } else { showAlert(t('Der Link ist beschädigt oder neuer als diese Seite. Lade die Seite neu.')); }
}
openShared();
window.addEventListener('hashchange', () => {
  wantArea = SM.hashAnchor(location.hash);
  if (location.hash.startsWith('#a=')) showLinked(); else openShared(); // nur der Anker: keine neue Suche
}); // neuer Link in die Adresszeile des offenen Tabs eingefügt

// Brücke zum Plugin: alle bewerteten Viertel + Gruppe speichern, Plugin übernimmt sie
// Namen der Mitreisenden nur speichern, wenn ein Plugin sie liest; sonst alten Stand entfernen
// R6-252: gesammelt schreiben (Tippen im Namensfeld rechnet laufend neu); alle Viertel bleiben, das Plugin ordnet jedes Inserat dem nächsten zu
let tripTimer = null, tripJob = null;
const flushTrip = () => { clearTimeout(tripTimer); const job = tripJob; tripJob = null; if (job) job(); };
addEventListener('pagehide', flushTrip);
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') flushTrip(); });
const dropTrip = () => { clearTimeout(tripTimer); tripJob = null; };
// Gespeicherte Reise läuft nach dem Abreisetag ab (Namen Dritter bleiben nicht liegen)
const pruneTrip = () => { try { const tr = JSON.parse(localStorage.getItem('sm_trip') || 'null'); if (tr && SM.tripExpired(tr)) localStorage.removeItem('sm_trip'); } catch { try { localStorage.removeItem('sm_trip'); } catch {} } };
pruneTrip();
function saveTrip(geo, areas, ppl) {
  dropTrip();
  if (ppl.length !== people.length) return;
  if (!document.documentElement.dataset.staymatchExtension) { try { localStorage.removeItem('sm_trip'); } catch {} return; }
  tripJob = () => writeTrip(geo, areas, ppl); tripTimer = setTimeout(flushTrip, 800);
}
function writeTrip(geo, areas, ppl) {
  const b = budgetNums();
  const v = JSON.stringify(SM.tripOf({ city: geo.name, checkin: $('checkin').value, checkout: $('checkout').value, nights: b.n, budget: b.total, currency: $('currency').value, ppl, wishes, areas, pois: state.lastData?.pois, beaches: state.lastData?.beaches, bbox: geo.bbox, r: state.lastData?.scoredR, own: store.get('sm_places', []), arrival: window.SMApp?.arrival?.() }));
  try { localStorage.setItem('sm_trip', v); }
  catch { // Speicher voll: alte Stadt-Caches löschen und nochmal
    try { Object.keys(localStorage).filter(k => k.startsWith('sm_osm')).forEach(k => localStorage.removeItem(k)); localStorage.setItem('sm_trip', v); } catch {}
  }
  window.dispatchEvent(new Event('staymatch:trip'));
}
// Hinweis, ob das Plugin installiert ist (setzt bridge.js)
const extCheck = () => {
  if (document.documentElement.dataset.staymatchExtension) {
    if (!state.lastView) return; // vor den Ergebnissen kein Hinweis: er konkurriert mit der Statuszeile
    if (state.lastView && !extCheck.done) { extCheck.done = 1; saveTrip(state.lastData.geo, state.lastView.byTotal, state.lastView.ppl); } // spät erkannt: nachholen
    extText(); }
};
function extText() { $('extHint').hidden = false; $('extHint').textContent = solo() ? t('✅ Plugin verbunden: Auf der Airbnb-Seite siehst du direkt die Top 3 für dich.') : t('✅ Plugin verbunden: Auf der Airbnb-Seite siehst du direkt die Top 3 für euch.'); }
// Spätes Setzen erkennen
new MutationObserver(extCheck).observe(document.documentElement, { attributes: true, attributeFilter: ['data-staymatch-extension'] });
extCheck();
renderWishes();
renderPeople();
// Schnittstelle für app-extra.js (Zusatzfunktionen, eigenes Modul wegen der Größengrenze)
window.SMApp = { setState, saveTrip: () => { if (state.lastView) saveTrip(state.lastData.geo, state.lastView.byTotal, state.lastView.ppl); flushTrip(); } /* eigene Eingabe: sofort schreiben */, budget: () => budgetNums(), refreshLinks: () => { if (state.lastView) refreshHrefs(); }, tripStart, away, airbnbFor, airbnbUrl: airbnbFor, form: () => ({ checkin: $('checkin').value, ...guests() }), shareHash: () => SM.shareLink(shareState()), applyShared, shareUrl, formState, wishes: () => wishes, run: () => run(undefined, true), view: () => state.lastView, data: () => state.lastData, people: () => people, fair: () => fairness, nights: () => budgetNums().n, store, areaKey, cityId, offerUndo, rescore,
  setPeople(p) { people = p; save(); renderPeople(); }, syncPeople, setFair(f) { dropShareHash(); fairness = SM.cleanFairness(f); store.set('sm_fair', fairness); updateFair(); rescore(); },
  setWishes(w) { dropShareHash(); wishes = cleanWishes(w); store.set('sm_wishes', wishes); renderWishes(); wishesChanged(); if (state.lastView) compute(); } };
