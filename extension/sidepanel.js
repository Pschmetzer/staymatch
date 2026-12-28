// StayMatch – Seitenleiste (R7-707): zeigt die Empfehlungen der letzten Suche neben der Seite, ohne etwas zu verdecken.
// Liest nur den lokalen Speicher (lastSearch), keine Anfragen, kein HTML aus fremden Texten.
(() => {
  const I18n = window.StayMatchI18n, t = (k, v) => I18n.t(k, v);
  const $ = id => document.getElementById(id);
  const el = (tag, attrs = {}, ...kids) => {
    const e = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs)) { if (v == null) continue; if (k.startsWith('on')) e[k] = v; else e.setAttribute(k, v); }
    for (const k of kids.flat()) if (k != null) e.append(k);
    return e;
  };
  const safeUrl = u => { try { const x = new URL(u); return x.protocol === 'https:' ? x.href : null; } catch { return null; } };
  const icon = kind => { const k = ['room', 'note', 'finder'].includes(kind) ? kind : 'search'; const name = t('panel.source.' + k); return el('span', { class: 'src', 'data-src': k, role: 'img', 'aria-label': name, title: name }); };
  let state = { lastSearch: null, votes: new Map(), settings: {} };

  async function vote(l, value) {
    const key = 'l:' + l.id;
    const old = (await chrome.storage.local.get(key))[key] || { id: l.id, firstSeen: Date.now(), visits: 0 };
    const nights = state.lastSearch?.nights;
    const night = l.monthly || l.totalPrice == null ? null : !l.isTotal ? l.totalPrice : nights ? l.totalPrice / nights : null;
    // was die Unterkunftsseite schon genauer weiß, bleibt stehen; eine Stimme ist kein Besuch
    const card = { title: l.title || l.kind, kind: l.kind, locality: l.locality, rating: l.rating, reviewCount: l.reviewCount, image: l.image, url: l.url?.split('?')[0], // ohne Reisedaten merken, die veralten
      pricePerNight: night == null ? null : Math.round(night), currency: night == null ? null : l.currency };
    const add = Object.fromEntries(Object.entries(card).filter(([k, v]) => v != null && old[k] == null));
    const visit = old.visits !== 0 && old.lastSeen && !old.visitAt ? { visitAt: old.lastSeen } : {};
    await chrome.storage.local.set({ [key]: { ...old, ...add, ...visit, vote: old.vote === value ? 0 : value, voteAt: Date.now(), lastSeen: Date.now(), schema: 2 } });
  }

  function card(l) {
    const url = safeUrl(l.url), current = state.votes.get(l.id) || 0, title = l.title || l.kind || t('search.place');
    const line = (text, warn) => el('li', warn ? { class: 'warn' } : {}, icon(l.src?.[text]), warn ? el('span', { class: 'sr' }, t('panel.warnPrefix')) : null, warn ? `⚠️ ${text}` : text);
    const button = (value, label, aria) => el('button', { type: 'button', 'data-vote': `${l.id}:${value}`, 'aria-pressed': String(current === value), 'aria-label': t(aria, { title }),
      onclick: () => vote(l, value).catch(e => console.debug('StayMatch:', e)) }, t(label));
    return el('article', {},
      el('span', { class: 'score', role: 'img', 'aria-label': t('search.score.aria', { s: l.score }) }, String(l.score)),
      el('h2', {}, url ? el('a', { href: url, target: '_blank', rel: 'noopener' }, title) : title),
      el('div', { class: 'muted' }, [l.kind, l.locality, l.rating != null ? `★ ${I18n.dec(String(l.rating))}${l.reviewCount ? ` (${l.reviewCount})` : ''}` : null].filter(Boolean).join(' · ')),
      el('ul', {}, (l.why || []).map(x => line(x, false)), (l.warn || []).map(x => line(x, true))),
      el('div', { class: 'row' }, button(1, 'room.like', 'search.vote.like'), button(-1, 'room.dislike', 'search.vote.dislike')));
  }

  function render() {
    const last = state.lastSearch, list = $('list');
    const focus = document.activeElement?.getAttribute('data-vote');
    $('keep').checked = !!state.settings.sideKeepPanel;
    if (!last?.top?.length) { $('meta').textContent = t('side.empty'); list.replaceChildren(); return; }
    $('meta').textContent = t('popup.lastSearch', { d: I18n.dateTime(last.at) });
    list.replaceChildren(...last.top.map(card));
    if (focus) list.querySelector(`[data-vote="${focus}"]`)?.focus();
  }

  async function load() {
    const all = await chrome.storage.local.get(null);
    state = { lastSearch: all.lastSearch || null, settings: all.settings || {}, votes: new Map(Object.entries(all).filter(([k]) => k.startsWith('l:')).map(([k, v]) => [k.slice(2), v.vote])) };
    I18n.setLang(state.settings.lang);
    I18n.apply(document);
    render();
  }
  $('keep').onchange = async e => {
    const { settings = {} } = await chrome.storage.local.get('settings');
    await chrome.storage.local.set({ settings: { ...settings, sideKeepPanel: e.target.checked } });
  };
  chrome.storage.onChanged?.addListener(ch => { if (ch.lastSearch || ch.settings || Object.keys(ch).some(k => k.startsWith('l:'))) load().catch(() => {}); });
  // Solange die Leiste offen ist, hält sie eine Verbindung: daran erkennt der Hintergrunddienst, dass das Panel auf der Seite pausieren kann.
  // Endet der Dienst (Leerlauf), verbindet sie sich neu.
  const connect = () => { try { chrome.runtime.connect({ name: 'sm-side' }).onDisconnect.addListener(() => setTimeout(connect, 1000)); } catch {} };
  connect();
  load().catch(() => { $('meta').textContent = t('side.error'); });
})();
