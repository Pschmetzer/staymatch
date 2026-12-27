// StayMatch Viertel-Finder: besondere Gruppenreisen (IDEEN 809–813). Zugriff auf den App-Zustand nur über window.SMApp, Helfer aus app-runde.js.
// Netz nur auf Knopfdruck (Ortssuche und OpenStreetMap); die Reiseart selbst bleibt im Browser.
(function (root) {
  const R = root.SMRunde; if (!R) return;
  const { h, t, $ } = R, A = root.SMApp, SM = root.StayMatch;
  const api = {};
  const kinds = [], select = h('select', { id: 'trKind' }, h('option', { value: '' }, t('keine besondere')));
  const body = h('div', { id: 'trBody' });
  const box = h('details', { id: 'reiseart', class: 'xbox' }, h('summary', {}, t('🧳 Besondere Gruppenreise')), h('label', {}, t('Reiseart') + ' ', select), body);
  $('runde').after(box);
  // kind: { id, name, hint, parts: () => [Elemente] }
  const add = kind => { kinds.push(kind); select.append(h('option', { value: kind.id }, kind.name)); if (A.store.get('sm_reiseart', '') === kind.id) { select.value = kind.id; draw(); } };
  function draw() {
    const k = kinds.find(x => x.id === select.value);
    body.replaceChildren(...(k ? [h('p', { class: 'hint' }, k.hint), ...k.parts()] : []));
  }
  select.onchange = () => { A.store.set('sm_reiseart', select.value); draw(); };
  root.addEventListener('staymatch:render', () => { for (const fn of R.tripRenders) fn(); });
  R.tripRenders = new Set();

  // Gewichte für die ganze Gruppe setzen, mit „Rückgängig“
  const weights = (name, custom) => h('p', {}, h('button', { type: 'button', class: 'btn', 'data-weights': true, onclick: () => {
    A.offerUndo(t('Gewichte für „{name}“ übernommen.', { name }), true);
    A.setPeople(A.people().map(p => ({ ...p, custom: { ...custom }, type2: undefined })));
    A.rescore();
  } }, t('Passende Gewichte für alle übernehmen')));

  // Airbnb nimmt höchstens 16 Gäste je Buchung: große Gruppen auf mehrere Unterkünfte verteilen
  api.split = (total, size) => {
    const n = Math.max(1, Math.min(500, Math.floor(total) || 1)), per = Math.max(1, Math.min(16, Math.floor(size) || 1)), units = Math.ceil(n / per);
    return { n, units, adults: Math.ceil(n / units) };
  };
  const stay = (at, name, city, adults, radius) => SM.airbnbUrl({ lang: root.StayMatchI18n.lang(), lat: +at.lat, lon: +at.lon, name, city, checkin: $('checkin').value, checkout: $('checkout').value, adults, currency: $('currency').value, ...(radius && { radius }) });
  const out = url => ({ href: url, target: '_blank', rel: 'noopener noreferrer' });
  const number = (id, value, max) => h('input', { id, type: 'number', min: 1, max, value, inputmode: 'numeric' });
  const bigGroup = perDefault => {
    const total = number('trTotal', 30, 500), per = number('trPer', perDefault, 16), line = h('p', { id: 'trSplit' }), list = h('ul', { id: 'trLinks' });
    const paint = () => {
      const s = api.split(+total.value, +per.value), v = A.view();
      line.textContent = t('{n} Personen: {units} Unterkünfte mit je bis zu {adults} Personen.', s);
      list.replaceChildren(...(v?.ranked || []).slice(0, 3).map(a => h('li', {}, h('a', out(stay(a, a.name, v.geo.name, s.adults)), t('Unterkünfte für {adults} in {area} ↗', { adults: s.adults, area: a.name })))));
    };
    total.oninput = per.oninput = paint;
    R.tripRenders.clear(); R.tripRenders.add(paint); paint();
    return [h('p', {}, h('label', {}, t('Teilnehmende') + ' ', total), ' ', h('label', {}, t('je Unterkunft') + ' ', per)), line, list,
      h('p', { class: 'hint' }, t('Die Links stehen nach der Suche bereit. Mehrere Unterkünfte nah beieinander bucht ihr am besten nacheinander.'))];
  };
  R.trip = { api, add, weights, bigGroup, stay, out, number };

  add({ id: 'erasmus', name: t('Erasmus und Studienreise'), hint: t('Für ESN-Sektionen und Studierendengruppen: günstig, gut angebunden, abends etwas los.'), parts: () => [
    weights(t('Erasmus und Studienreise'), { party: 0.8, food: 0.7, transit: 1, daily: 0.8, sights: 0.4, chill: 0.2 }),
    h('p', {}, h('button', { type: 'button', class: 'link', id: 'trPerPerson', onclick: () => { $('budgetMode').value = 'pp'; $('budgetMode').dispatchEvent(new root.Event('change', { bubbles: true })); } }, t('Budget pro Person rechnen'))),
    ...bigGroup(6),
    h('p', {}, h('a', out('https://www.esn.org/'), t('Erasmus Student Network (ESN): Sektion vor Ort finden ↗'))),
  ] });
})(typeof window !== 'undefined' ? window : globalThis);
