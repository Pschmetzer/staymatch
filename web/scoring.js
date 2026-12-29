// StayMatch – Bewertungslogik der Viertel (Web-App). Das Plugin bekommt die fertigen Werte über bridge.js.
(function (root) {
  // Kern (Kategorien, Typen, Entfernung) aus core.js: im Browser vorher geladen, in Node per require
  const C = root.StayMatchCore || (typeof require === 'function' ? require('./core.js') : null);
  const { CATEGORIES, PRESETS, RADIUS, PRICE_INDEX, distM, opensLate, isGreen, isBeachTags, isPrivateGarden, isNotableWorship, placeChoices, remapKeys } = C;
  // Sprache: t() mit deutschem Text als Schlüssel (i18n.js); ohne i18n.js bleibt alles deutsch
  const I = root.StayMatchI18n || (typeof require === 'function' ? require('./i18n.js') : { t: (s, p) => s.replace(/\{(\w+)\}/g, (m, k) => p && k in p ? p[k] : m), lang: () => 'de', locale: () => 'de' }), { t } = I;
  const cl = k => t(CATEGORIES[k].label), ll = k => I.lang() === 'en' ? cl(k).toLowerCase() : cl(k); // Kategorie: Anzeigename / mitten im Satz
  const dc = v => new Intl.NumberFormat(I.locale(), { minimumFractionDigits: (String(v).split('.')[1] || '').length, useGrouping: false }).format(+v); // Dezimalzeichen

  // Gewichte einer Person: eigene Schieberegler (custom) gehen vor dem Typ. Unbekanntes wird verworfen, Werte auf -1..1 begrenzt.
  function cleanWeights(raw) {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw) || !Object.keys(CATEGORIES).some(k => k in raw)) return null; // {} oder [] = nicht gesetzt
    const w = {};
    for (const k of Object.keys(CATEGORIES)) {
      const v = Number(raw[k]);
      w[k] = Number.isFinite(v) ? Math.round(Math.max(-1, Math.min(1, v)) * 10) / 10 : 0;
    }
    if (!('clubs' in raw)) w.clubs = w.party; // vor R6-281 gespeichert: Clubs zählten als Party
    return w;
  }
  // Zusatz-Typen neben den Voreinstellungen: eigene Gewichte und eigene Regel. Eigene Regler oder ein Mischtyp heben sie auf.
  const only = w => Object.fromEntries(Object.keys(CATEGORIES).map(k => [k, w[k] || 0]));
  const KIND_W = { easy: only({ food: 0.3, transit: 0.3, chill: 0.2, sights: 0.2 }), cheap: only({ food: 0.2, transit: 0.2 }) };
  const KIND_NAMES = { easy: ['🤷', () => t('Mir egal'), () => t('Passt sich an: zählt nur im Schnitt, nie als unzufriedenste Person.')],
    cheap: ['💶', () => t('Hauptsache günstig'), () => t('Gewertet wird die geschätzte Preislage des Viertels, nicht die Orte dort.')] };
  const kindOf = p => p && Object.hasOwn(KIND_W, p.kind) && !p.custom && !p.type2 ? p.kind : null;
  const priceOnly = (norm, p) => norm.cheap != null && kindOf(p) === 'cheap';
  function weightsOf(p) {
    const own = p && cleanWeights(p.custom);
    if (own) return own;
    if (kindOf(p)) return KIND_W[p.kind];
    const a = (PRESETS[p && p.type] || PRESETS.chill).w;
    // Mischtyp aus zwei Typen: mix = Anteil des zweiten in Prozent („60 % Party, 40 % Sightseeing“), ohne Angabe 50
    const b = p && p.type2 && p.type2 !== p.type && PRESETS[p.type2] ? PRESETS[p.type2].w : null;
    if (!b) return a;
    return Object.fromEntries(Object.keys(CATEGORIES).map(k => [k, Math.round(((a[k] || 0) * (100 - (p.mix || 50)) + (b[k] || 0) * (p.mix || 50)) / 10) / 10]));
  }
  // Anteil des zweiten Typs: 10..90 in Zehnern; 50 (Standard) und Unsinn = nicht gespeichert
  const cleanMix = v => { const n = Math.round(Number(v) / 10) * 10; return n >= 10 && n <= 90 && n !== 50 ? n : 0; };
  // „Ab wann schläfst du?“ (IDEEN 821): Stunde → Lärm-Empfindlichkeit 0..1. Ist sie gesetzt, gilt sie statt der Regel nach Typ.
  const SLEEP_SENS = { 21: 1, 22: 1, 23: 0.7, 0: 0.4, 1: 0.15, 2: 0 };
  const sleepSens = p => (p && p.bed != null && Object.hasOwn(SLEEP_SENS, p.bed) ? SLEEP_SENS[p.bed] : null);
  // Anteil der Ruhe-Schätzung an der Wertung einer Person: bis QUIET_SHARE
  const QUIET_SHARE = 0.35;
  const quietPart = p => (sleepSens(p) != null ? QUIET_SHARE * sleepSens(p) : root.StayMatch.isQuiet(p) ? QUIET_SHARE : 0);
  // Eine Person aus gespeicherten oder per Link gelieferten Rohdaten (nie dem Wert trauen)
  const AVATARS = ['😀', '😎', '🥳', '🤓', '🧘', '🏄', '🎸', '🧳', '🦊', '🐼', '🐱', '🦄']; // wählbare Personen-Zeichen (IDEEN 106)
  function cleanPerson(raw) {
    if (!raw || typeof raw.name !== 'string') return null;
    const p = { name: C.cleanText(raw.name).trim().slice(0, 40) || t('Person'), type: Object.hasOwn(PRESETS, raw.type) ? raw.type : 'chill' }; // hasOwn: „__proto__“ aus einem Link ist kein Typ
    if (Object.hasOwn(PRESETS, raw.type2) && raw.type2 !== p.type) p.type2 = raw.type2;
    const mix = cleanMix(raw.mix); if (p.type2 && mix) p.mix = mix;
    const c = cleanWeights(raw.custom); if (c) p.custom = c;
    if (Object.hasOwn(KIND_W, raw.kind)) p.kind = raw.kind;
    if (raw.flex === 0.5 || raw.flex === 1) p.flex = raw.flex; // „Wie flexibel bist du?“
    if (Number.isInteger(raw.nights) && raw.nights > 0 && raw.nights <= 60) p.nights = raw.nights; // nur ein Teil der Reise dabei
    for (const f of ['veto', 'must']) { const v = Array.isArray(raw[f]) ? [...new Set(raw[f].filter(k => Object.hasOwn(CATEGORIES, k)))] : []; if (v.length) p[f] = v; }
    const l = Array.isArray(raw.soft) ? [...new Set(raw.soft.filter(k => Object.hasOwn(CATEGORIES, k) && !(p.veto || []).includes(k) && !(p.must || []).includes(k)))] : []; // „Nie“ und „Muss“ gehen vor
    if (l.length) p.soft = l;
    if ([0.5, 2, 3].includes(raw.times)) p.times = raw.times; // Gewicht (R5-159): Geburtstagskind ×2, „vielleicht dabei“ ×0,5
    if (raw.sea === true) p.sea = true; // Wunschort „Strand/Meer“ (I-431)
    if (AVATARS.includes(raw.av)) p.av = raw.av; // nur aus der Liste, nie freier Text aus einem Link
    if (raw.pair === true || raw.pair === 1) p.pair = true; // Paar: ein Eintrag mit gemeinsamem Profil, zwei Gäste
    if (Object.hasOwn(SLEEP_SENS, raw.bed)) p.bed = +raw.bed;
    return p;
  }
  // Gäste in der Gruppe (ein Paar zählt doppelt) und Gewicht eines Eintrags im Schnitt
  const heads = people => people.reduce((n, p) => n + (p.pair ? 2 : 1), 0);
  const share = p => (p.times || 1) * (p.pair ? 2 : 1);
  // Fairness-Anteil (Gewicht der unzufriedensten Person) auf 0..1, Standard 0,6
  function cleanFairness(v) {
    const n = Number(v);
    return Number.isFinite(n) && v !== '' && v !== null ? Math.max(0, Math.min(1, n)) : 0.6;
  }
  // Harte Grenze („auf keinen Fall Partymeile“): welche Personen legen gegen dieses Viertel ein Veto ein?
  // „Zu viel“ ist eine feste Anzahl im Umkreis, nicht der Vergleich mit der lautesten Ecke der Stadt (R7-147). Die Zahl gilt bei 800 m
  // und wächst mit der Fläche (r²). Clubs sind selten: schon 5 sind eine Clubmeile.
  const VETO_LIMIT = 0.5; // nur ohne Anzahlen: normierter Wert, ab dem eine Kategorie als „zu viel“ gilt
  const VETO_MIN = 30, VETO_MIN_CAT = { party: 15, clubs: 5 };
  const vetoLimit = (k, r = RADIUS.area) => Math.max(1, Math.round((VETO_MIN_CAT[k] || VETO_MIN) * (r / RADIUS.area) ** 2));
  const MUST_M = 500; // „Muss“: mindestens ein Ort der Kategorie so nah (Luftlinie)
  function vetoes(norm, people, counts, nearest, r) {
    const out = [];
    for (const p of people) for (const k of (p.veto || [])) if (counts ? (counts[k] || 0) >= vetoLimit(k, r) : (norm[k] || 0) >= VETO_LIMIT) out.push({ name: p.name, cat: k, label: ll(k) });
    if (nearest) for (const p of people) for (const k of (p.must || [])) if (!skipped(norm, k) && k !== 'car' && !(nearest[k] != null && nearest[k] <= MUST_M)) out.push({ name: p.name, cat: k, label: ll(k), must: true });
    return out;
  }
  // Viertel mit sehr wenigen OSM-Orten: Wertung wackelig
  // Schwelle wächst mit der Fläche (r²): 30 Orte bei 800 m, 12 bei 500 m, 188 bei 2 km
  const thinMin = (r = RADIUS.area) => Math.round(30 * (r / RADIUS.area) ** 2);
  function thinData(counts, min = thinMin()) {
    return Object.values(counts).reduce((x, y) => x + y, 0) < min;
  }
  // Stadt-Ampel (R5-63): Anteil der Viertel mit dünner Datenlage; ab 40 % ist die ganze Wertung der Stadt wackelig
  function thinShare(areas, r) { return areas.length ? areas.filter(a => thinData(a.counts, thinMin(r))).length / areas.length : 0; }
  // Zwei Viertel nebeneinander: je Kategorie Anzahl und wer vorn liegt
  // R6-298: „lieber nicht“ schließt nichts aus, zieht aber bei „zu viel“ Punkte ab. „Zu viel“ wie beim Veto: norm.crowd (Anzahlen, setzt annotateCentre)
  const SOFT_POINTS = 15, SOFT_MAX = 30;
  const softHits = (norm, p) => ((p && p.soft) || []).filter(k => norm.crowd ? (norm.crowd[k] || 0) >= vetoLimit(k, norm.r) : (norm[k] || 0) >= VETO_LIMIT);
  // Lärmabzug für Chill-Typen (bis NOISE_POINTS): Hauptstraßen, Gleise, Baustellen (I-650). „Ruhig“ hat sie schon in der Ruhe-Schätzung, eigene Regler gelten wie gestellt.
  const NOISE_POINTS = 10;
  const noisePenalty = (norm, p) => (norm.noise && sleepSens(p) != null ? Math.round(NOISE_POINTS * norm.noise * sleepSens(p)) : norm.noise && p && !p.custom && (p.type === 'chill' || p.type2 === 'chill') ? Math.round(NOISE_POINTS * norm.noise * (p.type === 'chill' ? (p.type2 ? 100 - (p.mix || 50) : 100) : (p.mix || 50)) / 100) : 0);
  // Hangneigung (I-649): Abzug, wenn die Gruppe „Wenig Treppen“ wünscht (p.hill). Bis SLOPE_FLAT % nichts, ab SLOPE_STEEP % voll.
  const HILL_POINTS = 10, SLOPE_FLAT = 6, SLOPE_STEEP = 14;
  const hillPenalty = (norm, p) => (p && p.hill && norm.slope > SLOPE_FLAT ? Math.round(HILL_POINTS * Math.min(1, (norm.slope - SLOPE_FLAT) / (SLOPE_STEEP - SLOPE_FLAT))) : 0);
  // „Mal was Neues“ (I-652): Viertel, in denen du dir früher schon Unterkünfte angesehen hast, zählen weniger.
  // Die Punkte kommen auf Wunsch aus dem Plugin (bridge.js); ohne setVisited([…]) ändert sich nichts.
  const VISITED_POINTS = 10, VISITED_M = 600;
  let visitedSpots = [];
  const setVisited = list => { visitedSpots = (Array.isArray(list) ? list : []).filter(p => Array.isArray(p) && Number.isFinite(p[0]) && Number.isFinite(p[1])).map(([lat, lon]) => ({ lat, lon })); };
  const visitedPenalty = norm => (norm.visited ? VISITED_POINTS : 0);
  const softPenalty = (norm, p) => Math.min(SOFT_MAX, softHits(norm, p).length * SOFT_POINTS);
  function compareAreas(a, b, people) {
    // Wer insgesamt etwas nicht will (Summe der Gewichte < 0), für den ist weniger davon der Sieg
    const sign = k => people.reduce((x, p) => x + ((p.w || weightsOf(p))[k] || 0), 0) < 0 ? -1 : 1;
    const cats = Object.keys(CATEGORIES).filter(k => !skipped(a.norm, k) && people.some(p => (p.w || weightsOf(p))[k])).map(k => { const d = ((a.counts[k] || 0) - (b.counts[k] || 0)) * sign(k); return { key: k, label: cl(k), a: a.counts[k], b: b.counts[k], win: d === 0 ? 0 : d > 0 ? 1 : 2 }; });
    const persons = people.map((p, i) => { const x = a.group.scores[i], y = b.group.scores[i]; return { name: p.name, a: x, b: y, win: x === y ? 0 : x > y ? 1 : 2 }; });
    const t = a.group.total === b.group.total ? 0 : a.group.total > b.group.total ? 1 : 2;
    return { cats, persons, total: { a: a.group.total, b: b.group.total, win: t } };
  }
  // Reiseziel oder Straße, Strand, Sehenswürdigkeit? Nominatim nennt die Art in addresstype; ohne Angabe gilt der Treffer (R6-239)
  const PLACE_KINDS = /^(city|town|village|hamlet|municipality|borough|suburb|quarter|neighbourhood|city_district|district|city_block|island|islet|archipelago|postcode|administrative)$/;
  const isDestination = r => !r.addresstype || PLACE_KINDS.test(r.addresstype) || isCityState(r);
  // Land oder Region: die Mitte der riesigen Fläche wäre irgendein Acker (R6-240). Zwergstaaten (Monaco, Singapur) bleiben ein Ziel.
  const isRegion = r => /^(continent|country|state|state_district|region|province|county)$/.test(r.addresstype) && !isCityState(r);
  const isCityState = r => { const [s, n, w, e] = (r.boundingbox || []).map(Number); return r.addresstype === 'country' && n - s <= 1.2 && e - w <= 1.2; };
  // Ein Ort kann in mehreren Kategorien zählen (Park mit Sehenswürdigkeit = Chill UND Sightseeing)
  function categoriesOf(tags) {
    // public_transport=station tragen auch Fähranleger und Busbahnhöfe: als Bahn nur, wenn die Zeile auch railway nennt
    const counts = ([k, v]) => tags[k] === v && (k !== 'public_transport' || !!tags.railway);
    const use = isPrivateGarden(tags) ? { ...tags, leisure: '' } : tags;
    return Object.entries(CATEGORIES).filter(([key, cat]) => cat.tags.some(([k, v]) => counts([k, v]) && use[k] === v) || (key === 'sights' && isNotableWorship(use))).map(([key]) => key);
  }

  // Doppelte Orte entfernen: derselbe Ort als Punkt und als Gebäude, oder viele Eingänge eines Bahnhofs
  // Wer bleibt, entscheidet nicht die Reihenfolge der Antwort: erst Orte mit Wikidata, dann mit Name, bei Gleichstand die Lage (R7-236)
  const rank = p => (p.tags && p.tags.wikidata ? 2 : 0) + (p.name ? 1 : 0);
  const byRank = (a, b) => rank(b) - rank(a) || a.lat - b.lat || a.lon - b.lon || String(a.name || '').localeCompare(String(b.name || ''));
  // R8-D15: OSM kartiert einen Spielplatz oft als mehrere namenlose Teilflächen (Sand, Geräte): die zählen nicht einzeln
  const PLAY_PART = 50, isPlay = p => !!(p.tags && p.tags.leisure === 'playground');
  // Fläche eines Parks in m² (nur in vorab geladenen Städten bekannt, sonst 0). Gewicht: 1 ha = 1, 200 m² = 0,3, ab 16 ha = 4.
  const areaOf = p => (p.tags && +p.tags.area) || 0;
  const parkWeight = m2 => (m2 ? Math.max(0.3, Math.min(4, Math.sqrt(m2 / 10000))) : 1);
  // Gewicht eines Orts in der Wertung (nicht bei den Anzahlen)
  const CAFE_WEIGHT = 0.5; // Cafés zeigen eher Innenstadt-Dichte als Ruhe (IDEEN 639): halb so viel wie ein Park
  const LATE_WEIGHT = 1.5; // Bar oder Club, die bis mindestens 2 Uhr offen hat (Spalte late der vorab geladenen Städte, sonst opening_hours)
  // Bekanntheit: Zahl der Wikidata-Sitelinks (Spalte fame, nur vorab geladene Städte), 1 → 1, 10 → 2, ab 100 → 3.
  // Ein Wikidata-Eintrag ohne bekannte Zahl zählt leicht mehr als ein Ort ohne Eintrag.
  const fameWeight = t => (!t ? 1 : Math.max(t.wikidata ? 1.25 : 1, t.fame ? 1 + Math.min(2, Math.log10(+t.fame)) : 1));
  // Unbenannte Betriebe sind oft Eintragsleichen (IDEEN 641): halb. Spielplätze, Gärten, Aussichtspunkte, Haltestellen usw. haben
  // auch in echt meist keinen Namen und bleiben voll.
  const UNNAMED_WEIGHT = 0.5;
  const wantsName = t => !!t && !!(t.amenity || t.shop || /^(museum|gallery|attraction)$/.test(t.tourism) || t.leisure === 'fitness_centre');
  // Gepflegter Eintrag: Bar, Club oder Restaurant mit Website oder Öffnungszeiten zählt mehr als ein Eintrag ohne alles.
  // Ohne die Angaben bleibt es bei 1 (ältere Dateien in web/data/ kennen die Spalte website nicht).
  // Spät geöffnet (Tag late oder Öffnungszeiten bis in die Nacht) zählt bei Party und Clubs wie bisher LATE_WEIGHT.
  const UPKEPT_WEIGHT = 1.25, UPKEPT_CATS = ['party', 'clubs', 'food'];
  const venueWeight = p => {
    if (!UPKEPT_CATS.includes(p.cat) || !p.tags) return 1;
    if ((p.cat === 'party' || p.cat === 'clubs') && (p.tags.late || opensLate(p.tags.opening_hours))) return LATE_WEIGHT;
    return p.tags.website || p.tags.opening_hours ? UPKEPT_WEIGHT : 1;
  };
  const poiWeight = p => (!p.name && wantsName(p.tags) ? UNNAMED_WEIGHT : 1) * (p.cat === 'sights' || p.cat === 'photo' ? fameWeight(p.tags) : p.cat === 'chill' ? (isCafe(p) ? CAFE_WEIGHT : parkWeight(areaOf(p))) : venueWeight(p));
  function dedupePois(pois) {
    const cell = 0.003, grid = new Map(), out = new Set();
    for (const p of [...pois].sort(byRank)) {
      const cx = Math.floor(p.lat / cell), cy = Math.floor(p.lon / cell);
      const lim = p.cat === 'transit' ? 100 : p.name ? 30 : 8; // ÖPNV: alles innerhalb 100 m ist ein Halt
      let dup = false;
      const green = isGreen(p), span = green ? 2 : 1; // 400 m brauchen zwei Zellen
      for (let dx = -span; dx <= span && !dup; dx++) for (let dy = -span; dy <= span && !dup; dy++) {
        for (const q of grid.get(`${cx + dx},${cy + dy}`) || []) {
          if (q.cat !== p.cat) continue;
          const part = !p.name && isPlay(p) && isPlay(q);
          if (p.cat !== 'transit' && !part && (q.name || '') !== (p.name || '')) continue;
          if (distM(p, q) < (part ? PLAY_PART : green && isGreen(q) ? 400 : lim)) {
            dup = true; if (areaOf(p) > areaOf(q)) q.tags = { ...q.tags, area: areaOf(p) }; // Teilflächen: die größte zählt // „stufenfrei“ steht oft nur an einem Eingang: beim Zusammenfassen nicht verlieren (R5-163)
            if (p.cat === 'transit' && p.tags && p.tags.wheelchair === 'yes') q.tags = { ...q.tags, wheelchair: 'yes' };
            if (p.tags && p.tags.lgbtq && !(q.tags && q.tags.lgbtq)) q.tags = { ...q.tags, lgbtq: p.tags.lgbtq }; // Punkt und Gebäude: die Angabe nicht verlieren
            if (p.tags && p.tags.opening_hours && q.tags && !q.tags.opening_hours) q.tags = { ...q.tags, opening_hours: p.tags.opening_hours }; // R7-711
            break;
          }
        }
      }
      if (dup) continue;
      out.add(p);
      const k = `${cx},${cy}`; (grid.get(k) || grid.set(k, []).get(k)).push(p);
    }
    return pois.filter(p => out.has(p)); // Reihenfolge der Eingabe bleibt
  }

  const REF_MIN = { clubs: 6 }; // seltene Kategorie: ein einzelner Club ist noch nicht „voll davon“
  // Absolute Schwelle je Kategorie (Summe mit Entfernungsabfall, bei 800 m; 20 entspricht etwa 30 Bars): Der Bezugswert der Stadt sinkt
  // nie darunter, sonst bekäme im Dorf die einzige Bar volle Punkte. Wächst mit der Fläche (r²); in großen Städten liegt das Perzentil darüber.
  const REF_ABS = { party: 20, food: 20, chill: 15, sights: 15, shop: 2, sport: 3, kids: 5, arts: 2, photo: 2, lux: 2, clubs: 6, daily: 2 };
  const refFloor = (k, r = RADIUS.area) => Math.max(REF_MIN[k] || 1, (REF_ABS[k] || 0) * (r / RADIUS.area) ** 2);
  // Saison (I-85): außerhalb der Badesaison zählen Strände und Strandbars in der Wertung nur zu 30 %. Anzahlen und Veto bleiben.
  // Nordhalbkugel November bis März, Südhalbkugel Mai bis September, in den Tropen nie. month: 1..12.
  const OFF_WEIGHT = 0.3, BEACH_BAR_M = 150, BEACH_BAR_NAME = /beach|strand|chiringuito|xiringuito|playa|platja|praia|plage|spiaggia/i;
  const offSeason = (month, lat) => Math.abs(lat) >= 23.5 && (lat > 0 ? [11, 12, 1, 2, 3] : [5, 6, 7, 8, 9]).includes(month);
  // Reisemonat (flexibel oder Anreise) außerhalb der Badesaison?
  const seasonOf = ($, flex, d) => offSeason($('flexOn').checked ? flex.indexOf($('flexMonth').value) + 1 : +$('checkin').value.slice(5, 7), d.geo.lat);
  const seasonChanged = ($, flex, d) => seasonOf($, flex, d) !== d.off;
  const applySeason = ($, flex, d) => { const off = seasonOf($, flex, d); if (off === d.off) return false; markSeason(d.pois, d.off = off); return true; };
  // Merkt an jedem Ort den Faktor p.f (scoreAreas), ohne Nebensaison wird er entfernt
  function markSeason(pois, off) {
    const beaches = off ? pois.filter(p => p.tags && p.tags.natural === 'beach') : [];
    for (const p of pois) {
      delete p.f;
      if (!off) continue;
      const bar = p.cat === 'party' && (BEACH_BAR_NAME.test(p.name || '') || beaches.some(b => distM(b, p) <= BEACH_BAR_M));
      if (bar || (p.tags && p.tags.natural === 'beach')) p.f = OFF_WEIGHT;
    }
    return pois;
  }
  // areas: [{name, lat, lon}], pois: [{lat, lon, cat}] -> areas mit counts + normierten Werten (0..1) + nächster Ort je Kategorie
  // R6-300: wie weit ein Ort für die Wertung zählt, als Anteil am gewählten Umkreis (bei 800 m: Cafés 400 m, Sehenswertes 1500 m).
  // Nur die Wertung (sums): Anzahlen, „nächste“ und Veto gelten weiter im gewählten Umkreis. ÖPNV zählt nach Weg zur nächsten Station.
  const REACH = { sights: 1.875, photo: 1.875 }, CAFE_REACH = 0.5;
  const CHURCH_M = 150;
  const isJunction = p => !!p.junction || !!(p.tags && p.tags.highway === 'motorway_junction');
  // Kategorie ohne Daten: zählt nicht mit (statt als „nichts da“)
  const skipped = (norm, k) => !!norm && (k === norm.noData || (k === 'car' && !!norm.noCar));
  // Küstenstädte (Viertel mit coast): ein Strand zählt bei Chill dreifach und reicht weiter, so zählt auch der Weg dorthin
  const BEACH_WEIGHT = 3, BEACH_REACH = 1.875;
  const isBeach = p => isBeachTags(p.tags);
  const isCafe = p => !!p.cafe || !!(p.tags && p.tags.amenity === 'cafe');
  // R7-584: Spielplätze mit Café im selben Block (Eltern sitzen, Kinder spielen) zählen in der Kategorie „Kinder“ anderthalbfach
  const PAIR_M = 100, PAIR_BONUS = 1.5;
  const isPlayground = p => p.cat === 'kids' && p.tags?.leisure === 'playground';
  function playCafes(pois) {
    const step = PAIR_M * 1.2 / 111320, cafes = new Map(), out = new Set();
    const cell = p => [Math.floor(p.lat / step), Math.floor(p.lon * Math.cos(p.lat * Math.PI / 180) / step)];
    for (const p of pois) if (p.tags?.amenity === 'cafe') { const k = cell(p).join(); (cafes.get(k) || cafes.set(k, []).get(k)).push(p); }
    if (!cafes.size) return out;
    for (const p of pois) {
      if (!isPlayground(p)) continue;
      const [y, x] = cell(p);
      // ±2 Zellen in x: die Stauchung mit cos(lat) verschiebt Nachbarn um bis zu eine weitere Zelle
      search: for (let dy = -1; dy <= 1; dy++) for (let dx = -2; dx <= 2; dx++) for (const c of cafes.get(`${y + dy},${x + dx}`) || []) if (distM(p, c) <= PAIR_M) { out.add(p); break search; }
    }
    return out;
  }

  const shareOf = (p, type) => (!p || p.custom ? 0 : p.type === type ? (p.type2 ? 100 - (p.mix || 50) : 100) / 100 : p.type2 === type ? (p.mix || 50) / 100 : 0);
  // IDEEN 426: Hotspot-Abzug für „Locals“. Touristen-Läden stehen nicht in den Daten; Näherung: viele Sehenswürdigkeiten,
  // aber wenig Supermärkte, Bäcker und Apotheken. Ohne Alltags-Daten (noData) kein Abzug.
  const HOTSPOT_POINTS = 25;
  const hotspotPenalty = (norm, p) => (norm.noData === 'daily' ? 0 : Math.round(HOTSPOT_POINTS * Math.max(0, (norm.sights || 0) - (norm.daily || 0)) * shareOf(p, 'locals')));
  // IDEEN 423: Radius je Typ. Party und Nachteule laufen weiter zur Bar oder zum Club (bei 800 m: 1,5 km), Chill will
  // den Park vor der Tür (400 m; Cafés zählen ohnehin nur so weit). Gilt nur für diese Typen, eigene Regler wie gestellt.
  const PARTY_REACH = 1.875, CHILL_REACH = 0.5;
  const REACH_OF = { party: ['party', 'clubs'], nightowl: ['party', 'clubs'], chill: ['chill'] };
  const REACH_KEYS = { party: PARTY_REACH, clubs: PARTY_REACH, chill: CHILL_REACH };
  function typeNorm(norm, p) {
    if (!norm.reach || !p || p.custom) return norm;
    let out = norm;
    for (const [type, share] of [[p.type, p.type2 ? 100 - (p.mix || 50) : 100], [p.type2, p.mix || 50]]) {
      for (const k of (type && Object.hasOwn(REACH_OF, type) && REACH_OF[type]) || []) {
        if (out === norm) out = Object.create(norm); // alles andere (Lärm, Bonus, „stört mich“ …) bleibt
        const x = Object.hasOwn(out, k) ? out[k] : norm[k];
        Object.defineProperty(out, k, { value: x + (norm.reach[k] - norm[k]) * share / 100, enumerable: true, configurable: true, writable: true });
      }
    }
    return out;
  }
  const withReach = a => { if (a.reach && a.norm) Object.defineProperty(a.norm, 'reach', { value: a.reach, enumerable: false, configurable: true, writable: true }); };
  const NOISE_NEAR = 300, NOISE_BARS = 12; // R8-B7: ab 12 Bars/Clubs im 300-m-Umkreis zählt der Nahlärm voll
  function scoreAreas(areas, pois, radius = RADIUS.area, refAreas = areas) { // refAreas: schon bewertete Viertel als Bezug (Punkt-Check, R5-161)
    const keys = Object.keys(CATEGORIES);
    const near = Math.min(RADIUS.disturb, radius); // „stört mich“ zählt nur im Umkreis von 150 m (nie größer als der Wertungsradius)
    const zero = () => Object.fromEntries(keys.map(k => [k, 0]));
    // Raster, damit nicht jedes Viertel jeden Ort prüft (Großstadt: 250 × 14 000)
    const lat0 = areas.length ? areas.reduce((x, a) => x + a.lat, 0) / areas.length : 0;
    const far = radius * Math.max(BEACH_REACH, ...Object.values(REACH));
    const cy = far * 1.2 / 111320, cx = far * 1.2 / (111320 * Math.cos(lat0 * Math.PI / 180));
    const grid = new Map(), tgrid = new Map(), TR = 1500, ty = TR / 111320, tx = TR / (111320 * Math.cos(lat0 * Math.PI / 180));
    const put = (g, k, p) => (g.get(k) || g.set(k, []).get(k)).push(p);
    for (const p of pois) {
      put(grid, `${Math.floor(p.lat / cy)},${Math.floor(p.lon / cx)}`, p);
      if (p.cat === 'transit') put(tgrid, `${Math.floor(p.lat / ty)},${Math.floor(p.lon / tx)}`, p);
    }
    const paired = playCafes(pois);
    for (const a of areas) {
      a.reachSums = { party: 0, clubs: 0, chill: 0 };
      a.counts = zero(); a.sums = zero(); a.nearSums = zero(); a.nearest = Object.fromEntries(keys.map(k => [k, null]));
      a.barsNear = 0;
      const gy = Math.floor(a.lat / cy), gx = Math.floor(a.lon / cx);
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        for (const p of grid.get(`${gy + dy},${gx + dx}`) || []) {
          const d = distM(a, p);
          const beach = a.coast && p.cat === 'chill' && isBeach(p);
          const reach = radius * (beach ? BEACH_REACH : isCafe(p) ? CAFE_REACH : REACH[p.cat] || 1);
          const w = poiWeight(p) * (beach ? BEACH_WEIGHT : 1) * (p.f ?? 1) * (paired.has(p) ? PAIR_BONUS : 1), // p.f: Nebensaison (markSeason); PAIR_BONUS: Spielplatz mit Café (R7-584)
             edge = Math.max(0, d - Math.sqrt(areaOf(p)) / 2); // große Fläche: der Rand ist näher als die Mitte
          if (edge <= reach) a.sums[p.cat] += w * (1 - 0.5 * (edge / reach)); // Entfernungsabfall: direkt vor der Tür zählt doppelt so viel wie am Rand
          if (Object.hasOwn(REACH_KEYS, p.cat)) {
            const own = beach ? reach : radius * (isCafe(p) ? CAFE_REACH : REACH_KEYS[p.cat]);
            if (edge <= own) a.reachSums[p.cat] += w * (1 - 0.5 * (edge / own));
          }
          if (d <= NOISE_NEAR && (p.cat === 'party' || p.cat === 'clubs')) a.barsNear++; // unabhängig vom gewählten Umkreis
          if (d > radius) continue;
          a.counts[p.cat]++;
          if (d <= near) a.nearSums[p.cat] += w * (1 - 0.5 * (d / near)); // gleicher Abfall, nur im kleinen Umkreis (R5-55)
          if (a.nearest[p.cat] === null || d < a.nearest[p.cat]) a.nearest[p.cat] = Math.round(d);
        }
      }
      // Nächste Bahn auch außerhalb des Wertungsradius (bis 1,5 km), sonst heißt es bei 500 m schnell „keine Bahn“
      const ty0 = Math.floor(a.lat / ty), tx0 = Math.floor(a.lon / tx);
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        for (const p of tgrid.get(`${ty0 + dy},${tx0 + dx}`) || []) {
          const d = distM(a, p);
          if (d <= TR && (a.nearest.transit === null || d < a.nearest.transit)) a.nearest.transit = Math.round(d);
        }
      }
    }
    // Bezugswert = 95. Perzentil (nicht das Maximum): ein einzelnes Ausreißerviertel (Rom: Pigna) drückt sonst alle anderen.
    // Bis zum Bezugswert zählt Wurzel(Anteil) · 0,9; darüber steigt der Wert linear von 0,9 bis 1 am Maximum, so bleibt die Reihenfolge der Spitze erhalten.
    const normalize = (field, r) => {
      const ref = {}, top = {};
      for (const k of keys) {
        const v = refAreas.map(a => a[field][k]).sort((x, y) => x - y);
        top[k] = v.length ? v[v.length - 1] : 0;
        ref[k] = Math.max(refFloor(k, r), v.length ? v[Math.min(v.length - 1, Math.ceil(v.length * 0.95) - 1)] : 0);
      }
      return a => Object.fromEntries(keys.map(k => {
        const x = a[field][k];
        return [k, x <= ref[k] ? 0.9 * Math.sqrt(x / ref[k]) : top[k] > ref[k] ? 0.9 + 0.1 * (x - ref[k]) / (top[k] - ref[k]) : 0.9];
      }));
    };
    const normOf = normalize('sums', radius), nearOf = normalize('nearSums', near);
    // Dieselbe Normierung für die Reichweiten je Typ
    const reachRef = {};
    for (const [k, f] of Object.entries(REACH_KEYS)) {
      const v = refAreas.map(a => (a.reachSums || a.sums)[k]).sort((x, y) => x - y);
      reachRef[k] = { top: v.length ? v[v.length - 1] : 0, ref: Math.max(refFloor(k, radius * f), v.length ? v[Math.min(v.length - 1, Math.ceil(v.length * 0.95) - 1)] : 0) };
    }
    const scale = (x, { ref, top }) => (x <= ref ? 0.9 * Math.sqrt(x / ref) : top > ref ? 0.9 + 0.1 * (x - ref) / (top - ref) : 0.9);
    // ÖPNV-Wunsch nach Weg statt Dichte (R6-206): bis 300 m zur nächsten Station voll, ab 1200 m nichts. „stört mich“ (nearNorm) bleibt Dichte.
    for (const a of areas) {
      a.norm = normOf(a); a.nearNorm = nearOf(a);
      a.reach = Object.fromEntries(Object.keys(REACH_KEYS).map(k => [k, scale(a.reachSums[k], reachRef[k])])); // eigenes Feld: übersteht den Worker
      withReach(a);
      const d = a.nearest.transit;
      a.norm.transit = d === null ? 0 : Math.max(0, Math.min(1, (1200 - d) / 900));
    }
    // R7-626 „Auto“: 60 % Weg zur nächsten Anschlussstelle (bis 1 km voll, ab 5 km nichts), 40 % Parkhäuser im Umkreis (ab zwei voll)
    const junctions = pois.filter(p => p.cat === 'car' && isJunction(p));
    for (const a of areas) {
      const d = junctions.reduce((m, p) => Math.min(m, distM(a, p)), Infinity);
      a.junction = d <= 5000 ? Math.round(d) : null;
      a.garages = pois.filter(p => p.cat === 'car' && !isJunction(p) && distM(a, p) <= radius).length;
      a.norm.car = 0.6 * Math.max(0, Math.min(1, (5000 - d) / 4000)) + 0.4 * Math.min(1, a.garages / 2);
    }
    // R7-629: Kirchen in Hörweite (150 m), nur ein Hinweis, ohne Einfluss auf die Wertung
    const sites = pois.sites || [];
    const runways = sites.filter(x => x.kind === 'runway');
    for (const a of areas) {
      a.church = sites.filter(x => x.kind === 'church' && distM(a, x) <= CHURCH_M).length;
      const near = runways.map(rw => underApproach(a, rw)).filter(d => d !== null); // R7-630
      a.flight = near.length ? Math.min(...near) : null;
    }
    return areas;
  }

  // Entfernung zum Zentrum und grobe Preislage (Schätzung aus Lage + Dichte der Sehenswürdigkeiten, keine echten Preise)
  // Städteindex (R5-57): Stadt → 0..1 aus PRICE_INDEX (centre.name, auch fremdsprachige Namen über cityKeys), unbekannt = 0,5 (neutral)
  const PRICE_ALIAS = { prague: 'prag', praha: 'prag', vienna: 'wien', rome: 'rom', roma: 'rom', lisbon: 'lissabon', lisboa: 'lissabon', brussels: 'brussel', bruxelles: 'brussel', warsaw: 'warschau', warszawa: 'warschau', antwerp: 'antwerpen', zuerich: 'zurich' };
  function cityPriceIndex(centre) {
    const key = centre && centre.name ? cityKeys(centre.name).map(k => PRICE_ALIAS[k] || k).find(k => Object.hasOwn(PRICE_INDEX, k)) : null;
    return key ? PRICE_INDEX[key] : 0.5;
  }
  function annotateCentre(areas, centre, r) {
    const shift = (cityPriceIndex(centre) - 0.5) * 0.3; // teure Stadt: gleiche Lage ist eine Stufe eher €€€, billige: eher €

    const ds = areas.map(a => distM(a, centre)).sort((x, y) => x - y);
    const dmax = Math.max(1000, ds[Math.floor(ds.length * 0.9)] || 1000);
    // R6-282: ältere Stadtdaten kennen keine Supermärkte, Bäcker, Apotheken. Dann zählt „Alltag“ nicht (statt als „nichts da“)
    const noData = areas.length && areas.every(a => a.counts && !a.counts.daily) ? 'daily' : null;
    const noCar = areas.length > 0 && areas.every(a => a.norm && a.junction == null && !(a.garages > 1)); // ältere Stadtdaten kennen weder Auffahrten noch Parkhäuser (höchstens Zufallstreffer)
    for (const a of areas) {
      if (a.norm) for (const [name, value] of [['noData', noData], ['noCar', noCar]]) Object.defineProperty(a.norm, name, { value, enumerable: false, configurable: true, writable: true });
      a.centerDist = Math.round(distM(a, centre));
      if (a.nearNorm) Object.defineProperty(a.norm, 'near', { value: a.nearNorm, enumerable: false, configurable: true, writable: true }); // „stört mich“ aus dem engen Umkreis
      withReach(a);
      if (a.counts) Object.defineProperty(a.norm, 'crowd', { value: a.counts, enumerable: false, configurable: true, writable: true });
      Object.defineProperty(a.norm, 'r', { value: r, enumerable: false, configurable: true, writable: true });
      // Straßen, Gleise und Baustellen am Viertelpunkt (Spalte noise: 1..101, nur in vorab geladenen Städten), 0..1
      if (a.noise) Object.defineProperty(a.norm, 'noise', { value: (a.noise - 1) / 100, enumerable: false, configurable: true, writable: true });
      if (a.slope != null) Object.defineProperty(a.norm, 'slope', { value: a.slope, enumerable: false, configurable: true, writable: true });
      a.visited = visitedSpots.some(v => distM(a, v) <= VISITED_M);
      Object.defineProperty(a.norm, 'visited', { value: a.visited, enumerable: false, configurable: true, writable: true });
      Object.defineProperty(a.norm, 'quiet', { value: quietScore(a) / 100, enumerable: false, configurable: true, writable: true });
      // Luxusorte heben die Preislage höchstens um 0,1 (R6-181)
      const s = 0.65 * (1 - Math.min(1, a.centerDist / dmax)) + 0.35 * ((a.norm && a.norm.sights) || 0) + 0.1 * ((a.norm && a.norm.lux) || 0) + shift;
      a.tier = s > 0.6 ? 3 : s > 0.35 ? 2 : 1;
      Object.defineProperty(a.norm, 'cheap', { value: 1 - Math.max(0, Math.min(1, s)), enumerable: false, configurable: true, writable: true }); // „Hauptsache günstig“
    }
    return areas;
  }
  // Ankerpunkt (Bahnhof, Flughafen, Zentrum nach Wahl): Entfernung je Viertel und Nähewert 0..1 (3 km und mehr = 0).
  // norm.anchor ist nicht aufzählbar, damit Schleifen über norm ihn nicht sehen; ohne Ankerpunkt (null) gibt es weder Entfernung noch Wert.
  const ANCHOR_SHARE = 0.2, ANCHOR_FAR = 3000;
  function annotateAnchor(areas, anchor) {
    const ok = anchor && Number.isFinite(anchor.lat) && Number.isFinite(anchor.lon);
    for (const a of areas) {
      if (a.norm) delete a.norm.anchor;
      if (!ok) { a.anchorDist = null; continue; }
      a.anchorDist = Math.round(distM(a, anchor));
      if (a.norm) Object.defineProperty(a.norm, 'anchor', { value: Math.max(0, 1 - a.anchorDist / ANCHOR_FAR), enumerable: false, configurable: true, writable: true });
    }
    return areas;
  }
  // Anreise-Art (IDEEN 822, plan.js setzt norm.arrive 0..1): so viel der Wertung kommt daraus
  const ARRIVE_SHARE = 0.1;
  // Bonuspunkte aus Angaben, die nicht in jeder Datei stehen (R7-722 bis R7-724). Ohne die Angaben: kein Bonus, keine Zeile.
  // Sie zählen nur für passende Personen, nie bei eigenen Reglern.
  const FREE_MAX = 5, UNI_POINTS = 3, WATER_POINTS = 2, WATER_MAX = 4, WATER_SAME = 100;
  const isBudget = p => !!p && !p.custom && (p.type === 'backpacker' || p.type2 === 'backpacker');
  const isFamily = p => !!p && !p.custom && (p.type === 'family' || p.type2 === 'family');
  // Wasserspielplätze zählen nur bei Anreise im Juni, Juli oder August. Mehrere Geräte eines Platzes zählen einmal.
  function annotateBonus(areas, pois, extras, r = RADIUS.area, checkin = '') {
    annotateSea(areas, pois);
    const free = pois.filter(p => p.cat === 'sights' && p.tags && p.tags.fee === 'no');
    const uni = (extras || []).filter(x => x.kind === 'university');
    const water = [];
    if (/^\d{4}-0[678]-/.test(checkin)) for (const x of extras || []) if ((x.kind === 'splash_pad' || x.kind === 'water') && !water.some(w => distM(w, x) < WATER_SAME)) water.push(x);
    const count = (a, list) => list.reduce((n, p) => n + (Math.abs(p.lat - a.lat) <= r / 111320 * 1.1 && distM(a, p) <= r ? 1 : 0), 0);
    for (const a of areas) {
      a.bonus = { free: count(a, free), uni: count(a, uni) > 0, water: count(a, water) }; // Campus-Gebäude einzeln eingetragen: nur „gibt es“ zählt
      if (a.norm) Object.defineProperty(a.norm, 'bonus', { value: a.bonus, enumerable: false, configurable: true, writable: true });
    }
    return areas;
  }
  const freeLabel = () => t('Ohne Eintritt'), uniLabel = () => t('Hochschule in der Nähe'), waterLabel = () => t('Wasserspielplatz im Sommer');
  function bonusHits(norm, person) {
    const b = norm.bonus, out = [];
    if (b && b.free && isBudget(person)) out.push({ key: 'free', label: freeLabel(), pts: Math.min(FREE_MAX, b.free) });
    if (b && b.uni && isBudget(person)) out.push({ key: 'uni', label: uniLabel(), pts: UNI_POINTS });
    if (b && b.water && isFamily(person)) out.push({ key: 'water', label: waterLabel(), pts: Math.min(WATER_MAX, b.water * WATER_POINTS) });
    return out;
  }

  // Wunschort „Strand/Meer“ (I-431): Entfernung je Viertel zum nächsten Strand (natural=beach, auch an Seen und Flüssen), Luftlinie.
  // Bis SEA_FULL m voller Wert, ab SEA_FAR m keiner. Kennt die Stadt in dieser Reichweite gar keinen Strand, zählt der Wunsch nicht.
  const SEA_SHARE = 0.25, SEA_FULL = 500, SEA_FAR = 5000;
  function annotateSea(areas, pois) {
    const beaches = pois.filter(isBeach), ds = areas.map(a => beachDistance(a, beaches, SEA_FAR)), any = ds.some(d => d !== null);
    areas.forEach((a, i) => {
      a.seaDist = ds[i];
      if (!a.norm) return;
      delete a.norm.sea;
      if (any) Object.defineProperty(a.norm, 'sea', { value: ds[i] === null ? 0 : Math.min(1, (SEA_FAR - ds[i]) / (SEA_FAR - SEA_FULL)), enumerable: false, configurable: true, writable: true });
    });
    return areas;
  }
  const seaShare = (norm, p) => (norm.sea != null && p && p.sea ? SEA_SHARE : 0);

  // Preisniveau je Viertel (IDEEN 434): Median der Nachtpreise [lat, lon, preis, währung], die das Plugin im Umkreis gesehen hat.
  // Nur die häufigste Währung, erst ab PRICE_SEEN_MIN Unterkünften.
  const PRICE_SEEN_MIN = 5;
  function seenPrice(a, points, radius = RADIUS.area) {
    const byCur = {};
    for (const e of Array.isArray(points) ? points : []) if (Array.isArray(e) && e[2] > 0 && distM(a, { lat: e[0], lon: e[1] }) <= radius) (byCur[e[3]] ||= []).push(e[2]);
    const top = Object.entries(byCur).sort((x, y) => y[1].length - x[1].length)[0];
    return top && top[1].length >= PRICE_SEEN_MIN ? { median: Math.round(median(top[1])), currency: String(top[0]).slice(0, 4), n: top[1].length } : null;
  }

  // Ankunftstag mit Gepäck: Luftlinie × 1,3 bei 60 m/min (Koffer, Pflaster). Bis 600 m Fußweg 100, ab 3 km (Luftlinie) 0; reiner Anzeigewert, geht nicht in die Wertung ein.
  const arrivalMin = d => Math.max(1, Math.round(d * 1.3 / 60));
  const arrivalScore = d => Math.round(100 * Math.max(0, Math.min(1, (ANCHOR_FAR - d) / (ANCHOR_FAR - 600))));

  function quantile(xs, q) { const s = [...xs].sort((a, b) => a - b); return s.length ? s[Math.min(s.length - 1, Math.floor(s.length * q))] : 0; }
  function median(xs) { const s = [...xs].sort((a, b) => a - b); return s.length ? s[Math.floor(s.length / 2)] : 0; }
  // Geheimtipp: fast so gut wie die Spitze, aber wenig Sehenswürdigkeiten und abseits vom Zentrum
  // „ruhiger“ heißt auch: wenig Bars (sonst bekäme ein Kneipenviertel am Rand das Abzeichen)
  function isSecretTip(a, best, medCentre) {
    return a.group.total < best && a.group.total >= best - 10 && (a.norm.sights || 0) < 0.45 && (a.norm.party || 0) < 0.45 && a.centerDist > medCentre;
  }
  // R6-318: Wunsch „Ruhig“ gilt auch für die Gegend: Bars und Clubs zählen für alle um 0,3 weniger
  const QUIET_WISH = 0.3;
  const quietWish = w => Object.fromEntries(Object.entries(w).map(([k, v]) => [k, k === 'party' || k === 'clubs' ? Math.round(Math.max(-1, v - QUIET_WISH) * 10) / 10 : v]));
  // R6-317: Passt das Budget pro Zimmer und Nacht zu Hotel-Stil in dieser Preislage? Grobe Schätzung, keine echten Preise.
  const LUX_NEED = [0, 120, 150, 200]; // Index = tier; 150 € wie die Budget-Warnung der App
  const budgetFit = (tier, room) => (room > 0 ? { fits: room >= LUX_NEED[tier], need: LUX_NEED[tier] } : null);
  // Durchschnitt der Anzahl je Kategorie über alle bewerteten Viertel
  function cityStats(areas) {
    const keys = Object.keys(CATEGORIES), out = Object.fromEntries(keys.map(k => [k, 0]));
    if (!areas.length) return out;
    for (const a of areas) for (const k of keys) out[k] += a.counts[k] || 0;
    const exact = {};
    for (const k of keys) { exact[k] = out[k] / areas.length; out[k] = Math.round(exact[k]); }
    return Object.defineProperty(out, 'exact', { value: exact }); // ungerundet für Vergleiche (Stärken), gerundet zum Anzeigen
  }

  // Woran liegt es, dass eine Person unzufrieden ist? Größte Lücke bei Wichtigem oder größter Störfaktor.
  function weakness(norm, counts, weights) {
    let best = null;
    for (const [k, w] of Object.entries(weights)) {
      if (skipped(norm, k)) continue;
      const gap = w > 0 ? w * (1 - (norm[k] || 0)) : -w * nx(norm, k, w);
      if (gap > 0 && (!best || gap > best.gap)) best = { gap, kind: w > 0 ? 'missing' : 'toomuch', label: ll(k), count: counts[k] };
    }
    return best;
  }

  // Teufelsadvokat (IDEEN Nr. 789): der größte Nachteil eines Viertels in einem Satz, für die ganze Gruppe.
  // Nimmt die mittleren Wünsche der Gruppe (größte Lücke oder größter Störfaktor), sonst Bahn und Zentrumsabstand.
  // Reine Rechnung aus den schon berechneten Zahlen; leer, wenn nichts Deutliches auffällt.
  function downside(a, ppl) {
    if (!a || !ppl || !ppl.length) return '';
    const mean = {};
    for (const k of Object.keys(CATEGORIES)) mean[k] = ppl.reduce((x, p) => x + ((p.w || weightsOf(p))[k] || 0), 0) / ppl.length;
    const w = weakness(a.norm, a.counts, mean);
    if (w && w.gap >= 0.25) return w.kind === 'missing' ? t('Größter Nachteil: wenig {label} ({count} im Umkreis).', w) : t('Größter Nachteil: viel {label} ({count} im Umkreis).', w);
    const tr = a.nearest && a.nearest.transit;
    if (a.nearest && tr == null) return t('Größter Nachteil: keine Bahn im Umkreis von 1,5 km.');
    if (tr != null && tr > 800) return t('Größter Nachteil: weit zur Bahn ({d}).', { d: I.dist(tr) });
    if (a.centerDist > 4000) return t('Größter Nachteil: weit vom Zentrum ({d}).', { d: I.far(a.centerDist) });
    return '';
  }

  // Wert einer Kategorie für ein Gewicht: Wünsche (w > 0) aus dem Viertelumkreis, Abneigungen (w < 0) aus dem engen Umkreis (norm.near, R5-55)
  const nx = (norm, k, w) => (w < 0 && norm.near ? norm.near[k] : norm[k]) || 0;
  // Zufriedenheit einer Person (0..100), ganzzahlig zum Anzeigen. Gerechnet wird mit personRaw weiter (Nr. 578).
  const personScore = (norm, weights) => Math.round(personRaw(norm, weights));
  function personRaw(norm, weights) {
    // Wünsche (positive Gewichte): erfüllter Anteil 0..1. Abneigungen (negative): Störanteil 0..1.
    // Der Störanteil mindert den Wert höchstens um das Verhältnis Abneigungen zu Wünschen (|neg| / max(pos, |neg|)), skaliert also wie die Wünsche.
    let sp = 0, t = 0, sn = 0, neg = 0;
    for (const [k, w] of Object.entries(weights)) { if (skipped(norm, k)) continue; const x = nx(norm, k, w); if (w > 0) { sp += w * x; t += w; } else if (w < 0) { sn -= w * x; neg -= w; } }
    // Nur Abneigungen (Regler alle ≤ 0): 100 = nichts davon in der Nähe, 0 = alles voll davon
    if (!t) return neg ? Math.max(0, Math.min(100, 100 - (sn / neg) * 100)) : 0; // nichts gewählt = kein Treffer
    const pen = neg ? (neg / Math.max(t, neg)) * (sn / neg) : 0;
    return Math.max(0, Math.min(100, (sp / t) * (1 - pen) * 100));
  }

  const hasWishes = p => Object.values(p.w || weightsOf(p)).some(Boolean);
  // Index der unzufriedensten Person unter denen mit Wünschen (sonst der ersten)
  const weakest = (ppl, scores) => scores.reduce((m, x, i) => hasWishes(ppl[i] || {}) && (m < 0 || x < scores[m]) ? i : m, -1);
  // Fairness: 60 % schwächste Person (Maximin) + 40 % Durchschnitt.
  // Ab BIG_GROUP Personen zählt statt der einen schwächsten das Mittel der zwei schwächsten, sonst entscheidet ein einzelner Ausreißer (R6-203).
  const BIG_GROUP = 10;
  const lowOf = scores => { if (scores.length < BIG_GROUP) return Math.min(...scores); const [a, b] = [...scores].sort((x, y) => x - y); return (a + b) / 2; };
  // „Vielleicht dabei“ (times 0,5) zählt auch beim Unzufriedensten nur halb: Mittel aus „mit“ und „ohne“ diese Personen
  const lowScore = (scores, people = []) => { const sure = scores.filter((x, i) => !(people[i] && people[i].times === 0.5)); return sure.length && sure.length < scores.length ? (lowOf(scores) + lowOf(sure)) / 2 : lowOf(scores); };
  // Rechenart für den Gruppenwert (Auswahl „Gruppenwert“): '' = unzufriedenste Person + Schnitt,
  // 'dim' = dasselbe mit abnehmendem Nutzen, 'nash' = Produkt der Zufriedenheiten
  const MODES = ['dim', 'nash'];
  const cleanMode = v => MODES.includes(v) ? v : '';
  let mode = '';
  const setMode = v => { mode = cleanMode(v); }, getMode = () => mode;
  // Wie stark die Unzufriedenheit einer Person ins Minimum eingeht: 1 = voll, 0 = gar nicht (nur im Schnitt)
  // Teil-Aufenthalt: 2 von 4 Nächten = halb (p.stay = Nächte der Reise, setzt die App; ohne Daten zählt jede Person ganz)
  const partOf = p => p.nights && p.stay ? Math.min(1, p.nights / p.stay) : 1;
  const careOf = p => (kindOf(p) === 'easy' ? 0 : 1 - (p.flex || 0)) * partOf(p);
  // Werte der Personen → Gruppenwert. Gewicht pro Person (×2, ×3): zählt im Schnitt wie mehrere gleiche Personen; die unzufriedenste bleibt, wer sie ist
  function combine(scores, people, fairness = 0.6) {
    const f = cleanFairness(fairness), weight = people.map(p => share(p) * partOf(p)), n = weight.reduce((x, w) => x + w, 0);
    const mean = v => v.reduce((x, s, i) => x + s * weight[i], 0) / n;
    const avg = mean(scores);
    const care = people.map(careOf);
    // Werte, wie sie ins Minimum eingehen: die Unzufriedenheit (100 − Wert) zählt nur zum Anteil care; wer mit 0 zählt, fehlt
    const felt = v => v.map((s, i) => 100 - care[i] * (100 - s)).filter((_, i) => care[i] > 0);
    const low = v => felt(v).length ? lowScore(felt(v), people.filter((_, i) => care[i] > 0)) : mean(v);
    // Abnehmender Nutzen: Wurzelkurve pro Person (40 → 60 zählt mehr als 80 → 100), danach zurück auf die Punkteskala: sind alle gleich, bleibt der Wert
    const curved = v => { const u = v.map(s => 10 * Math.sqrt(s)); return (f * low(u) + (1 - f) * mean(u)) ** 2 / 100; };
    // Nash: gewichtetes geometrisches Mittel (gleiche Reihenfolge wie das Produkt, aber wieder auf 0..100). Eine 0 zählt als 1, damit nicht alles auf 0 fällt.
    const total = mode === 'nash' ? (Math.max(...scores) > 0 ? Math.exp(mean(scores.map((s, i) => Math.log(Math.max(1, s + (1 - care[i]) * Math.max(0, avg - s)))))) : 0)
      : mode === 'dim' ? curved(scores) : f * low(scores) + (1 - f) * avg;
    return { total: Math.round(total), exactTotal: total, avg, felt: felt(scores).sort((x, y) => x - y) };
  }
  // Reihenfolge der Viertel: Gesamtwert, bei Gleichstand Leximin (die bessere unzufriedenste Person, dann die zweitunzufriedenste usw.)
  function lexi(a, b) {
    const asc = g => g.felt || [...(g.scores || [])].sort((x, y) => x - y), x = asc(a.group), y = asc(b.group), i = x.findIndex((v, k) => v !== y[k]);
    return i < 0 ? 0 : y[i] - x[i];
  }
  // Ungerundeter Gesamtwert, bei Gleichstand Durchschnitt, dann Leximin (exact/exactScore siehe unten)
  const rankOrder = (a, b) => exact(b, 'total') - exact(a, 'total') || exact(b, 'avg') - exact(a, 'avg') || lexi(a, b);
  function groupScore(norm, people, fairness = 0.6) {
    // Ruhig-Typ: 35 % der Wertung aus der Ruhe-Schätzung (norm.quiet, nicht aufzählbar, damit Schleifen über norm sie nicht sehen)
    // Ankerpunkt (annotateAnchor): 20 % der Wertung aus der Nähe zu ihm, für alle Personen gleich
    // Ungerundet rechnen (raw), angezeigt wird gerundet. Gesamtwert, Durchschnitt und Leximin-Werte (felt) bleiben nicht aufzählbar
    const raw = people.map(p => { let s = priceOnly(norm, p) ? 100 * norm.cheap : personRaw(typeNorm(norm, p), p.w || weightsOf(p)); const q = norm.quiet != null ? quietPart(p) : 0; if (q) s = (1 - q) * s + 100 * q * norm.quiet; if (norm.anchor != null) s = (1 - ANCHOR_SHARE) * s + 100 * ANCHOR_SHARE * norm.anchor; if (norm.arrive != null) s = (1 - ARRIVE_SHARE) * s + 100 * ARRIVE_SHARE * norm.arrive; const sea = seaShare(norm, p); if (sea) s = (1 - sea) * s + 100 * sea * norm.sea; return tidy(Math.min(100, Math.max(0, s - noisePenalty(norm, p) - hillPenalty(norm, p) - visitedPenalty(norm) - hotspotPenalty(norm, p) - softPenalty(norm, p)) + bonusHits(norm, p).reduce((x, y) => x + y.pts, 0))); });
    if (!raw.length) return { total: 0, scores: [], min: 0, avg: 0 };
    const scores = raw.map(Math.round);
    // Wer nichts gewählt hat (alle Regler 0), sagt nichts über das Viertel aus: zählt nicht in Minimum, Schnitt und Gesamtwert
    const voting = scores.map((_, i) => i).filter(i => hasWishes(people[i]));
    const counted = voting.length ? voting : scores.map((_, i) => i);
    const min = Math.min(...counted.map(i => scores[i]));
    const { total, avg, felt, exactTotal } = combine(counted.map(i => raw[i]), counted.map(i => people[i]), fairness);
    return Object.defineProperty(Object.defineProperty({ total, scores, min, avg: Math.round(avg) }, 'felt', { value: felt }), 'exact', { value: { total: exactTotal, avg, scores: raw } });
  }
  const tidy = v => Math.round(v * 1e9) / 1e9; // Gleitkomma-Reste sollen keinen Gleichstand brechen
  // Beste zuerst: nach dem ungerundeten Gesamtwert, bei Gleichstand nach dem Durchschnitt (Nr. 578), dann Leximin
  const exact = (a, k) => a.group.exact?.[k] ?? a.group[k] ?? 0;
  const exactScore = (a, i) => (a.group.exact?.scores || a.group.scores)[i] || 0;
  const byFair = rankOrder;

  // Wort zur Zahl
  function verdict(total) { return total >= 80 ? t('sehr gut') : total >= 65 ? t('gut') : total >= 50 ? t('okay') : total >= 35 ? t('schwach') : t('passt kaum'); }

  // Ein Satz, was dieses Viertel für die Gruppe bedeutet
  function summary(a, people) {
    const { scores, min } = a.group;
    if (!people.length) return '';
    if (people.every(p => !Object.values(p.w || weightsOf(p)).some(Boolean))) return t('Nichts gewählt: Wähle Wünsche, damit die Wertung etwas aussagt.');
    if (people.length === 1) { // eine Person: direkt ansprechen
      if (min >= 70) return t('Passt gut zu dir.');
      if (min < 60 && priceOnly(a.norm, people[0])) return t('Für dich eher eine teure Lage (Schätzung).');
      const w = min < 60 ? weakness(a.norm, a.counts, people[0].w || weightsOf(people[0])) : null;
      return !w ? t('Solide für dich.') : w.kind === 'missing' ? t('Dir fehlt hier etwas {label}.', { label: w.label }) : t('Hier gibt es dir zu viel {label}.', { label: w.label });
    }
    const counts = scores.filter((_, i) => hasWishes(people[i])); // ohne Wünsche keine Aussage über diese Person
    if (counts.every(x => x >= 70)) return t('Passt für alle gut.');
    const low = people[weakest(people, scores)];
    if (low && min < 60 && priceOnly(a.norm, low)) return t('{name} ({min}): Die Lage ist eher teuer (Schätzung).', { name: low.name, min });
    const weak = low && min < 60 ? weakness(a.norm, a.counts, low.w || weightsOf(low)) : null;
    if (!weak) return t('Solide für die ganze Gruppe.');
    const who = counts.filter(x => x < 60).length;
    const lead = who > 1 ? t('Für {n} Personen knapp', { n: who }) : people.length > 2 ? t('Gut für die meisten') : t('Nicht für beide ideal'), o = { lead, name: low.name, min, label: weak.label };
    return weak.kind === 'missing' ? t('{lead}: {name} ({min}) vermisst {label}.', o) : t('{lead}: {name} ({min}) stört sich an viel {label}.', o);
  }

  // Wie setzt sich der Wert einer Person zusammen? Punkte je Kategorie (positiv hilft, negativ stört).
  // Die Summe ist genau der Wert: erst ungerundet, dann nach größtem Rest verteilt. score/person: angezeigter Wert und Person (Ruhe-Anteil, „lieber nicht“).
  const softLabel = k => t('Lieber nicht: {label}', { label: cl(k) });
  const anchorLabel = () => t('Nähe zum Ankerpunkt'), quietLabel = () => t('Ruhe (geschätzt)'), seaLabel = () => t('Nähe zum Strand'), baseLabel = () => t('Grundwert'), noiseLabel = () => t('Lärm (Straßen, Gleise, Baustellen)'), hillLabel = () => t('Steigungen'), seenLabel = () => t('Schon angesehen'), arriveLabel = () => t('Anreise (Parken oder Bahnhof)'), hotspotLabel = () => t('Hotspot (wenig Alltag)'), priceLabel = () => t('Preisniveau (Schätzung)'); // außerhalb von breakdown, dort heißt eine Variable t
  function breakdown(norm, weights, score, person) {
    norm = typeNorm(norm, person);
    let t = 0, neg = 0, sp = 0;
    const price = priceOnly(norm, person), use = price ? [] : Object.entries(weights).filter(([k]) => !skipped(norm, k));
    for (const [k, w] of use) { if (w > 0) { t += w; sp += w * (norm[k] || 0); } else if (w < 0) neg -= w; }
    const f = t ? sp / t : 0; // erfüllter Anteil der Wünsche; Abneigungen mindern ihn nur im Verhältnis ihres Gewichts
    const q = norm.quiet != null ? quietPart(person) : 0, an = norm.anchor != null ? ANCHOR_SHARE : 0;
    const sc = 100 * (1 - an) * (1 - q); // Ankerpunkt und Ruhe-Schätzung nehmen den Kategorien ihren Anteil
    const out = use.filter(([, w]) => w).map(([k, w]) => {
      const x = nx(norm, k, w);
      return { key: k, label: cl(k), pts: sc * (w > 0 ? (w * x) / t : t ? -f * (-w * x) / Math.max(t, neg) : -(-w * x) / neg) };
    });
    if (price) out.push({ key: 'price', label: priceLabel(), pts: sc * norm.cheap });
    if (!t && neg) out.push({ key: 'base', label: baseLabel(), pts: sc }); // nur Abneigungen: von 100 wird abgezogen
    if (q) out.push({ key: 'quiet', label: quietLabel(), pts: 100 * (1 - an) * q * norm.quiet });
    if (an) out.push({ key: 'anchor', label: anchorLabel(), pts: 100 * an * norm.anchor });
    if (norm.arrive != null) { for (const x of out) x.pts *= 1 - ARRIVE_SHARE; out.push({ key: 'arrive', label: arriveLabel(), pts: 100 * ARRIVE_SHARE * norm.arrive }); }
    const sea = seaShare(norm, person);
    if (sea) { for (const x of out) x.pts *= 1 - sea; out.push({ key: 'sea', label: seaLabel(), pts: 100 * sea * norm.sea }); }
    const noise = noisePenalty(norm, person);
    if (noise) out.push({ key: 'noise', label: noiseLabel(), pts: -noise });
    const hot = hotspotPenalty(norm, person);
    if (hot) out.push({ key: 'hotspot', label: hotspotLabel(), pts: -hot });
    const hill = hillPenalty(norm, person);
    if (hill) out.push({ key: 'hill', label: hillLabel(), pts: -hill });
    if (norm.visited) out.push({ key: 'visited', label: seenLabel(), pts: -VISITED_POINTS });
    // „lieber nicht“ (R6-298) als eigene Zeile je Kategorie, damit die Summe zum Wert passt (vor dem Runden, wie alle Zeilen)
    let left = softPenalty(norm, person);
    for (const k of softHits(norm, person)) { const pts = Math.min(SOFT_POINTS, left); if (!pts) break; left -= pts; out.push({ key: k, cat: k, label: softLabel(k), pts: -pts }); }
    let room = 100 - Math.max(0, out.reduce((x, y) => x + y.pts, 0)); // Bonus nie über 100
    for (const b of bonusHits(norm, person)) { const pts = Math.min(b.pts, room); room -= pts; out.push({ ...b, pts }); }
    let rest = score ?? Math.round(out.reduce((x, y) => x + y.pts, 0));
    const order = out.filter(x => x.pts).map(x => { const low = Math.floor(x.pts), r = x.pts - low; rest -= (x.pts = low); return { x, r }; }).sort((a, b) => b.r - a.r);
    for (let i = 0, n = order.length; rest && n; i++) { const d = Math.sign(rest); order[d > 0 ? i % n : n - 1 - i % n].x.pts += d; rest -= d; }
    return out.filter(x => x.pts).sort((x, y) => Math.abs(y.pts) - Math.abs(x.pts));
  }

  // „Ohne Tom wäre …“: für jede Person das beste Viertel, wenn sie nicht dabei wäre (nur wenn es sich ändert).
  // areas mit den per Veto ausgeschlossenen übergeben: ohne Tom gilt auch Toms Veto nicht (R6-204).
  function whatIfWithout(areas, people, fairness, bestName, r) {
    if (people.length < 2 || !areas.length) return [];
    const out = [];
    people.forEach((p, i) => {
      const rest = people.filter((_, j) => j !== i);
      let best = null, top = null;
      for (const a of areas) { if (vetoes(a.norm, rest, a.counts, null, r).length) continue; const c = { group: groupScore(a.norm, rest, fairness) }; if (!top || rankOrder(c, top) < 0) { top = c; best = a; } }
      if (best && (typeof bestName === 'object' ? best !== bestName : best.name !== bestName)) out.push({ name: p.name, area: best.name, total: top.group.total });
    });
    return out;
  }

  // Auszeichnungen je Viertel (Index in ranked → Liste)
  function awards(ranked, people, { luxury } = {}) {
    const out = ranked.map(() => []);
    if (!ranked.length) return out;
    let b0 = 0; ranked.forEach((a, i) => { if (byFair(a, ranked[b0]) < 0) b0 = i; });
    out[b0].push(people.length === 1 ? t('Beste Wahl für dich') : t('Bester Kompromiss'));
    // Luxus-Wunsch: das bestbewertete Viertel der Preislage €€€
    if (luxury) {
      let li = -1;
      ranked.forEach((a, i) => { if (a.tier === 3 && (li < 0 || byFair(a, ranked[li]) < 0)) li = i; });
      if (li >= 0) out[li].push(t('✨ Gehobene Lage'));
    }
    // Nur wer den Typ wirklich noch hat: eigene Regler und Mischtypen zählen zu keinem, „Ruhig“ (eigene Regler im Kern) als solcher (R6-205)
    const typeOf = p => isQuiet(p) ? 'quiet' : p.custom || p.kind || (p.type2 && p.type2 !== p.type) ? null : p.type;
    const types = [...new Set(people.map(typeOf))].filter(Boolean);
    for (const ty of types) {
      const idx = people.map((p, i) => typeOf(p) === ty ? i : -1).filter(i => i >= 0);
      if (idx.length === people.length) continue; // alle gleich: dasselbe wie „Bester Kompromiss“
      let bi = 0, bv = -1;
      ranked.forEach((a, i) => { const v = idx.reduce((x, j) => x + exactScore(a, j), 0) / idx.length; if (v > bv) { bv = v; bi = i; } });
      if (bi !== b0 && out[bi].length < 2) out[bi].push(t('Beste Wahl für {type}', { type: ty === 'quiet' ? t('🤫 Ruhig') : t((PRESETS[ty] || {}).label || ty) }));
    }
    let ti = -1, tv = Infinity;
    ranked.forEach((a, i) => { const d = a.nearest && a.nearest.transit; if (d != null && d < tv) { tv = d; ti = i; } });
    if (ti >= 0 && tv <= 300 && out[ti].length < 2) out[ti].push(t('Kürzester Weg zur Bahn'));
    // „Ruhigste Nacht“: nur bei mehreren Vierteln und nur, wenn es dort wirklich wenig Nachtleben gibt (Lärmproxy, keine Messung)
    let qi = -1, qv = -1;
    if (ranked.length > 1) ranked.forEach((a, i) => { if (!a.norm || a.centerDist == null) return; const q = quietScore(a); if (q > qv && a.norm.party <= 0.15) { qv = q; qi = i; } });
    if (qi >= 0 && qv >= 75 && out[qi].length < 2) out[qi].push(t('Ruhigste Nacht'));
    return out;
  }

  // Sortierung der bewerteten Viertel: fair (Standard), avg, p:<Index> (beste für eine Person), transit, center, cheap, upscale, quiet, local, own
  // Locals-Tipp (IDEEN 507), Schätzung: Infrastruktur (Alltag, Bahn, Essen, Parks/Cafés; ohne Versorgungsdaten die übrigen drei)
  // gedämpft durch Touristendruck (Dichte der Sehenswürdigkeiten, Nähe zum Zentrum); ohne Infrastruktur immer 0. Gezählt wird, was in OpenStreetMap steht, keine Besucherzahlen.
  function localScore(a) {
    const n = a.norm || {}, keys = n.noData === 'daily' ? ['transit', 'food', 'chill'] : ['daily', 'transit', 'food', 'chill'];
    const infra = keys.reduce((x, k) => x + (n[k] || 0), 0) / keys.length;
    return infra * (1 - 0.7 * (n.sights || 0) - 0.3 * (1 - Math.min(1, (a.centerDist || 0) / 3000)));
  }
  function sortAreas(areas, mode = 'fair') {
    const byTotal = rankOrder;
    const num = (v, none = Infinity) => v == null ? none : v;
    const cmp = {
      fair: byTotal,
      avg: (a, b) => exact(b, 'avg') - exact(a, 'avg') || byTotal(a, b),
      transit: (a, b) => num(a.nearest.transit) - num(b.nearest.transit) || byTotal(a, b),
      center: (a, b) => a.centerDist - b.centerDist || byTotal(a, b),
      cheap: (a, b) => a.tier - b.tier || byTotal(a, b),
      upscale: (a, b) => b.tier - a.tier || byTotal(a, b),
      quiet: (a, b) => quietScore(b) - quietScore(a) || byTotal(a, b),
      local: (a, b) => localScore(b) - localScore(a) || byTotal(a, b),
      own: (a, b) => (b.own || 0) - (a.own || 0) || byTotal(a, b), // R7-716: eigene Orte im Umkreis (a.own setzt app.js)
    }[mode];
    if (cmp) return [...areas].sort(cmp);
    const m = /^p:(\d+)$/.exec(mode);
    if (m) { const i = +m[1]; return [...areas].sort((a, b) => exactScore(b, i) - exactScore(a, i) || byTotal(a, b)); }
    return [...areas].sort(byTotal);
  }

  // Gruppe aus Text: „Lena Party, Mia Chill“ oder eine Person pro Zeile („Tom: Sightseeing“)
  // Ganze Wörter (Deutsch und Englisch), keine Präfixe: „Kindergarten“ ist kein Familientyp, „Lauf“ kein Sportler, „Kindra“ kein Kind
  const TYPE_WORDS = [
    ['party', /^(party|partys|parties|feier|feiern|club|clubs|clubbing|nacht|nachtleben|nightlife|nightclub|bars|partying)$/], ['chill', /^(chill|chillen|chilling|ruhe|ruhig|entspannt|entspannen|entspannung|relax|relaxed|relaxing|quiet|peaceful|calm)$/],
    ['sights', /^(sightseeing|sights|sight|besichtigung|besichtigen|sehenswuerdigkeiten|sehenswürdigkeiten|tourist|touristisch|sightseer|sightseers)$/], ['foodie', /^(food|foodie|foodies|essen|kulinarik|kulinarisch|restaurants|gourmet|dining|eating)$/],
    ['family', /^(familie|family|kinder|kids|children)$/], ['nature', /^(natur|nature|wandern|hiking|hiker|hikers|outdoor|outdoors)$/], ['shopping', /^(shopping|shoppen|einkaufen|einkauf|shopper|shoppers|shop)$/],
    ['daily', /^(alltag|everyday|versorgung|supermarkt|supermarket|errands)$/],
    ['romantic', /^(romantik|romantisch|romantic|romance)$/], ['nightowl', /^(nachteule|nachteulen|nightowl|nightowls)$/], ['earlybird', /^(fruehaufsteher|frühaufsteher|frühaufsteherin|earlybird|earlybirds)$/], ['locals', /^(locals|local|einheimische|einheimisch)$/], ['backpacker', /^(backpacker|backpackers|backpacking|rucksackreise)$/],
    ['sport', /^(sport|sports|fitness|laufen|running|jogging|gym|sporty)$/], ['culture', /^(kultur|culture|museum|museen|museums|theater|theatre|art|kunst|cultural)$/], ['photos', /^(foto|fotos|fotospots?|photo|photos|photospots|photography|fotografie|instagram|instagrammable)$/],
    ['luxury', /^(luxus|luxury|luxuriös|luxurious|komfort|comfort)$/],
  ];
  const KIND_WORDS = [['easy', /^(egal|miregal|easy|easygoing)$/], ['cheap', /^(günstig|guenstig|cheap|sparfuchs)$/]];
  TYPE_WORDS.push(...KIND_WORDS);
  const typeOfWord = w => { const x = w.toLowerCase().replace(/[.!?]+$/, ''); const h = TYPE_WORDS.find(([, re]) => re.test(x)); return h ? h[0] : null; };
  function parseGroup(text) {
    const parts = String(text || '').replace(/\bmir egal\b/gi, 'egal').replace(/\bhauptsache g(ü|ue)nstig\b/gi, 'cheap').split(/[\n,;&+]+|\s+(?:und|and)\s+/i).map(x => x.trim()).filter(Boolean).slice(0, 30);
    const out = [];
    for (const part of parts) {
      const m = /^(\d{1,2})\s*[x×]?\s+(\S.*)$/i.exec(part); // „3 Party“ = drei Personen vom Typ Party
      if (m && +m[1] > 1) {
        const type = m[2].trim().split(/\s+/).map(typeOfWord).find(Boolean), label = m[2].trim().slice(0, 30);
        for (let n = 1; n <= +m[1] && out.length < 30; n++) out.push({ name: `${label} ${n}`, ...typePerson(type || 'chill') });
        continue;
      }
      const words = part.replace(/[:()–]|\s-\s/g, ' ').split(/\s+/).filter(Boolean); // Bindestrich im Namen bleibt („Hans-Peter“)
      const at = words.findIndex(w => typeOfWord(w)); // nur das erste Typwort ist der Typ; ein zweites bleibt Teil des Namens
      const name = words.filter((_, i) => i !== at).join(' ').trim().slice(0, 40);
      out.push({ name: name || t('Person {n}', { n: out.length + 1 }), ...typePerson(at >= 0 ? typeOfWord(words[at]) : 'chill') });
    }
    return out;
  }

  // Gegenstück zu parseGroup: „Lena Party, Mia Chill“. Enthält der Name selbst ein Typwort („Party 1“), steht der Typ vorn,
  // denn parseGroup nimmt das erste Typwort. Trennzeichen im Namen würden die Person zerteilen und werden ersetzt.
  function groupText(people) {
    return (people || []).map(cleanPerson).filter(Boolean).map(p => {
      const name = p.name.replace(/[\n,;&+:()–]+|\s+(?:und|and)(?=\s)/gi, ' ').replace(/\s+/g, ' ').trim();
      const kind = kindOf(p), type = root.StayMatch.isQuiet(p) ? t('Ruhig') : kind ? KIND_NAMES[kind][1]().replace(/^Mir /, '').split(' ').pop() : t(PRESETS[p.type].label).replace(/^\P{L}+/u, '').split('/')[0].replace(/ /g, ''); // „Luxus“, „Nightowl“: ein Wort, sonst erkennt parseGroup es nicht
      return name.split(' ').some(typeOfWord) || /^\d/.test(name) ? `${type} ${name}` : `${name} ${type}`;
    }).join(', ');
  }

  function nights(checkin, checkout) {
    if (!checkin || !checkout) return 0;
    const n = Math.round((new Date(checkout) - new Date(checkin)) / 86400000);
    return Number.isFinite(n) ? Math.max(0, n) : 0;
  }

  // Airbnb-Domain: zuerst die Region der Browsersprache (de-AT → .at, de-CH → .ch, en-GB → .co.uk, de-DE → .de), denn
  // sie sagt, wo die Nutzer wohnen. Ohne solche Region: Sprache der Seite und Land des Reiseziels.
  const browserRegion = () => (/-([a-z]{2})\b/i.exec(root.navigator?.languages?.[0] || root.navigator?.language || '') || [])[1];
  function airbnbHost(lang, cc, region = browserRegion()) {
    const l = String(lang || I.lang()).slice(0, 2).toLowerCase(), c = String(cc || '').toLowerCase();
    const home = { AT: 'at', CH: 'ch', GB: 'co.uk', ...(l !== 'en' && { DE: 'de' }) }[String(region).toUpperCase()];
    if (home) return 'www.airbnb.' + home;
    if (l === 'en') return c === 'gb' || c === 'uk' ? 'www.airbnb.co.uk' : 'www.airbnb.com';
    return c === 'at' ? 'www.airbnb.at' : c === 'ch' ? 'www.airbnb.ch' : c === 'gb' || c === 'uk' ? 'www.airbnb.co.uk' : 'www.airbnb.de';
  }
  // Deep-Link in die Airbnb-Suche (Kartenbereich rund ums Viertel)
  function airbnbUrl({ lang, cc, lat, lon, name, city, checkin, checkout, adults, children, infants, pets, minBedrooms, priceMaxNight, priceMinNight, currency, wholeOnly, superhost, wifi, radius = RADIUS.area, flexMonth, flexNights, instantBook, selfCheckin, box }) {
    const dLat = radius / 111320, dLon = radius / (111320 * Math.cos(lat * Math.PI / 180));
    const [s, w, n, e] = box || [lat - dLat, lon - dLon, lat + dLat, lon + dLon]; // box: eigener Ausschnitt [Süd, West, Nord, Ost]
    const q = new URLSearchParams();
    const MONTHS = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'];
    if (MONTHS.includes(flexMonth)) { // „irgendwann im Monat“: statt fester Daten flexible Reisedaten
      q.set('date_picker_type', 'flexible_dates'); q.append('flexible_trip_dates[]', flexMonth);
      q.append('flexible_trip_lengths[]', flexNights >= 20 ? 'one_month' : flexNights >= 5 ? 'one_week' : 'weekend_trip');
    } else {
      if (checkin) q.set('checkin', checkin);
      if (checkout) q.set('checkout', checkout);
    }
    const cap = (v, max) => Math.max(0, Math.min(max, Math.floor(+v) || 0));
    const ad = cap(adults, 16), ch = Math.min(cap(children, 15), 16 - ad); // Airbnb: höchstens 16 Gäste (Erwachsene + Kinder), Babys ≤ 5
    if (ad) q.set('adults', ad);
    if (ch) q.set('children', ch);
    if (cap(infants, 5)) q.set('infants', cap(infants, 5));
    if (cap(pets, 5)) q.set('pets', cap(pets, 5));
    if (minBedrooms) q.set('min_bedrooms', minBedrooms);
    if (wholeOnly) q.append('room_types[]', 'Entire home/apt');
    if (superhost) q.set('superhost', 'true');
    if (wifi) q.append('amenities[]', '4'); // 4 = WLAN in Airbnbs Ausstattungsliste
    if (instantBook) q.set('ib', 'true'); // Sofortbuchung
    if (selfCheckin) q.append('amenities[]', '51'); // 51 = Self-Check-in (ungeprüft live)
    if (priceMaxNight) q.set('price_max', Math.round(priceMaxNight));
    // Mindestpreis (Luxus-Wunsch) nur unterhalb des Höchstpreises, sonst wäre die Karte leer
    const min = Math.round(priceMinNight || 0);
    if (min > 0 && min < Math.round(priceMaxNight || 0)) q.set('price_min', min);
    q.set('currency', curCode(currency)); // Währung des Budgets: sonst gilt price_max in der Kontowährung (CHF, GBP …)
    q.set('ne_lat', n.toFixed(5)); q.set('ne_lng', e.toFixed(5));
    q.set('sw_lat', s.toFixed(5)); q.set('sw_lng', w.toFixed(5));
    q.set('search_by_map', 'true');
    return `https://${airbnbHost(lang, cc)}/s/${encodeURIComponent([name, city].filter(Boolean).join(', '))}/homes?${q}`;
  }

  // Dieselbe Suche bei anderen Portalen (IDEEN 122): nur Ort, Daten und Gästezahl. Hostelworld nur für Budget-Gruppen ohne Kinder.
  function otherSearches({ name, city, checkin, checkout, adults, children, infants, perPersonNight, backpacker }) {
    const where = `${name}, ${city}`, dates = checkin && checkout && checkout > checkin, ad = Math.max(1, Math.floor(+adults) || 1), ch = Math.max(0, Math.floor(+children) || 0);
    const url = (base, o) => base + '?' + new URLSearchParams(o);
    const out = [['Booking.com', url('https://www.booking.com/searchresults.html', { ss: where, ...(dates && { checkin, checkout }), group_adults: ad, ...(ch && { group_children: ch }) })],
      ['Vrbo', url('https://www.vrbo.com/search', { destination: where, ...(dates && { startDate: checkin, endDate: checkout }), adults: ad, ...(ch && { children: ch }) })]];
    // Hostels kennen keine Viertel als Suchbegriff: Stadt
    if (!ch && !(+infants > 0) && (backpacker || (perPersonNight > 0 && perPersonNight < HOSTEL_BELOW)))
      out.push(['Hostelworld', url('https://www.hostelworld.com/pwa/s', { q: city, ...(dates && { from: checkin, to: checkout }), guests: ad })]);
    return out;
  }
  const HOSTEL_BELOW = 50; // € pro Person und Nacht
  function otherSearchesHtml(list, name) {
    const link = ([site, href]) => {
      const label = t('{site}: Unterkünfte bei {name} suchen (neuer Tab)', { site, name: escapeHtml(name) });
      return `<a class="sub2" href="${escapeHtml(href)}" target="_blank" rel="noopener" aria-label="${label}">${site} ↗</a>`;
    };
    return `<span>${t('Auch suchen bei:')}</span> ` + list.map(link).join(' ');
  }

  // Beste Viertel, aber keine zwei Nachbarn im Umkreis von minDist (sonst 5× dieselbe Gegend)
  function pickDiverse(sorted, n = 8, minDist = RADIUS.diverse) {
    const out = [];
    for (const a of sorted) {
      if (out.every(b => distM(a, b) >= minDist)) out.push(a);
      if (out.length >= n) break;
    }
    return out;
  }

  // ---- Hilfen der Web-App ohne DOM (testbar in Node) ----
  // Welche Viertel kommen in die Liste? Genug Orte, genug von dem, was die Gruppe sucht, nicht zu weit vom Zentrum.
  // Kategorien, für die die Stadt kaum Daten hat (z. B. Einkaufen in älteren Vorab-Dateien), entscheiden nicht mit.
  // Mindestzahl an Orten je nach Stadtgröße (I-644): ein Zehntel des Medians aller Viertel, zwischen 5 (Dorf) und 20 (Metropole)
  const totalOf = a => Object.values(a.counts).reduce((x, y) => x + y, 0);
  const minPlaces = areas => Math.max(5, Math.min(20, Math.round(median(areas.map(totalOf)) / 10)));
  const withPlaces = areas => { const min = minPlaces(areas); return areas.filter(a => totalOf(a) >= min); };
  function eligibleAreas(areas, ppl, maxC = 0) {
    // Clubs sind fast überall selten: sie entscheiden nicht mit und lösen keinen „kaum Daten“-Hinweis aus
    const want = Object.keys(CATEGORIES).filter(k => k !== 'transit' && k !== 'food' && k !== 'clubs' && k !== 'car' && k !== areas[0]?.norm?.noData && ppl.some(p => (p.w || weightsOf(p))[k] >= 0.3));
    const empty = want.filter(k => areas.filter(a => a.counts[k] >= 2).length < Math.max(5, areas.length * 0.1)); // zu wenig Daten in der Stadt
    const relevant = want.filter(k => !empty.includes(k));
    const withData = withPlaces(areas).filter(a => (!relevant.length || relevant.reduce((x, k) => x + a.counts[k], 0) >= 2) && (!maxC || a.centerDist <= maxC));
    return { withData, relevant, empty };
  }
  // Länder-/Zusatzwörter, die einen Städtenamen nur ergänzen („Rom, Italien“). Alles andere nach dem Komma („Paris, Texas“) ist ein anderer Ort.
  const COUNTRY_WORDS = new Set(['deutschland', 'germany', 'allemagne', 'osterreich', 'oesterreich', 'austria', 'autriche', 'schweiz', 'switzerland', 'suisse', 'frankreich', 'france',
    'spanien', 'spain', 'espana', 'espagne', 'italien', 'italy', 'italia', 'italie', 'portugal', 'niederlande', 'netherlands', 'holland', 'nederland', 'pays-bas', 'tschechien', 'czechia', 'czech republic',
    'ungarn', 'hungary', 'magyarorszag', 'eu', 'europa', 'europe']);
  // Schlüssel für den Index der Vorab-Städte: „Barcelona, Spanien“, „Wien (Österreich)“ und „ROM “ finden die Datei,
  // „Paris, Texas“ oder „Rome, Georgia“ dagegen nicht (sonst kämen die Daten der falschen Stadt).
  function cityKeys(s) {
    const n = C.normCity, full = String(s || '').replace(/\s+/g, ' ');
    const noParen = full.replace(/\(.*?\)/g, ' ').replace(/\s+/g, ' ').trim();
    const rest = [...(full.match(/\(.*?\)/g) || []).map(x => x.slice(1, -1)), ...noParen.split(',').slice(1)].map(x => n(x)).filter(Boolean);
    const out = [n(full)];
    if (rest.every(x => COUNTRY_WORDS.has(x))) out.push(n(full.split(',')[0]), n(noParen.split(',')[0]));
    return [...new Set(out)].filter(Boolean);
  }
  // Tippfehler („Barcelno“): nächster Name der Vorab-Städte, sonst null. Ein Buchstabendreher zählt als ein Fehler.
  // Erst ab 4 Zeichen, ab 8 sind zwei Fehler erlaubt.
  // Ortsnamen mit Sonderzeichen für die deutsche Seite (als \u-Folgen: Eigennamen, keine zu übersetzenden Texte)
  const SPELLING = { zurich: 'Z\u00fcrich', zuerich: 'Z\u00fcrich', brussel: 'Br\u00fcssel', bruessel: 'Br\u00fcssel', malaga: 'M\u00e1laga' };
  function editDistance(a, b) {
    let two, one = [...Array(b.length + 1).keys()];
    for (let i = 1; i <= a.length; i++) {
      const row = [i];
      for (let j = 1; j <= b.length; j++) {
        row[j] = Math.min(one[j] + 1, row[j - 1] + 1, one[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
        if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) row[j] = Math.min(row[j], two[j - 2] + 1);
      }
      two = one; one = row;
    }
    return one[b.length];
  }
  function suggestCity(input, names) {
    const q = C.normCity(String(input).split(',')[0]);
    if (q.length < 4 || names.includes(q)) return null;
    let best = null, dist = q.length < 8 ? 2 : 3;
    for (const n of names) { const d = editDistance(q, n); if (d < dist) { best = n; dist = d; } }
    return best && ((I.lang() !== 'en' && SPELLING[best]) || best.replace(/(^|[ -])(\p{L})/gu, (m, s, c) => s + c.toUpperCase()));
  }
  // Land (Kleinbuchstaben-ISO) der Vorab-Städte für die Airbnb-Domain
  const CITY_COUNTRY = { wien: 'at', vienna: 'at', barcelona: 'es', madrid: 'es', lissabon: 'pt', lisboa: 'pt', lisbon: 'pt', berlin: 'de', prag: 'cz', praha: 'cz', prague: 'cz', amsterdam: 'nl', paris: 'fr', budapest: 'hu', rom: 'it', roma: 'it', rome: 'it',
    antwerpen: 'be', antwerp: 'be', brussel: 'be', brussels: 'be', bruxelles: 'be', bologna: 'it', malaga: 'es', palma: 'es', salzburg: 'at', warschau: 'pl', warsaw: 'pl', warszawa: 'pl', zurich: 'ch', zuerich: 'ch' };
  function cityCountry(s) { return cityKeys(s).map(k => Object.hasOwn(CITY_COUNTRY, k) ? CITY_COUNTRY[k] : null).find(Boolean) || null; }
  // Vorab-Datei (web/data/*.json) → Zeilen und Stadtzentrum. Zentrum aus der Datei, sonst Mitte der Box (ungenau).
  function fromFile(d) {
    // Neueres Format als dieser Stand kennt: nicht raten (ohne v: altes Zeilenformat)
    if (d.v > C.FILE_VERSION) throw new Error('Datenversion ' + d.v + ' unbekannt');
    const rows = C.fileTags(d);
    const [s, w, n, e] = d.bbox, c = Array.isArray(d.center) ? { lat: +d.center[0], lon: +d.center[1] } : d.center || {};
    const ok = Number.isFinite(+c.lat) && Number.isFinite(+c.lon) && +c.lat >= s && +c.lat <= n && +c.lon >= w && +c.lon <= e;
    return { geo: { name: d.city, bbox: d.bbox, lat: ok ? +c.lat : (s + n) / 2, lon: ok ? +c.lon : (w + e) / 2 }, rows, at: d.t, meta: { src: d.source, lic: d.license, attr: d.attribution, n: rows.length, mappers: Number.isInteger(d.mappers) && d.mappers > 0 ? d.mappers : 0 } };
  }
  // Kleinstädte ohne Viertel in OpenStreetMap (R6-201): Rasterzellen um die Orte als Ersatz, benannt nach dem bekanntesten Ort.
  // Straßennamen liefert die Abfrage nicht. Dichteste Zellen zuerst, Mittelpunkte mindestens PSEUDO_GAP auseinander.
  // PSEUDO_MIN wie in eligibleAreas (10 Orte), sonst bliebe die Ergebnisliste leer.
  const PSEUDO_CELL = 600, PSEUDO_MIN = 10, PSEUDO_GAP = 450, PSEUDO_MAX = 40;
  function pseudoAreas(pois) {
    if (!pois.length) return [];
    const dy = PSEUDO_CELL / 111320, dx = dy / Math.cos(pois[0].lat * Math.PI / 180), cells = new Map();
    for (const p of pois) {
      const k = `${Math.floor(p.lat / dy)},${Math.floor(p.lon / dx)}`;
      (cells.get(k) || cells.set(k, []).get(k)).push(p);
    }
    const mean = (c, f) => c.reduce((x, p) => x + p[f], 0) / c.length;
    const rank = p => (p.tags && p.tags.wikidata ? 0 : 10) + ({ sights: 0, transit: 1, chill: 2 }[p.cat] ?? 3);
    const out = [], used = new Set();
    for (const c of [...cells.values()].filter(c => c.length >= PSEUDO_MIN).sort((a, b) => b.length - a.length)) {
      const at = { lat: mean(c, 'lat'), lon: mean(c, 'lon') };
      if (out.some(o => distM(o, at) < PSEUDO_GAP)) continue;
      const known = c.filter(p => p.name && !used.has(p.name)).sort((a, b) => rank(a) - rank(b) || distM(at, a) - distM(at, b))[0];
      if (!known) continue;
      used.add(known.name);
      out.push({ name: t('Rund um {name}', { name: known.name }), lat: at.lat, lon: at.lon, pseudo: true });
      if (out.length >= PSEUDO_MAX) break;
    }
    return out;
  }
  // Zeilen → Viertel (nur PLACE_TYPES mit Namen, Plätze zählen als Orte) und Orte je Kategorie (ohne Doppelte); Logik im Kern
  // R7-629: Kirchen (christlich, außer bells=no; das Tag selbst steht in OpenStreetMap nur selten)
  // R7-630: Startbahnen mit Richtung aus der Bahnnummer („09L/27R“ = 90°); ohne Nummer keine Aussage
  const RUNWAY_REF = /^\s*(0?[1-9]|[12]\d|3[0-6])[LRC]?(?!\d)/;
  const noiseSites = extras => (extras || []).flatMap(x => {
    if (x.kind === 'place_of_worship') return x.tags?.religion === 'christian' && x.tags.bells !== 'no' ? [{ lat: x.lat, lon: x.lon, kind: 'church' }] : [];
    const m = x.kind === 'runway' ? RUNWAY_REF.exec(x.tags?.ref || '') : null;
    return m ? [{ lat: x.lat, lon: x.lon, kind: 'runway', heading: +m[1] * 10 }] : [];
  });
  // Abstand zur Bahnmitte in Metern, wenn der Punkt in der Verlängerung liegt (bis 10 km, seitlich höchstens 1,2 km: die Nummer ist auf 10° gerundet), sonst null
  const FLIGHT_M = 10000, FLIGHT_SIDE = 1200;
  function underApproach(a, rw) {
    const ky = 111320, kx = ky * Math.cos(rw.lat * Math.PI / 180), h = rw.heading * Math.PI / 180;
    const x = (a.lon - rw.lon) * kx, y = (a.lat - rw.lat) * ky;
    const along = Math.abs(x * Math.sin(h) + y * Math.cos(h)), side = Math.abs(x * Math.cos(h) - y * Math.sin(h));
    return along <= FLIGHT_M && side <= FLIGHT_SIDE ? Math.round(Math.hypot(x, y)) : null;
  }
  // Mit centre: Hat der Ort keine eingetragenen Viertel, zuerst die Gegenden rund um bekannte Orte (pseudoAreas), sonst vergleicht der Viertel-Finder ein Raster (grid)
  function buildData(rows, centre) {
    const { areas, raw, extras } = C.splitRows(rows, categoriesOf);
    const pois = dedupePois(raw); // dieselben Orte als Punkt und Gebäude, Bahnhofseingänge: nur einmal zählen
    pois.sites = noiseSites(extras); // Orte, die nur Hinweise geben (Glocken): reisen mit den Orten zu scoreAreas
    const pseudo = areas.length < 2 ? pseudoAreas(pois) : [];
    const real = pseudo.length >= 2 ? pseudo : areas;
    const grid = !!centre && real.length < 2;
    return { areas: grid ? gridAreas(pois, centre) : real, grid, pois, extras, beaches: raw.filter(p => p.tags?.natural === 'beach') }; // Strände vor dem Zusammenfassen: sonst geht einer im Park daneben auf
  }
  const gridNote = grid => (grid ? ' ' + t('OpenStreetMap kennt hier keine Viertel: Wir vergleichen Felder von 1 × 1 km.') : '');
  const gap = (grid, r) => (grid ? 900 : Math.max(1200, r * 1.5)); // Abstand zwischen den gezeigten Vierteln; Rasterfelder liegen 1 km auseinander
  // Rückfall für Orte ohne eingetragene Viertel: Raster aus 1-km-Feldern um das Zentrum. Ein Feld braucht mindestens GRID_MIN Orte,
  // benannt wird es nach einer Sehenswürdigkeit, einem Park oder einer Haltestelle darin, sonst nach Himmelsrichtung und Entfernung.
  const GRID_M = 1000, GRID_MIN = 3, GRID_MAX = 60;
  function gridAreas(pois, centre) {
    const dLat = GRID_M / 111320, dLon = dLat / Math.cos(centre.lat * Math.PI / 180), cells = new Map();
    for (const p of pois) {
      const y = Math.round((p.lat - centre.lat) / dLat), x = Math.round((p.lon - centre.lon) / dLon), k = `${y},${x}`;
      (cells.get(k) || cells.set(k, { y, x, pois: [] }).get(k)).pois.push(p);
    }
    const rank = p => !p.name || !p.tags ? 0 : p.cat === 'sights' ? (p.tags.wikidata ? 4 : 3) : p.cat === 'chill' && p.tags.leisure === 'park' ? 2 : p.cat === 'transit' ? 1 : 0;
    const dirs = [t('Osten'), t('Nordosten'), t('Norden'), t('Nordwesten'), t('Westen'), t('Südwesten'), t('Süden'), t('Südosten')];
    const used = new Set();
    return [...cells.values()].filter(c => c.pois.length >= GRID_MIN).sort((a, b) => b.pois.length - a.pois.length).slice(0, GRID_MAX).map(c => {
      const km = Math.round(Math.hypot(c.x, c.y)), dir = c.x || c.y ? dirs[(Math.round(Math.atan2(c.y, c.x) / (Math.PI / 4)) + 8) % 8] : '';
      const where = dir ? t('{dir}, {n} km vom Zentrum', { dir, n: km }) : t('Ortsmitte');
      const top = c.pois.filter(rank).sort((a, b) => rank(b) - rank(a) || a.name.localeCompare(b.name))[0];
      let name = top ? t('Rund um {name}', { name: top.name.slice(0, 50) }) : where;
      if (used.has(name) && top) name = `${name} (${where})`;
      for (let i = 2, base = name; used.has(name); i++) name = `${base} ${i}`;
      used.add(name);
      return { name, lat: +(centre.lat + c.y * dLat).toFixed(5), lon: +(centre.lon + c.x * dLon).toFixed(5), grid: true };
    });
  }
  // Währungen fürs Budget: Zeichen wie im Plugin (PER_EUR in extension/rank.js, dieselben festen, groben Kurse je 1 €).
  // Die Kurse dienen nur den Schwellen der Warnungen; in der Airbnb-Suche gilt der eingegebene Betrag in der gewählten Währung.
  const CURRENCIES = { EUR: ['€', 1], CHF: ['CHF', 0.94], GBP: ['£', 0.86], USD: ['$', 1.1], DKK: ['DKK', 7.46], SEK: ['SEK', 11], NOK: ['NOK', 11.7], PLN: ['zł', 4.3], CZK: ['Kč', 24.5] };
  const curCode = c => (Object.hasOwn(CURRENCIES, c) ? c : 'EUR');
  // Budget aufteilen: gesamt, pro Nacht, pro Person (v in Euro, m = total | pp | night)
  function budgetSplit(v, m, n, g) {
    const total = m === 'pp' ? v * g : m === 'night' ? v * n : v;
    return { n, total, perNight: n ? total / n : 0, perPerson: g ? total / g : 0, perPersonNight: n && g ? total / n / g : 0 };
  }
  // Kurzbeschreibung der Typen aus den Gewichten (weicht so nie von der Wertung ab): [[Label, Text], …]
  function typeSummary() {
    return Object.values(PRESETS).map(v => {
      const pos = Object.entries(v.w).filter(([, x]) => x >= 0.5).map(([k]) => ll(k)).join(', '), neg = Object.entries(v.w).filter(([, x]) => x <= -0.3).map(([k]) => ll(k)).join(', ');
      return [t(v.label), neg ? t('wichtig {pos}; stört {neg}', { pos, neg }) : t('wichtig {pos}', { pos })];
    });
  }
  // Budget beim Umstellen des Modus umrechnen (gleiche Gesamtsumme, andere Bedeutung der Zahl)
  function convertBudget(v, from, to, nights, people) {
    const n = nights || 1, g = people || 1, total = from === 'pp' ? v * g : from === 'night' ? v * n : v;
    return Math.round(to === 'pp' ? total / g : to === 'night' ? total / n : total);
  }

  // ---- Teilen-Link: Zustand ↔ Text nach #t= (Base64url aus JSON, gepackt mit „z.“ davor; alles bleibt im Link) ----
  const MAX_LINK = 16384, MAX_JSON = 65536; // Text nach #t= (Zeichen) und entpackter Zustand (Bytes)
  // Format des Zustands im Link (Feld „ver“; „v“ sind schon die Stimmen). Nur erhöhen, wenn sich die Bedeutung vorhandener Felder ändert,
  // und dann die alte Fassung in fromShared weiter lesen. Neue Felder brauchen keine neue Nummer. Links ohne „ver“ sind Fassung 1.
  const LINK_VERSION = 1;
  const linkOk = (h, re) => typeof h === 'string' && h.length <= MAX_LINK && re.test(h); // vor dem Dekodieren (R6-212)
  const toB64 = bytes => { let s = ''; for (const c of bytes) s += String.fromCharCode(c); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); };
  const fromB64 = s => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
  const fromJson = bytes => JSON.parse(new TextDecoder().decode(bytes));
  const b64 = { enc: o => toB64(new TextEncoder().encode(JSON.stringify(o))), dec: s => fromJson(fromB64(s)) };
  // Bytes durch (De)CompressionStream; bricht ab, sobald das Ergebnis über max wächst
  async function pipe(stream, bytes, max) {
    const w = stream.writable.getWriter(), rd = stream.readable.getReader(), out = [];
    w.write(bytes).catch(() => {}); w.close().catch(() => {}); // Fehler meldet der Leser
    let n = 0;
    for (let c = await rd.read(); !c.done; c = await rd.read()) {
      n += c.value.length;
      if (n > max) { rd.cancel().catch(() => {}); throw new Error('zu groß'); }
      out.push(c.value);
    }
    const all = new Uint8Array(n); let at = 0;
    for (const c of out) { all.set(c, at); at += c.length; }
    return all;
  }
  // Text für den Link: gepackt, wenn der Browser das kann und es kürzer ist (R6-211)
  async function shareLink(st) {
    let out = shareEncode(st);
    if (typeof CompressionStream !== 'undefined') {
      const z = 'z.' + toB64(await pipe(new CompressionStream('deflate-raw'), fromB64(out), Infinity));
      if (z.length < out.length) out = z;
    }
    if (out.length <= MAX_LINK) return out;
    if (st.results) return shareLink({ ...st, results: undefined }); // zuerst das Ergebnis weglassen, das lässt sich neu rechnen
    return st.votes ? shareLink({ ...st, votes: undefined }) : out; // lieber ohne Stimmen als unlesbar
  }
  // Wie shareDecode, versteht auch gepackte Links
  async function shareRead(h) {
    if (typeof h === 'string') h = h.split('&')[0];
    if (typeof h !== 'string' || !h.startsWith('z.')) return shareDecode(h);
    if (!linkOk(h, /^z\.[A-Za-z0-9_-]+$/)) return null;
    try { return fromShared(fromJson(await pipe(new DecompressionStream('deflate-raw'), fromB64(h.slice(2)), MAX_JSON))); } catch { return null; }
  }
  // „Anna Berg“ → „A. B.“ (höchstens drei Teile; leer bleibt leer)
  const initialsOf = n => String(n || '').trim().split(/\s+/).filter(Boolean).slice(0, 3).map(w => [...w][0].toUpperCase() + '.').join(' ');
  // R6-297: feste Farbe je Platz in der Gruppe (CSS .pc0–.pc7), immer mit Initialen, also nicht nur über Farbe erkennbar
  const PERSON_COLORS = 8, personColor = j => 'pc' + j % PERSON_COLORS;
  const shortName = name => { const w = String(name || '').trim().split(/\s+/).filter(Boolean); return (w.length > 1 ? [...w[0]][0] + [...w[w.length - 1]][0] : [...(w[0] || '?')].slice(0, 2).join('')).toUpperCase(); };
  const personBadge = (person, j) => `<span class="pbadge ${personColor(j)}" aria-hidden="true">${AVATARS.includes(person.av) ? person.av : escapeHtml(shortName(person.name))}</span>`;
  function shareEncode(st) {
    const { c, i, o, b, bm, r, mc, mt, mf, so, k, y, pe, se, bd, bk, sb, fee, cur, m, mw, an } = st;
    return b64.enc({ ver: LINK_VERSION, c, i, o, b, bm, r, mc, mt, mf, so, k, y, pe: pe || undefined, se: se || undefined, bd, bk: bk || undefined, sb: sb || undefined, g: getMode() || undefined, fee: fee || undefined, cur: cur && cur !== 'EUR' ? cur : undefined, m, mw, an: an ? String(an).slice(0, 80) : undefined, f: Math.round(st.fairness * 100),
      p: st.people.map((p, i) => [st.anon ? t('Person {n}', { n: i + 1 }) : st.initials ? (initialsOf(p.name) || t('Person {n}', { n: i + 1 })) : p.name, p.type, p.custom ? Object.keys(CATEGORIES).map(k => Math.round(p.custom[k] * 10)) : 0, p.veto || 0, p.type2 || 0, ...(p.kind || p.flex || p.nights || p.pair ? [p.times || 0, p.must || 0, p.soft || 0, p.mix || 0, p.av || 0, p.bed ?? null, p.sea ? 1 : 0, { k: p.kind, f: p.flex, d: p.nights, p: p.pair ? 1 : undefined }] : p.sea ? [p.times || 0, p.must || 0, p.soft || 0, p.mix || 0, p.av || 0, p.bed ?? null, 1] : p.bed != null ? [p.times || 0, p.must || 0, p.soft || 0, p.mix || 0, p.av || 0, p.bed] : p.av ? [p.times || 0, p.must || 0, p.soft || 0, p.mix || 0, p.av] : p.must || p.soft || p.mix ? [p.times || 0, p.must || 0, p.soft || 0, p.mix || 0] : p.times ? [p.times] : [])]), w: st.wishes,
      v: !st.anon && !st.initials && st.votes && Object.keys(st.votes).length ? st.votes : undefined, // v: Stimmen der Gruppen-Abstimmung
      fv: st.favs && st.favs.length ? st.favs.slice(0, 20) : undefined, // fv: gemerkte Viertel, ohne Namen (R6-210)
      // t8: die besten 8 Viertel [Name, Breite, Länge, Gruppenwert, Werte je Person in der Reihenfolge von p] (IDEEN 682)
      t8: st.results && st.results.length ? st.results.slice(0, 8).map(a => [a.name, +a.lat.toFixed(4), +a.lon.toFixed(4), a.total, a.scores]) : undefined });
  }
  // Nie dem Link trauen: alles prüfen und begrenzen. null = kaputt.
  function shareDecode(h) {
    if (typeof h === 'string') h = h.split('&')[0]; // „&a=…“ ist der Anker auf ein Viertel
    if (!linkOk(h, /^[A-Za-z0-9_-]+$/)) return null;
    try { return fromShared(b64.dec(h)); } catch { return null; }
  }
  function fromShared(s) {
    try {
      const str = (v, n) => typeof v === 'string' ? C.cleanText(v).slice(0, n) : '';
      const day = v => /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : '';
      const shortVal = v => (typeof v === 'string' || typeof v === 'number') && String(v).length <= 8 ? String(v) : ''; // Auswahlwerte: kurz, nur Text/Zahl
      if (!s || (s.ver !== undefined && s.ver !== LINK_VERSION) || !Array.isArray(s.p) || !s.p.length || s.p.length > 30) return null; // neuere Fassung: nicht raten
      const keys = Object.keys(CATEGORIES); // ältere Links haben weniger Regler: fehlende bleiben weg (cleanWeights ergänzt)
      const people = s.p.filter(Array.isArray).map(([n, ty, c, v, t2, times, mu, soft, mix, av, bed, sea, x]) => cleanPerson({
        times, mix, av, bed: bed ?? undefined, sea: sea === 1, kind: x?.k, flex: x?.f, nights: x?.d, pair: x === 1 || x?.p ? 1 : undefined,
        name: str(n, 40) || t('Person'), type: ty, type2: t2 || undefined,
        custom: Array.isArray(c) ? Object.fromEntries(keys.slice(0, c.length).map((k, i) => [k, (+c[i] || 0) / 10])) : undefined,
        veto: v || undefined, must: mu, soft,
      })).filter(Boolean);
      if (!people.length) return null;
      const map = { m: Array.isArray(s.m) ? s.m.filter(k => typeof k === 'string' && Object.hasOwn(CATEGORIES, k)) : [], mw: /^(g|\d{1,2})$/.test(s.mw) ? s.mw : 'g' };
      const favs = Array.isArray(s.fv) ? s.fv.filter(k => typeof k === 'string' && VOTE_KEY.test(k)).slice(0, 20) : [];
      const pct = v => Math.max(0, Math.min(100, Math.round(+v) || 0));
      const results = (Array.isArray(s.t8) ? s.t8.slice(0, 8) : []).filter(x => Array.isArray(x) && str(x[0], 80) && Number.isFinite(x[1]) && Number.isFinite(x[2]) && Math.abs(x[1]) <= 85 && Math.abs(x[2]) <= 180)
        .map(([name, lat, lon, total, scores]) => ({ name: str(name, 80), lat, lon, total: pct(total), scores: Array.isArray(scores) ? scores.slice(0, people.length).map(pct) : [] }));
      return { people, map, favs, results, mode: cleanMode(s.g), votes: s.v ? root.StayMatch.cleanVotes(s.v) : {}, wishes: Array.isArray(s.w) ? s.w.filter(x => typeof x === 'string' && x.length <= 30).slice(0, 30) : null, fairness: s.f != null ? cleanFairness(+s.f / 100) : null,
        form: { c: str(s.c, 80), i: day(s.i), o: day(s.o), b: Math.max(0, Math.min(1e6, +s.b || 0)), bm: str(s.bm, 10), r: shortVal(s.r), mc: shortVal(s.mc), mt: shortVal(s.mt), mf: shortVal(s.mf), so: shortVal(s.so), an: str(s.an, 80), k: Math.max(0, Math.min(10, Math.floor(+s.k) || 0)), y: Math.max(0, Math.min(5, Math.floor(+s.y) || 0)), pe: Math.max(0, Math.min(5, Math.floor(+s.pe) || 0)), se: Math.max(0, Math.min(10, Math.floor(+s.se) || 0)), bd: s.bd === true || s.bd === 1, bk: s.bk === true, sb: s.sb === true, fee: s.fee === true, cur: curCode(s.cur) } };
    } catch { return null; }
  }

  // Anker auf ein Viertel im Teilen-Link (R6-274): „Gràcia“ → „gracia“, „la Vila de Gràcia“ → „vila-de-gracia“ bzw. „gracia“
  const areaSlug = name => C.norm(name).replace(/ /g, '-');
  const hashAnchor = hash => { const m = /[#&]a=([^&]*)/.exec(String(hash)); if (!m) return ''; try { return areaSlug(decodeURIComponent(m[1])).slice(0, 80); } catch { return ''; } };

  // Ortsname in der Sprache der Seite (R6-283): „Staroměstské náměstí“ → „Altstädter Ring“. Ohne Übersetzung der Name vor Ort.
  const placeName = p => { const tg = p.tags || {}; return (I.lang() === 'en' ? tg['name:en'] : tg['name:de'] || tg['name:en']) || p.name; };

  // Übersetzung eines Viertelnamens in der Seitensprache, nur wenn sie etwas anderes sagt (R8-D17)
  const areaAlt = a => { const x = I.lang() === 'en' ? a.en : a.de || a.en; return x && C.norm(x) !== C.norm(a.name) ? x : ''; };

  // ---- Overpass: CSV statt JSON (ca. 6x kleiner). Abfrage und Spalten aus dem Kern (gleich wie beim Vorladen der Städte). ----
  // Fair zu den freiwilligen Servern: erst einer, der nächste erst nach `stagger` ms ohne Antwort oder bei Fehler.
  // Fehlerklassen (dc-task:3743469170): wer wirft, nennt die Klasse; die Anzeige liest `kind`, nicht den Text.
  // network = kein Kontakt (fetch lehnt mit TypeError ab), server = Dienst antwortet falsch oder zu langsam, empty = nichts gefunden
  const failure = (kind, message, extra) => Object.assign(new Error(message), { kind }, extra);
  const errorKind = e => e && e.kind ? e.kind : e && e.name === 'AbortError' ? 'abort' : 'server';
  // Sekunden bis zum nächsten freien Platz laut /api/status: 0 = sofort, null = unbekannt
  function parseOverpassStatus(text) {
    if (/\b[1-9]\d* slots? available now/.test(text)) return 0;
    const waits = [...String(text).matchAll(/Slot available after: [^,\n]+, in (\d+) seconds?/g)].map(m => +m[1]);
    return waits.length ? Math.min(...waits) : null;
  }
  // Nur der erste Server wird gefragt (ihn trifft die Abfrage zuerst). Jeder Fehler heißt „unbekannt“, die Abfrage läuft unabhängig davon.
  async function overpassWait(outer, { f = (...a) => fetch(...a), timeout = 5000 } = {}) {
    const ctrl = new AbortController(), stop = () => ctrl.abort(), timer = setTimeout(stop, timeout);
    if (outer) outer.addEventListener('abort', stop, { once: true });
    try {
      const r = await f(C.OVERPASS_SERVERS[0].replace(/interpreter$/, 'status'), { signal: ctrl.signal });
      return r.ok ? parseOverpassStatus(await r.text()) : null;
    } catch { return null; }
    finally { clearTimeout(timer); if (outer) outer.removeEventListener('abort', stop); }
  }
  // Stadt-Cache: Schlüssel je OSM-Objekt, sonst Bounding-Box. Ein Eintrag gilt nur für fast dieselbe Fläche (unter ca. 500 m Abweichung).
  const placeKey = (res, bbox) => res.osm_type && res.osm_id ? `${res.osm_type}/${res.osm_id}` : bbox.map(x => x.toFixed(3)).join(',');
  const sameArea = (c, bbox) => c && (c.b || []).every((x, i) => Math.abs(x - bbox[i]) < 0.005) ? c : null;
  async function overpassFetch(bbox, outer, onTry, { f = (...a) => fetch(...a), stagger = 20000, total = 130000, onBytes, proxy } = {}) { // jeder Server hat ca. 90 s
    const q = C.overpassQuery(bbox);
    const ctrl = new AbortController();
    const timeout = setTimeout(() => ctrl.abort(), total);
    const stop = () => ctrl.abort();
    if (outer) outer.addEventListener('abort', stop, { once: true });
    let next = Promise.resolve();
    // Eigener Cache (web/api/overpass.js) zuerst; die öffentlichen Server erst bei seinem Fehler oder nach längerem Warten
    const own = proxy ? 1 : 0;
    const urls = proxy ? [`${proxy}?bbox=${bbox.map(x => x.toFixed(4)).join(',')}`, ...C.OVERPASS_SERVERS] : C.OVERPASS_SERVERS;
    const tries = urls.map((url, i) => {
      const prev = next;
      let release;
      next = new Promise(r => { release = r; });
      return (async () => {
        if (i) { await Promise.race([prev, new Promise(r => setTimeout(r, stagger * (i + own)))]); if (ctrl.signal.aborted) throw new Error('abgebrochen'); if (onTry && i > own) onTry(i - own); }
        try {
          const r = await f(url, i < own ? { signal: ctrl.signal } : { method: 'POST', body: 'data=' + encodeURIComponent(q), signal: ctrl.signal });
          let text = '';
          if (onBytes && r.ok && r.body && r.body.getReader) { // mitzählen statt blind warten
            const rd = r.body.getReader(), td = new TextDecoder(); let n = 0;
            for (let c; !(c = await rd.read()).done;) { n += c.value.length; text += td.decode(c.value, { stream: true }); onBytes(n); }
            text += td.decode();
          } else text = await r.text();
          if (!r.ok || !text.startsWith('@lat')) throw new Error(`${i < own ? proxy : new URL(url).host}: ${r.status}`);
          return text;
        } catch (e) { release(); throw e; }
      })();
    });
    try {
      const text = await Promise.any(tries);
      return C.rowsToTags(C.FIELDS, C.parseOverpassCsv(text).rows); // ohne CSV-Anführungszeichen
    } catch (e) {
      if (outer && outer.aborted) throw new DOMException('Abgebrochen', 'AbortError');
      const errors = (e.errors || []).slice(own); // die Meldung richtet sich nach den öffentlichen Servern, nicht nach dem Cache
      const codes = errors.map(x => String(x.message).split(': ').pop());
      if (errors.length && errors.every(x => x instanceof TypeError)) throw failure('network', 'network');
      const busy = codes.some(c => c === '429' || c === '504' || c === '503'), bad = codes.find(c => /^4\d\d$/.test(c) && c !== '429');
      throw failure('server', busy ? t('Die kostenlosen OpenStreetMap-Server sind gerade überlastet (Fehler 429/504). Das passiert zu Stoßzeiten. Meist klappt es nach 1–2 Minuten.')
        : bad ? t('Die OpenStreetMap-Server haben die Abfrage abgelehnt (Fehler {code}). Bitte später nochmal versuchen oder eine andere Stadt wählen.', { code: bad })
        : t('Die OpenStreetMap-Server haben nicht rechtzeitig geantwortet (Zeitüberschreitung nach ca. 2 Minuten). Bitte nochmal versuchen. Große Städte brauchen länger.'), busy ? { busy: true } : undefined);
    } finally {
      clearTimeout(timeout); ctrl.abort();
      if (outer) outer.removeEventListener('abort', stop); // sonst hängt der Listener nach Erfolg weiter am Signal
    }
  }
  // Brücke zum Plugin: alle bewerteten Viertel + Gruppe (mit type2, custom, veto: Plugin bewertet dieselbe Person wie die App)
  // Abgelaufen: Abreisetag (checkout, JJJJ-MM-TT) liegt vor heute. Ohne Datum: nach 30 Tagen seit dem Speichern.
  function tripExpired(tr, now = new Date()) {
    if (!tr || typeof tr !== 'object') return true;
    const ymdLocal = d => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
    if (/^\d{4}-\d{2}-\d{2}$/.test(tr.checkout || '')) return tr.checkout < ymdLocal(now);
    return !(+tr.savedAt > 0) || now.getTime() - tr.savedAt > 30 * 864e5;
  }
  // Orte fürs Plugin (Unterkunftsseite), gesucht rund um die besten Viertel: Partymeile = Bar mit den meisten Bars im Umkreis
  // von 200 m (mindestens STRIP_MIN); je Person die wichtigste Kategorie und deren Orte, auf ein Raster ausgedünnt.
  const PLACES_M = 1200, PLACES_AREAS = 12, STRIP_M = 200, STRIP_MIN = 8;
  const at = p => [+p.lat.toFixed(5), +p.lon.toFixed(5)];
  function partyStrip(pois) {
    const size = 0.0025, cells = new Map(), key = (y, x) => y + ',' + x; // Zellen größer als STRIP_M, darum reichen die Nachbarn
    for (const p of pois) { const k = key(Math.floor(p.lat / size), Math.floor(p.lon / (size * 2))); (cells.get(k) || cells.set(k, []).get(k)).push(p); }
    let best = null, most = STRIP_MIN - 1;
    for (const p of pois) {
      const y = Math.floor(p.lat / size), x = Math.floor(p.lon / (size * 2));
      let n = 0;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) for (const o of cells.get(key(y + dy, x + dx)) || []) if (distM(p, o) <= STRIP_M) n++;
      if (n > most) { most = n; best = p; }
    }
    return best;
  }
  const PLACES_MAX = 900;
  // je Rasterfeld ein Ort (benannte zuerst); zu viele: gröberes Raster. Sehenswürdigkeiten nur benannt, bekannte (wikidata) bevorzugt.
  function placePoints(pois, cat) {
    let list = pois.filter(p => p.cat === cat && (cat !== 'sights' || p.name));
    if (cat === 'sights') { const famous = list.filter(p => p.tags && p.tags.wikidata); if (famous.length >= 5) list = famous; }
    list.sort((a, b) => !!b.name - !!a.name);
    for (let cell = 100; ; cell *= 1.5) {
      const d = cell / 111320, seen = new Map();
      for (const p of list) { const k = Math.floor(p.lat / d) + ',' + Math.floor(p.lon / (d * 1.5)); if (!seen.has(k)) seen.set(k, p); }
      if (seen.size <= PLACES_MAX) return [...seen.values()].map(p => p.name ? [...at(p), p.name.slice(0, 40)] : at(p));
    }
  }
  const topWish = p => { const [k, v] = Object.entries(weightsOf(p)).filter(([k]) => CATEGORIES[k]).sort((a, b) => b[1] - a[1])[0] || []; return v > 0 ? k : null; };
  // Eigene Wunschorte (importiert oder per Name hinzugefügt): die zuletzt hinzugefügten OWN_MAX
  const OWN_MAX = 10;
  function placesOf({ areas, pois, ppl, own }) {
    const mine = (own || []).filter(p => p && Number.isFinite(p.lat) && Number.isFinite(p.lon)).slice(-OWN_MAX).map(p => [...at(p), String(p.name || '').slice(0, 60)]);
    if (!pois || !pois.length || !areas.length) return mine.length ? { own: mine } : undefined;
    const top = [...areas].sort((a, b) => b.group.total - a.group.total).slice(0, PLACES_AREAS);
    const near = pois.filter(p => top.some(a => Math.abs(a.lat - p.lat) < 0.02 && distM(a, p) <= PLACES_M));
    const strip = partyStrip(near.filter(p => p.cat === 'party'));
    const wants = ppl.map(topWish);
    const cats = Object.fromEntries([...new Set(wants.filter(Boolean))].map(c => [c, placePoints(near, c)]).filter(([, l]) => l.length));
    return { radius: PLACES_M, around: top.map(at), wants, cats, ...(strip ? { strip: at(strip) } : {}), ...(mine.length ? { own: mine } : {}) };
  }
  // Highlights eines Viertels fürs Plugin: je bis zu 2 benannte Bars, Parks/Strände und Sehenswürdigkeiten um das Zentrum,
  // Bekanntes (wikidata) zuerst. Das Plugin zeigt je Unterkunft die Entfernung zum jeweils näheren.
  const SPOTS = { party: () => true, chill: p => !!p.tags && (p.tags.leisure === 'park' || p.tags.leisure === 'garden' || p.tags.natural === 'beach'), sights: () => true };
  function tripSpots(a, pois, radius = RADIUS.area) {
    const reach = radius * 1.875, near = []; // wie die Reichweite der Sehenswürdigkeiten in der Wertung
    for (const p of pois) {
      if (!p.name || !SPOTS[p.cat] || !SPOTS[p.cat](p) || Math.abs(p.lat - a.lat) > reach / 111000) continue;
      const d = distM(a, p);
      if (d <= (p.cat === 'sights' ? reach : radius)) near.push({ p, d, known: p.tags && p.tags.wikidata ? 1 : 0 });
    }
    near.sort((x, y) => y.known - x.known || x.d - y.d);
    return Object.keys(SPOTS).flatMap(k => [...new Map(near.filter(x => x.p.cat === k).map(x => [x.p.name, x.p])).values()].slice(0, 2)
      .map(p => ({ k, name: p.name.slice(0, 60), lat: +p.lat.toFixed(5), lon: +p.lon.toFixed(5) })));
  }
  // R7-550: Stationen und Strände als [lat, lon] fürs Plugin (es prüft damit Lageangaben im Titel). Je Rasterfeld
  // (~100 m) ein Punkt; sind es zu viele, fehlt die Liste ganz, denn eine gekürzte ergäbe falsche „weit weg“-Hinweise.
  function tripPoints(pois, match, max) {
    const cells = new Map();
    for (const p of pois || []) if (match(p)) cells.set(`${p.lat.toFixed(3)},${p.lon.toFixed(3)}`, [+p.lat.toFixed(4), +p.lon.toFixed(4)]);
    return cells.size && cells.size <= max ? [...cells.values()] : undefined;
  }
  function tripOf({ city, checkin, checkout, nights, budget, currency, ppl, wishes, areas, pois = [], beaches, bbox, r = RADIUS.area, own, arrival }) {
    const places = placesOf({ areas, pois, ppl, own });
    // Das Plugin zählt die Einträge als Gäste: ein Paar steht dort zweimal (mit denselben Werten)
    const per = list => list.flatMap((x, i) => (ppl[i] && ppl[i].pair ? [x, x] : [x]));
    return { savedAt: Date.now(), city, checkin, checkout, arrival: arrival || undefined, nights, budget, currency: CURRENCIES[curCode(currency)][0], people: per(ppl.map(p => cleanPerson(p))), wishes,
      stations: tripPoints(pois, p => p.cat === 'transit', 4000), beaches: tripPoints(beaches || pois, p => p.tags?.natural === 'beach', 500), bbox, ...(places ? { places } : {}),
      areas: areas.map(a => {
        // R8-A9: die erste Sehenswürdigkeit aus „In der Nähe“ geht ans Plugin (bridge.js begrenzt Länge und Werte)
        const j = weakest(ppl, a.group.scores), top = highlightGroups(a, pois, ['sights'], r)[0]?.[1][0];
        return { name: a.name, lat: +a.lat.toFixed(5), lon: +a.lon.toFixed(5), total: a.group.total, min: a.group.min, scores: per(a.group.scores.map(x => Math.round(x))).slice(0, 30), minName: (ppl[j] && ppl[j].name) || null, ...(top && { poi: top.name, poiM: Math.round(distM(a, top)) }), ...(pois.length ? { spots: tripSpots(a, pois, r) } : {}) };
      }) };
  }

  // Stärken eines Viertels (R6-313): die größten positiven Beiträge aus breakdown, über alle Personen summiert.
  // Genannt wird nur, was wirklich gut ist: Anzahl mindestens im Stadtschnitt, Bahn höchstens 400 m.
  function strengths(a, ppl, stats, max = 3) {
    const sum = new Map();
    for (const p of ppl) for (const x of breakdown(a.norm, p.w || weightsOf(p))) if (x.pts > 0 && x.key !== 'anchor') sum.set(x.key, (sum.get(x.key) || 0) + x.pts * share(p));
    const good = k => k === 'transit' && a.nearest && a.nearest.transit != null ? a.nearest.transit <= 400 : a.counts[k] > 0 && a.counts[k] >= (((stats && (stats.exact || stats)) || {})[k] || 0);
    return [...sum].sort((x, y) => y[1] - x[1]).map(([k]) => k).filter(good).slice(0, max);
  }

  // ---- Ergebnis-Karte (HTML aus Vorlagen; jeder Text aus Daten geht durch escapeHtml) ----
  function escapeHtml(s) { return String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }
  // [Symbol, Kurzname] aus CATEGORIES; Text je Aufruf übersetzt (Getter), damit die Sprache zur Laufzeit gilt
  const LABELS = Object.fromEntries(Object.entries(CATEGORIES).map(([k, c]) => [k, Object.defineProperty([c.icon || '📍'], 1, { get: () => c.short ? t(c.short) : cl(k), enumerable: true })]));
  const CORE_CATS = ['party', 'chill', 'sights', 'food', 'transit'], TIERS = ['', '€', '€€', '€€€'];
  const ico = e => `<span aria-hidden="true">${e}</span>`; // Emoji nicht vorlesen
  const dec = (v, d = 1) => v.toLocaleString(I.locale(), { minimumFractionDigits: d, maximumFractionDigits: d });
  // Wert, nach dem gerade sortiert wird (für „fast gleichauf“); null = Sortierung ohne Wert
  const mu = h => `<div class="muted">${h}</div>`;
  const sortValue = (a, mode) => mode === 'fair' ? a.group.total : mode === 'avg' ? a.group.avg : /^p:\d+$/.test(mode) ? a.group.scores[+mode.slice(2)] : null;
  // Highlights nach Kategorie (IDEEN 105): je Kategorie höchstens 3 Namen, Bekanntes zuerst, mit Links zu OSM und Google Maps
  const HL_PER_CAT = 3, grpCache = new WeakMap(); // alle Orte nur einmal je Viertel, Umkreis und Kategorien durchsuchen (R6-254)
  function highlightGroups(a, pois, cats, r) {
    const key = `${r} ${cats}`, c = grpCache.get(a);
    if (c && c.pois === pois && c.key === key) return c.groups;
    const by = new Map(cats.map(k => [k, []]));
    for (const p of pois) if (p.name && by.has(p.cat) && distM(a, p) < r) by.get(p.cat).push(p);
    const groups = [...by].map(([cat, list]) => {
      // Cafés zählen als Chill, sind aber selten das Ziel: ohne Wikidata stehen sie hinter Parks und Stränden
      list.sort((x, y) => (y.tags.wikidata ? 1 : 0) - (x.tags.wikidata ? 1 : 0) || isCafe(x) - isCafe(y) || distM(a, x) - distM(a, y));
      const seen = new Set();
      return [cat, list.filter(p => !seen.has(p.name) && !!seen.add(p.name)).slice(0, HL_PER_CAT)];
    }).filter(([, list]) => list.length).sort(([x], [y]) => (y === 'sights') - (x === 'sights')); // Sehenswürdigkeiten zuerst
    grpCache.set(a, { pois, key, groups });
    return groups;
  }
  // R6-248: auf dem Handy zusätzlich die gewohnte Karten-App (Android: geo:, iPhone/iPad: Apple Karten; iPadOS gibt sich als Mac aus)
  function mapsApp(a, nav = root.navigator) {
    const ua = (nav && nav.userAgent) || '', ll = `${a.lat.toFixed(5)},${a.lon.toFixed(5)}`;
    const q = encodeURIComponent(a.name).replace(/[()']/g, c => `%${c.charCodeAt(0).toString(16)}`);
    if (/Android/.test(ua)) return `geo:${ll}?q=${ll}(${q})`;
    return /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && nav.maxTouchPoints > 1) ? `https://maps.apple.com/?ll=${ll}&amp;q=${q}` : '';
  }
  function highlightHtml(groups) {
    if (!groups.length) return '';
    const link = (href, txt, label) => `<a class="sub2" href="${href}" target="_blank" rel="noopener" aria-label="${label}">${txt}</a>`;
    return mu(t('In der Nähe:')) + `<ul class="hl muted">${groups.map(([cat, list]) => `<li>${ico(LABELS[cat][0])} <b>${cl(cat)}:</b> ${list.map(p => {
      const name = escapeHtml(placeName(p)), ll = `${+p.lat},${+p.lon}`;
      return `${link(`https://www.openstreetmap.org/?mlat=${+p.lat}&mlon=${+p.lon}#map=18/${+p.lat}/${+p.lon}`, name, t('{name} in OpenStreetMap (neuer Tab)', { name }))} ${link(`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(ll)}`, 'Maps ↗', t('{name} in Google Maps (neuer Tab)', { name }))}`;
    }).join(' · ')}</li>`).join('')}</ul>`;
  }
  // IDEEN 836: Kurzanleitung bei „wenig Daten“, damit Ortskundige Bars und Parks selbst in OSM eintragen können
  function osmHowHtml(a) {
    const sum = t('So trägst du Bars oder Parks in OpenStreetMap ein'), open = t('Diese Stelle im OSM-Editor öffnen'), newTab = t('(neuer Tab)');
    const steps = [t('Auf openstreetmap.org kostenlos ein Konto anlegen und anmelden.'), t('Den Editor an dieser Stelle öffnen. Für eine Bar einen Punkt setzen, für einen Park eine Fläche zeichnen.'),
      t('Die Art wählen (Bar, Park) und den Namen eintragen. Nur, was du selbst kennst: nichts aus anderen Karten abschreiben.'), t('Speichern und kurz beschreiben, was du ergänzt hast. StayMatch zeigt es nach dem nächsten Datenabruf.')];
    const url = `https://www.openstreetmap.org/edit?editor=id#map=18/${(+a.lat).toFixed(5)}/${(+a.lon).toFixed(5)}`;
    return `<details class="osmhow"><summary>${sum}</summary><ol class="muted">${steps.map(x => `<li>${x}</li>`).join('')}</ol><a class="sub2" href="${url}" target="_blank" rel="noopener">${open} ↗<span class="sr"> ${newTab}</span></a></details>`;
  }
  // R6-319: norm ist bis zum Stadt-Spitzenwert die Wurzel des Anteils (× 0,9). Balken und Netz zeigen den Anteil selbst: halb lang = halb so viel.
  // Die Bahn zählt nach Weg zur Station und ist schon linear.
  const shownShare = (norm, k) => { const v = Math.max(0, Math.min(1, norm[k] || 0)); return k === 'transit' ? v : v >= 0.9 ? 1 : (v / 0.9) ** 2; };
  // R6-321: Bahn, Zentrum und Preislage für die Vergleichstabelle. ✓ für den kürzesten Weg (nie für alle); die Preislage ist weder gut noch schlecht.
  function compareFacts(areas) {
    const near = vals => { const known = vals.filter(v => v != null), best = Math.min(...known), wins = vals.map(v => v === best); return wins.every(Boolean) ? vals.map(() => false) : wins; };
    const tr = areas.map(a => a.nearest && a.nearest.transit), ce = areas.map(a => a.centerDist);
    return [
      { label: t('Abstand zur Bahn'), cells: tr.map(v => v == null ? '–' : t('{m} m', { m: v })), wins: near(tr) },
      { label: t('Abstand zum Zentrum'), cells: ce.map(v => t('{km} km', { km: dec(v / 1000) })), wins: near(ce) },
      { label: t('Preislage (Schätzung)'), cells: areas.map(a => TIERS[a.tier]), wins: areas.map(() => false) },
    ];
  }
  // Netzdiagramm der fünf Grundkategorien (0 = Mitte, 100 % = außen). Zahlen stehen als Text dabei, das Bild ist für Screenreader ein Satz.
  function radarHtml(a) {
    const n = CORE_CATS.length, pt = (i, v) => { const w = 2 * Math.PI * i / n - Math.PI / 2; return `${(130 + 62 * v * Math.cos(w)).toFixed(1)} ${(88 + 62 * v * Math.sin(w)).toFixed(1)}`; };
    const ring = v => `M${CORE_CATS.map((k, i) => pt(i, typeof v === 'function' ? v(k) : v)).join('L')}Z`;
    const val = k => a.norm.noData === k ? 0 : shownShare(a.norm, k);
    const txt = k => a.norm.noData === k ? '–' : t('{n} %', { n: Math.round(val(k) * 100) });
    const labels = CORE_CATS.map((k, i) => {
      const [x, y] = pt(i, 1.2).split(' '), anchor = x > 140 ? 'start' : x < 120 ? 'end' : 'middle';
      return `<text x="${x}" y="${(+y + 3).toFixed(1)}" text-anchor="${anchor}">${cl(k)} ${txt(k)}</text>`;
    }).join('');
    const aria = escapeHtml(t('Profil des Viertels: {list}', { list: CORE_CATS.map(k => `${cl(k)} ${txt(k)}`).join(', ') }));
    return `<svg class="radar" viewbox="0 0 260 172" role="img" aria-label="${aria}"><path class="grid" d="${[0.5, 1].map(ring).join('')}${CORE_CATS.map((k, i) => `M130 88L${pt(i, 1)}`).join('')}"></path><path class="area" d="${ring(val)}"></path>${labels}</svg>`;
  }
  // R4-920: „In der Nähe“ nur, was jemand in der Gruppe sucht. Essen mögen fast alle etwas; Restaurants zeigen wir erst bei klarem Wunsch.
  const HL_FOOD = 0.7;
  function highlightCats(relevant, usedCats, ppl) {
    const wants = (k, min) => ppl.some(p => (p.w[k] || 0) >= min);
    const base = relevant.length ? relevant : usedCats.filter(k => k !== 'transit' && k !== 'food' && k !== 'car' && ppl.some(p => p.w[k] > 0));
    const extra = [['food', HL_FOOD], ['clubs', 0.3]].filter(([k, min]) => usedCats.includes(k) && !base.includes(k) && wants(k, min)).map(([k]) => k);
    return [...base, ...extra];
  }
  // v: Ansicht (ranked, pois, ppl, r, pool, stats, medCentre, awards, minDist, relevant, byTotal); o: { url, key, fav, cmp, sortMode }
  const typeIcon = p => root.StayMatch.isQuiet(p) ? '🤫' : p.custom ? '⚙️' : PRESETS[p.type]?.label.split(' ')[0] || '';
  const byScore = (a, ppl) => ppl.map((p, j) => ({ p, j, s: a.group.scores[j] })).sort((x, y) => x.s - y.s);
  function cardHtml(a, i, v, o) {
    const { ranked, pois, ppl, r, pool, stats, medCentre, awards, minDist, relevant } = v, solo = ppl.length === 1;
    const best = v.byTotal[0] ? v.byTotal[0].group.total : 0;
    const usedCats = Object.keys(CATEGORIES).filter(k => !skipped(a.norm, k) && ppl.some(p => p.w[k]));
    const hlCats = highlightCats(relevant, usedCats, ppl);
    const groups = highlightGroups(a, pois, hlCats, r);
    // Chips nicht nur über Farbe: Symbol dazu. Anklicken zeigt, woraus der Wert besteht. Allein: Aufschlüsselung direkt.
    // IDEEN 672: unzufriedenste Person zuerst (wie die Gründe darunter), davor das Typ-Emoji. data-p bleibt die Stelle in der Gruppe.
    const chips = solo ? '' : byScore(a, ppl).map(({ p, j, s }) => `<button type="button" class="chip btn2 ${s < 40 ? 'low' : s >= 70 ? 'high' : ''}" data-i="${i}" data-p="${j}" aria-expanded="false" aria-controls="bd-${i}">${personBadge(p, j)}<span aria-hidden="true">${typeIcon(p)} </span>${s < 40 ? '⚠ ' : s >= 70 ? '✓ ' : ''}${escapeHtml(p.name)}: ${s}</button>`).join('');
    const abnbT = t('Unterkünfte hier auf Airbnb ansehen: {name} (neuer Tab)', { name: escapeHtml(a.name) }), chipsT = t('Zufriedenheit je Person. Anklicken zeigt die Zusammensetzung.');
    // Spannweite (R6-260): wie ungleich sich das Viertel verteilt, auch bei gleichem Gesamtwert
    const spread = solo ? '' : mu(t('Zufriedenheit in der Gruppe: {min}–{max}', { min: a.group.min, max: Math.max(...a.group.scores) }));
    const parts = solo ? breakdown(a.norm, ppl[0].w, a.group.total, ppl[0]) : [];
    const solobd = solo && parts.length ? mu(t('So setzt sich der Wert zusammen: {parts}', { parts: parts.map(x => `${escapeHtml(x.label)} <b class="${x.pts > 0 ? 'pos' : 'neg'}">${x.pts > 0 ? '+' : ''}${x.pts}</b>`).join(' · ') })) : '';
    const c = a.counts, tr = a.nearest && a.nearest.transit;
    const mi = m => I.lang() === 'en' && !I.miles() && m > 80 ? ` (${dec(m / 1609.344)} mi)` : ''; // R6-227: auf /en/app zusätzlich Meilen
    const pros = strengths(a, ppl, stats).map(kk => kk === 'transit' && tr != null ? t('Bahn {d}{mi}', { d: I.dist(tr), mi: mi(tr) })
      : `${c[kk]} ${LABELS[kk][1]}${stats[kk] ? ` ${t('(Ø {n})', { n: stats[kk] })}` : ''}`).join(', ');
    // Alle Personen unter 60 erklären, nicht nur die schwächste
    const whys = ppl.map((p, j) => ({ p, j, s: a.group.scores[j] })).filter(x => x.s < 60).sort((x, y) => x.s - y.s).slice(0, 3).map(({ p, j, s }) => {
      const weak = weakness(a.norm, a.counts, p.w);
      const wt = !weak ? '' : weak.kind === 'missing' ? t('vermisst hier: {label} (nur {count} im Umkreis)', weak) : t('stört: viel {label} ({count} im Umkreis)', weak);
      return weak ? mu(`${ico('⚠️')} ${solo ? '' : personBadge(p, j)}${escapeHtml(p.name)} (${s}) ${wt}`) : '';
    }).join('');
    const softs = ppl.map((p, j) => { const hit = softHits(a.norm, p); if (!hit.length) return '';
      const txt = t('{name} möchte lieber nicht: {list}. −{n} Punkte.', { name: p.name, list: hit.map(ll).join(', '), n: softPenalty(a.norm, p) });
      return mu(`${solo ? '' : personBadge(p, j)}${escapeHtml(txt)}`); }).join('');
    const isThin = thinData(c, thinMin(r)), thin = isThin ? mu(ico('ℹ️') + ' ' + t('Wenig Daten in OpenStreetMap für dieses Viertel ({n} Orte im Umkreis). Die Wertung ist hier unsicher.', { n: Object.values(c).reduce((x, y) => x + y, 0) })) + osmHowHtml(a) : '';
    const k = escapeHtml(o.key), name = escapeHtml(a.name);
    const tip = !o.lux && i > 0 && isSecretTip(a, best, medCentre); // R6-317: „Geheimtipp“ widerspricht dem Luxus-Wunsch
    const fit = o.lux ? budgetFit(a.tier, o.lux.room) : null;
    const fitT = !fit ? '' : fit.fits ? t('Budget passt zur Lage') : t('Budget knapp für diese Lage');
    const fitBadge = fit ? `<span class="badge ${fit.fits ? 'tip' : 'thin'}">${fitT}</span>` : '';
    const thinT = t('Daten dünn');
    // Ampel „Daten dünn“ (R5-63): das Zeichen steht im Text, nicht nur in der Farbe
    // „Alle ≥ 60“ (I-651): niemand in der Gruppe liegt darunter. Allein sagt die Zahl schon alles.
    const happy = !solo && a.group.min >= 60 ? `<span class="badge">✓ ${t('Alle ≥ 60')}</span>` : '';
    const badges = [happy, ...awards[i].map(t => `<span class="badge">${escapeHtml(t)}</span>`), tip ? `<span class="badge tip">${t('Geheimtipp')}</span>` : '', fitBadge, isThin ? `<span class="badge thin">${ico('ℹ️')} ${thinT}</span>` : ''].join('');
    const dn = Math.abs(a.delta), dsr = d => d > 0 ? (dn === 1 ? t('{n} Platz besser als vorher', { n: dn }) : t('{n} Plätze besser als vorher', { n: dn })) : (dn === 1 ? t('{n} Platz schlechter als vorher', { n: dn }) : t('{n} Plätze schlechter als vorher', { n: dn }));
    const delta = a.delta ? `<span class="delta ${a.delta > 0 ? 'up' : 'down'}"><span aria-hidden="true">${a.delta > 0 ? '▲' : '▼'}${Math.abs(a.delta)}</span><span class="sr">${dsr(a.delta)}</span></span>` : '';
    const next = ranked[i + 1], sv = sortValue(a, o.sortMode);
    const tie = sv != null && next && sv - sortValue(next, o.sortMode) <= 1 ? mu(t('≈ Fast gleichauf mit Platz {n} ({name}). Der Unterschied ist kleiner als die Genauigkeit der Daten.', { n: i + 2, name: escapeHtml(next.name) })) : '';
    const pc = kk => Math.round(shownShare(a.norm, kk) * 100), barsT = t('Balken und Netz: Anteil am Spitzenwert der Stadt (100 % = Spitzenviertel). Bahn: Nähe zur Station.');
    const mini = usedCats.map(kk => `<div><span>${LABELS[kk][1]}<span class="sr">: ${t('{n} %', { n: pc(kk) })}</span></span><span class="bar" aria-hidden="true"><i data-w="${pc(kk)}"></i></span></div>`).join('');
    // Ruhe-Balken (Schätzung aus Bars/Clubs und Zentrumsnähe): nur für Chill-Typen, „Ruhig“ und bei Sortierung nach Ruhe
    const calm = o.sortMode === 'quiet' || ppl.some(p => isQuiet(p) || sleepSens(p) > 0 || (!p.custom && (p.type === 'chill' || p.type2 === 'chill'))) ? quietScore(a) : null;
    const calmT = t('Ruhe (geschätzt)'), arrT = t('Ankunft mit Gepäck'), pct = n => t('{n} %', { n });
    const calmRow = calm == null ? '' : `<div><span>${ico('🤫')} ${calmT}<span class="sr">: ${pct(calm)}</span></span><span class="bar" aria-hidden="true"><i data-w="${calm}"></i></span></div>`;
    const ad = a.anchorDist, arrRow = ad == null ? '' : `<div><span>${ico('🧳')} ${arrT}<span class="sr">: ${pct(arrivalScore(ad))}</span></span><span class="bar" aria-hidden="true"><i data-w="${arrivalScore(ad)}"></i></span></div>`;
    const countsLine = Object.keys(CATEGORIES).filter(kk => CORE_CATS.includes(kk) || usedCats.includes(kk))
      .map(kk => `${ico(LABELS[kk][0])} ${c[kk]} ${LABELS[kk][1]}${stats[kk] ? ` ${t('(Ø {n})', { n: stats[kk] })}` : ''}`).join(' · ');
    const where = [ico('🚇') + ' ' + (tr != null ? t('Bahn {d}{mi}', { d: I.dist(tr), mi: mi(tr) }) : t('keine Bahn im Umkreis von 1,5 km')), ico('📍') + ' ' + t('{d} zum Zentrum{mi}', { d: I.far(a.centerDist), mi: mi(a.centerDist) }), ...(ad == null ? [] : [ico('⚓') + ' ' + t('{d} zum Ankerpunkt{mi}, mit Gepäck ≈ {m} Min. zu Fuß (grobe Schätzung)', { d: I.far(ad), mi: mi(ad), m: arrivalMin(ad) })]), t('Preislage {tier} (grobe Schätzung aus Lage und Sehenswürdigkeiten, keine echten Preise)', { tier: TIERS[a.tier] })].join(' · ');
    const carRow = !usedCats.includes('car') ? '' : mu(ico('🚗') + ' ' + (a.junction != null ? t('Autobahn-Auffahrt {km} km, Parkhäuser im Umkreis: {n}', { km: dec(a.junction / 1000), n: a.garages })
      : t('Keine Autobahn-Auffahrt im Umkreis von 5 km, Parkhäuser im Umkreis: {n}', { n: a.garages })));
    const churchRow = a.church ? mu(ico('⛪') + ' ' + t('Kirche im Umkreis von 150 m: Glockenläuten kann Langschläfer wecken.')) : '';
    const flightRow = a.flight == null ? '' : mu(ico('✈️') + ' ' + t('In Verlängerung einer Startbahn ({km} km): Fluglärm möglich, grob geschätzt.', { km: dec(a.flight / 1000) }));
    const neigh = pool.filter(x => x !== a && !ranked.includes(x) && distM(a, x) < minDist).slice(0, 3)
      .map(x => { const lab = t('{name} ({n}) auf der Karte zeigen', { name: escapeHtml(x.name), n: x.group.total }); return `<button type="button" class="link" data-ll="${x.lat},${x.lon}" aria-label="${lab}">${escapeHtml(x.name)} (${x.group.total})</button>`; });
    const osm = `https://www.openstreetmap.org/?mlat=${a.lat.toFixed(5)}&mlon=${a.lon.toFixed(5)}#map=16/${a.lat.toFixed(5)}/${a.lon.toFixed(5)}`;
    const osmT = t('In OpenStreetMap öffnen: {name} (neuer Tab)', { name });
    const others = o.others ? '<div class="others muted">' + otherSearchesHtml(o.others, a.name) + '</div>' : '';
    const app = mapsApp(a), appT = t('{name} in der Karten-App öffnen', { name });
    const gmaps = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${a.lat.toFixed(5)},${a.lon.toFixed(5)}`)}`;
    const gmapsT = t('In Google Maps öffnen: {name} (neuer Tab)', { name });
    const missA = t('Empfehlung {name} passt nicht', { name }), missT = t('Passt nicht?');
    return `<article class="card result" id="area-${i}" data-i="${i}" tabindex="-1" aria-labelledby="areah-${i}">
      <div class="rh"><span class="rank-num"><h3 id="areah-${i}">${i + 1}. ${name}${areaAlt(a) ? ` <span class="sub2">(${escapeHtml(areaAlt(a))})</span>` : ''}</h3> <button type="button" class="fav" data-fav="${k}" aria-pressed="${o.fav}" aria-label="${o.fav ? t('{name} als Favorit entfernen', { name }) : t('{name} als Favorit merken', { name })}">${o.fav ? '♥' : '♡'}</button>${delta}</span>
        <span><span class="sr">${t('Gesamtwert {n} von 100, {v}', { n: a.group.total, v: verdict(a.group.total) })}</span><span class="score" aria-hidden="true">${a.group.total}</span><span class="verdict" aria-hidden="true">/100 · ${verdict(a.group.total)}</span></span></div>
      ${badges ? `<div class="badges">${badges}</div>` : ''}${tip ? mu(t('Geheimtipp: fast so gut wie die Spitze, mit weniger Bars und Sehenswürdigkeiten, weiter vom Zentrum.')) : ''}${fit ? mu(t('Schätzung: Hotel-Stil in Preislage {tier} meist ab etwa {need} € pro Zimmer und Nacht, dein Budget: {room} €.', { tier: TIERS[a.tier], need: fit.need, room: o.lux.room })) : ''}
      <div class="bar" aria-hidden="true"><i data-w="${a.group.total}"></i></div>
      <div>${escapeHtml(summary(a, ppl))}</div>${isThin || !persona(a) ? '' : mu(`${ico('🪪')} ${t('Steckbrief: {list}', { list: escapeHtml(persona(a)) })}`)}${tie}
      ${i < 3 && downside(a, ppl) ? mu(escapeHtml(downside(a, ppl))) : ''}
      ${chips ? `<div class="chips" role="group" aria-label="${chipsT}">${chips}</div>` : ''}${spread}${solobd}
      <div class="breakdown" id="bd-${i}" hidden></div>
      ${pros ? mu(ico('👍') + ' ' + t('Das spricht dafür: {list}', { list: pros })) : ''}
      ${whys}${softs}${thin}
      <details class="more"><summary>${t('Details')}</summary>
      <div class="mini"><span class="sr">${t('Stärke je Kategorie:')}</span>${mini}${calmRow}${arrRow}</div>
      ${radarHtml(a)}
      ${mu(barsT)}
      ${mu(countsLine)}
      ${mu(where)}
      ${carRow}
      ${churchRow}
      ${flightRow}
      ${highlightHtml(groups)}
      ${neigh.length ? mu(t('Gehört zur selben Gegend: {list}', { list: neigh.join(', ') })) : ''}
      </details>
      <div class="actions"><a class="btn" href="${o.url}" target="_blank" rel="noopener" aria-label="${abnbT}">${t('Unterkünfte hier auf Airbnb ansehen →')}</a>
      <button type="button" class="link" data-map="${i}" aria-label="${t('Auf Karte ansehen: {name}', { name })}">${t('Auf Karte ansehen')}</button>
      <button type="button" class="link" data-miss="${i}" aria-expanded="false" aria-label="${missA}">${missT}</button>
      <a class="sub2" href="${osm}" target="_blank" rel="noopener" aria-label="${osmT}">OSM ↗</a>
      <a class="sub2" href="${gmaps}" target="_blank" rel="noopener" aria-label="${gmapsT}">Google Maps ↗</a>${app ? `
      <a class="sub2" href="${app}"${app.startsWith('geo:') ? '' : ' target="_blank" rel="noopener"'} aria-label="${appT}">${t('Karten-App ↗')}</a>` : ''}
      <button type="button" class="link" data-link="${k}" aria-label="${t('Link zu {name} kopieren', { name })}">${t('🔗 Link')}</button>
      <label class="cmp"><input type="checkbox" data-k="${k}" aria-label="${t('{name} vergleichen', { name })}" ${o.cmp ? 'checked' : ''}> ${t('Vergleichen')}</label></div>
      ${others}
    </article>`;
  }

  // „Empfehlung passt nicht“ (I-135): Gründe aus den Werten des Viertels, und was sie an den Gewichten ändern
  const MISS_STEP = 0.3, MISS_SKIP = ['transit', 'daily'];
  function missReasons(a, ppl) {
    const keys = Object.keys(CATEGORIES).filter(k => k !== a.norm.noData), w = ppl.map(p => weightsOf(p));
    const mean = k => w.reduce((x, y) => x + (y[k] || 0), 0) / (w.length || 1);
    const much = keys.filter(k => !MISS_SKIP.includes(k) && a.norm[k] >= 0.5 && w.some(y => (y[k] || 0) > -1))
      .sort((x, y) => a.norm[y] - a.norm[x]).slice(0, 3);
    const little = keys.filter(k => mean(k) > 0 && a.norm[k] < 0.6 && w.some(y => y[k] > 0 && y[k] < 1) && !much.includes(k))
      .sort((x, y) => mean(y) * (1 - a.norm[y]) - mean(x) * (1 - a.norm[x])).slice(0, 3);
    return [...much.map(k => ({ k, step: -1 })), ...little.map(k => ({ k, step: 1 }))];
  }
  // Neue Gewichte je Person. „zu wenig“ stärkt nur die, denen es schon wichtig ist (sonst alle), „zu viel“ dämpft alle
  function missAdjust(ppl, k, dir) {
    const w = ppl.map(p => weightsOf(p)), fans = w.some(y => y[k] > 0);
    return ppl.map((p, i) => {
      if (dir > 0 && fans && !(w[i][k] > 0)) return p;
      const v = Math.round(Math.max(-1, Math.min(1, (w[i][k] || 0) + dir * MISS_STEP)) * 10) / 10;
      return v === w[i][k] ? p : { ...p, custom: { ...w[i], [k]: v } };
    });
  }

  root.StayMatch = { highlightCats, placeFilter, otherSearches, otherSearchesHtml, initialsOf, typeIcon, byScore, persona, missReasons, missAdjust, CURRENCIES, curCode, sleepSens, setVisited, minPlaces, withPlaces, refFloor, personColor, AVATARS, personBadge, shortName, downside, strengths, escapeHtml, LABELS, cardHtml, budgetSplit, typeSummary, suggestCity, overpassFetch, overpassWait, parseOverpassStatus, placeKey, sameArea, failure, errorKind, tripOf, tripExpired, shareEncode, shareDecode, shareLink, shareRead, eligibleAreas, cityKeys, cityCountry, airbnbHost, fromFile, buildData, gridAreas, gridNote, gap, convertBudget, dedupePois, annotateCentre, annotateBonus, annotateSea, seenPrice, isBudget, isFamily, cityPriceIndex, isSecretTip, median, quantile, remapKeys, cityStats, budgetFit, quietWish, shownShare, compareFacts, verdict, summary, highlightGroups, breakdown, whatIfWithout, awards, sortAreas, parseGroup, groupText, areaSlug, hashAnchor, placeName, areaAlt, cleanWeights, weightsOf, cleanPerson, cleanFairness, vetoes, thinData, thinMin, thinShare, lowScore, compareAreas, placeChoices, isDestination, isRegion, VETO_LIMIT, vetoLimit, weakness, pickDiverse, CATEGORIES, PRESETS, categoriesOf, distM, scoreAreas, personScore, groupScore, combine, rankOrder, byFair, setMode, getMode, cleanMode, heads, share, BIG_GROUP, nights, airbnbUrl };
  // ---- Runde 7: Zusatzfunktionen des Viertel-Finders (reine Rechnung; Anzeige in app-extra.js) ----
  const KEYS = Object.keys(CATEGORIES);
  const wOf = p => p.w || weightsOf(p);
  const meanW = (ppl, k) => ppl.length ? ppl.reduce((x, p) => x + (wOf(p)[k] || 0), 0) / ppl.length : 0;
  const lbl = ll;

  // Tageslänge in Stunden aus Breitengrad und Datum (Näherung ohne Netz, ±10 Minuten). 0 = Polarnacht, 24 = Mitternachtssonne.
  function dayLength(lat, day) {
    const d = new Date(String(day) + 'T12:00:00Z');
    if (isNaN(d) || !Number.isFinite(+lat)) return null;
    const doy = Math.floor((d - Date.UTC(d.getUTCFullYear(), 0, 0)) / 864e5);
    const rad = Math.PI / 180, decl = 23.44 * rad * Math.sin(2 * Math.PI / 365 * (doy - 81)), phi = lat * rad;
    const x = (Math.sin(-0.833 * rad) - Math.sin(phi) * Math.sin(decl)) / (Math.cos(phi) * Math.cos(decl));
    return x >= 1 ? 0 : x <= -1 ? 24 : 2 * Math.acos(x) / rad / 15;
  }
  function daylightText(lat, checkin) {
    const h = dayLength(lat, checkin);
    if (h == null) return '';
    const tm = Math.round(h * 60);
    const hm = t('{h} Std. {m} Min.', { h: Math.floor(tm / 60), m: String(tm % 60).padStart(2, '0') });
    return t('Tageslicht am Anreisetag: etwa {hm}', { hm }) + (h < 9 ? ' ' + t('Früh dunkel: Ankunft und Schlüsselübergabe möglichst im Hellen planen.')
      : h > 16 ? ' ' + t('Lange hell: Verdunkelung im Schlafzimmer hilft beim Schlafen.') : '');
  }

  // R7-628: Anreise am Sonntag, je nach Land. closed: Läden fast überall zu; many: viele zu. Andere bekannte Länder: kein Hinweis.
  // Unbekanntes Land: der allgemeine Hinweis.
  const SUNDAY = { at: 'closed', ch: 'closed', de: 'closed', pl: 'closed', be: 'many', es: 'many', fr: 'many', cz: null, hu: null, it: null, nl: null, pt: null };
  const sundayNote = (day, cc) => {
    if (new Date(String(day) + 'T12:00:00Z').getUTCDay() !== 0) return '';
    if (!Object.hasOwn(SUNDAY, cc)) return t('Anreise am Sonntag: In manchen Ländern, etwa Deutschland, Österreich und der Schweiz, haben Läden dann zu. Vorher einkaufen.');
    return SUNDAY[cc] === 'closed' ? t('Anreise am Sonntag: Hier sind fast alle Läden zu (Ausnahmen oft an Bahnhöfen). Vorher einkaufen.')
      : SUNDAY[cc] === 'many' ? t('Anreise am Sonntag: Hier haben viele Läden zu. Besser vorher einkaufen.') : '';
  };
  // R7-622: Länder, in denen Leitungswasser amtlich als Trinkwasser gilt (EU-Trinkwasserrichtlinie 2020/2184, Schweiz: eigene Verordnung).
  // Die Regel gilt für das Netz, nicht für alte Hausleitungen. Unbekanntes Land: keine Aussage.
  const TAP_WATER = new Set(['at', 'be', 'ch', 'cz', 'de', 'es', 'fr', 'hu', 'it', 'nl', 'pl', 'pt']);
  const tapWaterNote = cc => TAP_WATER.has(cc) ? t('Leitungswasser gilt hier amtlich als trinkbar: Flasche mitnehmen spart Plastik. In sehr alten Häusern lieber beim Gastgeber nachfragen.') : '';
  // Was fehlt diesem Viertel bis Platz 1? Punkte und die zwei Kategorien mit dem größten Rückstand (gewichtet nach der Gruppe).
  function gapToFirst(a, first, ppl) {
    if (!a || !first || a === first) return null;
    const pts = first.group.total - a.group.total;
    if (pts <= 0) return null;
    const cats = KEYS.map(k => ({ k, d: meanW(ppl, k) * ((first.norm[k] || 0) - (a.norm[k] || 0)) })).filter(x => x.d > 0.02).sort((x, y) => y.d - x.d).slice(0, 2);
    return { pts, cats: cats.map(x => ({ key: x.k, label: lbl(x.k), more: meanW(ppl, x.k) > 0 })) };
  }
  function gapText(g) {
    if (!g) return '';
    const why = g.cats.map(c => c.more ? t('weniger {label}', c) : t('mehr {label}', c));
    return (g.pts === 1 ? t('Bis Platz 1 fehlen {n} Punkt', { n: 1 }) : t('Bis Platz 1 fehlen {n} Punkte', { n: g.pts })) + (why.length ? t(', vor allem {why}', { why: why.length > 1 ? t('{a} und {b}', { a: why[0], b: why[1] }) : why[0] }) : '') + '.';
  }

  // Diese Viertel passen nicht: die schwächsten mit Grund (für wen, was fehlt oder stört)
  function worstAreas(areas, ppl, n = 3) {
    return [...areas].sort((a, b) => byFair(b, a)).slice(0, n).map(a => {
      const i = weakest(ppl, a.group.scores), p = ppl[i] || ppl[0];
      const w = p ? weakness(a.norm, a.counts, wOf(p)) : null;
      const o = { label: w && w.label, who: ppl.length === 1 ? t('dich') : p.name };
      return { name: a.name, total: a.group.total, reason: !w ? t('kaum etwas, was ihr sucht') : w.kind === 'missing' ? t('wenig {label} für {who}', o) : t('zu viel {label} für {who}', o) };
    });
  }

  // Wo liegt die Gruppe auseinander? Kategorien, die einer will und eine andere stört (oder sehr unterschiedlich wichtig sind)
  function groupConflicts(ppl, max = 3) {
    if (ppl.length < 2) return [];
    const out = [];
    for (const k of KEYS) {
      const ws = ppl.map(p => wOf(p)[k] || 0);
      const hi = ws.indexOf(Math.max(...ws)), lo = ws.indexOf(Math.min(...ws));
      if (ws[hi] >= 0.5 && ws[lo] <= -0.3) out.push({ key: k, gap: ws[hi] - ws[lo], text: t('{a} will {label}, {b} stört es.', { a: ppl[hi].name, b: ppl[lo].name, label: lbl(k) }) });
      else if (ws[hi] - ws[lo] >= 0.8) out.push({ key: k, gap: ws[hi] - ws[lo], text: t('{a} legt Wert auf {label}, {b} eher nicht.', { a: ppl[hi].name, b: ppl[lo].name, label: lbl(k) }) });
    }
    return out.sort((a, b) => b.gap - a.gap).slice(0, max);
  }

  // Robuste Empfehlung: bleibt Platz 1 vorn, wenn Fairness oder einzelne Wünsche etwas anders zählen?
  function robustness(areas, ppl, fairness = 0.6) {
    const pool = [...areas].sort(byFair).slice(0, 60);
    if (pool.length < 2 || !ppl.length) return null;
    const best = (people, f) => pool.map(a => ({ a, group: groupScore(a.norm, people, f) })).sort(byFair)[0].a;
    const top = best(ppl, fairness), variants = [];
    if (ppl.length > 1) for (const f of [fairness - 0.3, fairness + 0.3]) if (f >= 0 && f <= 1) variants.push({ why: f < fairness ? t('mehr auf den Schnitt') : t('mehr auf die Unzufriedenste'), ppl, f });
    for (const k of KEYS) if (ppl.some(p => wOf(p)[k])) for (const m of [0.7, 1.3]) variants.push({ why: m > 1 ? t('{label} etwas wichtiger', { label: lbl(k) }) : t('{label} etwas unwichtiger', { label: lbl(k) }), ppl: ppl.map(p => ({ ...p, w: Object.fromEntries(KEYS.map(j => [j, (wOf(p)[j] || 0) * (j === k ? m : 1)])) })), f: fairness });
    const flips = variants.map(v => ({ why: v.why, area: best(v.ppl, v.f) })).filter(v => v.area !== top);
    return { top: top.name, total: variants.length, kept: variants.length - flips.length, flips: flips.slice(0, 2).map(v => ({ why: v.why, name: v.area.name })) };
  }
  function robustText(r) {
    if (!r) return '';
    if (!r.flips.length) return t('Empfehlung stabil: {top} bleibt vorn, auch wenn einzelne Wünsche etwas mehr oder weniger zählen.', r);
    const share = r.kept / r.total;
    return t('{lead}: {top} bleibt in {kept} von {total} Varianten vorn.', { ...r, lead: share >= 0.75 ? t('Empfehlung recht stabil') : t('Knappe Empfehlung') }) + ' ' + t('Zählt {why}, wäre {name} Platz 1.', r.flips[0]);
  }

  // Mal was anderes: gut bewertet, aber anders als Platz 1 (gegen die eigene Filterblase)
  function oddOneOut(areas, best, minDist = RADIUS.diverse) {
    if (!best) return null;
    let pick = null, pd = 0;
    for (const a of areas) {
      if (a === best || a.group.total < Math.max(50, best.group.total - 20) || distM(a, best) < minDist) continue;
      const d = Math.sqrt(KEYS.reduce((x, k) => x + ((a.norm[k] || 0) - (best.norm[k] || 0)) ** 2, 0));
      if (d > pd) { pd = d; pick = a; }
    }
    if (!pick || pd < 0.35) return null;
    const k = KEYS.filter(k => k !== 'transit').sort((x, y) => ((pick.norm[y] || 0) - (best.norm[y] || 0)) - ((pick.norm[x] || 0) - (best.norm[x] || 0)))[0];
    return { area: pick, label: lbl(k) };
  }

  // Einfache Sprache: kurze Sätze ohne Fachwörter
  function plainText(a, ppl) {
    const tot = a.group.total, s = [tot >= 80 ? t('Sehr gut.') : tot >= 65 ? t('Gut.') : tot >= 50 ? t('Geht so.') : t('Passt eher nicht.')];
    const top = KEYS.filter(k => k !== 'transit' && (a.counts[k] || 0) >= 3).sort((x, y) => (a.norm[y] || 0) - (a.norm[x] || 0)).slice(0, 2);
    for (const k of top) s.push(t('Viel {label}.', { label: lbl(k) }));
    const tr = a.nearest && a.nearest.transit;
    s.push(tr == null ? t('Keine Bahn in der Nähe.') : tr <= 400 ? t('Bahn ganz nah.') : tr <= 900 ? t('Bahn zu Fuß gut erreichbar.') : t('Bahn etwas weiter weg.'));
    if (a.centerDist != null) s.push(a.centerDist <= 2000 ? t('Nah am Zentrum.') : a.centerDist <= 5000 ? t('Etwas außerhalb.') : t('Weit vom Zentrum.'));
    if (ppl.length > 1 && a.group.scores[weakest(ppl, a.group.scores)] < 50) s.push(t('Nicht für alle gut.'));
    return s.join(' ');
  }

  // Spielplatz mit Café daneben (Eltern sitzen, Kinder spielen) und nächster Markt, aus den geladenen Orten
  function familySpots(a, pois, radius = RADIUS.area, near = 120) {
    const inR = pois.filter(p => p.tags && Math.abs(p.lat - a.lat) < radius / 111320 * 1.1 && distM(a, p) <= radius);
    const play = inR.filter(p => p.tags.leisure === 'playground'), cafes = inR.filter(p => p.tags.amenity === 'cafe');
    const pairs = play.filter(p => cafes.some(c => distM(p, c) <= near)).length;
    let market = null;
    for (const p of inR) if (p.tags.amenity === 'marketplace') { const d = Math.round(distM(a, p)); if (!market || d < market.d) market = { d, name: p.name || '' }; }
    return { pairs, market };
  }

  // R7-711 Montags-Falle: hat laut opening_hours montags zu? true/false, null = keine Angabe oder nicht sicher lesbar (Saison, Kalenderwochen …)
  const OH_DAY = 'Mo|Tu|We|Th|Fr|Sa|Su|PH|SH';
  const OH_RULE_DAYS = new RegExp(`^(?:(?:${OH_DAY})(?:\\s*-\\s*(?:${OH_DAY}))?\\s*(?:,\\s*|(?=\\s|$|:)))+:?`);
  const OH_TIMES = /^(\d{1,2}:\d{2}\s*(-\s*\d{1,2}:\d{2}\+?|\+)(\s*,\s*)?)+$/;
  function closedMondays(hours) {
    const week = OH_DAY.split('|').slice(0, 7);
    let closed = null, dayRules = false, opens = false;
    const rules = String(hours || '').replace(/\x22[^\x22]*\x22/g, '').replace(new RegExp(`(\\d|off|closed)\\s*,\\s*(?=(?:${OH_DAY})\\b)`, 'g'), '$1;').split(';');
    for (let rule of rules) {
      rule = rule.trim();
      if (!rule) continue;
      const sel = (rule.match(OH_RULE_DAYS) || [''])[0], rest = rule.slice(sel.length).trim();
      const off = rest === 'off' || rest === 'closed';
      if (!off && rest !== '24/7' && rest !== 'open' && !OH_TIMES.test(rest)) return null;
      const parts = sel.replace(/:$/, '').split(',').map(p => p.split('-').map(x => x.trim())).filter(p => p[0] && p[0] !== 'PH' && p[0] !== 'SH');
      if (sel && !parts.length) continue; // nur Feiertage oder Ferien
      if (sel) dayRules = true;
      if (!off) opens = true;
      const monday = !sel || parts.some(([a, b = a]) => (7 - week.indexOf(a)) % 7 <= (week.indexOf(b) - week.indexOf(a) + 7) % 7);
      if (monday) closed = off;
    }
    return closed === null && dayRules && opens ? true : closed; // nicht genannter Tag = geschlossen
  }
  // Liegt ein Montag zwischen An- und Abreise (beide Tage mitgezählt)? Daten als JJJJ-MM-TT
  function tripHasMonday(from, to) {
    const a = Date.parse(from), b = Date.parse(to);
    if (!(b >= a)) return false;
    return (8 - new Date(a).getUTCDay()) % 7 <= Math.round((b - a) / 864e5);
  }
  // Museen, Galerien und Attraktionen im Umkreis mit lesbaren Zeiten: wie viele davon haben montags zu?
  function mondayClosures(a, pois, radius = RADIUS.area) {
    let closed = 0, known = 0;
    for (const p of pois) {
      if (!p.tags || !p.tags.opening_hours || !/^(museum|gallery|attraction)$/.test(p.tags.tourism) || distM(a, p) > radius) continue;
      const c = closedMondays(p.tags.opening_hours);
      if (c !== null) { known++; if (c) closed++; }
    }
    return { closed, known };
  }

  // R7-712: opening_hours von OpenStreetMap, nur die übliche Wochenform („Mo-Fr 09:00-18:00; Sa 10:00-14:00; Su off“).
  // Ergebnis: je Wochentag (0 = Montag) Zeiträume in Minuten; null = nicht sicher lesbar (Monate, Wochen, Daten, Freitext).
  const OH_DAYS = ['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'];
  function openingWeek(text) {
    const s = String(text || '').split('||')[0].trim();
    if (!s) return null;
    const week = OH_DAYS.map(() => []);
    if (s === '24/7') return week.map(() => [[0, 1440]]);
    let used = false;
    for (const rule of s.split(/;|(?<=\d|\+|off|closed),\s*(?=(?:Mo|Tu|We|Th|Fr|Sa|Su|PH)\b)/)) {
      let r = rule.trim();
      if (!r) continue;
      let days = null;
      const head = /^((?:Mo|Tu|We|Th|Fr|Sa|Su|PH|SH)(?:\s*[-,]\s*(?:Mo|Tu|We|Th|Fr|Sa|Su|PH|SH))*)\s*:?\s{0,}/.exec(r);
      if (head) {
        days = [];
        for (const part of head[1].split(',')) {
          const [a, b] = part.split('-').map(x => OH_DAYS.indexOf(x.trim()));
          if (a < 0) continue; // Feiertage: für Wochentage ohne Bedeutung
          if (b == null) days.push(a);
          else if (b >= 0) for (let d = a; ; d = (d + 1) % 7) { days.push(d); if (d === b) break; }
        }
        r = r.slice(head[0].length).trim();
        if (!days.length) continue;
      }
      let spans = [];
      if (r !== 'off' && r !== 'closed') {
        for (const x of r.split(',')) {
          const m = /^\s*(\d{1,2}):(\d\d)(?:\s*-\s*(\d{1,2}):(\d\d))?(\+)?\s*$/.exec(x);
          if (!m || (m[3] == null && !m[5])) return null;
          const from = +m[1] * 60 + +m[2];
          let to = m[3] == null ? 1440 : +m[3] * 60 + +m[4];
          if (to <= from) to += 1440; // über Mitternacht
          spans.push([from, to]);
        }
      }
      for (const d of days || [0, 1, 2, 3, 4, 5, 6]) week[d] = spans;
      used = true;
    }
    return used ? week : null;
  }
  // Orte aus der Liste, die im Umkreis des Viertels liegen, je Ort nur einmal (er kann in mehreren Kategorien stehen)
  function placesAround(a, pois, radius) {
    const seen = new Set();
    return pois.filter(p => {
      if (!p.tags || Math.abs(p.lat - a.lat) > radius / 111320 * 1.1 || distM(a, p) > radius) return false;
      const k = `${p.lat},${p.lon},${p.name || ''}`;
      return seen.has(k) ? false : !!seen.add(k);
    });
  }
  // R7-712: Läden mit bekannten Zeiten und wie viele davon sonntags öffnen
  function sundayShops(a, pois, radius = RADIUS.area) {
    let open = 0, known = 0;
    for (const p of placesAround(a, pois, radius)) {
      const w = p.tags.shop && openingWeek(p.tags.opening_hours);
      if (w) { known++; if (w[6].length) open++; }
    }
    return { open, known };
  }

  // R7-713: nächster Markt, der an einem der Reisetage öffnet (höchstens eine Woche wird geprüft; day: 0 = Montag).
  // null = keine Reisedaten oder kein Markt mit lesbaren Zeiten; { closed: true } = alle Märkte hier sind bekannt und an euren Tagen zu.
  function marketDay(a, pois, radius, from, to) {
    const start = Date.parse(from + 'T12:00:00Z'), end = Date.parse((to || from) + 'T12:00:00Z');
    if (!Number.isFinite(start) || !(end >= start)) return null;
    const days = [];
    for (let x = start; x <= end && days.length < 7; x += 864e5) days.push({ date: x, day: (new Date(x).getUTCDay() + 6) % 7 });
    let best = null, known = 0, all = 0;
    for (const p of placesAround(a, pois, radius)) {
      if (p.tags.amenity !== 'marketplace') continue;
      all++;
      const w = openingWeek(p.tags.opening_hours);
      if (!w) continue;
      known++;
      const hit = days.find(x => w[x.day].length), d = Math.round(distM(a, p));
      if (hit && (!best || d < best.d)) best = { d, name: p.name || '', date: hit.date, day: hit.day };
    }
    return best || (all && known === all ? { closed: true } : null);
  }

  // R7-714: Restaurants mit bekannten Zeiten und wie viele an mindestens einem Tag nach 22 Uhr offen haben (Küche kann früher schließen)
  function lateFood(a, pois, radius = RADIUS.area) {
    let late = 0, known = 0;
    for (const p of placesAround(a, pois, radius)) {
      const w = p.tags.amenity === 'restaurant' && openingWeek(p.tags.opening_hours);
      if (w) { known++; if (w.some(day => day.some(([, to]) => to > 22 * 60))) late++; }
    }
    return { late, known };
  }

  // R7-715: Discounter am Namen erkannt (die Marke selbst wird nicht geladen). Liste bekannter Ketten in den Vorab-Städten.
  const DISCOUNTER = /(?<!\p{L})(aldi|lidl|penny|netto|norma|hofer|denner|biedronka|eurospin|todis|dia|día|minipre[cç]o|leader price)(?!\p{L})/iu;
  // { d, name } des nächsten Discounters, count von total Supermärkten; null = kein Discounter im Umkreis
  function discounters(a, pois, radius = RADIUS.area) {
    let best = null, count = 0, total = 0;
    for (const p of placesAround(a, pois, radius)) {
      if (p.tags.shop !== 'supermarket') continue;
      total++;
      if (!DISCOUNTER.test(p.name || '')) continue;
      count++;
      const d = Math.round(distM(a, p)); if (!best || d < best.d) best = { d, name: p.name };
    }
    return best && { ...best, count, total };
  }

  // Namen der angezeigten Zusatzorte (splitRows: extras) im Umkreis, jeder Name einmal; Straßen liegen in OSM in vielen Teilstücken
  const namedAround = (a, extras, kind, radius) => [...new Set((extras || []).filter(x => x.kind === kind && x.name && distM(a, x) <= radius).map(x => x.name))];
  // R7-718: Fußgängerzonen im Umkreis (highway=pedestrian). Anzahl benannter Straßen und Plätze, kein Flächenanteil.
  const pedestrianStreets = (a, extras, radius = RADIUS.area) => namedAround(a, extras, 'pedestrian', radius);

  // R7-720: öffentliche Plätze (place=square) zum Draußensitzen
  const squares = (a, extras, radius = RADIUS.area) => namedAround(a, extras, 'square', radius);

  // „Chill“ gemischt aus Parks und Cafés: hier getrennt gezählt (Anzeige, der Wert bleibt unverändert). Strand und Spa zählen nicht mit.
  function chillSplit(a, pois, radius = RADIUS.area) {
    let parks = 0, cafes = 0;
    for (const p of pois) {
      if (!p.tags || Math.abs(p.lat - a.lat) > radius / 111320 * 1.1 || distM(a, p) > radius) continue;
      if (p.tags.leisure === 'park' || p.tags.leisure === 'garden') parks++; else if (p.tags.amenity === 'cafe') cafes++;
    }
    return { parks, cafes, cafesOnly: cafes >= 5 && parks === 0 };
  }

  // Entfernung zum nächsten Strand in Metern (Luftlinie, höchstens max); null = keiner in der Nähe. Eigener Wert statt Teil von „Chill“.
  function beachDistance(a, pois, max = 5000) {
    let best = null;
    for (const p of pois) {
      if (!isBeachTags(p.tags) || Math.abs(p.lat - a.lat) > max / 111320 * 1.1) continue;
      const d = Math.round(distM(a, p));
      if (d <= max && (best === null || d < best)) best = d;
    }
    return best;
  }

  // Ortsfilter (IDEEN 133): Strand bis 2 km, U-Bahn-Eingang bis 800 m (Luftlinie). Straßenbahn und S-Bahn zählen nicht.
  function placeFilter(areas, pois, { beach, subway }) {
    const ent = subway ? pois.filter(p => p.tags && p.tags.railway === 'subway_entrance') : [];
    return areas.filter(a => (!beach || beachDistance(a, pois, 2000) !== null) && (!subway || ent.some(p => Math.abs(p.lat - a.lat) < 0.008 && distM(a, p) <= 800)));
  }

  // Wünsche aus einem Satz: „ruhige ganze Wohnung mit WLAN unter 120“ → Wunsch-Häkchen und Budget (ohne KI, nur Muster)
  const WISH_RE = [
    ['whole', /ganze?[nrs]?\s+(wohnung|unterkunft|haus|apartment)|eigene\s+wohnung|kein\s+zimmer|entire|whole/],
    ['luxury', /luxus|luxuri|edel|suite|villa|penthouse|hotel-?stil|luxury/],
    ['private', /privat(e[rn]?)?\s+(vermieter|gastgeber|anbieter)|kein(e[nr]?)?\s+(gewerblich|agentur|firma)|nicht\s+gewerblich|private\s+(host|landlord|owner)|no\s+(agenc|compan|professional)|not\s+(commercial|professional)/],
    ['trusted', /superhost|g[äa]ste-?favorit|guest\s*favou?rite/],
    ['reviews', /(viele|genug|mindestens\s+\d+)\s+bewertungen|(many|enough|lots\s+of|at\s+least\s+\d+)\s+reviews/],
    ['quiet', /ruhig|leise|quiet|peaceful|calm|no\s+noise|kein\s+l[äa]rm/],
    ['clean', /sauber|clean/],
    ['wifi', /wlan|wi-?fi|internet/],
  ];
  function parseWishes(text) {
    const t = String(text || '').toLowerCase().slice(0, 300);
    const wishes = WISH_RE.filter(([, re]) => re.test(t)).map(([k]) => k);
    const m = /(?:unter|bis|under|up\s+to|below|less\s+than|max(?:imal|imum)?\.?|höchstens|at\s+most|budget|<)\s*(\d{2,6})\s*(?:€|euro|eur)?\s*(pro\s+nacht|die\s+nacht|\/\s*nacht|nacht|per\s+night|a\s+night|\/\s*night|night|pro\s+person|per\s+person|p\.?\s?p\.?|insgesamt|gesamt|in\s+total|total)?/.exec(t)
      || /(\d{2,6})\s*(?:€|euro|eur)\s*(pro\s+nacht|\/\s*nacht|per\s+night|\/\s*night|pro\s+person|per\s+person|insgesamt|gesamt|in\s+total|total)?/.exec(t);
    const mode = !m ? null : /nacht|night/.test(m[2] || '') ? 'night' : /person|p\.?\s?p/.test(m[2] || '') ? 'pp' : /gesamt|total/.test(m[2] || '') ? 'total' : +m[1] <= 400 ? 'night' : 'total';
    return { wishes, budget: m ? Math.min(1e6, +m[1]) : null, mode };
  }

  // Freitext-Interessen → eigene Gewichte (Wortliste, ohne KI). „keine Bars“ zählt negativ.
  const INTEREST_WORDS = {
    car: /\bauto\b|\bcar\b|road\s*-?trip|parkhaus|autobahn|motorway/,
    party: /bars?|kneipe|party|nachtleben|nightlife|jazz|cocktail|pubs?|bier|beer|feiern|ausgehen|going\s+out/,
    chill: /parks?|caf[eé]s?|kaffee|coffee|ruhe|ruhig|quiet|calm|relax|garden|garten|strand|beach|entspann|spa|grün|green/,
    sights: /museum|museen|sehensw|sights?|galler|kunst|\bart\b|geschichte|history|denkmal|monument|aussicht|\bviews?\b|architektur|architecture|altstadt|old\s+town/,
    food: /essen|restaurant|food|tapas|pizza|kulinar|imbiss|lokal|dining/,
    transit: /bahn|metro|subway|öpnv|oepnv|tram|bus|anbindung|transport|trains?\b/,
    shop: /shopping|einkauf(?!en für)|flohmarkt|(?<!super)market|(?<!super)markt|mall|läden|laden|boutique/,
    sport: /sport|fitness|gym|laufen|running|joggen|jogging|schwimm|swim|kletter|climbing|yoga/,
    kids: /kind|kids?\b|children|spielpl|playground|zoo|familie|family|freizeitpark|theme\s+park/,
    arts: /kultur|culture|theat|kino|cinema|konzert|concert|\boper\b|opera|musical|bühne/,
    lux: /casino|golf|juwel|jewel|luxusgesch|designer/,
    photo: /foto|photo|instagram|mural|street\s*art|graffiti|skulptur|sculpture|aussichtspunkt|viewpoint|panorama/,
    clubs: /club|disco|techno|party|nachtleben|nightlife|feiern/,
    daily: /supermarkt|supermarket|b[äa]cker|bakery|apotheke|pharmacy|grocer|lebensmittel/,
  };
  function interestsToWeights(text) {
    const parts = String(text || '').toLowerCase().slice(0, 300).split(/[,;.\n]+|\s+(?:und|and|oder|or|sowie)\s+/).map(x => x.trim()).filter(Boolean);
    const w = Object.fromEntries(KEYS.map(k => [k, 0])), hits = [];
    for (const part of parts) {
      const neg = /\b(kein\w*|ohne|nicht|wenig|hasse|mag\s+keine?|no|not|without|hate|few|little|don'?t\s+like)\b/.test(part);
      for (const k of KEYS) if (INTEREST_WORDS[k].test(part) && !(neg && w[k] > 0)) { w[k] = neg ? -0.6 : 1; hits.push({ k, neg }); } // „Jazzbars, aber keine Clubs“: das Ja gewinnt
    }
    return interestResult(w, hits);
  }
  function interestResult(w, hits) {
    if (!hits.length) return null;
    for (const k of ['food', 'transit']) if (!w[k]) w[k] = 0.3; // etwas Essen und Bahn will jeder
    return { w, hits: [...new Set(hits.filter(h => !h.neg || w[h.k] < 0).map(h => h.neg ? t('ohne {label}', { label: lbl(h.k) }) : cl(h.k)))] };
  }

  // R7-689: dasselbe mit Chromes eingebauter KI (Prompt API, auf dem Gerät). Das Modell wählt nur aus den festen Kategorien.
  const INTEREST_LEVELS = { want: 1, some: 0.5, avoid: -0.6 };
  const INTEREST_HELP = { party: 'bars, going out', chill: 'parks, cafés, calm, beach', shop: 'markets, flea markets', arts: 'theatre, cinema, concerts', lux: 'casino, golf, designer shops', photo: 'street art, viewpoints', daily: 'supermarkets, pharmacy' };
  function interestPrompt(text) {
    const lang = { expectedInputs: [{ type: 'text', languages: ['en', 'de'] }], expectedOutputs: [{ type: 'text', languages: ['en'] }] };
    return {
      options: { ...lang, initialPrompts: [{ role: 'system', content: `A traveller describes what they want near their accommodation. Map it to these categories:
${KEYS.map(k => INTEREST_HELP[k] ? `${k}: ${INTEREST_HELP[k]}` : k).join('\n')}
Set a category to "want", "some" (nice to have) or "avoid". Leave out every category the text says nothing about.` }] },
      input: String(text || '').slice(0, 300),
      promptOptions: { responseConstraint: { type: 'object', additionalProperties: false, properties: Object.fromEntries(KEYS.map(k => [k, { type: 'string', enum: Object.keys(INTEREST_LEVELS) }])) } },
    };
  }
  function interestsFromModel(raw) {
    let o; try { o = JSON.parse(String(raw).replace(/^\s*```(?:json)?\s*|\s*```\s*$/g, '')); } catch { return null; }
    const w = Object.fromEntries(KEYS.map(k => [k, 0])), hits = [];
    for (const k of KEYS) if (o && Object.hasOwn(o, k) && Object.hasOwn(INTEREST_LEVELS, o[k])) { w[k] = INTEREST_LEVELS[o[k]]; hits.push({ k, neg: o[k] === 'avoid' }); }
    return interestResult(w, hits);
  }

  // Paarweises Duell: Viertelpaare, die sich je Runde in einer Kategorie stark unterscheiden; aus den Antworten Gewichte schätzen
  function duelPairs(areas, rounds = 8) {
    const pool = areas.filter(a => Object.values(a.counts).reduce((x, y) => x + y, 0) >= 10);
    const keys = KEYS.filter(k => k !== 'transit' && pool.some(a => (a.norm[k] || 0) > 0.3));
    const out = [], used = new Set();
    for (let r = 0; r < rounds && keys.length; r++) {
      const k = keys[r % keys.length], s = pool.filter(a => !used.has(a)).sort((a, b) => (b.norm[k] || 0) - (a.norm[k] || 0));
      if (s.length < 2) break;
      const a = s[0], b = s[s.length - 1 - (r % Math.max(1, Math.floor(s.length / 4)))];
      if (!b || a === b) break;
      used.add(a); used.add(b); out.push(r % 2 ? [b, a] : [a, b]);
    }
    return out;
  }
  function duelWeights(choices) {
    const ok = choices.filter(c => c && c.win && c.lose && c.win.norm && c.lose.norm);
    if (ok.length < 3) return null;
    const raw = Object.fromEntries(KEYS.map(k => [k, ok.reduce((x, c) => x + (c.win.norm[k] || 0) - (c.lose.norm[k] || 0), 0) / ok.length]));
    const max = Math.max(...Object.values(raw).map(Math.abs)) || 1;
    return Object.fromEntries(KEYS.map(k => [k, Math.round(Math.max(-1, Math.min(1, raw[k] / max)) * 10) / 10]));
  }

  // Wochentage (IDEEN 636): wie viel Ausgehen eine Nacht zählt, So bis Sa. Freitag und Samstag voll, Montag bis Mittwoch weniger.
  const NIGHT_OUT = [0.8, 0.6, 0.6, 0.6, 0.8, 1, 1];
  // Mittel über die Nächte ab der Anreise; ohne Datum (oder flexibel) 1
  function partyFactor(checkin, nights) {
    const d = new Date(String(checkin) + 'T12:00:00Z').getUTCDay(), n = Math.min(28, Math.floor(nights) || 0);
    if (!(d >= 0) || n < 1) return 1;
    let sum = 0;
    for (let i = 0; i < n; i++) sum += NIGHT_OUT[(d + i) % 7];
    return sum / n;
  }

  // Gewichte nach Reisedaten: Kurztrip → Bahn und Sehenswertes zählen mehr; lange Reise → Supermarkt, Einkaufen und Ruhe; unter der
  // Woche zählen Bars und Clubs weniger. Eigene Regler bleiben unverändert.
  function stayWeights(p, w, nights, checkin) {
    if (!w || !p || p.custom || !nights) return w;
    const night = partyFactor(checkin, nights), f = nights <= 2 ? { transit: 1.3, sights: 1.2 } : nights >= 10 ? { shop: 1.4, chill: 1.2, sport: 1.2 } : {};
    if (night < 1) f.party = f.clubs = night;
    if (!Object.keys(f).length) return w;
    const out = Object.fromEntries(Object.entries(w).map(([k, v]) => [k, v > 0 && f[k] ? Math.min(1, Math.round(v * f[k] * 100) / 100) : v]));
    // R7-725: Supermärkte („Alltag“) wählt fast kein Reisetyp; auf langer Reise braucht sie trotzdem jeder
    if (nights >= 10) out.daily = Math.min(1, Math.round((Math.max(0, out.daily || 0) + 0.3) * 100) / 100);
    return out;
  }
  function stayNote(nights, checkin) {
    if (!nights) return '';
    const len = nights <= 2 ? t('Kurztrip: Bahn und Sehenswertes zählen etwas mehr.') : nights >= 10 ? t('Lange Reise: Supermärkte, Einkaufen, Ruhe und Sport zählen etwas mehr.') : '';
    const week = partyFactor(checkin, nights) < 0.9 ? t('Unter der Woche zählen Bars und Clubs weniger.') : '';
    return [len, week].filter(Boolean).join(' ');
  }

  // Eigene Ortsliste (GeoJSON oder KML, z. B. aus einer gespeicherten Kartenliste). Nur Punkte, höchstens 500.
  function parsePlaces(text) {
    const s = String(text || '').trim(), out = [];
    const add = (lat, lon, name) => { lat = +lat; lon = +lon; if (Number.isFinite(lat) && Number.isFinite(lon) && Math.abs(lat) <= 90 && Math.abs(lon) <= 180 && out.length < 500) out.push({ lat, lon, name: C.cleanText(name || '').slice(0, 80) }); };
    if (/^[[{]/.test(s)) {
      let j; try { j = JSON.parse(s); } catch { return []; }
      const feats = Array.isArray(j) ? j : j.type === 'FeatureCollection' ? j.features : [j];
      for (const f of feats || []) {
        const g = f && (f.geometry || f), pr = (f && f.properties) || {};
        if (g && g.type === 'Point' && Array.isArray(g.coordinates)) add(g.coordinates[1], g.coordinates[0], pr.name || pr.title || (pr.location && pr.location.name));
      }
      return out;
    }
    const re = /<Placemark\b[\s\S]*?<\/Placemark>/gi;
    for (const pm of s.match(re) || []) {
      const c = /<Point\b[\s\S]*?<coordinates>\s*([-\d.]+)\s*,\s*([-\d.]+)/i.exec(pm);
      const n = /<name>\s*(?:<!\[CDATA\[)?([\s\S]*?)(?:\]\]>)?\s*<\/name>/i.exec(pm);
      if (c) add(c[2], c[1], n ? n[1].replace(/<[^>]*>/g, '').trim() : '');
    }
    return out;
  }
  function placesNear(a, places, radius = RADIUS.area) { return places.filter(p => distM(a, p) <= radius); }

  // Gruppen-Abstimmung per Link: { Name: [Viertel-Schlüssel] }, nie dem Link trauen
  const VOTE_KEY = /^[^@]{1,80}@-?\d{1,3}\.\d{4}$/;
  function cleanVotes(v) {
    const out = [];
    if (!v || typeof v !== 'object') return {};
    for (const [n, keys] of (Array.isArray(v) ? v : Object.entries(v)).slice(0, 30)) {
      const name = typeof n === 'string' ? C.cleanText(n).trim().slice(0, 40) : '';
      const ks = Array.isArray(keys) ? [...new Set(keys.filter(k => typeof k === 'string' && VOTE_KEY.test(k)))].slice(0, 20) : [];
      if (name && ks.length) out.push([name, ks]);
    }
    return Object.fromEntries(out); // auch „__proto__“ als Name bleibt ein eigener Eintrag
  }
  function tallyVotes(votes) {
    const m = new Map();
    for (const [n, ks] of Object.entries(cleanVotes(votes))) for (const k of ks) (m.get(k) || m.set(k, []).get(k)).push(n);
    return [...m].map(([key, names]) => ({ key, name: key.split('@')[0], names })).sort((a, b) => b.names.length - a.names.length || a.name.localeCompare(b.name));
  }

  // Etappen (mehrere Städte): Lücken und Überschneidungen finden, Kopiertext bauen
  const fmtD = d => { const [y, m, dd] = String(d).split('-'); return y && m && dd ? (I.lang() === 'en' ? `${dd}/${m}` : `${dd}.${m}.`) : ''; };
  function cleanLegs(legs) {
    return (Array.isArray(legs) ? legs : []).filter(l => l && typeof l.c === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(l.i) && /^\d{4}-\d{2}-\d{2}$/.test(l.o))
      .slice(0, 12).map(l => ({ c: l.c.slice(0, 80), i: l.i, o: l.o, a: String(l.a || '').slice(0, 80), t: Math.max(0, Math.min(100, +l.t || 0)) })).sort((x, y) => x.i.localeCompare(y.i));
  }
  function legIssues(legs) {
    const L = cleanLegs(legs), out = [];
    for (let i = 1; i < L.length; i++) {
      const gap = nights(L[i - 1].o, L[i].i);
      if (L[i].i < L[i - 1].o) out.push(t('Etappe {n} ({c}) beginnt vor dem Ende von Etappe {m} ({d}).', { n: i + 1, c: L[i].c, m: i, d: L[i - 1].c }));
      else if (gap > 0) out.push(gap === 1 ? t('Zwischen {a} und {b} fehlt 1 Nacht.', { a: L[i - 1].c, b: L[i].c }) : t('Zwischen {a} und {b} fehlen {n} Nächte.', { a: L[i - 1].c, b: L[i].c, n: gap }));
    }
    return out;
  }
  function legsText(legs, { emoji = true } = {}) {
    const L = cleanLegs(legs);
    return L.map((l, i) => { const n = nights(l.i, l.o), nn = n === 1 ? t('1 Nacht') : t('{n} Nächte', { n }); return (emoji ? '📍 ' : '') + t('Etappe {n}: {c}, {from}–{to} ({nn})', { n: i + 1, c: l.c, from: fmtD(l.i), to: fmtD(l.o), nn }) + (l.a ? t(', Viertel {a} ({s}/100)', { a: l.a, s: l.t }) : ''); }).join('\n')
      + (L.length ? '\n' + t('{n} Nächte insgesamt.', { n: nights(L[0].i, L[L.length - 1].o) }) : '');
  }

  // Kopiertext der besten Viertel: Liste oder Markdown-Tabelle, mit oder ohne Symbole, mit Datenstand und zwei Entscheidungsfragen
  function decisionQuestions(A, B) {
    if (!A || !B) return [];
    const d = KEYS.filter(k => k !== 'transit').map(k => ({ k, d: (A.norm[k] || 0) - (B.norm[k] || 0) }));
    const a = d.filter(x => x.d > 0.1).sort((x, y) => y.d - x.d)[0], b = d.filter(x => x.d < -0.1).sort((x, y) => x.d - y.d)[0];
    const q = [];
    if (a && b) q.push(t('Lieber mehr {a} ({an}) oder mehr {b} ({bn})?', { a: lbl(a.k), an: A.name, b: lbl(b.k), bn: B.name }));
    else if (a) q.push(t('Ist euch mehr {a} in {an} wichtig, oder reicht {bn}?', { a: lbl(a.k), an: A.name, bn: B.name }));
    const ta = A.nearest && A.nearest.transit, tb = B.nearest && B.nearest.transit;
    if (A.centerDist != null && B.centerDist != null && Math.abs(A.centerDist - B.centerDist) > 800) q.push(t('Wie wichtig ist die Nähe zum Zentrum ({an} {ak}, {bn} {bk})?', { an: A.name, ak: I.far(A.centerDist), bn: B.name, bk: I.far(B.centerDist) }));
    else if (ta != null && tb != null && Math.abs(ta - tb) > 250) q.push(t('Wie wichtig ist der kurze Weg zur Bahn ({an} {ta}, {bn} {tb})?', { an: A.name, ta: I.dist(ta), bn: B.name, tb: I.dist(tb) }));
    return q.slice(0, 2);
  }
  function areasText(list, { city = '', ppl = [], md = false, emoji = true, questions = true, stamp = '' } = {}) {
    const km = a => a.centerDist != null ? I.far(a.centerDist) : '?';
    const tr = a => a.nearest && a.nearest.transit != null ? I.dist(a.nearest.transit) : t('weit');
    // R8-E2: Namen aus OpenStreetMap und die eingegebene Stadt dürfen im Markdown weder Links noch Zeilen oder Spalten bilden
    const esc = v => md ? String(v ?? '').replace(/[\r\n\u2028\u2029]+/g, ' ').replace(/[\\|[\]()<>*_`~]/g, '\\$&') : v;
    const head = (emoji ? '🏘️ ' : '') + (city ? t('Passende Viertel in {city}', { city: esc(city) }) : t('Passende Viertel')) + (heads(ppl) > 1 ? ' ' + t('für {n} Personen', { n: heads(ppl) }) : '');
    const rows = list.slice(0, 5).map(a => ({ ...a, name: esc(a.name) }));
    const body = md
      ? [t('| Platz | Viertel | Wert | Bahn | Zentrum |'), '| --- | --- | --- | --- | --- |', ...rows.map((a, i) => `| ${i + 1} | ${a.name} | ${a.group.total}/100 | ${tr(a)} | ${km(a)} |`)].join('\n')
      : rows.map((a, i) => t('{n}. {name}: {total}/100 ({v}), Bahn {tr}, {km} zum Zentrum', { n: i + 1, name: a.name, total: a.group.total, v: verdict(a.group.total), tr: tr(a), km: km(a) })).join('\n');
    const qs = questions ? decisionQuestions(rows[0], rows[1]) : [];
    return [md ? `**${head}**` : head, body, qs.length ? `${emoji ? '🤔 ' : ''}${t('Zum Entscheiden:')}\n${qs.map(q => `- ${q}`).join('\n')}` : '',
      stamp ? t('Daten: © OpenStreetMap-Mitwirkende (ODbL), Stand {stamp}. Werte sind Schätzungen, keine Preise.', { stamp }) : t('Daten: © OpenStreetMap-Mitwirkende (ODbL). Werte sind Schätzungen, keine Preise.')].filter(Boolean).join('\n\n');
  }

  // Fairness-Konto: wer war bei der letzten Reise derselben Gruppe am wenigsten zufrieden?
  const groupSig = ppl => ppl.map(p => p.name.trim().toLowerCase()).sort().join('|');
  function fairMemory(mem, ppl, q, best) {
    if (ppl.length < 2 || !best) return { mem, hint: null };
    const all = mem && typeof mem === 'object' && !Array.isArray(mem) ? { ...mem } : {}, sig = groupSig(ppl);
    const e = all[sig] && typeof all[sig] === 'object' ? { ...all[sig] } : {};
    const i = Math.max(0, weakest(ppl, best.group.scores));
    const now = { q: String(q).slice(0, 80), name: ppl[i].name, s: best.group.scores[i], a: best.name };
    if (e.last && e.last.q !== now.q) e.prev = e.last;
    e.last = now; all[sig] = e;
    const keys = Object.keys(all); if (keys.length > 20) delete all[keys[0]];
    const p = e.prev;
    return { mem: all, hint: p && ppl.some(x => x.name === p.name) && p.s < 70 ? { name: p.name, score: p.s, city: p.q, area: p.a } : null };
  }

  Object.assign(root.StayMatch, { dayLength, daylightText, sundayNote, tapWaterNote, gapToFirst, gapText, worstAreas, groupConflicts, robustness, robustText, oddOneOut, plainText, familySpots, closedMondays, tripHasMonday, mondayClosures, chillSplit, beachDistance, openingWeek, sundayShops, marketDay, lateFood, discounters, pedestrianStreets, squares,
    parseWishes, interestsToWeights, interestPrompt, interestsFromModel, duelPairs, duelWeights, stayWeights, stayNote, parsePlaces, placesNear, cleanVotes, tallyVotes, cleanLegs, legIssues, legsText,
    decisionQuestions, areasText, fairMemory, groupSig });
  // ---- Runde 9: Typ-Link, Sensitivität, Konfidenz, Ruhe, Gehzeit, Steckbrief, OSM-Editor ----
  const QUIET_W = C.QUIET_W; // „Ruhig“: wie Chill, aber ohne Nachtleben und mit etwas Bahn (shared/weights.json)
  // ?t= im Link: Typschlüssel (oder „quiet“) → Person-Felder; unbekannt = null
  const typePerson = t => t === 'quiet' ? { type: 'chill', custom: { ...QUIET_W } } : Object.hasOwn(KIND_W, t) ? { type: 'chill', kind: t } : typeof t === 'string' && Object.hasOwn(PRESETS, t) ? { type: t } : null;
  const isQuiet = p => !!p && p.type === 'chill' && !!p.custom && KEYS.every(k => (p.custom[k] || 0) === QUIET_W[k]);
  const typeKey = p => isQuiet(p) ? 'quiet' : kindOf(p) || p.type;
  const kindText = p => kindOf(p) ? KIND_NAMES[p.kind][2]() : '';
  // Einträge der Typ-Auswahl nach den Voreinstellungen
  const extraTypes = p => [['quiet', t('🤫 Ruhig')], ...Object.entries(KIND_NAMES).map(([k, [icon, name]]) => [k, `${icon} ${name()}`])].map(([k, v]) => `<option value="${k}" ${typeKey(p) === k ? 'selected' : ''}>${v}</option>`).join('');
  function setType(p, key) {
    const q = typePerson(key);
    p.type = q.type; if (p.type2 === p.type || q.kind) delete p.type2;
    delete p.custom; delete p.kind; Object.assign(p, q);
  }
  const deepLink = ({ c, t, i, o }) => `${I.lang() === 'en' ? C.APP_URL.replace('/app', '/en/app') : C.APP_URL}?${[['c', c], ['t', t], ['i', i], ['o', o]].filter(x => x[1]).map(([k, v]) => `${k}=${encodeURIComponent(v)}`).join('&')}`;
  // Lärmproxy 0..100 (100 = ruhig): Bars/Clubs im Umkreis und bis 300 m (R8-B7), Nähe zum Zentrum und (wo erhoben) Hauptstraßen und Gleise.
  const quietScore = a => {
    const far = Math.max(a.norm.party, a.norm.clubs || 0), near = a.barsNear == null ? far : Math.min(1, a.barsNear / NOISE_BARS);
    return Math.round(100 * (1 - Math.min(1, 0.4 * far + 0.25 * near + 0.35 * (1 - Math.min(1, a.centerDist / 3000)) + 0.3 * (a.norm.noise || 0))));
  };
  // Gehzeit: Luftlinie × 1,3 bei 80 m/min
  const walkMin = m => Math.max(1, Math.round(m * 1.3 / 80));
  // I-302: Steckbrief eines Viertels aus den Zahlen (keine KI). norm ist relativ zur Stadt, „viele“ heißt also „viele für diese Stadt“.
  // Höchstens drei Merkmale, das stärkste zuerst, dazu nachts laut/ruhig aus der Ruhe-Schätzung.
  const PERSONA = [['party', 0.6, () => t('viele Bars')], ['clubs', 0.5, () => t('Clubs')], ['chill', 0.6, () => t('viel Grün und Cafés')],
    ['food', 0.6, () => t('viele Restaurants')], ['sights', 0.6, () => t('viele Sehenswürdigkeiten')], ['arts', 0.6, () => t('Bühnen und Kinos')],
    ['shop', 0.6, () => t('gut zum Einkaufen')], ['kids', 0.6, () => t('viel für Kinder')]];
  function persona(a) {
    if (!a || !a.norm) return '';
    const traits = PERSONA.filter(([k, min]) => (a.norm[k] || 0) >= min).sort((x, y) => a.norm[y[0]] - a.norm[x[0]]).slice(0, 3).map(x => x[2]());
    if ((a.norm.party || 0) <= 0.2) traits.push(t('kaum Bars'));
    const q = quietScore(a);
    if (q >= 75) traits.push(t('nachts eher ruhig (geschätzt)'));
    else if (q <= 35) traits.push(t('nachts eher laut (geschätzt)'));
    return traits.join(', ');
  }
  // Wie weit darf ein Wunsch sinken, bis Platz 1 wechselt? Größter Wunsch der Gruppe schrittweise (−10 %) kleiner gerechnet.
  function sensitivity(areas, ppl, fairness = 0.6) {
    const pool = sortAreas(areas, 'fair').slice(0, 60); // gleiche Reihenfolge wie die Liste, auch bei Gleichstand
    if (pool.length < 2 || !ppl.length) return null;
    const k = KEYS.filter(x => meanW(ppl, x) > 0).sort((x, y) => meanW(ppl, y) - meanW(ppl, x))[0];
    if (!k) return null;
    const top = pool[0], first = m => { const pp = ppl.map(p => ({ ...p, w: { ...wOf(p), [k]: wOf(p)[k] * m } })); const [a, b] = sortAreas(pool.map(a => ({ ...a, group: groupScore(a.norm, pp, fairness), src: a })), 'fair'); return b.group.total === a.group.total && m < 1 ? null : a.src; }; // Gleichstand zählt als Wechsel: welche Karte dann vorn steht, ist Zufall
    let lo = 1; // kleinster Faktor, bei dem Platz 1 noch gleich bleibt
    for (let m = 9; m >= 0; m--) { if (first(m / 10) !== top) break; lo = m / 10; }
    const cur = Math.round(meanW(ppl, k) * 10) / 10, min = Math.round(cur * lo * 10) / 10;
    return { top: top.name, key: k, label: lbl(k), cur, min, always: lo === 0, tight: lo === 1 };
  }
  const num1 = dc;
  function sensitivityText(s) {
    if (!s) return '';
    if (s.always) return t('{top} bleibt vorn, auch wenn {label} gar nicht zählt.', s);
    if (s.tight) return t('{top} liegt knapp vorn: Zählt {label} etwas weniger als {cur}, wechselt Platz 1.', { ...s, cur: num1(s.cur) });
    return t('{top} bleibt vorn, solange {label} ≥ {min} (jetzt {cur}).', { ...s, min: num1(s.min), cur: num1(s.cur) });
  }
  // Typ-Wechsel (I-81): „Wenn Tom auf Chill wechselt, gewinnt Gràcia.“ Je Person die vier Grundtypen durchprobiert, höchstens ein Satz
  // je Person und Viertel, insgesamt drei. areas auch mit den per Veto ausgeschlossenen; best = jetziger Platz 1.
  const SWITCH_TYPES = ['chill', 'party', 'sights', 'foodie'];
  function typeSwitches(areas, ppl, fairness, best, r, nights) {
    if (ppl.length < 2 || !best) return [];
    const out = [];
    for (let i = 0; i < ppl.length && out.length < 3; i++) {
      for (const type of SWITCH_TYPES) {
        const { custom, type2, w, ...rest } = ppl[i];
        if (!custom && !type2 && rest.type === type) continue;
        const next = { ...rest, type };
        next.w = root.StayMatch.stayWeights(next, weightsOf(next), nights);
        const group = ppl.map((p, j) => (j === i ? next : p)), total = a => groupScore(a.norm, group, fairness).total;
        const vetoed = a => vetoes(a.norm, group, a.counts, a.nearest, r).length > 0;
        let win = vetoed(best) ? null : best, top = win ? total(win) : -1; // Gleichstand: der bisherige Platz 1 bleibt
        for (const a of areas) { if (a === best || vetoed(a)) continue; const s = total(a); if (s > top) { top = s; win = a; } }
        if (!win || win === best || out.some(x => x.area === win.name)) continue;
        out.push({ name: next.name, type, area: win.name, total: top });
        break;
      }
    }
    return out;
  }
  const switchText = list => list.map(x => t('Wenn {name} auf {type} wechselt, gewinnt {area}.', { name: x.name, type: t(PRESETS[x.type].label).replace(/^\P{L}+/u, ''), area: x.area })).join(' ');
  const switchNote = (esc, ...args) => { const s = switchText(typeSwitches(...args)); return s && ' 🔁 ' + esc(s); };
  // Konfidenz je Viertel: Datendichte im Umkreis und Anteil der Orte mit Namen
  function confidence(a, pois, r = RADIUS.area) {
    let n = 0, named = 0;
    for (const p of pois) if (distM(a, p) <= r) { n++; if (p.name) named++; }
    const share = n ? named / n : 0, level = n < thinMin(r) || share < 0.35 ? 'low' : n < thinMin(r) * 8 / 3 || share < 0.6 ? 'mid' : 'high';
    return { n, named, share: Math.round(share * 100), level, text: t('Datenlage {level}: {n} Orte im Umkreis, {s} % mit Namen', { level: level === 'low' ? t('dünn') : level === 'mid' ? t('mittel') : t('gut'), n, s: Math.round(share * 100) }) };
  }
  // Stadt-Steckbrief als Absatz, nur aus den Zahlen (keine KI)
  function cityStory(name, areas, pois) {
    const ok = areas.filter(a => a.norm && Object.values(a.counts).reduce((x, y) => x + y, 0) >= 10);
    if (ok.length < 3) return '';
    const topOf = k => [...ok].sort((a, b) => b.norm[k] - a.norm[k])[0].name;
    const quiet = [...ok].filter(a => a.nearest.transit != null && a.nearest.transit < 600).sort((a, b) => quietScore(b) - quietScore(a))[0];
    const st = cityStats(ok), named = pois.filter(p => p.name).length, tn = ok.filter(a => a.nearest.transit != null && a.nearest.transit <= 500).length;
    const dens = Math.round(100 * ok.filter(a => a.counts.party >= 20).length / ok.length);
    return t('{name}: {ok} von {all} Viertel haben genug Daten für die Wertung, insgesamt {n} Orte, {pct} % davon mit Namen. ', { name, ok: ok.length, all: areas.length, n: pois.length.toLocaleString(I.locale()), pct: Math.round(100 * named / Math.max(1, pois.length)) })
      + t('Im Schnitt liegen je Viertel {food} Restaurants, {chill} Parks und Cafés und {sights} Sehenswürdigkeiten im Umkreis. ', st)
      + t('Nachtleben bündelt sich rund um {a}{dens}, Sehenswürdigkeiten findest du am dichtesten in {b}, Cafés und Grün in {c}. ', { a: topOf('party'), dens: dens ? t(' (in {n} % der Viertel gibt es mindestens 20 Bars)', { n: dens }) : '', b: topOf('sights'), c: topOf('chill') })
      + t('{n} % der Viertel haben eine Bahnstation in 500 m.', { n: Math.round(100 * tn / ok.length) }) + (quiet ? t(' Ruhig und trotzdem mit Bahn: {name}.', quiet) : '');
  }
  // „Fehlt ein Viertel?“: OSM-Editor (iD) an der Stelle, Vorlage place=neighbourhood
  const osmEditUrl = (lat, lon) => `https://www.openstreetmap.org/edit?editor=id#map=17/${(+lat).toFixed(5)}/${(+lon).toFixed(5)}&presets=place/neighbourhood`;
  // Zeilen der Bildkarte (Canvas-Zeichnung in app-extra.js)
  function shareCardData(a, i, city, ppl) {
    const keys = KEYS.filter(k => ppl.some(p => wOf(p)[k] > 0)).slice(0, 5);
    return { title: `${i + 1}. ${a.name}`, sub: `${city} · ${a.group.total}/100 · ${verdict(a.group.total)}`, bars: keys.map(k => [cl(k), Math.round(a.norm[k] * 100)]), line: summary(a, ppl).slice(0, 70), foot: `staymatch.pro · ${t('Daten: © OpenStreetMap-Mitwirkende (ODbL)')}` };
  }
  Object.assign(root.StayMatch, { annotateAnchor, arrivalMin, arrivalScore, ANCHOR_SHARE, QUIET_W, typePerson, typeKey, kindText, extraTypes, setType, isQuiet, deepLink, quietScore, walkMin, sensitivity, sensitivityText, typeSwitches, switchNote, seasonChanged, applySeason, switchText, offSeason, markSeason, confidence, cityStory, osmEditUrl, shareCardData });
})(typeof window !== 'undefined' ? window : globalThis);
