// Theme vor dem ersten Zeichnen (R6-226): 'light' (Standard), 'dark' oder 'system'; data-theme ist immer die aufgelöste Farbe
(function () {
  const dark = window.matchMedia && matchMedia('(prefers-color-scheme: dark)');
  let choice = 'light'; try { const s = localStorage.getItem('sm_theme'); if (s === 'dark' || s === 'system') choice = s; } catch {}
  const apply = () => {
    const d = choice === 'system' ? !!(dark && dark.matches) : choice === 'dark';
    document.documentElement.dataset.theme = d ? 'dark' : 'light';
    const m = document.querySelector('meta[name="theme-color"]'); if (m) m.content = d ? '#0b0b0d' : '#ffffff';
  };
  if (dark && dark.addEventListener) dark.addEventListener('change', apply);
  window.smTheme = { get: () => choice, set: c => { choice = c; try { localStorage.setItem('sm_theme', c); } catch {} apply(); } };
  apply();
})();
