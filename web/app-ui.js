  // Theme-Knopf (R6-226): Hell → Dunkel → System
  // R6-315: am Handy klebt die Suchleiste unten; die Bildschirmtastatur verdeckt nur den sichtbaren Ausschnitt, darum um ihre Höhe anheben
  const vv = window.visualViewport, form = document.getElementById('f');
  if (vv && form) {
    const lift = () => form.style.setProperty('--kb', `${vv.scale > 1.01 ? 0 : Math.max(0, Math.round(innerHeight - vv.height - vv.offsetTop))}px`); // gezoomt: kein Tastaturmaß
    vv.addEventListener('resize', lift); vv.addEventListener('scroll', lift); lift();
  }
  addEventListener('DOMContentLoaded', () => {
    // Ortssuche zwischenspeichern: erst jetzt, damit die Hülle außen um die Anzeige „Gerade kontaktiert“ liegt (Treffer melden nichts)
    if (window.SMCache?.geoCache) window.fetch = window.SMCache.geoCache(window.fetch.bind(window));
    const btn = document.getElementById('theme'), t = window.StayMatchI18n ? window.StayMatchI18n.t : s => s;
    const paint = () => {
      const c = window.smTheme.get();
      const label = c === 'light' ? t('Design: Hell (weiter zu Dunkel)') : c === 'dark' ? t('Design: Dunkel (weiter zu System)') : t('Design: System (weiter zu Hell)');
      btn.setAttribute('aria-label', label); btn.title = label; btn.textContent = c === 'light' ? '☀' : c === 'dark' ? '☾' : '◐';
    };
    btn.onclick = () => { const c = window.smTheme.get(); window.smTheme.set(c === 'light' ? 'dark' : c === 'dark' ? 'system' : 'light'); paint(); };
    paint();
    // Hinweis am Teilen-Knopf (IDEEN 685): steht hier, weil er ohne Eingriff in app.html auskommt
    const share = document.getElementById('share'), after = document.getElementById('shareHint');
    if (share && after) {
      const names = document.createElement('div'); names.className = 'hint'; names.id = 'shareNames';
      names.textContent = t('Nur Vornamen oder Spitznamen eintragen, der Link ist für alle lesbar.');
      after.after(names); share.setAttribute('aria-describedby', 'shareHint shareNames');
    }
    // Info-Fenster „Datenquellen und Grenzen“: <dialog> bringt Fokusfalle, Esc und Fokus zurück zum Knopf selbst mit
    const dlg = document.getElementById('srcDlg');
    document.getElementById('srcBtn').onclick = () => { if (dlg.showModal) dlg.showModal(); else dlg.setAttribute('open', ''); };
    dlg.onclick = e => { // Klick neben das Fenster (auch der Innenrand meldet das <dialog> als Ziel, daher die Lage prüfen)
      const r = dlg.getBoundingClientRect();
      if (e.target === dlg && (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom)) dlg.close();
    };
  });

// Am Handy führt das Formular in drei Schritten durch (IDEEN 130); welche Teile sichtbar sind, regelt app.css. Suchen geht aus jedem Schritt.
(function () {
  const body = document.getElementById('formBody'), nav = document.getElementById('stepNav');
  if (!body || !nav) return;
  const btns = [...nav.querySelectorAll('button')], back = document.getElementById('stepBack'), next = document.getElementById('stepNext');
  function show(n) {
    body.dataset.cur = n;
    btns.forEach(b => b.dataset.s == n ? b.setAttribute('aria-current', 'step') : b.removeAttribute('aria-current'));
    back.hidden = n == 1; next.hidden = n == btns.length;
  }
  function go(n) { show(n); btns[n - 1].focus({ preventScroll: true }); nav.scrollIntoView({ block: 'nearest' }); }
  nav.addEventListener('click', e => { const b = e.target.closest('button'); if (b) show(+b.dataset.s); });
  back.onclick = () => go(+body.dataset.cur - 1); next.onclick = () => go(+body.dataset.cur + 1);
  // Vor einem Sprung in ein Feld: den Schritt zeigen, in dem es steht
  window.smShowStep = el => { const s = el && el.closest('[data-step]'); if (s) show(+s.dataset.step); };
  show(1);
})();

// Knopf „Viertel finden“ (…#city): Fokus ins Stadtfeld. Erst nach den defer-Skripten, dann markiert app.js die gemerkte Stadt.
addEventListener('DOMContentLoaded', () => {
  if (location.hash !== '#city') return;
  history.replaceState(null, '', location.pathname + location.search);
  window.smShowStep?.(document.getElementById('city'));
  document.getElementById('city').focus();
});
