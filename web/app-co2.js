// StayMatch Viertel-Finder: Anreise im CO₂-Vergleich (IDEEN 506). Kein Fahrplan und keine Route: Luftlinie zwischen Abfahrtsort
// und Reiseziel mal Umweg-Zuschlag, mal Faktor. Netz nur nach Klick: eine Ortssuche bei Nominatim.
(function (root) {
  // g CO₂e je Personenkilometer, Umweltbundesamt, Bezugsjahr 2024 (TREMOD 6.71B); Flug = Inlandsflug inkl. Nicht-CO₂-Effekte
  const FACTOR = { rail: 26, coach: 30, car: 164, plane: 290 };
  const DETOUR = { rail: 1.25, coach: 1.3, car: 1.3, plane: 1 }; // eigene Annahme: Strecke gegenüber der Luftlinie
  const CAR_AVG = 1.4, SEATS = 5; // 164 g gelten bei 1,4 Insassen → je Auto 164 × 1,4

  // Hin und zurück, kg je Person, sparsamstes zuerst
  function compare(km, persons) {
    const n = Math.max(1, Math.round(persons) || 1), cars = Math.ceil(n / SEATS);
    return Object.keys(FACTOR).map(mode => {
      const way = km * DETOUR[mode];
      const gram = mode === 'car' ? FACTOR.car * CAR_AVG * cars / n : FACTOR[mode];
      return { mode, km: Math.round(way), kg: Math.round(2 * way * gram / 1000), cars: mode === 'car' ? cars : 0 };
    }).sort((a, b) => a.kg - b.kg);
  }
  root.SMCo2 = { compare, FACTOR };
  if (typeof module === 'object' && module.exports) module.exports = root.SMCo2;

  const SM = root.StayMatch, C = root.StayMatchCore, A = root.SMApp, doc = root.document;
  if (!SM || !C || !A || !doc) return;
  const t = root.StayMatchI18n.t, $ = id => doc.getElementById(id);
  const make = (tag, props = {}, ...kids) => { const e = Object.assign(doc.createElement(tag), props); e.append(...kids); return e; };
  const MODE = { rail: t('Zug (Fernverkehr)'), coach: t('Fernbus'), car: t('Auto'), plane: t('Flug') };

  const from = make('input', { id: 'co2From', type: 'search', maxLength: 80, autocomplete: 'off', placeholder: t('z. B. Hamburg') });
  from.setAttribute('aria-label', t('Abfahrtsort'));
  const go = make('button', { type: 'button', className: 'link', id: 'co2Go', textContent: t('CO₂ vergleichen') });
  const msg = make('p', { className: 'hint', id: 'co2Msg' });
  msg.setAttribute('role', 'status');
  const out = make('div', { id: 'co2Out', className: 'cmp-scroll' });
  const box = make('details', { id: 'co2Box', hidden: true }, make('summary', { textContent: t('Anreise im CO₂-Vergleich') }),
    make('div', { className: 'body' }, from, ' ', go, msg, out,
      make('p', { className: 'hint', textContent: t('Grob geschätzt: Luftlinie mit Umweg-Zuschlag, Durchschnittswerte des Umweltbundesamts für 2024 (Flug: Inlandsflug mit Klimaeffekten). Ob es eine Verbindung gibt, ist nicht geprüft. Der Abfahrtsort geht an die Ortssuche von OpenStreetMap.') })));
  const anchor = $('excluded');
  if (!anchor) return;
  anchor.after(box);

  let shownFor = '', run = 0;
  const dest = () => { const v = A.view(); return v && v.ranked.length ? v.geo : null; };
  const sync = () => {
    const g = dest(), key = g ? `${g.lat},${g.lon}` : '';
    box.hidden = !g;
    if (key !== shownFor) { shownFor = key; run++; go.disabled = false; msg.textContent = ''; out.replaceChildren(); } // anderes Ziel: alte Zahlen weg
  };
  new root.MutationObserver(sync).observe($('results'), { childList: true });
  sync();

  const cell = (tag, text) => make(tag, { textContent: text });
  async function show() {
    const g = dest(), q = from.value.trim(), mine = ++run;
    if (!g || !q) { msg.textContent = t('Bitte einen Abfahrtsort eingeben.'); return; }
    go.disabled = true; msg.textContent = t('Suche Abfahrtsort …'); out.replaceChildren();
    const ctrl = new root.AbortController(), timer = setTimeout(() => ctrl.abort(), 15000);
    let start = null, failed = false;
    try {
      const r = await root.fetch(C.nominatimUrl(q, null, 1), { headers: { 'Accept-Language': root.StayMatchI18n.lang() }, signal: ctrl.signal });
      if (!r.ok) throw new Error(r.status);
      start = C.geoFromNominatim((await r.json())[0]);
    } catch { failed = true; } finally { clearTimeout(timer); }
    if (mine !== run) return; // inzwischen neu gefragt oder anderes Ziel
    go.disabled = false;
    if (failed) { msg.textContent = t('Die Ortssuche ist gerade nicht erreichbar. Bitte nochmal versuchen.'); return; }
    if (!start) { msg.textContent = t('Abfahrtsort nicht gefunden.'); return; }
    const km = SM.distM(start, g) / 1000;
    if (km < 50) { msg.textContent = t('{from} liegt zu nah am Ziel, ein Vergleich lohnt nicht.', { from: start.name }); return; }
    const persons = A.people().length + (Math.max(0, +$('kids').value) || 0);
    msg.textContent = t('Ab {from}: {km} km Luftlinie, hin und zurück, Personen: {n}.', { from: start.name, km: Math.round(km), n: persons });
    const rows = compare(km, persons).map(x => make('tr', {}, cell('th', x.cars > 1 ? `${MODE[x.mode]} (×${x.cars})` : MODE[x.mode]), cell('td', `${x.kg} kg`), cell('td', `${x.kg * persons} kg`)));
    out.replaceChildren(make('table', { className: 'cmp-table' },
      make('thead', {}, make('tr', {}, cell('th', t('Verkehrsmittel')), cell('th', t('CO₂ je Person')), cell('th', t('Alle zusammen')))),
      make('tbody', {}, ...rows)));
  }
  go.addEventListener('click', show);
  from.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); show(); } });
})(typeof window !== 'undefined' ? window : globalThis);
