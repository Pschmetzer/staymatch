// Kurz erklärt je Vorab-Stadt: Aufbau (Altstadt, Wasser, Hügel), Ausgeh-Zeiten im Land, Aussprache. Die Texte stehen in city-info.json und werden erst bei Bedarf geholt.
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
    // Aussprache (von Hand, deutsche und englische Umschrift): nur Viertel, die in den Daten stehen
    const known = new Set(d.areas.map(a => a.name)), say = (info.say || []).filter(([name]) => known.has(name));
    if (!say.length) return;
    add('h3', t('Viertelnamen aussprechen'));
    const list = add('ul', '');
    for (const [name, de, en] of say) {
      const li = document.createElement('li'), b = Object.assign(document.createElement('b'), { textContent: name, lang: info.lang });
      li.append(b, ': ', I.lang() === 'en' ? en : de); list.appendChild(li);
    }
    add('p', t('Die betonte Silbe steht in Großbuchstaben.'), 'muted');
  }
  addEventListener('staymatch:render', () => { render().catch(e => console.debug(e)); });
})();
