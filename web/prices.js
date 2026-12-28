// Echte Preislage je Viertel (B12): ersetzt die geschätzte €-Stufe, wo web/price-data.js Werte hat. Ohne Werte ändert sich nichts.
// Als eigenes Skript um annotateCentre und cardHtml gelegt, damit scoring.js unberührt bleibt (Größengrenze).
(function () {
  const SM = window.StayMatch, C = window.StayMatchCore, I = window.StayMatchI18n, data = window.StayMatchPrices;
  if (!SM || !C || !I || !data) return;
  const rows = Object.values(data.cities).flatMap(c => c.areas.map(([lat, lon, tier, median, n]) => ({ lat, lon, tier, median, n, date: c.date, currency: c.currency })));
  if (!rows.length) return;
  I.add('en', { 'Preislage {tier} aus echten Preisen: Median {p} pro Nacht für eine ganze Unterkunft im Umkreis ({n} Inserate, Stand {day}).': 'Price level {tier} from real prices: median {p} per night for an entire place nearby ({n} listings, as of {day}).' });
  const annotate = SM.annotateCentre, card = SM.cardHtml;
  SM.annotateCentre = function (areas, ...rest) {
    const out = annotate.call(this, areas, ...rest);
    for (const a of areas) {
      a.price = rows.find(x => Math.abs(x.lat - a.lat) < 0.002 && C.distM(x, a) < 150) || null;
      if (a.price) a.tier = a.price.tier;
    }
    return out;
  };
  SM.cardHtml = function (a, ...rest) {
    const html = card.call(this, a, ...rest), p = a.price;
    if (!p) return html;
    const text = I.t('Preislage {tier} aus echten Preisen: Median {p} pro Nacht für eine ganze Unterkunft im Umkreis ({n} Inserate, Stand {day}).',
      { tier: '€'.repeat(p.tier), p: `${p.median} ${SM.escapeHtml(p.currency)}`, n: p.n, day: new Date(p.date + 'T12:00:00Z').toLocaleDateString(I.locale()) });
    const source = '<a href="https://insideairbnb.com" target="_blank" rel="noopener">Inside Airbnb</a>, <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener">CC BY 4.0</a>';
    return html.replace(/<\/article>\s*$/, () => `<div class="muted">💶 ${text} ${source}</div></article>`);
  };
})();
