  // Theme vor dem ersten Zeichnen: eigene Wahl, sonst bewusst Hell (Standard seit #41), nicht das System
  document.documentElement.classList.add('js');
  let t = 'light'; try { const s = localStorage.getItem('sm_theme'); if (s === 'light' || s === 'dark') t = s; else if (s === 'system' && matchMedia('(prefers-color-scheme: dark)').matches) t = 'dark'; } catch {}
  document.documentElement.dataset.theme = t;
  // Browser-Grundfarbe und Adressleiste folgen der Wahl, nicht nur dem System (Metas stehen vor diesem Skript)
  const cs = document.querySelector('meta[name="color-scheme"]'); if (cs) cs.content = t;
  document.querySelectorAll('meta[name="theme-color"]').forEach(m => { m.content = t === 'light' ? '#ffffff' : '#0b0b0d'; });
