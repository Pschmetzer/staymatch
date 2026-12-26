// StayMatch Viertel-Finder: rund um die Reise (I-246, I-257 bis I-265). Rechnungen ohne DOM (StayMatchTrip, in Node testbar),
// darunter das Panel. Zugriff auf den App-Zustand nur über window.SMApp.
(function (root) {
  const api = {};
  const core = root.StayMatchCore || (typeof require === 'function' ? require('./core.js') : null);
  const distM = (a, b) => core.distM(a, b);

  // ---------- Countdown ----------
  // Daten als 'JJJJ-MM-TT'. Liefert {phase: 'before'|'during'|'after', days} oder null.
  api.countdown = (checkin, checkout, today) => {
    const day = s => (/^\d{4}-\d{2}-\d{2}$/.test(s || '') ? Date.parse(s + 'T00:00:00Z') / 864e5 : NaN);
    const a = day(checkin), b = day(checkout), n = day(today);
    if (![a, b, n].every(Number.isFinite) || b <= a) return null;
    return n < a ? { phase: 'before', days: a - n } : n < b ? { phase: 'during', days: b - n } : { phase: 'after', days: n - b };
  };

  // ---------- Sehenswürdigkeiten für Tickets ----------
  // Bekannt = Eintrag bei Wikidata; ohne Denkmäler und Ruinen (dort gibt es meist nichts zu kaufen). Mehr Sitelinks bzw. näher am Zentrum zuerst.
  const TICKET = t => ['museum', 'attraction', 'gallery'].includes(t.tourism) || t.historic === 'castle';
  api.topSights = (pois, center, n = 8) => {
    const seen = new Set();
    return pois.filter(p => p.name && p.tags && p.tags.wikidata && TICKET(p.tags))
      .map(p => ({ name: p.name, lat: p.lat, lon: p.lon, rank: +p.tags.sitelinks || 0, dist: distM(p, center) }))
      .sort((a, b) => b.rank - a.rank || a.dist - b.dist)
      .filter(p => !seen.has(p.name) && seen.add(p.name)).slice(0, n);
  };
  // Reine Suchlinks ohne Partner-Kennung: StayMatch verdient daran nichts
  api.ticketLinks = q => ({
    gyg: 'https://www.getyourguide.com/s/?q=' + encodeURIComponent(q),
    viator: 'https://www.viator.com/searchResults/all?text=' + encodeURIComponent(q),
  });

  root.StayMatchTrip = api;
  if (typeof module === 'object' && module.exports) module.exports = api;

  // ---------- Panel ----------
  const doc = root.document, A = root.SMApp, SM = root.StayMatch;
  if (!doc || !A || !SM || !doc.getElementById('excluded')) return;
  const I = root.StayMatchI18n, { t } = I, esc = SM.escapeHtml;
  const $ = id => doc.getElementById(id);

  const box = doc.createElement('div'); box.id = 'reise'; box.className = 'xbox'; box.hidden = true;
  const heading = t('Rund um die Reise');
  box.innerHTML = `<h2>${heading}</h2><p id="rCount" class="rcount"></p>`;
  $('excluded').after(box);

  const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
  const sections = []; // je Funktion: (Zustand) => zeichnet ihren Teil neu
  const state = () => { const v = A.view(), d = A.data(); return v && d ? { v, d, city: d.geo.name } : null; };

  sections.push(s => {
    const c = $('flexOn').checked ? null : api.countdown($('checkin').value, $('checkout').value, today()), city = s.city;
    $('rCount').textContent = !c || c.phase === 'after' ? ''
      : c.phase === 'during' ? t('🧳 Ihr seid gerade in {city}. Gute Reise!', { city })
        : c.days === 1 ? t('⏳ Morgen geht es nach {city}.', { city })
          : t('⏳ Noch {n} Tage bis {city}. Wer euren Teilen-Link öffnet, sieht denselben Countdown.', { n: c.days, city });
  });

  // Gemeinsame Bausteine: aufklappbarer Abschnitt (bleibt beim Neuzeichnen offen) und Link nach außen
  const section = (id, title, html = '') => {
    const d = doc.createElement('details'); d.id = id;
    d.innerHTML = `<summary>${esc(title)}</summary><div class="body">${html}</div>`;
    box.append(d);
    return d.querySelector('.body');
  };
  const link = (href, text) => `<a href="${esc(href)}" target="_blank" rel="noopener noreferrer">${esc(text)}</a>`;
  const list = items => (items.length ? `<ul class="xlist">${items.map(x => `<li>${x}</li>`).join('')}</ul>` : '');

  const tickets = section('rTickets', t('Tickets für Sehenswürdigkeiten'));
  sections.push(s => {
    const top = api.topSights(s.d.pois, s.d.geo);
    const hint = t('Reine Suchlinks zu zwei Anbietern, ohne Provision. Oft ist es an der Kasse oder auf der offiziellen Seite günstiger.');
    const none = t('Hier kennt OpenStreetMap keine passenden Sehenswürdigkeiten mit Wikidata-Eintrag.');
    tickets.innerHTML = top.length ? `<p class="hint">${hint}</p>` + list(top.map(p => {
      const l = api.ticketLinks(`${p.name} ${s.city}`);
      return `<b>${esc(p.name)}</b> · ${link(l.gyg, 'GetYourGuide')} · ${link(l.viator, 'Viator')}`;
    })) : `<p class="hint">${none}</p>`;
  });

  function render() {
    const s = state();
    box.hidden = !s;
    if (s) for (const f of sections) try { f(s); } catch (e) { console.debug(e); }
  }
  addEventListener('staymatch:render', render);
  for (const id of ['checkin', 'checkout', 'flexOn']) $(id).addEventListener('change', render);
  render();
})(typeof window !== 'undefined' ? window : globalThis);
