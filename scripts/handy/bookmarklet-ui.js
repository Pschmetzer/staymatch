// StayMatch als Lesezeichen (R7-705): liest die geöffnete Airbnb-Suche einmal, zeigt die besten fünf und speichert nichts.
// Kein innerHTML und keine style-Attribute, damit auch strenge Sicherheitsregeln der Seite (CSP, Trusted Types) nicht greifen.
// Läuft gebündelt mit core.js, i18n.js, den Texten, parse.js und rank.js (scripts/build-bookmarklet.mjs).
(function () {
  const P = globalThis.StayMatchParse, R = globalThis.StayMatchRank, I = globalThis.StayMatchI18n;
  const t = (k, v) => I.t(k, v);
  const ID = 'sm-bookmarklet';
  const old = document.getElementById(ID);
  if (old) { old.remove(); return; } // zweiter Klick schließt
  const opener = document.activeElement;
  const el = (tag, css, text) => {
    const e = document.createElement(tag);
    if (css) e.style.cssText = css; // über CSSOM, auch bei style-src 'none' erlaubt
    if (text != null) e.textContent = text;
    return e;
  };
  const dark = typeof matchMedia === 'function' && matchMedia('(prefers-color-scheme: dark)').matches;
  const fg = dark ? '#f2f2f4' : '#1d1d1f', bg = dark ? '#1e1e22' : '#fff', muted = dark ? '#a0a0a8' : '#6b6b70', line = dark ? '#34343a' : '#e4e2dc';
  const host = el('div');
  host.id = ID;
  const root = host.attachShadow({ mode: 'closed' });
  const box = el('section', `position:fixed;left:0;right:0;bottom:0;margin:0 auto;max-width:420px;max-height:70vh;overflow:auto;box-sizing:border-box;z-index:2147483647;padding:12px 14px;border:1px solid ${line};border-radius:14px 14px 0 0;background:${bg};color:${fg};font:1rem/1.4 system-ui,sans-serif;text-align:left;overflow-wrap:anywhere`);
  box.setAttribute('role', 'region');
  box.setAttribute('aria-label', t('bm.title'));
  box.tabIndex = -1;
  const close = el('button', `float:right;min-width:44px;min-height:44px;border:1px solid ${line};border-radius:8px;background:none;color:inherit;font:inherit;cursor:pointer`, '✕');
  close.type = 'button';
  close.setAttribute('aria-label', t('bm.close'));
  const shut = () => { host.remove(); if (opener && opener.focus) opener.focus(); };
  close.onclick = shut;
  box.onkeydown = e => { if (e.key === 'Escape') shut(); };
  box.append(close, el('h2', 'font:700 1.1rem system-ui,sans-serif;margin:0 0 8px', t('bm.title')));
  const say = key => box.append(el('p', 'margin:8px 0', t(key)));

  try {
    if (P.ROOM_RE.test(location.pathname)) say('bm.room');
    else {
      const listings = P.parseSearch(document);
      if (!listings.length) say('bm.empty');
      else {
        const sp = P.searchParams(location.href);
        const ranked = R.rankListings(listings, { people: sp.guests, adults: sp.guests, nights: sp.nights, priceUnsure: sp.flexible });
        box.append(el('p', `margin:0 0 4px;color:${muted}`, t('bm.count', { n: listings.length })));
        for (const l of ranked.slice(0, 5)) {
          const item = el('div', `border-top:1px solid ${line};padding:8px 0`);
          const a = el('a', 'color:inherit;font-weight:700', `${l.rank.score} · ${l.title || l.kind || l.id}`);
          a.href = `${location.origin}/rooms/${encodeURIComponent(l.id)}`;
          item.append(a);
          for (const x of l.rank.why.slice(0, 3)) item.append(el('div', '', x));
          for (const x of l.rank.warn.slice(0, 2)) item.append(el('div', `color:${dark ? '#e0a040' : '#9a5b00'}`, `⚠️ ${x}`));
          box.append(item);
        }
        say('bm.note');
      }
    }
  } catch (e) {
    say('bm.error');
    console.debug('StayMatch:', e);
  }
  root.append(box);
  document.documentElement.append(host);
  box.focus();
})();
