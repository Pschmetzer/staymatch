// StayMatch – Geheime Wünsche (IDEEN 790, geheim.html): jede Person gibt ihre Wünsche verdeckt ein, nur das Gruppenergebnis erscheint.
// Die Eingaben bleiben im Arbeitsspeicher: nichts in localStorage, nichts in der Adresse, nichts ins Netz. Geladen wird nur /data/.
(function (root) {
  if (!root.StayMatch && typeof require === 'function') require('./scoring.js');
  const SM = root.StayMatch;
  const MIN_PLACES = 30, MAX_CENTRE = 6000, MIN_PEOPLE = 2, MAX_PEOPLE = 12;

  function areasOf(data) {
    const m = SM.fromFile(data), { areas, pois } = SM.buildData(m.rows);
    SM.scoreAreas(areas, pois, 800); SM.annotateCentre(areas, m.geo, 800); SM.annotateSea(areas, pois);
    return areas.filter(a => a.centerDist <= MAX_CENTRE && Object.values(a.counts).reduce((x, y) => x + y, 0) >= MIN_PLACES);
  }
  // Nur Name und Gruppenwert verlassen diese Funktion: keine Werte je Person, kein Minimum, kein Veto mit Namen
  function groupResult(areas, people, max = 3) {
    const seen = new Set();
    return areas.filter(a => !SM.vetoes(a.norm, people, a.counts, a.nearest, 800).length)
      .map(a => ({ name: a.name, total: SM.groupScore(a.norm, people).total }))
      .sort((a, b) => b.total - a.total || a.name.localeCompare(b.name))
      .filter(a => !seen.has(a.name) && seen.add(a.name)).slice(0, max);
  }

  const api = { areasOf, groupResult, MIN_PEOPLE, MAX_PEOPLE };
  root.StayMatchSecret = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (typeof document === 'undefined' || !document.getElementById('stage')) return;

  const en = new URLSearchParams(location.search).get('lang') === 'en';
  if (en) document.documentElement.lang = 'en';
  const say = (de, english) => (en ? english : de);
  const { t } = root.StayMatchI18n;
  const $ = id => document.getElementById(id);
  const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };
  const button = (text, onclick) => el('button', { type: 'button', textContent: text, onclick });
  const select = (id, options) => el('select', { id }, ...options.map(([value, textContent]) => el('option', { value, textContent })));
  const stage = $('stage'), status = text => { $('status').textContent = text; };
  // Neuer Schritt: alte Eingaben verschwinden aus der Seite, der Fokus geht zum neuen Schritt
  function show(head, ...kids) {
    const h = el('h2', { textContent: head, tabIndex: -1 });
    stage.replaceChildren(h, ...kids);
    h.focus();
  }

  if (en) {
    document.title = 'Secret wishes · StayMatch';
    $('title').textContent = 'Secret wishes';
    $('intro').textContent = 'No peer pressure: everyone enters their wishes hidden and passes the device on. Only the neighbourhoods that suit the group are shown.';
  }

  let cities = {}, city = '', count = 3, people = [];

  function start() {
    people = []; status('');
    const citySel = select('city', Object.entries(cities).sort((a, b) => a[1].name.localeCompare(b[1].name)).map(([k, c]) => [k, c.name]));
    const countSel = select('count', Array.from({ length: MAX_PEOPLE - MIN_PEOPLE + 1 }, (_, i) => [String(i + MIN_PEOPLE), String(i + MIN_PEOPLE)]));
    if (city) citySel.value = city;
    countSel.value = String(count);
    show(say('Wohin, und wie viele?', 'Where to, and how many?'),
      el('label', {}, say('Stadt ', 'City '), citySel), el('label', {}, say('Personen ', 'People '), countSel),
      button(say('Los', 'Start'), () => { city = citySel.value; count = +countSel.value; handOver(); }));
  }
  function handOver() {
    show(say(`Gib das Gerät an Person ${people.length + 1} von ${count}`, `Hand the device to person ${people.length + 1} of ${count}`),
      el('p', { textContent: say('Die anderen schauen kurz weg.', 'Everyone else looks away for a moment.') }),
      button(say('Ich bin dran', 'It’s my turn'), ask));
  }
  function ask() {
    const types = Object.entries(SM.PRESETS).map(([k, v]) => [k, t(v.label)]);
    const type = select('type', [['', say('wählen …', 'choose …')], ...types]);
    const type2 = select('type2', [['', say('nichts weiter', 'nothing else')], ...types]);
    const veto = select('veto', [['', say('nichts', 'nothing')], ['party', say('viele Bars', 'lots of bars')], ['clubs', say('viele Clubs', 'lots of clubs')]]);
    const save = button(say('Verdeckt speichern', 'Save secretly'), () => {
      if (!type.value) { status(say('Wähle zuerst, was dir wichtig ist.', 'First choose what matters to you.')); return; }
      status('');
      people.push({ name: String(people.length + 1), type: type.value, ...(type2.value && type2.value !== type.value ? { type2: type2.value } : {}), ...(veto.value ? { veto: [veto.value] } : {}) });
      if (people.length < count) handOver(); else ready();
    });
    show(say(`Person ${people.length + 1}: Was ist dir wichtig?`, `Person ${people.length + 1}: what matters to you?`),
      el('p', {}, el('label', {}, say('Vor allem ', 'Mainly '), type), el('label', {}, say('Dazu ', 'Also '), type2), el('label', {}, say('Auf keinen Fall ', 'Definitely not '), veto)), save);
  }
  function ready() {
    show(say('Alle haben gewählt', 'Everyone has chosen'),
      el('p', { textContent: say('Ab jetzt dürfen alle wieder hinschauen.', 'Everyone can look again now.') }),
      button(say('Ergebnis zeigen', 'Show the result'), result));
  }
  async function result() {
    status(say('Die Stadt wird geladen …', 'Loading the city …'));
    try {
      const r = await fetch(`/data/${city}.json`);
      if (!r.ok) throw new Error(String(r.status));
      const list = groupResult(areasOf(await r.json()), people);
      status('');
      show(say(`Für eure Gruppe in ${cities[city].name}`, `For your group in ${cities[city].name}`),
        list.length
          ? el('ol', {}, ...list.map(a => el('li', { textContent: say(`${a.name}: ${a.total} von 100`, `${a.name}: ${a.total} of 100`) })))
          : el('p', { textContent: say('Kein Viertel passt zu allen Ausschlüssen. Startet neu und seid etwas großzügiger.', 'No neighbourhood fits all exclusions. Start again and be a bit more generous.') }),
        el('p', { className: 'muted', textContent: say('Gezeigt wird nur der Wert der Gruppe. Bei zwei Personen lässt sich daraus trotzdem auf die andere schließen.', 'Only the group value is shown. With two people you can still guess the other person’s wishes from it.') }),
        button(say('Neu starten', 'Start again'), start));
    } catch (e) { console.debug(e); status(say('Die Stadtdaten ließen sich nicht laden. Bitte nochmal versuchen.', 'The city data could not be loaded. Please try again.')); }
  }

  fetch('/twins.json').then(r => { if (!r.ok) throw new Error(String(r.status)); return r.json(); })
    .then(j => { cities = j.cities; start(); })
    .catch(() => status(say('Die Städteliste ließ sich nicht laden. Bitte Seite neu laden.', 'The city list could not be loaded. Please reload the page.')));
})(typeof window !== 'undefined' ? window : globalThis);
