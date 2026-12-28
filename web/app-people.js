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
  // Weitere Angaben je Person im ⚙️-Feld, unter „Gewicht“
  function tuneExtras(tune, p, i, api) {
    const after = tune?.querySelector('[data-times]')?.closest('.trow');
    if (!after) return;
    const easy = root.StayMatch.typeKey(p) === 'easy';
    const row = tune.ownerDocument.createElement('div');
    row.className = 'trow mix';
    const doc = tune.ownerDocument, label = doc.createElement('label'), sel = doc.createElement('select');
    label.textContent = t('Wie flexibel?'); label.htmlFor = sel.id = 'flex-' + i;
    sel.dataset.flexible = ''; sel.disabled = easy;
    sel.title = t('Wie stark die eigene Unzufriedenheit zählt: wenig = voll, etwas = halb, sehr = nur im Schnitt.');
    for (const [v, text] of [[0, t('wenig')], [0.5, t('etwas')], [1, t('sehr')]]) sel.add(new doc.defaultView.Option(text, String(v)));
    row.append(label, sel);
    sel.value = String(easy ? 1 : p.flex || 0);
    sel.onchange = () => { +sel.value ? p.flex = +sel.value : delete p.flex; api.save(); root.SMApp?.rescore(); };
    after.after(row);
    const stay = doc.createElement('div'), lbl = doc.createElement('label'), num = doc.createElement('input');
    stay.className = 'trow mix';
    lbl.textContent = t('Nächte dabei'); lbl.htmlFor = num.id = 'nights-' + i;
    num.type = 'number'; num.min = '1'; num.max = '60'; num.inputMode = 'numeric'; num.placeholder = t('alle'); num.value = p.nights || '';
    num.dataset.nights = '';
    num.onchange = () => { const n = Math.min(60, Math.round(+num.value)); n > 0 ? p.nights = n : delete p.nights; num.value = p.nights || ''; api.save(); root.SMApp?.rescore(); };
    stay.append(lbl, num);
    row.after(stay);
  }
  // Wunschort „Strand/Meer“ je Person (IDEEN 431), auch bei nur einer Person
  root.SMSea = function (panel, p, save) {
    const doc = panel.ownerDocument, label = doc.createElement('label'), box = doc.createElement('input'), hint = doc.createElement('p'), row = doc.createElement('div');
    box.type = 'checkbox'; box.checked = !!p.sea; box.dataset.sea = '';
    box.onchange = () => { box.checked ? p.sea = true : delete p.sea; save(); };
    label.append(box, ' ' + t('🏖️ Will ans Meer oder an den Strand'));
    row.className = 'trow mix'; row.append(label);
    hint.className = 'muted'; hint.textContent = t('Zählt den Weg (Luftlinie) zum nächsten Strand, auch an Seen und Flüssen. Gibt es in der Stadt keinen, zählt der Wunsch nicht.');
    panel.querySelector('[data-limits]').before(row, hint);
  };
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
  // neue Einträge gegen die vorhandenen und untereinander nummerieren
  root.SMNumberNames = (list, before) => list.reduce((out, p) => (out.push({ ...p, name: root.SMUniqueName(p.name, [...before, ...out]) }), out), []);
  // beim Verlassen des Namensfelds: nicht neu zeichnen, sonst ginge der Klick verloren, der das Feld verlässt
  root.SMDedupe = (input, p, people, save) => {
    const name = root.SMUniqueName(p.name, people.filter(o => o !== p));
    if (name === p.name) return;
    p.name = input.value = name; save();
    root.StayMatchA11y(t('Den Namen gab es schon, jetzt: {name}', { name }));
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
    line.className = api.solo ? 'ppair' : 'pline';
    // Paar (IDEEN 635): ein gemeinsames Profil, zählt aber als zwei Gäste (Schnitt, Budget, Betten)
    const pl = doc.createElement('label'), cb = doc.createElement('input');
    cb.type = 'checkbox'; cb.className = 'pair'; cb.checked = !!p.pair;
    cb.onchange = () => {
      cb.checked ? p.pair = true : delete p.pair;
      api.save(); api.renderPeople();
      doc.querySelectorAll('#people .pair')[i]?.focus();
    };
    pl.append(cb, ' ' + t('Paar (zwei Gäste)'));
    line.appendChild(pl);
    if (api.solo) { box.appendChild(line); return; } // allein: nichts zu sortieren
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
    tuneExtras(box.querySelector('.tune'), p, i, api);
  };

  // Auswahl „Gruppenwert“ (in app.html unter „Weitere Einstellungen“): Rechenart merken, erklären und neu werten
  const doc = root.document, sel = doc?.getElementById('gmode'), SM = root.StayMatch;
  if (!sel || !SM?.setMode) return;
  const HELP = {
    dim: () => t('Abnehmender Nutzen: Von 40 auf 60 Punkte zählt für eine Person mehr als von 80 auf 100. Jeder Wert läuft erst durch eine Wurzelkurve, dann gilt der Standard aus unzufriedenster Person und Schnitt.'),
    nash: () => t('Nash multipliziert die Zufriedenheiten aller: Ist eine Person sehr unzufrieden, fällt der Wert stark, trotzdem zählt jede Person mit. Der Standard (60/40) schaut dagegen zu 60 % nur auf die unzufriedenste Person und zu 40 % auf den Schnitt. Der Fairness-Regler wirkt hier nicht.'),
  };
  SM.useMode = v => {
    SM.setMode(v); const m = SM.getMode();
    sel.value = m;
    try { root.localStorage.setItem('sm_mode', m); } catch {}
    doc.getElementById('gmodeInfo').textContent = HELP[m] ? HELP[m]() : '';
    doc.getElementById('fairCtl').hidden = m === 'nash';
  };
  sel.onchange = () => { SM.useMode(sel.value); root.SMApp?.rescore(); };
  let saved = ''; try { saved = root.localStorage.getItem('sm_mode') || ''; } catch {}
  SM.useMode(saved);
})(typeof window !== 'undefined' ? window : globalThis);
