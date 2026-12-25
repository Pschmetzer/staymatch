  // Theme vor dem ersten Zeichnen: eigene Wahl, sonst bewusst Hell (Standard seit #41), nicht das System
  document.documentElement.classList.add('js');
  let t = 'light'; try { const s = localStorage.getItem('sm_theme'); if (s === 'light' || s === 'dark') t = s; else if (s === 'system' && matchMedia('(prefers-color-scheme: dark)').matches) t = 'dark'; } catch {}
  document.documentElement.dataset.theme = t;
