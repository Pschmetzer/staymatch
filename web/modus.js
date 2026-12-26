// StayMatch Viertel-Finder: Reisemodus „Barrierefrei“. Die Angaben (wheelchair=*) stehen nicht in den
// Vorab-Daten, darum fragt ein Klick Overpass gezielt für die besten Viertel ab. Nichts wird ohne Klick geladen.
(function (root) {
  const TOP = 5;
  const C = root.StayMatchCore || (typeof require === 'function' ? require('./core.js') : null);
  const around = (a, r) => `(around:${Math.round(r)},${(+a.lat).toFixed(5)},${(+a.lon).toFixed(5)})`;
  const MODES = {
    access: {
      wish: 'stairs',
      clauses: at => [`nwr["wheelchair"]["amenity"~"^(restaurant|cafe|bar|pharmacy|toilets)$"]${at};`, `nwr["wheelchair"]["shop"="supermarket"]${at};`, `node["wheelchair"="yes"]["railway"~"^(station|subway_entrance|tram_stop)$"]${at};`],
      // Zahlen je Viertel; Orte ohne Angabe fragt die Abfrage gar nicht erst ab (unbekannt, nicht „nein“)
      facts(els) {
        const f = { stations: 0, yes: 0, limited: 0, no: 0, toilets: 0 };
        for (const { tags: g } of els) {
          if (g.railway) f.stations++;
          else if (g.wheelchair === 'yes') { f.yes++; if (g.amenity === 'toilets') f.toilets++; }
          else if (g.wheelchair === 'limited') f.limited++;
          else if (g.wheelchair === 'no') f.no++;
        }
        return f;
      },
      better: (x, y) => (y.stations > 0) - (x.stations > 0) || y.yes - x.yes || y.toilets - x.toilets,
    },
  };
  function query(mode, areas, r) {
    return `[out:json][timeout:60];(${areas.flatMap(a => MODES[mode].clauses(around(a, r))).join('')});out tags center;`;
  }
  // Je Viertel die Treffer im Umkreis (ein Ort kann zu zwei Vierteln gehören), bestes zuerst
  function rankFacts(mode, areas, elements, r, distM) {
    const at = e => e.center || e;
    return areas.map(a => ({ area: a, facts: MODES[mode].facts(elements.filter(e => e.tags && distM(a, at(e)) <= r)) }))
      .sort((x, y) => MODES[mode].better(x.facts, y.facts));
  }
  const api = { MODES, query, rankFacts, TOP };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  const SM = root.StayMatch, A = root.SMApp, doc = root.document;
  if (!SM || !C || !A || !doc?.getElementById('compare')) return;
  const { t } = root.StayMatchI18n;
  const $ = id => doc.getElementById(id);
  const el = (tag, props) => Object.assign(doc.createElement(tag), props);
  const TEXT = {
    access: {
      label: () => t('♿ Barrierefrei planen'),
      line: f => t('♿ Stufenfreie Stationen: {s} · rollstuhlgerecht: {y}, eingeschränkt: {l}, nicht: {n} · WCs: {w}', { s: f.stations, y: f.yes, l: f.limited, n: f.no, w: f.toilets }),
      note: () => t('Angaben aus OpenStreetMap; Orte ohne Angabe zählen nicht. Frag beim Gastgeber nach Stufen, Aufzug und Türbreiten.'),
    },
  };
  const saved = A.store.get('sm_modes', []);
  const on = new Set((Array.isArray(saved) ? saved : []).filter(k => Object.hasOwn(MODES, k)));
  const results = new Map(); // Modus → { key, rows }

  const box = el('div', { id: 'modes', className: 'xbox', hidden: true });
  $('compare').before(box);
  const keyOf = v => `${v.geo.name}|${v.r}|${v.ranked.slice(0, TOP).map(a => a.name).join(',')}`;

  // Der Modus setzt den passenden Wunsch an die Unterkunft; beim Ausschalten nur, was er selbst gesetzt hat
  const added = new Set();
  function setWish(mode, want) {
    const cb = doc.querySelector(`#wishes input[value="${MODES[mode].wish}"]`);
    if (!cb || cb.checked === want || (!want && !added.has(mode))) return;
    if (want) added.add(mode); else added.delete(mode);
    cb.checked = want; cb.dispatchEvent(new Event('change', { bubbles: true }));
  }

  async function load(mode, msg) {
    const v = A.view(); if (!v) return;
    const areas = v.ranked.slice(0, TOP), key = keyOf(v);
    msg.textContent = t('Lade Angaben aus OpenStreetMap …');
    for (const server of C.OVERPASS_SERVERS) {
      try {
        const res = await fetch(server, { method: 'POST', body: new URLSearchParams({ data: query(mode, areas, v.r) }), signal: AbortSignal.timeout(40000) });
        if (!res.ok) continue;
        const json = await res.json();
        if (!Array.isArray(json.elements) || (json.remark && /error/i.test(json.remark))) continue;
        results.set(mode, { key, rows: rankFacts(mode, areas, json.elements, v.r, SM.distM) });
        render(); return;
      } catch {} // nächster Server
    }
    msg.textContent = t('Die Server sind gerade nicht erreichbar, bitte später nochmal versuchen.');
  }

  function panel(mode, v) {
    const sec = el('div', {}), msg = el('p', { className: 'hint' }); msg.setAttribute('role', 'status');
    const data = results.get(mode);
    if (data?.key === keyOf(v)) {
      const ol = el('ol', {});
      for (const x of data.rows) ol.append(el('li', { textContent: `${x.area.name}: ${TEXT[mode].line(x.facts)}` }));
      sec.append(ol, el('p', { className: 'hint', textContent: TEXT[mode].note() }));
    } else {
      const b = el('button', { type: 'button', className: 'link', textContent: t('Für die besten {n} Viertel prüfen', { n: Math.min(TOP, v.ranked.length) }) });
      b.onclick = () => { b.disabled = true; load(mode, msg).finally(() => { b.disabled = false; }); };
      sec.append(b, msg);
    }
    return sec;
  }

  function render() {
    const v = A.view(); box.hidden = !v || !v.ranked.length;
    if (box.hidden) return;
    const focused = box.contains(doc.activeElement) ? doc.activeElement.id : '';
    box.textContent = '';
    for (const mode of Object.keys(MODES)) {
      const cb = el('input', { type: 'checkbox', id: 'mode-' + mode, checked: on.has(mode) }), label = el('label', { className: 'cmp' });
      cb.onchange = () => {
        if (cb.checked) on.add(mode); else on.delete(mode);
        A.store.set('sm_modes', [...on]); render(); setWish(mode, cb.checked);
      };
      label.append(cb, ' ' + TEXT[mode].label()); box.append(label);
      if (on.has(mode)) box.append(panel(mode, v));
    }
    if (focused) $(focused)?.focus();
  }
  addEventListener('staymatch:render', render); render();
})(typeof window !== 'undefined' ? window : globalThis);
