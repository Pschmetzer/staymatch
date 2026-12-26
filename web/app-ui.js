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
