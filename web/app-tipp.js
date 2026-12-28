// StayMatch – Viertel-Wettbewerb (IDEEN 319): Freunde tippen, welches Viertel gewinnt. Ohne Server: alles steht im Teil nach #g=
// des Links und wird nie an einen Server geschickt. Aufgelöst wird mit dem aktuellen Platz 1 der eigenen Suche.
(function (root) {
  const MAX_TIPS = 30, MAX_OPTIONS = 6;
  const clean = (s, n = 40) => String(s ?? '').replace(/\s+/g, ' ').trim().slice(0, n);
  // Nie dem Link trauen: Längen begrenzen, Tipps nur auf vorhandene Optionen
  function cleanGame(j) {
    if (!j || typeof j !== 'object' || !/^[a-z0-9]{4,16}$/.test(j.g)) return null;
    const o = [...new Set((Array.isArray(j.o) ? j.o : []).map(x => clean(x, 80)).filter(Boolean))].slice(0, MAX_OPTIONS);
    const c = clean(j.c, 80);
    if (o.length < 2 || !c) return null;
    const t = new Map(Object.entries(j.t && typeof j.t === 'object' ? j.t : {}).map(([n, v]) => [clean(n, 30), v])
      .filter(([n, v]) => n && Number.isInteger(v) && v >= 0 && v < o.length).slice(0, MAX_TIPS));
    return { g: j.g, c, q: clean(j.q, 80), o, t: Object.fromEntries(t) };
  }
  const encode = game => encodeURIComponent(JSON.stringify(game));
  function decode(hash) {
    if (!String(hash).startsWith('#g=') || hash.length > 8000) return null;
    try { return cleanGame(JSON.parse(decodeURIComponent(hash.slice(3)))); } catch { return null; }
  }
  // Tipps zweier Stände zusammenführen; der neuere Link gewinnt, außer beim eigenen Namen
  const merge = (stored, incoming, me) => ({ ...incoming, t: { ...(stored && stored.t), ...incoming.t, ...(stored && Object.hasOwn(stored.t, me) ? { [me]: stored.t[me] } : {}) } });
  const winners = (game, name) => Object.entries(game.t).filter(([, v]) => game.o[v] === name).map(([n]) => n);
  const api = { cleanGame, encode, decode, merge, winners };
  root.StayMatchTipp = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;

  const A = root.SMApp, after = typeof document !== 'undefined' && document.getElementById('excluded');
  if (!A || !after) return;
  const { t } = root.StayMatchI18n;
  const $ = id => document.getElementById(id);
  const el = (tag, attrs = {}, text = '') => { const e = document.createElement(tag); for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v); e.textContent = text; return e; };
  const box = el('div', { id: 'tipp', class: 'xbox' });
  after.after(box);
  let game = null, msg = '', revealed = false;

  const me = () => clean(A.store.get('sm_me', ''), 30);
  const save = () => A.store.set('sm_game', game);
  const ready = () => { const d = A.data(), v = A.view(); return d && v && v.byTotal.length ? { q: d.q, city: v.geo.name, view: v } : null; };
  const link = () => `${root.location.origin}${root.location.pathname}#g=${encode(game)}`;

  function start() {
    const r = ready(); if (!r) return;
    const names = [...new Set(r.view.byTotal.map(a => a.name))].slice(0, 5).sort((a, b) => a.localeCompare(b)); // alphabetisch: die Reihenfolge verrät nichts
    game = cleanGame({ g: Math.random().toString(36).slice(2, 10).padEnd(4, '0'), c: r.city, q: r.q, o: names, t: {} });
    msg = game ? '' : t('Für ein Tippspiel braucht es mindestens zwei Viertel.'); revealed = false;
    if (game) save();
    render();
  }
  function tip(i) {
    const name = clean($('tippName').value, 30);
    if (!name) { msg = t('Bitte zuerst deinen Namen eintragen.'); render(); $('tippName').focus(); return; }
    A.store.set('sm_me', name);
    game.t[name] = i; msg = t('Tipp gespeichert. Kopiere den Link und schick ihn weiter.'); save(); render();
    dispatchEvent(new root.CustomEvent('staymatch:tip'));
  }
  function reveal() {
    const r = ready();
    if (!r || r.q !== game.q) { msg = t('Zum Auflösen erst die Suche für {city} starten.', { city: game.c }); render(); return; }
    revealed = r.view.byTotal[0].name; msg = ''; render();
  }
  function render() {
    box.textContent = '';
    if (!game) {
      box.hidden = !ready();
      if (box.hidden) return;
      const b = el('button', { type: 'button', class: 'link', id: 'tippStart' }, t('🏆 Tippspiel: Welches Viertel gewinnt?'));
      b.onclick = start;
      box.append(b, el('p', { class: 'hint', role: 'status' }, msg));
      return;
    }
    box.hidden = false;
    const input = el('input', { id: 'tippName', maxlength: '30', autocomplete: 'off' });
    input.value = me();
    const opts = el('div', { class: 'tools', role: 'group', 'aria-label': t('Dein Tipp') });
    game.o.forEach((name, i) => {
      const b = el('button', { type: 'button', class: 'chip btn2', 'data-i': i, 'aria-pressed': String(game.t[me()] === i) }, name);
      b.onclick = () => tip(i);
      opts.append(b);
    });
    const list = el('ul');
    for (const [n, v] of Object.entries(game.t)) list.append(el('li', {}, t('{name} tippt auf {area}', { name: n, area: game.o[v] })));
    const copy = el('button', { type: 'button', class: 'link', id: 'tippCopy' }, t('Link zum Mittippen kopieren'));
    copy.onclick = async () => {
      try { await root.navigator.clipboard.writeText(link()); msg = t('✅ Link kopiert. Er enthält die Namen und Tipps.'); }
      catch { msg = t('Kopieren nicht möglich. Kopiere den Link aus dem Feld.'); render(); const f = el('input', { readonly: '', 'aria-label': 'Link' }); f.value = link(); box.append(f); f.select(); return; }
      render();
    };
    const open = el('button', { type: 'button', class: 'link', id: 'tippReveal' }, t('Auflösen'));
    open.onclick = reveal;
    const end = el('button', { type: 'button', class: 'link', id: 'tippEnd' }, t('Tippspiel beenden'));
    end.onclick = () => { game = null; msg = ''; revealed = false; A.store.set('sm_game', null); if (root.location.hash.startsWith('#g=')) root.history.replaceState(null, '', root.location.pathname + root.location.search); render(); };
    box.append(el('h2', {}, t('Tippspiel: {city}', { city: game.c })), el('label', { for: 'tippName' }, t('Dein Name')), input, opts, list, copy, open, end);
    if (revealed) {
      const won = winners(game, revealed);
      box.append(el('p', { class: 'xwin', role: 'status' }, won.length ? t('{area} gewinnt! Richtig getippt: {names}.', { area: revealed, names: won.join(', ') }) : t('{area} gewinnt! Niemand hat richtig getippt.', { area: revealed })));
    }
    box.append(el('p', { class: 'hint', role: 'status' }, msg));
  }
  function load() {
    const inc = decode(root.location.hash), stored = cleanGame(A.store.get('sm_game', null));
    if (inc) { game = merge(stored && stored.g === inc.g ? stored : null, inc, me()); revealed = false; save(); }
    else game = stored;
    render();
  }
  root.addEventListener('hashchange', load);
  root.addEventListener('staymatch:render', () => { revealed = false; render(); });
  load();
})(typeof window !== 'undefined' ? window : globalThis);
