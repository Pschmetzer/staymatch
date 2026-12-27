// StayMatch Viertel-Finder: mehrere Reisen (IDEEN 109). Eigenes Modul, weil app.js an der Größengrenze liegt.
// Zugriff auf den App-Zustand nur über window.SMApp (app.js). Kein Netz, alles bleibt im Browser.
(function () {
  const SM = window.StayMatch, A = window.SMApp;
  if (!SM || !A) return;
  const t = window.StayMatchI18n.t, $ = id => document.getElementById(id);
  const make = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };

  // ---------- Reisen speichern, laden, löschen ----------
  const KEY = 'sm_saved_trips', MAX = 10;
  // Gespeichertes nie blind benutzen; die Formularwerte prüft applyForm beim Laden
  const trips = () => (Array.isArray(A.store.get(KEY, [])) ? A.store.get(KEY, []) : []).slice(0, MAX)
    .filter(x => x && typeof x.name === 'string' && x.form && typeof x.form === 'object' && Array.isArray(x.people) && x.people.some(SM.cleanPerson));

  const select = make('select', { id: 'trip' }), name = make('input', { id: 'tripName', maxLength: 40, autocomplete: 'off', placeholder: t('Name der Reise') });
  const saveBtn = make('button', { type: 'button', className: 'link', id: 'tripSave', textContent: t('Aktuelle Reise speichern') });
  const delBtn = make('button', { type: 'button', className: 'link', id: 'tripDel', textContent: t('Reise löschen') });
  const msg = make('p', { className: 'hint', id: 'tripMsg' });
  select.setAttribute('aria-label', t('Gespeicherte Reise laden'));
  name.setAttribute('aria-label', t('Name der Reise'));
  msg.setAttribute('role', 'status');
  const box = make('details', { id: 'trips' }, make('summary', { textContent: t('Meine Reisen') }),
    make('div', { className: 'body' }, select, make('div', { className: 'tools' }, name, saveBtn, delBtn), msg));
  const after = $('tpl') && $('tpl').closest('details');
  if (!after) return;
  after.after(box);

  let loaded = null; // zuletzt geladene oder gespeicherte Reise (Name): sie meint „Reise löschen“
  const unsure = () => { delete delBtn.dataset.sure; delBtn.textContent = t('Reise löschen'); };
  const render = () => {
    select.replaceChildren(make('option', { value: '', textContent: t('Reise wählen …') }),
      ...trips().map((x, i) => make('option', { value: String(i), textContent: x.name })));
  };
  saveBtn.onclick = () => {
    unsure();
    const form = A.formState();
    const label = (name.value.trim() || [form.c, form.i].filter(Boolean).join(' ') || t('Reise ohne Namen')).slice(0, 40);
    const list = trips(), at = list.findIndex(x => x.name === label);
    if (at < 0 && list.length >= MAX) { msg.textContent = t('Höchstens {n} Reisen. Lösch erst eine.', { n: MAX }); return; }
    const trip = { name: label, form, people: A.people(), wishes: A.wishes(), fairness: A.fair() };
    at < 0 ? list.push(trip) : list.splice(at, 1, trip);
    if (!A.store.set(KEY, list)) { msg.textContent = t('Speichern nicht möglich (privater Modus?).'); return; }
    render(); loaded = label; name.value = '';
    msg.textContent = at < 0 ? t('Reise „{name}“ gespeichert.', { name: label }) : t('Reise „{name}“ ersetzt.', { name: label });
  };
  select.onchange = () => {
    unsure();
    const x = select.value === '' ? null : trips()[+select.value];
    if (!x) return;
    const ok = A.applyShared({ people: x.people.map(SM.cleanPerson).filter(Boolean), wishes: Array.isArray(x.wishes) ? x.wishes : [], fairness: SM.cleanFairness(x.fairness), form: x.form, map: null, favs: [] },
      t('Reise „{name}“ geladen. Deine bisherigen Eingaben kannst du zurückholen.', { name: x.name }));
    select.value = ''; // dieselbe Reise lässt sich gleich nochmal laden
    if (!ok) return;
    loaded = x.name;
    msg.textContent = x.form.i && x.form.i < new Date().toISOString().slice(0, 10) ? t('Die gespeicherten Reisedaten liegen in der Vergangenheit. Zeitraum bitte prüfen.') : '';
    if ($('city').value.trim()) A.run();
  };
  delBtn.onclick = () => {
    // Ohne confirm(): erster Klick fragt nach, zweiter löscht (In-App-Browser unterdrücken Dialoge)
    const list = trips(), x = list.find(y => y.name === loaded);
    if (!x) { msg.textContent = t('Erst eine Reise laden, dann löschen.'); return; }
    if (!delBtn.dataset.sure) { delBtn.dataset.sure = '1'; delBtn.textContent = t('„{name}“ wirklich löschen?', { name: x.name }); return; }
    A.store.set(KEY, list.filter(y => y !== x)); loaded = null; unsure(); render();
    msg.textContent = t('Reise „{name}“ gelöscht.', { name: x.name });
  };
  render();
})();

// ---------- Wer den Gruppen-Link bekommt: Begrüßung, Gast-Modus, „Das bin ich“, Zurückschicken (IDEEN 829–832) ----------
// Hier statt in app.js (Größengrenze). Zugriff nur über window.SMApp; alles bleibt im Browser bzw. im Link.
(function () {
  const SM = window.StayMatch, A = window.SMApp;
  if (!SM || !A || !SM.shareRead) return;
  const I = window.StayMatchI18n, t = I.t, $ = id => document.getElementById(id);
  const make = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };
  const form = $('f');
  if (!form) return;

  const tokenOf = text => { const m = /#t=([A-Za-z0-9._-]+)/.exec(String(text)); return m ? m[1] : ''; };
  // Eigene Links merken: wer selbst geteilt hat, wird beim Neuladen nicht „eingeladen“
  const OWN = 'sm_own_links';
  const own = () => { const l = A.store.get(OWN, []); return Array.isArray(l) ? l : []; };
  const keepOwn = token => { if (token && !own().includes(token)) A.store.set(OWN, [...own(), token].slice(-10)); };
  // Wer eingeladen hat, bekommt den Link zurück: an erster Stelle steht dann der eigene Name (je Stadt gemerkt)
  const HOST = 'sm_own_hosts';
  const hosts = () => { const l = A.store.get(HOST, []); return Array.isArray(l) ? l : []; };
  const hostKey = (name, city) => `${name}|${String(city).trim().toLowerCase()}`;
  if ($('shareMsg')) new MutationObserver(() => setTimeout(() => {
    keepOwn(tokenOf(location.hash));
    if (tokenOf(location.hash)) remember(tokenOf(location.hash), { people: A.people(), form: A.formState(), wishes: A.wishes() });
    const k = hostKey(A.people()[0].name, A.formState().c);
    if (!hosts().includes(k)) A.store.set(HOST, [...hosts(), k].slice(-10));
  }, 0)).observe($('shareMsg'), { childList: true, characterData: true, subtree: true });

  const typeKeys = () => [...Object.keys(SM.PRESETS), 'quiet'];
  const typeLabel = k => k === 'quiet' ? t('🤫 Ruhig') : t(SM.PRESETS[k].label);
  const typeOf = p => SM.isQuiet(p) ? 'quiet' : p.type;
  // Ohne Emoji, für den Chat
  const typeWord = p => typeLabel(typeOf(p)).replace(/^\P{L}+/u, '');
  // „Du“ und „Person 3“ sind Platzhalter, kein Name
  const realName = n => !!n && n !== t('Du') && n !== t('Person') && !/^Person \d+$/.test(n);
  const day = d => new Date(d + 'T12:00:00Z');
  function span(i, o) {
    if (!i || !o || !(day(o) > day(i))) return '';
    const en = I.lang() === 'en';
    return new Intl.DateTimeFormat(I.locale(), { timeZone: 'UTC', day: en ? 'numeric' : '2-digit', month: en ? 'short' : '2-digit' }).formatRange(day(i), day(o));
  }
  function greeting(s) {
    const n = s.people.length;
    const what = [s.form.c, span(s.form.i, s.form.o), t('{n} Personen', { n })].filter(Boolean).join(', ');
    return realName(s.people[0].name) ? t('{name} hat dich eingeladen: {what}.', { name: s.people[0].name, what }) : t('Du wurdest eingeladen: {what}.', { what });
  }

  let card = null;
  function leave(focus) {
    if (!card) return;
    card.remove(); card = null; form.hidden = false;
    if (focus) { if ($('formBody').classList.contains('collapsed')) $('formToggle').click(); $('city').focus(); }
  }

  function welcome(s) {
    leave();
    let me = -1, ready = null; // eigener Platz in der Liste; fertiger Rücklink
    const who = make('select', { id: 'guestMe' },
      make('option', { value: '', textContent: t('Bitte wählen …') }),
      ...s.people.map((p, i) => make('option', { value: String(i), textContent: p.name })),
      make('option', { value: 'new', textContent: t('Ich stehe noch nicht drin') }));
    const name = make('input', { id: 'guestName', maxLength: 40, autocomplete: 'off', placeholder: t('Dein Name') });
    name.setAttribute('aria-label', t('Dein Name'));
    const add = make('button', { type: 'button', className: 'link', textContent: t('Mich hinzufügen') });
    const addBox = make('div', { className: 'tools', hidden: true }, name, add);
    const type = make('select', { id: 'guestType', disabled: true }, ...typeKeys().map(k => make('option', { value: k, textContent: typeLabel(k) })));
    const about = make('p', { className: 'hint' });
    const back = make('button', { type: 'button', className: 'primary', textContent: t('Zurückschicken') });
    const text = make('textarea', { readOnly: true, rows: 4, hidden: true });
    text.setAttribute('aria-label', t('Text für den Chat'));
    const done = make('div', { hidden: true }, back, text);
    const msg = make('p', { className: 'hint' });
    msg.setAttribute('role', 'status');
    const all = make('button', { type: 'button', className: 'link', textContent: t('Alle Einstellungen zeigen') });
    all.onclick = () => leave(true);
    const hi = make('h2', { id: 'guestHi', textContent: greeting(s), tabIndex: -1 });
    card = make('section', { id: 'guest', className: 'card' }, hi,
      make('label', { htmlFor: 'guestMe', textContent: t('Das bin ich') }), who, addBox,
      make('label', { htmlFor: 'guestType', textContent: t('Wähle deinen Typ') }), type, about, done, msg,
      make('div', { className: 'tools' }, all));
    card.setAttribute('aria-labelledby', 'guestHi');
    form.before(card); // die Änderungsliste (falls da) steht darüber
    form.hidden = true;

    // Der Text steht bereit, bevor jemand tippt: Teilen und Kopieren gehen nur direkt im Klick
    let run = 0, token = '';
    async function prepare() {
      const nr = ++run, p = A.people()[me];
      back.disabled = true; ready = null; text.hidden = true;
      const h = await SM.shareLink({ ...A.formState(), ...s.map, fairness: A.fair(), people: A.people(), wishes: A.wishes(), votes: window.SMExtra && window.SMExtra.votes() });
      if (nr !== run) return;
      keepOwn(h);
      token = h;
      ready = t('Ich hab mich eingetragen: {name} ist {type}. Hier der neue Stand: {link}', { name: p.name, type: typeWord(p), link: location.origin + location.pathname + '#t=' + h });
      back.disabled = false;
    }
    function show() {
      const p = A.people()[me];
      type.disabled = !p; done.hidden = !p;
      if (!p) { about.textContent = ''; return; }
      type.value = typeOf(p);
      about.textContent = typeof TYPE_D === 'undefined' ? '' : TYPE_D[type.value] || ''; // Kurzbeschreibungen aus app.js
      prepare();
    }
    who.onchange = () => {
      msg.textContent = '';
      addBox.hidden = who.value !== 'new';
      me = who.value === '' || who.value === 'new' ? -1 : +who.value;
      if (me >= 0 && A.people()[me]) A.store.set('sm_me', A.people()[me].name);
      show();
      if (who.value === 'new') name.focus();
    };
    const join = () => {
      const n = name.value.trim();
      if (!n) { msg.textContent = t('Bitte erst deinen Namen eintragen.'); name.focus(); return; }
      const list = A.people();
      if (list.length >= 30) { msg.textContent = t('Höchstens 30 Personen'); return; }
      A.setPeople([...list, { name: n, type: 'sights' }]);
      me = A.people().length - 1;
      A.store.set('sm_me', n);
      who.add(make('option', { value: String(me), textContent: n }), who.options[who.options.length - 1]);
      who.value = String(me); addBox.hidden = true; show(); type.focus();
    };
    add.onclick = join;
    name.onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); join(); } };
    // Nur die eigene Zeile ändert sich
    type.onchange = () => {
      const q = SM.typePerson(type.value);
      A.setPeople(A.people().map((p, i) => {
        if (i !== me) return p;
        const next = { ...p, type: q.type };
        delete next.type2; delete next.mix; delete next.custom;
        if (q.custom) next.custom = q.custom;
        return next;
      }));
      show();
      msg.textContent = t('Gespeichert. Jetzt zurückschicken, damit die anderen es sehen.');
    };
    back.onclick = async () => {
      if (!ready) return;
      text.value = ready; text.hidden = false;
      remember(token, { people: A.people(), form: A.formState(), wishes: A.wishes() }); // erst was zurückgeht, ist der neue Stand
      try {
        if (navigator.share) { await navigator.share({ text: ready }); msg.textContent = t('Geteilt.'); return; }
        await navigator.clipboard.writeText(ready);
        msg.textContent = t('✅ Text kopiert. Füg ihn im Gruppenchat ein.');
      } catch (e) {
        if (e && e.name === 'AbortError') return; // Teilen-Dialog geschlossen
        text.focus(); text.select(); text.scrollTop = 0;
        msg.textContent = t('Kopieren nicht möglich. Markiere den Text unten und kopiere ihn selbst.');
      }
    };
    hi.focus({ preventScroll: true });
  }

  function invited() {
    const token = tokenOf(location.hash);
    hideChanges();
    // „&demo“: das Beispiel von der Startseite ist keine Einladung
    if (!token || /&demo\b/.test(location.hash) || own().includes(token)) return;
    SM.shareRead(token).then(s => {
      if (s && s.people.length > 1 && tokenOf(location.hash) === token) markChanges(token, s);
      // Ein Link mit nur einer Person ist die eigene Suche auf einem zweiten Gerät
      if (s && s.people.length > 1 && !hosts().includes(hostKey(s.people[0].name, s.form.c)) && tokenOf(location.hash) === token) welcome(s);
    });
  }
  // ---------- Zwei Stände zusammenführen (IDEEN 833): den eigenen mit dem aus einem eingefügten Link ----------
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  const norm = n => n.trim().toLowerCase();
  const settings = p => { const c = SM.cleanPerson(p); delete c.name; for (const k of ['veto', 'must', 'soft']) c[k]?.sort(); return Object.fromEntries(Object.entries(c).sort()); };
  const cats = list => list.map(k => t(SM.CATEGORIES[k].label)).join(', ');
  function describe(p) {
    return [typeWord(p) + (p.type2 ? ` + ${typeWord({ type: p.type2 })}` : ''), p.custom && !SM.isQuiet(p) && t('eigene Regler'), p.must && t('Muss: {list}', { list: cats(p.must) }),
      p.veto && t('Nie: {list}', { list: cats(p.veto) }), p.soft && t('lieber nicht: {list}', { list: cats(p.soft) }), p.times && `×${p.times}`].filter(Boolean).join(', ');
  }
  const FIELDS = [
    { id: 'c', label: () => t('Stadt'), keys: ['c'], empty: f => !f.c, text: f => f.c },
    { id: 'd', label: () => t('Zeitraum'), keys: ['i', 'o'], empty: f => !span(f.i, f.o), text: f => span(f.i, f.o) },
    { id: 'b', label: () => t('Budget'), keys: ['b', 'bm', 'cur'], empty: f => !+f.b, text: f => `${f.b} ${SM.curCode(f.cur)} ${f.bm === 'pp' ? t('pro Person') : f.bm === 'night' ? t('pro Nacht') : t('gesamt')}` },
    { id: 'k', label: () => t('Kinder und Babys'), keys: ['k', 'y'], empty: f => !+f.k && !+f.y, text: f => `${f.k || 0} + ${f.y || 0}` },
  ];
  // Reine Gegenüberstellung: neue Personen, Widersprüche, nur hier Vorhandene
  function compare(theirs) {
    const mine = A.people(), form = A.formState(), used = new Set();
    const added = [], conflicts = [];
    theirs.people.forEach(q => {
      const i = mine.findIndex((p, j) => !used.has(j) && norm(p.name) === norm(q.name));
      if (i < 0) { added.push(q); return; }
      used.add(i);
      if (same(settings(mine[i]), settings(q))) return;
      let a = describe(mine[i]), b = describe(q);
      if (a === b) b = t('{type}, andere Feineinstellungen', { type: b });
      conflicts.push({ id: 'p' + i, label: mine[i].name, a, b, preferTheirs: false, at: i, person: q });
    });
    for (const f of FIELDS) {
      if (f.empty(theirs.form) || f.keys.every(k => String(form[k] ?? '') === String(theirs.form[k] ?? ''))) continue;
      conflicts.push({ id: f.id, label: f.label(), a: f.empty(form) ? t('nichts') : f.text(form), b: f.text(theirs.form), preferTheirs: f.empty(form), field: f });
    }
    const wishes = (theirs.wishes || []).filter(w => !A.wishes().includes(w));
    return { added, conflicts, wishes, kept: mine.filter((p, j) => !used.has(j)).map(p => p.name) };
  }

  const paste = make('textarea', { id: 'mergeText', rows: 3, placeholder: t('Link oder Chat-Nachricht mit dem Link') });
  paste.setAttribute('aria-label', t('Zweiter Stand: Link oder Chat-Nachricht mit dem Link'));
  const check = make('button', { type: 'button', className: 'link', id: 'mergeCheck', textContent: t('Vergleichen') });
  const out = make('div', { id: 'mergeOut' });
  const note = make('p', { className: 'hint', id: 'mergeMsg' });
  note.setAttribute('role', 'status');
  const mergeBox = make('details', { id: 'merge' }, make('summary', { textContent: t('Zwei Stände zusammenführen') }),
    make('div', { className: 'body' }, make('p', { className: 'hint', textContent: t('Jemand hat dir einen Link mit seinem Stand geschickt? Füg ihn hier ein, statt ihn zu öffnen. Deine Angaben bleiben, bis du etwas anderes wählst.') }), paste, check, note, out));
  const before = $('trips') || ($('tpl') && $('tpl').closest('details'));
  if (before) before.after(mergeBox);
  paste.oninput = () => { out.replaceChildren(); note.textContent = ''; };

  function apply(theirs, choice) {
    const d = compare(theirs), people = A.people().slice(), form = { ...A.formState() };
    for (const c of d.conflicts) {
      if (!(choice.has(c.id) ? choice.get(c.id) : c.preferTheirs)) continue;
      if (c.person) people[c.at] = { ...c.person, name: people[c.at].name };
      else for (const k of c.field.keys) form[k] = theirs.form[k];
    }
    d.added.forEach((q, i) => { if (choice.get('n' + i) !== false && people.length < 30) people.push(q); });
    const ok = A.applyShared({ people: people.map(SM.cleanPerson).filter(Boolean), wishes: [...A.wishes(), ...d.wishes], fairness: A.fair(), form, map: null, favs: [] },
      t('Stände zusammengeführt. Deine bisherigen Eingaben kannst du zurückholen.'));
    if (!ok) { note.textContent = t('Zusammenführen hat nicht geklappt.'); return; }
    // Stimmen aus dem zweiten Stand ergänzen, eigene bleiben
    if (theirs.votes && Object.keys(theirs.votes).length) {
      const all = { ...A.store.get('sm_votes', {}) }, q = A.cityId(form.c);
      all[q] = { ...SM.cleanVotes(theirs.votes), ...SM.cleanVotes(all[q]) };
      A.store.set('sm_votes', all);
    }
    out.replaceChildren(); paste.value = '';
    note.textContent = t('Zusammengeführt. Teil jetzt den neuen Link mit allen.');
    if ($('city').value.trim()) A.run();
  }

  function show(theirs) {
    const d = compare(theirs), choice = new Map();
    out.replaceChildren();
    if (!d.added.length && !d.conflicts.length && !d.wishes.length) { note.textContent = t('Beide Stände sind gleich.'); return; }
    note.textContent = d.conflicts.length === 1 ? t('1 Widerspruch. Wähle, was gelten soll.') : d.conflicts.length ? t('{n} Widersprüche. Wähle, was gelten soll.', { n: d.conflicts.length }) : t('Keine Widersprüche.');
    const pick = (type, name, checked, label, set) => {
      const input = make('input', { type, name, checked });
      input.onchange = () => set(input.checked);
      return make('label', { className: 'blk' }, input, ' ', label);
    };
    for (const c of d.conflicts) {
      const set = v => choice.set(c.id, v);
      out.append(make('fieldset', {}, make('legend', { textContent: c.label }),
        pick('radio', 'merge-' + c.id, !c.preferTheirs, t('bei dir: {value}', { value: c.a }), () => set(false)),
        pick('radio', 'merge-' + c.id, c.preferTheirs, t('im Link: {value}', { value: c.b }), () => set(true))));
    }
    d.added.forEach((q, i) => out.append(pick('checkbox', 'merge-new', true, t('Neu dazu: {name} ({value})', { name: q.name, value: describe(q) }), v => choice.set('n' + i, v))));
    if (d.kept.length) out.append(make('p', { className: 'hint', textContent: t('Nur bei dir, bleibt: {names}', { names: d.kept.join(', ') }) }));
    if (d.wishes.length) out.append(make('p', { className: 'hint', textContent: d.wishes.length === 1 ? t('1 Wunsch zur Unterkunft kommt dazu.') : t('{n} Wünsche zur Unterkunft kommen dazu.', { n: d.wishes.length }) }));
    const go = make('button', { type: 'button', className: 'primary', textContent: t('Zusammenführen') });
    go.onclick = () => apply(theirs, choice);
    out.append(go);
  }
  check.onclick = async () => {
    out.replaceChildren();
    const token = tokenOf(paste.value);
    if (!token) { note.textContent = paste.value.trim() ? t('Darin steckt kein StayMatch-Link (er enthält „#t=“).') : t('Füg zuerst den Link ein.'); paste.focus(); return; }
    note.textContent = t('Wird gelesen …');
    const theirs = await SM.shareRead(token);
    if (tokenOf(paste.value) !== token) return;
    if (!theirs) { note.textContent = t('Der Link ist beschädigt oder zu alt.'); return; }
    show(theirs);
  };

  // ---------- Änderungen gegenüber der vorigen Version markieren (IDEEN 834) ----------
  // Die vorige Version ist der letzte Stand derselben Gruppe, den dieser Browser geöffnet oder selbst geteilt hat.
  function sameGroup(a, b) {
    const names = s => new Set(s.people.map(p => p.name).filter(realName).map(norm));
    const x = names(a), y = names(b), both = [...x].filter(n => y.has(n)).length;
    return both >= 2 && both * 2 >= Math.min(x.size, y.size);
  }
  function seen() {
    const l = A.store.get('sm_seen_links', []);
    return Array.isArray(l) ? l.filter(e => e && e.now && Array.isArray(e.now.people) && e.now.form) : [];
  }
  // Merkt den Stand und gibt den Eintrag {token, now, prev} zurück; derselbe Link noch einmal behält seinen Vorgänger
  function remember(token, state) {
    const list = seen(), known = list.find(e => e.token === token);
    if (known) return known;
    const old = list.findLast(e => sameGroup(e.now, state));
    const entry = { token, now: { people: state.people, form: state.form, wishes: state.wishes || [] }, prev: old ? old.now : null };
    A.store.set('sm_seen_links', [...list.filter(e => e !== old), entry].slice(-10));
    return entry;
  }
  function changes(prev, now) {
    const lines = [], used = new Set();
    for (const q of now.people) {
      const i = prev.people.findIndex((p, j) => !used.has(j) && norm(p.name) === norm(q.name));
      if (i < 0) { lines.push(t('Neu dabei: {name} ({value})', { name: q.name, value: describe(q) })); continue; }
      used.add(i);
      const p = prev.people[i];
      if (same(settings(p), settings(q))) continue;
      const a = describe(p), b = describe(q);
      lines.push(a === b ? t('{name}: Feineinstellungen geändert', { name: q.name }) : `${q.name}: ${a} → ${b}`);
    }
    prev.people.forEach((p, j) => { if (!used.has(j)) lines.push(t('Nicht mehr dabei: {name}', { name: p.name })); });
    for (const f of FIELDS) {
      const a = f.empty(prev.form) ? t('nichts') : f.text(prev.form), b = f.empty(now.form) ? t('nichts') : f.text(now.form);
      if (a !== b) lines.push(`${f.label()}: ${a} → ${b}`);
    }
    if (!same([...(prev.wishes || [])].sort(), [...(now.wishes || [])].sort())) lines.push(t('Wünsche zur Unterkunft geändert'));
    return lines;
  }
  let changeBox = null;
  function hideChanges() { if (changeBox) { changeBox.remove(); changeBox = null; } }
  function markChanges(token, s) {
    hideChanges();
    const { prev, now } = remember(token, s);
    const lines = prev ? changes(prev, now) : [];
    if (!lines.length) return;
    const close = make('button', { type: 'button', className: 'link', textContent: t('Ausblenden') });
    close.onclick = hideChanges;
    changeBox = make('section', { id: 'linkChanges', className: 'card' },
      make('h2', { id: 'linkChangesHi', textContent: t('Geändert seit dem letzten Stand') }),
      make('ul', {}, ...lines.map(x => make('li', {}, make('mark', { textContent: x })))), close);
    changeBox.setAttribute('aria-labelledby', 'linkChangesHi');
    (card || form).before(changeBox);
  }

  invited();
  addEventListener('hashchange', () => { if (location.hash.startsWith('#t=')) invited(); });
})();
