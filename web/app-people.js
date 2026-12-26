// StayMatch Viertel-Finder: Bedienzeile je Mitreisende: Reihenfolge (IDEEN 107) und Avatar (IDEEN 106). Eigenes Modul, weil app.js an der Größengrenze liegt.
// app.js ruft window.SMPeople beim Zeichnen jeder Person auf (nur bei mehreren Reisenden). Kein Netz, alles bleibt im Browser.
(function (root) {
  const t = (s, p) => root.StayMatchI18n.t(s, p);
  // Ansage für Screenreader: eine eigene Live-Region, die das Neuzeichnen der Liste überlebt
  root.StayMatchA11y = root.StayMatchA11y || (msg => {
    const doc = root.document;
    let el = doc.getElementById('saidPeople');
    if (!el) { el = doc.createElement('span'); el.id = 'saidPeople'; el.className = 'sr'; el.setAttribute('role', 'status'); doc.body.appendChild(el); }
    el.textContent = msg;
  });
  root.SMPeople = function (box, p, i, api) {
    const SM = root.StayMatch, doc = box.ownerDocument;
    // Leerer Name: „Person 3“ einsetzen, beim Verlassen des Felds und vor Enter (das baut die Liste neu)
    const name = box.querySelector('.person input');
    const fill = () => {
      if (p.name.trim()) return;
      name.value = p.name = t('Person {n}', { n: i + 1 });
      api.save();
    };
    name.addEventListener('blur', fill);
    name.addEventListener('keydown', e => { if (e.key === 'Enter') fill(); }, true);
    const line = doc.createElement('div');
    line.className = 'pline';
    // Griff: ziehen (Maus und Finger) oder mit den Pfeiltasten verschieben
    const grip = doc.createElement('button');
    grip.type = 'button';
    grip.className = 'link grip';
    grip.textContent = '⠿ ' + t('Verschieben');
    grip.setAttribute('aria-label', t('{name} verschieben: ziehen oder Pfeiltasten', { name: p.name }));
    const boxes = () => [...doc.querySelectorAll('#people .pbox')];
    const move = to => {
      if (!api.movePerson(i, to)) return false;
      doc.querySelectorAll('#people .grip')[to]?.focus();
      root.StayMatchA11y?.(t('{name} steht jetzt an Stelle {n}.', { name: p.name, n: to + 1 }));
      return true;
    };
    grip.onkeydown = e => {
      const d = e.key === 'ArrowUp' ? -1 : e.key === 'ArrowDown' ? 1 : 0;
      if (!d) return;
      e.preventDefault(); move(i + d);
    };
    // Ziel: die erste Person, deren Unterkante unter dem Zeiger liegt; darunter die letzte
    const target = y => { const all = boxes(), k = all.findIndex(b => y < b.getBoundingClientRect().bottom); return k < 0 ? all.length - 1 : k; };
    const mark = k => boxes().forEach((b, j) => b.classList.toggle('dropat', j === k && k !== i));
    let dragging = false;
    const end = () => { dragging = false; box.classList.remove('dragging'); mark(-1); };
    grip.onpointerdown = e => {
      if (e.button) return;
      dragging = true; box.classList.add('dragging'); grip.setPointerCapture?.(e.pointerId);
    };
    grip.onpointermove = e => { if (dragging) mark(target(e.clientY)); };
    grip.onpointerup = e => { if (!dragging) return; const k = target(e.clientY); end(); move(k); };
    grip.onpointercancel = end;
    line.appendChild(grip);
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
