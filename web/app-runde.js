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
  $('excluded').after(box);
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
  function takeLink() {
    if (!root.location.hash.startsWith('#t=')) return;
    const x = api.readExtra(root.location.hash);
    if (x.date) A.store.set('sm_deadline', { d: x.date, c: null });
    waiting = x.jokers;
    show();
  }
  root.addEventListener('hashchange', takeLink);
  takeLink();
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
