// StayMatch Viertel-Finder: Vergleich mit zu Hause (IDEEN 787) und Heimat-Eichung (IDEEN 788). Alles aus /twins.json (gleiche Herkunft) und im Browser.
// Ein Viertel wird daran gemessen, wo es in seiner eigenen Stadt steht (Rang 0..1 je Kategorie): so sind Städte vergleichbar.
// Rechnung ohne DOM, in Node testbar (StayMatchHome).
(function (root) {
  const P = root.StayMatchPlan || require('./plan.js');
  const CATS = P.TWIN_CATS;

  // Rang eines Viertels in seiner Stadt: Anteil der Viertel mit weniger Orten (Gleichstand zählt halb).
  // cityProfiles: Anzahlen aller Viertel der Stadt in der Reihenfolge von CATS.
  function rankOf(profile, cityProfiles) {
    const n = cityProfiles.length || 1;
    return CATS.map((_, i) => cityProfiles.reduce((s, other) => s + (other[i] < profile[i] ? 1 : other[i] === profile[i] ? 0.5 : 0), 0) / n);
  }
  // Mittlerer Unterschied der Ränge, 0 = gleich
  const rankGap = (a, b) => a.reduce((s, x, i) => s + Math.abs(x - b[i]), 0) / a.length;
  const TWIN_MAX = 0.18; // darüber ist es nicht mehr „wie“
  // city: Eintrag aus twins.json ({ name, areas: [[Name, …Anzahlen]] }); Ergebnis: ähnlichstes Viertel dort oder null
  function twinOf(rank, city) {
    const profiles = city.areas.map(([, ...v]) => v);
    let best = null;
    city.areas.forEach(([name], i) => {
      const d = rankGap(rank, rankOf(profiles[i], profiles));
      if (d <= TWIN_MAX && (!best || d < best.d)) best = { name, d };
    });
    return best;
  }

  // Heimat-Eichung: Gewichte aus dem Lieblingsviertel. Wovon es mehr hat als die halbe Stadt, ist gewünscht (bis 1);
  // eine Gegend mit fast keinen Bars heißt: Bars stören (−0,5). Ergebnis wie die eigenen Regler einer Person (custom).
  function weightsFrom(profile, cityProfiles) {
    const rank = rankOf(profile, cityProfiles), w = {};
    CATS.forEach((k, i) => {
      const x = Math.round(Math.max(0, rank[i] - 0.5) * 20) / 10;
      if (profile[i] > 0 && x > 0) w[k] = x;
    });
    if (rank[CATS.indexOf('party')] <= 0.25) w.party = -0.5;
    // Überall Mittelmaß oder darunter: dann zählt, wovon es dort am meisten gibt
    if (!Object.values(w).some(x => x > 0)) {
      const top = rank.reduce((best, x, i) => (profile[i] > 0 && (best < 0 || x > rank[best]) ? i : best), -1);
      if (top >= 0) w[CATS[top]] = 0.5;
    }
    return w;
  }

  const api = { rankOf, rankGap, twinOf, weightsFrom, TWIN_MAX };
  root.StayMatchHome = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;

  // ---------- Anzeige ----------
  const A = root.SMApp, C = root.StayMatchCore, SM = root.StayMatch;
  if (typeof document === 'undefined' || !A || !document.getElementById('results')) return;
  const { t } = root.StayMatchI18n;
  const $ = id => document.getElementById(id);
  const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };

  let cities = null, loading = null; // twins.json erst bei Bedarf holen
  function loadCities() {
    loading ||= fetch('/twins.json').then(r => { if (!r.ok) throw new Error(String(r.status)); return r.json(); })
      .then(j => (cities = j.cities)).catch(e => { loading = null; throw e; });
    return loading;
  }
  const cityOptions = () => Object.entries(cities || {}).sort((a, b) => a[1].name.localeCompare(b[1].name)).map(([value, c]) => el('option', { value, textContent: c.name }));

  const TWIN = 'sm_twin';
  const twinSel = el('select', { id: 'twinCity' }, el('option', { value: '', textContent: t('keine') }));
  const twinMsg = el('p', { className: 'hint' }); twinMsg.setAttribute('role', 'status');
  const twinBox = el('div', { id: 'twinBox', className: 'xbox', hidden: true }, el('label', { className: 'bedline' }, t('Vergleichen mit Vierteln eurer Stadt:') + ' ', twinSel), twinMsg);
  $('results').before(twinBox);
  async function fillTwinSelect() {
    await loadCities();
    if (twinSel.options.length > 1) return;
    twinSel.append(...cityOptions());
    const saved = A.store.get(TWIN, '');
    if (typeof saved === 'string' && Object.hasOwn(cities, saved)) twinSel.value = saved;
  }
  function drawTwins() {
    const v = A.view(), d = A.data();
    twinBox.hidden = !v || !d;
    if (!v || !d) return;
    v.ranked.forEach((a, i) => $('area-' + i)?.querySelector('.twinline')?.remove());
    twinMsg.textContent = '';
    const home = cities && twinSel.value && cities[twinSel.value];
    if (!home) return;
    if (SM.cityKeys(d.geo.name).includes(C.norm(home.name))) { twinMsg.textContent = t('Das ist die Stadt, die ihr gerade anschaut.'); return; }
    const profiles = v.okAreas.map(a => P.profileOf(a.counts));
    let hits = 0;
    v.ranked.forEach((a, i) => {
      const art = $('area-' + i), twin = art && twinOf(rankOf(P.profileOf(a.counts), profiles), home);
      if (!twin) return;
      hits++;
      art.querySelector('.actions')?.before(el('p', { className: 'twinline muted', textContent: '🪞 ' + t('{area} ist wie {twin} in {city}.', { area: a.name, twin: twin.name, city: home.name }) }));
    });
    if (!hits) twinMsg.textContent = t('Keines dieser Viertel ähnelt einem in {city}.', { city: home.name });
  }
  // ---------- Heimat-Eichung (IDEEN 788) ----------
  // Städte außerhalb der Liste: Viertel in den Ergebnissen merken (samt Vergleichswerten seiner Stadt, als Gewichte)
  const SAVED = 'sm_homes', SAVED_MAX = 10;
  const savedHomes = () => { const x = A.store.get(SAVED, []); return (Array.isArray(x) ? x : []).filter(h => h && typeof h.city === 'string' && typeof h.name === 'string' && h.w && typeof h.w === 'object').slice(-SAVED_MAX); };
  const person = el('select', { id: 'homeWho' }), homeCity = el('select', { id: 'homeCity' }), homeArea = el('select', { id: 'homeArea' });
  const apply = el('button', { type: 'button', className: 'link', id: 'homeApply', textContent: t('Profil übernehmen') });
  const homeMsg = el('p', { className: 'hint' }); homeMsg.setAttribute('role', 'status');
  const line = (label, field) => el('label', { className: 'bedline' }, label + ' ', field);
  const box = el('details', { id: 'homeBox' }, el('summary', { textContent: t('🏠 Statt Typ wählen: Lieblingsviertel zu Hause') }),
    el('p', { className: 'hint', textContent: t('Jede Person nennt ihr Lieblingsviertel zu Hause, StayMatch leitet daraus die Wünsche ab. Fehlt deine Stadt: einmal dort suchen und beim Viertel auf „Mein Viertel zu Hause“ tippen.') }),
    line(t('Wer?'), person), line(t('Stadt zu Hause'), homeCity), line(t('Viertel'), homeArea), apply, homeMsg);
  // Geheime Wünsche (IDEEN 790): eigene Seite, damit nirgends Werte je Person stehen
  const secret = el('p', { className: 'hint' }, el('a', { href: root.StayMatchI18n.lang() === 'en' ? '/geheim?lang=en' : '/geheim', textContent: t('🤫 Gruppendruck? Wünsche verdeckt eingeben') }));
  $('people').after(box, secret);

  function fillPeople() {
    const keep = person.value;
    person.replaceChildren(...A.people().map((p, i) => el('option', { value: String(i), textContent: p.name })));
    if ([...person.options].some(o => o.value === keep)) person.value = keep;
  }
  function fillAreas() {
    const value = homeCity.value, keep = homeArea.value;
    let names = [];
    if (value === SAVED) names = savedHomes().map((h, i) => [String(i), `${h.name} (${h.city})`]);
    else if (cities && Object.hasOwn(cities, value)) names = cities[value].areas.map(([name], i) => [String(i), name]).sort((a, b) => a[1].localeCompare(b[1]));
    homeArea.replaceChildren(...names.map(([v, textContent]) => el('option', { value: v, textContent })));
    if (names.some(([v]) => v === keep)) homeArea.value = keep;
    apply.disabled = !names.length;
  }
  function fillCities() {
    const keep = homeCity.value;
    homeCity.replaceChildren(el('option', { value: '', textContent: t('wählen …') }),
      ...(savedHomes().length ? [el('option', { value: SAVED, textContent: t('Gemerkte Viertel') })] : []), ...cityOptions());
    if ([...homeCity.options].some(o => o.value === keep)) homeCity.value = keep;
    fillAreas();
  }
  fillPeople(); fillCities();
  box.addEventListener('toggle', () => {
    if (!box.open) return;
    fillPeople(); fillCities();
    loadCities().then(fillCities, e => { console.debug(e); homeMsg.textContent = t('Die Städteprofile sind gerade nicht erreichbar.'); });
  });
  person.addEventListener('focus', fillPeople);
  homeCity.onchange = () => { homeMsg.textContent = ''; fillAreas(); };
  apply.onclick = () => {
    const i = +person.value, value = homeCity.value, at = +homeArea.value, people = A.people();
    if (!people[i]) { fillPeople(); return; }
    let w, name;
    if (value === SAVED) { const h = savedHomes()[at]; if (!h) return; w = h.w; name = h.name; }
    else {
      const c = cities[value], profiles = c.areas.map(([, ...v]) => v);
      w = weightsFrom(profiles[at], profiles); name = c.areas[at][0];
    }
    w = SM.cleanWeights(w);
    if (!w) return;
    A.setPeople(people.map((p, j) => { if (j !== i) return p; const { type2, mix, ...rest } = p; return { ...rest, custom: w }; }));
    fillPeople();
    homeMsg.textContent = t('Wünsche von {name} stammen jetzt aus {area}. Feinjustieren kannst du sie beim ⚙️.', { name: people[i].name, area: name });
    if (A.view()) A.rescore();
  };
  function drawSaveButtons() {
    const v = A.view(), d = A.data();
    if (!v || !d) return;
    const profiles = v.okAreas.map(a => P.profileOf(a.counts));
    v.ranked.forEach((a, i) => {
      const art = $('area-' + i); if (!art) return;
      art.querySelector('.homesave')?.remove();
      const btn = el('button', { type: 'button', className: 'link homesave', textContent: t('🏠 Mein Viertel zu Hause') });
      btn.onclick = () => {
        const w = SM.cleanWeights(weightsFrom(P.profileOf(a.counts), profiles));
        if (!w) return;
        A.store.set(SAVED, [...savedHomes().filter(h => h.city !== d.geo.name || h.name !== a.name), { city: d.geo.name, name: a.name, w }].slice(-SAVED_MAX));
        btn.textContent = t('🏠 Gemerkt');
        fillCities();
      };
      art.querySelector('.actions')?.before(btn);
    });
  }
  addEventListener('staymatch:render', () => { fillPeople(); drawSaveButtons(); });

  const failed = e => { console.debug(e); twinMsg.textContent = t('Die Städteprofile sind gerade nicht erreichbar.'); };
  twinSel.onchange = () => { A.store.set(TWIN, twinSel.value); drawTwins(); };
  addEventListener('staymatch:render', () => { fillTwinSelect().then(drawTwins, failed); drawTwins(); });
})(typeof window !== 'undefined' ? window : globalThis);
