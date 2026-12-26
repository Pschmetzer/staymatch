// StayMatch Viertel-Finder: Anlass der Reise (IDEEN 809 bis 813). Ein Anlass stellt Typ und Gewichte der Reisenden ein und kann
// statt eines Viertels einen Ort (Location, Gelände, Stadion) zum Ziel machen. Rechnungen ohne DOM (StayMatchOccasion, in Node
// testbar), darunter das Feld im Formular. Zugriff auf den App-Zustand nur über window.SMApp.
(function (root) {
  const clamp = x => Math.max(0, Math.min(1, x));
  // share: Anteil der Ortsnähe an der Wertung; near: wie „nah“ bzw. „gut angebunden“ ein Viertel ist (0..1)
  const LIST = {
    erasmus: { type: 'backpacker', perPerson: true },
    hochzeit: { place: true, share: 0.7, link: false },
    festival: { place: true, share: 0.5, link: true },
    auswaerts: { place: true, share: 0.4, link: true, custom: { party: 1, food: 0.6, transit: 0.8, clubs: 0 } },
    abschluss: { perPerson: true, custom: { sights: 1, transit: 0.9, food: 0.6, chill: 0.4, clubs: 0 } },
    verein: { perPerson: true, custom: { food: 0.8, transit: 0.7, sights: 0.6, party: 0.5, chill: 0.3, clubs: 0 } },
  };
  const api = { LIST };
  api.clean = k => (typeof k === 'string' && Object.hasOwn(LIST, k) ? k : '');
  api.ofHash = hash => api.clean((/[#&]anlass=([a-z]+)/.exec(String(hash)) || [])[1]);
  // Zu Fuß: bis 600 m voll, ab 3 km nichts
  api.walkNear = d => clamp((3000 - d) / 2400);
  // Anbindung ohne Fahrpläne: zu Fuß (bis 600 m voll, ab 2 km nichts) oder mit Bahnstation im Viertel (500 m), dann zählt die
  // Entfernung bis 10 km. Ohne Station im Viertel nur ein Drittel davon.
  api.linkNear = (d, transitM) => Math.max(clamp((2000 - d) / 1400), clamp(1 - d / 10000) * (transitM != null && transitM <= 500 ? 1 : 0.3));
  api.anchorOpts = key => {
    const o = LIST[key];
    if (!o || !o.place) return {};
    return { share: o.share, near: a => (o.link ? api.linkNear(a.anchorDist, a.nearest && a.nearest.transit) : api.walkNear(a.anchorDist)) };
  };
  // Typ und Gewichte für alle Reisenden; ohne beides bleibt die Gruppe, wie sie ist (dann null)
  api.applyTo = (key, people, cleanWeights) => {
    const o = LIST[key];
    if (!o || (!o.type && !o.custom)) return null;
    return people.map(p => {
      const q = { ...p, type: o.type || p.type };
      delete q.type2; delete q.mix; delete q.custom;
      if (o.custom) q.custom = cleanWeights(o.custom);
      return q;
    });
  };
  root.StayMatchOccasion = api;
  if (typeof module === 'object' && module.exports) module.exports = api;

  // ---------- Feld im Formular ----------
  const doc = root.document, A = root.SMApp, SM = root.StayMatch;
  if (!doc || !A || !SM || !doc.getElementById('peopleLabel')) return;
  const { t } = root.StayMatchI18n;
  const $ = id => doc.getElementById(id);
  const el = (tag, props = {}, ...kids) => { const e = Object.assign(doc.createElement(tag), props); e.append(...kids); return e; };
  const TEXT = {
    erasmus: [t('🎓 Erasmus und Studierendenreise (ESN)'), t('Günstiges Essen, Bahn, Bars und Hochschulen zählen. Budget am besten pro Person.')],
    hochzeit: [t('💍 Hochzeit (als Gast)'), t('Die Location ersetzt das Viertel: Unterkünfte rund um die Feier, Nähe zählt am meisten.'), t('Location der Feier'), t('Name oder Adresse der Location')],
    festival: [t('🎪 Festival'), t('Viertel mit guter Anbindung ans Gelände zählen mehr.'), t('Festivalgelände'), t('Name oder Adresse des Geländes')],
    auswaerts: [t('⚽ Auswärtsfahrt (Fans)'), t('Viertel mit Anbindung ans Stadion und vielen Kneipen zählen mehr.'), t('Stadion'), t('Name des Stadions')],
    abschluss: [t('🚌 Abschlussfahrt'), t('Sehenswürdigkeiten, Bahn und günstiges Essen zählen, Clubs nicht. Große Gruppen: lieber mehrere Unterkünfte nah beieinander.')],
    verein: [t('🤝 Vereinsreise'), t('Gemeinsam essen, gut mit der Bahn weg und etwas sehen. Große Gruppen: lieber mehrere Unterkünfte nah beieinander.')],
  };
  const KEY = 'sm_occasion';
  let key = api.clean(A.store.get(KEY, ''));

  const select = el('select', { id: 'occasion' }, el('option', { value: '', textContent: t('kein besonderer Anlass') }),
    ...Object.keys(LIST).map(k => el('option', { value: k, textContent: TEXT[k][0] })));
  const hint = el('p', { id: 'occasionHint', className: 'hint' });
  const placeLabel = el('label', { htmlFor: 'occasionPlace' });
  const place = el('input', { id: 'occasionPlace', type: 'search', maxLength: 80, autocomplete: 'off', enterKeyHint: 'search' });
  const info = el('p', { className: 'hint' }), stays = el('p', { className: 'hint' });
  info.setAttribute('role', 'status');
  const placeBox = el('div', {}, placeLabel, place, info, stays);
  $('peopleLabel').before(el('div', { id: 'occasionBox' }, el('label', { htmlFor: 'occasion', textContent: t('Anlass') }), select, hint, placeBox));

  const paint = () => {
    const o = LIST[key], text = TEXT[key] || [];
    select.value = key;
    hint.textContent = text[1] || ''; hint.hidden = !key;
    placeBox.hidden = !(o && o.place);
    if (o && o.place) { placeLabel.textContent = text[2]; place.placeholder = text[3]; place.value = $('anchor').value; }
  };
  // Nach jeder Wertung: Haltestelle am Ziel und Airbnb-Suche direkt drumherum
  const results = () => {
    const o = LIST[key], v = A.view(), d = A.data(), at = v && v.anchor;
    info.textContent = ''; stays.textContent = '';
    if (!o || !o.place) return;
    info.textContent = $('anchorErr').textContent;
    if (!at || !d) return;
    let best = null;
    for (const p of d.pois) if (p.cat === 'transit') { const m = root.StayMatchCore.distM(p, at); if (!best || m < best.m) best = { m, name: p.name }; }
    info.textContent = t('Ziel: {name}', { name: at.name }) + (o.link ? ' · ' + (best && best.m <= 1500
      ? t('nächste Haltestelle {m} m ({stop})', { m: Math.round(best.m / 10) * 10, stop: best.name || t('ohne Namen') })
      : t('keine Haltestelle im Umkreis von 1,5 km bekannt')) + ' · ' + t('Anbindung geschätzt, ohne Fahrpläne') : '');
    stays.replaceChildren(el('a', { href: A.airbnbFor({ lat: at.lat, lon: at.lon, name: at.name }), target: '_blank', rel: 'noopener', textContent: t('Unterkünfte direkt rund um {name} suchen', { name: at.name }) }));
  };

  // byUser: Auswahl oder Link ?anlass=; dann werden auch Typ und Budget-Art eingestellt (mit Rückgängig)
  function choose(next, byUser) {
    key = api.clean(next); A.store.set(KEY, key); paint();
    if (byUser && key) {
      const ppl = api.applyTo(key, A.people(), SM.cleanWeights);
      if (ppl) { A.offerUndo(t('Typen und Gewichte für den Anlass eingestellt.')); A.setPeople(ppl); }
      if (LIST[key].perPerson && !$('budget').value) { $('budgetMode').value = 'pp'; $('budgetMode').dispatchEvent(new root.Event('change', { bubbles: true })); }
    }
    A.rescore(); results();
  }
  select.addEventListener('change', () => choose(select.value, true));
  place.addEventListener('change', () => { $('anchor').value = place.value; $('anchor').dispatchEvent(new root.Event('change', { bubbles: true })); });
  $('anchor').addEventListener('change', () => { place.value = $('anchor').value; });
  root.addEventListener('staymatch:render', () => { if (LIST[key]?.place) place.value = $('anchor').value; results(); });

  root.SMOccasion = { anchorOpts: () => api.anchorOpts(key), suffix: () => (key ? '&anlass=' + key : '') };
  // Teilen-Link trägt den Anlass (die Gruppe steht schon darin), ein Link /app?anlass=erasmus stellt ihn samt Typ ein
  const fromHash = () => { const k = api.ofHash(root.location.hash); if (k) choose(k, false); };
  const wanted = api.clean((root.SMDeepLink || new URLSearchParams(root.location.search)).get('anlass'));
  paint();
  if (root.location.hash.startsWith('#t=')) fromHash();
  else if (wanted) choose(wanted, true);
  else if (key) A.rescore();
  root.addEventListener('hashchange', fromHash);
})(typeof window !== 'undefined' ? window : globalThis);
