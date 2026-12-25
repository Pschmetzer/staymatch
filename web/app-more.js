// StayMatch Viertel-Finder: weitere Funktionen (Runde 5, R5-158 bis R5-165). Eigenes Modul, weil app.js an der Größengrenze liegt.
// Zugriff auf den App-Zustand nur über window.SMApp. Kein Netz, alles bleibt im Browser.
(function () {
  const SM = window.StayMatch, A = window.SMApp, I = window.StayMatchInsights;
  if (!SM || !A || !I || !document.getElementById('results')) return;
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

  // Fairness-Streifen: wer ist bei welcher Reglerstellung Platz 1? (R5-159)
  const strip = document.createElement('div');
  strip.id = 'fairStrip'; strip.className = 'xbox'; strip.hidden = true;
  $('whatif').before(strip);
  function fairness(v) {
    const bands = v.ppl.length > 1 && v.sortMode === 'fair' ? I.fairnessBands(v.okAreas, v.ppl) : [];
    strip.hidden = !bands.length;
    if (!bands.length) { strip.innerHTML = ''; return; }
    const cur = Math.round(A.fair() * 100), at = Math.max(0, bands.findIndex(b => cur <= b.to));
    const b = bands[at], down = bands[at - 1], up = bands[at + 1], parts = [];
    const name = x => `<b>${esc(x.area.name)}</b>`;
    if (bands.length === 1) parts.push(t('Platz 1 bleibt {name}, egal wie ihr den Fairness-Regler stellt.', { name: name(b) }));
    else {
      if (up) parts.push(t('Platz 1 bleibt bis {p} % {name}, dann wechselt er zu {next}.', { p: b.to, name: name(b), next: name(up) }));
      if (down) parts.push(t('Unter {p} % ist es {prev}.', { p: b.from, prev: name(down) }));
    }
    const bar = bands.map((x, i) => `<span style="flex:${x.to - x.from + 10};padding:2px 6px;border:1px solid var(--line);overflow:hidden;white-space:nowrap;text-overflow:ellipsis;${i === at ? 'font-weight:600;border-color:var(--accent)' : ''}">${esc(x.area.name)} ${x.from === x.to ? x.from : `${x.from}–${x.to}`} %</span>`).join('');
    strip.innerHTML = `<p>⚖️ ${parts.join(' ')}</p><div style="display:flex;font-size:0.8125rem" aria-hidden="true">${bar}</div>`;
  }

  // Gegenspieler-Paar und ihr Viertel (R5-160); „Wer steckt zurück?“ (gruppe.js) nennt schon, wer bei Platz 1 am meisten verliert
  const duo = document.createElement('p');
  duo.id = 'rivals'; duo.className = 'xbox'; duo.hidden = true;
  $('whatif').before(duo);
  function rivals(v) {
    const r = I.rivals(v.okAreas, v.ppl);
    duo.hidden = !r;
    const [a, b] = r ? r.people : [];
    duo.innerHTML = r ? '🤝 ' + t('{a} und {b} wünschen sich am Verschiedensten. Am wenigsten ärgert beide: <b>{area}</b> ({a} {x} von möglichen {bx}, {b} {y} von {by}).', { a: esc(a.name), b: esc(b.name), area: esc(r.area.name), x: a.at, bx: a.best, y: b.at, by: b.best }) : '';
  }

  function render() {
    const v = A.view(), d = A.data();
    if (!v || !d || !v.ranked.length || !$('results').children.length) { strip.hidden = duo.hidden = true; return; }
    decorate(v, d);
    fairness(v);
    rivals(v);
  }
  addEventListener('staymatch:render', () => { try { render(); } catch (e) { console.debug(e); } });
})();
