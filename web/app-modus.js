// StayMatch Viertel-Finder: Reisemodus (IDEEN 500–505). Zählt zu den besten Vierteln die Orte, die für die Reiseart zählen.
// Eigene Abfrage bei Overpass erst auf Knopfdruck: die Wertung und die Städtedaten bleiben unverändert.
(function () {
  const SM = window.StayMatch, C = window.StayMatchCore, A = window.SMApp;
  if (!SM || !C || !A || !document.getElementById('results')) return;
  const { t } = window.StayMatchI18n;
  const $ = id => document.getElementById(id), esc = SM.escapeHtml;
  const TOP = 5, NAMES = 3;

  // Eine Zeile je Art: q = Overpass-Filter, is = dieselbe Regel für die Antwort
  const kind = (label, q, is) => ({ label, q, is });
  const has = (tags, k, ...values) => values.includes(tags[k]);
  const stepFreeStation = kind(t('Stufenfreie Stationen'), ['["railway"~"^(station|halt|tram_stop|subway_entrance)$"]["wheelchair"="yes"]'],
    x => has(x, 'railway', 'station', 'halt', 'tram_stop', 'subway_entrance') && x.wheelchair === 'yes');
  const stairs = kind(t('Treppen auf Fußwegen'), ['["highway"="steps"]'], x => x.highway === 'steps');
  const MODES = {
    access: {
      label: t('♿ Barrierefrei'), wish: 'stairs', wishLabel: t('Wunsch „Wenig Treppen“ setzen (das Plugin warnt dann bei Treppen)'),
      kinds: [stepFreeStation,
        kind(t('Aufzüge'), ['["highway"="elevator"]'], x => x.highway === 'elevator'),
        kind(t('Lokale mit Rollstuhlzugang'), ['["amenity"~"^(restaurant|cafe|bar|pub)$"]["wheelchair"="yes"]'], x => has(x, 'amenity', 'restaurant', 'cafe', 'bar', 'pub') && x.wheelchair === 'yes'),
        kind(t('Rollstuhl-WCs'), ['["amenity"="toilets"]["wheelchair"="yes"]'], x => x.amenity === 'toilets' && x.wheelchair === 'yes'),
        stairs],
    },
    nomad: {
      label: t('💻 Digital Nomad'), wish: 'wifi', wishLabel: t('Wunsch „Gutes WLAN“ setzen (das Plugin warnt dann bei schlechtem WLAN)'),
      kinds: [
        kind(t('Coworking'), ['["amenity"="coworking_space"]', '["office"="coworking"]'], x => x.amenity === 'coworking_space' || x.office === 'coworking'),
        kind(t('Cafés mit WLAN'), ['["amenity"="cafe"]["internet_access"~"^(wlan|yes)$"]'], x => x.amenity === 'cafe' && has(x, 'internet_access', 'wlan', 'yes')),
        kind(t('Bibliotheken'), ['["amenity"="library"]'], x => x.amenity === 'library'),
        kind(t('Supermärkte (für lange Aufenthalte)'), ['["shop"="supermarket"]'], x => x.shop === 'supermarket'),
        kind(t('Waschsalons (für lange Aufenthalte)'), ['["shop"="laundry"]'], x => x.shop === 'laundry')],
    },
    kids: {
      label: t('🧒 Mit Kindern'), wish: 'quiet', wishLabel: t('Wunsch „Ruhig“ setzen (das Plugin warnt dann bei Lärm)'),
      kinds: [
        kind(t('Spielplätze'), ['["leisure"="playground"]'], x => x.leisure === 'playground'),
        kind(t('Wickelmöglichkeiten'), ['["changing_table"="yes"]'], x => x.changing_table === 'yes'),
        stepFreeStation, stairs,
        kind(t('Bars und Clubs (abends oft laut)'), ['["amenity"~"^(bar|pub|nightclub)$"]'], x => has(x, 'amenity', 'bar', 'pub', 'nightclub'))],
    },
    pets: {
      label: t('🐕 Mit Hund'),
      kinds: [
        kind(t('Hundewiesen und -parks'), ['["leisure"="dog_park"]'], x => x.leisure === 'dog_park'),
        kind(t('Tierärzte'), ['["amenity"="veterinary"]'], x => x.amenity === 'veterinary'),
        kind(t('Orte, die Hunde erlauben'), ['["dog"~"^(yes|leashed)$"]'], x => has(x, 'dog', 'yes', 'leashed')),
        kind(t('Tierbedarf'), ['["shop"="pet"]'], x => x.shop === 'pet')],
    },
  };

  const box = document.createElement('div');
  box.id = 'modus'; box.className = 'xbox'; box.hidden = true;
  const title = t('Reisemodus'), pick = t('keiner'), load = t('Orte zu den besten Vierteln laden');
  const hint = t('Fragt OpenStreetMap nach den Orten rund um die ersten Viertel; dabei gehen deren Koordinaten dorthin. Die Rangfolge ändert sich nicht. Gezählt wird nur, was dort eingetragen ist: 0 heißt nicht „gibt es nicht“.');
  box.innerHTML = `<div class="tools"><label for="modeSel">${title}</label> <select id="modeSel"><option value="">${pick}</option>${Object.entries(MODES).map(([k, m]) => `<option value="${k}">${esc(m.label)}</option>`).join('')}</select>`
    + ` <button type="button" class="link" id="modeGo" hidden>${load}</button></div><div id="modeBody" hidden><p class="hint">${hint}</p><p id="modeWish" hidden></p><p id="modeMsg" role="status"></p><ul class="xlist" id="modeOut"></ul></div>`;
  $('whatif').before(box);
  const sel = $('modeSel'), go = $('modeGo'), out = $('modeOut'), msg = $('modeMsg'), wishLine = $('modeWish');
  let ctrl = null, shown = '';

  const top = () => A.view()?.ranked?.slice(0, TOP) || [];
  const signature = () => `${A.view()?.r}|${top().map(a => `${a.lat},${a.lon}`).join(';')}`;
  function reset() { ctrl?.abort(); ctrl = null; go.disabled = false; out.textContent = msg.textContent = ''; }

  function drawWish() {
    const m = MODES[sel.value], input = m?.wish && document.querySelector(`#wishes input[value="${m.wish}"], input[type=checkbox][value="${m.wish}"]`);
    wishLine.hidden = !input || input.checked;
    if (wishLine.hidden) { wishLine.textContent = ''; return; }
    const set = document.createElement('button'); set.type = 'button'; set.className = 'link';
    set.textContent = m.wishLabel;
    set.onclick = () => { A.setWishes([...A.wishes(), m.wish]); drawWish(); };
    wishLine.replaceChildren(set);
  }
  sel.onchange = () => { reset(); go.hidden = $('modeBody').hidden = !sel.value; drawWish(); };

  const query = (mode, areas, r) => `[out:json][timeout:40];(${areas.map(a => mode.kinds.map(k => k.q.map(f => `nwr(around:${r},${+a.lat},${+a.lon})${f};`).join('')).join('')).join('')});out center tags;`;
  async function fetchPlaces(q, signal) {
    for (const url of C.OVERPASS_SERVERS) {
      try {
        const res = await window.fetch(url, { method: 'POST', body: 'data=' + encodeURIComponent(q), signal });
        if (res.ok) return (await res.json()).elements.map(e => ({ lat: e.lat ?? e.center?.lat, lon: e.lon ?? e.center?.lon, tags: e.tags || {} })).filter(p => p.lat != null);
      } catch (e) { if (signal.aborted) throw e; }
    }
    throw new Error('overpass');
  }
  function row(a, i, mode, places, r) {
    const near = places.filter(p => SM.distM(a, p) <= r);
    const lines = mode.kinds.map(k => {
      const found = near.filter(p => k.is(p.tags));
      const names = [...new Set(found.map(p => p.tags.name).filter(Boolean))].slice(0, NAMES);
      const list = names.map(esc).join(', ');
      return `<div>${esc(k.label)}: <b>${found.length}</b>${list ? ` <span class="muted">(${list})</span>` : ''}</div>`;
    });
    return `<li><b>${i + 1}. ${esc(a.name)}</b>${lines.join('')}</li>`;
  }
  go.onclick = async () => {
    const mode = MODES[sel.value], areas = top(), r = A.view()?.r;
    if (!mode || !areas.length) return;
    reset();
    const own = ctrl = new AbortController(), timer = setTimeout(() => own.abort(), 60000);
    go.disabled = true; msg.textContent = t('Lädt …');
    try {
      const places = await fetchPlaces(query(mode, areas, r), own.signal);
      if (ctrl !== own) return;
      msg.textContent = t('Im Umkreis von {m} m, in der Reihenfolge eurer Ergebnisse:', { m: r });
      out.innerHTML = areas.map((a, i) => row(a, i, mode, places, r)).join('');
    } catch {
      if (ctrl === own) msg.textContent = t('Die Orte konnten nicht geladen werden. Bitte gleich nochmal versuchen.');
    } finally {
      clearTimeout(timer);
      if (ctrl === own) go.disabled = false;
    }
  };

  addEventListener('staymatch:render', () => {
    box.hidden = !top().length || !$('results').children.length;
    const now = signature();
    if (now !== shown) { shown = now; reset(); }
    drawWish();
  });
  window.StayMatchModes = MODES;
})();
