  // Theme-Knopf (R6-226): Hell → Dunkel → System
  // R6-315: am Handy klebt die Suchleiste unten; die Bildschirmtastatur verdeckt nur den sichtbaren Ausschnitt, darum um ihre Höhe anheben
  const vv = window.visualViewport, form = document.getElementById('f');
  if (vv && form) {
    const lift = () => form.style.setProperty('--kb', `${vv.scale > 1.01 ? 0 : Math.max(0, Math.round(innerHeight - vv.height - vv.offsetTop))}px`); // gezoomt: kein Tastaturmaß
    vv.addEventListener('resize', lift); vv.addEventListener('scroll', lift); lift();
  }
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

// Knopf „Viertel finden“ (…#city): Fokus ins Stadtfeld. Erst nach den defer-Skripten, dann markiert app.js die gemerkte Stadt.
addEventListener('DOMContentLoaded', () => {
  if (location.hash !== '#city') return;
  history.replaceState(null, '', location.pathname + location.search);
  document.getElementById('city').focus();
});
