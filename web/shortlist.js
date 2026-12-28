// StayMatch – Shortlist der Gruppe, ohne Server. Der Link aus dem Plugin trägt alles hinter „#s=“:
// { h: Airbnb-Host, q: Reisedaten und Gäste, l: [[Unterkunfts-ID, Titel, Sterne, Passt-Wert, Preistext], …] }. Der Teil hinter # geht nie an einen Server.
(() => {
  const HOST = /^www\.airbnb\.[a-z]{2,3}(\.[a-z]{2})?$/;
  const PARAMS = ['check_in', 'check_out', 'adults', 'children', 'infants', 'pets'];
  const text = (v, n) => (typeof v === 'string' ? v.replace(/[\p{Cc}\p{Cf}\s]+/gu, ' ').trim().slice(0, n) : '');
  const num = (v, max) => (typeof v === 'number' && v >= 0 && v <= max ? v : null);
  function decode(hash) {
    if (!hash.startsWith('#s=') || hash.length > 8000) return null;
    let j;
    try { j = JSON.parse(decodeURIComponent(hash.slice(3))); } catch { return null; }
    if (!j || !HOST.test(j.h) || !Array.isArray(j.l)) return null;
    const from = new URLSearchParams(typeof j.q === 'string' ? j.q : ''), q = new URLSearchParams();
    for (const k of PARAMS) { const v = from.get(k); if (v && /^[\d-]{1,10}$/.test(v)) q.set(k, v); }
    const items = j.l.slice(0, 5).filter(x => Array.isArray(x) && /^\d{1,20}$/.test(x[0]))
      .map(([id, title, rating, score, price]) => ({ url: `https://${j.h}/rooms/${id}${q.size ? '?' + q : ''}`, title: text(title, 90), rating: num(rating, 5), score: num(score, 100), price: text(price, 40) }));
    return items.length ? items : null;
  }

  const en = !/^de\b/i.test(navigator.language || 'de');
  const EN = { skip: 'Skip to content', head: 'Our shortlist', none: 'This link is incomplete. Ask for it again.', privacy: 'Privacy', home: 'Home',
    hint: 'As of the time of sharing: check prices and availability on Airbnb. The list is only in the link (after #), it is not sent to any server.' };
  if (en) {
    document.documentElement.lang = 'en';
    document.title = 'Our shortlist · StayMatch';
    for (const e of document.querySelectorAll('[data-t]')) e.textContent = EN[e.dataset.t];
    document.querySelector('footer a[data-t="privacy"]').href = '/en/privacy';
    document.querySelector('footer a[data-t="home"]').href = '/en';
  }
  const el = (tag, content) => { const e = document.createElement(tag); if (content) e.textContent = content; return e; };

  function load() {
    const items = decode(location.hash);
    document.getElementById('none').hidden = !!items;
    document.getElementById('hint').hidden = !items;
    document.getElementById('list').replaceChildren(...(items || []).map((x, i) => {
      const li = el('li'), title = x.title || (en ? 'Place' : 'Unterkunft'), a = el('a', en ? 'View on Airbnb' : 'Auf Airbnb ansehen');
      a.href = x.url; a.target = '_blank'; a.rel = 'noopener noreferrer';
      a.setAttribute('aria-label', `${a.textContent}: ${title}`);
      const facts = [x.score != null && (en ? `Match ${x.score}/100` : `Passt-Wert ${x.score}/100`),
        x.rating != null && `⭐ ${en ? x.rating : String(x.rating).replace('.', ',')}`, x.price].filter(Boolean).join(' · ');
      const link = el('p'); link.append(a);
      li.append(el('h2', `${i + 1}. ${title}`), el('p', facts), link);
      return li;
    }));
  }
  addEventListener('hashchange', load);
  load();
})();
