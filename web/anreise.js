// StayMatch Viertel-Finder: Anreise und CO₂ im Vergleich (Zug, Fernbus, Auto, Flug). Der Startort wird erst auf Klick bei
// Nominatim gesucht. Die Rechnung ist eine Größenordnung aus der Luftlinie, keine Verbindungsauskunft.
(function (root) {
  // g CO₂-Äquivalente je Personenkilometer, Fernverkehr mit Vorkette: Umweltbundesamt, TREMOD 6.71B (Stand 10/2025).
  // Auto: 164 g bei 1,4 Personen, also 230 g je Fahrzeugkilometer, geteilt durch die Mitfahrenden (bis 5).
  const FACTOR = { train: 26, bus: 30, plane: 290 }, CAR_VEHICLE = 164 * 1.4;
  const DETOUR = { train: 1.25, bus: 1.3, car: 1.3, plane: 1 }; // Weg auf Schiene/Straße gegenüber der Luftlinie (Annahme)
  const FLIGHT_MIN_KM = 200; // darunter fliegt praktisch niemand
  // kg je Person für Hin- und Rückweg, das Sparsamste zuerst
  function compare(lineKm, people) {
    const n = Math.max(1, Math.min(5, Math.floor(people) || 1));
    return ['train', 'bus', 'car', 'plane'].filter(m => m !== 'plane' || lineKm >= FLIGHT_MIN_KM).map(mode => {
      const km = lineKm * DETOUR[mode], g = mode === 'car' ? CAR_VEHICLE / n : FACTOR[mode];
      return { mode, km: Math.round(km), kg: Math.round((2 * km * g) / 1000) };
    }).sort((a, b) => a.kg - b.kg);
  }
  const api = { compare };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  const SM = root.StayMatch, C = root.StayMatchCore, A = root.SMApp, doc = root.document;
  if (!SM || !C || !A || !doc?.getElementById('compare')) return;
  const { t, lang } = root.StayMatchI18n;
  const el = (tag, props) => Object.assign(doc.createElement(tag), props);
  const NAME = { train: () => t('🚆 Zug'), bus: () => t('🚌 Fernbus'), car: () => t('🚗 Auto'), plane: () => t('✈️ Flug') };

  const box = el('details', { id: 'anreise', className: 'xbox', hidden: true });
  const form = el('form', {}), input = el('input', { type: 'text', maxLength: 80, autocomplete: 'off', id: 'fromCity' });
  const msg = el('p', { className: 'hint' }), list = el('ul', {});
  msg.setAttribute('role', 'status');
  form.append(el('label', { htmlFor: 'fromCity', textContent: t('Von wo reist ihr an?') }), input, el('button', { type: 'submit', className: 'link', textContent: t('Vergleichen') }));
  box.append(el('summary', { textContent: t('🌍 Anreise und CO₂ vergleichen') }), form, msg, list,
    el('p', { className: 'hint', textContent: t('Schätzung aus der Luftlinie (Zug und Straße mit Umweg), CO₂-Werte: Umweltbundesamt 2025, Hin- und Rückweg je Person. Der Startort wird bei OpenStreetMap (Nominatim) gesucht.') }));
  doc.getElementById('compare').before(box);

  let ctrl = null;
  form.addEventListener('submit', async ev => {
    ev.preventDefault();
    const v = A.view(), from = input.value.trim();
    if (!v || !from) return;
    ctrl?.abort(); ctrl = new AbortController();
    const own = ctrl, timer = setTimeout(() => own.abort(), 15000);
    list.textContent = ''; msg.textContent = t('Suche Startort …');
    try {
      const r = await fetch(C.nominatimUrl(from, null, 1), { headers: { 'Accept-Language': lang() }, signal: own.signal });
      if (!r.ok) throw new Error(r.status);
      const hit = (await r.json())[0];
      if (!hit) { msg.textContent = t('Startort nicht gefunden.'); return; }
      const km = SM.distM({ lat: +hit.lat, lon: +hit.lon }, v.geo) / 1000;
      if (km < 30) { msg.textContent = t('Der Startort liegt in der Nähe des Ziels, ein Vergleich lohnt sich nicht.'); return; }
      const rows = compare(km, A.people().length);
      msg.textContent = t('{from} → {to}: etwa {km} km Luftlinie.', { from: String(hit.display_name).split(',')[0], to: v.geo.name, km: Math.round(km) });
      for (const x of rows) list.append(el('li', { textContent: t('{mode}: etwa {kg} kg CO₂', { mode: NAME[x.mode](), kg: x.kg }) }));
      const plane = rows.find(x => x.mode === 'plane'), train = rows.find(x => x.mode === 'train');
      if (plane && plane.kg > train.kg) list.append(el('li', { textContent: t('Mit dem Zug statt Flug spart jede Person etwa {kg} kg.', { kg: plane.kg - train.kg }) }));
    } catch (e) {
      if (own === ctrl) msg.textContent = t('Die Ortssuche antwortet nicht – bitte gleich nochmal versuchen.');
    } finally { clearTimeout(timer); }
  });
  let shownFor = '';
  function sync() {
    const v = A.view(); box.hidden = !v;
    if (v && v.geo.name !== shownFor) { shownFor = v.geo.name; msg.textContent = ''; list.textContent = ''; }
  }
  addEventListener('staymatch:render', sync); sync();
})(typeof window !== 'undefined' ? window : globalThis);
