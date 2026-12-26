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
  if ($('shareMsg')) new MutationObserver(() => setTimeout(() => keepOwn(tokenOf(location.hash)), 0)).observe($('shareMsg'), { childList: true, characterData: true, subtree: true });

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
    form.before(card);
    form.hidden = true;

    // Der Text steht bereit, bevor jemand tippt: Teilen und Kopieren gehen nur direkt im Klick
    let run = 0;
    async function prepare() {
      const nr = ++run, p = A.people()[me];
      back.disabled = true; ready = null; text.hidden = true;
      const h = await SM.shareLink({ ...A.formState(), ...s.map, fairness: A.fair(), people: A.people(), wishes: A.wishes(), votes: window.SMExtra && window.SMExtra.votes() });
      if (nr !== run) return;
      keepOwn(h);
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
      try {
        if (navigator.share) { await navigator.share({ text: ready }); msg.textContent = t('Geteilt.'); return; }
        await navigator.clipboard.writeText(ready);
        msg.textContent = t('✅ Text kopiert. Füg ihn im Gruppenchat ein.');
      } catch (e) {
        if (e && e.name === 'AbortError') return; // Teilen-Dialog geschlossen
        text.focus(); text.select();
        msg.textContent = t('Kopieren nicht möglich. Markiere den Text unten und kopiere ihn selbst.');
      }
    };
    hi.focus({ preventScroll: true });
  }

  function invited() {
    const token = tokenOf(location.hash);
    if (!token || own().includes(token)) return;
    SM.shareRead(token).then(s => {
      // Ein Link mit nur einer Person ist die eigene Suche auf einem zweiten Gerät
      if (s && s.people.length > 1 && tokenOf(location.hash) === token) welcome(s);
    });
  }
  invited();
  addEventListener('hashchange', () => { if (location.hash.startsWith('#t=')) invited(); });
})();
