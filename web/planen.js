// StayMatch – Reiseplaner (planen.html): alles bleibt im Browser; zum Teilen steht der Plan im Teil hinter „#p=“ des Links,
// der nie an einen Server geht. Rechnung in planen-core.js.
// Aufbau: Formulare werden nur bei Strukturänderungen neu gebaut (build), Ergebnisse bei jeder Eingabe (update).
(() => {
  'use strict';
  const C = window.SMPlan, STORE = 'sm_planen', PREV = 'sm_planen_prev';
  const en = !/^de\b/i.test(navigator.language || 'de');
  const say = (de, e) => (en ? e : de);
  const $ = id => document.getElementById(id);
  const uid = () => Math.random().toString(36).slice(2, 8);
  const money = x => new Intl.NumberFormat(en ? 'en-GB' : 'de-DE', { style: 'currency', currency: 'EUR' }).format(x || 0);
  const str = (v, max = 60) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, max);
  const list = (v, max) => (Array.isArray(v) ? v.slice(0, max) : []).filter(x => x && typeof x === 'object');
  const ID = /^[a-z0-9]{1,12}$/;
  const withIds = (v, max) => list(v, max).map(x => ({ ...x, id: ID.test(x.id) ? x.id : uid() }));

  // Daten aus Speicher oder Link sind fremd: nur bekannte Felder mit Grenzen übernehmen.
  const cleaners = []; // je Abschnitt: (quelle, plan) => ergänzt plan
  function clean(src) {
    const s = src && typeof src === 'object' ? src : {};
    const plan = { id: ID.test(s.id) ? s.id : uid(), people: withIds(s.people, 12).map(p => ({ id: p.id, name: str(p.name, 30),
      snore: !!p.snore, light: !!p.light, early: !!p.early, late: !!p.late, partner: ID.test(p.partner) ? p.partner : '', max: C.num(p.max) || '', home: str(p.home, 40),
      free: (Array.isArray(p.free) ? p.free.slice(0, 6) : []).filter(Array.isArray).map(([a, b]) => [C.isDate(a) ? a : '', C.isDate(b) ? b : '']) })) };
    const poll = s.poll && typeof s.poll === 'object' ? s.poll : {};
    plan.poll = { nights: Math.min(Math.round(C.num(poll.nights)), 30) || 3, prices: Object.fromEntries(Object.entries(poll.prices && typeof poll.prices === 'object' ? poll.prices : {}).filter(([d, v]) => C.isDate(d) && C.num(v)).slice(0, 30).map(([d, v]) => [d, C.num(v)])) };
    const trip = s.trip && typeof s.trip === 'object' ? s.trip : {};
    plan.trip = { city: str(trip.city), checkin: C.isDate(trip.checkin) ? trip.checkin : '', checkout: C.isDate(trip.checkout) ? trip.checkout : '' };
    for (const fn of cleaners) fn(s, plan);
    return plan;
  }

  // ---------- DOM-Helfer ----------
  function h(tag, attrs, ...kids) {
    const e = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs || {})) {
      if (v === undefined || v === null || v === false) continue;
      if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
      else if (k === 'value') e.value = v;
      else if (k === 'checked') e.checked = !!v;
      else e.setAttribute(k, v === true ? '' : v);
    }
    e.append(...kids.flat(Infinity).filter(x => x !== null && x !== undefined && x !== false));
    return e;
  }
  const nameOf = p => p.name || say(`Person ${plan.people.indexOf(p) + 1}`, `Person ${plan.people.indexOf(p) + 1}`);
  // Name, der bei Umbenennung in update() mitgeändert wird
  const who = (p, tag = 'span') => h(tag, { 'data-pname': p.id }, nameOf(p));
  const byId = id => plan.people.find(p => p.id === id);
  const field = (label, input) => h('label', {}, h('span', {}, label), input);
  function input(key, obj, prop, attrs = {}) {
    const type = attrs.type || 'text';
    return h('input', { id: key, value: obj[prop] ?? '', autocomplete: 'off', ...attrs, oninput: ev => {
      obj[prop] = type === 'number' ? (ev.target.value === '' ? '' : Number(ev.target.value)) : ev.target.value.slice(0, 80);
      changed();
    } });
  }
  function check(key, obj, prop, label) {
    return h('label', { class: 'chk' }, h('input', { id: key, type: 'checkbox', checked: !!obj[prop], onchange: ev => { obj[prop] = ev.target.checked; changed(); } }), h('span', {}, label));
  }
  function select(key, obj, prop, options, after, label) {
    const e = h('select', { id: key, 'aria-label': label, onchange: ev => { obj[prop] = ev.target.value; (after || changed)(); } }, options.map(([v, label, pid]) => h('option', { value: v, 'data-pname': pid }, label)));
    e.value = obj[prop] ?? '';
    return e;
  }
  const button = (label, onclick, attrs = {}) => h('button', { type: 'button', ...attrs, onclick }, label);
  async function copyText(text, status) {
    try { await navigator.clipboard.writeText(text); status.textContent = say('Kopiert', 'Copied'); }
    catch {
      const box = h('textarea', { rows: 6, readonly: true, 'aria-label': say('Text zum Kopieren', 'Text to copy'), value: text });
      status.replaceChildren(say('Bitte von Hand kopieren.', 'Please copy it by hand.'), box);
      box.select();
    }
  }
  function copyButton(label, text) {
    const status = h('span', { role: 'status' });
    return h('p', {}, button(label, () => copyText(text(), status)), ' ', status);
  }

  // ---------- Abschnitte ----------
  const sections = []; // { id, title, form(el), out(el) }
  let plan;

  sections.push({
    id: 'gruppe', title: say('Wer kommt mit?', 'Who is coming?'),
    form(el) {
      el.append(h('div', {},
        field(say('Reiseziel', 'Destination'), input('city', plan.trip, 'city', { maxlength: 60 })),
        field(say('Anreise', 'Check-in'), input('checkin', plan.trip, 'checkin', { type: 'date' })),
        field(say('Abreise', 'Check-out'), input('checkout', plan.trip, 'checkout', { type: 'date' }))),
        h('ul', { class: 'rows' }, plan.people.map((p, i) => h('li', {},
        input(`n-${p.id}`, p, 'name', { maxlength: 30, 'aria-label': say(`Name Person ${i + 1}`, `Name of person ${i + 1}`), placeholder: say(`Person ${i + 1}`, `Person ${i + 1}`) }),
        button('✕', () => { plan.people.splice(i, 1); changed(true); }, { 'aria-label': say(`Person ${i + 1} entfernen`, `Remove person ${i + 1}`) })))),
        h('p', {}, button(say('+ Person', '+ Person'), () => { plan.people.push({ id: uid(), name: '' }); changed(true); }, { id: 'addPerson', disabled: plan.people.length >= 12 })));
    },
  });

  // ---------- Termin-Umfrage (IDEEN 243) ----------
  const day = d => new Intl.DateTimeFormat(en ? 'en-GB' : 'de-DE', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }).format(new Date(d + 'T12:00:00Z'));

  // Kalenderansicht (IDEEN 484): wie viele je Nacht können; der beste Zeitraum ist umrandet
  function calendarView(best) {
    const months = C.calendar(plan.people.map(p => p.free || []));
    if (!months.length) return null;
    const total = plan.people.length, fmt = (d, o) => new Intl.DateTimeFormat(en ? 'en-GB' : 'de-DE', { ...o, timeZone: 'UTC' }).format(new Date(d + 'T12:00:00Z'));
    const weekdays = [1, 2, 3, 4, 5, 6, 7].map(n => fmt(`2024-01-0${n}`, { weekday: 'short' })); // 1.1.2024 war ein Montag
    const cell = d => {
      const n = d.who.length, names = d.who.map(i => nameOf(plan.people[i])).join(', ');
      const info = n ? `${n}/${total} ${say('können', 'can go')}: ${names}` : say('niemand eingetragen', 'nobody entered');
      const cls = [n && (n === total ? 'all' : n * 2 >= total ? 'most' : 'few'), best && d.date >= best.start && d.date < best.end && 'best'].filter(Boolean).join(' ');
      return h('td', { class: cls || false, title: info }, h('span', { 'aria-hidden': 'true' }, String(+d.date.slice(8))), n ? h('small', { 'aria-hidden': 'true' }, `${n}/${total}`) : null,
        h('span', { class: 'sr' }, `${fmt(d.date, { day: 'numeric', month: 'long' })}: ${info}`));
    };
    return h('div', { class: 'cal' }, months.map(m => {
      const cells = [...Array(m.lead).fill(null), ...m.days], weeks = [];
      for (let i = 0; i < cells.length; i += 7) weeks.push(cells.slice(i, i + 7));
      return h('table', {}, h('caption', {}, fmt(m.month + '-01', { month: 'long', year: 'numeric' })),
        h('thead', {}, h('tr', {}, weekdays.map(w => h('th', { scope: 'col' }, w)))),
        h('tbody', {}, weeks.map(w => h('tr', {}, w.map(d => (d ? cell(d) : h('td', {})))))));
    }), h('p', { class: 'hint' }, say('Je kräftiger ein Tag, desto mehr können in dieser Nacht. Umrandet: der beste Zeitraum. Die Zahl zeigt, wie viele können.', 'The stronger the colour, the more people can stay that night. Outlined: the best period. The number shows how many can.')));
  }

  sections.push({
    id: 'termin', title: say('Termin: wann können alle?', 'Dates: when can everyone?'),
    form(el) {
      el.append(field(say('Nächte', 'Nights'), input('nights', plan.poll, 'nights', { type: 'number', min: 1, max: 30, inputmode: 'numeric' })),
        h('p', { class: 'hint' }, say('Jede Person trägt ein, in welchen Zeiträumen sie kann (früheste Anreise bis späteste Abreise). Dann den Link kopieren und zurückschicken.', 'Everyone enters when they can go (earliest check-in to latest check-out), then copies the link and sends it back.')),
        h('ul', { class: 'rows' }, plan.people.map(p => {
          const free = p.free || (p.free = []);
          return h('li', {}, who(p, 'strong'), free.map((r, i) => h('span', {},
            field(say('frei ab', 'free from'), input(`fa-${p.id}-${i}`, r, 0, { type: 'date' })),
            field(say('bis', 'until'), input(`fb-${p.id}-${i}`, r, 1, { type: 'date' })),
            button('✕', () => { free.splice(i, 1); changed(true); }, { 'aria-label': say(`Zeitraum ${i + 1} von ${nameOf(p)} entfernen`, `Remove period ${i + 1} of ${nameOf(p)}`) }))),
            button(say('+ Zeitraum', '+ Period'), () => { free.push(['', '']); changed(true); }, { id: `fp-${p.id}`, disabled: free.length >= 6 }));
        })));
    },
    out(el) {
      const windows = C.dateWindows(plan.people.map(p => p.free || []), plan.poll.nights, plan.poll.prices);
      const cal = calendarView(windows[0]);
      if (cal) el.append(cal);
      if (!windows.length) { el.append(say('Noch kein Zeitraum, der lang genug ist.', 'No period long enough yet.')); return; }
      const most = windows[0].who.length;
      const priced = windows.filter(w => w.price && w.who.length === most).sort((a, b) => a.price - b.price)[0];
      el.append(h('ol', {}, windows.map(w => h('li', {},
        h('strong', {}, `${day(w.start)} – ${day(w.end)}`), ` · ${w.who.length}/${plan.people.length} ${say('können', 'can go')}`,
        w.who.length < plan.people.length ? [` (${say('ohne', 'without')} `, plan.people.filter((p, i) => !w.who.includes(i)).map((p, i) => [i ? ', ' : '', who(p)]), ')'] : '',
        ` · ${w.weekend} ${say('Fr/Sa-Nächte', 'Fri/Sat nights')}`, priced === w ? ` · ${say('günstigster eingetragener Preis', 'cheapest price entered')}` : '',
        h('div', {},
          h('a', { href: C.airbnbSearch({ lang: en ? 'en' : 'de', city: plan.trip.city, checkin: w.start, checkout: w.end, adults: w.who.length }), target: '_blank', rel: 'noopener noreferrer' }, say('Preise ansehen', 'Check prices')), ' ',
          h('input', { id: `pr-${w.start}`, type: 'number', min: 0, step: 10, value: w.price || '', placeholder: say('Preis €', 'price €'), 'aria-label': say(`Gesehener Preis ab ${day(w.start)}`, `Price seen from ${day(w.start)}`), onchange: ev => {
            const v = C.num(ev.target.value);
            if (v) plan.poll.prices[w.start] = v; else delete plan.poll.prices[w.start];
            setTimeout(changed);
          } }), ' ',
          button(say('Termin übernehmen', 'Use these dates'), () => { plan.trip.checkin = w.start; plan.trip.checkout = w.end; changed(true); }, { id: `use-${w.start}`, 'aria-label': say(`Termin ab ${day(w.start)} übernehmen`, `Use dates from ${day(w.start)}`) }))))),
        h('p', { class: 'hint' }, say('StayMatch kennt keine Preise. Für die günstigste Woche: Zeiträume bei Airbnb ansehen und den Preis eintragen. Wochenend-Nächte sind meist teurer.', 'StayMatch does not know prices. To find the cheapest week, check the periods on Airbnb and enter the price. Weekend nights usually cost more.')));
    },
  });

  // ---------- Kosten fair aufteilen (IDEEN 237) ----------
  cleaners.push((s, plan) => {
    const r = s.rent && typeof s.rent === 'object' ? s.rent : {};
    const bids = {};
    for (const [pid, row] of Object.entries(r.bids && typeof r.bids === 'object' ? r.bids : {}).slice(0, 12)) {
      if (ID.test(pid) && row && typeof row === 'object') bids[pid] = Object.fromEntries(Object.entries(row).filter(([k]) => ID.test(k)).slice(0, 12).map(([k, v]) => [k, C.num(v)]));
    }
    plan.rent = { total: C.num(r.total) || '', common: r.common === undefined ? 40 : Math.min(C.num(r.common), 100), mode: r.mode === 'auction' ? 'auction' : 'size', bids };
    plan.rooms = withIds(s.rooms, 12).map(x => ({ id: x.id, name: str(x.name, 30), size: C.num(x.size) || '', beds: Math.min(Math.round(C.num(x.beds)) || 1, 8) }));
  });
  const roomName = (r, i) => r.name || say(`Zimmer ${i + 1}`, `Room ${i + 1}`);
  // ---------- Wer schläft wo (IDEEN 238) ----------
  const sleepers = () => plan.people.map(p => ({ ...p, partner: plan.people.findIndex(q => q !== p && (q.id === p.partner || q.partner === p.id)) }));
  const assignment = () => plan.rooms.length ? C.assignRooms(sleepers(), plan.rooms.map(r => r.beds)) : null;
  const roomOccupants = () => { const a = assignment(); return a && plan.rooms.map((r, i) => plan.people.filter((p, j) => a.room[j] === i)); };

  sections.push({
    id: 'zimmer', title: say('Zimmer: wer schläft wo', 'Rooms: who sleeps where'),
    form(el) {
      el.append(
        h('ul', { class: 'rows' }, plan.rooms.map((r, i) => h('li', {},
          field(say('Zimmer', 'Room'), input(`rn-${r.id}`, r, 'name', { maxlength: 30, placeholder: roomName(r, i) })),
          field('m²', input(`rs-${r.id}`, r, 'size', { type: 'number', min: 0, inputmode: 'numeric' })),
          field(say('Schlafplätze', 'Beds'), input(`rb-${r.id}`, r, 'beds', { type: 'number', min: 1, max: 8, inputmode: 'numeric' })),
          button('✕', () => { plan.rooms.splice(i, 1); changed(true); }, { 'aria-label': say(`Zimmer ${i + 1} entfernen`, `Remove room ${i + 1}`) })))),
        h('p', {}, button(say('+ Zimmer', '+ Room'), () => { plan.rooms.push({ id: uid(), name: '', size: '', beds: 1 }); changed(true); }, { id: 'addRoom', disabled: plan.rooms.length >= 12 })));
      el.append(h('ul', { class: 'rows' }, plan.people.map(p => h('li', {},
        who(p, 'strong'),
        check(`sn-${p.id}`, p, 'snore', say('schnarcht', 'snores')),
        check(`li-${p.id}`, p, 'light', say('schläft leicht', 'light sleeper')),
        check(`ea-${p.id}`, p, 'early', say('steht früh auf', 'early riser')),
        check(`la-${p.id}`, p, 'late', say('kommt spät heim', 'night owl')),
        field(say('Paar mit', 'Couple with'), select(`pa-${p.id}`, p, 'partner', [['', '–'], ...plan.people.filter(q => q !== p).map(q => [q.id, nameOf(q), q.id])], () => {
          for (const q of plan.people) if (q !== p && (q.id === p.partner || q.partner === p.id)) q.partner = q.id === p.partner ? p.id : '';
          changed(true);
        }))))));
    },
    out(el) {
      if (!plan.rooms.length) { el.append(say('Trag die Zimmer mit ihren Schlafplätzen ein.', 'Add the rooms and their beds.')); return; }
      const a = assignment();
      if (!a) { el.append(say('Es gibt weniger Schlafplätze als Personen.', 'There are fewer beds than people.')); return; }
      const text = { apart: say('sind ein Paar, liegen aber getrennt', 'are a couple but in different rooms'), snore: say('Schnarchen im selben Zimmer (Ohrstöpsel?)', 'snoring in the same room (earplugs?)'),
        rhythm: say('früh auf und spät heim im selben Zimmer', 'early riser and night owl share a room'), couple: say('teilen ein Zimmer mit einem Paar', 'share a room with a couple') };
      el.append(h('ul', {}, roomOccupants().map((people, i) => h('li', {}, `${roomName(plan.rooms[i], i)}: `, people.length ? people.map((p, j) => [j ? ', ' : '', who(p)]) : say('bleibt leer', 'stays empty')))));
      const bad = C.conflicts(sleepers(), a.room);
      el.append(bad.length ? h('ul', { class: 'hint' }, bad.map(([kind, i, j]) => h('li', {}, who(plan.people[i]), ' + ', who(plan.people[j]), `: ${text[kind]}`)))
        : h('p', { class: 'hint' }, say('Passt ohne Konflikte.', 'No conflicts.')));
    },
  });

  sections.push({
    id: 'miete', title: say('Kosten fair aufteilen: Zimmer für Zimmer', 'Split the rent fairly, room by room'),
    form(el) {
      el.append(
        field(say('Unterkunft gesamt (€)', 'Total for the place (€)'), input('rentTotal', plan.rent, 'total', { type: 'number', min: 0, step: 10, inputmode: 'numeric' })),
        field(say('Aufteilung', 'How to split'), select('rentMode', plan.rent, 'mode', [['size', say('nach Zimmergröße', 'by room size')], ['auction', say('Zimmer-Auktion (jede Person bietet)', 'room auction (everyone bids)')]], () => changed(true))));
      if (plan.rent.mode === 'size') {
        el.append(field(say('Anteil Gemeinschaftsräume (%)', 'Share for common areas (%)'), input('rentCommon', plan.rent, 'common', { type: 'number', min: 0, max: 100, step: 5 })));
        return;
      }
      el.append(h('p', { class: 'hint' }, say('Jede Person trägt ein, was ihr jedes Zimmer wert ist (in € für die ganze Reise). Ein Zimmer pro Person.', 'Everyone enters what each room is worth to them (in € for the whole trip). One room per person.')));
      if (!plan.rooms.length || plan.rooms.length !== plan.people.length) return;
      el.append(h('div', { class: 'scroll' }, h('table', {},
        h('thead', {}, h('tr', {}, h('th', {}, say('Gebot', 'Bid')), plan.rooms.map((r, i) => h('th', {}, roomName(r, i))))),
        h('tbody', {}, plan.people.map(p => {
          const row = plan.rent.bids[p.id] || (plan.rent.bids[p.id] = {});
          return h('tr', {}, h('th', {}, who(p)), plan.rooms.map((r, i) => h('td', {}, input(`bid-${p.id}-${r.id}`, row, r.id, { type: 'number', min: 0, step: 10, 'aria-label': `${nameOf(p)}: ${roomName(r, i)}` }))));
        })))));
    },
    out(el) {
      const total = C.num(plan.rent.total);
      if (!total || !plan.rooms.length) { el.append(say('Trag den Gesamtpreis und mindestens ein Zimmer ein.', 'Enter the total price and at least one room.')); return; }
      if (plan.rent.mode === 'auction') {
        if (plan.rooms.length !== plan.people.length) { el.append(say(`Für die Auktion braucht es gleich viele Zimmer wie Personen (${plan.people.length}).`, `The auction needs as many rooms as people (${plan.people.length}).`)); return; }
        if (plan.people.length > 10) { el.append(say('Die Auktion geht bis 10 Personen.', 'The auction works for up to 10 people.')); return; }
        const res = C.rentAuction(total, plan.people.map(p => plan.rooms.map(r => plan.rent.bids[p.id]?.[r.id])));
        el.append(h('ul', {}, plan.people.map((p, i) => h('li', {}, who(p), `: ${roomName(plan.rooms[res.room[i]], res.room[i])}, ${money(res.price[res.room[i]])}`))),
          h('p', { class: 'hint' }, res.price.some(x => x < 0)
            ? say('Ein Preis ist negativ: Die Gebote liegen so weit auseinander, dass jemand fürs schlechtere Zimmer Geld bekommt.', 'One price is negative: the bids differ so much that someone is paid to take the weaker room.')
            : say('Nach den Geboten würde niemand lieber zum Preis eines anderen tauschen.', 'Going by the bids, nobody would rather swap at the other price.')));
        return;
      }
      const occ = roomOccupants();
      const used = plan.rooms.map((r, i) => i).filter(i => !occ || occ[i].length);
      const prices = C.rentBySize(total, used.map(i => ({ size: plan.rooms[i].size, people: occ ? occ[i].length : plan.rooms[i].beds })), plan.rent.common / 100);
      el.append(h('ul', {}, used.map((i, k) => {
        const names = occ?.[i] || [], heads = occ ? names.length : plan.rooms[i].beds;
        return h('li', {}, `${roomName(plan.rooms[i], i)}: ${money(prices[k])}`, heads > 1 ? ` (${money(prices[k] / heads)} ${say('pro Kopf', 'per head')})` : '',
          names.length ? [' – ', names.map((p, j) => [j ? ', ' : '', who(p)])] : '');
      })));
    },
  });

  // ---------- Gemeinsame Kostenliste und Splitwise-Export (IDEEN 239) ----------
  cleaners.push((s, plan) => {
    plan.costs = withIds(s.costs, 100).map(c => ({ id: c.id, what: str(c.what), amount: C.num(c.amount) || '', payer: ID.test(c.payer) ? c.payer : '',
      skip: (Array.isArray(c.skip) ? c.skip : []).filter(x => ID.test(x)).slice(0, 12) }));
  });
  const costRows = () => plan.costs.map(c => ({ what: c.what, amount: c.amount, payer: plan.people.findIndex(p => p.id === c.payer),
    for: plan.people.map((p, i) => i).filter(i => !c.skip.includes(plan.people[i].id)) }));
  const addCost = (what = '', amount = '') => { plan.costs.push({ id: uid(), what, amount, payer: plan.people[0]?.id || '', skip: [] }); changed(true); };

  sections.push({
    id: 'kasse', title: say('Kostenliste', 'Shared costs'),
    form(el) {
      el.append(h('ul', { class: 'rows' }, plan.costs.map((c, k) => h('li', {},
        field(say('Wofür', 'What'), input(`cw-${c.id}`, c, 'what', { maxlength: 60 })),
        field('€', input(`ca-${c.id}`, c, 'amount', { type: 'number', min: 0, step: 0.01, inputmode: 'decimal' })),
        field(say('Bezahlt von', 'Paid by'), select(`cp-${c.id}`, c, 'payer', [['', '–'], ...plan.people.map(p => [p.id, nameOf(p), p.id])])),
        h('fieldset', {}, h('legend', {}, say('Für', 'For')), plan.people.map(p => h('label', { class: 'chk' },
          h('input', { id: `cf-${c.id}-${p.id}`, type: 'checkbox', checked: !c.skip.includes(p.id), onchange: ev => {
            c.skip = ev.target.checked ? c.skip.filter(x => x !== p.id) : [...c.skip, p.id];
            changed();
          } }), who(p)))),
        button('✕', () => { plan.costs.splice(k, 1); changed(true); }, { 'aria-label': say(`Ausgabe ${k + 1} entfernen`, `Remove expense ${k + 1}`) })))),
        h('p', {}, button(say('+ Ausgabe', '+ Expense'), () => addCost(), { id: 'addCost', disabled: plan.costs.length >= 100 }), ' ',
          button(say('Unterkunft übernehmen', 'Add the accommodation'), () => addCost(say('Unterkunft', 'Accommodation'), plan.rent.total), { id: 'addStay' })));
    },
    out(el) {
      const rows = costRows(), bal = C.balances(plan.people.length, rows), moves = C.settle(bal);
      if (!rows.some(r => C.num(r.amount))) { el.append(say('Noch keine Ausgaben.', 'No expenses yet.')); return; }
      el.append(h('p', {}, `${say('Zusammen', 'Total')}: ${money(rows.reduce((n, r) => n + C.num(r.amount), 0))}`),
        h('ul', {}, plan.people.map((p, i) => h('li', {}, who(p), `: ${bal[i] > 0 ? say('bekommt', 'gets') : bal[i] < 0 ? say('schuldet', 'owes') : say('quitt', 'settled')}`, bal[i] ? ` ${money(Math.abs(bal[i]) / 100)}` : ''))),
        h('h3', {}, say('So ist alles ausgeglichen', 'How to settle up')),
        moves.length ? h('ul', {}, moves.map(m => h('li', {}, who(plan.people[m.from]), ' → ', who(plan.people[m.to]), `: ${money(m.amount / 100)}`))) : h('p', {}, say('Nichts zu überweisen.', 'Nothing to transfer.')));
      const csv = () => C.splitwiseCsv(plan.people.map(nameOf), costRows(), new Date().toISOString().slice(0, 10));
      el.append(h('p', {}, button(say('CSV im Splitwise-Format laden', 'Download CSV in Splitwise format'), () => {
        const url = URL.createObjectURL(new Blob([csv()], { type: 'text/csv;charset=utf-8' }));
        h('a', { href: url, download: 'staymatch-kosten.csv' }).click();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
      }, { id: 'csv' })),
        h('p', { class: 'hint' }, say('Splitwise selbst nimmt keine Dateien an. Die CSV hat dieselben Spalten wie ein Splitwise-Export und öffnet sich in jeder Tabellen-App.', 'Splitwise itself does not import files. The CSV has the same columns as a Splitwise export and opens in any spreadsheet app.')));
    },
  });

  // ---------- Budget je Person (IDEEN 240) ----------
  const airbnbLink = (total, label) => h('a', { href: C.airbnbSearch({ lang: en ? 'en' : 'de', ...plan.trip, adults: plan.people.length, total }), target: '_blank', rel: 'noopener noreferrer' }, label);

  sections.push({
    id: 'budget', title: say('Budget je Person', 'Budget per person'),
    form(el) {
      el.append(h('p', { class: 'hint' }, say('Höchstbetrag je Person nur für die Unterkunft, ganze Reise.', 'Each person’s limit for accommodation only, whole trip.')),
        h('div', {}, plan.people.map(p => field(who(p), input(`mx-${p.id}`, p, 'max', { type: 'number', min: 0, step: 10, inputmode: 'numeric' })))));
    },
    out(el) {
      const max = plan.people.map(p => p.max), b = C.budgets(max);
      if (!b) { el.append(say('Trag bei allen einen Höchstbetrag ein.', 'Enter a limit for everyone.')); return; }
      const nights = C.nightsBetween(plan.trip.checkin, plan.trip.checkout);
      const perNight = total => nights ? ` (${money(total / nights)} ${say('pro Nacht', 'per night')})` : '';
      el.append(h('ul', {},
        h('li', {}, `${say('Wenn alle gleich viel zahlen: bis', 'If everyone pays the same: up to')} ${money(b.equal)}${perNight(b.equal)}. `, airbnbLink(b.equal, say('Passende Unterkünfte suchen', 'Find matching places'))),
        b.capped > b.equal ? h('li', {}, `${say('Wenn die anderen mehr übernehmen: bis', 'If the others cover more: up to')} ${money(b.capped)}${perNight(b.capped)}. `, airbnbLink(b.capped, say('Mit diesem Budget suchen', 'Search with this budget'))) : null));
      if (!nights) el.append(h('p', { class: 'hint' }, say('Mit An- und Abreise übernimmt der Link auch den Höchstpreis.', 'With check-in and check-out the link also sets the price limit.')));
      const price = C.num(plan.rent.total);
      if (!price) return;
      const shares = C.fairShares(price, max);
      el.append(h('h3', {}, `${say('Für die Unterkunft über', 'For the place at')} ${money(price)}`),
        shares ? h('ul', {}, plan.people.map((p, i) => h('li', {}, who(p), `: ${money(shares[i])}`)))
          : h('p', {}, say(`Das passt nicht: Es fehlen ${money(price - b.capped)}.`, `That does not fit: ${money(price - b.capped)} short.`)));
    },
  });

  // ---------- Eine Nacht mehr? (IDEEN 794) ----------
  cleaners.push((s, plan) => {
    const m = s.more && typeof s.more === 'object' ? s.more : {};
    plan.more = { night: C.num(m.night) || '', daily: C.num(m.daily) || '' };
  });
  sections.push({
    id: 'nacht', title: say('Eine Nacht mehr?', 'One more night?'),
    form(el) {
      el.append(h('p', { class: 'hint' }, say('Rechnet mit dem Gesamtpreis, den Daten und den Höchstbeträgen von oben.', 'Uses the total price, dates and limits from above.')),
        field(say('Preis der Zusatznacht für alle (€, leer = Schnitt)', 'Price of the extra night for everyone (€, empty = average)'), input('moreNight', plan.more, 'night', { type: 'number', min: 0, step: 5, inputmode: 'numeric' })),
        field(say('Essen und Sonstiges je Person und Tag (€)', 'Food and other costs per person per day (€)'), input('moreDaily', plan.more, 'daily', { type: 'number', min: 0, step: 5, inputmode: 'numeric' })));
    },
    out(el) {
      const r = C.extraNight({ total: plan.rent.total, nights: C.nightsBetween(plan.trip.checkin, plan.trip.checkout), night: plan.more.night, daily: plan.more.daily, people: plan.people.length, maxes: plan.people.map(p => p.max) });
      if (!r) { el.append(say('Trag den Preis der Zusatznacht ein, oder oben den Gesamtpreis samt An- und Abreise.', 'Enter the price of the extra night, or the total price with check-in and check-out above.')); return; }
      el.append(h('p', {}, h('strong', {}, `${money(r.perPerson)} ${say('pro Person', 'per person')}`),
        ` (${say('Unterkunft', 'accommodation')} ${money(r.stay)}${C.num(plan.more.daily) ? ` + ${say('vor Ort', 'on site')} ${money(C.num(plan.more.daily))}` : ''})`));
      if (r.newTotal !== null) el.append(h('p', {}, `${say('Unterkunft dann zusammen', 'Accommodation then')}: ${money(r.newTotal)}`));
      if (r.fits === null) el.append(h('p', { class: 'hint' }, say('Ob es ins Budget passt, sehen wir, wenn oben der Gesamtpreis und bei allen ein Höchstbetrag steht.', 'To check the budget, enter the total price and everyone’s limit above.')));
      else if (!r.fits) el.append(h('p', {}, say(`Passt nicht ins Budget: Es fehlen ${money(r.short)}.`, `Does not fit the budget: ${money(r.short)} short.`)));
      else if (!r.over.length) el.append(h('p', {}, say('Passt ins Budget, auch wenn alle gleich viel zahlen.', 'Fits the budget, even if everyone pays the same.')));
      else el.append(h('p', {}, say('Passt nur, wenn die anderen mehr übernehmen. Zu teuer bei gleicher Teilung für: ', 'Fits only if others cover more. Too expensive with an equal split for: '), r.over.map((i, k) => [k ? ', ' : '', who(plan.people[i])]), '.'));
    },
  });

  // ---------- Anreise aus verschiedenen Städten (IDEEN 241) ----------
  const cityName = c => (en && c.alias ? c.alias : c.name);
  const hours = x => `${Math.floor(Math.round(x * 2) / 2)}${Math.round(x * 2) % 2 ? (en ? '.5' : ',5') : ''} h`;
  const legText = l => l.mode === 'home' ? say('wohnt dort', 'lives there') : `${l.km} km, ${l.mode === 'train' ? say('Bahn', 'train') : say('Flug', 'flight')}, ${say('ca.', 'about')} ${hours(l.hours)}, ${l.co2} kg CO₂`;

  sections.push({
    id: 'anreise', title: say('Anreise: wer kommt von wo', 'Getting there: who starts where'),
    form(el) {
      el.append(h('datalist', { id: 'cityList' }, C.CITIES.map(c => h('option', { value: cityName(c) }))),
        h('div', {}, plan.people.map(p => field(who(p), input(`ho-${p.id}`, p, 'home', { list: 'cityList', maxlength: 40 })))));
    },
    out(el) {
      const known = plan.people.map(p => ({ p, city: C.findCity(p.home) })).filter(x => x.city);
      const unknown = plan.people.filter(p => p.home && !C.findCity(p.home));
      if (unknown.length) el.append(h('p', { class: 'hint' }, say(`Nicht in der Städteliste: ${unknown.map(p => p.home).join(', ')}. Nimm die nächste größere Stadt.`, `Not in the city list: ${unknown.map(p => p.home).join(', ')}. Use the nearest larger city.`)));
      if (!known.length) { el.append(say('Trag ein, von wo jede Person losfährt.', 'Enter where everyone starts.')); return; }
      const dest = C.findCity(plan.trip.city);
      if (dest) el.append(h('h3', {}, say(`Nach ${cityName(dest)}`, `To ${cityName(dest)}`)), h('ul', {}, known.map(x => h('li', {}, who(x.p), `: ${legText(C.leg(x.city, dest))}`))));
      el.append(h('h3', {}, say('Fairste Treffpunkte', 'Fairest meeting points')), h('ol', {}, C.meetingPoints(known.map(x => x.city)).map(m => h('li', {},
        h('strong', {}, cityName(m.city)), ` – ${say('längste Anreise', 'longest trip')} ${hours(m.worst)}, ${say('zusammen', 'combined')} ${hours(m.total)}, ${m.co2} kg CO₂ `,
        button(say('als Ziel wählen', 'choose'), () => { plan.trip.city = cityName(m.city); changed(true); }, { 'aria-label': say(`${cityName(m.city)} als Ziel wählen`, `Choose ${cityName(m.city)}`) })))),
        h('p', { class: 'hint' }, say('Grobe Schätzung aus der Luftlinie, keine Fahrpläne und keine Preise. CO₂ für Hin- und Rückweg.', 'Rough estimate from straight-line distance, no timetables and no prices. CO₂ for the round trip.')));
    },
  });

  // ---------- Wer organisiert? (IDEEN 244) ----------
  // Feste Kennungen für die Vorschläge, damit sie beim Zusammenführen nicht doppelt werden
  const TASKS = [['book', say('Unterkunft buchen', 'Book the place')], ['travel', say('Anreise buchen', 'Book travel')], ['shop', say('Einkauf für den ersten Abend', 'Shopping for the first evening')],
    ['papers', say('Ausweise und Versicherung prüfen', 'Check IDs and insurance')], ['checkin', say('Check-in mit dem Gastgeber klären', 'Arrange check-in with the host')], ['money', say('Kasse abrechnen', 'Settle the shared costs')]];
  cleaners.push((s, plan) => {
    plan.tasks = Array.isArray(s.tasks) ? withIds(s.tasks, 40).map(x => ({ id: x.id, text: str(x.text, 80), who: ID.test(x.who) ? x.who : '', done: !!x.done }))
      : TASKS.map(([id, text]) => ({ id, text, who: '', done: false }));
  });
  const tasksText = () => plan.tasks.filter(x => x.text).map(x => `${x.done ? '✅' : '⬜'} ${x.text}: ${byId(x.who) ? nameOf(byId(x.who)) : say('noch offen', 'unassigned')}`).join('\n');

  sections.push({
    id: 'aufgaben', title: say('Wer organisiert?', 'Who organises what?'),
    form(el) {
      el.append(h('ul', { class: 'rows' }, plan.tasks.map((x, i) => h('li', {},
        h('input', { id: `td-${x.id}`, type: 'checkbox', checked: x.done, 'aria-label': say(`Aufgabe ${i + 1} erledigt`, `Task ${i + 1} done`), onchange: ev => { x.done = ev.target.checked; changed(); } }),
        input(`tt-${x.id}`, x, 'text', { maxlength: 80, 'aria-label': say(`Aufgabe ${i + 1}`, `Task ${i + 1}`) }),
        select(`tw-${x.id}`, x, 'who', [['', say('noch offen', 'unassigned')], ...plan.people.map(p => [p.id, nameOf(p), p.id])], undefined, say(`Wer macht Aufgabe ${i + 1}`, `Who does task ${i + 1}`)),
        button('✕', () => { plan.tasks.splice(i, 1); changed(true); }, { 'aria-label': say(`Aufgabe ${i + 1} entfernen`, `Remove task ${i + 1}`) })))),
        h('p', {}, button(say('+ Aufgabe', '+ Task'), () => { plan.tasks.push({ id: uid(), text: '', who: '', done: false }); changed(true); }, { id: 'addTask', disabled: plan.tasks.length >= 40 })),
        copyButton(say('Liste für den Gruppenchat kopieren', 'Copy the list for the group chat'), tasksText));
    },
    out(el) {
      const open = plan.tasks.filter(x => !x.done);
      el.append(open.length ? say(`${open.length} offen, davon ${open.filter(x => !byId(x.who)).length} ohne Namen.`, `${open.length} open, ${open.filter(x => !byId(x.who)).length} of them unassigned.`) : say('Alles erledigt.', 'All done.'));
    },
  });

  // ---------- Packliste (IDEEN 245) ----------
  const ACTS = [['beach', say('Strand', 'Beach')], ['hike', say('Wandern', 'Hiking')], ['party', say('Ausgehen', 'Night out')], ['sights', say('Sightseeing', 'Sightseeing')], ['sport', say('Sport', 'Sport')], ['work', say('Arbeiten', 'Work')], ['kids', say('Mit Kindern', 'With kids')]];
  cleaners.push((s, plan) => {
    const pack = s.pack && typeof s.pack === 'object' ? s.pack : {};
    const on = (o, keys) => Object.fromEntries(keys.filter(k => o && o[k] === true).map(k => [k, true]));
    plan.pack = { acts: on(pack.acts, ACTS.map(a => a[0])), done: on(pack.done, Object.keys(pack.done || {}).filter(k => /^[a-z]{1,12}$/.test(k)).slice(0, 80)) };
  });
  const packing = () => C.packingList({ city: plan.trip.city, month: plan.trip.checkin.slice(5, 7), nights: C.nightsBetween(plan.trip.checkin, plan.trip.checkout), acts: plan.pack.acts });
  const packText = () => packing().map(g => `${en ? g.en : g.de}\n${g.items.map(([k, de, e]) => `${plan.pack.done[k] ? '✅' : '⬜'} ${en ? e : de}`).join('\n')}`).join('\n\n');

  sections.push({
    id: 'packen', title: say('Packliste', 'Packing list'),
    form(el) {
      el.append(h('p', { class: 'hint' }, say('Richtet sich nach Reiseziel und Daten oben und nach dem, was ihr vorhabt.', 'Follows the destination and dates above and what you plan to do.')),
        h('div', {}, ACTS.map(([k, label]) => check(`act-${k}`, plan.pack.acts, k, label))),
        copyButton(say('Packliste kopieren', 'Copy the packing list'), packText));
    },
    out(el) {
      for (const g of packing()) {
        el.append(h('h3', {}, en ? g.en : g.de), h('div', { class: 'pack' }, g.items.map(([k, de, e]) => h('label', { class: 'chk' },
          h('input', { id: `pk-${k}`, type: 'checkbox', checked: plan.pack.done[k], onchange: ev => { plan.pack.done[k] = ev.target.checked; write(STORE, plan); } }), h('span', {}, en ? e : de)))));
      }
      if (C.findCity(plan.trip.city)?.coast && !plan.pack.acts.beach) el.append(h('p', { class: 'hint' }, say('Euer Ziel liegt am Meer: Mit „Strand“ kommen Badesachen dazu.', 'Your destination is by the sea: tick “Beach” to add swimwear.')));
    },
  });

  // ---------- Städtedaten aus /data/ (nur gleiche Herkunft), Rechnung wie im Viertel-Finder ----------
  const cityCache = new Map();
  const loadScript = src => new Promise((ok, fail) => { const s = h('script', { src, onload: ok, onerror: () => { s.remove(); fail(new Error(src)); } }); document.head.append(s); });
  let engine;
  const loadEngine = () => engine || (engine = (async () => {
    if (!window.StayMatchCore) await loadScript('/core.js');
    if (!window.StayMatch) await loadScript('/scoring.js');
    return window.StayMatch;
  })().catch(e => { engine = null; throw e; }));
  // { areas, pois, geo } oder null, wenn es zu der Stadt keine Datei gibt
  async function cityData(name) {
    const key = String(name || '').trim().toLowerCase();
    if (!key) return null;
    if (cityCache.has(key)) return cityCache.get(key);
    const get = async url => { const r = await fetch(url); if (!r.ok) throw new Error(url); return r.json(); };
    const index = await get('/data/index.json');
    const file = Object.hasOwn(index, key) && typeof index[key] === 'string' && /^[\w-]+\.json(\?v=\w+)?$/.test(index[key]) ? index[key] : null;
    if (!file) return null;
    const SM = await loadEngine(), m = SM.fromFile(await get('/data/' + file)), { areas, pois } = SM.buildData(m.rows);
    SM.scoreAreas(areas, pois, 800); SM.annotateCentre(areas, m.geo); SM.annotateSea(areas, pois);
    const data = { areas, pois, geo: m.geo };
    cityCache.set(key, data);
    return data;
  }
  // Die besten Viertel für einen Reisetyp: gleiche Auswahl wie im Viertel-Finder
  function topAreas(data, type, n = 3) {
    const SM = window.StayMatch, ppl = [{ name: 'x', type, w: SM.weightsOf({ type }) }];
    for (const a of data.areas) a.group = SM.groupScore(a.norm, ppl);
    return SM.pickDiverse(SM.sortAreas(SM.eligibleAreas(data.areas, ppl, 6000).withData, 'fair'), n, 1200);
  }
  const noCity = () => say('Für diese Stadt liegen keine vorab geladenen Daten vor. Nutze den Viertel-Finder.', 'No preloaded data for this city. Use the neighbourhood finder.');
  const loadFailed = () => say('Die Stadtdaten konnten nicht geladen werden. Bitte noch einmal versuchen.', 'Could not load the city data. Please try again.');

  // ---------- Roadtrip: mehrere Städte nacheinander (IDEEN 793) ----------
  const STOP_TYPES = [['chill', say('Entspannt', 'Relaxed')], ['party', say('Party', 'Party')], ['sights', say('Sightseeing', 'Sightseeing')], ['foodie', say('Essen', 'Foodie')], ['culture', say('Kultur', 'Culture')], ['nature', say('Natur', 'Nature')]];
  cleaners.push((s, plan) => {
    plan.stops = withIds(s.stops, 8).map(x => ({ id: x.id, city: str(x.city, 40), nights: Math.min(Math.round(C.num(x.nights)), 30) || '', type: STOP_TYPES.some(t => t[0] === x.type) ? x.type : 'chill', area: str(x.area, 60) }));
  });
  const suggested = new Map(); // je Etappe: Ergebnis der Viertel-Suche (nur für diese Sitzung)
  async function suggest(stop) {
    const key = `${stop.city}|${stop.type}`;
    suggested.set(stop.id, { key, text: say('Lade Stadtdaten …', 'Loading city data …') });
    update();
    try {
      const data = await cityData(stop.city);
      suggested.set(stop.id, data ? { key, areas: topAreas(data, stop.type).map(a => ({ name: a.name, score: a.group.total })) } : { key, text: noCity() });
    } catch { suggested.set(stop.id, { key, text: loadFailed() }); }
    update();
  }

  sections.push({
    id: 'roadtrip', title: say('Roadtrip: mehrere Städte nacheinander', 'Road trip: several cities in a row'),
    form(el) {
      el.append(h('p', { class: 'hint' }, say('Die erste Etappe beginnt an eurem Anreisetag (oben), jede weitere schließt an.', 'The first stop starts on your check-in date (above), each next one follows on.')),
        h('ol', { class: 'rows' }, plan.stops.map((s, i) => h('li', {},
          field(say('Stadt', 'City'), input(`sc-${s.id}`, s, 'city', { maxlength: 40, placeholder: i ? 'Porto' : 'Lissabon' })),
          field(say('Nächte', 'Nights'), input(`sn2-${s.id}`, s, 'nights', { type: 'number', min: 1, max: 30, inputmode: 'numeric' })),
          field(say('Reisetyp', 'Trip type'), select(`sy-${s.id}`, s, 'type', STOP_TYPES)),
          i ? button('↑', () => { plan.stops.splice(i - 1, 0, ...plan.stops.splice(i, 1)); changed(true); }, { id: `su-${s.id}`, 'aria-label': say(`Etappe ${i + 1} nach vorn`, `Move stop ${i + 1} up`) }) : null,
          button('✕', () => { plan.stops.splice(i, 1); changed(true); }, { 'aria-label': say(`Etappe ${i + 1} entfernen`, `Remove stop ${i + 1}`) })))),
        h('p', {}, button(say('+ Etappe', '+ Stop'), () => { plan.stops.push({ id: uid(), city: '', nights: 2, type: 'chill', area: '' }); changed(true); }, { id: 'addStop', disabled: plan.stops.length >= 8 })));
    },
    out(el) {
      const stops = plan.stops.filter(s => s.city);
      if (!stops.length) { el.append(say('Trag die Städte in Reisereihenfolge ein.', 'Add the cities in travel order.')); return; }
      const dates = C.stopDates(plan.trip.checkin, stops);
      el.append(h('ol', {}, stops.map((s, i) => {
        const d = dates[i], found = suggested.get(s.id), fresh = found && found.key === `${s.city}|${s.type}` ? found : null;
        const q = new URLSearchParams({ c: s.city, t: s.type, ...(d.checkin ? { i: d.checkin, o: d.checkout } : {}) });
        return h('li', {},
          h('strong', {}, s.city), ` · ${d.nights} ${say(d.nights === 1 ? 'Nacht' : 'Nächte', d.nights === 1 ? 'night' : 'nights')}`, d.checkin ? ` · ${day(d.checkin)} – ${day(d.checkout)}` : '',
          s.area ? ` · ${say('Viertel', 'area')}: ${s.area}` : '',
          h('div', {},
            button(say('Viertel vorschlagen', 'Suggest areas'), () => suggest(s), { id: `sv-${s.id}` }), ' ',
            h('a', { href: `${en ? '/en/app' : '/app'}?${q}`, target: '_blank', rel: 'noopener' }, say('Viertel-Finder', 'Neighbourhood finder')), ' · ',
            h('a', { href: C.airbnbSearch({ lang: en ? 'en' : 'de', city: s.area ? `${s.area}, ${s.city}` : s.city, checkin: d.checkin, checkout: d.checkout, adults: plan.people.length }), target: '_blank', rel: 'noopener noreferrer' }, say('Unterkünfte suchen', 'Find places'))),
          fresh?.text ? h('p', { class: 'hint' }, fresh.text) : null,
          fresh?.areas ? h('ul', {}, fresh.areas.map((a, k) => h('li', {}, `${a.name} (${a.score}/100) `,
            button(s.area === a.name ? '✓' : say('wählen', 'choose'), () => { s.area = a.name; changed(); }, { id: `sa-${s.id}-${k}`, 'aria-label': say(`${a.name} für ${s.city} wählen`, `Choose ${a.name} for ${s.city}`) })))) : null);
      })));
      const total = dates.reduce((n, d) => n + d.nights, 0), planned = C.nightsBetween(plan.trip.checkin, plan.trip.checkout);
      el.append(h('p', { class: 'hint' }, say(`${total} ${total === 1 ? 'Nacht' : 'Nächte'} in ${stops.length} ${stops.length === 1 ? 'Stadt' : 'Städten'}.`, `${total} ${total === 1 ? 'night' : 'nights'} in ${stops.length} ${stops.length === 1 ? 'city' : 'cities'}.`),
        planned && planned !== total ? say(` Oben stehen ${planned} Nächte.`, ` The dates above cover ${planned} nights.`) : ''));
    },
  });

  // ---------- Treffpunkt: Bar in der Mitte (IDEEN 798) ----------
  cleaners.push((s, plan) => {
    const m = s.split && typeof s.split === 'object' ? s.split : {};
    plan.split = { city: str(m.city, 40), a: str(m.a, 60), b: str(m.b, 60) };
  });
  let splitData = null, splitNote = ''; // geladene Stadt: { city, data }
  const splitCity = () => plan.split.city || plan.trip.city;
  async function loadSplit() {
    const city = splitCity();
    if (!city) return;
    splitNote = say('Lade Stadtdaten …', 'Loading city data …'); update();
    try {
      const data = await cityData(city);
      splitData = data && { city, data };
      splitNote = data ? '' : noCity();
    } catch { splitNote = loadFailed(); }
    changed(true);
  }
  sections.push({
    id: 'treffen', title: say('Aufgeteilt? Bar zum Wiedertreffen', 'Split up? A bar to meet again'),
    form(el) {
      const known = splitData && splitData.city === splitCity() ? splitData.data.areas.map(a => a.name).sort((a, b) => a.localeCompare(b)) : [];
      el.append(h('p', { class: 'hint' }, say('Eine Gruppe zieht hierhin, die andere dorthin: Wählt beide Viertel.', 'One group heads here, the other there: pick both areas.')),
        field(say('Stadt (leer = Reiseziel)', 'City (empty = destination)'), input('splitCity', plan.split, 'city', { maxlength: 40 })),
        h('p', {}, button(say('Viertel laden', 'Load areas'), loadSplit, { id: 'splitLoad' })));
      if (!known.length) return;
      const options = [['', '–'], ...known.map(n => [n, n])];
      el.append(field(say('Gruppe 1 ist in', 'Group 1 is in'), select('splitA', plan.split, 'a', options)), field(say('Gruppe 2 ist in', 'Group 2 is in'), select('splitB', plan.split, 'b', options)));
    },
    out(el) {
      if (splitNote) { el.append(splitNote); return; }
      const areas = splitData && splitData.city === splitCity() ? splitData.data.areas : null;
      const a = areas?.find(x => x.name === plan.split.a), b = areas?.find(x => x.name === plan.split.b);
      if (!a || !b) return;
      const bars = C.meetBars(a, b, splitData.data.pois);
      if (!bars.length) { el.append(say('Keine Bar mit Namen in den Daten.', 'No named bar in the data.')); return; }
      el.append(h('ol', {}, bars.map(p => h('li', {}, h('a', { href: C.osmLink(p), target: '_blank', rel: 'noopener noreferrer' }, p.name),
        ` – ${p.a.min} ${say('Min. von', 'min from')} ${a.name}, ${p.b.min} ${say('Min. von', 'min from')} ${b.name}`))),
        h('p', { class: 'hint' }, say('Gehzeit grob aus der Luftlinie. Öffnungszeiten vorher prüfen. Daten: © OpenStreetMap-Mitwirkende.', 'Walking time roughly from straight-line distance. Check opening hours first. Data: © OpenStreetMap contributors.')));
    },
  });

  // ---------- Kochplan (IDEEN 799) ----------
  cleaners.push((s, plan) => {
    const c = s.cook && typeof s.cook === 'object' ? s.cook : {};
    plan.cook = Object.fromEntries(Object.entries(c).filter(([k, v]) => /^n\d{1,2}$/.test(k) && v && typeof v === 'object').slice(0, 30)
      .map(([k, v]) => [k, { who: ID.test(v.who) ? v.who : '', dish: str(v.dish, 60) }]));
  });
  const evenings = () => {
    const n = Math.min(C.nightsBetween(plan.trip.checkin, plan.trip.checkout) || plan.poll.nights, 30);
    return Array.from({ length: n }, (_, i) => ({ key: `n${i}`, label: plan.trip.checkin && C.nightsBetween(plan.trip.checkin, plan.trip.checkout) ? day(C.addDays(plan.trip.checkin, i)) : say(`Abend ${i + 1}`, `Evening ${i + 1}`) }));
  };
  const cookOf = key => plan.cook[key] || (plan.cook[key] = { who: '', dish: '' });
  const cookText = () => evenings().map(e => { const c = plan.cook[e.key] || {}; return `${e.label}: ${byId(c.who) ? nameOf(byId(c.who)) : say('noch offen', 'open')}${c.dish ? ` – ${c.dish}` : ''}`; }).join('\n');
  sections.push({
    id: 'kochen', title: say('Kochplan: wer kocht wann', 'Cooking plan: who cooks when'),
    form(el) {
      el.append(h('p', { class: 'hint' }, say('Ein Eintrag je Abend, nach An- und Abreise oben (sonst nach der Zahl der Nächte). „Auswärts“ einfach als Gericht eintragen.', 'One row per evening, from the dates above (otherwise from the number of nights). Eating out? Put that in as the dish.')),
        h('ul', { class: 'rows' }, evenings().map(e => h('li', {},
          h('strong', {}, e.label),
          field(say('Kocht', 'Cook'), select(`ck-${e.key}`, cookOf(e.key), 'who', [['', say('noch offen', 'open')], ...plan.people.map(p => [p.id, nameOf(p), p.id])])),
          field(say('Was', 'What'), input(`cd-${e.key}`, cookOf(e.key), 'dish', { maxlength: 60 }))))),
        h('p', {}, button(say('Offene Abende verteilen', 'Share out open evenings'), () => {
          const who = C.share(evenings().map(e => e.key), plan.people.map(p => p.id), Object.fromEntries(Object.entries(plan.cook).map(([k, v]) => [k, v.who])));
          for (const [k, id] of Object.entries(who)) cookOf(k).who = id;
          changed(true);
        }, { id: 'cookShare' })),
        copyButton(say('Kochplan kopieren', 'Copy the cooking plan'), cookText));
    },
    // Daten und Nächte stehen in anderen Abschnitten: ändern sie die Abende, entsteht die Liste neu
    out(el) {
      const form = $('form-kochen'), list = evenings();
      if (form.querySelectorAll('li strong').length !== list.length || list.some((e, i) => form.querySelectorAll('li strong')[i].textContent !== e.label)) { form.replaceChildren(); this.form(form); }
      const open = list.filter(e => !byId(plan.cook[e.key]?.who)).length;
      el.append(open ? say(`Noch ${open} ${open === 1 ? 'Abend' : 'Abende'} offen.`, `${open} ${open === 1 ? 'evening' : 'evenings'} still open.`) : say('Jeder Abend ist vergeben.', 'Every evening is taken.'));
    },
  });

  // ---------- Fotos beim Einzug (IDEEN 800) ----------
  const ARRIVE = [['door', say('Wohnungstür, Schloss und alle erhaltenen Schlüssel', 'Front door, lock and every key you got')],
    ['meters', say('Zählerstände: Strom, Gas, Wasser (Zahl lesbar)', 'Meter readings: electricity, gas, water (digits readable)')],
    ['walls', say('Wände, Türen und Böden in jedem Raum: Kratzer, Flecken', 'Walls, doors and floors in every room: scratches, stains')],
    ['furniture', say('Sofa, Matratzen (Laken kurz anheben), Stühle und Tische', 'Sofa, mattresses (lift the sheet), chairs and tables')],
    ['kitchen', say('Küche: Herd, Ofen, Kühlschrank, Arbeitsplatte, Geschirr', 'Kitchen: hob, oven, fridge, worktop, crockery')],
    ['bath', say('Bad: Fugen, Schimmel, Abflüsse, Spiegel', 'Bathroom: grout, mould, drains, mirror')],
    ['windows', say('Fenster, Rollläden, Balkon', 'Windows, blinds, balcony')],
    ['devices', say('Fernseher, Waschmaschine, Klimaanlage (eingeschaltet)', 'TV, washing machine, air conditioning (switched on)')],
    ['broken', say('Alles, was schon kaputt ist: Nahaufnahme und Foto mit Raum', 'Anything already broken: close-up and one showing the room')]];
  cleaners.push((s, plan) => {
    const d = s.arrive?.done && typeof s.arrive.done === 'object' ? s.arrive.done : {};
    plan.arrive = { done: Object.fromEntries(ARRIVE.filter(([k]) => d[k] === true).map(([k]) => [k, true])) };
  });
  const listText = (items, done, extra = () => '') => items.map(([k, label]) => `${done[k] ? '✅' : '⬜'} ${label}${extra(k)}`).join('\n');
  const tickBox = (id, done, key, label) => h('label', { class: 'chk' }, h('input', { id, type: 'checkbox', checked: done[key], onchange: ev => { done[key] = ev.target.checked; changed(); } }), h('span', {}, label));
  sections.push({
    id: 'einzug', title: say('Beim Einzug fotografieren', 'Photos to take on arrival'),
    form(el) {
      el.append(h('p', { class: 'hint' }, say('Direkt nach dem Ankommen, bevor ihr auspackt. So gibt es bei der Kaution keinen Streit. Vorhandene Schäden dem Gastgeber noch am selben Tag über den Airbnb-Chat schicken.', 'Right after arriving, before unpacking, so the deposit does not turn into an argument. Send existing damage to the host through the Airbnb chat the same day.')),
        h('div', { class: 'pack' }, ARRIVE.map(([k, label]) => tickBox(`ar-${k}`, plan.arrive.done, k, label))),
        copyButton(say('Foto-Liste kopieren', 'Copy the photo list'), () => listText(ARRIVE, plan.arrive.done)));
    },
  });

  // ---------- Abreise-Checkliste (IDEEN 801) ----------
  const LEAVE = [['rubbish', say('Müll trennen und rausbringen', 'Sort the rubbish and take it out')],
    ['dishes', say('Spülmaschine einschalten oder Geschirr spülen und wegräumen', 'Start the dishwasher, or wash and put away')],
    ['fridge', say('Kühlschrank leeren', 'Empty the fridge')], ['beds', say('Betten und Handtücher wie vom Gastgeber gewünscht', 'Beds and towels as the host asks')],
    ['power', say('Herd, Licht, Heizung oder Klimaanlage aus', 'Hob, lights, heating or air conditioning off')], ['windows', say('Fenster schließen', 'Close the windows')],
    ['lost', say('Schränke, Steckdosen und Bad auf Vergessenes prüfen', 'Check cupboards, sockets and bathroom for forgotten things')],
    ['meters', say('Zählerstände und Zustand noch einmal fotografieren', 'Photograph meter readings and the state of the place again')],
    ['keys', say('Schlüssel wie vereinbart zurückgeben und abschließen', 'Return the keys as agreed and lock up')]];
  cleaners.push((s, plan) => {
    const l = s.leave && typeof s.leave === 'object' ? s.leave : {}, who = l.who || {}, done = l.done || {};
    plan.leave = { who: Object.fromEntries(LEAVE.filter(([k]) => ID.test(who[k])).map(([k]) => [k, who[k]])), done: Object.fromEntries(LEAVE.filter(([k]) => done[k] === true).map(([k]) => [k, true])) };
  });
  const leaveText = () => listText(LEAVE, plan.leave.done, k => `: ${byId(plan.leave.who[k]) ? nameOf(byId(plan.leave.who[k])) : say('noch offen', 'unassigned')}`);
  sections.push({
    id: 'abreise', title: say('Abreise-Checkliste', 'Check-out checklist'),
    form(el) {
      el.append(h('p', { class: 'hint' }, say('Typische Aufgaben. Die Hausregeln eures Gastgebers gehen vor.', 'Typical chores. Your host’s house rules come first.')),
        h('ul', { class: 'rows' }, LEAVE.map(([k, label]) => h('li', {}, tickBox(`lv-${k}`, plan.leave.done, k, label),
          select(`lw-${k}`, plan.leave.who, k, [['', say('noch offen', 'unassigned')], ...plan.people.map(p => [p.id, nameOf(p), p.id])], undefined, say(`Wer: ${label}`, `Who: ${label}`))))),
        h('p', {}, button(say('Offene Aufgaben verteilen', 'Share out open chores'), () => { plan.leave.who = C.share(LEAVE.map(x => x[0]), plan.people.map(p => p.id), plan.leave.who); changed(true); }, { id: 'leaveShare' })),
        copyButton(say('Liste für den Gruppenchat kopieren', 'Copy the list for the group chat'), leaveText));
    },
  });

  // ---------- Gemeinsame Lieblingsorte (IDEEN 802) ----------
  cleaners.push((s, plan) => {
    plan.tips = withIds(s.tips, 40).map(x => ({ id: x.id, name: str(x.name, 60), note: str(x.note, 100), by: ID.test(x.by) ? x.by : '', place: str(x.place, 300) }));
  });
  const SVG = 'http://www.w3.org/2000/svg';
  const s = (tag, attrs, ...kids) => { const e = document.createElementNS(SVG, tag); for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v); e.append(...kids); return e; };
  // Lageskizze ohne Kacheln und ohne Netz: nur die Punkte zueinander, Norden oben
  function sketch(points) {
    const W = 320, H = 220, M = 18, k = Math.cos(points[0].lat * Math.PI / 180);
    const xs = points.map(p => p.lon * k), ys = points.map(p => -p.lat), x0 = Math.min(...xs), y0 = Math.min(...ys), dx = Math.max(...xs) - x0, dy = Math.max(...ys) - y0;
    const f = Math.min((W - 2 * M) / (dx || 1), (H - 2 * M) / (dy || 1));
    return s('svg', { viewBox: `0 0 ${W} ${H}`, class: 'tipmap', role: 'img', 'aria-label': say(`Lageskizze mit ${points.length} Orten, Norden oben`, `Sketch of ${points.length} places, north up`) },
      ...points.map((p, i) => {
        const x = dx ? W / 2 + (xs[i] - x0 - dx / 2) * f : W / 2, y = dy ? H / 2 + (ys[i] - y0 - dy / 2) * f : H / 2;
        return s('a', { href: C.osmLink(p), target: '_blank', rel: 'noopener noreferrer' }, s('title', {}, `${p.n}. ${p.name}`), s('circle', { cx: x, cy: y, r: 10 }), s('text', { x, y: y + 4, 'text-anchor': 'middle' }, String(p.n)));
      }));
  }
  sections.push({
    id: 'tipps', title: say('Unsere Lieblingsorte', 'Our favourite places'),
    form(el) {
      el.append(h('p', { class: 'hint' }, say('Tragt vor Ort eure Tipps ein. Teilen geht über den Link unten: Wer ihn öffnet, bekommt eure Orte zu seinen dazu. Für die Karte Koordinaten oder einen Kartenlink einfügen (in Google Maps lange auf den Ort drücken; Kurzlinks gehen nicht).',
        'Add tips while you are there. Share with the link below: whoever opens it gets your places added to theirs. For the map, paste coordinates or a map link (long-press the spot in Google Maps; short links do not work).')),
        h('ul', { class: 'rows' }, plan.tips.map((t, i) => h('li', {},
          field(say('Ort', 'Place'), input(`tp-${t.id}`, t, 'name', { maxlength: 60 })),
          field(say('Warum', 'Why'), input(`to-${t.id}`, t, 'note', { maxlength: 100 })),
          field(say('Tipp von', 'Tip by'), select(`tb-${t.id}`, t, 'by', [['', '–'], ...plan.people.map(p => [p.id, nameOf(p), p.id])])),
          field(say('Kartenlink oder Koordinaten', 'Map link or coordinates'), h('input', { id: `tl-${t.id}`, value: t.place, autocomplete: 'off', maxlength: 300, placeholder: '41.403, 2.174', oninput: ev => { t.place = ev.target.value.slice(0, 300); changed(); } })),
          button('✕', () => { plan.tips.splice(i, 1); changed(true); }, { 'aria-label': say(`Tipp ${i + 1} entfernen`, `Remove tip ${i + 1}`) })))),
        h('p', {}, button(say('+ Tipp', '+ Tip'), () => { plan.tips.push({ id: uid(), name: '', note: '', by: '', place: '' }); changed(true); }, { id: 'addTip', disabled: plan.tips.length >= 40 })));
    },
    out(el) {
      const tips = plan.tips.filter(t => t.name).map((t, i) => ({ ...t, ...C.parsePoint(t.place), n: i + 1 }));
      if (!tips.length) { el.append(say('Noch keine Tipps.', 'No tips yet.')); return; }
      const points = tips.filter(t => t.lat !== undefined);
      if (points.length) el.append(sketch(points));
      el.append(h('ol', {}, tips.map(t => h('li', {},
        t.lat !== undefined ? h('a', { href: C.osmLink(t), target: '_blank', rel: 'noopener noreferrer' }, t.name) : h('strong', {}, t.name),
        t.note ? ` – ${t.note}` : '', byId(t.by) ? [' (', who(byId(t.by)), ')'] : '',
        t.place && t.lat === undefined ? h('span', { class: 'hint' }, say(' · Ort nicht erkannt', ' · location not recognised')) : null))));
    },
  });

  // ---------- Rahmen: speichern, teilen, zeichnen ----------
  const read = key => { try { return JSON.parse(localStorage.getItem(key)); } catch { return null; } };
  const write = (key, v) => { try { localStorage.setItem(key, JSON.stringify(v)); } catch {} };
  const fromHash = hash => {
    if (!hash.startsWith('#p=') || hash.length > 60000) return null;
    try { const j = JSON.parse(decodeURIComponent(hash.slice(3))); return j && typeof j === 'object' && !Array.isArray(j) ? clean(j) : null; } catch { return null; }
  };
  const link = () => `${location.origin}${location.pathname}#p=${encodeURIComponent(JSON.stringify(plan))}`;

  function update() {
    const focus = document.activeElement?.id;
    for (const p of plan.people) for (const e of document.querySelectorAll(`[data-pname="${p.id}"]`)) e.textContent = nameOf(p);
    for (const s of sections) if (s.out) { const el = $(`out-${s.id}`); el.replaceChildren(); s.out(el); }
    if (focus && document.activeElement?.id !== focus) $(focus)?.focus();
  }
  function build() {
    const focus = document.activeElement?.id;
    for (const s of sections) { const el = $(`form-${s.id}`); el.replaceChildren(); s.form(el); }
    update();
    if (focus) $(focus)?.focus();
  }
  function changed(structure) {
    write(STORE, plan);
    if (structure) build(); else update();
  }

  function load() {
    const mine = read(STORE), shared = fromHash(location.hash);
    plan = clean(mine);
    if (!plan.people.length) plan.people = [{ id: uid(), name: '' }, { id: uid(), name: '' }];
    $('loaded').textContent = '';
    if (shared) {
      if (mine && mine.id === shared.id) plan = clean(C.merge(plan, shared));
      else {
        if (mine) write(PREV, mine);
        plan = shared;
        if (mine) $('loaded').replaceChildren(say('Plan aus dem Link geladen. ', 'Plan loaded from the link. '),
          button(say('Meinen vorherigen Plan zurückholen', 'Restore my previous plan'), () => { plan = clean(read(PREV)); write(STORE, plan); $('loaded').textContent = ''; build(); }));
      }
      history.replaceState(null, '', location.pathname);
    }
    write(STORE, plan); // die Plan-Kennung muss bleiben, damit Antworten aus dem Chat zusammengeführt werden
    build();
  }

  document.documentElement.lang = en ? 'en' : 'de';
  if (en) {
    document.title = 'Trip planner · StayMatch';
    $('head').textContent = 'Trip planner';
    $('intro').textContent = 'Everything stays in this browser. To share, copy the link: the plan is in the part after #, which is never sent to a server.';
  }
  $('plan').replaceChildren(...sections.map(s => h('section', { 'aria-labelledby': `h-${s.id}` }, h('h2', { id: `h-${s.id}` }, s.title),
    h('div', { id: `form-${s.id}` }), h('div', { id: `out-${s.id}`, class: 'out' }))));
  const shareStatus = h('span', { role: 'status' });
  $('share').replaceChildren(button(say('Link zum Plan kopieren', 'Copy link to the plan'), () => copyText(link(), shareStatus), { id: 'shareBtn' }), ' ', shareStatus,
    h('p', { class: 'hint' }, say('Im Link steht alles aus diesem Plan, auch Namen und Beträge. Schick ihn nur an die Gruppe.', 'The link holds everything in this plan, including names and amounts. Send it to your group only.')));
  addEventListener('hashchange', load);
  load();
})();
