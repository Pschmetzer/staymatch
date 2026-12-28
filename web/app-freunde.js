// StayMatch – Freunde-Profile wiederverwenden (IDEEN 322/493: „Lena ist immer Party“). Einzelne Personen merken und mit einem
// Antippen wieder zur Gruppe holen. Nur in diesem Browser; „Alle lokalen Daten löschen“ entfernt sie mit.
(function (root) {
  const MAX = 30;
  const same = (a, b) => a.name.trim().toLowerCase() === b.name.trim().toLowerCase();
  // Liste aus dem Speicher nie blind benutzen; clean = SM.cleanPerson
  const cleanList = (list, clean) => (Array.isArray(list) ? list : []).map(clean).filter(Boolean).slice(-MAX);
  const remember = (list, p) => [...list.filter(x => !same(x, p)), p].slice(-MAX);
  // Freund in die Gruppe: gleicher Name bekommt das Profil (Avatar bleibt, wenn keiner gemerkt ist), sonst neue Person (bis 30)
  function addTo(people, f) {
    const i = people.findIndex(p => same(p, f));
    if (i >= 0) return people.map((p, j) => j === i ? { ...f, ...(p.av && !f.av ? { av: p.av } : {}) } : p);
    return people.length < 30 ? [...people, { ...f }] : people;
  }
  const api = { cleanList, remember, addTo };
  root.StayMatchFreunde = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;

  const A = root.SMApp, SM = root.StayMatch, list = typeof document !== 'undefined' && document.getElementById('people');
  if (!A || !SM || !list) return;
  const { t } = root.StayMatchI18n;
  const $ = id => document.getElementById(id);
  const el = (tag, attrs = {}, text = '') => { const e = document.createElement(tag); for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v); e.textContent = text; return e; };
  const KEY = 'sm_friends';
  const box = el('details', { id: 'friends' }), body = el('div', { class: 'body' });
  const chips = el('div', { class: 'tools', id: 'friendChips', role: 'group', 'aria-label': t('Gemerkte Freunde') });
  const who = el('select', { id: 'friendWho', 'aria-label': t('Wen merken?') });
  const save = el('button', { type: 'button', class: 'link', id: 'friendSave' }, t('⭐ Als Freund merken'));
  const msg = el('p', { class: 'hint', id: 'friendMsg', role: 'status' });
  body.append(chips, who, save, msg);
  box.append(el('summary', {}, t('Freunde-Profile')), body);
  $('tpl').closest('details').before(box);

  const friends = () => cleanList(A.store.get(KEY, []), SM.cleanPerson);
  const kind = p => SM.isQuiet(p) ? t('🤫 Ruhig') : p.custom ? t('eigene Werte') : t(SM.PRESETS[p.type].label);
  function fill() {
    const at = who.value;
    who.textContent = '';
    A.people().forEach((p, i) => who.append(el('option', { value: String(i) }, p.name)));
    if (at && +at < who.options.length) who.value = at;
  }
  function render() {
    fill();
    chips.textContent = '';
    const all = friends();
    if (!all.length) chips.append(el('span', { class: 'hint' }, t('Noch niemand gemerkt.')));
    for (const f of all) {
      const add = el('button', { type: 'button', class: 'chip btn2', 'data-add': f.name }, `+ ${f.av ? f.av + ' ' : ''}${f.name} · ${kind(f)}`);
      add.onclick = () => { A.offerUndo(t('{name} hinzugefügt.', { name: f.name })); A.setPeople(addTo(A.people(), f)); };
      const del = el('button', { type: 'button', class: 'link', 'data-del': f.name, 'aria-label': t('{name} vergessen', { name: f.name }) }, '✕');
      del.onclick = () => { A.store.set(KEY, friends().filter(x => !same(x, f))); msg.textContent = ''; render(); };
      chips.append(add, del);
    }
  }
  save.onclick = () => {
    const p = SM.cleanPerson(A.people()[+who.value]);
    if (!p) return;
    delete p.times; // Gewicht im Schnitt gilt nur für diese Reise (Geburtstagskind)
    A.store.set(KEY, remember(friends(), p));
    msg.textContent = t('{name} gemerkt.', { name: p.name });
    render();
  };
  who.addEventListener('focus', fill);
  box.addEventListener('toggle', render);
  new root.MutationObserver(fill).observe(list, { childList: true });
  render();
})(typeof window !== 'undefined' ? window : globalThis);
