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
