// StayMatch Viertel-Finder: Verweise je Ergebniskarte (Erinnerung nach der Reise, Straße ansehen). Eigenes Modul, weil app.js an der Größengrenze liegt.
(function (root) {
  // Überwiegende Art eines Viertels aus den normierten Werten (0..1); unter 0,35 sticht nichts heraus
  function vibeOf(norm) {
    const n = norm || {};
    const all = { party: Math.max(n.party || 0, n.clubs || 0), chill: n.chill || 0, sights: n.sights || 0, food: n.food || 0, arts: n.arts || 0, shop: n.shop || 0 };
    const [k, v] = Object.entries(all).sort((a, b) => b[1] - a[1])[0];
    return v >= 0.35 ? k : 'mixed';
  }
  const memoryLink = (city, a, date) => '/erinnerung#' + new URLSearchParams({ c: city, a: a.name, v: vibeOf(a.norm), ...(date && { d: date }) });
  // Straße ansehen: nur Verweise. Erst ein Klick schickt die Koordinaten des Viertelpunkts an den jeweiligen Dienst.
  function streetLinks(a) {
    const lat = (+a.lat).toFixed(5), lon = (+a.lon).toFixed(5);
    return [
      ['Street View', `https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=${lat},${lon}`],
      ['Mapillary', `https://www.mapillary.com/app/?lat=${lat}&lng=${lon}&z=17`],
      ['Wikimedia Commons', `https://commons.wikimedia.org/wiki/Special:Nearby#/coord/${lat},${lon}`],
    ];
  }
  const api = { vibeOf, memoryLink, streetLinks };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  const SM = root.StayMatch, A = root.SMApp;
  if (!SM || !A || !root.document?.getElementById('results')) return;
  const { t } = root.StayMatchI18n;
  const link = (href, text) => Object.assign(document.createElement('a'), { href, textContent: text, target: '_blank', rel: 'noopener noreferrer' });
  function decorate() {
    const v = A.view(); if (!v) return;
    v.ranked.forEach((a, i) => {
      const art = document.getElementById('area-' + i); if (!art) return;
      art.querySelector('.xreise')?.remove();
      const row = Object.assign(document.createElement('div'), { className: 'xreise muted' });
      row.append(link(memoryLink(v.geo.name, a, document.getElementById('checkin').value), t('📌 Nach der Reise merken')));
      if (v.sortMode === 'local') row.append(Object.assign(document.createElement('span'), { textContent: t('🧭 Locals-Tipp {n}/100: gute Versorgung, wenig Sehenswürdigkeiten (Schätzung aus OpenStreetMap).', { n: SM.localScore(a) }) }));
      const see = document.createElement('span'); see.textContent = t('👀 Straße ansehen:'); row.append(see);
      for (const [name, href] of streetLinks(a)) { const l = link(href, name); l.setAttribute('aria-label', t('{what} für {name} öffnen', { what: name, name: a.name })); row.append(l); }
      art.append(row);
    });
  }
  addEventListener('staymatch:render', decorate);
  decorate();
})(typeof window !== 'undefined' ? window : globalThis);
