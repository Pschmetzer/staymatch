// StayMatch Viertel-Finder: Anzeige zu reise.js. Zugriff auf den App-Zustand nur über window.SMApp.
(function () {
  const A = window.SMApp, T = window.StayMatchTrip;
  if (!A || !T || !document.getElementById('occasion')) return;
  const { t } = window.StayMatchI18n;
  const $ = id => document.getElementById(id);

  // ---------- Anlass-Vorlagen ----------
  const sel = $('occasion');
  sel.value = String(A.store.get('sm_occasion', ''));
  if (sel.selectedIndex < 0) sel.value = '';
  sel.onchange = () => {
    A.store.set('sm_occasion', sel.value);
    const g = T.occasionGroup(sel.value, A.people(), n => t('Person {n}', { n }));
    if (!g) { A.setPeople(A.people()); return; }
    A.offerUndo(t('Anlass „{name}“ übernommen.', { name: sel.selectedOptions[0].textContent }), true); // sichert Gruppe, Wünsche und Formular
    if (g.kids && !(+$('kids').value > 0)) { $('kids').value = g.kids; $('kids').dispatchEvent(new Event('input', { bubbles: true })); }
    A.setWishes([...new Set([...A.wishes(), ...g.wishes])]);
    A.setPeople(g.people);
  };

  // ---------- Zeilen auf den Ergebniskarten ----------
  const ages = () => { const n = id => Math.max(0, Math.floor(+$(id).value || 0)); return { kids: n('kids'), babys: n('babys'), seniors: n('seniors') }; };
  const places = d => d.extras ? d.pois.concat(d.extras) : d.pois;
  function ageLine(f, best) {
    const bits = [];
    bits.push(f.loud ? t('abends kann es laut sein ({n} Bars und Clubs)', { n: f.bars }) : t('abends eher ruhig'));
    if (f.kids) bits.push(t('Spielplätze im Umkreis: {n}', { n: f.playgrounds }));
    if (f.seniors) bits.push(f.transit == null ? t('keine Bahn in der Nähe') : f.transit <= 400 ? t('kurzer Weg zur Bahn ({m} m)', { m: f.transit }) : t('weiter Weg zur Bahn ({m} m)', { m: f.transit }));
    bits.push(f.pharmacy == null ? t('keine Apotheke in den Daten') : t('Apotheke {m} m', { m: f.pharmacy }));
    const who = f.kids && f.seniors ? t('Mit Kindern und Großeltern') : f.kids ? t('Mit Kindern') : t('Mit Großeltern');
    const top = best ? ' ' + t('Von diesen Vierteln passt es altersmäßig am besten.') : '';
    return `👨‍👩‍👧 ${who}: ${bits.join(' · ')}.` + top;
  }
  function decorate() {
    const v = A.view(), d = A.data();
    document.querySelectorAll('#results .agehint').forEach(el => el.remove());
    if (!v || !d) return;
    const all = places(d), g = ages(), facts = v.ranked.map(a => T.ageFacts(a, all, v.r, g));
    const top = facts.length > 1 && facts[0] ? Math.max(...facts.map(f => f.score)) : -1;
    const winner = facts.findIndex(f => f && f.score === top);
    facts.forEach((f, i) => {
      const art = $('area-' + i); if (!f || !art) return;
      const el = document.createElement('div'); el.className = 'muted agehint'; el.textContent = ageLine(f, i === winner);
      art.querySelector('.actions')?.before(el);
    });
  }
  new MutationObserver(decorate).observe($('results'), { childList: true });
  ['kids', 'babys', 'seniors'].forEach(id => $(id).addEventListener('input', decorate));
})();
