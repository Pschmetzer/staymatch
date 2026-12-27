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

// ---------- Ein Ort statt eines Viertels: Location (IDEEN 810), Festivalgelände (811), Stadion (812) ----------
(function (root) {
  const R = root.SMRunde, T = R?.trip; if (!T) return;
  const { h, t, $ } = R, A = root.SMApp, SM = root.StayMatch, C = root.StayMatchCore;
  // Nur auf Knopfdruck: der eingetippte Ort geht an Nominatim (OpenStreetMap), zusammen mit der Stadt
  async function locate(place) {
    const city = $('city').value.trim(), ask = async q => {
      const r = await fetch(C.nominatimUrl(q, root.StayMatchI18n.lang(), 1));
      if (!r.ok) throw new Error(String(r.status));
      return (await r.json())[0];
    };
    let hit = city && await ask(`${place}, ${city}`);
    if (!hit) { if (city) await new Promise(done => setTimeout(done, 1100)); hit = await ask(place); } // Nominatim: höchstens eine Anfrage je Sekunde
    if (!hit || !Number.isFinite(+hit.lat) || !Number.isFinite(+hit.lon)) return null;
    const parts = C.cleanText(String(hit.display_name || place)).split(',').map(x => x.trim());
    return { lat: +hit.lat, lon: +hit.lon, name: parts[0] || place, town: city || parts[parts.length - 2] || parts[0] };
  }
  // Eingabefeld + Knopf; found(venue, ausgabe) zeigt das Ergebnis
  T.venue = (label, found) => {
    const input = h('input', { id: 'trPlace', type: 'text', maxlength: 120 }), out = h('div', { id: 'trVenue' }), msg = h('p', { id: 'trMsg', role: 'status' });
    let seq = 0;
    const go = async () => {
      const place = input.value.trim(), id = ++seq;
      if (!place) return;
      msg.textContent = t('Suche den Ort …'); out.replaceChildren(); R.tripRenders.clear();
      try {
        const venue = await locate(place);
        if (id !== seq) return;
        msg.textContent = venue ? t('Gefunden: {name}', { name: venue.name }) : t('Ort nicht gefunden. Versuch es mit Straße und Stadt.');
        if (venue) await found(venue, out, () => id === seq);
      } catch (e) { console.debug(e); if (id === seq) msg.textContent = t('Die Ortssuche ist gerade nicht erreichbar. Bitte gleich nochmal versuchen.'); }
    };
    input.onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); go(); } };
    return [h('p', {}, h('label', {}, label + ' ', input), ' ', h('button', { type: 'button', class: 'btn', id: 'trFind', onclick: go }, t('Ort suchen'))), msg, out];
  };

  // Hochzeit: die Location ist das Viertel, die Airbnb-Karte liegt rund um sie
  T.add({ id: 'wedding', name: t('Hochzeit: Unterkünfte für Gäste'), hint: t('Kein Viertel nötig: die Suche liegt direkt rund um die Location.'), parts: () => {
    const radius = h('select', { id: 'trRadius' }, ...[1000, 3000, 8000, 15000].map(m => h('option', { value: m, selected: m === 3000 }, t('bis {km} km', { km: m / 1000 }))));
    const guests = T.number('trGuests', 2, 16);
    let venue = null, box = null;
    const paint = () => {
      if (!venue) return;
      const url = T.stay(venue, venue.name, venue.town, Math.max(1, Math.min(16, +guests.value || 2)), +radius.value);
      const copy = h('button', { type: 'button', class: 'link', id: 'trCopy', onclick: async () => {
        try { await root.navigator.clipboard.writeText(url); copy.textContent = t('✅ Kopiert'); }
        catch { copy.replaceWith(h('input', { class: 'linkbox', readonly: true, value: url, 'aria-label': 'Link' })); }
      } }, t('Link für die Einladung kopieren'));
      box.replaceChildren(h('p', {}, h('a', { id: 'trStay', ...T.out(url) }, t('Unterkünfte rund um {name} bei Airbnb ↗', { name: venue.name }))), h('p', {}, copy));
    };
    radius.onchange = guests.oninput = paint;
    return [h('p', {}, h('label', {}, t('Umkreis') + ' ', radius), ' ', h('label', {}, t('Gäste je Buchung') + ' ', guests)),
      ...T.venue(t('Location der Feier'), (v, out) => { venue = v; box = out; paint(); }),
      h('p', { class: 'hint' }, t('Reisedaten und Währung kommen aus dem Formular oben.'))];
  } });
})(typeof window !== 'undefined' ? window : globalThis);
