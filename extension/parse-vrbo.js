// StayMatch – liest Unterkünfte aus einer Vrbo-Suchseite (FeWo-direkt ist dieselbe Plattform). Gleiche Schnittstelle: parseSearch(doc).
// Ungeprüft live: Die Selektoren stammen nicht aus einer gespeicherten echten Seite; Preis und Note kommen aus den Textzeilen.
(function (root) {
  const H = root.StayMatchParsePortal || (typeof require === 'function' ? (require('./parse-portal.js'), root.StayMatchParsePortal) : null);
  const HOSTS = /(^|\.)(vrbo\.com|fewo-direkt\.de)$/;
  const PHOTOS = /(^|\.)(trvl-media\.com|vrbo\.com)$/;
  const BASE = 'https://www.vrbo.com';
  const MONEY = /(?:€|\$|£|CHF)\s?\d|\d\s?(?:€|\$|£|CHF)/;
  const TOTAL = /total|gesamt|for \d+ nights?|für \d+ N[aä]cht/i;
  const NIGHT = /night|Nacht/i;

  function card(el, base) {
    const link = H.first(el, ['a[data-stid="open-hotel-information"]', 'a[href]']);
    const url = link && H.cleanUrl(link.getAttribute('href'), base, HOSTS);
    // „/1234567“, „/1234567ha“ oder „/…/p1234567vb“
    const id = url?.path.match(/\/p?(\d{5,12}(?:[a-z]{2})?)(?:\/|$)/)?.[1];
    if (!id) return null;
    const lines = H.lines(el), all = lines.join('\n');
    const money = lines.filter(l => MONEY.test(l));
    const priceLine = money.find(l => TOTAL.test(l)) || money.find(l => NIGHT.test(l)) || money[0] || '';
    const score = all.match(/(\d{1,2}(?:[.,]\d)?)\s*(?:\/\s*10|out of 10|von 10)/i);
    return H.listing({
      portal: 'vrbo', id, url: url.href,
      title: H.text(H.first(el, ['[data-stid="content-hotel-title"]', 'h3', 'h2'])),
      kind: null, locality: null,
      rating: score ? H.fromTen(score[1]) : null,
      reviewCount: H.count(all),
      priceLine,
      // „gesamt“ und „pro Nacht“ können auch in der Zeile darunter stehen
      isTotal: unit(priceLine) ?? unit(lines[lines.indexOf(priceLine) + 1] || ''),
      feesIncluded: /(?:includes|inkl\.?|inklusive)[^\n]{0,20}(?:fees|taxes|Gebühren|Steuern)/i.test(all) ? true : null,
      cardLines: lines, photos: H.images(el, PHOTOS),
    });
  }
  const unit = s => (TOTAL.test(s) ? true : NIGHT.test(s) ? false : null);

  function parseSearch(doc) {
    const base = doc.location?.origin?.startsWith('https://') ? doc.location.origin : BASE;
    const cards = doc.querySelectorAll('[data-stid="lodging-card-responsive"]');
    return H.unique([...(cards.length ? cards : doc.querySelectorAll('[data-stid="property-listing"]'))].map(el => card(el, base)));
  }

  root.StayMatchParseVrbo = { parseSearch };
  if (typeof module === 'object' && module.exports) module.exports = root.StayMatchParseVrbo;
})(typeof window !== 'undefined' ? window : globalThis);
