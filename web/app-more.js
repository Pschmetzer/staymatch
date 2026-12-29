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
    const noStay = t('Laut OpenStreetMap keine Ferienwohnung, Pension oder Hostel im Umkreis: Die Airbnb-Suche hier findet womöglich wenig.');
    if (I.lodging(a, d.extras, v.r) === 0) rows.push(`<div class="muted">🏚️ ${noStay}</div>`);
    const h = I.hotelStars(a, d.extras, v.r);
    if (h) {
      const o = { n: h.n, s: window.StayMatchI18n.lang() === 'en' ? h.stars : String(h.stars).replace('.', ',') };
      const level = h.stars >= 4 ? t('eher gehobenes Preisniveau') : h.stars <= 2.5 ? t('eher günstiges Preisniveau') : t('eher mittleres Preisniveau');
      const count = t('Hotels im Umkreis: im Mittel {s} Sterne ({n} mit Angabe)', o), rough = t('(grober Hinweis, keine Preise)');
      const hint = count + ', ' + level + ' ' + rough;
      rows.push(`<div class="muted">🏨 ${hint}</div>`);
    }
    if (a.slope >= 8) {
      const steep = t('Hügelig: typisch {n} % Steigung, mit Gepäck anstrengend (Höhendaten SRTM/EU-DEM).', { n: a.slope });
      rows.push(`<div class="muted">⛰️ ${steep}</div>`);
    }
    const seenBefore = t('Schon angesehen: Hier hast du dir früher Unterkünfte angesehen (−10 Punkte).');
    if (a.visited) rows.push(`<div class="muted">👀 ${seenBefore}</div>`);
    // R7-599: Bibliotheken als ruhige, kostenlose Arbeitsorte (nur Anzeige; ältere Vorab-Daten kennen keine, dann steht nichts da)
    const libs = (d.extras || []).filter(x => x.kind === 'library' && SM.distM(a, x) <= v.r).length;
    const libText = libs === 1 ? t('1 Bibliothek im Umkreis, ruhig und kostenlos zum Arbeiten') : t('{n} Bibliotheken im Umkreis, ruhig und kostenlos zum Arbeiten', { n: libs });
    if (libs) rows.push(`<div class="muted">📚 ${libText}</div>`);
    const free = a.bonus?.free;
    const gratis = free === 1 ? t('1 Sehenswürdigkeit ohne Eintritt (laut OpenStreetMap)') : t('{n} Sehenswürdigkeiten ohne Eintritt (laut OpenStreetMap)', { n: free });
    if (free && v.ppl.some(SM.isBudget)) rows.push(`<div class="muted">🆓 ${gratis}</div>`);
    const campus = t('Hochschule im Umkreis: oft günstiges Essen und junges Publikum');
    if (a.bonus?.uni && v.ppl.some(SM.isBudget)) rows.push(`<div class="muted">🎓 ${campus}</div>`);
    const splash = a.bonus?.water === 1 ? t('1 Wasserspielplatz im Umkreis') : t('{n} Wasserspielplätze im Umkreis', { n: a.bonus?.water });
    if (a.bonus?.water && v.ppl.some(SM.isFamily)) rows.push(`<div class="muted">💦 ${splash}</div>`);
    const x = I.accessFacts(a, d.pois, v.r);
    if (x.stepFree) {
      const step = x.stepFree.m == null ? t('Keine als stufenfrei eingetragene Station bis 1,5 km.') : t('Stufenfreie Station {d} entfernt (laut OpenStreetMap).', { d: window.StayMatchI18n.dist(x.stepFree.m) });
      rows.push(`<div class="muted">♿ ${step}</div>`);
    }
    const wheels =t('Rollstuhlgerecht laut OpenStreetMap: {n} von {all} Orten mit Angabe.', { n: x.wheelchair.yes, all: x.wheelchair.known });
    if (x.wheelchair.known) rows.push(`<div class="muted">♿ ${wheels}</div>`);
    const smoke = t('Bars laut OpenStreetMap: {free} drinnen rauchfrei, {room} mit Raucherraum, {inside} mit Rauchen.', x.smoking);
    if (x.smoking.free + x.smoking.room + x.smoking.inside) rows.push(`<div class="muted">🚭 ${smoke}</div>`);
    const diet = t('Lokale laut OpenStreetMap: {v} vegan, {g} vegetarisch oder vegan.', { v: x.vegan, g: x.vegetarian });
    if (x.vegetarian) rows.push(`<div class="muted">🥗 ${diet}</div>`);
    const q = x.lgbtq.n === 1 ? t('1 LGBTQ+-freundlicher Ort im Umkreis (laut OpenStreetMap)') : t('{n} LGBTQ+-freundliche Orte im Umkreis (laut OpenStreetMap)', { n: x.lgbtq.n });
    if (x.lgbtq.n) rows.push(`<div class="muted">🏳️‍🌈 ${q}${x.lgbtq.names.length ? ': ' + esc(x.lgbtq.names.join(', ')) : ''}</div>`);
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
    const way = f.rail && t('Heimweg: {d} zur nächsten Bahn, Bars am Weg: {n} (Luftlinie; Nachtbusse kennt die Karte nicht).', { d: window.StayMatchI18n.dist(f.rail.m), n: f.rail.bars });
    if (way) rows.push(`<div class="muted">🚶 ${way}</div>`);
    if (f.daily) {
      const name = { laundry: t('Wäscherei'), pharmacy: t('Apotheke'), atm: t('Geldautomat') };
      const list = f.daily.map(x => x.m == null ? t('{what}: keine bis 1,5 km', { what: name[x.kind] }) : `${name[x.kind]} ${window.StayMatchI18n.dist(x.m)}`).join(' · ');
      rows.push(`<div class="muted">🧾 ${list}</div>`);
    }
    return rows;
  }
  // „Vor Ort nachsehen“: Auswahl gilt für alle Karten, gefragt wird erst beim Klick auf eine Karte
  const needs = new Set([].concat(A.store.get('sm_needs', [])).filter(id => I.NEEDS.some(n => n.id === id))), needsCache = new Map();
  const needsBox = document.createElement('details');
  needsBox.id = 'needsBox'; needsBox.className = 'xbox';
  needsBox.innerHTML = `<summary>🔎 ${t('Vor Ort nachsehen: was braucht ihr?')}</summary>
    ${I.NEEDS.map(n => `<label class="xcheck"><input type="checkbox" value="${n.id}"${needs.has(n.id) ? ' checked' : ''}> ${n.icon} ${esc(n.label())}</label>`).join(' ')}
    <p class="hint">${t('Danach steht auf jeder Karte ein Knopf. Erst der Klick fragt OpenStreetMap (Overpass) rund um dieses Viertel. Gezählt wird nur, was dort eingetragen ist: 0 heißt nicht sicher „gibt es nicht“. Zählt nicht in die Wertung.')}</p>`;
  $('whatif').before(needsBox);
  needsBox.onchange = () => {
    needs.clear();
    for (const c of needsBox.querySelectorAll('input:checked')) needs.add(c.value);
    A.store.set('sm_needs', [...needs]);
    const v = A.view(), d = A.data(); if (v && d) decorate(v, d);
  };
  const needsKey = a => `${a.lat},${a.lon}|${[...needs].join()}`;
  const needsRows = lines => lines.map(x => `<div class="muted">${x.icon} ${esc(x.text)} <small>(${t('Umkreis {m} m', { m: x.r })})</small></div>`).join('');
  function needsCard(a, art) {
    art.querySelector('.xneeds')?.remove();
    if (!needs.size) return;
    const box = document.createElement('div'); box.className = 'xneeds';
    box.innerHTML = `<button type="button" class="link">${t('Vor Ort nachsehen')}<span class="sr"> ${esc(a.name)}</span></button><div role="status"></div>`;
    const [btn, out] = box.children, key = needsKey(a);
    const show = lines => { out.innerHTML = needsRows(lines); btn.hidden = true; };
    btn.onclick = async () => {
      const ids = [...needs];
      btn.disabled = true; out.textContent = t('OpenStreetMap wird gefragt …');
      try {
        const lines = I.needsLines(ids, await overpassJson(I.needsQuery(ids, a)));
        needsCache.set(key, lines); show(lines);
      } catch (e) { console.debug(e); out.textContent = t('Das hat nicht geklappt. Bitte später nochmal versuchen.'); btn.disabled = false; }
    };
    if (needsCache.has(key)) show(needsCache.get(key));
    art.querySelector('.actions')?.before(box);
  }
  async function overpassJson(q, partial) {
    let err;
    for (const url of window.StayMatchCore.OVERPASS_SERVERS) {
      const ctrl = new AbortController(), timer = setTimeout(() => ctrl.abort(), 30000);
      try {
        const r = await fetch(url, { method: 'POST', body: 'data=' + encodeURIComponent(q), headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, signal: ctrl.signal });
        if (!r.ok) throw new Error(String(r.status));
        const j = await r.json();
        if (j.remark && !(partial && (j.elements || []).length)) throw new Error(j.remark); // Zeitlimit auf dem Server: 200 mit unvollständiger Antwort
        return j;
      } catch (e) { err = e; } finally { clearTimeout(timer); }
    }
    throw err;
  }
  function decorate(v, d) {
    v.ranked.forEach((a, i) => {
      const art = $('area-' + i); if (!art) return;
      art.querySelector('.xmore')?.remove();
      needsCard(a, art);
      const box = document.createElement('div'); box.className = 'xmore'; box.innerHTML = cardLines(a, v, d).join('');
      const map = document.createElement('button'); map.type = 'button'; map.className = 'link'; map.dataset.offmap = '';
      map.textContent = t('Offline-Karte speichern'); map.setAttribute('aria-label', t('Offline-Karte von {name} speichern', { name: a.name }));
      map.onclick = () => saveMap(a, v, d);
      box.append(map);
      (art.querySelector('.xneeds') || art.querySelector('.actions'))?.before(box);
    });
  }

  // Offline-Karte (I-327): SVG zum Speichern aufs Handy; öffnet ohne Netz im Browser oder in der Dateien-App
  function saveMap(a, v, d) {
    const svg = I.offlineMap(a, d.pois, {
      r: v.r, title: `${a.name}, ${d.geo.name}`, sub: t('Umkreis {r} m, Norden ist oben. Innerer Kreis: halber Umkreis.', { r: v.r }),
      note: t('Ohne Straßen: Lage und Entfernung in Luftlinie, nur benannte Orte sind nummeriert.'), north: t('Nord'), center: t('Mitte'), name: SM.placeName,
      groups: [['transit', 6], ['sights', 8], ['food', 8], ['party', 6], ['chill', 6], ['daily', 4]].map(([k, max]) => [k, t(SM.CATEGORIES[k].label), max]),
    });
    download(`staymatch-${a.name.replace(/[^\p{L}\p{N}-]+/gu, '_')}.svg`, 'image/svg+xml', svg);
  }

  // „Mal was Neues“ (I-652): Häkchen nur mit verbundenem Plugin; die Punkte schreibt bridge.js nach sm_visited
  const fresh = document.createElement('label'); fresh.id = 'freshWrap'; fresh.hidden = true;
  const freshText = t('Mal was Neues: früher angesehene Viertel abwerten (aus dem Plugin, älter als 2 Wochen)');
  fresh.innerHTML = '<input type="checkbox" id="fresh"> ' + esc(freshText);
  $('showHiddenWrap').after(fresh);
  const useVisited = () => SM.setVisited($('fresh').checked ? A.store.get('sm_visited', []) : []);
  $('fresh').checked = !!A.store.get('sm_fresh', false); useVisited();
  const showFresh = () => { fresh.hidden = !document.documentElement.dataset.staymatchExtension && !$('fresh').checked; };
  $('fresh').onchange = () => { A.store.set('sm_fresh', $('fresh').checked); useVisited(); dispatchEvent(new Event('staymatch:fresh')); A.rescore(); };
  addEventListener('staymatch:visited', () => { useVisited(); A.rescore(); });
  addEventListener('staymatch:render', showFresh); showFresh();

  // „Knapp“ (I-648): erst nach dem Zeichnen rechnen, bei großen Städten dauert es einen Moment
  let stabTimer = null;
  function stability(v, d) {
    clearTimeout(stabTimer);
    stabTimer = setTimeout(() => {
      if (A.view() !== v) return;
      const hits = I.shaky(v, d, { checkin: $('checkin').value, fairness: A.fair() });
      v.ranked.forEach((a, i) => {
        const art = $('area-' + i), list = hits.get(a);
        art?.querySelector('.badge.close')?.remove();
        if (!art || !list) return;
        let box = art.querySelector('.badges');
        if (!box) { box = document.createElement('div'); box.className = 'badges'; art.querySelector('.rh').after(box); }
        const why = list.map(x => t('mit {r} m Umkreis Platz {n}', { r: x.r, n: x.rank })).join(', ');
        const b = document.createElement('span'); b.className = 'badge thin close';
        b.textContent = t('⚖️ knapp: {why}', { why });
        box.append(b);
      });
    }, 0);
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
    const bar = bands.map((x, i) => `<span data-flex="${x.to - x.from + 10}" class="${i === at ? 'at' : ''}">${esc(x.area.name)} ${x.from === x.to ? x.from : `${x.from}–${x.to}`} %</span>`).join('');
    strip.innerHTML = `<p>⚖️ ${parts.join(' ')}</p><div class="fairbar" aria-hidden="true">${bar}</div>`;
    for (const e of strip.querySelectorAll('[data-flex]')) e.style.flex = e.dataset.flex; // CSP: kein style-Attribut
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

  // ---------- „Empfehlung passt nicht“ (I-135): Grund wählen, die Gewichte ziehen nach ----------
  const missBox = document.createElement('div');
  missBox.id = 'missMsg'; missBox.className = 'undo'; missBox.hidden = true;
  const undoT = t('Rückgängig');
  missBox.innerHTML = `<span role="status"></span><button type="button" class="link">${undoT}</button>`;
  $('results').before(missBox);
  const missText = missBox.querySelector('span');
  missBox.querySelector('button').onclick = () => {
    if ($('undoMsg').textContent === missText.textContent) $('undoBtn').click(); // inzwischen Neueres geändert: nichts überschreiben
    missBox.hidden = true; missText.textContent = '';
    $('status').focus();
  };
  addEventListener('staymatch:run', () => { missBox.hidden = true; });
  let missTimer = null; // die Leiste liegt über der Seite: nach einer Weile gehen, aber nie unter dem Fokus weg
  const missExpire = () => { clearTimeout(missTimer); missTimer = setTimeout(() => { if (missBox.contains(document.activeElement)) missExpire(); else missBox.hidden = true; }, 12000); };
  function missApply(k, dir) {
    const label = SM.LABELS[k][1], ppl = A.people();
    const msg = dir > 0 ? t('Gemerkt: „{label}“ zählt jetzt stärker. Die Liste wird neu gewertet.', { label }) : t('Gemerkt: „{label}“ zählt jetzt weniger. Die Liste wird neu gewertet.', { label });
    A.offerUndo(msg);
    A.setPeople(SM.missAdjust(ppl, k, dir));
    missText.textContent = msg; missBox.hidden = false; missBox.querySelector('button').focus();
    missExpire();
  }
  function missToggle(btn) {
    const art = btn.closest('article'), open = art.querySelector('.missbox');
    if (open) { open.remove(); btn.setAttribute('aria-expanded', 'false'); return; }
    const i = +btn.dataset.miss, a = A.view()?.ranked[i]; if (!a) return;
    const box = document.createElement('div');
    box.className = 'missbox'; box.setAttribute('role', 'group'); box.setAttribute('aria-label', t('Was passt nicht?'));
    const reasons = SM.missReasons(a, A.people());
    const head = t('Was passt nicht?'), hideT = t('Nur dieses Viertel ausblenden');
    box.innerHTML = `<p class="muted">${head}</p>` + reasons.map(r => {
      const label = esc(SM.LABELS[r.k][1]);
      const txt = r.step > 0 ? t('Zu wenig: {label}', { label }) : t('Zu viel: {label}', { label });
      return `<button type="button" class="chip" data-k="${r.k}" data-step="${r.step}">${txt}</button>`;
    }).join('') + `<button type="button" class="chip" data-hide-one>${hideT}</button>`;
    box.onclick = e => {
      const b = e.target.closest('button'); if (!b) return;
      if ('hideOne' in b.dataset) art.querySelector('button[data-hide]')?.click();
      else missApply(b.dataset.k, +b.dataset.step);
    };
    box.onkeydown = e => { if (e.key === 'Escape') { e.stopPropagation(); missToggle(btn); btn.focus(); } };
    btn.closest('.actions').after(box); btn.setAttribute('aria-expanded', 'true');
    box.querySelector('button').focus();
  }
  $('results').addEventListener('click', e => { const b = e.target.closest('button[data-miss]'); if (b) missToggle(b); });

  // ---------- Punkt-Check und Kompromiss-Heatmap (R5-161) ----------
  let map = null, pin = null, heat = null, checking = false, heatTimer = null;
  const tools = document.createElement('div');
  tools.id = 'pointTools'; tools.className = 'xbox';
  tools.innerHTML = `<button type="button" class="link" id="pointMode" aria-pressed="false">📍 ${t('Punkt-Check: auf die Karte klicken')}</button>
    <button type="button" class="link" id="pointCentre">${t('Kartenmitte prüfen')}</button>
    <label class="xcheck"><input type="checkbox" id="heatOn"> <span id="heatLabel">${t('Kompromiss-Heatmap')}</span></label>
    <p class="hint" id="pointOut" role="status" aria-live="polite"></p>`;
  $('map').before(tools);
  const out = $('pointOut');
  const opts = v => ({ r: v.r, geo: v.geo, anchor: v.anchor, extras: A.data()?.extras, checkin: document.getElementById('checkin').value, ppl: v.ppl, fairness: A.fair() });
  const inData = (p, [s, w, n, e]) => p.lat >= s && p.lat <= n && p.lng >= w && p.lng <= e;
  function checkPoint(ll) {
    const v = A.view(), d = A.data(); if (!v || !d || !map) return;
    if (pin) pin.remove(); pin = null;
    if (!inData(ll, d.geo.bbox)) { out.textContent = t('Diese Stelle liegt außerhalb der ausgewerteten Fläche (gestrichelter Rahmen).'); return; }
    const a = I.scorePoints(d.areas, d.pois, [{ lat: ll.lat, lon: ll.lng }], opts(v))[0];
    const rail = a.nearest.transit != null ? t('Bahn {d}', { d: window.StayMatchI18n.dist(a.nearest.transit) }) : t('keine Bahn im Umkreis von 1,5 km');
    const txt = a.places < I.MIN_PLACES ? t('Hier gibt es zu wenige Orte für eine Wertung ({n} im Umkreis).', { n: a.places })
      : t('Diese Stelle: {total} von 100 ({verdict}), {rail}.', { total: a.group.total, verdict: SM.verdict(a.group.total), rail })
        + (v.ppl.length > 1 ? ' ' + v.ppl.map((p, i) => `${p.name}: ${a.group.scores[i]}`).join(' · ') : '')
        + (a.vetoes.length ? ' ' + t('Veto: {list}.', { list: a.vetoes.map(x => x.must ? t('{name}: ohne {label} in 500 m', x) : t('{name}: nie {label}', x)).join(', ') }) : '');
    const zs = I.zonesAt(a, zonesNow());
    out.textContent = txt + (zs.length ? ' ' + t('Liegt in: {list}. Einfahrt mit dem Auto kann ein Bußgeld kosten.', { list: zoneList(zs) }) : '');
    pin = window.L.circle([a.lat, a.lon], { radius: v.r, dashArray: '2 6', weight: 2, fillOpacity: 0.05, interactive: false }).addTo(map);
  }
  // Die Heatmap folgt „Karte zeigt“: Gruppe (Kompromiss) oder eine Person („wo wäre Lena glücklich“)
  const heatWho = v => { const k = $('mapWho').value; return v && v.ppl.length > 1 && /^\d+$/.test(k) && v.ppl[+k] ? +k : -1; };
  function heatText() {
    const v = A.view(), i = heatWho(v);
    $('heatLabel').textContent = i < 0 ? t('Kompromiss-Heatmap') : t('Heatmap: wo wäre {name} glücklich?', { name: v.ppl[i].name });
    if ($('heatOn').checked) out.textContent = i < 0 ? t('Grün = passt gut, rot = passt schlecht. Ohne Farbe: zu wenige Orte oder Veto.') : t('Grün = passt {name} gut, rot = passt schlecht. Ohne Farbe: zu wenige Orte oder Veto von {name}.', { name: v.ppl[i].name });
  }
  function drawHeat() {
    if (heat) heat.remove(); heat = null;
    const v = A.view(), d = A.data();
    if (!$('heatOn').checked || !v || !d || !map || !window.L) return;
    const b = map.getBounds(), [s, w, n, e] = d.geo.bbox;
    const grid = I.heatGrid([Math.max(s, b.getSouth()), Math.max(w, b.getWest()), Math.min(n, b.getNorth()), Math.min(e, b.getEast())]);
    const pts = I.scorePoints(d.areas, d.pois, grid, opts(v));
    const who = heatWho(v), score = a => who < 0 ? a.group.total : a.group.scores[who];
    const out = a => who < 0 ? a.vetoes.length : a.vetoes.some(x => x.name === v.ppl[who].name);
    const canvas = drawHeat.canvas = drawHeat.canvas || window.L.canvas({ padding: 0.3 });
    heat = window.L.layerGroup(pts.flatMap((a, i) => a.places < I.MIN_PLACES || out(a) ? [] : [window.L.rectangle(grid[i].cell, { renderer: canvas, stroke: false, interactive: false, fillOpacity: 0.35, fillColor: `hsl(${Math.round(score(a) * 1.2)},70%,45%)` })])).addTo(map);
  }
  const heatSoon = () => { clearTimeout(heatTimer); heatTimer = setTimeout(() => { try { drawHeat(); } catch (e) { console.debug(e); } }, 150); };
  $('heatOn').onchange = () => { heatSoon(); if ($('heatOn').checked) heatText(); else out.textContent = ''; };
  $('mapWho').addEventListener('change', () => { heatText(); heatSoon(); });
  $('pointMode').onclick = () => {
    checking = !checking; $('pointMode').setAttribute('aria-pressed', String(checking));
    if (checking) document.documentElement.dataset.pointcheck = '1';
    else { delete document.documentElement.dataset.pointcheck; if (pin) pin.remove(); pin = null; out.textContent = ''; }
  };
  $('pointCentre').onclick = () => { if (map) checkPoint(map.getCenter()); };
  addEventListener('staymatch:map', e => {
    map = e.detail;
    window.L.control.scale({ imperial: window.StayMatchI18n.miles(), metric: !window.StayMatchI18n.miles() }).addTo(map); // R6-327: Größe des Umkreises einordnen
    map.on('click', ev => { if (checking) checkPoint(ev.latlng); });
    map.on('moveend', () => { if ($('heatOn').checked) heatSoon(); });
  });

  // ---------- Karten-Schicht „Hotels (★)“ (R6-263): nur Orientierung auf der Karte, zählt nie in die Wertung ----------
  // Eigene Abfrage erst beim Einschalten: Vorab-Daten und normale Suche kennen keine Hotels, und ohne Haken fragt niemand danach.
  const hotelBox = document.createElement('span');
  hotelBox.innerHTML = `<label class="xcheck"><input type="checkbox" id="hotelsOn" aria-describedby="hotelOut"> ${t('Hotels (★)')}</label>
    <button type="button" class="link" id="hotelRetry" hidden>${t('Hotels erneut laden')}</button>`;
  $('pointOut').before(hotelBox);
  const hotelOut = document.createElement('p'); hotelOut.className = 'hint'; hotelOut.id = 'hotelOut'; hotelOut.setAttribute('role', 'status');
  $('pointOut').before(hotelOut);
  const hotelCache = new Map();
  let hotelLayer = null, hotelShown = '', hotelRun = 0;
  async function loadHotels(bbox) {
    const q = `[out:json][timeout:25];nwr["tourism"="hotel"]["stars"](${bbox.map(x => x.toFixed(4)).join(',')});out center 3000;`;
    const j = await overpassJson(q, true);
    return (j.elements || []).map(e => ({ lat: e.lat ?? e.center?.lat, lon: e.lon ?? e.center?.lon, name: e.tags?.name || '', stars: parseInt(e.tags?.stars, 10) }))
      .filter(h => Number.isFinite(h.lat) && Number.isFinite(h.lon) && h.stars >= 1 && h.stars <= 5);
  }
  const removeHotels = () => { if (hotelLayer) hotelLayer.remove(); hotelLayer = null; hotelShown = ''; };
  async function drawHotels() {
    const v = A.view(), d = A.data(), run = ++hotelRun;
    $('hotelRetry').hidden = true;
    if (!$('hotelsOn').checked || !v || !d || !map || !window.L) { removeHotels(); hotelOut.textContent = ''; return; }
    const key = d.geo.bbox.join();
    if (hotelShown === key) return;
    removeHotels();
    let list = hotelCache.get(key);
    if (!list) {
      hotelOut.textContent = t('Hotels werden aus OpenStreetMap geladen …');
      try { list = await loadHotels(d.geo.bbox); hotelCache.set(key, list); }
      catch (e) {
        if (run !== hotelRun) return;
        console.debug(e); hotelOut.textContent = t('Hotels konnten nicht geladen werden.'); $('hotelRetry').hidden = false; return;
      }
      if (run !== hotelRun) return; // inzwischen abgeschaltet oder andere Stadt
    }
    hotelShown = key;
    const five = list.filter(h => h.stars === 5).length;
    hotelOut.textContent = list.length ? t('{n} Hotels mit Sterne-Angabe, davon {five} mit 5 Sternen (laut OpenStreetMap, keine Wertung).', { n: list.length, five })
      : t('OpenStreetMap nennt hier keine Hotels mit Sterne-Angabe.');
    const canvas = drawHotels.canvas = drawHotels.canvas || window.L.canvas({ padding: 0.3 });
    hotelLayer = window.L.layerGroup(list.map(h => {
      const tip = `${esc(h.name || t('Hotel'))} ${'★'.repeat(h.stars)}`;
      const m = h.stars === 5
        ? window.L.marker([h.lat, h.lon], { icon: window.L.divIcon({ className: '', html: '<div class="xstar">5★</div>', iconSize: [30, 18] }), keyboard: false })
        : window.L.circleMarker([h.lat, h.lon], { renderer: canvas, radius: 2 + h.stars, color: '#111', weight: 1, fillColor: '#ffd700', fillOpacity: 0.3 + h.stars * 0.15 });
      return m.bindTooltip(tip);
    })).addTo(map);
  }
  $('hotelsOn').onchange = drawHotels;
  $('hotelRetry').onclick = () => { $('hotelsOn').focus(); drawHotels(); };
  addEventListener('staymatch:render', () => { drawHotels().catch(e => console.debug(e)); });

  // ---------- Umweltzone und ZTL (R7-623): für die Anreise mit dem Auto, Abfrage erst beim Einschalten ----------
  const zoneBox = document.createElement('span');
  const zoneLabel = t('Umweltzone und ZTL für Autofahrer');
  zoneBox.innerHTML = `<label class="xcheck"><input type="checkbox" id="zonesOn" aria-describedby="zoneOut"> ${zoneLabel}</label>`;
  $('pointOut').before(zoneBox);
  const zoneOut = document.createElement('p'); zoneOut.className = 'hint'; zoneOut.id = 'zoneOut'; zoneOut.setAttribute('role', 'status');
  $('pointOut').before(zoneOut);
  const zoneCache = new Map();
  let zoneLayer = null, zoneRun = 0;
  const zoneName = z => z.name || (z.ztl ? t('Zufahrtsbeschränkung (ZTL)') : t('Umweltzone'));
  const zoneList = zs => [...new Set(zs.map(zoneName))].join(', ');
  async function loadZones(geo) {
    const q = I.zoneQuery(geo.bbox, geo);
    let err;
    for (const url of window.StayMatchCore.OVERPASS_SERVERS) {
      const ctrl = new AbortController(), timer = setTimeout(() => ctrl.abort(), 30000);
      try {
        const r = await fetch(url, { method: 'POST', body: 'data=' + encodeURIComponent(q), headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, signal: ctrl.signal });
        if (!r.ok) throw new Error(String(r.status));
        const j = await r.json();
        if (j.remark && !(j.elements || []).length) throw new Error(j.remark);
        return I.parseZones(j.elements);
      } catch (e) { err = e; } finally { clearTimeout(timer); }
    }
    throw err;
  }
  // Geladene Zonen der gezeigten Stadt (leer, solange der Haken aus ist)
  const zonesNow = () => { const d = A.data(); return (d && $('zonesOn').checked && zoneCache.get(d.geo.bbox.join())) || []; };
  async function drawZones() {
    const v = A.view(), d = A.data(), run = ++zoneRun;
    if (zoneLayer) zoneLayer.remove(); zoneLayer = null;
    if (!$('zonesOn').checked || !v || !d || !map || !window.L) { zoneOut.textContent = ''; return; }
    const key = d.geo.bbox.join();
    let zones = zoneCache.get(key);
    if (!zones) {
      zoneOut.textContent = t('Zonen werden aus OpenStreetMap geladen …');
      try { zones = await loadZones(d.geo); zoneCache.set(key, zones); }
      catch (e) { if (run === zoneRun) { console.debug(e); zoneOut.textContent = t('Zonen konnten nicht geladen werden. Haken aus und wieder an versucht es erneut.'); } return; }
      if (run !== zoneRun) return;
    }
    const inside = v.ranked.filter(a => I.zonesAt(a, zones).length).map(a => a.name);
    zoneOut.textContent = !zones.length ? t('OpenStreetMap nennt hier keine Umweltzone oder ZTL. Das heißt nicht, dass es keine gibt.')
      : t('In OpenStreetMap: {list}.', { list: zoneList(zones) }) + ' ' + (inside.length ? t('Darin liegen: {areas}.', { areas: inside.join(', ') }) : t('Kein Viertel der Liste liegt darin.'))
        + ' ' + t('Einfahrt ohne passende Plakette oder Berechtigung kann ein Bußgeld kosten. Vor der Anreise beim Gastgeber nachfragen.');
    zoneLayer = window.L.layerGroup(zones.flatMap(z => z.lines.map(l => window.L.polyline(l, { color: '#c2410c', weight: 2 }).bindTooltip(esc(zoneName(z)))))).addTo(map);
  }
  $('zonesOn').onchange = drawZones;
  addEventListener('staymatch:render', () => { drawZones().catch(e => console.debug(e)); });

  // ---------- Exporte, Druckansicht, Kompakt-Tabelle, Reise-Steckbrief (R5-164) ----------
  const table = document.createElement('div'); table.id = 'compactTable'; table.hidden = true;
  $('results').before(table);
  const ex = document.createElement('div'); ex.id = 'exports'; ex.className = 'xbox'; ex.hidden = true;
  ex.innerHTML = `<label class="xcheck"><input type="checkbox" id="compactOn"> ${t('Kompakt als Tabelle')}</label>
    <button type="button" class="link" id="exGeo">${t('GeoJSON speichern')}</button> <button type="button" class="link" id="exKml">${t('KML speichern')}</button>
    <button type="button" class="link" id="exText">${t('Reise-Steckbrief kopieren')}</button> <button type="button" class="link" id="exPrint">${t('Drucken')}</button>
    <p class="hint" id="exMsg" role="status" aria-live="polite"></p>
    <textarea id="exOut" aria-label="${esc(t('Reise-Steckbrief als Text'))}" rows="8" hidden readonly></textarea>`;
  $('more').after(ex);
  $('compactOn').checked = !!A.store.get('sm_compact', false);
  const rail = a => a.nearest.transit != null ? window.StayMatchI18n.dist(a.nearest.transit) : '–';
  const centre = a => window.StayMatchI18n.far(a.centerDist);
  const link = i => $('area-' + i)?.querySelector('a.btn')?.href || '';
  function compact(v) {
    const on = $('compactOn').checked;
    table.hidden = !on; $('results').classList.toggle('compact', on);
    if (!on) { table.innerHTML = ''; return; }
    const head = [t('Platz'), t('Viertel'), t('Wert'), t('Bahn'), window.StayMatchI18n.miles() ? t('Zentrum (mi)') : t('Zentrum (km)'), t('Preislage'), 'Airbnb'];
    table.innerHTML = `<table><thead><tr>${head.map(h => `<th scope="col">${h}</th>`).join('')}</tr></thead><tbody>${v.ranked.map((a, i) =>
      `<tr tabindex="-1"><td>${i + 1}</td><th scope="row">${esc(a.name)}</th><td>${a.group.total}</td><td>${rail(a)}</td><td>${centre(a).replace(/ (km|mi)$/, '')}</td><td>${'€'.repeat(a.tier)}</td><td><a href="${esc(link(i))}" target="_blank" rel="noopener">${t('ansehen')}<span class="sr"> ${esc(a.name)} ${t('(neuer Tab)')}</span></a></td></tr>`).join('')}</tbody></table>`;
  }
  // Nur Text, ohne Markdown und Symbole: passt in jede Notiz-App
  function profile(v, d) {
    const who = v.ppl.map(p => p.name).join(', ');
    const lines = [t('Reise-Steckbrief {city}', { city: d.geo.name }), t('{from} bis {to}, für {who}', { from: $('checkin').value, to: $('checkout').value, who }), ''];
    v.ranked.slice(0, 3).forEach((a, i) => {
      lines.push(t('{n}. {name}: {total} von 100 ({verdict})', { n: i + 1, name: a.name, total: a.group.total, verdict: SM.verdict(a.group.total) }), SM.summary(a, v.ppl),
        t('Bahn: {rail}, Zentrum: {d}', { rail: rail(a), d: centre(a) }), link(i), '');
    });
    lines.push(t('Daten: © OpenStreetMap-Mitwirkende (ODbL)'));
    return lines.join('\n');
  }
  function download(name, type, text) {
    const url = URL.createObjectURL(new Blob([text], { type })), l = document.createElement('a');
    l.href = url; l.download = name; l.click(); setTimeout(() => URL.revokeObjectURL(url), 4000);
  }
  const file = ext => `staymatch-${A.data().geo.name.replace(/[^\p{L}\p{N}-]+/gu, '_')}.${ext}`;
  $('compactOn').onchange = () => { A.store.set('sm_compact', $('compactOn').checked); const v = A.view(); if (v) compact(v); };
  $('exGeo').onclick = () => { const v = A.view(); if (v) download(file('geojson'), 'application/geo+json', I.toGeoJSON(v.ranked, { city: A.data().geo.name, radius: v.r })); };
  $('exKml').onclick = () => { const v = A.view(); if (v) download(file('kml'), 'application/vnd.google-earth.kml+xml', I.toKML(v.ranked, { city: A.data().geo.name })); };
  $('exText').onclick = async () => {
    const v = A.view(); if (!v) return;
    const text = profile(v, A.data());
    try { await navigator.clipboard.writeText(text); $('exOut').hidden = true; $('exMsg').textContent = t('Steckbrief kopiert.'); }
    catch { $('exOut').value = text; $('exOut').hidden = false; $('exOut').select(); $('exMsg').textContent = t('Kopieren nicht möglich. Markiere den Text unten und kopiere ihn selbst.'); }
  };
  $('exPrint').onclick = () => window.print();

  // ---------- Städte vorschlagen und Tastaturkürzel (R5-165) ----------
  // Nur die vorab geladenen Städte aus der eigenen index.json: kein Autocomplete bei Nominatim (dort verboten)
  const CITY_NAMES = { lissabon: t('Lissabon'), prag: t('Prag'), rom: t('Rom'), wien: t('Wien'), warschau: t('Warschau'), brussel: t('Brüssel'), zurich: t('Zürich'), antwerpen: t('Antwerpen'), malaga: t('Málaga') };
  fetch('/data/index.json').then(r => (r.ok ? r.json() : {})).then(idx => {
    const names = [...new Set(Object.values(idx).map(f => String(f).split('.json')[0]))]
      .map(k => CITY_NAMES[k] || k.replace(/(^|[ -])\p{L}/gu, c => c.toUpperCase())).sort((a, b) => a.localeCompare(b));
    const list = document.createElement('datalist'); list.id = 'cityList';
    list.innerHTML = names.map(n => `<option value="${esc(n)}">`).join('');
    document.body.appendChild(list); $('city').setAttribute('list', 'cityList');
  }).catch(e => console.debug(e));

  // „/“ Stadtfeld, N neue Person (IDEEN 828), J/K nächstes/voriges Viertel, F Favorit. Abschaltbar (WCAG 2.1.4: Kürzel aus einzelnen Zeichen).
  const keysLbl = t('Tastaturkürzel: „/“ Stadt, N neue Person, J/K nächstes und voriges Viertel, F Favorit');
  ex.insertAdjacentHTML('beforeend', `<label class="hint blk"><input type="checkbox" id="keysOn"> ${keysLbl}</label>`);
  $('keysOn').checked = A.store.get('sm_keys', true) !== false;
  $('keysOn').onchange = () => A.store.set('sm_keys', $('keysOn').checked);
  const items = () => [...document.querySelectorAll(table.hidden ? '#results article' : '#compactTable tbody tr')];
  document.addEventListener('keydown', e => {
    if (!$('keysOn').checked || e.ctrlKey || e.metaKey || e.altKey || e.defaultPrevented) return;
    if (e.target.closest?.('input:not([type=checkbox]):not([type=range]), textarea, select, [contenteditable]')) return;
    const key = e.key.toLowerCase();
    if ((key === '/' || key === 'n') && !$('f').hidden) { // im Gast-Modus (app-gast) ist das Formular zu
      e.preventDefault();
      if ($('formBody').classList.contains('collapsed')) $('formToggle').click();
      if (key === '/') { window.smShowStep?.($('city')); $('city').focus(); $('city').select(); }
      else $('addPerson').click(); // fokussiert den neuen Namen selbst
      return;
    }
    if (key !== 'j' && key !== 'k' && key !== 'f') return;
    const list = items(), at = list.findIndex(x => x.contains(document.activeElement));
    if (!list.length) return;
    if (key === 'f') { list[at]?.querySelector('button[data-fav]')?.click(); return; }
    const next = list[at < 0 ? 0 : Math.max(0, Math.min(list.length - 1, at + (key === 'j' ? 1 : -1)))];
    next.tabIndex = -1; next.focus(); next.scrollIntoView({ block: 'center' });
    e.preventDefault();
  });

  function render() {
    const v = A.view(), d = A.data();
    if (!v || !d || !v.ranked.length || !$('results').children.length) { strip.hidden = duo.hidden = ex.hidden = table.hidden = true; return; }
    decorate(v, d);
    stability(v, d);
    fairness(v);
    rivals(v);
    if (pin) pin.remove(); pin = null; out.textContent = ''; // alte Wertung gilt nach neuen Wünschen nicht mehr
    heatText(); heatSoon();
    ex.hidden = false; compact(v);
  }
  // R6-326: die im Browser gespeicherten Städte (app.js: sm_osm…) zeigen und einzeln löschen
  const cities = document.createElement('details'); cities.id = 'cityStore';
  const citiesTitle = t('Gespeicherte Städte');
  cities.innerHTML = `<summary>${citiesTitle}</summary><div class="body"><ul class="xlist"></ul><p class="hint" role="status" aria-live="polite"></p></div>`;
  $('wipeAll').closest('p').after(cities);
  const cityList = cities.querySelector('ul'), cityMsg = cities.querySelector('p');
  let shownCities = [];
  async function savedCities() {
    try { return (await window.SMCache.list()).map(c => ({ key: c.key, at: c.t, size: c.size, name: c.n || t('Unbenannter Ort') })).sort((a, b) => a.name.localeCompare(b.name)); }
    catch { return []; }
  }
  async function drawCities() {
    const loc = window.StayMatchI18n.locale();
    const mb = n => n < 1e5 ? `${Math.max(1, Math.round(n / 1e3))} KB` : `${(n / 1e6).toLocaleString(loc, { maximumFractionDigits: 1 })} MB`;
    const list = shownCities = await savedCities();
    const none = t('Keine Stadt gespeichert. Hier stehen Städte, die live aus OpenStreetMap geladen wurden.');
    cityList.innerHTML = list.map(c => {
      const del = t('{name} löschen', { name: c.name }), date = c.at ? ', ' + new Date(c.at).toLocaleDateString(loc) : '';
      return `<li class="xrow"><span>${esc(c.name)} (${mb(c.size)}${date})</span><button type="button" class="link" data-key="${esc(c.key)}" aria-label="${esc(del)}">✕</button></li>`;
    }).join('') || `<li class="hint">${none}</li>`;
  }
  cities.addEventListener('toggle', () => { if (cities.open) { cityMsg.textContent = ''; drawCities(); } });
  cityList.onclick = async e => {
    const b = e.target.closest('button[data-key]'); if (!b) return;
    const at = [...cityList.querySelectorAll('button')].indexOf(b), c = shownCities.find(x => x.key === b.dataset.key);
    const ok = await window.SMCache.del(b.dataset.key);
    await drawCities();
    if (c) cityMsg.textContent = ok ? t('{name} gelöscht.', { name: c.name }) : t('{name} ließ sich nicht löschen. Bitte noch einmal versuchen.', { name: c.name });
    const rest = cityList.querySelectorAll('button');
    (rest[Math.min(at, rest.length - 1)] || cities.querySelector('summary')).focus();
  };
  addEventListener('staymatch:render', () => { if (cities.open) drawCities(); });

  // R6-325: kommt das Netz nach „Du bist offline“ zurück, die Suche anbieten (nicht ungefragt Daten an OpenStreetMap senden)
  addEventListener('online', () => {
    const offline = t('Fehler: {msg}', { msg: t('Du bist offline. Internet prüfen und nochmal versuchen.') });
    if ($('retry').hidden || $('status').textContent !== offline) return;
    $('status').textContent = t('Du bist wieder online. Mit „Nochmal versuchen“ startest du die Suche.');
  });

  addEventListener('staymatch:render', () => { try { render(); } catch (e) { console.debug(e); } });
})();
