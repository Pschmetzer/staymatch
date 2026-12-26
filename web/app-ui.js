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

// Knopf „Viertel finden“ (…#city): Fokus ins Stadtfeld. Erst nach den defer-Skripten, dann markiert app.js die gemerkte Stadt.
addEventListener('DOMContentLoaded', () => {
  if (location.hash !== '#city') return;
  history.replaceState(null, '', location.pathname + location.search);
  document.getElementById('city').focus();
});
