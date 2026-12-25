  // Theme-Knopf (R6-226): Hell → Dunkel → System
  addEventListener('DOMContentLoaded', () => {
    const btn = document.getElementById('theme'), t = window.StayMatchI18n ? window.StayMatchI18n.t : s => s;
    const paint = () => {
      const c = window.smTheme.get();
      const label = c === 'light' ? t('Design: Hell (weiter zu Dunkel)') : c === 'dark' ? t('Design: Dunkel (weiter zu System)') : t('Design: System (weiter zu Hell)');
      btn.setAttribute('aria-label', label); btn.title = label; btn.textContent = c === 'light' ? '☀' : c === 'dark' ? '☾' : '◐';
    };
    btn.onclick = () => { const c = window.smTheme.get(); window.smTheme.set(c === 'light' ? 'dark' : c === 'dark' ? 'system' : 'light'); paint(); };
    paint();
  });
// Angeheftete Suchleiste (R6-315): bei offener Bildschirmtastatur läuft sie mit, sonst verdeckt sie das Eingabefeld.
(function () {
  const vv = window.visualViewport, bar = document.querySelector('.stickybar');
  if (!vv || !bar) return;
  let full = 0, width = 0; // größte gesehene Höhe je Breite (manche Browser verkleinern mit der Tastatur auch innerHeight)
  const typing = (el) => !!el && (el.tagName === 'TEXTAREA' || (el.tagName === 'INPUT' && !/^(checkbox|radio|range|button|submit)$/.test(el.type)));
  const update = () => {
    if (innerWidth !== width) { width = innerWidth; full = 0; }
    full = Math.max(full, innerHeight);
    bar.classList.toggle('kb', typing(document.activeElement) && vv.height * vv.scale < full - 150);
  };
  vv.addEventListener('resize', update); addEventListener('focusin', update); addEventListener('focusout', update);
  update();
})();
