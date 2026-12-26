// StayMatch Viertel-Finder: Bedienzeile je Mitreisende (Avatar, IDEEN 106). Eigenes Modul, weil app.js an der Größengrenze liegt.
// app.js ruft window.SMPeople beim Zeichnen jeder Person auf (nur bei mehreren Reisenden). Kein Netz, alles bleibt im Browser.
(function (root) {
  const t = (s, p) => root.StayMatchI18n.t(s, p);
  root.SMPeople = function (box, p, i, api) {
    const SM = root.StayMatch, doc = box.ownerDocument;
    const line = doc.createElement('div');
    line.className = 'pline';
    const label = doc.createElement('label');
    label.textContent = t('Avatar') + ' ';
    const sel = doc.createElement('select');
    sel.className = 'avatar';
    sel.setAttribute('aria-label', t('Avatar von {name}', { name: p.name }));
    for (const a of ['', ...SM.AVATARS]) {
      const o = doc.createElement('option');
      o.value = a; o.textContent = a || t('keiner'); o.selected = a === (p.av || '');
      sel.appendChild(o);
    }
    sel.onchange = () => {
      sel.value ? p.av = sel.value : delete p.av;
      api.save(); api.renderPeople();
      doc.querySelectorAll('#people .avatar')[i]?.focus();
    };
    label.appendChild(sel);
    line.appendChild(label);
    box.appendChild(line);
  };
})(typeof window !== 'undefined' ? window : globalThis);
