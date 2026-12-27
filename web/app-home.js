// StayMatch Viertel-Finder: Vergleich mit zu Hause (IDEEN 787). Alles aus /twins.json (gleiche Herkunft) und im Browser.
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

  const api = { rankOf, rankGap, twinOf, TWIN_MAX };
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
  const failed = e => { console.debug(e); twinMsg.textContent = t('Die Städteprofile sind gerade nicht erreichbar.'); };
  twinSel.onchange = () => { A.store.set(TWIN, twinSel.value); drawTwins(); };
  addEventListener('staymatch:render', () => { fillTwinSelect().then(drawTwins, failed); drawTwins(); });
})(typeof window !== 'undefined' ? window : globalThis);
