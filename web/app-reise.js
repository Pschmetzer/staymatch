// StayMatch Viertel-Finder: rund um die Reise (I-246, I-257 bis I-265). Rechnungen ohne DOM (StayMatchTrip, in Node testbar),
// darunter das Panel. Zugriff auf den App-Zustand nur über window.SMApp.
(function (root) {
  const api = {};

  // ---------- Countdown ----------
  // Daten als 'JJJJ-MM-TT'. Liefert {phase: 'before'|'during'|'after', days} oder null.
  api.countdown = (checkin, checkout, today) => {
    const day = s => (/^\d{4}-\d{2}-\d{2}$/.test(s || '') ? Date.parse(s + 'T00:00:00Z') / 864e5 : NaN);
    const a = day(checkin), b = day(checkout), n = day(today);
    if (![a, b, n].every(Number.isFinite) || b <= a) return null;
    return n < a ? { phase: 'before', days: a - n } : n < b ? { phase: 'during', days: b - n } : { phase: 'after', days: n - b };
  };

  root.StayMatchTrip = api;
  if (typeof module === 'object' && module.exports) module.exports = api;

  // ---------- Panel ----------
  const doc = root.document, A = root.SMApp, SM = root.StayMatch;
  if (!doc || !A || !SM || !doc.getElementById('excluded')) return;
  const I = root.StayMatchI18n, { t } = I, esc = SM.escapeHtml;
  const $ = id => doc.getElementById(id);

  const box = doc.createElement('div'); box.id = 'reise'; box.className = 'xbox'; box.hidden = true;
  box.innerHTML = `<h2>${t('Rund um die Reise')}</h2><p id="rCount" class="rcount"></p>`;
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

  function render() {
    const s = state();
    box.hidden = !s;
    if (s) for (const f of sections) try { f(s); } catch (e) { console.debug(e); }
  }
  addEventListener('staymatch:render', render);
  for (const id of ['checkin', 'checkout', 'flexOn']) $(id).addEventListener('change', render);
  render();
})(typeof window !== 'undefined' ? window : globalThis);
