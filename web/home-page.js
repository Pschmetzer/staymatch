// Skript beider Startseiten (index.html, en.html); die Texte wählt <html lang>.
  const T = {
    de: { nights: n => n === 1 ? '1 Nacht' : n + ' Nächte', newTab: d => `Öffnet die normale Suche auf ${d} in einem neuen Tab.`, themeLight: 'Design: Hell (weiter zu Dunkel)', themeDark: 'Design: Dunkel (weiter zu System)', themeSystem: 'Design: System (weiter zu Hell)', copy: 'Kopieren', copyName: u => u + ' kopieren', copied: 'Kopiert ✓', copyKey: 'Markiert: Strg+C drücken', badDates: 'Die Abreise muss nach der Anreise liegen.', afterSearch: 'Mit dem Plugin siehst du dort sofort die Top 3.', getPlugin: 'Plugin holen', airbnb: 'airbnb.de', dec: ',', shareLaptop: 'Link für den Laptop teilen', noZip: b => `${b} kann die Plugin-ZIP nicht installieren. Öffne diese Seite am Computer in Chrome, Edge oder Brave.`,
      stars: (b, p) => `Gewichtet: ${b} Sterne → ${p} von 100 Sterne-Punkten`, fair: (m, a, t) => `0,6 × ${m} (schwächster Wert) + 0,4 × ${a} (Schnitt) = ${t}`, top: (n, s) => `Vorne: ${n} mit ${s} Punkten.`, noOne: 'Niemand ausgewählt.',
      done: (n, of) => `${n} von ${of} erledigt`, lcOk: h => `✓ ${h} ist eine Airbnb-Adresse.`, lcWarn: h => `⚠ ${h} ist keine Airbnb-Adresse.`, lcBad: 'Das sieht nicht wie ein Link aus.', linkCopied: 'Link kopiert ✓' },
    en: { nights: n => n === 1 ? '1 night' : n + ' nights', newTab: d => `Opens the regular search on ${d} in a new tab.`, themeLight: 'Theme: light (next: dark)', themeDark: 'Theme: dark (next: system)', themeSystem: 'Theme: system (next: light)', copy: 'Copy', copyName: u => 'Copy ' + u, copied: 'Copied ✓', copyKey: 'Selected: press Ctrl+C', badDates: 'Check-out must be after check-in.', afterSearch: 'With the extension you see the top 3 right there.', getPlugin: 'Get the extension', airbnb: 'airbnb.com', dec: '.', shareLaptop: 'Share the link for your laptop', noZip: b => `${b} can't install the extension ZIP. Open this page on a computer in Chrome, Edge or Brave.`,
      stars: (b, p) => `Weighted: ${b} stars → ${p} of 100 star points`, fair: (m, a, t) => `0.6 × ${m} (lowest) + 0.4 × ${a} (average) = ${t}`, top: (n, s) => `In front: ${n} with ${s} points.`, noOne: 'Nobody selected.',
      done: (n, of) => `${n} of ${of} done`, lcOk: h => `✓ ${h} is an Airbnb address.`, lcWarn: h => `⚠ ${h} is not an Airbnb address.`, lcBad: "That doesn't look like a link.", linkCopied: 'Link copied ✓' }
  }[document.documentElement.lang === 'en' ? 'en' : 'de'];
  const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];

  // Hell → Dunkel → System (wie in der App): eigene Wahl merken, Beschriftung, Browserleisten-Farbe und Fotos mitziehen
  (() => {
    const root = document.documentElement, btn = $('#theme'), dark = matchMedia('(prefers-color-scheme: dark)');
    let choice = 'light'; try { const s = localStorage.getItem('sm_theme'); if (s === 'dark' || s === 'system') choice = s; } catch {}
    const paint = () => {
      const t = choice === 'system' ? (dark.matches ? 'dark' : 'light') : choice;
      root.dataset.theme = t;
      const name = choice === 'system' ? 'themeSystem' : choice === 'dark' ? 'themeDark' : 'themeLight';
      btn.setAttribute('aria-label', T[name]); btn.title = T[name]; btn.textContent = choice === 'system' ? '◐' : choice === 'dark' ? '☾' : '☀';
      $$('meta[name="theme-color"]').forEach(m => { m.content = t === 'light' ? '#ffffff' : '#0b0b0d'; });
      const scheme = $('meta[name="color-scheme"]'); if (scheme) scheme.content = t;
      // Helle Seite: helle Fotos (media/*-hell-*), dunkle Seite: die abendlichen Originale.
      // Das Schlussbild liegt unter einem dunklen Overlay und bleibt in beiden Modi das Original.
      $$('picture.photo').forEach(pic => $$('source, img', pic).forEach(el => {
        for (const a of ['srcset', 'src']) {
          const v = el.getAttribute(a); if (!v) continue;
          const plain = v.replace(/media\/(laptop|gepaeck)-hell-/g, 'media/$1-');
          const next = t === 'light' ? plain.replace(/media\/(laptop|gepaeck)-/g, 'media/$1-hell-') : plain;
          if (next !== v) el.setAttribute(a, next); // auch ein gleicher Wert stößt die Bildauswahl neu an
        }
      }));
    };
    btn.addEventListener('click', () => {
      choice = choice === 'light' ? 'dark' : choice === 'dark' ? 'system' : 'light';
      try { localStorage.setItem('sm_theme', choice); } catch {}
      paint();
    });
    if (dark.addEventListener) dark.addEventListener('change', () => { if (choice === 'system') paint(); });
    paint();
  })();

  // Adresse der Airbnb-Suche aus dem Schnellstart, ohne Seite prüfbar (R6-500). Ohne Stadt null.
  // Wie airbnbUrl (scoring.js): 1 bis 16 Gäste insgesamt, Budget in Euro. Abreise nur, wenn sie nach der Anreise liegt.
  function airbnbSearchUrl({ domain, city, checkin, checkout, adults, children, maxPrice }) {
    const place = String(city || '').trim(); if (!place) return null;
    const q = new URLSearchParams(), ad = Math.max(1, Math.min(16, Math.floor(Number(adults)) || 1));
    if (checkin) q.set('checkin', checkin);
    if (checkout && (!checkin || checkout > checkin)) q.set('checkout', checkout);
    q.set('adults', ad);
    const kids = Math.max(0, Math.min(16 - ad, Math.floor(Number(children)) || 0)), max = Math.min(99999, Math.floor(Number(maxPrice)) || 0);
    if (kids) q.set('children', kids);
    if (max > 0) { q.set('price_max', max); q.set('currency', 'EUR'); }
    return `https://www.${domain}/s/${encodeURIComponent(place)}/homes?${q}`;
  }

  // Schnellstart: öffnet die normale Airbnb-Suche (URL-Format nicht offiziell dokumentiert)
  // und gibt die Eingaben an alle Viertel-Finder-Links weiter (Deeplink /app?c=…&i=…&o=…&n=…&k=…&b=…).
  (() => {
    const form = $('#quick'), ci = $('#qci'), co = $('#qco'), out = $('#qnights'), city = form.elements.query, ad = form.elements.adults;
    // Airbnb-Domain nach der Browser-Region vorschlagen (de-AT → airbnb.at), ohne Region die der Seitensprache; wählbar
    const dom = $('#qdom'), region = (/-([a-z]{2})\b/i.exec(navigator.language || '') || [])[1];
    const byRegion = { DE: 'de', AT: 'at', CH: 'ch', GB: 'co.uk', US: 'com', FR: 'fr', ES: 'es', IT: 'it', NL: 'nl', PT: 'pt', PL: 'pl', BE: 'be', DK: 'dk', SE: 'se', NO: 'no', FI: 'fi', IE: 'ie', GR: 'gr', CZ: 'cz', AU: 'com.au', CA: 'ca', NZ: 'co.nz', MX: 'mx', BR: 'com.br', RO: 'com.ro', HU: 'hu', KR: 'co.kr', JP: 'jp', TR: 'com.tr', AR: 'com.ar', CL: 'cl', SG: 'com.sg', IN: 'co.in', IS: 'is', AE: 'ae' }[String(region).toUpperCase()];
    const pick = d => { if (![...dom.options].some(o => o.value === d)) dom.add(new Option(d)); dom.value = d; };
    pick(byRegion ? 'airbnb.' + byRegion : T.airbnb);
    const iso = d => new Date(d.getTime() - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 10);
    const today = iso(new Date());
    ci.min = today; co.min = today;
    // Eingaben nur für diesen Tab merken (zurück vom Airbnb-Tab, Neuladen)
    try {
      const s = JSON.parse(sessionStorage.getItem('sm_quick') || '{}');
      if (s.c) city.value = s.c;
      if (s.i >= today) ci.value = s.i;
      if (s.o > (ci.value || today)) co.value = s.o;
      if (s.n) ad.value = s.n;
      if (s.k) form.elements.children.value = s.k;
      if (s.b) form.elements.price_max.value = s.b;
      if (s.d && /^airbnb\.[a-z.]+$/.test(s.d)) pick(s.d);
      if (s.k || s.b) $('.qmore').open = true;
    } catch {}
    const plusDays = (v, n) => { const d = new Date(v + 'T12:00'); d.setDate(d.getDate() + n); return iso(d); };
    ci.addEventListener('change', () => {
      if (ci.value && (!co.value || co.value <= ci.value)) co.value = plusDays(ci.value, 3);
    });
    // Schnellwahl: Freitag bis Sonntag. Ist heute Freitag, gilt bewusst der Freitag in einer Woche (Anreise am selben Tag ist selten buchbar). „Wochenende danach“ = eine Woche später.
    $$('[data-wknd]').forEach(b => b.addEventListener('click', () => {
      const d = new Date(today + 'T12:00'); d.setDate(d.getDate() + ((5 - d.getDay() + 7) % 7 || 7) + 7 * Number(b.dataset.wknd));
      ci.value = iso(d); co.value = plusDays(ci.value, 2); sync();
    }));
    let shown = null;
    const say = (key, ...parts) => { if (key !== shown) { shown = key; out.replaceChildren(...parts); } };
    const sync = () => {
      if (ci.value) co.min = ci.value;
      const bad = !!(co.value && ci.value && co.value <= ci.value);
      co.toggleAttribute('aria-invalid', bad); if (bad) co.setAttribute('aria-invalid', 'true');
      const n = ci.value && co.value && !bad ? Math.round((new Date(co.value) - new Date(ci.value)) / 864e5) : 0;
      if (bad) say('bad', T.badDates);
      else if (n > 0) say(n + dom.value, Object.assign(document.createElement('b'), { textContent: T.nights(n) }), ' · ' + T.newTab(dom.value));
      else say('0' + dom.value, T.newTab(dom.value));
      const q = new URLSearchParams(), c = city.value.trim();
      const known = $$('#cities option').some(o => o.value.toLowerCase() === c.toLowerCase());
      $('#qcityhint').hidden = !c || known;
      if (c) q.set('c', c);
      if (ci.value) q.set('i', ci.value);
      if (co.value && !bad) q.set('o', co.value);
      if (Number(ad.value) > 1) q.set('n', String(ad.value));
      const kn = Math.floor(form.elements.children.value), bn = Math.floor(form.elements.price_max.value);
      if (kn > 0) q.set('k', kn); if (bn > 0) q.set('b', bn); // Kinder, Budget pro Nacht (Übernahme in app-extra.js)
      $$('a[data-app]').forEach(a => { a.href = (document.documentElement.lang === 'en' ? '/en/app' : '/app') + (q.size ? '?' + q : '') + (a.hasAttribute('data-focus') ? '#city' : ''); });
      try { sessionStorage.setItem('sm_quick', JSON.stringify({ c, i: ci.value, o: bad ? '' : co.value, n: ad.value, k: form.elements.children.value, b: form.elements.price_max.value, d: dom.value })); } catch {}
    };
    form.addEventListener('input', sync);
    form.addEventListener('change', sync);
    form.addEventListener('submit', e => {
      e.preventDefault();
      const f = new FormData(form);
      const href = airbnbSearchUrl({ domain: dom.value, city: f.get('query'), checkin: ci.value, checkout: co.value, adults: f.get('adults'), children: f.get('children'), maxPrice: f.get('price_max') });
      if (!href) return;
      // Link statt window.open: wird von Pop-up-Blockern nicht abgefangen
      const a = Object.assign(document.createElement('a'), { href, target: '_blank', rel: 'noopener' });
      a.click();
      // Wer ohne Plugin auf Airbnb landet, sieht dort keine Top 3: kurzer Hinweis
      shown = 'sent';
      const get = Object.assign(document.createElement('a'), { href: '#plugin', textContent: T.getPlugin + ' ' });
      get.append(Object.assign(document.createElement('span'), { textContent: '↓' }));
      get.lastChild.setAttribute('aria-hidden', 'true');
      out.replaceChildren(T.afterSearch + ' ', get);
    });
    sync();
  })();

  // Plugin: passender Erweiterungs-Pfad je Browser, Kopier-Knopf, Schritte nach dem Download hervorheben
  (() => {
    const ua = navigator.userAgent, mobile = /Mobile|Android|iPhone|iPad|CriOS|FxiOS/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
    const chromium = /Chrome|Chromium|Edg\//.test(ua) && !mobile;
    if (!chromium) { const h = $('#browserhint'); if (h) h.hidden = false; }
    const sl = $('#sendlink');
    // R6-387: Am Handy nützt die ZIP nichts, jeder Download-Knopf (und die Leiste unten) teilt den Link für den Laptop
    if (mobile) $$('a[download][href$=".zip"], #mcta a').forEach(a => a.replaceWith(Object.assign(document.createElement('a'), { className: a.className + ' share-laptop', href: sl.getAttribute('href'), textContent: T.shareLaptop })));
    // Safari und Firefox (auch am iPhone und iPad): statt der ZIP ein Hinweis, je Download-Knopf einer
    const other = /Firefox\/|FxiOS\//.test(ua) ? 'Firefox' : /Safari\//.test(ua) && !/Chrome\/|Chromium\/|CriOS\/|EdgiOS\/|Android/.test(ua) ? 'Safari' : null;
    if (other) $$('a[download][href$=".zip"]').forEach(a => a.replaceWith(Object.assign(document.createElement('p'), { className: 'meta nozip', textContent: T.noZip(other) })));
    // Chromium am Computer: Hero-Knopf lädt direkt herunter und springt danach zu den Schritten
    if (chromium) $$('.hero .ctas a[href="#plugin"]').forEach(a => { a.href = 'staymatch-plugin.zip'; a.setAttribute('download', $('a[download]').getAttribute('download')); });
    if (chromium) $$('.dlhint').forEach(h => { h.hidden = false; });
    if (mobile) {
      $$('.mobile-hint, .sendlink').forEach(h => { h.hidden = false; });
      // Web-Share (Teilen-Menü: Mail, Nachrichten, AirDrop), sonst greift der mailto-Link
      if (navigator.share) $$('#sendlink, a.share-laptop').forEach(a => a.addEventListener('click', ev => { ev.preventDefault(); navigator.share({ title: sl.dataset.shareTitle, url: location.origin + location.pathname }).catch(() => {}); }));
    }
    const b = /Edg\//.test(ua) ? ['Edge', 'edge://extensions'] : navigator.brave ? ['Brave', 'brave://extensions'] : /OPR\//.test(ua) ? ['Opera', 'opera://extensions'] : /Vivaldi/.test(ua) ? ['Vivaldi', 'vivaldi://extensions'] : null;
    if (b && chromium) { $('#extbrowser').textContent = b[0]; $('#extpath').textContent = b[1]; $('#extcopy').dataset.copy = b[1]; $('#extcopy').setAttribute('aria-label', T.copyName(b[1])); }
    const status = $('#copystatus');
    $$('[data-copy]').forEach(btn => btn.addEventListener('click', async () => {
      try {
        await navigator.clipboard.writeText(btn.dataset.copy);
        btn.textContent = T.copied; status.textContent = T.copied;
      } catch {
        // Ohne Zwischenablage-Recht: Text markieren und zum Kopieren per Tastatur auffordern
        const r = document.createRange(); r.selectNodeContents($('#extpath'));
        getSelection().removeAllRanges(); getSelection().addRange(r);
        btn.textContent = T.copyKey; status.textContent = T.copyKey;
      }
      setTimeout(() => { btn.textContent = T.copy; status.textContent = ''; }, 2400);
    }));
    const steps = $('#steps');
    $$('a[download]').forEach(a => a.addEventListener('click', () => {
      setTimeout(() => {
        steps.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'center' });
        steps.classList.remove('flash'); void steps.offsetWidth; steps.classList.add('flash');
      }, 300);
    }));
  })();

  // R6-388: Leiste am Handy (CSS: bis 480 px) erst zeigen, wenn keine Hauptaktion mehr im Bild ist
  (() => {
    if (!('IntersectionObserver' in window)) return;
    const bar = $('#mcta'), seen = new Set();
    const io = new IntersectionObserver(es => {
      es.forEach(e => seen[e.isIntersecting ? 'add' : 'delete'](e.target));
      bar.classList.toggle('off', seen.size > 0);
    });
    $$('.hero .ctas, #plugin .ctas, .final .ctas').forEach(c => io.observe(c));
  })();

  // Demos: Sterne = ratingScore (extension/rank.js), Fairness = groupScore (web/scoring.js)
  {
    const live = (els, f) => { els.forEach(e => e.addEventListener('input', f)); f(); };
    live([$('#sd-star'), $('#sd-n')], () => {
      const s = +$('#sd-star').value, c = +$('#sd-n').value, bay = (s * c + 4.6 * 20) / (c + 20), f = x => x.toFixed(2).replace('.', T.dec);
      $('#sd-v').textContent = f(s); $('#sd-nv').textContent = c;
      $('#sd-out').textContent = T.stars(f(bay), Math.round(Math.max(0, Math.min(1, (bay - 4.2) / .75)) * 100));
    });
    const fd = $$('#fair-demo input');
    live(fd, () => {
      const s = fd.map(i => (i.nextElementSibling.textContent = i.value, +i.value)), m = Math.min(...s), a = s.reduce((x, y) => x + y) / s.length;
      $('#fd-out').textContent = T.fair(m, Math.round(a), Math.round(.6 * m + .4 * a));
    });
    // Mini-Demo: angeklickte Personen → Ranking der Beispielviertel (Formel wie groupScore), alles im HTML, ohne Netz
    const who = $$('#mini-demo .who button'), list = $('#mini-demo ol'), places = $$('li', list);
    const rank = () => {
      const on = who.map((b, i) => b.getAttribute('aria-pressed') === 'true' ? i : -1).filter(i => i >= 0);
      list.hidden = !on.length; $('#md-empty').hidden = !!on.length;
      if (!on.length) { $('#md-out').textContent = T.noOne; return; }
      const scored = places.map(li => {
        const all = li.dataset.s.split(',').map(Number), s = on.map(i => all[i]);
        const v = Math.round(.6 * Math.min(...s) + .4 * s.reduce((x, y) => x + y) / s.length);
        $('b', li).textContent = v; $('.bar i', li).style.width = v + '%';
        return { li, v };
      }).sort((x, y) => y.v - x.v);
      list.append(...scored.map(x => x.li));
      $('#md-out').textContent = T.top($('.name', scored[0].li).textContent, scored[0].v);
    };
    who.forEach(b => b.addEventListener('click', () => { b.setAttribute('aria-pressed', String(b.getAttribute('aria-pressed') !== 'true')); rank(); }));
    // Checkliste: Häkchen nicht gespeichert, Drucken nur der Liste
    const ck = $$('#checkliste li').map(li => {
      const l = document.createElement('label'), b = l.appendChild(document.createElement('input'));
      b.type = 'checkbox'; l.append(Object.assign(document.createElement('span'), { textContent: li.textContent })); li.replaceChildren(l); return b;
    });
    live(ck, () => { $('#ck-out').textContent = T.done(ck.filter(b => b.checked).length, ck.length); });
    $('#ck-print').addEventListener('click', () => { document.documentElement.classList.add('pc'); print(); });
    addEventListener('afterprint', () => document.documentElement.classList.remove('pc'));
    // Link-Prüfung lokal gegen AIRBNB_DOMAINS (shared/core.js), nichts wird gesendet
    const D = 'de com at ch co.uk fr es it nl pt pl be dk se no fi ie gr cz com.au ca co.nz mx com.br com.ro hu co.kr jp com.tr com.ar cl com.sg co.in is ae'.split(' ').map(t => 'airbnb.' + t), lc = $('#lc-out');
    $('#lc-in').addEventListener('input', e => {
      const v = e.target.value.trim(); let h = '';
      try { h = new URL(/^[a-z][\w+.-]*:\/\//i.test(v) ? v : 'https://' + v).hostname; } catch {}
      const ok = D.some(d => h === d || h.endsWith('.' + d));
      lc.textContent = !v ? '' : !h.includes('.') ? T.lcBad : ok ? T.lcOk(h) : T.lcWarn(h); lc.className = ok ? 'ok' : 'warn';
    });
    // Teilen: Menü des Geräts, sonst Link kopieren
    $('#share').addEventListener('click', async () => {
      const url = $('link[rel=canonical]').href;
      try { if (navigator.share) return await navigator.share({ title: document.title, url }); await navigator.clipboard.writeText(url); $('#share-out').textContent = T.linkCopied; }
      catch (e) { if (e?.name !== 'AbortError') $('#share-out').textContent = url; }
    });
  }

  // FAQ-Fragen sind verlinkbar: passender Anker öffnet die Frage. Auf die Hilfe-Seite umgezogene Fragen leiten dorthin.
  (() => {
    const open = () => {
      if (/^#faq-(passt|freunde|staedte|nur-airbnb)$/.test(location.hash)) location.replace((document.documentElement.lang === 'en' ? '/en/help' : '/hilfe') + location.hash);
      const d = location.hash.length > 1 && document.getElementById(decodeURIComponent(location.hash.slice(1))); if (d && d.tagName === 'DETAILS') d.open = true; };
    open(); addEventListener('hashchange', open);
  })();

  // Sprachhinweis: dezent, keine Umleitung. DE-Seite für nicht-deutsche Browser, EN-Seite für deutsche.
  (() => {
    const de = /^de\b/i.test(navigator.language || '');
    if (de !== (document.documentElement.lang === 'de')) $$('.langhint').forEach(h => { h.hidden = false; });
  })();

  // Navigation: aktiven Abschnitt markieren; Balken füllen sich beim Scrollen; Sprachumschalter behält den Abschnitt
  let section = '';
  $$('a.lang').forEach(a => a.addEventListener('click', () => {
    const id = location.hash.slice(1) || section;
    if (id && id !== 'top') a.href = a.getAttribute('href').split('#')[0] + '#' + id;
  }));
  (() => {
    if (!('IntersectionObserver' in window)) { $$('.bars').forEach(b => b.classList.add('in')); return; }
    const links = new Map($$('.links a[href^="#"]').map(a => [a.getAttribute('href').slice(1), a]));
    const spy = new IntersectionObserver(es => es.forEach(e => {
      if (!e.isIntersecting) return;
      section = e.target.id;
      links.forEach(a => { a.classList.remove('on'); a.removeAttribute('aria-current'); });
      const a = links.get(e.target.id); if (a) { a.classList.add('on'); a.setAttribute('aria-current', 'location'); }
    }), { rootMargin: '-45% 0px -50% 0px' });
    $$('main [id]').forEach(s => { if (s.tagName === 'SECTION' || s.tagName === 'HEADER') spy.observe(s); });
    const bars = $$('.bars');
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) { bars.forEach(b => b.classList.add('in')); return; }
    const io = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } }), { threshold: .35 });
    bars.forEach(b => io.observe(b));
  })();
