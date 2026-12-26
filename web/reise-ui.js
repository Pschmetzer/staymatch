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

  // ---------- Nachträgliche Bewertung ----------
  const visits = () => T.cleanVisits(A.store.get('sm_visits', []));
  const today = () => { const d = new Date(), p = n => String(n).padStart(2, '0'); return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`; };
  const rateBox = document.createElement('div');
  rateBox.id = 'rateBox'; rateBox.className = 'xbox'; rateBox.hidden = true;
  rateBox.setAttribute('role', 'group');
  $('status').before(rateBox);
  const button = (text, onclick, cls = 'link') => { const b = document.createElement('button'); b.type = 'button'; b.className = cls; b.textContent = text; b.onclick = onclick; return b; };
  const para = text => { const p = document.createElement('p'); p.textContent = text; return p; };
  const SCALE = [t('gar nicht'), t('wenig'), t('geht so'), t('gut'), t('sehr gut')];
  function saveVisits(list) { A.store.set('sm_visits', list); renderRate(); A.rescore(); }
  function renderRate() {
    const due = T.dueVisit(visits(), today()), taste = T.taste(visits());
    rateBox.replaceChildren();
    rateBox.hidden = !due && !taste.n;
    if (due) {
      const q = A.people().length === 1 ? t('Wie zufrieden warst du mit {name} ({city})?', { name: due.name, city: due.city }) : t('Wie zufrieden wart ihr mit {name} ({city})?', { name: due.name, city: due.city });
      rateBox.setAttribute('aria-label', q);
      rateBox.append(para('⭐ ' + q));
      const row = document.createElement('div'); row.className = 'tools';
      SCALE.forEach((label, i) => row.append(button(`${i + 1} · ${label}`, () => saveVisits(visits().map(v => v.city === due.city && v.name === due.name ? { ...v, stars: i + 1 } : v)))));
      row.append(button(t('Nicht dort gewesen'), () => saveVisits(visits().filter(v => !(v.city === due.city && v.name === due.name)))));
      rateBox.append(row);
    }
    if (taste.n) {
      const on = A.store.get('sm_learn', true), label = document.createElement('label'), cb = document.createElement('input');
      label.className = 'hint'; cb.type = 'checkbox'; cb.checked = on;
      cb.onchange = () => { A.store.set('sm_learn', cb.checked); A.rescore(); };
      label.append(cb, ' ' + (taste.n === 1 ? t('Deine Bewertung eines Viertels fließt leicht in die Wertung ein') : t('Bewertungen von {n} Vierteln fließen leicht in die Wertung ein', { n: taste.n })));
      rateBox.append(label, ' ', button(t('Bewertungen löschen'), () => saveVisits([])));
    }
  }
  function visit(a, checkout) {
    const d = A.data();
    if (d) A.store.set('sm_visits', T.addVisit(visits(), d.label, a, checkout));
  }
  $('results').addEventListener('click', e => {
    const art = e.target.closest('article'), v = A.view();
    const a = art && v && v.ranked[+art.dataset.i];
    if (!a) return;
    if (e.target.closest('a.btn')) visit(a, $('checkout').value);
    else if (e.target.closest('button[data-was]')) { visit(a, '2000-01-01'); renderRate(); rateBox.scrollIntoView({ block: 'center' }); rateBox.querySelector('button')?.focus(); }
  });
  renderRate();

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
    v.ranked.forEach((a, i) => { const bar = $('area-' + i)?.querySelector('.actions'); if (bar && !bar.querySelector('[data-was]')) { const b = button(t('Wir waren dort'), null); b.dataset.was = i; bar.append(b); } });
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
