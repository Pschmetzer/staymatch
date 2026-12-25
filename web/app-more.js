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
    const x = I.accessFacts(a, d.pois, v.r);
    if (x.stepFree) {
      const step = x.stepFree.m == null ? t('Keine als stufenfrei eingetragene Station bis 1,5 km.') : t('Stufenfreie Station {m} m entfernt (laut OpenStreetMap).', { m: x.stepFree.m });
      rows.push(`<div class="muted">♿ ${step}</div>`);
    }
    const dogs = x.dogs === 1 ? t('1 Ort, der Hunde erlaubt') : t('{n} Orte, die Hunde erlauben', { n: x.dogs });
    if (x.dogs) rows.push(`<div class="muted">🐕 ${dogs}</div>`);
    const kids = v.ppl.some(p => (p.w.kids || 0) > 0) || +$('kids').value > 0 || +$('babys').value > 0;
    const spots = x.playgrounds === 1 ? t('1 Spielplatz im Umkreis') : t('{n} Spielplätze im Umkreis', { n: x.playgrounds });
    if (kids && x.playgrounds) rows.push(`<div class="muted">🛝 ${spots}</div>`);
    if (v.ppl.length === 1) rows.push(...soloLines(I.soloFacts(a, d.pois, d.extras)));
    return rows;
  }
  // Einzelreisende (R5-162): Heimweg, Alltag, Nachtruhe als eigener Balken
  function soloLines(f) {
    const night = t('Nachtruhe {s}/100', { s: f.night.score }), why = f.night.bars === 1 ? t('1 Bar oder Club im Umkreis von 150 m') : t('{n} Bars oder Clubs im Umkreis von 150 m', { n: f.night.bars });
    const rows = [`<div class="muted">🌙 ${night} <meter min="0" max="100" low="40" high="70" optimum="100" value="${f.night.score}" aria-label="${night}"></meter> · ${why}</div>`];
    const way = f.rail && t('Heimweg: {m} m zur nächsten Bahn, Bars am Weg: {n} (Luftlinie; Nachtbusse kennt die Karte nicht).', { m: f.rail.m, n: f.rail.bars });
    if (way) rows.push(`<div class="muted">🚶 ${way}</div>`);
    if (f.daily) {
      const name = { laundry: t('Wäscherei'), pharmacy: t('Apotheke'), atm: t('Geldautomat') };
      const list = f.daily.map(x => x.m == null ? t('{what}: keine bis 1,5 km', { what: name[x.kind] }) : `${name[x.kind]} ${x.m} m`).join(' · ');
      rows.push(`<div class="muted">🧾 ${list}</div>`);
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
      if (up && down) parts.push(t('Unter {p} % ist es {prev}.', { p: b.from, prev: name(down) }));
      else if (down) parts.push(t('Platz 1 ist ab {p} % {name}, darunter {prev}.', { p: b.from, name: name(b), prev: name(down) }));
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

  // ---------- Punkt-Check und Kompromiss-Heatmap (R5-161) ----------
  let map = null, pin = null, heat = null, checking = false, heatTimer = null;
  const tools = document.createElement('div');
  tools.id = 'pointTools'; tools.className = 'xbox';
  tools.innerHTML = `<button type="button" class="link" id="pointMode" aria-pressed="false">📍 ${t('Punkt-Check: auf die Karte klicken')}</button>
    <button type="button" class="link" id="pointCentre">${t('Kartenmitte prüfen')}</button>
    <label style="display:inline-flex;align-items:center;gap:6px"><input type="checkbox" id="heatOn" style="width:auto"> ${t('Kompromiss-Heatmap')}</label>
    <p class="hint" id="pointOut" role="status" aria-live="polite"></p>`;
  $('map').before(tools);
  const out = $('pointOut');
  const opts = v => ({ r: v.r, geo: v.geo, anchor: v.anchor, ppl: v.ppl, fairness: A.fair() });
  const inData = (p, [s, w, n, e]) => p.lat >= s && p.lat <= n && p.lng >= w && p.lng <= e;
  function checkPoint(ll) {
    const v = A.view(), d = A.data(); if (!v || !d || !map) return;
    if (pin) pin.remove(); pin = null;
    if (!inData(ll, d.geo.bbox)) { out.textContent = t('Diese Stelle liegt außerhalb der ausgewerteten Fläche (gestrichelter Rahmen).'); return; }
    const a = I.scorePoints(d.areas, d.pois, [{ lat: ll.lat, lon: ll.lng }], opts(v))[0];
    const rail = a.nearest.transit != null ? t('Bahn {m} m', { m: a.nearest.transit }) : t('keine Bahn im Umkreis von 1,5 km');
    const txt = a.places < I.MIN_PLACES ? t('Hier gibt es zu wenige Orte für eine Wertung ({n} im Umkreis).', { n: a.places })
      : t('Diese Stelle: {total} von 100 ({verdict}), {rail}.', { total: a.group.total, verdict: SM.verdict(a.group.total), rail })
        + (v.ppl.length > 1 ? ' ' + v.ppl.map((p, i) => `${p.name}: ${a.group.scores[i]}`).join(' · ') : '')
        + (a.vetoes.length ? ' ' + t('Veto: {list}.', { list: a.vetoes.map(x => t('{name}: nie {label}', { name: x.name, label: x.label })).join(', ') }) : '');
    out.textContent = txt;
    pin = window.L.circle([a.lat, a.lon], { radius: v.r, dashArray: '2 6', weight: 2, fillOpacity: 0.05, interactive: false }).addTo(map);
  }
  function drawHeat() {
    if (heat) heat.remove(); heat = null;
    const v = A.view(), d = A.data();
    if (!$('heatOn').checked || !v || !d || !map || !window.L) return;
    const b = map.getBounds(), [s, w, n, e] = d.geo.bbox;
    const grid = I.heatGrid([Math.max(s, b.getSouth()), Math.max(w, b.getWest()), Math.min(n, b.getNorth()), Math.min(e, b.getEast())]);
    const pts = I.scorePoints(d.areas, d.pois, grid, opts(v));
    const canvas = drawHeat.canvas = drawHeat.canvas || window.L.canvas({ padding: 0.3 });
    heat = window.L.layerGroup(pts.flatMap((a, i) => a.places < I.MIN_PLACES || a.vetoes.length ? [] : [window.L.rectangle(grid[i].cell, { renderer: canvas, stroke: false, interactive: false, fillOpacity: 0.35, fillColor: `hsl(${Math.round(a.group.total * 1.2)},70%,45%)` })])).addTo(map);
  }
  const heatSoon = () => { clearTimeout(heatTimer); heatTimer = setTimeout(() => { try { drawHeat(); } catch (e) { console.debug(e); } }, 150); };
  $('heatOn').onchange = () => { heatSoon(); out.textContent = $('heatOn').checked ? t('Grün = passt gut, rot = passt schlecht. Ohne Farbe: zu wenige Orte oder Veto.') : ''; };
  $('pointMode').onclick = () => {
    checking = !checking; $('pointMode').setAttribute('aria-pressed', String(checking));
    if (checking) document.documentElement.dataset.pointcheck = '1';
    else { delete document.documentElement.dataset.pointcheck; if (pin) pin.remove(); pin = null; out.textContent = ''; }
  };
  $('pointCentre').onclick = () => { if (map) checkPoint(map.getCenter()); };
  addEventListener('staymatch:map', e => {
    map = e.detail;
    map.on('click', ev => { if (checking) checkPoint(ev.latlng); });
    map.on('moveend', () => { if ($('heatOn').checked) heatSoon(); });
  });

  function render() {
    const v = A.view(), d = A.data();
    if (!v || !d || !v.ranked.length || !$('results').children.length) { strip.hidden = duo.hidden = true; return; }
    decorate(v, d);
    fairness(v);
    rivals(v);
    if (pin) pin.remove(); pin = null; out.textContent = ''; // alte Wertung gilt nach neuen Wünschen nicht mehr
    heatSoon();
  }
  addEventListener('staymatch:render', () => { try { render(); } catch (e) { console.debug(e); } });
})();
