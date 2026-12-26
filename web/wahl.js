// StayMatch – Abstimmung über Unterkünfte mit Kommentaren, ohne Server. Alles steht im Link hinter „#w=“:
// { id, l: [[Airbnb-Host, Unterkunfts-ID, Bezeichnung]], v: { Name: { ID: 1 | -1 } }, c: { Name: { ID: Text } } }
// Der Teil hinter # geht nie an einen Server. Reine Funktionen (StayMatchWahl) sind in Node testbar.
(function (root) {
  const B = root.StayMatchBallot || require('./ballot.js');
  const HOST = /^www\.airbnb\.[a-z]{2,3}(\.[a-z]{2})?$/, ID = /^\d{1,20}$/;
  const MAX_ITEMS = 8, MAX_COMMENT = 140, MAX_LINK = 60000, STORE = 'sm_wahl', KEEP = 10;
  const cleanText = (s, n) => (typeof s === 'string' ? s.replace(/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, n) : '');

  // Ein Airbnb-Link je Zeile, davor gern ein eigener Name („Loft am Park https://…“). Andere Zeilen zählen als Fehler.
  function parseListings(text) {
    const items = [];
    let bad = 0;
    for (const line of String(text || '').split('\n').map(s => s.trim()).filter(Boolean)) {
      const m = /https?:\/\/(www\.airbnb\.[a-z.]{2,6})\/rooms\/(?:plus\/)?(\d{1,20})[^\s]*/i.exec(line);
      if (!m || !HOST.test(m[1].toLowerCase())) { bad++; continue; }
      if (!items.some(x => x[1] === m[2])) items.push([m[1].toLowerCase(), m[2], cleanText(line.replace(m[0], '').replace(/[|:–-]+\s*$/, ''), 60)]);
    }
    return { items: items.slice(0, MAX_ITEMS), bad };
  }
  function clean(o) {
    if (!o || typeof o !== 'object' || typeof o.id !== 'string' || !/^[a-z0-9]{4,16}$/.test(o.id) || !Array.isArray(o.l)) return null;
    const l = [];
    for (const x of o.l) if (Array.isArray(x) && HOST.test(x[0]) && ID.test(x[1]) && l.length < MAX_ITEMS && !l.some(y => y[1] === x[1])) l.push([x[0], x[1], cleanText(x[2], 60)]);
    if (!l.length) return null;
    const known = new Set(l.map(x => x[1]));
    const only = f => x => { const e = Object.entries(x && typeof x === 'object' ? x : {}).filter(([k]) => known.has(k)).map(([k, v]) => [k, f(v)]).filter(([, v]) => v); return e.length ? Object.fromEntries(e) : null; };
    return { id: o.id, l, v: B.byName(o.v, only(v => (v === 1 || v === -1 ? v : 0))), c: B.byName(o.c, only(v => cleanText(v, MAX_COMMENT))) };
  }
  // Zusammenführen: Unterkünfte beider Stände, fremde Stimmen aus dem Link, die eigenen bleiben aus diesem Browser
  function merge(local, incoming, me) {
    if (!local) return incoming;
    const l = [...incoming.l, ...local.l.filter(x => !incoming.l.some(y => y[1] === x[1]))].slice(0, MAX_ITEMS);
    return clean({ id: incoming.id, l, v: B.merge(local.v, incoming.v, me), c: B.merge(local.c, incoming.c, me) });
  }
  const results = poll => poll.l.map(x => {
    const votes = Object.values(poll.v).map(v => v[x[1]]).filter(Boolean);
    return { item: x, up: votes.filter(v => v > 0).length, down: votes.filter(v => v < 0).length };
  }).sort((a, b) => (b.up - b.down) - (a.up - a.down) || b.up - a.up);

  root.StayMatchWahl = { parseListings, clean, merge, results, MAX_ITEMS, MAX_COMMENT, MAX_LINK };
  if (typeof module !== 'undefined' && module.exports) module.exports = root.StayMatchWahl;

  // ---------- Oberfläche ----------
  const doc = root.document;
  if (!doc || !doc.getElementById('wahl')) return;
  const $ = id => doc.getElementById(id);
  const en = !/^de\b/i.test((root.navigator && root.navigator.language) || 'de');
  const say = (de, e) => (en ? e : de);
  if (en) {
    const EN = { head: 'Vote on places', intro: 'Collect the places you like, vote with 👍 or 👎 and leave comments. No account, no server: everything is in the link (after #).',
      links: 'Airbnb links, one per line (a name in front is optional)', start: 'Start vote', add: 'Add places', name: 'Your name', result: 'Standings', copy: 'Copy link with all votes and comments',
      hint: 'Send the new link back to the group chat. Anyone who has the link can read names, votes and comments.' };
    doc.documentElement.lang = 'en';
    doc.title = 'Vote on places · StayMatch';
    for (const e of doc.querySelectorAll('[data-t]')) e.textContent = EN[e.dataset.t];
  }
  const read = () => { try { const s = JSON.parse(root.localStorage.getItem(STORE)); return s && typeof s === 'object' ? { me: B.cleanName(s.me), polls: s.polls || {} } : { me: '', polls: {} }; } catch { return { me: '', polls: {} }; } };
  let poll = null;
  function save() {
    const s = read(), polls = Object.entries(s.polls).filter(([k]) => k !== poll.id).slice(-(KEEP - 1));
    try { root.localStorage.setItem(STORE, JSON.stringify({ me: B.cleanName($('name').value) || s.me, polls: Object.fromEntries([...polls, [poll.id, poll]]) })); } catch {}
  }
  const link = () => root.location.origin + root.location.pathname + '#w=' + B.encode(poll);
  const el = (tag, props, ...kids) => { const e = Object.assign(doc.createElement(tag), props); e.append(...kids); return e; };
  const label = (x, i) => x[2] || say(`Unterkunft ${i + 1}`, `Place ${i + 1}`);

  function renderResults() {
    const any = Object.keys(poll.v).length || Object.keys(poll.c).length;
    $('standings').replaceChildren(...results(poll).map(r => el('li', {}, `${label(r.item, poll.l.indexOf(r.item))}: 👍 ${r.up} · 👎 ${r.down}`)));
    $('copy').disabled = !any && poll.l.length < 1;
  }
  // Stimmen und Kommentare zu einer Unterkunft
  const voices = id => Object.keys({ ...poll.v, ...poll.c }).filter(n => (poll.v[n] && poll.v[n][id]) || (poll.c[n] && poll.c[n][id]))
    .map(n => el('li', {}, `${(poll.v[n] || {})[id] === 1 ? '👍 ' : (poll.v[n] || {})[id] === -1 ? '👎 ' : ''}${n}${poll.c[n] && poll.c[n][id] ? ': ' + poll.c[n][id] : ''}`));
  function render() {
    const me = B.cleanName($('name').value);
    $('items').replaceChildren(...poll.l.map((x, i) => {
      const id = x[1], title = label(x, i), mine = poll.v[me] && poll.v[me][id];
      const vote = (value, icon, aria) => {
        const b = el('button', { type: 'button', textContent: icon }, );
        b.dataset.id = id; b.dataset.v = value; b.setAttribute('aria-pressed', String(mine === value)); b.setAttribute('aria-label', aria);
        return b;
      };
      const input = el('input', { maxLength: MAX_COMMENT, value: (poll.c[me] && poll.c[me][id]) || '', autocomplete: 'off', placeholder: say('Kommentar', 'Comment') });
      input.dataset.id = id; input.setAttribute('aria-label', say(`Dein Kommentar zu ${title}`, `Your comment on ${title}`));
      return el('li', { className: 'place' },
        el('p', {}, el('b', { textContent: title }), ' ', el('a', { href: `https://${x[0]}/rooms/${id}`, target: '_blank', rel: 'noopener noreferrer', textContent: say('Auf Airbnb ansehen', 'View on Airbnb') })),
        el('p', { className: 'row' }, vote(1, '👍', say(`Dafür: ${title}`, `In favour: ${title}`)), vote(-1, '👎', say(`Dagegen: ${title}`, `Against: ${title}`)), input),
        el('ul', {}, ...voices(id)));
    }));
    renderResults();
  }
  // Eigene Stimme oder eigenen Kommentar setzen (leer/0 = zurücknehmen)
  function set(kind, id, value) {
    const me = B.cleanName($('name').value);
    if (!me) { $('info').textContent = say('Bitte zuerst deinen Namen eintragen.', 'Please enter your name first.'); $('name').focus(); return false; }
    const mine = { ...(Object.hasOwn(poll[kind], me) ? poll[kind][me] : {}) };
    if (value) mine[id] = value; else delete mine[id];
    const next = new Map(Object.entries(poll[kind]));
    if (Object.keys(mine).length) next.set(me, mine); else next.delete(me);
    poll[kind] = Object.fromEntries(next);
    poll = clean(poll); save();
    root.history.replaceState(null, '', link()); // die Adresszeile trägt den neuen Stand
    $('info').textContent = say('Gespeichert. Kopiere jetzt den Link und schick ihn weiter.', 'Saved. Now copy the link and pass it on.');
    $('copied').textContent = '';
    return true;
  }
  function show() {
    $('create').hidden = !!poll; $('box').hidden = !poll;
    if (poll) { $('name').value = read().me; render(); }
  }
  function load() {
    const m = /^#w=([^&]*)/.exec(root.location.hash), inc = m && clean(B.decode(m[1], MAX_LINK));
    $('bad').hidden = !m || !!inc;
    poll = null;
    if (inc) { const s = read(); poll = merge(clean(s.polls[inc.id]), inc, s.me); save(); }
    show();
  }
  const addFrom = field => {
    const { items, bad } = parseListings($(field).value);
    $('bad').hidden = true;
    const badMsg = bad ? say(`${bad} Zeile(n) ohne Airbnb-Link übersprungen.`, `${bad} line(s) without an Airbnb link skipped.`) : '';
    if (!items.length) { $(field === 'links' ? 'createInfo' : 'info').textContent = say('Kein Airbnb-Link gefunden. Er enthält „/rooms/“ und eine Nummer.', 'No Airbnb link found. It contains “/rooms/” and a number.'); return; }
    const fresh = !poll;
    if (fresh) poll = clean({ id: Math.random().toString(36).slice(2, 10).padEnd(8, '0'), l: items, v: {}, c: {} });
    else poll.l = [...poll.l, ...items.filter(x => !poll.l.some(y => y[1] === x[1]))].slice(0, MAX_ITEMS);
    $(field).value = '';
    save(); root.history.replaceState(null, '', link());
    if (fresh) show(); else render();
    $('info').textContent = badMsg;
  };
  $('start').onclick = () => addFrom('links');
  $('addGo').onclick = () => addFrom('more');
  $('items').addEventListener('click', e => {
    const b = e.target.closest('button[data-id]'); if (!b) return;
    const me = B.cleanName($('name').value), cur = poll.v[me] && poll.v[me][b.dataset.id], v = +b.dataset.v;
    if (set('v', b.dataset.id, cur === v ? 0 : v)) { render(); const again = $('items').querySelector(`button[data-id="${b.dataset.id}"][data-v="${v}"]`); if (again) again.focus(); }
  });
  $('items').addEventListener('change', e => { // Kommentar: erst beim Verlassen des Felds, die Liste bleibt stehen (sonst springt der Fokus)
    if (e.target.tagName !== 'INPUT') return;
    const id = e.target.dataset.id;
    if (set('c', id, cleanText(e.target.value, MAX_COMMENT))) e.target.closest('li').querySelector('ul').replaceChildren(...voices(id));
  });
  $('name').addEventListener('change', () => { if (poll) { save(); render(); } });
  $('copy').onclick = async () => {
    try { await root.navigator.clipboard.writeText(link()); $('copied').textContent = say('Kopiert', 'Copied'); }
    catch { $('url').value = link(); $('url').hidden = false; $('url').select(); $('copied').textContent = say('Bitte von Hand kopieren.', 'Please copy it by hand.'); }
  };
  root.addEventListener('hashchange', load);
  load();
})(typeof window !== 'undefined' ? window : globalThis);
