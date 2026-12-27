// „Warum nicht X?“ (IDEEN 673): ein Wunschviertel eintippen und seinen Platz, die Werte und den Grund sehen.
// Rechnet nur mit den schon geladenen Daten, ohne Netz und ohne etwas zu speichern.
(() => {
  const SM = window.StayMatch, A = window.SMApp, { t, lang } = window.StayMatchI18n;
  const $ = id => document.getElementById(id), esc = SM.escapeHtml;
  if (!$('results') || !A) return;

  const norm = s => String(s).normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/ß/g, 'ss').trim();
  // Genauer Name vor Anfang vor Teilwort, bei mehreren das am besten bewertete
  function find(areas, q) {
    const n = norm(q), best = list => list.sort((a, b) => b.group.total - a.group.total)[0];
    for (const hit of [x => x === n, x => x.startsWith(n), x => x.includes(n)]) {
      const found = best(areas.filter(a => hit(norm(a.name))));
      if (found) return found;
    }
    return null;
  }

  // Warum steht das Viertel nicht (oder wo steht es) in der Liste? Dieselben Filter wie in app.js, in derselben Reihenfolge.
  function reason(a, v) {
    const maxC = (+$('maxcenter').value || 0) * 1000, maxT = +$('maxtransit').value, minF = +$('minfood').value;
    if (maxC && a.centerDist > maxC) return t('Weiter vom Zentrum als eingestellt.');
    if (!SM.eligibleAreas(v.data.areas, v.ppl, maxC).withData.includes(a)) return t('Zu wenig passende Orte in OpenStreetMap, darum nicht gewertet.');
    if (maxT && !(a.nearest.transit != null && a.nearest.transit <= maxT)) return t('Die nächste Bahn ist weiter weg als eingestellt.');
    if (a.counts.food < minF) return t('Weniger Restaurants als eingestellt.');
    if (a.vetoes.length) return t('Durch ein Veto ausgeschlossen: {list}.', { list: a.vetoes.map(x => x.must ? t('{name}: ohne {label} in 500 m', { name: x.name, label: label(x.label) }) : t('{name}: nie {label}', { name: x.name, label: label(x.label) })).join(', ') });
    if (!v.okAreas.includes(a)) return t('Du hast dieses Viertel ausgeblendet.');
    if (v.ranked.includes(a)) return t('Steht in der Liste.');
    if (!v.pool.includes(a)) return t('Durch den Listenfilter (Favoriten oder Pareto) ausgeblendet.');
    const near = v.ranked.findIndex(b => SM.distM(a, b) < v.minDist);
    if (near >= 0 && !$('onlyFav').checked) return t('Liegt nah an Platz {n} ({name}), darum nicht eigens in der Liste.', { n: near + 1, name: v.ranked[near].name });
    return t('Kommt erst weiter unten: „Mehr Viertel anzeigen“.');
  }
  const label = l => lang() === 'en' ? t(l).toLowerCase() : t(l);

  function answer(q, v) {
    const a = find(v.data.areas, q);
    const missing = a ? '' : t('Kein Viertel mit „{name}“ in den Daten dieser Stadt.', { name: q });
    if (!a) return `<p>${esc(missing)}</p>`;
    const sorted = SM.sortAreas(v.okAreas, v.sortMode), at = sorted.indexOf(a);
    const place = at >= 0 ? t('Platz {n} von {a}', { n: at + 1, a: sorted.length })
      : t('Nach dem Gesamtwert wäre es Platz {n}', { n: v.byTotal.filter(b => b.group.total > a.group.total).length + 1 });
    const solo = v.ppl.length === 1;
    const people = solo ? '' : `<ul>${SM.byScore(a, v.ppl).map(({ p, j, s }) => `<li>${SM.personBadge(p, j)}<span aria-hidden="true">${SM.typeIcon(p)} </span>${esc(p.name)}: ${s}</li>`).join('')}</ul>`;
    const cats = Object.keys(SM.CATEGORIES).filter(k => k !== 'transit' && k !== a.norm.noData && v.ppl.some(p => p.w[k]));
    const counts = cats.map(k => `<span aria-hidden="true">${SM.LABELS[k][0]}</span> ${a.counts[k]} ${SM.LABELS[k][1]}`);
    counts.push(a.nearest.transit != null ? t('Bahn {m} m{mi}', { m: a.nearest.transit, mi: '' }) : t('keine Bahn im Umkreis von 1,5 km'));
    counts.push(t('{km} km zum Zentrum{mi}', { km: (a.centerDist / 1000).toFixed(1).replace('.', lang() === 'en' ? '.' : ','), mi: '' }));
    const gap = SM.gapText(SM.gapToFirst(a, v.byTotal[0], v.ppl));
    return `<p><b>${esc(a.name)}</b> · ${esc(place)} · ${t('{n}/100', { n: a.group.total })}</p><p>${esc(reason(a, v))}</p>`
      + (gap ? `<p class="muted">${esc(gap)}</p>` : '') + people + `<p class="muted">${counts.join(' · ')}</p>`;
  }

  const box = document.createElement('form');
  box.id = 'whynot'; box.className = 'xbox'; box.hidden = true; box.setAttribute('role', 'search');
  box.innerHTML = `<label for="whyq">${t('Warum nicht …? Wunschviertel eingeben')}</label>
    <input id="whyq" type="search" list="whylist" autocomplete="off" maxlength="80">
    <button type="submit" class="link">${t('Platz zeigen')}</button><div id="whyout" role="status"></div>`;
  box.setAttribute('aria-label', t('Warum nicht dieses Viertel?'));
  $('more').after(box);
  // per DOM: <datalist> steht nicht auf der Liste in tt.js und würde über innerHTML als Text erscheinen
  const options = document.createElement('datalist');
  options.id = 'whylist';
  box.append(options);
  let asked = '', listed = null;

  function render() {
    const v = A.view();
    box.hidden = !v;
    if (!v) return;
    if (listed !== v.data) { // neue Stadt: Vorschläge neu, alte Frage verwerfen
      options.replaceChildren(...[...new Set(v.data.areas.map(a => a.name))].sort((x, y) => x.localeCompare(y, lang())).map(n => new Option('', n)));
      if (listed && listed.label !== v.data.label) { asked = ''; $('whyq').value = ''; }
      listed = v.data;
    }
    $('whyout').innerHTML = asked ? answer(asked, v) : '';
  }
  box.addEventListener('submit', e => { e.preventDefault(); asked = $('whyq').value.trim(); render(); });
  addEventListener('staymatch:render', render);
  // Ohne Ergebnisse (Fehler, niemand in der Gruppe) kommt kein staymatch:render: dann mit der Liste verschwinden
  new MutationObserver(() => { if (!$('results').children.length) box.hidden = true; }).observe($('results'), { childList: true });
  render();
})();
