// StayMatch – Viertel-Quartett: jedes Viertel der vorab geladenen Städte als Spielkarte mit Werten (quartett.html).
// Liest nur /data/ (gleiche Herkunft); die Sammlung liegt in localStorage, geteilt wird nur, welche Karten (Stadt und Viertelname) es sind.
(function (root) {
  if (!root.StayMatch && typeof require === 'function') require('./scoring.js');
  const SM = root.StayMatch;
  const STATS = [['party', '🍸', 'Party'], ['chill', '🌿', 'Chill'], ['sights', '🏛️', 'Sightseeing'], ['food', '🍝', 'Essen'], ['transit', '🚇', 'ÖPNV'], ['quiet', '🤫', 'Ruhe']];
  const NAMES = { brussel: 'Brüssel', zurich: 'Zürich' };
  const cityName = id => (Object.hasOwn(NAMES, id) ? NAMES[id] : id.charAt(0).toUpperCase() + id.slice(1));
  const KEY = 'sm_quartett', MAX_OWN = 200, MAX_LINK = 40, PAGE = 24, MIN_PLACES = 30, MAX_CENTRE = 6000;

  // Vorab-Datei → Karten. Zu dünne oder weit außen liegende Viertel fehlen (wie beim Städtevergleich).
  function cardsOf(data, id) {
    const m = SM.fromFile(data), { areas, pois } = SM.buildData(m.rows);
    SM.scoreAreas(areas, pois, 800); SM.annotateCentre(areas, m.geo); SM.annotateSea(areas, pois);
    const seen = new Set();
    return areas.filter(a => a.centerDist <= MAX_CENTRE && Object.values(a.counts).reduce((x, y) => x + y, 0) >= MIN_PLACES)
      .filter(a => !seen.has(a.name) && seen.add(a.name))
      .map(a => ({ city: id, name: a.name, v: Object.fromEntries(STATS.map(([k]) => [k, Math.round(k === 'quiet' ? SM.quietScore({ norm: a.norm, centerDist: a.centerDist }) : a.norm[k] * 100)])) }));
  }
  // Liste aus Link oder Speicher: nur [Stadt, Viertelname] als Texte, ohne Doppelte, gedeckelt (nie dem Wert trauen)
  function cleanRefs(raw, max) {
    const seen = new Set();
    return (Array.isArray(raw) ? raw : []).filter(r => Array.isArray(r) && typeof r[0] === 'string' && /^[a-z-]{2,30}$/.test(r[0]) && typeof r[1] === 'string' && r[1] && r[1].length <= 100)
      .map(r => [r[0], r[1]]).filter(r => !seen.has(r.join('|')) && seen.add(r.join('|'))).slice(0, max);
  }
  const parseHash = hash => { try { return cleanRefs(JSON.parse(decodeURIComponent(/^#k=(.+)$/.exec(hash)[1])), MAX_LINK); } catch { return []; } };
  const toHash = refs => '#k=' + encodeURIComponent(JSON.stringify(cleanRefs(refs, MAX_LINK)));

  root.StayMatchQuartett = { STATS, cardsOf, cleanRefs, parseHash, toHash, cityName };
  if (typeof module !== 'undefined' && module.exports) module.exports = root.StayMatchQuartett;
  if (typeof document === 'undefined' || !document.getElementById('deckList')) return;

  const $ = id => document.getElementById(id);
  const say = s => { $('status').textContent = s; };
  const el = (tag, attrs = {}, ...kids) => { const e = document.createElement(tag); for (const [k, v] of Object.entries(attrs)) if (k.startsWith('on')) e[k] = v; else e.setAttribute(k, v); e.append(...kids.filter(x => x != null)); return e; };
  let files = {}, deck = [], shown = PAGE, linked = parseHash(location.hash);
  let own = (() => { try { return cleanRefs(JSON.parse(localStorage.getItem(KEY)), MAX_OWN); } catch { return []; } })();
  const cache = new Map(); // Stadt → Versprechen auf ihre Karten
  function loadCity(id) {
    if (!Object.hasOwn(files, id)) return Promise.resolve([]);
    if (!cache.has(id)) cache.set(id, fetch('/data/' + files[id]).then(r => { if (!r.ok) throw new Error(r.status); return r.json(); }).then(d => cardsOf(d, id))
      .catch(() => { cache.delete(id); say(`Die Daten für ${cityName(id)} ließen sich nicht laden.`); return []; }));
    return cache.get(id);
  }
  const find = async refs => (await Promise.all(refs.map(async ([c, n]) => (await loadCity(c)).find(x => x.name === n)))).filter(Boolean);
  const has = c => own.some(([id, n]) => id === c.city && n === c.name);
  function store() { try { localStorage.setItem(KEY, JSON.stringify(own)); } catch { say('Speichern geht in diesem Browser nicht; die Sammlung gilt nur bis zum Schließen.'); } }
  function toggle(c) {
    if (has(c)) own = own.filter(([id, n]) => !(id === c.city && n === c.name));
    else if (own.length >= MAX_OWN) return say(`Mehr als ${MAX_OWN} Karten passen nicht in die Sammlung.`);
    else own.push([c.city, c.name]);
    store(); render();
  }

  // Karte als Bild (750 × 1050, Spielkartenformat); der OSM-Hinweis gehört zu den Daten (ODbL)
  function draw(c) {
    const cv = document.createElement('canvas'), g = cv.getContext && cv.getContext('2d');
    if (!g) return null;
    const W = 750, H = 1050, P = 56, font = (w, s) => `${w} ${s}px system-ui, -apple-system, "Segoe UI", sans-serif`;
    cv.width = W; cv.height = H;
    g.fillStyle = '#5b47d6'; g.fillRect(0, 0, W, H);
    g.fillStyle = '#ffffff'; g.fillRect(20, 20, W - 40, H - 40);
    const text = (s, x, y, w, size, color, align = 'left', max = W - 2 * P) => { g.font = font(w, size); g.fillStyle = color; g.textAlign = align; g.fillText(s, x, y, max); };
    text(c.name, P, 130, 700, 60, '#141416');
    text(cityName(c.city), P, 185, 400, 34, '#55555e');
    STATS.forEach(([k, icon, label], i) => {
      const y = 290 + i * 108;
      text(`${icon} ${label}`, P, y, 600, 38, '#141416');
      text(String(c.v[k]), W - P, y, 700, 44, '#141416', 'right');
      g.fillStyle = '#e6e3dd'; g.fillRect(P, y + 20, W - 2 * P, 14);
      g.fillStyle = '#5b47d6'; g.fillRect(P, y + 20, (W - 2 * P) * c.v[k] / 100, 14);
    });
    text('Werte 0–100 innerhalb der Stadt · StayMatch', P, H - 100, 400, 24, '#55555e');
    text('© OpenStreetMap-Mitwirkende (ODbL)', P, H - 62, 400, 24, '#55555e');
    return cv;
  }
  const save = f => { const a = el('a', { href: URL.createObjectURL(f), download: f.name }); a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000); };
  function shareImage(c) {
    const cv = draw(c);
    if (!cv) return say('Das Bild konnte nicht erzeugt werden.');
    cv.toBlob(async b => {
      if (!b) return say('Das Bild konnte nicht erzeugt werden.');
      const f = new File([b], `viertel-${c.city}-${c.name.replace(/[^\p{L}\p{N}]+/gu, '-')}.png`, { type: 'image/png' });
      let can = false; try { can = !!navigator.canShare?.({ files: [f] }); } catch {}
      if (can) { try { await navigator.share({ files: [f] }); return; } catch (e) { if (e?.name === 'AbortError') return; } }
      save(f); say('Bild gespeichert.');
    }, 'image/png');
  }
  function card(c) {
    return el('li', {}, el('h3', {}, c.name), el('div', { class: 'city' }, cityName(c.city)),
      el('dl', {}, ...STATS.flatMap(([k, icon, label]) => [el('dt', {}, `${icon} ${label}`), el('dd', {}, String(c.v[k]))])),
      el('div', { class: 'acts' },
        el('button', { type: 'button', 'data-collect': `${c.city}|${c.name}`, 'aria-pressed': String(has(c)), 'aria-label': `Sammeln: ${c.name}`, onclick: () => toggle(c) }, has(c) ? '★ Gesammelt' : '☆ Sammeln'),
        el('button', { type: 'button', 'aria-label': `Als Bild teilen: ${c.name}`, onclick: () => shareImage(c) }, 'Als Bild teilen')));
  }
  // Fokus bleibt nach dem Neuaufbau auf demselben Knopf
  function fill(list, cards) {
    const at = list.contains(document.activeElement) ? document.activeElement.getAttribute('data-collect') : null;
    list.replaceChildren(...cards.map(card));
    if (at) [...list.querySelectorAll('[data-collect]')].find(b => b.getAttribute('data-collect') === at)?.focus();
  }
  let run = 0;
  async function render() {
    const me = ++run;
    $('count').textContent = own.length;
    $('mineEmpty').hidden = own.length > 0; $('shareAll').hidden = !own.length;
    const k = $('sort').value;
    fill($('deckList'), [...deck].sort((a, b) => b.v[k] - a.v[k] || a.name.localeCompare(b.name)).slice(0, shown));
    $('more').hidden = deck.length <= shown;
    const [mine, theirs] = await Promise.all([find(own), find(linked)]);
    if (me !== run) return;
    fill($('mineList'), mine);
    $('shared').hidden = !theirs.length;
    fill($('sharedList'), theirs);
  }

  async function init() {
    $('sort').replaceChildren(...STATS.map(([k, , label]) => el('option', { value: k }, label)));
    try {
      const r = await fetch('/data/index.json'); if (!r.ok) throw new Error(r.status);
      for (const f of Object.values(await r.json())) { const m = typeof f === 'string' && /^([a-z-]+)\.json(\?v=\w+)?$/.exec(f); if (m) files[m[1]] = f; }
    } catch { say('Die Städteliste ließ sich nicht laden. Lade die Seite neu.'); return; }
    $('city').append(...Object.keys(files).sort((a, b) => cityName(a).localeCompare(cityName(b))).map(id => el('option', { value: id }, cityName(id))));
    $('city').onchange = async () => {
      const id = $('city').value;
      say(id ? 'Lade Karten …' : '');
      const cards = id ? await loadCity(id) : [];
      if ($('city').value !== id) return;
      deck = cards; shown = PAGE;
      if (cards.length) say(`${cards.length} Karten für ${cityName(id)}.`);
      render();
    };
    $('sort').onchange = render;
    $('more').onclick = () => { shown += PAGE; render(); };
    $('takeAll').onclick = () => { own = cleanRefs([...own, ...linked], MAX_OWN); store(); render(); say('In deine Sammlung übernommen.'); };
    $('shareAll').onclick = async () => {
      const url = location.origin + location.pathname + toHash(own);
      const cut = own.length > MAX_LINK ? ` Der Link fasst die ersten ${MAX_LINK} Karten.` : '';
      if (navigator.share) { try { await navigator.share({ url, title: 'Mein Viertel-Quartett' }); return; } catch (e) { if (e?.name === 'AbortError') return; } }
      try { await navigator.clipboard.writeText(url); say('Link kopiert.' + cut); } catch { say('Link: ' + url + cut); }
    };
    root.addEventListener('hashchange', () => { linked = parseHash(location.hash); render(); });
    render();
  }
  init();
})(typeof window !== 'undefined' ? window : globalThis);
