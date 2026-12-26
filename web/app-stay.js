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

  function render() {
    const v = A.view(), d = A.data();
    if (!v || !d || !v.ranked.length) { box.innerHTML = ''; return; }
    load();
    const c = cityEntry(d);
    const parts = [costHtml(c)].filter(Boolean);
    const note = c ? t('Grobe Richtwerte (Stand {year}), nicht gemessen und ohne Gewähr.', { year: esc(values.stand) }) : '';
    const head = t('Unterkunft und Kosten'), foot = note ? `<p class="hint">${note}</p>` : '';
    box.innerHTML = parts.length ? `<div class="card"><h3>${head}</h3>${parts.join('')}${foot}</div>` : '';
  }
  addEventListener('staymatch:render', () => { try { render(); } catch (e) { console.debug(e); } });
})();
