// StayMatch – Reisekosten auf der Seite „Welche Stadt passt zu uns?“ (IDEEN 283–285). Alles im Browser, nichts wird gesendet.
// Die Werte sind grobe Richtwerte in Euro aus allgemeinem Wissen, gegen keine Quelle geprüft, und so auch beschriftet:
// bed = Unterkunft je Person und Nacht (Wohnung zu mehreren), meal = einfaches Hauptgericht mit Getränk, drink = ein Bier.
(function (root) {
  const COSTS = {
    barcelona: { bed: 45, meal: 15, drink: 4 }, lissabon: { bed: 38, meal: 12, drink: 3 }, berlin: { bed: 38, meal: 13, drink: 4 }, prag: { bed: 28, meal: 10, drink: 2.5 },
    amsterdam: { bed: 60, meal: 18, drink: 6 }, rom: { bed: 45, meal: 15, drink: 5 }, wien: { bed: 40, meal: 14, drink: 4.5 }, paris: { bed: 55, meal: 17, drink: 7 },
    madrid: { bed: 38, meal: 14, drink: 3.5 }, budapest: { bed: 25, meal: 10, drink: 2.5 }, warschau: { bed: 27, meal: 10, drink: 3 }, salzburg: { bed: 42, meal: 15, drink: 4.5 },
    antwerpen: { bed: 40, meal: 17, drink: 4 }, palma: { bed: 45, meal: 15, drink: 4 }, malaga: { bed: 38, meal: 13, drink: 3 }, bologna: { bed: 40, meal: 14, drink: 4.5 },
    brussel: { bed: 40, meal: 17, drink: 4.5 }, zurich: { bed: 70, meal: 25, drink: 8 },
  };
  const num = (v, min, max, fallback) => { const n = +v; return v !== '' && v != null && Number.isFinite(n) && n >= min && n <= max ? n : fallback; };
  // o: { nights, travel (Hin und zurück je Person), meals (je Tag), drinks (je Abend), bed (eigener Preis je Person und Nacht) }
  function estimate(cityId, o = {}) {
    if (!Object.hasOwn(COSTS, cityId)) return null;
    const c = COSTS[cityId], nights = Math.round(num(o.nights, 1, 60, 4));
    const stay = Math.round(num(o.bed, 1, 5000, c.bed) * nights), travel = Math.round(num(o.travel, 0, 20000, 0));
    const food = Math.round(c.meal * num(o.meals, 0, 6, 2) * nights), nightlife = Math.round(c.drink * num(o.drinks, 0, 20, 2) * nights);
    return { nights, stay, travel, food, nightlife, total: stay + travel + food + nightlife };
  }
  // Ziel-Vorschlag (IDEEN 283): was ins Budget passt zuerst, in der Reihenfolge der Passung; Städte ohne Werte gelten nicht als zu teuer
  function byBudget(ranked, budget, o) {
    const max = num(budget, 1, 1e6, 0);
    const list = ranked.map(r => { const cost = estimate(r.id, o); return { r, cost, over: !!(max && cost && cost.total > max) }; });
    return max ? [...list.filter(x => !x.over), ...list.filter(x => x.over)] : list;
  }

  // Städte-Vergleich (IDEEN 284): gewählte Städte aus der Rangliste, in der gewählten Reihenfolge, ohne Doppelte
  function pick(list, ids) {
    const chosen = [...new Set(ids.filter(Boolean))].map(id => list.find(x => x.r.id === id)).filter(Boolean);
    return chosen.length >= 2 ? chosen : [];
  }

  const api = { COSTS, estimate, byBudget, pick };
  root.StayMatchCost = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;

  // ---------- Seite ----------
  if (typeof document === 'undefined') return;
  const TX = {
    de: {
      legend: 'Noch kein Ziel? Reisekosten pro Person', nights: 'Nächte', travel: 'Anreise hin und zurück (€)', budget: 'Budget pro Person (€, optional)',
      meals: 'Essen gehen je Tag', drinks: 'Getränke je Abend', bed: 'Eigener Preis Unterkunft je Person und Nacht (€, optional)',
      parts: c => `Unterkunft ${c.stay} € (${c.nights} Nächte) + Anreise ${c.travel} € + Essen ${c.food} € + Ausgehen ${c.nightlife} €`,
      vs: 'Städte direkt vergleichen', city: n => `Stadt ${n}`, choose: 'wählen …', rows: { score: 'Passung', area: 'Bestes Viertel', cost: 'Geschätzt pro Person', strong: 'Stark bei', weakest: 'Am wenigsten passt es für' }, caption: 'Direktvergleich',
      note: 'Unterkunft, Essen und Ausgehen sind grobe, ungeprüfte Richtwerte je Stadt. Die Anreise trägst du selbst ein, sie ist für alle Städte gleich angesetzt.',
      cost: t => `ca. ${t} € pro Person`, over: m => `über eurem Budget von ${m} €`, fits: (n, m) => `${n} Städte passen ins Budget von ${m} €.`, none: m => `Keine Stadt passt ins Budget von ${m} €.`,
    },
    en: {
      legend: 'No destination yet? Trip cost per person', nights: 'Nights', travel: 'Travel there and back (€)', budget: 'Budget per person (€, optional)',
      meals: 'Meals out per day', drinks: 'Drinks per evening', bed: 'Your own lodging price per person per night (€, optional)',
      parts: c => `Lodging €${c.stay} (${c.nights} nights) + travel €${c.travel} + food €${c.food} + going out €${c.nightlife}`,
      vs: 'Compare cities side by side', city: n => `City ${n}`, choose: 'choose …', rows: { score: 'Fit', area: 'Best area', cost: 'Estimated per person', strong: 'Strong on', weakest: 'Fits least for' }, caption: 'Side by side',
      note: 'Lodging, food and going out are rough, unchecked guide values per city. You enter the travel cost yourself; it is applied to every city alike.',
      cost: t => `about €${t} per person`, over: m => `above your budget of €${m}`, fits: (n, m) => `${n} cities fit the budget of €${m}.`, none: m => `No city fits the budget of €${m}.`,
    },
  };
  api.TX = TX;
  // Von vergleich.js aufgerufen: baut die Felder ins Formular und liefert Reihenfolge und Kartentext
  api.mount = (form, refresh, lang) => {
    const T = TX[lang] || TX.de, make = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };
    const field = (id, label, value, max) => {
      const input = make('input', { id, type: 'number', min: '0', max: String(max), inputMode: 'numeric', value });
      return [make('label', { htmlFor: id, textContent: label }), input];
    };
    const inputs = {};
    const row = (key, ...f) => { const [label, input] = field(...f); inputs[key] = input; return make('div', { className: 'row' }, label, input); };
    const set = make('fieldset', { id: 'trip' }, make('legend', { textContent: T.legend }),
      row('nights', 'cNights', T.nights, '4', 60), row('travel', 'cTravel', T.travel, '', 20000), row('budget', 'cBudget', T.budget, '', 1000000),
      row('meals', 'cMeals', T.meals, '2', 6), row('drinks', 'cDrinks', T.drinks, '2', 20), row('bed', 'cBed', T.bed, '', 5000),
      make('p', { className: 'hint', textContent: T.note }));
    form.querySelector('#go').before(set);
    set.addEventListener('input', refresh);
    // Direktvergleich: drei Auswahlfelder über der Rangliste, erst nach dem ersten Vergleich gefüllt
    const picks = [0, 1, 2].map(i => make('select', { id: 'cVs' + i }));
    const table = make('div'), vs = make('section', { id: 'vs', hidden: true }, make('h2', { className: 'sec', textContent: T.vs }),
      make('div', { className: 'row' }, ...picks.flatMap((s, i) => [make('label', { htmlFor: s.id, textContent: T.city(i + 1) }), s])), table);
    document.getElementById('out').before(vs);
    let last = { list: [], info: null };
    const drawTable = () => {
      const chosen = pick(last.list, picks.map(s => s.value));
      if (!chosen.length) return table.replaceChildren();
      const cell = (tag, text, scope) => make(tag, scope ? { textContent: text, scope } : { textContent: text });
      const rows = Object.entries(T.rows).map(([key, label]) => make('tr', {}, cell('th', label, 'row'), ...chosen.map(x => cell('td', last.info.value(key, x)))));
      table.replaceChildren(make('table', {}, make('caption', { className: 'vh', textContent: T.caption }),
        make('thead', {}, make('tr', {}, make('td'), ...chosen.map(x => cell('th', last.info.name(x.r), 'col')))), make('tbody', {}, ...rows)));
    };
    for (const s of picks) s.addEventListener('change', drawTable);
    const show = (list, info) => {
      last = { list, info };
      const names = list.map(x => [x.r.id, info.name(x.r)]).sort((a, b) => a[1].localeCompare(b[1]));
      picks.forEach(s => {
        const keep = s.value;
        s.replaceChildren(make('option', { value: '', textContent: T.choose }), ...names.map(([value, textContent]) => make('option', { value, textContent })));
        s.value = names.some(n => n[0] === keep) ? keep : '';
      });
      vs.hidden = false;
      drawTable();
    };
    const values = () => Object.fromEntries(Object.entries(inputs).map(([k, e]) => [k, e.value]));
    return {
      values,
      show,
      detail: x => x.cost ? T.parts(x.cost) : '',
      order: ranked => byBudget(ranked, inputs.budget.value, values()),
      cardText: x => x.cost ? T.cost(x.cost.total) + (x.over ? ' · ' + T.over(inputs.budget.value) : '') : '',
      summary: list => { const m = num(inputs.budget.value, 1, 1e6, 0); if (!m) return ''; const n = list.filter(x => !x.over && x.cost && !x.r.empty).length; return n ? T.fits(n, m) : T.none(m); },
    };
  };
})(typeof window !== 'undefined' ? window : globalThis);
