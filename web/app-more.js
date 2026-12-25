// StayMatch Viertel-Finder: weitere Funktionen (Runde 5, R5-158 bis R5-165). Eigenes Modul, weil app.js an der Größengrenze liegt.
// Zugriff auf den App-Zustand nur über window.SMApp. Kein Netz, alles bleibt im Browser.
(function () {
  const SM = window.StayMatch, A = window.SMApp;
  if (!SM || !A || !document.getElementById('results')) return;
  const { t } = window.StayMatchI18n;
  const $ = id => document.getElementById(id), esc = SM.escapeHtml;

  // ---------- Zusatzzeilen je Ergebniskarte ----------
  function cardLines(a, v, d) {
    const rows = [];
    // Backpacker: Hostels im Umkreis nennen (nur Anzeige; ältere Vorab-Daten kennen keine Hostels, dann steht nichts da)
    if (v.ppl.some(p => p.type === 'backpacker' || p.type2 === 'backpacker')) {
      const n = (d.extras || []).filter(x => x.kind === 'hostel' && SM.distM(a, x) <= v.r).length;
      if (n) rows.push(`<div class="muted">🛏️ ${n === 1 ? t('1 Hostel im Umkreis') : t('{n} Hostels im Umkreis', { n })}</div>`);
    }
    return rows;
  }
  function decorate(v, d) {
    v.ranked.forEach((a, i) => {
      const art = $('area-' + i); if (!art) return;
      art.querySelector('.xmore')?.remove();
      const rows = cardLines(a, v, d);
      if (!rows.length) return;
      const box = document.createElement('div'); box.className = 'xmore'; box.innerHTML = rows.join('');
      art.querySelector('.actions')?.before(box);
    });
  }

  function render() {
    const v = A.view(), d = A.data();
    if (!v || !d || !v.ranked.length || !$('results').children.length) return;
    decorate(v, d);
  }
  addEventListener('staymatch:render', () => { try { render(); } catch (e) { console.debug(e); } });
})();
