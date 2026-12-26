// StayMatch – liest Unterkünfte aus einer Booking.com-Suchseite. Gleiche Schnittstelle wie StayMatchParse: parseSearch(doc).
// Ungeprüft live: Die data-testid-Namen stammen nicht aus einer gespeicherten echten Seite.
(function (root) {
  const H = root.StayMatchParsePortal || (typeof require === 'function' ? (require('./parse-portal.js'), root.StayMatchParsePortal) : null);
  const HOSTS = /(^|\.)booking\.com$/;
  const PHOTOS = /(^|\.)bstatic\.com$/;
  const BASE = 'https://www.booking.com';
  const NIGHTS = /\d+\s*(?:Nacht|Nächte|night|nuit|noche|nott|nacht)/i;
  const INCL = /inkl|includes|including|compris|incluye|includ|inclusief/i;
  const EXCL = /^\+|zzgl|plus|not included|nicht enthalten/i;

  function card(el, base) {
    const link = H.first(el, ['a[data-testid="title-link"]', 'a[href*="/hotel/"]']);
    const url = link && H.cleanUrl(link.getAttribute('href'), base, HOSTS);
    const id = url?.path.match(/^\/hotel\/([a-z]{2}\/[^/.]+)/)?.[1];
    if (!id) return null;
    // Zeilen der Bewertung: „8,6“, „Hervorragend“, „1.234 Bewertungen“; die Note ist die Zeile, die nur eine Zahl ist
    const score = H.first(el, ['[data-testid="review-score"]']);
    const num = score && (H.lines(score).find(l => /^\d{1,2}(?:[.,]\d)?$/.test(l)) || H.text(score).match(/\b\d{1,2}[.,]\d\b/)?.[0]);
    const taxes = H.text(H.first(el, ['[data-testid="taxes-and-charges"]']));
    const units = H.lines(H.first(el, ['[data-testid="recommended-units"]']));
    return H.listing({
      portal: 'booking', id, url: url.href,
      title: H.text(H.first(el, ['[data-testid="title"]'])),
      kind: units[0],
      locality: H.text(H.first(el, ['[data-testid="address"]'])).split(',')[0],
      rating: num ? H.fromTen(num) : null,
      reviewCount: score ? H.count(H.text(score)) : null,
      priceLine: H.text(H.first(el, ['[data-testid="price-and-discounted-price"]'])),
      // Booking nennt den Betrag für den ganzen Zeitraum, daneben „3 Nächte, 2 Erwachsene“
      isTotal: NIGHTS.test(H.text(H.first(el, ['[data-testid="price-for-x-nights"]']))) ? true : null,
      feesIncluded: !taxes ? null : EXCL.test(taxes) ? false : INCL.test(taxes) ? true : null,
      cardLines: H.lines(el), photos: H.images(el, PHOTOS),
    });
  }

  function parseSearch(doc) {
    const base = doc.location?.origin?.startsWith('https://') ? doc.location.origin : BASE;
    return H.unique([...doc.querySelectorAll('[data-testid="property-card"]')].map(el => card(el, base)));
  }

  root.StayMatchParseBooking = { parseSearch };
  if (typeof module === 'object' && module.exports) module.exports = root.StayMatchParseBooking;
})(typeof window !== 'undefined' ? window : globalThis);
