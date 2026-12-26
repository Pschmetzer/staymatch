// StayMatch Viertel-Finder: „Vor Ort“ (IDEEN 267–276). Eigenes Modul wie app-more.js; Zugriff auf die App nur über window.SMApp.
// Ländertexte liegen in reisewissen.json und werden erst beim Aufklappen geladen (Größenbudget der Skripte).
(function () {
  const SM = window.StayMatch, A = window.SMApp;
  if (!SM || !A || !document.getElementById('results')) return;
  const { t, lang } = window.StayMatchI18n;
  const $ = id => document.getElementById(id), esc = SM.escapeHtml;
  const L = () => (lang() === 'en' ? 1 : 0);

  const box = document.createElement('div');
  box.id = 'trip'; box.className = 'xbox'; box.hidden = true;
  box.innerHTML = `<h2>${t('Vor Ort')}</h2>
    <details id="tripTalk"><summary>${t('Sprach-Spickzettel')}</summary><div class="body">
      <label>${t('Reiseland')} <select id="tripCountry"></select></label> <div id="tripPhrases" role="status"></div></div></details>
    <details id="tripTips"><summary>${t('Trinkgeld und Benimm')}</summary><div class="body" id="tripTipsBody" role="status"></div></details>
    <details id="tripEvents"><summary>${t('Events im Zeitraum')}</summary><div class="body"></div></details>`;
  $('more').after(box);

  // ---------- Länderwissen ----------
  let wissen = null, picked = '';
  const load = async () => {
    if (wissen) return wissen;
    const r = await fetch('/reisewissen.json');
    if (!r.ok) throw new Error(String(r.status));
    return (wissen = await r.json());
  };
  const countryOf = name => SM.cityKeys(name).map(k => Object.hasOwn(wissen.cities, k) && wissen.cities[k]).find(Boolean) || '';
  function phrases(cc) {
    const c = wissen.countries[cc];
    const choose = t('Wähle das Reiseland.');
    if (!c) return `<p class="hint">${choose}</p>`;
    const l = wissen.languages[c.lang], n = A.view()?.ppl.length || 2;
    const rows = l.phrases.map((p, i) => `<tr><th scope="row">${esc(wissen.meaning[i][L()].replace('{n}', n))}</th><td lang="${c.lang}">${esc(p.replace('{n}', n))}</td></tr>`).join('');
    return `<p><b>${esc(l.name[L()])}</b></p><table><tbody>${rows}</tbody></table>`;
  }
  function tips(cc) {
    const c = wissen.countries[cc], choose = t('Wähle beim Sprach-Spickzettel das Reiseland.');
    if (!c) return `<p class="hint">${choose}</p>`;
    const note = t('Richtwerte ohne Gewähr; im Zweifel vor Ort fragen.');
    return `<p><b>${esc(c.name[L()])}</b></p><ul>${wissen.tips[cc].map(x => `<li>${esc(x[L()])}</li>`).join('')}</ul><p class="hint">${note}</p>`;
  }
  async function drawCountry() {
    if (!$('tripTalk').open && !$('tripTips').open) return;
    const d = A.data(); if (!d) return;
    try { await load(); } catch (e) { console.debug(e); $('tripPhrases').textContent = $('tripTipsBody').textContent = t('Die Ländertexte konnten nicht geladen werden.'); return; }
    const cc = picked || countryOf(d.geo.name), sel = $('tripCountry');
    sel.innerHTML = `<option value="">${t('Auswahl …')}</option>` + Object.entries(wissen.countries).map(([k, c]) => `<option value="${k}">${esc(c.name[L()])}</option>`).join('');
    sel.value = cc;
    $('tripPhrases').innerHTML = phrases(cc);
    $('tripTipsBody').innerHTML = tips(cc);
  }
  $('tripTalk').addEventListener('toggle', drawCountry);
  $('tripTips').addEventListener('toggle', drawCountry);
  $('tripCountry').onchange = () => { picked = $('tripCountry').value; drawCountry(); };

  // ---------- Events im Zeitraum: vorausgefüllte Suchen. Termine stehen nicht in OpenStreetMap, offene Ereignisdaten ohne Schlüssel gibt es nicht ----------
  const webSearch = (q, label) => `<a href="https://duckduckgo.com/?q=${encodeURIComponent(q)}" target="_blank" rel="noopener">${esc(label)} ↗</a>`;
  function events() {
    const d = A.data(); if (!d) return;
    const day = s => (s ? new Date(s + 'T12:00:00').toLocaleDateString(window.StayMatchI18n.locale(), { day: 'numeric', month: 'long', year: 'numeric' }) : '');
    const from = day($('checkin').value), to = day($('checkout').value), when = from && to ? `${from} – ${to}` : '';
    const list = [[t('Konzerte')], [t('Festivals')], [t('Märkte und Flohmärkte')], [t('Fußballspiele')]];
    const note = t('StayMatch hat keine Termindaten. Die Links öffnen eine Websuche bei DuckDuckGo mit Stadt und Zeitraum.');
    $('tripEvents').querySelector('.body').innerHTML = (when ? `<p><b>${esc(when)}</b></p>` : '')
      + `<ul>${list.map(([l]) => `<li>${webSearch(`${l} ${d.geo.name} ${when}`, l)}</li>`).join('')}</ul><p class="hint">${note}</p>`;
  }
  $('tripEvents').addEventListener('toggle', events);
  for (const id of ['checkin', 'checkout']) $(id).addEventListener('change', events);

  // ---------- Anzeige ----------
  let city = '';
  function render() {
    const v = A.view(), d = A.data();
    box.hidden = !(v && d && v.ranked.length && $('results').children.length);
    if (box.hidden) return;
    if (d.geo.name !== city) { city = d.geo.name; picked = ''; } // neue Stadt: Land neu erkennen
    drawCountry();
    events();
  }
  addEventListener('staymatch:render', () => { try { render(); } catch (e) { console.debug(e); } });
})();
