// StayMatch – Suche in einem Satz (IDEEN 316): „Finde uns was in Lissabon für Juni“. Gesprochen wird mit der Diktiertaste der Tastatur:
// die App nutzt selbst kein Mikrofon (Permissions-Policy sperrt es) und schickt den Satz nirgends hin. Reine Erkennung: StayMatchSatz.parse.
(function (root) {
  // Erkennungswörter (nie angezeigt), darum als Regex: Monate Januar..Dezember, deutsch und englisch
  const MONTHS = [
    /(?<![\p{L}])(?:januar|jänner|january)(?![\p{L}])/iu, /(?<![\p{L}])(?:februar|february)(?![\p{L}])/iu, /(?<![\p{L}])(?:märz|maerz|march)(?![\p{L}])/iu, /(?<![\p{L}])(?:april)(?![\p{L}])/iu, /(?<![\p{L}])(?:mai|may)(?![\p{L}])/iu, /(?<![\p{L}])(?:juni|june)(?![\p{L}])/iu, /(?<![\p{L}])(?:juli|july)(?![\p{L}])/iu, /(?<![\p{L}])(?:august)(?![\p{L}])/iu, /(?<![\p{L}])(?:september)(?![\p{L}])/iu, /(?<![\p{L}])(?:oktober|october)(?![\p{L}])/iu, /(?<![\p{L}])(?:november)(?![\p{L}])/iu, /(?<![\p{L}])(?:dezember|december)(?![\p{L}])/iu,
  ];
  const COUNT = { zwei: 2, drei: 3, vier: 4, fünf: 5, sechs: 6, sieben: 7, acht: 8, neun: 9, zehn: 10, zweit: 2, dritt: 3, viert: 4, fünft: 5, sechst: 6, siebt: 7, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10 };
  const num = s => /^\d+$/.test(s) ? +s : COUNT[String(s).toLowerCase()] || 0;
  // Vibe-Wort → Typ aus core.js; die erste passende Zeile gewinnt
  // Vibe-Wort → Typ aus core.js; die erste passende Zeile gewinnt
  const VIBES = [
    [/(?<![\p{L}])(?:party|feiern|nightlife|clubs?|ausgehen)(?![\p{L}])/iu, 'party'],
    [/(?<![\p{L}])(?:ruhig|ruhe|quiet)(?![\p{L}])/iu, 'quiet'],
    [/(?<![\p{L}])(?:chill\p{L}*|entspann\p{L}*|relax\p{L}*)(?![\p{L}])/iu, 'chill'],
    [/(?<![\p{L}])(?:essen gehen|foodie|kulinarisch|food)(?![\p{L}])/iu, 'foodie'],
    [/(?<![\p{L}])(?:familie|kinder|family|kids)(?![\p{L}])/iu, 'family'],
    [/(?<![\p{L}])(?:natur|nature|wandern)(?![\p{L}])/iu, 'nature'],
    [/(?<![\p{L}])(?:shopping|shoppen|einkaufen)(?![\p{L}])/iu, 'shopping'],
    [/(?<![\p{L}])(?:kultur|museen|museum|culture)(?![\p{L}])/iu, 'culture'],
    [/(?<![\p{L}])(?:sightseeing|sehenswürdigkeiten|sights)(?![\p{L}])/iu, 'sights'],
    [/(?<![\p{L}])(?:romantisch|romantik|romantic)(?![\p{L}])/iu, 'romantic'],
    [/(?<![\p{L}])(?:günstig|billig|backpack\p{L}*|cheap)(?![\p{L}])/iu, 'backpacker'],
    [/(?<![\p{L}])(?:luxus|luxury|edel)(?![\p{L}])/iu, 'luxury'],
  ];
  const STOP = /^(für|im|in|ab|mit|am|vom|von|zum|zur|und|oder|wir|ich|uns|bitte|for|with|from|and|next|nächsten?|diesen?|this|\d.*)$/i;
  const JOIN = /^(am|de|del|da|di|la|le|upon|an|der)$/i; // „Frankfurt am Main“, „Santiago de Compostela“

  function findCity(text) {
    const re = /(?<![\p{L}])(?:in|nach|to)\s+/giu;
    for (let m; (m = re.exec(text));) {
      const words = text.slice(m.index + m[0].length).split(/\s+/), out = [];
      for (let i = 0; i < words.length && out.length < 4; i++) {
        const w = words[i].replace(/[.,;:!?]+$/, '');
        const join = out.length && JOIN.test(w) && /^\p{Lu}/u.test(words[i + 1] || '');
        if (!join && (!/^\p{L}[\p{L}'’.-]*$/u.test(w) || STOP.test(w) || MONTHS.some(r => r.test(w)) || VIBES.some(([r]) => r.test(w)) || (out.length && !/^\p{Lu}/u.test(w)))) break;
        out.push(w);
        if (w !== words[i]) break; // Satzzeichen beendet den Namen
      }
      if (out.length && !/^(der|die|das|einem?|einer|the|a)$/i.test(out[0])) return out.join(' ');
    }
    return '';
  }
  const ymd = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  // Erster Freitag im nächsten solchen Monat, der noch nicht vorbei ist
  function fridayIn(month, now) {
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    for (let y = now.getFullYear(); y <= now.getFullYear() + 1; y++) {
      for (let day = 1; day <= 31; day++) {
        const d = new Date(y, month, day);
        if (d.getMonth() === month && d.getDay() === 5 && d >= today) return d;
      }
    }
    return today;
  }
  // text → { city, checkin, checkout, nights, people, budget, budgetMode, vibe }; nicht Genanntes fehlt
  function parse(text, now = new Date()) {
    let s = String(text || '').slice(0, 200).replace(/\s+/g, ' ').trim();
    const out = {};
    const city = findCity(s); if (city) { out.city = city; s = s.replace(city, ' '); }
    let m = /(\d[\d.]*)\s*(?:€|euro|eur)(?![\p{L}])/iu.exec(s) || /budget\s*(?:von|of)?\s*(\d[\d.]*)/i.exec(s);
    if (m) {
      out.budget = +m[1].replace(/\./g, '');
      out.budgetMode = /(pro|je|per)\s+(person|kopf|nase)/i.test(s) ? 'pp' : /(pro|je|per|a)\s+(nacht|night)/i.test(s) ? 'night' : 'total';
      s = s.replace(m[0], ' ');
    }
    m = /(?<![\p{L}\d])(\d+|[\p{L}]+)\s+(?:nächte|nacht|nights?)(?![\p{L}])/iu.exec(s);
    if (m && num(m[1])) out.nights = Math.min(30, num(m[1]));
    else if (/wochenende|weekend/i.test(s)) out.nights = 2;
    else if (/(eine|one|a) (woche|week)/i.test(s)) out.nights = 7;
    m = /(?<![\p{L}])zu\s+(\d+|[\p{L}]+)/iu.exec(s) || /(?<![\p{L}])(?:wir sind|we are|we're)\s+(\d+|[\p{L}]+)/iu.exec(s)
      || /(\d+|[\p{L}]+)\s+(?:personen|leute|freunde|people|friends)(?![\p{L}])/iu.exec(s) || /(?<![\p{L}])(?:für|for)\s+(\d+|zwei|drei|vier|fünf|sechs|sieben|acht|neun|zehn)(?![\p{L}\d])/iu.exec(s);
    const n = m ? num(m[1]) : 0;
    if (n >= 1) out.people = Math.min(16, n);
    const month = MONTHS.findIndex(r => r.test(s));
    if (month >= 0) {
      const a = fridayIn(month, now), len = out.nights || 4;
      out.checkin = ymd(a); out.checkout = ymd(new Date(a.getFullYear(), a.getMonth(), a.getDate() + len));
    }
    const vibe = VIBES.find(([r]) => r.test(s)); if (vibe) out.vibe = vibe[1];
    return out;
  }
  root.StayMatchSatz = { parse };
  if (typeof module !== 'undefined' && module.exports) module.exports = { parse };

  // ---------- Oberfläche ----------
  const A = root.SMApp, SM = root.StayMatch;
  const at = typeof document !== 'undefined' && document.getElementById('formBody');
  if (!A || !SM || !at) return;
  const { t } = root.StayMatchI18n;
  const $ = id => document.getElementById(id);
  const el = (tag, attrs = {}, text = '') => { const e = document.createElement(tag); for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v); e.textContent = text; return e; };
  const box = el('div', { id: 'satz', class: 'seg' });
  const cell = el('div', { class: 'cell full' });
  const input = el('input', { id: 'satzText', type: 'text', maxlength: '200', enterkeyhint: 'go', placeholder: t('Finde uns was in Lissabon für Juni') });
  const go = el('button', { type: 'button', class: 'link', id: 'satzGo' }, t('Verstehen und suchen'));
  const msg = el('p', { class: 'hint', id: 'satzMsg', role: 'status' }, t('Tipp: Mit der Mikrofontaste deiner Tastatur kannst du den Satz einsprechen.'));
  cell.append(el('label', { for: 'satzText' }, t('In einem Satz sagen (optional)')), input, go, msg);
  box.append(cell);
  at.prepend(box);

  const set = (id, v) => { $(id).value = v; };
  function apply() {
    const r = parse(input.value);
    if (!r.city && !r.checkin && !r.people && !r.budget && !r.vibe) { msg.textContent = t('Nichts erkannt. Beispiel: „Finde uns was in Lissabon für Juni“.'); return; }
    A.offerUndo(t('Satz übernommen.'), true);
    const got = [];
    if (r.city) { set('city', r.city.slice(0, 80)); got.push(r.city); }
    if (r.checkin) { set('checkin', r.checkin); set('checkout', r.checkout); $('checkout').dispatchEvent(new root.Event('change', { bubbles: true })); got.push(t('{from} bis {to}', { from: r.checkin.split('-').reverse().join('.'), to: r.checkout.split('-').reverse().join('.') })); }
    let people = A.people().map(p => ({ ...p }));
    const vibe = r.vibe && SM.typePerson(r.vibe);
    if (r.people) {
      while (people.length < r.people) people.push({ name: t('Person {n}', { n: people.length + 1 }), type: 'chill' });
      people = people.slice(0, r.people);
      got.push(r.people === 1 ? t('1 Person') : t('{n} Personen', { n: r.people }));
    }
    if (vibe) {
      people = people.map(p => SM.cleanPerson({ name: p.name, av: p.av, ...vibe }));
      got.push(t('Stimmung: {type}', { type: r.vibe === 'quiet' ? t('🤫 Ruhig') : t(SM.PRESETS[r.vibe].label) }));
    }
    if (r.people || vibe) A.setPeople(people);
    if (r.budget) { set('budget', ''); set('budgetMode', r.budgetMode); $('budgetMode').dispatchEvent(new root.Event('change', { bubbles: true })); set('budget', r.budget); $('budget').dispatchEvent(new root.Event('input', { bubbles: true })); got.push(`${r.budget} €`); }
    msg.textContent = t('Verstanden: {list}.', { list: got.join(' · ') }) + (r.city || $('city').value.trim() ? '' : ' ' + t('Bitte noch eine Stadt nennen.'));
    if ($('city').value.trim()) A.run();
  }
  go.onclick = apply;
  input.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); apply(); } });
})(typeof window !== 'undefined' ? window : globalThis);
