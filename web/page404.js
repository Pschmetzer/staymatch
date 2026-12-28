  // Englisch für /en/… und nicht-deutsche Browser (keine Umleitung, nur Text und Startseiten-Link)
  const en = /^\/en(\/|$)/.test(location.pathname) || !/^de\b/i.test(navigator.language || '');
  if (en) {
    document.documentElement.lang = 'en'; document.title = 'Page not found · StayMatch';
    document.getElementById('skip').textContent = 'Skip to content';
    document.getElementById('mainnav').setAttribute('aria-label', 'Main navigation');
    document.getElementById('logo').setAttribute('href', '/en');
    Object.assign(document.getElementById('nav-finder'), { href: '/en/app', textContent: 'Neighborhood finder' });
    Object.assign(document.getElementById('nav-cities'), { href: '/en/cities', textContent: 'Cities' });
    document.getElementById('lead').textContent = 'This neighborhood doesn’t exist here.';
    Object.assign(document.getElementById('home'), { href: '/en', textContent: 'Go to home page' });
    Object.assign(document.getElementById('finder'), { href: '/en/app#city', textContent: 'Neighborhood finder' });
    document.getElementById('cities-head').textContent = 'Neighborhoods by city';
    Object.assign(document.getElementById('allcities'), { href: '/en/cities', textContent: 'All cities' });
    Object.assign(document.getElementById('imprint'), { textContent: 'Legal notice (German)', hreflang: 'de' });
    Object.assign(document.getElementById('privacy'), { href: '/en/privacy', textContent: 'Privacy policy' });
  }
  // Ausweg für alle: Links zu den Stadtseiten, englisch unter /en/cities
  const cities = { amsterdam: 'Amsterdam', antwerpen: 'Antwerpen', barcelona: 'Barcelona', berlin: 'Berlin', bologna: 'Bologna', brussel: 'Brüssel', budapest: 'Budapest', lissabon: 'Lissabon', madrid: 'Madrid', malaga: 'Málaga', palma: 'Palma', paris: 'Paris', prag: 'Prag', rom: 'Rom', salzburg: 'Salzburg', warschau: 'Warschau', wien: 'Wien', zurich: 'Zürich' };
  const english = { antwerpen: ['antwerp', 'Antwerp'], brussel: ['brussels', 'Brussels'], lissabon: ['lisbon', 'Lisbon'], malaga: ['malaga', 'Málaga'], prag: ['prague', 'Prague'], rom: ['rome', 'Rome'], warschau: ['warsaw', 'Warsaw'], wien: ['vienna', 'Vienna'], zurich: ['zurich', 'Zurich'] };
  const link = (slug) => {
    const [path, name] = en ? english[slug] || [slug, cities[slug]] : [slug, cities[slug]];
    return Object.assign(document.createElement('a'), { href: (en ? '/en/cities/' : '/staedte/') + path, textContent: name });
  };
  const list = document.querySelector('#cities ul');
  list.prepend(...Object.keys(cities).map((slug) => { const li = document.createElement('li'); li.append(link(slug)); return li; }));
  // Falsch getippte Stadtseite (/staedte/lisbon): „Meintest du Lissabon?“
  (() => {
    const m = /^\/staedte\/([^/?#]+)/.exec(location.pathname); if (!m) return;
    const alias = { lisbon: 'lissabon', lisboa: 'lissabon', prague: 'prag', praha: 'prag', rome: 'rom', roma: 'rom', vienna: 'wien', brussels: 'brussel', bruessel: 'brussel', bruxelles: 'brussel', warsaw: 'warschau', warszawa: 'warschau', antwerp: 'antwerpen', zuerich: 'zurich' };
    const dist = (a, b) => { const d = Array.from({ length: b.length + 1 }, (_, i) => i); for (let i = 1; i <= a.length; i++) { let p = d[0]; d[0] = i; for (let j = 1; j <= b.length; j++) { const t = d[j]; d[j] = Math.min(d[j] + 1, d[j - 1] + 1, p + (a[i - 1] === b[j - 1] ? 0 : 1)); p = t; } } return d[b.length]; };
    const q = decodeURIComponent(m[1]).toLowerCase().replace(/\.html$/, '');
    let best = alias[q], score = 0;
    if (!best) [best, score] = Object.keys(cities).map((k) => [k, dist(q, k)]).sort((x, y) => x[1] - y[1])[0];
    if (score > 3) return;
    const p = document.getElementById('guess');
    p.append(en ? 'Did you mean ' : 'Meintest du ', link(best), '?'); p.hidden = false;
  })();
