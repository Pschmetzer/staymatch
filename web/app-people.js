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
  // „Ab wann schläfst du?“ (IDEEN 821): daraus rechnet scoring.js die Lärm-Empfindlichkeit, sonst entscheidet der Typ
  const beds = () => [['', t('egal (der Typ entscheidet)')], ['21', t('vor 22 Uhr')], ['22', t('22 Uhr')], ['23', t('23 Uhr')], ['0', t('Mitternacht')], ['1', t('1 Uhr')], ['2', t('2 Uhr oder später')]];
  root.SMSleep = function (box, p, i, api) {
    const doc = box.ownerDocument, label = doc.createElement('label'), sel = doc.createElement('select');
    label.className = 'bedline';
    label.textContent = (api.solo ? t('Ab wann schläfst du?') : t('Ab wann schläft {name}?', { name: p.name })) + ' ';
    sel.className = 'bedtime';
    for (const [v, text] of beds()) {
      const o = doc.createElement('option');
      o.value = v; o.textContent = text; o.selected = v === String(p.bed ?? '');
      sel.appendChild(o);
    }
    sel.onchange = () => {
      sel.value === '' ? delete p.bed : p.bed = +sel.value;
      api.save(); api.renderPeople();
      doc.querySelectorAll('#people .bedtime')[i]?.focus();
    };
    label.appendChild(sel);
    box.appendChild(label);
  };
  // Doppelte Namen nummerieren (IDEEN 657): „Lena“ gibt es schon → „Lena 2“. Groß/klein zählt nicht als Unterschied.
  const key = n => String(n).trim().toLowerCase();
  root.SMUniqueName = function (name, others) {
    const taken = new Set(others.map(o => key(o.name)));
    if (!key(name) || !taken.has(key(name))) return name;
    const base = String(name).trim().replace(/\s+\d+$/, '').slice(0, 37); // „Person 2“ → „Person 3“, nicht „Person 2 2“
    for (let n = 2; ; n++) if (!taken.has(key(`${base} ${n}`))) return `${base} ${n}`;
  };
  // Typ als Emoji-Knöpfe (IDEEN 655): eine Radiogruppe (Pfeiltasten), die die unsichtbare Auswahlliste bedient
  root.SMTypes = function (box, sel, name) {
    const doc = box.ownerDocument, group = doc.createElement('div');
    group.className = 'types';
    group.setAttribute('role', 'radiogroup');
    group.setAttribute('aria-label', t('Typ von {name}', { name }));
    const options = [...sel.options];
    const pick = k => { sel.value = options[k].value; sel.onchange({ target: sel }); };
    options.forEach((o, k) => {
      const b = doc.createElement('button'), label = o.textContent;
      b.type = 'button';
      b.textContent = label.split(' ')[0];
      b.title = label;
      b.dataset.type = o.value;
      b.setAttribute('role', 'radio');
      b.setAttribute('aria-label', label.slice(label.indexOf(' ') + 1));
      b.setAttribute('aria-checked', String(o.selected));
      b.tabIndex = o.selected ? 0 : -1;
      b.onclick = () => pick(k);
      b.onkeydown = e => {
        const d = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 0;
        if (!d) return;
        e.preventDefault();
        const n = (k + d + options.length) % options.length, all = [...group.children];
        all[n].focus(); pick(n); // der Fokus steht vor dem Neuzeichnen auf dem neuen Knopf und bleibt dort
      };
      group.appendChild(b);
    });
    sel.hidden = true;
    box.appendChild(group);
  };
  root.SMPeople = function (box, p, i, api) {
    const SM = root.StayMatch, doc = box.ownerDocument;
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
