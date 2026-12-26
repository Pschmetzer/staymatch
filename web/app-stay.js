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
    const plain = r * room * n, hotel = plain + taxOn(plain);
    let base = t('Hotel: {r} Doppelzimmer × {n} Nächte = {sum} ({pp} pro Person).', { r, n, sum: euro(hotel), pp: euro(hotel / g) });
    if (hotel > plain) base += ' ' + t('Mit Touristensteuer.');
    let verdict;
    if (state.flat > 0) {
      const diff = hotel - state.flat - taxOn(state.flat);
      verdict = diff > 0 ? t('Die Wohnung ist {d} günstiger ({pp} pro Person).', { d: euro(diff), pp: euro(diff / g) })
        : diff < 0 ? t('Das Hotel ist {d} günstiger ({pp} pro Person).', { d: euro(-diff), pp: euro(-diff / g) }) : t('Beides kostet gleich viel.');
    } else {
      const limit = { sum: euro(plain), night: euro(plain / n) }; // so, wie Airbnb den Preis zeigt: vor der Steuer
      verdict = hotel > plain ? t('Die Wohnung lohnt sich, solange sie vor Steuer unter {sum} gesamt liegt ({night} je Nacht).', limit)
        : t('Die Wohnung lohnt sich, solange sie unter {sum} gesamt liegt ({night} je Nacht).', limit);
    }
    out.textContent = `${base} ${verdict}`;
  }
  function compareHtml(c) {
    const g = guests();
    const head = t('Wohnung oder Hotel?'), hl = t('Hotel-Doppelzimmer je Nacht (€)'), fl = t('Wohnung gesamt (€, z. B. von Airbnb)');
    const rule = g >= 4 ? t('Faustregel: Ab vier Leuten ist eine Wohnung oft günstiger als mehrere Zimmer.') : t('Faustregel: Zu zweit oder allein ist ein Hotel oft ähnlich teuer oder günstiger.');
    return `<details id="cmpBox"${state.flat ? ' open' : ''}><summary>${head}</summary>
      <p class="hint">${rule}</p>
      <div class="xform"><label>${hl} <input type="number" id="cmpHotel" min="0" step="5" value="${state.hotel ?? ''}"></label>
      <label>${fl} <input type="number" id="cmpFlat" min="0" step="50" value="${state.flat ?? ''}"></label></div>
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
  A.linkOpts = o => {
    const out = { ...o, priceMaxNight: nightLimit(o.priceMaxNight) };
    if (instant && daysToGo() != null) out.instantBook = true;
    if (selfOnly && isLate(arrival())) out.selfCheckin = true;
    return out;
  };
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
  // ---------- 293: Touristensteuer im Gesamtpreis ----------
  // Aus, bis man es anhakt: in vielen Städten zieht Airbnb die Steuer selbst ein, sonst würde sie doppelt zählen
  let withTax = !!A.store.get('sm_tax', false);
  let tax = null; // Satz der gezeigten Stadt
  const taxedNights = () => Math.min(nights(), (tax && tax.cap) || Infinity);
  // Steuer auf eine Unterkunft, die price kostet (ganze Reise)
  const taxOn = price => (!withTax || !tax ? 0 : tax.pct ? price * tax.pct / 100 : tax.pp * A.people().length * taxedNights());
  // Höchstpreis je Nacht, bei dem Unterkunft samt Steuer noch ins Budget passt
  function nightLimit(max) {
    if (!withTax || !tax || !max) return max;
    const left = tax.pct ? max / (1 + tax.pct / 100) : max - tax.pp * A.people().length * taxedNights() / nights();
    return left > 0 ? left : max;
  }
  function budgetTaxText() {
    const total = A.budget().total;
    if (!withTax || !tax) return '';
    if (!total) return tax.pct ? '' : t('Touristensteuer für eure Reise: etwa {tax}.', { tax: euro(taxOn(0)) });
    const stay = tax.pct ? total / (1 + tax.pct / 100) : total - taxOn(0);
    if (stay <= 0) return t('Die Touristensteuer ist höher als euer Budget.');
    return t('Von {total} Budget gehen etwa {tax} an Touristensteuer, für die Unterkunft bleiben {stay}. So rechnet auch der Airbnb-Link.', { total: euro(total), tax: euro(total - stay), stay: euro(stay) });
  }
  function taxHtml() {
    if (!tax) return '';
    const label = t('Touristensteuer in den Gesamtpreis einrechnen'), hint = t('Nur anhaken, wenn sie vor Ort dazukommt. In manchen Städten zieht Airbnb sie schon beim Buchen ein.');
    return `<div id="taxBox"><label class="xcheck"><input type="checkbox" id="taxOn"${withTax ? ' checked' : ''}> ${label}</label><p class="hint">${hint}</p><p id="taxOut" role="status">${esc(budgetTaxText())}</p></div>`;
  }
  box.addEventListener('change', e => { if (e.target.id === 'taxOn') { withTax = e.target.checked; A.store.set('sm_tax', withTax); render(); } });
  ['budget', 'budgetMode'].forEach(id => $(id).addEventListener('change', () => { if (A.view()) { render(); A.refreshLinks(); } }));

  function rulesHtml(c) {
    if (!c || !c.rule) return '';
    const head = t('Regeln vor Ort'), ask = t('Frag im Zweifel nach der Registriernummer und prüfe die Seite der Stadt: Regeln ändern sich oft.');
    return `<div id="localRules"><p><b>⚖️ ${head}</b></p><p>${esc(c.rule[I.locale() === 'de' ? 'de' : 'en'])}</p><p>${esc(taxText(c.tax))}</p><p class="hint">${ask}</p></div>`;
  }

  // ---------- 294: Flug und Check-in ----------
  const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;
  let flight = A.store.get('sm_flight', null) || {};
  const way = () => (Number.isFinite(+flight.way) && flight.way !== '' && flight.way != null ? Math.max(0, +flight.way) : 60);
  // Uhrzeit an der Unterkunft (Landung plus Weg), "" ohne Angabe
  function arrival() {
    if (!TIME.test(flight.land || '')) return '';
    const [h, m] = flight.land.split(':').map(Number), x = (h * 60 + m + way()) % 1440;
    return `${String(Math.floor(x / 60)).padStart(2, '0')}:${String(x % 60).padStart(2, '0')}`;
  }
  const isLate = at => !!at && (at >= '21:00' || at < '06:00');
  A.arrival = arrival;
  function arrivalText() {
    const at = arrival();
    if (!at) return '';
    const main = t('Ihr seid gegen {time} Uhr an der Unterkunft.', { time: at });
    const tip = isLate(at) ? t('Das ist spät: Klärt vor dem Buchen, ob der Check-in dann noch geht.')
      : at < '15:00' ? t('Check-in ist meist erst ab 15 Uhr: fragt nach frühem Einzug oder einer Gepäckablage.') : t('Das passt zu den üblichen Check-in-Zeiten.');
    return `${main} ${tip}`;
  }
  // ---------- 295: späte Ankunft → Self-Check-in ----------
  let selfOnly = true;
  function selfHtml() {
    const label = t('Im Airbnb-Link nur Unterkünfte mit Self-Check-in (späte Ankunft)');
    return isLate(arrival()) ? `<label class="xcheck"><input type="checkbox" id="selfOnly"${selfOnly ? ' checked' : ''}> ${label}</label>` : '';
  }
  box.addEventListener('change', e => { if (e.target.id === 'selfOnly') { selfOnly = e.target.checked; A.refreshLinks(); } });

  function arrivalHtml() {
    const head = t('Flug und Check-in'), ll = t('Euer Flug landet um'), wl = t('Weg bis zur Unterkunft (Minuten)'), hint = t('Mit Plugin vergleicht die Unterkunftsseite diese Uhrzeit mit den Check-in-Zeiten des Inserats.');
    return `<details id="arrivalBox"${flight.land ? ' open' : ''}><summary>${head}</summary>
      <div class="xform"><label>${ll} <input type="time" id="flightLand" value="${esc(TIME.test(flight.land || '') ? flight.land : '')}"></label>
      <label>${wl} <input type="number" id="flightWay" min="0" max="600" step="10" value="${way()}"></label></div>
      <p id="arrivalOut" role="status">${esc(arrivalText())}</p><div id="selfBox">${selfHtml()}</div><p class="hint">${hint}</p></details>`;
  }
  box.addEventListener('change', e => {
    if (e.target.id !== 'flightLand' && e.target.id !== 'flightWay') return;
    flight = { ...flight, [e.target.id === 'flightLand' ? 'land' : 'way']: e.target.value };
    A.store.set('sm_flight', flight);
    $('arrivalOut').textContent = arrivalText();
    $('selfBox').innerHTML = selfHtml();
    A.refreshLinks(); A.saveTrip();
  });

  function render() {
    const v = A.view(), d = A.data();
    if (!v || !d || !v.ranked.length) { box.innerHTML = ''; return; }
    load();
    const c = cityEntry(d);
    const key = d.geo.name;
    if (state.city !== key) { state.city = key; state.hotel = null; state.flat = null; } // andere Stadt: eigene Preise verwerfen
    if (c && state.hotel == null) state.hotel = c.hotel;
    tax = (c && c.tax) || null;
    const open = [...box.querySelectorAll('details[open]')].map(x => x.id);
    const parts = [lastMinuteHtml(), rulesHtml(c), taxHtml(), costHtml(c), compareHtml(c), arrivalHtml()].filter(Boolean);
    const note = c ? t('Grobe Richtwerte (Stand {year}), nicht gemessen und ohne Gewähr.', { year: esc(values.stand) }) : '';
    const head = t('Unterkunft und Kosten'), foot = note ? `<p class="hint">${note}</p>` : '';
    box.innerHTML = `<div class="card"><h3>${head}</h3>${parts.join('')}${foot}</div>`;
    for (const id of open) if ($(id)) $(id).open = true;
    compare();
    A.refreshLinks();
  }
  addEventListener('staymatch:render', () => { try { render(); } catch (e) { console.debug(e); } });
})();
