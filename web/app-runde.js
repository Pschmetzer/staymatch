// StayMatch Viertel-Finder: die Gruppenrunde (IDEEN 791, 792, 805, 806, 808). Eigenes Modul, weil app.js an der Größengrenze liegt.
// Zugriff auf den App-Zustand nur über window.SMApp. Kein Netz (außer dem Klick auf einen Link), alles bleibt im Browser.
(function (root) {
  const t = (k, v) => root.StayMatchI18n.t(k, v);
  const api = {};
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  const doc = root.document, SM = root.StayMatch, A = root.SMApp;
  if (!doc || !SM || !A || !doc.getElementById('results')) return;
  const $ = id => doc.getElementById(id);
  // Elemente ohne innerHTML: /app läuft mit Trusted Types
  const h = (tag, attrs = {}, ...kids) => {
    const el = doc.createElement(tag);
    for (const [k, v] of Object.entries(attrs)) if (k.startsWith('on')) el[k] = v; else if (v === true) el.setAttribute(k, ''); else if (v !== false && v != null) el.setAttribute(k, v);
    el.append(...kids.filter(x => x != null && x !== false));
    return el;
  };
  const box = h('details', { id: 'runde', class: 'xbox' }, h('summary', {}, t('🤝 Gruppenrunde')));
  // Eigene Rasterzelle unter den Ergebnissen: innerhalb der Ergebnisspalte läge die klebende Karte darüber
  doc.querySelector('.mgrid').append(h('div', { id: 'gruppen' }, box));
  const section = (id, title) => { const el = h('div', { id }); box.append(h('h3', {}, title), el); return el; };
  const dict = v => v && typeof v === 'object' && !Array.isArray(v) ? v : {};
  const cityKey = () => A.data()?.q;
  const renders = [];
  const render = () => { for (const fn of renders) try { fn(); } catch (e) { console.debug(e); } };
  root.addEventListener('staymatch:render', render);
  root.SMRunde = { api, h, $, t, box, section, dict, cityKey, onRender: fn => { renders.push(fn); fn(); } };
})(typeof window !== 'undefined' ? window : globalThis);

// ---------- Joker (IDEEN 791): jede Person darf genau ein Viertel einmal streichen ----------
// Gestrichen heißt: ausgeblendet (sm_hidden, dieselbe Liste wie „Nicht interessiert“). sm_joker merkt sich je Stadt, wer was gestrichen hat.
(function (root) {
  const R = root.SMRunde; if (!R) return;
  const { api, h, t, dict, cityKey } = R, A = root.SMApp, SM = root.StayMatch;
  const MAX = 30;
  const all = () => dict(A.store.get('sm_joker', {}));
  const used = () => dict(all()[cityKey()]);
  const put = next => A.store.set('sm_joker', Object.fromEntries([...Object.entries(all()).filter(([q]) => q !== cityKey()), [cityKey(), next]].slice(-20)));
  // Darf diese Person noch? Einmal je Name, und zusammen nie mehr Joker als Personen (sonst gäbe Umbenennen einen neuen).
  api.canJoker = (done, name, count) => !Object.hasOwn(done, name) && Object.keys(done).length < count;
  // Kurzform für den Teilen-Link: Platz der Person statt Name (gilt auch für „ohne Namen“)
  api.packJokers = (done, names) => names.map((n, i) => Object.hasOwn(done, n) ? [i, done[n]] : null).filter(Boolean);
  api.unpackJokers = (list, names) => Object.fromEntries((Array.isArray(list) ? list.slice(0, MAX) : [])
    .filter(e => Array.isArray(e) && Number.isInteger(e[0]) && typeof names[e[0]] === 'string' && typeof e[1] === 'string' && e[1].length <= 200)
    .map(([i, k]) => [names[i], k]));

  // Gestrichene Viertel ausblenden; true, wenn sich etwas geändert hat
  function hide() {
    const hidden = dict(A.store.get('sm_hidden', {})), q = cityKey();
    const set = new Set(Array.isArray(hidden[q]) ? hidden[q] : []), before = set.size;
    for (const k of Object.values(used())) set.add(k);
    if (set.size === before) return false;
    hidden[q] = [...set].slice(-200); A.store.set('sm_hidden', hidden);
    return true;
  }
  function strike(name, area) {
    if (!api.canJoker(used(), name, A.people().length)) return;
    if (!root.confirm(t('{name} streicht {area} mit dem Joker. Das geht nur einmal. Streichen?', { name, area: area.name }))) return;
    put({ ...used(), [name]: A.areaKey(area) });
    hide(); A.rescore(); draw();
  }
  const out = R.section('jokerBox', t('🃏 Joker: jede Person streicht genau ein Viertel'));
  function draw() {
    const v = A.view(), d = A.data(), people = A.people();
    if (!v?.ranked?.length || people.length < 2) return out.replaceChildren(h('p', { class: 'hint' }, t('Ab zwei Personen und mit Ergebnissen.')));
    const done = used(), byKey = new Map(d.areas.map(a => [A.areaKey(a), a.name]));
    out.replaceChildren(...people.map((p, i) => {
      if (!api.canJoker(done, p.name, people.length)) return h('p', {}, Object.hasOwn(done, p.name) && byKey.has(done[p.name])
        ? t('{name}: Joker gespielt, {area} ist gestrichen.', { name: p.name, area: byKey.get(done[p.name]) }) : t('{name}: Joker verbraucht.', { name: p.name }));
      const sel = h('select', { id: 'joker' + i, 'aria-label': t('Viertel für den Joker von {name}', { name: p.name }) }, ...v.ranked.map((a, n) => h('option', { value: n }, a.name)));
      return h('p', {}, p.name + ' ', sel, ' ', h('button', { type: 'button', class: 'link', 'data-joker': i, onclick: () => strike(p.name, v.ranked[+sel.value]) }, t('Streichen')));
    }));
  }
  R.onRender(() => {
    if (cityKey() && A.view() && hide()) A.rescore(); // „wieder anzeigen“ hebt einen Joker nicht auf
    draw();
  });
  R.joker = { used, put, pack: () => api.packJokers(used(), A.people().map(p => p.name)) };
})(typeof window !== 'undefined' ? window : globalThis);

// ---------- Frist im Link (IDEEN 792): „Bitte bis Freitag eintragen“ mit Countdown; der Link trägt auch die Joker ----------
(function (root) {
  const R = root.SMRunde; if (!R) return;
  const { api, h, t, $, dict, cityKey } = R, A = root.SMApp, SM = root.StayMatch;
  const DAY = 864e5, isDay = s => /^\d{4}-\d{2}-\d{2}$/.test(s || '') && !Number.isNaN(Date.parse(s + 'T00:00:00Z'));
  const today = (now = new Date()) => `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  api.daysLeft = (date, from = today()) => (Date.parse(date + 'T00:00:00Z') - Date.parse(from + 'T00:00:00Z')) / DAY;
  // Anhang am Teilen-Link: &f=Frist, &j=Joker. scoring.js liest den Link nur bis zum ersten „&“.
  api.linkExtra = (date, jokers) => (isDay(date) ? '&f=' + date : '') + (jokers.length ? '&j=' + encodeURIComponent(JSON.stringify(jokers)) : '');
  api.readExtra = hash => {
    const get = k => new RegExp(`&${k}=([^&]*)`).exec(String(hash))?.[1];
    let jokers = [];
    try { jokers = JSON.parse(decodeURIComponent(get('j') || '[]')); } catch {}
    const f = get('f');
    return { date: isDay(f) && Math.abs(api.daysLeft(f)) <= 366 ? f : '', jokers: Array.isArray(jokers) ? jokers.slice(0, 30) : [] };
  };

  // { d: Frist, c: Stadt }; c = null: gerade aus dem Link, die Stadt steht noch nicht fest
  const read = () => { const s = dict(A.store.get('sm_deadline', {})); return isDay(s.d) ? s : null; };
  const current = () => { const s = read(); return s && (s.c == null || s.c === A.cityId($('city').value)) ? s.d : ''; };
  const write = d => A.store.set('sm_deadline', d ? { d, c: $('city').value.trim() ? A.cityId($('city').value) : null } : {});

  const banner = h('p', { id: 'dlBanner', class: 'hint', role: 'status', hidden: true });
  doc().querySelector('.mgrid').before(banner);
  function doc() { return root.document; }
  const input = h('input', { type: 'date', id: 'dlDate', min: today() });
  input.onchange = () => { write(input.value); show(); };
  R.section('dlBox', t('⏰ Frist für die Gruppe')).append(
    h('label', {}, t('Bitte eintragen bis') + ' ', input),
    h('p', { class: 'hint' }, t('Die Frist steht im Teilen-Link. Wer ihn öffnet, sieht den Countdown.')));

  function show() {
    const d = current(), left = d ? api.daysLeft(d) : 0;
    input.value = d; banner.hidden = !d;
    if (!d) return;
    const day = new Date(d + 'T12:00:00').toLocaleDateString(root.StayMatchI18n.locale(), { weekday: 'long', day: 'numeric', month: 'long' });
    banner.textContent = left < 0 ? t('⏰ Die Frist ist am {day} abgelaufen.', { day })
      : left === 0 ? t('⏰ Bitte heute noch eintragen ({day}).', { day })
      : left === 1 ? t('⏰ Bitte bis {day} eintragen: noch 1 Tag.', { day })
      : t('⏰ Bitte bis {day} eintragen: noch {n} Tage.', { day, n: left });
  }
  $('city').addEventListener('input', show);
  root.addEventListener('visibilitychange', show); // über Mitternacht offen gelassen

  // Joker aus dem Link warten, bis die Gruppe und die Stadt geladen sind
  let waiting = [];
  // Teilen-Link (#t=) und Wunsch-Link (#p=); den Wunsch-Link räumt gruppe.js aus der Adresse und reicht ihn hierher
  function takeLink(hash) {
    if (!/^#[tp]=/.test(hash)) return;
    const x = api.readExtra(hash);
    if (x.date) A.store.set('sm_deadline', { d: x.date, c: null });
    if (hash.startsWith('#t=')) waiting = x.jokers;
    show();
  }
  R.wishExtra = () => api.linkExtra(current(), []);
  R.readWish = takeLink;
  root.addEventListener('hashchange', () => takeLink(root.location.hash));
  takeLink(root.SMWishHash || root.location.hash);
  R.onRender(() => {
    const s = read();
    if (s && s.c == null && A.view()) A.store.set('sm_deadline', { d: s.d, c: A.cityId($('city').value) });
    if (waiting.length && cityKey() && A.view() && R.joker) {
      const list = waiting; waiting = [];
      const mine = R.joker.used(), got = api.unpackJokers(list, A.people().map(p => p.name));
      R.joker.put({ ...got, ...mine }); // eigene Joker gehen vor
      A.rescore();
    }
    show();
  });

  // Jeder Teilen-Link (auch „Link zum Viertel“) bekommt Frist und Joker
  const link = SM.shareLink;
  SM.shareLink = async st => (await link(st)) + api.linkExtra(current(), cityKey() && R.joker ? R.joker.pack() : []);
})(typeof window !== 'undefined' ? window : globalThis);

// ---------- „Wer passt wohin?“ (IDEEN 805): jede Person mit ihrem Lieblingsviertel, als Teilen-Bild ----------
(function (root) {
  const R = root.SMRunde; if (!R) return;
  const { api, h, t, $ } = R, A = root.SMApp, doc = root.document;
  // Lieblingsviertel je Person: höchste eigene Wertung unter den Vierteln, die für die Gruppe in Frage kommen
  api.favourites = (areas, names) => areas.length ? names.map((name, j) => {
    const best = areas.reduce((b, a) => a.group.scores[j] > b.group.scores[j] ? a : b);
    return { name, area: best.name, score: best.group.scores[j] };
  }) : [];
  // „ohne Namen“ und „nur Initialen“ gelten auch für das Bild
  const names = ppl => ppl.map((p, i) => {
    if ($('shareAnon')?.checked) return t('Person {n}', { n: i + 1 });
    return $('shareInit')?.checked ? p.name.trim().split(/\s+/).slice(0, 3).map(w => [...w][0].toUpperCase() + '.').join(' ') : p.name;
  });

  // Canvas als PNG teilen (Teilen-Dialog), sonst herunterladen. files: [{ name, cv }]
  R.shareImages = async (files, title, out) => {
    const made = [];
    for (const f of files) {
      const blob = await new Promise(r => f.cv.toBlob(r, 'image/png'));
      if (blob) made.push(new root.File([blob], `staymatch-${f.name.replace(/[^\p{L}\p{N}-]+/gu, '_')}.png`, { type: 'image/png' }));
    }
    if (!made.length) { out.textContent = t('Bild nicht möglich in diesem Browser.'); return; }
    const nav = root.navigator;
    try { if (nav.canShare?.({ files: made })) { await nav.share({ files: made, title }); return; } } catch (e) { if (e?.name === 'AbortError') return; }
    for (const f of made) {
      const u = root.URL.createObjectURL(f), l = h('a', { href: u, download: f.name });
      l.click(); setTimeout(() => root.URL.revokeObjectURL(u), 4000);
    }
    out.textContent = t('Bild gespeichert. Schick es in den Gruppenchat.');
  };
  R.canvas = (w, height) => {
    const cv = doc.createElement('canvas'); cv.width = w; cv.height = height;
    const g = cv.getContext?.('2d');
    return g ? { cv, g } : null;
  };

  function draw(city, list) {
    const c = R.canvas(1080, 260 + list.length * 110);
    if (!c) return null;
    const { cv, g } = c, css = root.getComputedStyle(doc.documentElement), col = (k, f) => css.getPropertyValue('--' + k).trim() || f;
    g.fillStyle = col('bg', '#fff'); g.fillRect(0, 0, cv.width, cv.height);
    g.fillStyle = col('accent', '#0a7'); g.fillRect(0, 0, cv.width, 14);
    g.fillStyle = col('text', '#111'); g.font = '700 58px system-ui,sans-serif'; g.fillText(t('Wer passt wohin?'), 48, 100, 984);
    g.fillStyle = col('muted', '#666'); g.font = '500 34px system-ui,sans-serif'; g.fillText(city, 48, 152, 984);
    list.forEach((p, i) => {
      const y = 196 + i * 110;
      g.fillStyle = col('line', '#ddd'); g.fillRect(48, y, 984, 2);
      g.fillStyle = col('muted', '#666'); g.font = '500 30px system-ui,sans-serif'; g.fillText(p.name, 48, y + 44, 700);
      g.fillStyle = col('text', '#111'); g.font = '700 42px system-ui,sans-serif'; g.fillText(p.area, 48, y + 92, 800);
      g.textAlign = 'right'; g.fillStyle = col('accent', '#0a7'); g.fillText(t('{n}/100', { n: p.score }), 1032, y + 92); g.textAlign = 'left';
    });
    g.fillStyle = col('muted', '#666'); g.font = '26px system-ui,sans-serif'; g.fillText(t('StayMatch · Daten © OpenStreetMap-Mitwirkende'), 48, cv.height - 26, 984);
    return cv;
  }
  const msg = h('p', { role: 'status', id: 'fitMsg' });
  const btn = h('button', { type: 'button', class: 'btn', id: 'fitShare', onclick: () => {
    const v = A.view(); if (!v) return;
    const cv = draw(v.geo.name, api.favourites(v.okAreas, names(v.ppl)));
    if (cv) R.shareImages([{ name: `wer-passt-wohin-${v.geo.name}`, cv }], t('Wer passt wohin?'), msg);
    else msg.textContent = t('Bild nicht möglich in diesem Browser.');
  } }, t('Bild teilen'));
  const list = h('ul', { id: 'fitList' });
  R.section('fitBox', t('🗺️ Wer passt wohin?')).append(list, btn, msg);
  R.onRender(() => {
    const v = A.view(), show = !!v?.okAreas?.length && v.ppl.length > 1;
    btn.hidden = !show; msg.textContent = '';
    list.replaceChildren(...(show ? api.favourites(v.okAreas, names(v.ppl)).map(p => h('li', {}, t('{name}: {area} ({n}/100)', { name: p.name, area: p.area, n: p.score }))) : [h('li', {}, t('Ab zwei Personen und mit Ergebnissen.'))]));
  });
  for (const id of ['shareAnon', 'shareInit']) $(id)?.addEventListener('change', () => root.dispatchEvent(new root.Event('staymatch:render')));
})(typeof window !== 'undefined' ? window : globalThis);

// ---------- Gruppen-Playlist (IDEEN 806): Spotify-Suche nach öffentlichen Playlists zur Stimmung des Viertels ----------
// Bewusst ein Such-Link statt fester Playlists: die verschwinden. Spotify erfährt erst beim Klick das Stichwort, keine Stadt, keine Namen.
(function (root) {
  const R = root.SMRunde; if (!R) return;
  const { api, h, t, $ } = R, A = root.SMApp;
  const MOODS = {
    party: ['party hits', () => t('Party')], chill: ['chill acoustic', () => t('Entspannt')], food: ['dinner lounge', () => t('Genuss')],
    sights: ['city walking', () => t('Entdecken')], arts: ['indie', () => t('Kultur')], shop: ['feel good pop', () => t('Bummeln')],
  };
  // Stimmung = die Kategorie, in der das Viertel im Vergleich der Stadt am stärksten ist
  api.mood = norm => Object.keys(MOODS).reduce((best, k) => (norm?.[k] || 0) > (norm?.[best] || 0) ? k : best, 'chill');
  api.playlistUrl = mood => 'https://open.spotify.com/search/' + encodeURIComponent(MOODS[mood][0]) + '/playlists';

  const sel = h('select', { id: 'plArea' }), mood = h('p', { id: 'plMood' });
  const link = h('a', { id: 'plLink', class: 'btn', target: '_blank', rel: 'noopener noreferrer' }, t('Playlists auf Spotify suchen ↗'));
  const body = h('div', {}, h('label', {}, t('Viertel') + ' ', sel), mood, link);
  const none = h('p', { class: 'hint' }, t('Erst nach der Suche.'));
  R.section('plBox', t('🎵 Gruppen-Playlist')).append(none, body);
  function draw() {
    const a = A.view()?.ranked.find(x => A.areaKey(x) === sel.value);
    none.hidden = !!a; body.hidden = !a;
    if (!a) return;
    const m = api.mood(a.norm);
    mood.textContent = t('Stimmung: {mood}', { mood: MOODS[m][1]() });
    link.href = api.playlistUrl(m);
  }
  sel.onchange = draw;
  R.onRender(() => {
    const old = sel.value, list = A.view()?.ranked.slice(0, 5) || [];
    sel.replaceChildren(...list.map(a => h('option', { value: A.areaKey(a) }, a.name)));
    if (list.some(a => A.areaKey(a) === old)) sel.value = old;
    draw();
  });
})(typeof window !== 'undefined' ? window : globalThis);

// ---------- Sticker-Set (IDEEN 808): die Typ-Figuren als PNG mit weißem Rand, für den Gruppenchat ----------
(function (root) {
  const R = root.SMRunde; if (!R) return;
  const { api, h, t } = R, A = root.SMApp, SM = root.StayMatch;
  const RING = ['#f4b942', '#5bb5a2', '#e8788a', '#7a8fe0'];
  // Figur (Emoji) und Name eines Typs aus der Typ-Liste
  api.sticker = type => {
    const label = SM.PRESETS[type].label, text = typeof lab === 'function' ? lab(label) : label, cut = text.indexOf(' '); // lab: Übersetzung aus app.js
    return { type, face: text.slice(0, cut), name: text.slice(cut + 1), color: RING[Object.keys(SM.PRESETS).indexOf(type) % RING.length] };
  };
  const draw = s => {
    const c = R.canvas(512, 512);
    if (!c) return null;
    const { cv, g } = c; // Hintergrund bleibt durchsichtig
    g.fillStyle = '#fff'; g.beginPath(); g.arc(256, 256, 250, 0, 2 * Math.PI); g.fill();
    g.fillStyle = s.color; g.beginPath(); g.arc(256, 256, 226, 0, 2 * Math.PI); g.fill();
    g.textAlign = 'center';
    g.font = '230px system-ui,sans-serif'; g.fillStyle = '#111'; g.fillText(s.face, 256, 300);
    g.fillStyle = '#fff'; g.fillRect(70, 352, 372, 74);
    g.fillStyle = '#111'; g.font = '700 48px system-ui,sans-serif'; g.fillText(s.name, 256, 406, 350);
    return cv;
  };
  const msg = h('p', { role: 'status', id: 'stMsg' });
  const save = async types => {
    const files = types.map(k => { const s = api.sticker(k); return { name: `sticker-${s.name}`, cv: draw(s) }; });
    if (files.some(f => !f.cv)) { msg.textContent = t('Bild nicht möglich in diesem Browser.'); return; }
    await R.shareImages(files, t('StayMatch-Sticker'), msg);
  };
  const own = () => [...new Set(A.people().map(p => p.type))];
  R.section('stBox', t('🩷 Sticker für den Gruppenchat')).append(
    h('p', { class: 'hint' }, t('PNG-Bilder mit den Typ-Figuren. In WhatsApp, Signal oder Telegram als Sticker hinzufügen.')),
    h('button', { type: 'button', class: 'btn', id: 'stGroup', onclick: () => save(own()) }, t('Sticker unserer Gruppe')), ' ',
    h('button', { type: 'button', class: 'link', id: 'stAll', onclick: () => save(Object.keys(SM.PRESETS)) }, t('Alle Typen')), msg);
})(typeof window !== 'undefined' ? window : globalThis);
