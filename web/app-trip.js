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
    <details id="tripEvents"><summary>${t('Events im Zeitraum')}</summary><div class="body"></div></details>
    <details id="tripPlaces"><summary>${t('Orte für die Gruppe')}</summary><div class="body">
      <label>${t('Rund um')} <select id="tripArea"></select></label>
      <p id="tripKinds"></p><p class="hint" id="tripMsg" role="status"></p><ul class="xlist" id="tripList"></ul><p class="hint" id="tripMore"></p></div></details>
    <details id="tripNight"><summary>${t('Nachts heim')}</summary><div class="body">
      <label>${t('Von wo')} <select id="tripNightArea"></select></label> <button type="button" class="link" id="tripNightGo">${t('🌙 Nachtlinien prüfen')}</button>
      <div id="tripNightOut" role="status"></div></div></details>`;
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

  // ---------- Orte für die Gruppe (270–275): eigene Overpass-Abfrage erst auf Knopfdruck, wie die Hotels-Schicht ----------
  // r = Umkreis in Metern, q = OSM-Filter, more = zusätzliche Websuche für das, was OpenStreetMap nicht kennt
  const KINDS = {
    happy: { label: t('🍹 Happy Hour'), r: 1500, q: ['["happy_hours"]'], note: t('Nur Lokale, die in OpenStreetMap eine Happy Hour eingetragen haben. Viele fehlen.') },
    fun: { label: t('🎤 Karaoke, Escape, Bowling'), r: 3000, q: ['["amenity"="karaoke_box"]', '["karaoke"="yes"]', '["leisure"~"^(escape_game|bowling_alley)$"]'], note: t('Für größere Gruppen vorher reservieren.') },
    spa: { label: t('💆 Wellness und Spa'), r: 5000, q: ['["leisure"~"^(spa|sauna)$"]', '["amenity"="public_bath"]'], note: t('Gruppentarife stehen nicht in OpenStreetMap: beim Anbieter danach fragen.') },
    stadium: { label: t('🏟️ Stadien'), r: 10000, q: ['["leisure"="stadium"]'], note: t('Ob es Führungen gibt, steht auf der Website des Stadions.'), more: t('Stadiontour') },
    food: { label: t('🧑‍🍳 Food-Touren und Kochkurse'), r: 5000, q: ['["amenity"="cooking_school"]'], note: t('Food-Touren haben in OpenStreetMap meist keinen Ort, dafür gibt es die Suche:'), more: t('Food-Tour und Kochkurs') },
    boat: { label: t('⛵ Boote und Wassersport'), r: 10000, q: ['["amenity"~"^(boat_rental|dive_centre)$"]', '["leisure"="marina"]', '["shop"="water_sports"]', '["club"~"^(sailing|surfing)$"]'], note: t('An Küste, Fluss oder See; Saison und Wetter beachten.'), more: t('Bootstour') },
  };
  async function overpass(q) {
    let err;
    for (const url of window.StayMatchCore.OVERPASS_SERVERS) {
      const ctrl = new AbortController(), timer = setTimeout(() => ctrl.abort(), 30000);
      try {
        const r = await fetch(url, { method: 'POST', body: 'data=' + encodeURIComponent(q), headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, signal: ctrl.signal });
        if (!r.ok) throw new Error(String(r.status));
        const j = await r.json();
        if (j.remark && !(j.elements || []).length) throw new Error(j.remark); // Zeitlimit auf dem Server: 200 mit leerer Liste
        return j.elements || [];
      } catch (e) { err = e; } finally { clearTimeout(timer); }
    }
    throw err;
  }
  const area = () => A.view()?.ranked[+$('tripArea').value || 0];
  const cache = new Map();
  let map = null, layer = null, run = 0;
  addEventListener('staymatch:map', e => { map = e.detail; });
  function clear() {
    run++;
    if (layer) layer.remove(); layer = null;
    $('tripList').innerHTML = $('tripMsg').textContent = $('tripMore').textContent = '';
    for (const b of $('tripKinds').children) b.setAttribute('aria-pressed', 'false');
  }
  const site = x => { const u = x.website || x['contact:website'] || ''; return /^https?:\/\//i.test(u) ? u : ''; };
  function draw(kind, a, list) {
    const k = KINDS[kind], n = list.length;
    const km = (k.r / 1000).toLocaleString(window.StayMatchI18n.locale()), at = { n, km, area: a.name };
    $('tripMsg').textContent = n === 1 ? t('1 Ort im Umkreis von {km} km um {area} (laut OpenStreetMap).', at)
      : n ? t('{n} Orte im Umkreis von {km} km um {area} (laut OpenStreetMap).', at)
        : t('OpenStreetMap nennt im Umkreis von {km} km um {area} nichts dazu.', at);
    const web = t('Website'), osm = t('Karte'), hh = t('Happy Hour'), open = t('Geöffnet');
    $('tripList').innerHTML = list.slice(0, 15).map(x => {
      const info = [x.tags.happy_hours && `${hh}: ${x.tags.happy_hours}`, x.tags.opening_hours && `${open}: ${x.tags.opening_hours}`].filter(Boolean).join(' · ');
      const url = site(x.tags);
      return `<li><b>${esc(x.name)}</b> · ${Math.round(x.m / 10) * 10} m${info ? `<br><span class="muted">${esc(info)}</span>` : ''}<br>`
        + (url ? `<a href="${esc(url)}" target="_blank" rel="noopener">${web} ↗</a> ` : '')
        + `<a href="https://www.openstreetmap.org/?mlat=${x.lat}&mlon=${x.lon}#map=18/${x.lat}/${x.lon}" target="_blank" rel="noopener">${osm} ↗</a></li>`;
    }).join('');
    $('tripMore').innerHTML = [k.note && esc(k.note), k.more && webSearch(`${k.more} ${A.data().geo.name}`, k.more)].filter(Boolean).join(' ');
    if (map && window.L) layer = window.L.layerGroup(list.slice(0, 15).map(x => window.L.circleMarker([x.lat, x.lon], { radius: 7, weight: 2, color: '#b0006d', fillOpacity: 0.6 }).bindTooltip(esc(x.name)))).addTo(map);
  }
  async function find(kind) {
    const a = area(); if (!a) return;
    clear();
    const k = KINDS[kind], mine = run, key = `${kind}:${a.lat},${a.lon}`;
    $('tripKinds').querySelector(`[data-kind="${kind}"]`).setAttribute('aria-pressed', 'true');
    let list = cache.get(key);
    if (!list) {
      $('tripMsg').textContent = t('Orte werden aus OpenStreetMap geladen …');
      const around = `(around:${k.r},${a.lat.toFixed(5)},${a.lon.toFixed(5)})`;
      try {
        const found = await overpass(`[out:json][timeout:25];(${k.q.map(f => `nwr${f}${around};`).join('')});out center 200;`);
        list = found.map(e => ({ lat: e.lat ?? e.center?.lat, lon: e.lon ?? e.center?.lon, tags: e.tags || {}, name: e.tags?.name }))
          .filter(x => x.name && Number.isFinite(x.lat) && Number.isFinite(x.lon))
          .map(x => ({ ...x, m: SM.distM(a, x) })).sort((x, y) => x.m - y.m);
        cache.set(key, list);
      } catch (e) {
        if (mine !== run) return;
        console.debug(e); $('tripMsg').textContent = t('Die Orte konnten nicht geladen werden. Der Knopf versucht es erneut.'); return;
      }
      if (mine !== run) return; // inzwischen andere Auswahl
    }
    draw(kind, a, list);
  }
  $('tripKinds').innerHTML = Object.entries(KINDS).map(([id, k]) => `<button type="button" class="link" data-kind="${id}" aria-pressed="false">${k.label}</button> `).join('');
  $('tripKinds').onclick = e => { const b = e.target.closest('button[data-kind]'); if (b) find(b.dataset.kind); };
  $('tripArea').onchange = clear;
  function areas(v) {
    const sel = $('tripArea'), html = v.ranked.map((a, i) => `<option value="${i}">${esc(a.name)}</option>`).join('');
    if (sel.dataset.sig === html) return;
    sel.innerHTML = $('tripNightArea').innerHTML = html; sel.dataset.sig = html;
    clear(); nightClear(); // andere Viertel: alte Treffer gehören nicht mehr dazu
  }

  // ---------- Nachtverkehr (276): Linien an den Haltestellen rund um ein Viertel; „Nacht“ steht in OSM nur an Nummer, Name oder by_night ----------
  const NIGHT_WORDS = /(^|[^\p{L}])(nachtbus|nachtlinie|nachttram|night ?bus|nitbus|noctilien|noct[uú]rn[oa]|notturn[oa]|éjszakai|noční|nocn[ay])($|[^\p{L}])/iu;
  // Städte, in denen Nachtlinien am Zahlenkreis zu erkennen sind statt am „N“
  const NIGHT_REF = { prag: /^9\d\d?$/, praha: /^9\d\d?$/, prague: /^9\d\d?$/, budapest: /^9\d\d[A-Z]?$/i, lissabon: /^2\d\d$/, lisboa: /^2\d\d$/, lisbon: /^2\d\d$/ };
  const isNight = (tags, city) => {
    const ref = tags.ref || '', own = SM.cityKeys(city).map(k => Object.hasOwn(NIGHT_REF, k) && NIGHT_REF[k]).find(Boolean);
    return tags.by_night === 'yes' || tags.night === 'yes' || /^(S?N ?\d|nM[A-C]$)/i.test(ref) || !!(own && own.test(ref))
      || NIGHT_WORDS.test(`${tags.name || ''} ${tags.network || ''}`);
  };
  let nightRun = 0;
  const nightClear = () => { nightRun++; $('tripNightOut').innerHTML = ''; };
  async function night() {
    const v = A.view(), a = v?.ranked[+$('tripNightArea').value || 0]; if (!a) return;
    nightClear();
    const mine = nightRun, city = A.data().geo.name, out = $('tripNightOut');
    out.textContent = t('Orte werden aus OpenStreetMap geladen …');
    const at = `(around:700,${a.lat.toFixed(5)},${a.lon.toFixed(5)})`;
    let routes;
    try {
      routes = await overpass(`[out:json][timeout:25];(node["public_transport"~"^(platform|stop_position)$"]${at};node["highway"="bus_stop"]${at};node["railway"="tram_stop"]${at};)->.s;rel(bn.s)["type"="route"]["route"~"^(bus|tram|trolleybus|subway|light_rail|train)$"];out tags 400;`);
    } catch (e) {
      console.debug(e);
      if (mine === nightRun) out.textContent = t('Die Orte konnten nicht geladen werden. Der Knopf versucht es erneut.');
      return;
    }
    if (mine !== nightRun) return;
    const all = routes.map(r => r.tags || {}).filter(x => x.ref || x.name);
    const lines = [...new Set(all.filter(x => isNight(x, city)).map(x => x.ref || x.name))].sort((x, y) => x.localeCompare(y, undefined, { numeric: true }));
    const party = v.ppl.filter(p => [p.type, p.type2].some(k => k === 'party' || k === 'nightowl')).map(p => p.name).join(', ');
    const who = party && t('Wichtig für {names}.', { names: party });
    const found = lines.length ? t('Nachtlinien im Umkreis von 700 m um {area}: {lines}.', { area: a.name, lines: lines.join(', ') })
      : all.length ? t('Rund um {area} ist in OpenStreetMap keine Nachtlinie zu erkennen (nur Tageslinien).', { area: a.name })
        : t('OpenStreetMap nennt rund um {area} keine Linien.', { area: a.name });
    const note = t('Ob und wie oft die Linie bis zur Unterkunft fährt, steht nicht in den Daten. Nachtbetrieb der U-Bahn (oft nur am Wochenende) fehlt meist. Vorher beim Verkehrsbetrieb prüfen.');
    const q = t('Nachtverkehr');
    out.innerHTML = `<p>${lines.length ? '🌙' : '⚠️'} ${esc(found)} ${esc(who || '')}</p><p class="hint">${note} ${webSearch(`${q} ${city}`, q)}</p>`;
  }
  $('tripNightGo').onclick = night;
  $('tripNightArea').onchange = nightClear;

  // ---------- Anzeige ----------
  let city = '';
  function render() {
    const v = A.view(), d = A.data();
    box.hidden = !(v && d && v.ranked.length && $('results').children.length);
    if (box.hidden) return;
    if (d.geo.name !== city) { city = d.geo.name; picked = ''; } // neue Stadt: Land neu erkennen
    drawCountry();
    events();
    areas(v);
  }
  addEventListener('staymatch:render', () => { try { render(); } catch (e) { console.debug(e); } });
})();
