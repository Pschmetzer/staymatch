// Kurz erklärt je Vorab-Stadt: Aufbau (Altstadt, Wasser, Hügel) und Ausgeh-Zeiten im Land. Die Texte stehen in city-info.json und werden erst bei Bedarf geholt.
(function () {
  const A = window.SMApp, results = document.getElementById('results');
  if (!A || !results) return;
  const I = window.StayMatchI18n, { t } = I;
  const box = document.createElement('details'); box.id = 'cityInfo'; box.hidden = true;
  results.parentElement.insertBefore(box, results.previousElementSibling);
  let data = null, drawn = '';
  const load = () => data = data || fetch('/city-info.json').then(r => { if (!r.ok) throw new Error(r.status); return r.json(); })
    .catch(e => { data = null; throw e; }); // beim nächsten Ergebnis neu versuchen
  const add = (tag, text, cls) => { const el = document.createElement(tag); el.textContent = text; if (cls) el.className = cls; box.appendChild(el); return el; };

  async function render() {
    const d = A.data(), all = d && results.children.length ? await load() : null, info = all?.cities[d.q];
    if (d !== A.data()) return; // inzwischen andere Stadt
    box.hidden = !info;
    const key = info ? `${d.q} ${I.lang()}` : '';
    if (!info || key === drawn) return; // gleiche Stadt: auf- oder zugeklappt bleibt, wie es ist
    drawn = key; box.textContent = '';
    add('summary', t('{city} kurz erklärt', { city: d.geo.name }));
    add('p', info.intro[I.lang()]);
    const land = all.countries[info.country];
    add('p', `${t('Ausgehen in {country}', { country: land.name[I.lang()] })}: ${land.night[I.lang()]}`);
  }
  addEventListener('staymatch:render', () => { render().catch(e => console.debug(e)); });
})();
