// StayMatch – gemeinsame Teile der Parser für weitere Portale (parse-booking.js, parse-vrbo.js). Braucht parse.js.
// Die Parser liefern dieselbe Form wie StayMatchParse.parseSearch, dazu `portal` und `url`.
// Noch nicht im Manifest: das Plugin liest diese Portale noch nicht. Alle Selektoren sind ungeprüft live.
(function (root) {
  const P = root.StayMatchParse || (typeof require === 'function' ? (require('./parse.js'), root.StayMatchParse) : null);

  const text = el => (el ? String(el.innerText ?? el.textContent ?? '') : '').trim();
  const lines = el => text(el).split('\n').map(s => s.trim()).filter(Boolean);
  // erstes Element je Ersatz-Selektor
  const first = (el, selectors) => { for (const s of selectors) { const hit = el.querySelector(s); if (hit) return hit; } return null; };

  // Adresse ohne Parameter (dort stehen Tracking-Kennungen); nur https auf den Domains des Portals
  function cleanUrl(href, base, hosts) {
    try {
      const u = new URL(href, base);
      return u.protocol === 'https:' && hosts.test(u.hostname) ? { href: u.origin + u.pathname, path: u.pathname } : null;
    } catch { return null; }
  }
  const images = (card, hosts) => [...new Set([...card.querySelectorAll('img')].map(i => i.getAttribute('src') || '').filter(src => {
    try { const u = new URL(src); return u.protocol === 'https:' && hosts.test(u.hostname) && src.length < 500; } catch { return false; }
  }))].slice(0, 8);

  // Note auf unserer Skala 0–5; beide Portale zeigen 0–10
  const fromTen = s => { const v = Number(String(s).replace(',', '.')); return v > 0 && v <= 10 ? Math.round(v * 50) / 100 : null; };
  const count = s => { const m = String(s).match(/(\d{1,3}(?:[.,\u00a0\u202f ]\d{3})+|\d+)\s*(?:verified\s+|external\s+|echte\s+)?(?:Bewertung|Gästebewertung|review|avis|opinion|reseña|recensi|beoordel)/i); return m ? +m[1].replace(/\D/g, '') : null; };

  // Gemeinsame Form. priceLine: sichtbare Preiszeile; isTotal: true/false, null = Einheit nicht erkennbar
  function listing({ portal, id, url, title, kind, locality, rating, reviewCount, priceLine, isTotal, feesIncluded, cardLines, photos, badges }) {
    const px = P.priceOf(priceLine);
    return {
      portal, id: `${portal}:${id}`, url,
      title: title || kind || null, titleFallback: !title, kind: kind || null, locality: locality || null,
      rating, reviewCount, isNew: rating == null && cardLines.some(P.isNewLabel),
      totalPrice: px.amount, currency: px.currency, isTotal: isTotal === true, priceWord: isTotal != null, discounted: !!px.discounted,
      ...(feesIncluded == null ? {} : { feesIncluded }),
      lat: null, lon: null, multiUnit: false,
      ...P.details(cardLines), ...P.detailsExt(cardLines), badges: badges || [],
      image: photos[0] || null, images: photos, source: 'dom', wishlisted: null,
    };
  }
  // doppelte Karten (z. B. Liste und Karte) nur einmal
  const unique = list => [...new Map(list.filter(Boolean).map(l => [l.id, l])).values()];

  root.StayMatchParsePortal = { text, lines, first, cleanUrl, images, fromTen, count, listing, unique };
})(typeof window !== 'undefined' ? window : globalThis);
