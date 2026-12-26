// StayMatch Viertel-Finder: Unterkunft und Kosten je Stadt (IDEEN 286 bis 295). Eigenes Modul wegen der Größengrenze.
// Richtwerte liegen in stadtwerte.json (erst nach der ersten Suche geladen); alles andere rechnet der Browser.
(function () {
  const SM = window.StayMatch, A = window.SMApp, C = window.StayMatchCore;
  if (!SM || !A || !document.getElementById('results')) return;
  const I = window.StayMatchI18n || { t: (s, p) => s.replace(/\{(\w+)\}/g, (m, k) => (p && k in p ? String(p[k]) : m)), locale: () => 'de' };
  const { t } = I;
  const $ = id => document.getElementById(id), esc = SM.escapeHtml;

  const box = document.createElement('div'); box.id = 'stayBox';
  ($('more') || $('results')).after(box);

  let values = null, loading = false;
  function load() {
    if (values || loading || typeof window.fetch !== 'function') return;
    loading = true;
    window.fetch('/stadtwerte.json').then(r => (r.ok ? r.json() : null)).then(j => { values = j && j.cities ? j : null; loading = false; if (values) render(); })
      .catch(e => { loading = false; console.debug(e); });
  }
  // Eintrag zur Stadt der Ergebnisse (Name der Ortssuche oder Sucheingabe), sonst null
  function cityEntry(d) {
    if (!values) return null;
    const keys = new Set([d.geo.name, d.q, d.qOld].flatMap(s => (s ? SM.cityKeys(s) : [])));
    return Object.values(values.cities).find(c => c.keys.some(k => keys.has(C.normCity(k)))) || null;
  }

  // ---------- 286: Lebenshaltung ----------
  const mid = r => (r[0] + r[1]) / 2;
  // Index: 100 = Mittel aller Städte der Liste (Bier und Essen zählen gleich)
  function costIndex(c) {
    const all = Object.values(values.cities), avg = f => all.reduce((n, x) => n + f(x), 0) / all.length;
    return Math.round(50 * (mid(c.beer) / avg(x => mid(x.beer)) + mid(c.meal) / avg(x => mid(x.meal))));
  }
  function costHtml(c) {
    if (!c) return '';
    const n = costIndex(c), word = n >= 115 ? t('teurer als der Schnitt') : n <= 85 ? t('günstiger als der Schnitt') : t('etwa im Schnitt');
    return `<p id="costIndex">🍺 ${t('Bier (0,5 l in der Bar): {lo} bis {hi} €', { lo: c.beer[0], hi: c.beer[1] })} · 🍽️ ${t('Hauptgericht: {lo} bis {hi} €', { lo: c.meal[0], hi: c.meal[1] })}<br>
      ${t('Preis-Index {n} ({word}; 100 = Mittel der {count} Städte mit Richtwerten)', { n, word, count: Object.keys(values.cities).length })}</p>`;
  }

  // ---------- 287: Wohnung oder Hotel? ----------
  const state = { hotel: null, flat: null, city: null }; // Eingaben überleben das Neuzeichnen
  const kids = () => Math.max(0, Math.floor(+$('kids').value) || 0);
  const guests = () => A.people().length + kids();
  const nights = () => Math.max(1, A.nights() || 1);
  const euro = n => `${Math.round(n).toLocaleString(I.locale())} €`;
  // Hotel: ein Doppelzimmer je zwei Gäste
  const rooms = g => Math.max(1, Math.ceil(g / 2));
  function compare() {
    const out = $('cmpOut'); if (!out) return;
    const g = guests(), n = nights(), r = rooms(g), room = state.hotel;
    if (!(room > 0)) { out.textContent = t('Trag einen Zimmerpreis ein, dann rechnet StayMatch.'); return; }
    const hotel = r * room * n;
    const base = t('Hotel: {r} Doppelzimmer × {n} Nächte = {sum} ({pp} pro Person).', { r, n, sum: euro(hotel), pp: euro(hotel / g) });
    let verdict;
    if (state.flat > 0) {
      const diff = hotel - state.flat;
      verdict = diff > 0 ? t('Die Wohnung ist {d} günstiger ({pp} pro Person).', { d: euro(diff), pp: euro(diff / g) })
        : diff < 0 ? t('Das Hotel ist {d} günstiger ({pp} pro Person).', { d: euro(-diff), pp: euro(-diff / g) }) : t('Beides kostet gleich viel.');
    } else verdict = t('Die Wohnung lohnt sich, solange sie unter {sum} gesamt liegt ({night} je Nacht).', { sum: euro(hotel), night: euro(hotel / n) });
    out.textContent = `${base} ${verdict}`;
  }
  function compareHtml(c) {
    const g = guests();
    const head = t('Wohnung oder Hotel?'), hl = t('Hotel-Doppelzimmer je Nacht (€)'), fl = t('Wohnung gesamt (€, z. B. von Airbnb)');
    const rule = g >= 4 ? t('Faustregel: Ab vier Leuten ist eine Wohnung oft günstiger als mehrere Zimmer.') : t('Faustregel: Zu zweit oder allein ist ein Hotel oft ähnlich teuer oder günstiger.');
    return `<details id="cmpBox"${state.flat ? ' open' : ''}><summary>${head}</summary>
      <p class="hint">${rule}</p>
      <div class="xform"><label>${hl} <input type="number" id="cmpHotel" min="0" step="5" inputmode="numeric" value="${state.hotel ?? ''}"></label>
      <label>${fl} <input type="number" id="cmpFlat" min="0" step="50" inputmode="numeric" value="${state.flat ?? ''}"></label></div>
      <p id="cmpOut" role="status"></p></details>`;
  }
  box.addEventListener('input', e => {
    if (e.target.id !== 'cmpHotel' && e.target.id !== 'cmpFlat') return;
    state[e.target.id === 'cmpHotel' ? 'hotel' : 'flat'] = e.target.value === '' ? null : Math.max(0, +e.target.value || 0);
    compare();
  });
  $('kids').addEventListener('change', () => { if (A.view()) render(); });

  // ---------- 290: Last-Minute ----------
  const LAST_MINUTE_DAYS = 7;
  let instant = true;
  const today = () => { const d = new Date(); return Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()); };
  // Tage bis zur Anreise, wenn sie in den nächsten sieben Tagen liegt (bei flexiblen Daten nie)
  function daysToGo() {
    const n = Math.round((Date.parse($('checkin').value) - today()) / 864e5);
    return !$('flexOn').checked && n >= 0 && n <= LAST_MINUTE_DAYS ? n : null;
  }
  function lastMinuteHtml() {
    const n = daysToGo(); if (n == null) return '';
    const head = n === 0 ? t('Last-Minute: Anreise heute') : n === 1 ? t('Last-Minute: Anreise morgen') : t('Last-Minute: Anreise in {n} Tagen', { n });
    const only = t('Im Airbnb-Link nur Sofortbuchung (ohne Warten auf eine Zusage)'), tips = t('Vor dem Buchen: Storno-Regel lesen, Antwortzeit des Gastgebers ansehen und die Ankunftszeit schreiben. Nie außerhalb der Plattform zahlen, auch wenn es eilt.');
    return `<div id="lastMinute"><p><b>⏱️ ${head}</b></p><label class="xcheck"><input type="checkbox" id="lmInstant"${instant ? ' checked' : ''}> ${only}</label><p class="hint">${tips}</p></div>`;
  }
  A.linkOpts = o => (instant && daysToGo() != null ? { ...o, instantBook: true } : o);
  box.addEventListener('change', e => { if (e.target.id === 'lmInstant') { instant = e.target.checked; A.refreshLinks(); } });
  ['checkin', 'checkout', 'flexOn'].forEach(id => $(id).addEventListener('change', () => { if (A.view()) { render(); A.refreshLinks(); } }));

  // ---------- 292: Regeln vor Ort ----------
  const pctText = n => n.toLocaleString(I.locale());
  function taxText(x) {
    if (!x) return t('Keine Touristensteuer bekannt.');
    const main = x.pct ? t('Touristensteuer: etwa {p} % vom Unterkunftspreis.', { p: pctText(x.pct) }) : t('Touristensteuer: etwa {p} € je Erwachsenem und Nacht.', { p: pctText(x.pp) });
    const capped = x.cap ? t('Berechnet für höchstens {n} Nächte.', { n: x.cap }) : '';
    return capped ? `${main} ${capped}` : main;
  }
  function rulesHtml(c) {
    if (!c || !c.rule) return '';
    const head = t('Regeln vor Ort'), ask = t('Frag im Zweifel nach der Registriernummer und prüfe die Seite der Stadt: Regeln ändern sich oft.');
    return `<div id="localRules"><p><b>⚖️ ${head}</b></p><p>${esc(c.rule[I.locale() === 'de' ? 'de' : 'en'])}</p><p>${esc(taxText(c.tax))}</p><p class="hint">${ask}</p></div>`;
  }

  function render() {
    const v = A.view(), d = A.data();
    if (!v || !d || !v.ranked.length) { box.innerHTML = ''; return; }
    load();
    const c = cityEntry(d);
    const key = d.geo.name;
    if (state.city !== key) { state.city = key; state.hotel = null; state.flat = null; } // andere Stadt: eigene Preise verwerfen
    if (c && state.hotel == null) state.hotel = c.hotel;
    const open = [...box.querySelectorAll('details[open]')].map(x => x.id);
    const parts = [lastMinuteHtml(), rulesHtml(c), costHtml(c), compareHtml(c)].filter(Boolean);
    const note = c ? t('Grobe Richtwerte (Stand {year}), nicht gemessen und ohne Gewähr.', { year: esc(values.stand) }) : '';
    const head = t('Unterkunft und Kosten'), foot = note ? `<p class="hint">${note}</p>` : '';
    box.innerHTML = `<div class="card"><h3>${head}</h3>${parts.join('')}${foot}</div>`;
    for (const id of open) if ($(id)) $(id).open = true;
    compare();
    A.refreshLinks();
  }
  addEventListener('staymatch:render', () => { try { render(); } catch (e) { console.debug(e); } });
})();
