// StayMatch – bewertet Unterkünfte für dich (oder deine Gruppe). Reine Funktionen, ohne chrome.*.
// Schnittstelle nur erweitert: alle bisherigen Felder von scoreListing/rankListings bleiben.
(function (root) {
  // Kern aus core.js: im Plugin vorher geladen (manifest.json), in Node per require
  const C = root.StayMatchCore || (typeof require === 'function' ? require('./core.js') : null);
  const { distM, RADIUS } = C;
  const I18n = root.StayMatchI18n || (typeof require === 'function' ? require('./i18n.js') : null);
  const t = (k, v) => I18n.t(k, v);
  // Wie core.norm, zusätzlich Artikel weg: "l'Eixample" = "Eixample", "Vila de Gràcia" = "Gracia"
  const norm = s => C.norm(s).replace(/^(vila de|barri de|el barri de|el|la|les|els|l|los|las|le|il|lo|der|die|das)\s+/, '');

  // R5-88: polnischer Ortsfall („w Krakowie“, „na Kazimierzu“, „w Warszawie“) passt zum Grundnamen. Nur für Titel
  // mit polnischer Präposition. Formen mit Lautwechsel („na Starym Mieście“) erkennt das nicht.
  const plMatch = (title, loc, name) => {
    if (!/(?:^|\s)(?:w|we|na)\s/i.test(title || '')) return false;
    const stem = loc.replace(/(?:iu|ie|u|e)$/, '');
    return stem !== loc && stem.length >= 4 && stem === name.replace(/[aeo]$/, '');
  };
  const borderText = area => area.border
    ? t('rank.area.between', { a: area.border[0].name, at: area.border[0].total, b: area.border[1].name, bt: area.border[1].total })
    : t('rank.area.border');
  const NAME_MAX_M = 30000; // Namensabgleich: weiter weg als das ist es eine andere Stadt
  // Weiter als 1,5 km von jedem bewerteten Viertel? Nur mit Koordinaten auf beiden Seiten, sonst wäre der Hinweis geraten.
  const outsideAreas = (listing, areas) => {
    const at = (areas || []).filter(a => a && Number.isFinite(a.lat) && Number.isFinite(a.lon));
    return listing?.lat != null && listing.lon != null && at.length > 0 && at.every(a => distM(listing, a) > RADIUS.match);
  };
  // Viertel-Wert: nächstes Viertel aus dem Viertel-Finder (Koordinaten), sonst Namensabgleich.
  // Namensabgleich: genau gleicher Name zuerst; Teilnamen nur als ganze Wörter und nur mit ≥ 4 Zeichen
  // ("sant" trifft nicht "santa"). Ein Teilname-Treffer zählt direkt, mehrere gelten als "ungefähr" (Mittelwert).
  /**
   * @param {Listing} listing
   * @param {Area[]} allAreas
   * @returns {AreaMatch | null}
   */
  function areaFor(listing, allAreas) {
    // R7: Viertel ohne Wert (total) würden den Passt-Wert zu NaN machen
    const areas = (allAreas || []).filter(a => a && Number.isFinite(a.total));
    if (!areas.length) return null;
    if (listing.lat != null) {
      let best = null, bd = Infinity, next = null, second = Infinity;
      for (const a of areas) { const d = distM(listing, a); if (d < bd) { next = best; second = bd; bd = d; best = a; } else if (d < second) { next = a; second = d; } }
      // R7 E: Airbnb zeigt die Lage nur ungefähr (±500 m): liegt ein zweites Viertel kaum weiter weg, ist der Viertelwert unscharf
      if (best && bd <= RADIUS.match) {
        // R5-111: liegt auch das zweitnächste Viertel im Umkreis, zählt der Wert nach Abstand gewichtet (Name bleibt der des nächsten)
        let total = best.total;
        if (next && second <= RADIUS.match) { const a = 1 / Math.max(bd, 50), b = 1 / Math.max(second, 50); total = Math.round((best.total * a + next.total * b) / (a + b)); }
        // A24: bei Grenzlage beide Viertel mit ihrem eigenen Wert nennen (nur wenn sie verschieden heißen)
        const near = second - bd < 250;
        return { ...best, total, dist: Math.round(bd), ...(near ? { nearBorder: true } : {}), ...(near && next.name !== best.name ? { border: [best, next].map(a => ({ name: a.name, total: a.total })) } : {}) };
      }
    }
    const loc = norm(listing.locality);
    if (loc) {
      // R5-111: mit Koordinaten zählt ein Namenstreffer nur in derselben Gegend (sonst trifft „Mitte“ auch eine andere Stadt)
      const near = listing.lat == null ? areas : areas.filter(a => a.lat == null || a.lon == null || distM(listing, a) <= NAME_MAX_M);
      const exact = near.filter(a => norm(a.name) === loc);
      const word = (hay, needle) => needle.length >= 4 && ` ${hay} `.includes(` ${needle} `);
      const hits = exact.length ? exact : near.filter(a => { const n = norm(a.name); return n && (word(loc, n) || word(n, loc) || plMatch(listing.kind, loc, n)); });
      if (hits.length === 1) return { ...hits[0], dist: null };
      if (hits.length > 1) {
        const avg = k => { const v = hits.map(a => a[k]).filter(Number.isFinite); return v.length ? Math.round(v.reduce((s, x) => s + x, 0) / v.length) : null; };
        // R7: Koordinate = Schwerpunkt der Teilviertel (nicht die des ersten), sonst null
        const ctr = k => { const v = hits.map(a => a[k]).filter(Number.isFinite); return v.length === hits.length ? v.reduce((s, x) => s + x, 0) / v.length : null; };
        return { name: listing.locality, lat: ctr('lat'), lon: ctr('lon'), total: avg('total'), min: avg('min'), minName: null, approx: true, dist: null };
      }
    }
    return null;
  }

  // R5-103: Gehört die gespeicherte Reise zu dieser Suche? Mit Koordinaten entscheidet die Lage, sonst Datum UND Stadt.
  const OTHER_CITY_M = 30000; // weiter als 30 km von allen Vierteln der Reise: andere Stadt
  // Airbnb und Viertel-Finder schreiben Städte je nach Sprache verschieden (nur die Vorab-Städte mit abweichendem Namen)
  const CITY_ALIAS = { lisbon: 'lissabon', lisboa: 'lissabon', rome: 'rom', roma: 'rom', prague: 'prag', praha: 'prag', vienna: 'wien', warsaw: 'warschau', warszawa: 'warschau', brussels: 'brussel', bruxelles: 'brussel', bruessel: 'brussel', antwerp: 'antwerpen', zuerich: 'zurich' };
  const cityName = s => { const n = C.norm(s).replace(/[-_]+/g, ' ').replace(/\s+/g, ' ').trim(); return CITY_ALIAS[n] || n; };
  // Ortsteile aus der Adresse der Suche: /s/Gràcia--Barcelona--Spanien/homes → ['Gràcia', 'Barcelona', 'Spanien']
  function searchPlaces(pathname) {
    const m = String(pathname || '').match(/^\/s\/([^/]+)\//);
    if (!m || m[1] === 'homes') return [];
    let slug = m[1];
    try { slug = decodeURIComponent(slug); } catch {}
    return slug.split(/--|,|~/).map(x => x.replace(/[-_+]+/g, ' ').trim()).filter(Boolean);
  }
  // true = gleiche Stadt, false = andere, null = nicht erkennbar (kein Ort in der Adresse oder in der Reise)
  function sameCity(trip, places) {
    const own = [String(trip.city || '').split(/[,(]/)[0], ...(trip.areas || []).map(a => a?.name || '')].map(cityName).filter(Boolean);
    if (!trip.city || !places.length) return null;
    const word = (a, b) => ` ${a} `.includes(` ${b} `);
    return places.map(cityName).some(p => own.some(o => p === o || word(p, o) || word(o, p)));
  }
  /**
   * @param {Trip | null | undefined} trip
   * @param {{ checkin?: string | null, listings?: Listing[], pathname?: string }} [search]
   */
  function tripFits(trip, { checkin, listings, pathname } = {}) {
    if (!trip) return false;
    const sameDate = !!checkin && checkin === trip.checkin;
    const areas = (trip.areas || []).filter(a => a && Number.isFinite(a.lat) && Number.isFinite(a.lon));
    const points = (listings || []).filter(l => l.lat != null && l.lon != null);
    if (areas.length && points.length) {
      let nearest = Infinity;
      for (const p of points) for (const a of areas) nearest = Math.min(nearest, distM(p, a));
      if (nearest <= RADIUS.match) return true;
      return nearest <= OTHER_CITY_M && sameDate;
    }
    return sameDate && sameCity(trip, searchPlaces(pathname)) !== false;
  }

  // Bayes-Mittel: 5,0 bei 3 Bewertungen zählt weniger als 4,9 bei 300
  // R7: Prior = Notenmedian der Seite (rankListings), sonst 4,6
  const clamp01 = x => Math.max(0, Math.min(1, x));
  function bayes(value, count, prior) {
    const m = 20, n = count || 0;
    return (value * n + prior * m) / (n + m);
  }
  // R7-503: Bayes-Sterne (wie in ratingScore), damit wenige Bewertungen nicht so viel zählen
  const bayesStars = (value, count) => bayes(value, count, 4.6);
  // R5-104: spread = { lo, hi } sind das 10. und 90. Perzentil der Seite. Dann zählt zur festen Skala zur Hälfte
  // die Lage in der Seite (sonst liegen 4,7 bis 4,95 fast gleichauf). Die Mindestbreite hält winzige Abstände klein.
  const MIN_SPREAD = 0.2;
  function ratingScore(value, count, prior = 4.6, spread = null) {
    if (value == null) return null;
    const bay = bayes(value, count, prior);
    const fixed = clamp01((bay - 4.2) / 0.75);
    if (!spread) return fixed;
    const rel = clamp01(0.5 + (bay - (spread.lo + spread.hi) / 2) / Math.max(MIN_SPREAD, spread.hi - spread.lo));
    return (fixed + rel) / 2;
  }
  // R7-549: viele Bewertungen beim Gastgeber und insgesamt gute Note (z. B. 900 mit 4,9)
  const experiencedHost = (reviews, rating) => reviews >= 50 && ratingScore(rating, reviews) >= 0.6;
  const percentile = (sorted, q) => {
    const i = (sorted.length - 1) * q, lo = Math.floor(i);
    return sorted[lo] + (sorted[Math.ceil(i)] - sorted[lo]) * (i - lo);
  };

  // R6-135: gespeichert wird nur, wie viele Bewertungstexte gelesen wurden und wie viele davon doppelt sind
  // R7-537: mono = kurz und nur eine Sprache; hints.js lädt nach rank.js, darum erst beim Aufruf holen
  const reviewDupStats = texts => ({ n: texts.length, dup: texts.length - new Set(texts.map(x => norm(x))).size,
    ...(root.StayMatchHints?.monoShort(texts) ? { mono: true } : {}) });

  // Nr. 201: grobe Heuristik, KEIN Beweis. Nur ein Hinweis zum Gegenprüfen.
  function fakeReviewHint(l) {
    if (l.rating == null) return null;
    const n = l.reviewCount || 0;
    const s = Array.isArray(l.reviewTexts) ? reviewDupStats(l.reviewTexts) : l.reviewDup;
    const hint = l.rating >= 4.95 && n > 0 && n < 8 ? t('rank.fake.top', { n }) : s && s.n >= 6 && s.dup / s.n >= 0.3 ? t('rank.fake.dup') : null;
    // R7-537: eine Sprache und kurze Texte verstärken einen Verdacht, lösen aber allein keinen aus
    return hint && s?.mono ? `${hint}. ${t('rank.fake.mono')}` : hint;
  }

  // IDEEN 291: weniger als halb so teuer wie die Seite und kaum Bewertungen. Zimmer und Schlafsäle sind immer billig und zählen nicht.
  const TOO_CHEAP = 0.5, PROVEN = 5;
  function tooCheapHint(l, ctx) {
    const med = ctx.medianNight?.[normCur(l.currency) || '€'], pn = l.priceImplausible || l.monthly || l.multiUnit ? null : perNight(l, ctx.nights);
    const room = String(l.kind || l.title || '');
    if (!med || !pn || pn >= med * TOO_CHEAP || PRIVATE_ROOM.test(room) || SHARED_ROOM.test(room) || ROOM_ONLY.test(room)) return null;
    const unproven = l.reviewCount != null ? l.reviewCount < PROVEN : !!l.isNew;
    return unproven ? t('rank.tooCheap', { pct: Math.round((1 - pn / med) * 100) }) : null;
  }

  // Nr. 291: Betrugsmuster als vorsichtige Warnung; erwartet die Funktion scamSignals aus parse.js oder eigene Liste
  // Gespeicherte Warnungen behalten die Sprache, in der sie entstanden sind: beide Anfänge erkennen
  const isScamWarning = w => Object.values(I18n.DICT).some(d => d['rank.scam'] && String(w).startsWith(d['rank.scam'].split('{s}')[0]));
  function scamWarnings(l) {
    return (l.scamSignals || []).map(s => t('rank.scam', { s }));
  }

  // R6-125: ab diesem Preis-Wert gilt „im Budget“ (Filter, Zähler, keine Warnung): das ist bis etwa 2 % über dem Budget
  const PRICE_OK = 0.75;
  function priceScore(total, budget, lux) {
    if (total == null || !budget) return null;
    const r = total / budget;
    // R6-5: Wunsch „Luxus“: am besten bei 80–100 % des Budgets, günstig bleibt ab 0,75 (also nie „über Budget“);
    // drüber fällt sie steil auf die normale Kurve zurück
    if (lux) return r <= 0.8 ? 0.75 + 0.25 * (r / 0.8) ** 2 : r <= 1 ? 1 : Math.max(priceScore(total, budget), 1 - (r - 1) * 10);
    // stetig: sehr günstig 0,8 (evtl. Haken) → ideal bei 50 % → 0,8 am Budget → drüber schnell schlechter
    if (r <= 0.5) return 0.8 + 0.4 * r;
    if (r <= 1) return 1 - (r - 0.5) * 0.4;
    return Math.max(0, 0.8 - (r - 1) * 2.5);
  }

  // R6-61: ohne Budget zählt die Lage im Seitenpreis (Nachtpreise derselben Währung, aufsteigend sortiert):
  // günstigste 1, teuerste 0,3. Gleiche Preise bekommen denselben Wert, auch am Rand.
  function quantileScore(price, sorted) {
    if (price == null || !sorted) return null;
    const below = sorted.filter(v => v < price).length, above = sorted.filter(v => v > price).length;
    const q = below + above ? below / (below + above) : 0.5;
    return 1 - 0.7 * q;
  }

  // Schlafplätze: getypte Betten (Doppelbett = 2) wenn bekannt, sonst Bettenzahl. Schlafzimmer zählen NICHT als Betten.
  // R7 E: ownBed = jede Person will ein eigenes Bett (Freundesgruppen): dann zählt die Bettenzahl, Doppelbett = 1
  // R7-579: kids = Kinder der Airbnb-Suche (dort 2 bis 12 Jahre): zwei dürfen sich auch bei „eigenes Bett“ ein Doppelbett teilen
  function bedScore(l, people, ownBed, kids, couples) {
    if (!people) return null;
    // R6-94: die Höchstzahl an Gästen ist die Obergrenze; reichen die Gäste und sind die Betten unbekannt, passt es
    if (l.maxGuests != null && l.maxGuests < people) return 0.25;
    if (couples && people === 4 && !ownBed) {
      if (couplesGap(l)) return 0.25;
      if (l.bedrooms >= 2 && l.bedKinds?.double >= 2) return 1;
    }
    return byBeds(l, people, ownBed, kids) ?? (l.maxGuests >= people && !(ownBed && people >= 2) ? 1 : null);
  }
  // R7-569: zwei Paare brauchen zwei Doppelbetten in zwei Schlafzimmern. 'rooms' | 'beds' | null (passt oder unbekannt).
  // Türen lassen sich aus den Zahlen nicht prüfen (Durchgangszimmer meldet extras.passRoom auf der Unterkunftsseite).
  function couplesGap(l) {
    if (l.bedrooms != null && l.bedrooms < 2) return 'rooms';
    if (l.beds != null && l.beds < 2) return 'beds';
    const k = l.bedKinds;
    // Nur wenn jedem Bett eine Art zugeordnet ist, sagt die Zahl der Doppelbetten etwas aus
    if (k && (k.double || 0) < 2 && Object.values(k).reduce((s, v) => s + v, 0) >= (l.beds ?? 0)) return 'beds';
    return null;
  }
  function byBeds(l, people, ownBed, kids) {
    if (ownBed && people >= 2) {
      // R8: Schlafsofa zählt überall halb (wie realSleeps)
      const n = l.bedKinds ? Object.entries(l.bedKinds).reduce((s, [k, v]) => s + (k === 'bunk' ? 2 : k === 'sofa' ? 0.5 : 1) * v, 0) : l.beds;
      if (n == null) return null;
      const places = n + Math.min(+l.bedKinds?.double || 0, Math.floor((kids || 0) / 2));
      return places >= people ? 1 : places * 1.5 >= people ? 0.65 : 0.25;
    }
    // R5-106: ein Paar teilt sich ein Bett
    // R8: nur ohne bekannte Bettarten; „1 Einzelbett“ für zwei ist kein volles Bett
    const sl = l.bedKinds ? realSleeps(l) : l.sleeps;
    if (people <= 2 && sl == null && l.beds >= 1) return 1;
    if (sl != null) {
      if (sl >= people) return 1;
      return sl * 1.5 >= people ? 0.65 : 0.25;
    }
    if (l.beds == null) return null; // unbekannt (auch wenn nur Schlafzimmer bekannt), nicht 0
    if (l.beds >= people) return 1;
    if (l.beds * 2 >= people) return 0.65; // Doppelbetten teilen
    return 0.25;
  }

  // Preis pro Nacht der Unterkunft (aus Gesamtpreis oder Nachtpreis), null wenn nicht bestimmbar
  function perNight(l, nights) {
    if (l.totalPrice == null || l.monthly) return null; // R5-92: ein Monatspreis ist kein Nachtpreis
    if (!l.isTotal) return l.totalPrice;
    return nights ? l.totalPrice / nights : null;
  }
  // Gesamtpreis für die Reise, null wenn nicht bestimmbar (Nachtpreis ohne Nächtezahl)
  function tripTotal(l, nights) {
    if (l.totalPrice == null || l.monthly) return null;
    if (l.isTotal) return l.totalPrice;
    return nights ? l.totalPrice * nights : null;
  }

  // Budget für die aktuelle Suche: pro Nacht × aktuelle Nächte; sonst Gesamtbudget, auf die aktuelle
  // Nächtezahl umgerechnet, falls die Reise andere Nächte hatte (ctx.tripNights).
  function effectiveBudget(ctx) {
    if (ctx.budgetPerNight && ctx.nights) return ctx.budgetPerNight * ctx.nights;
    if (ctx.budget && ctx.tripNights && ctx.nights && ctx.tripNights !== ctx.nights) return ctx.budget / ctx.tripNights * ctx.nights;
    return ctx.budget || null;
  }

  // R7-642: Budget-Topf über Etappen. pot = { total (€), nights, from (YYYY-MM-DD) }; gebucht = Etappen ab „from“.
  // Was in früheren Etappen übrig blieb (oder fehlt), verteilt sich auf die restlichen Nächte.
  // Die gesuchte Etappe selbst (gleiche Anreise) zählt nicht als ausgegeben. null: Topf gilt hier nicht.
  /** @param {{ total?: number, nights?: number, from?: string } | null | undefined} pot
   * @param {any[] | null | undefined} items
   * @param {{ checkin?: string, nights?: number }} [trip] */
  function potBudget(pot, items, { checkin, nights } = {}) {
    if (!(pot?.total > 0 && pot.nights > 0 && nights > 0) || !checkin || (pot.from && checkin < pot.from)) return null;
    let spent = 0, booked = 0, unknown = 0;
    for (const { booked: b } of items || []) {
      if (!b || !b.checkin || b.checkin === checkin || (pot.from && b.checkin < pot.from)) continue;
      const eur = b.total > 0 && b.nights > 0 ? convertCurrency(b.total, b.currency || '€', '€') : null;
      if (eur == null) { unknown++; continue; }
      spent += eur; booked += b.nights;
    }
    const rest = pot.total - spent, restNights = pot.nights - booked;
    if (restNights <= 0 || rest <= 0) return { budget: null, rest: Math.round(rest), saved: 0, unknown };
    return { budget: Math.round(rest / restNights * Math.min(nights, restNights)), rest: Math.round(rest),
      saved: Math.round(pot.total / pot.nights * booked - spent), unknown };
  }

  // Personenzahl: Wert auf der Airbnb-Seite (ctx.adults) hat Vorrang vor der Gruppe, Abweichung wird gemeldet
  function resolvePeople(ctx) {
    const trip = ctx.people || null, adults = ctx.adults || null;
    if (adults && trip && adults !== trip) return { people: adults, source: 'airbnb', mismatch: { trip, airbnb: adults } };
    return { people: adults || trip || null, source: adults ? 'airbnb' : trip ? 'trip' : null, mismatch: null };
  }

  // Art einer Unterkunft fürs Geschmacksprofil: 'room' | 'villa' | 'loft' | 'whole' | null (unbekannt).
  // Erst die Art, freier Titel nur ohne Art.
  function kindGroup(l) {
    const k = String(l.kind || l.title || '');
    if (PRIVATE_ROOM.test(k) || SHARED_ROOM.test(k) || ROOM_ONLY.test(k)) return 'room';
    if (/\bvilla\b/i.test(k)) return 'villa';
    if (/\bloft\b/i.test(k)) return 'loft';
    return WHOLE_PLACE.test(k) ? 'whole' : null;
  }
  const curOf = i => normCur(i.currency) || '€'; // R7: „EUR“ = „€“
  const priceByCurrency = items => {
    const out = {};
    for (const cur of new Set(items.map(curOf))) {
      const m = median(items.filter(i => curOf(i) === cur).map(i => i.pricePerNight).filter(Boolean));
      if (m) out[cur] = m;
    }
    return out;
  };

  // R6-119: Abzüge aus 👎. Was auch bei 👍 vorkommt, zählt nicht als Abneigung.
  function dislikeProfile(items, liked) {
    const bad = (items || []).filter(i => i.vote === -1);
    if (!bad.length) return {};
    const goodPlaces = new Set(liked.map(i => norm(i.locality || ''))), goodKinds = new Set(liked.map(kindGroup));
    return {
      dislikedLocalities: [...new Set(bad.map(i => i.locality).filter(x => x && !goodPlaces.has(norm(x))))],
      dislikedPricePerNightByCurrency: priceByCurrency(bad),
      dislikedKinds: [...new Set(bad.map(kindGroup).filter(k => k && !goodKinds.has(k)))],
    };
  }

  // R6-120: Arten der 👍-Unterkünfte und Anteil mit Luxus (aus Art, Titel, Plaketten)
  function kindProfile(liked) {
    const kinds = {};
    for (const i of liked) { const k = kindGroup(i); if (k) kinds[k] = (kinds[k] || 0) + 1; }
    return { kinds, luxShare: liked.filter(i => luxuryCalc(i).state === true).length / liked.length };
  }
  // Zimmer gegen ganze Unterkunft (±0,1), dazu +0,1 für gemochte Villen/Lofts und für Luxus
  function kindScore(l, taste) {
    let s = 0;
    const g = kindGroup(l), known = Object.values(taste.kinds || {}).reduce((a, b) => a + b, 0);
    if (g && known) {
      const rooms = taste.kinds.room || 0, same = (g === 'room' ? rooms : known - rooms) / known;
      if (same >= 0.6) s += 0.1; else if (!same) s -= 0.1;
      if ((g === 'villa' || g === 'loft') && (taste.kinds[g] || 0) / known >= 0.3) s += 0.1;
    }
    if (taste.luxShare >= 0.5 && luxuryCalc(l).state === true) s += 0.1;
    return s;
  }

  // Geschmacksprofil aus bewerteten Unterkünften. Median statt Minimum (ein 👍 bei 4,2 senkt sonst alles).
  // items: [{ vote, rating, locality, pricePerNight, currency }]. Profil je Währung.
  // R5-178: der Rückblick nach der Reise wiegt mehr als die Stimme davor („teils“ ändert nichts)
  const tasteVote = i => i.retro?.fit === 1 || i.retro?.fit === -1 ? i.retro.fit : i.vote;
  // R7-597: jedes Wunsch-Profil hat eigenen Geschmack. Stimmen ohne Profil zählen in allen.
  const tasteItemsFor = (items, profile) => (items || []).filter(i => !profile || !i.tasteProfile || i.tasteProfile === profile);
  function buildTaste(all, profile) {
    const items = tasteItemsFor(all, profile);
    const rated = (items || []).map(i => i.retro ? { ...i, vote: tasteVote(i) } : i);
    const liked = rated.filter(i => i.vote === 1);
    if (!liked.length) return null;
    const mr = median(liked.map(i => i.rating).filter(Boolean));
    return {
      likedCount: liked.length,
      avgPricePerNightByCurrency: priceByCurrency(liked), // R7: nur noch je Währung (das alte Feld nahm irgendeine)
      minRating: mr != null ? mr - 0.05 : null,
      localities: [...new Set(liked.map(i => i.locality).filter(Boolean))],
      ...kindProfile(liked),
      ...dislikeProfile(rated, liked),
    };
  }

  // R7-650: gelernte Schlüsse, die du im Popup gestrichen hast ('price', 'rating', 'kind', 'lux', 'dislike'), zählen nicht
  function dropTaste(taste, off) {
    if (!taste || !off?.length) return taste;
    const out = { ...taste }, has = k => off.includes(k);
    if (has('price')) out.avgPricePerNightByCurrency = {};
    if (has('rating')) out.minRating = null;
    if (has('kind')) out.kinds = {};
    if (has('lux')) out.luxShare = 0;
    if (has('dislike')) for (const k of ['dislikedLocalities', 'dislikedPricePerNightByCurrency', 'dislikedKinds']) delete out[k];
    return out;
  }
  // Was das Profil über die Art weiß (dieselben Schwellen wie in kindScore)
  function learnedKinds(taste) {
    const k = taste?.kinds || {}, known = Object.values(k).reduce((a, b) => a + b, 0);
    if (!known) return [];
    const rooms = (k.room || 0) / known;
    return [rooms >= 0.6 ? 'room' : rooms <= 0.4 ? 'whole' : null, ...['villa', 'loft'].filter(g => (k[g] || 0) / known >= 0.3)].filter(Boolean);
  }

  // R7-574: Geschmack eines Partners aus dessen JSON-Export. Nur 👍 und nur die Felder, die buildTaste liest.
  const TASTE_FIELDS = ['id', 'vote', 'rating', 'locality', 'pricePerNight', 'currency', 'kind', 'title', 'badges'];
  const partnerItems = entries => (entries || []).filter(i => i.vote === 1).slice(0, 500).map(i => Object.fromEntries(TASTE_FIELDS.filter(f => i[f] != null).map(f => [f, i[f]])));
  // Beide 👍-Listen für ein gemeinsames Profil; die eigene Liste bleibt unverändert. Was beide mögen, zählt einmal.
  function mergeTaste(own, partner) {
    const mine = new Set((own || []).filter(i => i.vote === 1).map(i => i.id));
    return [...(own || []), ...(partner || []).filter(i => i.vote === 1 && !mine.has(i.id))];
  }

  // R7-575: Wo zwei Profile (buildTaste) auseinanderliegen. Je Merkmal { key, a, b }: a = was nur/eher für a gilt, b für b.
  // Orte: nur die, die im anderen Profil fehlen. Preis: ab 25 % Abstand in derselben Währung. Art: die häufigste. Luxus: nur eine Seite überwiegend.
  const topKind = p => Object.entries(p.kinds || {}).sort((x, y) => y[1] - x[1])[0]?.[0] || null;
  function tasteDiff(a, b) {
    if (!a || !b) return [];
    const out = [], only = (x, y) => x.localities.filter(l => !y.localities.some(m => norm(m) === norm(l))).slice(0, 3);
    const pa = only(a, b), pb = only(b, a);
    if (pa.length && pb.length) out.push({ key: 'places', a: pa, b: pb });
    for (const [cur, v] of Object.entries(a.avgPricePerNightByCurrency)) {
      const w = b.avgPricePerNightByCurrency[cur];
      if (w && Math.max(v, w) / Math.min(v, w) >= 1.25) out.push({ key: 'price', cur, a: Math.round(v), b: Math.round(w) });
    }
    const ka = topKind(a), kb = topKind(b);
    if (ka && kb && ka !== kb) out.push({ key: 'kind', a: ka, b: kb });
    if ((a.luxShare >= 0.5) !== (b.luxShare >= 0.5)) out.push({ key: 'lux', a: a.luxShare >= 0.5, b: b.luxShare >= 0.5 });
    return out;
  }

  // Preisanteil: Nachtpreis vergleichen, nicht doppelt durch Nächte teilen; je Währung
  function tasteScore(l, taste) {
    if (!taste || !taste.likedCount) return null;
    let s = 0.5;
    const cur = normCur(l.currency) || '€';
    const ref = taste.avgPricePerNightByCurrency?.[cur];
    const ppn = perNight(l, l.nights);
    if (ref && ppn) { const r = ppn / ref; s += r < 1.25 && r > 0.6 ? 0.2 : -0.1; }
    if (taste.localities?.length && l.locality && taste.localities.some(x => norm(x) === norm(l.locality))) s += 0.2;
    if (taste.minRating && l.rating && l.rating >= taste.minRating) s += 0.1;
    s += kindScore(l, taste);
    // R6-119: 👎-Viertel, -Preisband (±15 %, nicht auch das gemochte) und -Art
    if (l.locality && taste.dislikedLocalities?.some(x => norm(x) === norm(l.locality))) s -= 0.2;
    const badRef = taste.dislikedPricePerNightByCurrency?.[cur];
    const near = v => v && ppn && Math.abs(ppn / v - 1) <= 0.15;
    if (near(badRef) && !near(ref)) s -= 0.1;
    if (taste.dislikedKinds?.includes(kindGroup(l))) s -= 0.1;
    return Math.max(0, Math.min(1, s));
  }

  // Basisgewichte. Geschmack 5 % → 10 %: Die Landingpage verspricht, dass das Plugin den Geschmack lernt;
  // bei 5 % bewegte er die Wertung höchstens ±2,5 Punkte (Nr. 547). Jetzt bis ca. ±5.
  const WEIGHTS = { area: 0.3, rating: 0.2, price: 0.2, wishes: 0.2, beds: 0.12, taste: 0.10 };

  const NO_DATA_SCORE = 40;
  const FEW_REVIEWS = 10;

  // Direkt-Modus: Wünsche an die Unterkunft, die sich schon auf der Suchseite prüfen lassen.
  // check liefert true (passt), false (passt nicht) oder null (unbekannt).
  // Labels als Getter: Sprache gilt erst zur Anzeigezeit (nicht beim Laden des Moduls)
  const WISHES = {
    whole: { get label() { return t('rank.wish.whole.label'); }, get ok() { return t('rank.wish.whole.ok'); }, get no() { return t('rank.wish.whole.no'); }, check: (l, ctx) => {
      const k = l.kind || l.title || ''; // erst die Art, freier Titel nur ohne Art („2 Schlafzimmer in …“)
      return PRIVATE_ROOM.test(k) || SHARED_ROOM.test(k) || ROOM_ONLY.test(k) ? false : WHOLE_PLACE.test(k) || ctx?.wholeOnly ? true : null; // R5-93: die Suche filtert schon auf ganze Unterkünfte
    } },
    trusted: { get label() { return t('rank.wish.trusted.label'); }, get ok() { return t('rank.wish.trusted.ok'); }, get no() { return t('rank.wish.trusted.no'); }, check: l => isTrusted(l) },
    reviews: { get label() { return t('rank.wish.reviews.label'); }, get ok() { return t('rank.wish.reviews.ok'); }, get no() { return t('rank.wish.reviews.no'); }, check: l => l.reviewCount == null ? null : l.reviewCount >= 20 },
    luxury: { get label() { return t('rank.wish.luxury.label'); }, ok: (l, ctx) => { const w = luxuryInfo(l, ctx).words; return w.length ? t('rank.wish.luxury.okWords', { w: w.slice(0, 3).join(', ') }) : t('rank.wish.luxury.ok'); }, get no() { return t('rank.wish.luxury.no'); },
      check: (l, ctx) => luxuryInfo(l, ctx).state },
    private: { get label() { return t('rank.wish.private.label'); }, ok: null, get no() { return t('rank.wish.private.no'); }, check: l => l.pro === true ? false : null }, // „privat“ ist nie sicher
  };
  function wishScore(l, wishes, ctx) {
    const hit = [], miss = [], fromPage = []; // fromPage: Treffer und Fehltreffer, die aus der Unterkunftsseite stammen (R7-703)
    let less = 0; // Abzug von den Treffern: Luxus zählt nach Stufe (0,85 bis 1), nicht nur ja/nein
    for (const k of (wishes || []).filter(k => WISHES[k])) {
      const r = WISHES[k].check(l, ctx);
      const ok = typeof WISHES[k].ok === 'function' ? WISHES[k].ok(l, ctx) : WISHES[k].ok;
      const paged = k === 'luxury' && !!ctx?.known?.get?.(l.id)?.luxuryAmenities?.length;
      if (r === true && ok) { if (paged) fromPage.push(ok); hit.push(ok); if (k === 'luxury') less += 0.5 - luxuryInfo(l, ctx).level / 2; }
      else if (r === false) miss.push(WISHES[k].no);
    }
    // R7 E: Ausstattungs-Wünsche (extras.js) zählen nur für Unterkünfte, deren Seite du geöffnet hast
    const XW = root.StayMatchExtras?.EXTRA_WISHES || {};
    for (const k of (wishes || []).filter(k => XW[k] && !WISHES[k])) {
      const x = ctx?.known?.get?.(l.id)?.extra;
      // R7-603: mit Assistenzhund ist „keine Haustiere“ kein Nachteil
      const r = k === 'pets' && root.StayMatchExtras.assistance(wishes) && XW[k].check(x, l) === false ? null : XW[k].check(x, l);
      if (r === true) { hit.push(XW[k].ok); fromPage.push(XW[k].ok); } else if (r === false && XW[k].no) { miss.push(XW[k].no); fromPage.push(XW[k].no); }
    }
    const known = hit.length + miss.length;
    return { value: known ? (hit.length - less) / known : null, hit, miss, fromPage };
  }
  // Wünsche, die sich erst auf der Unterkunftsseite aus Bewertungs-Stichworten prüfen lassen
  // [Anzeigename, Kennungen]: Index 0 ist ein Getter (Sprache zur Anzeigezeit)
  const reviewWish = (key, keys) => { const a = [null, keys]; Object.defineProperty(a, 0, { get: () => t(key), enumerable: true }); return a; };
  // R7-112: je Wunsch die Kennungen der Warnungen aus hints.js (unabhängig von der Sprache)
  const REVIEW_WISHES = {
    quiet: reviewWish('rank.rw.quiet', ['laut', 'street', 'nightclub', 'thinwalls', 'Baustelle', 'earplugs', 'ruhig', 'Klimaanlage laut']),
    clean: reviewWish('rank.rw.clean', ['schmutzig', 'sauber', 'Geruch/Feuchtigkeit']),
    wifi: reviewWish('rank.rw.wifi', ['WLAN', 'WLAN defekt']),
    aircon: reviewWish('rank.rw.aircon', ['noac', 'Klimaanlage laut']),
    stairs: reviewWish('rank.rw.stairs', ['Treppen', 'noelevator']),
    bed: reviewWish('rank.rw.bed', ['Bett unbequem', 'Matratze schlecht']),
    asListed: reviewWish('rank.rw.asListed', ['anders als im Inserat']),
  };
  // hints.js wird im Browser nach rank.js geladen, deshalb erst beim Aufruf holen
  const H = () => root.StayMatchHints || (require('./hints.js'), root.StayMatchHints);
  // R7-519: Airbnbs Teilnote (von der Unterkunftsseite) schlägt den Wunsch „sauber“, auch ohne Klage im Text
  const CLEAN_MIN = 4.6;
  function reviewConflicts(hints, wishes, sub) {
    const out = [];
    for (const k of wishes || []) {
      if (k === 'clean' && sub?.clean != null && sub.clean < CLEAN_MIN) out.push(t('rank.rw.subClean', { v: sepNum(sub.clean, 1) }));
      const w = REVIEW_WISHES[k]; if (!w || !hints?.length) continue;
      const bad = H().findWarning(hints, w[1]);
      if (bad) out.push(t('rank.rw.conflict', { w: w[0], bad: bad.replace('⚠️ ', '') }));
    }
    return out;
  }
  // Nr. 653: Bei großen Gruppen zählen Betten mehr, bei Paaren/Solo weniger. Summe wird ohnehin neu normiert.
  function weightsFor(people, wishes) {
    const w = { ...WEIGHTS };
    if ((wishes || []).includes('luxury')) w.wishes = 0.3; // wer Luxus will, soll ihn in der Wertung merken
    if (people >= 6) w.beds = 0.22; else if (people >= 4) w.beds = 0.15; else if (people && people <= 2) w.beds = 0.08;
    return w;
  }

  // Luxus: starke Stichwörter genügen allein, schwache zählen erst zu zweit oder mit hoher Preislage
  const LUX_STRONG = /luxus|luxur|lujo|lusso|luxueux|penthouse|\bvilla\b|mansion|manoir|herrenhaus|\briad\b|palazzo|schloss|ch[aâ]teau|yacht|boutique[- ]?hotel|infinity|rooftop|dachterrasse|privatpool|private pool|piscine priv|whirlpool|jacuzzi|butler|concierge|beachfront|oceanfront|seafront|strandnah|meerblick|seeblick|sea view|ocean view|[áa]tico|attico|ski-in\b|ski in[ /&-]+(?:ski[- ]?)?out/i;
  // „manor“, „estate“, „finca“, „chef“ sind mehrdeutig (Straßenname, ital. „Sommer“, Landhaus, „der Chef“): nur schwach
  const LUX_WEAK = /\bmanor\b|(?<!real )\bestate\b|\bfinca\b|\bchef\b|\bresort\b|\bboutique\b(?![- ]?hotel)|\bsuite\b|\bspa\b|sauna|\bpool\b|duplex|maisonette/i;
  const LUX_SOFT = /premium|designer|exklusiv|exclusive|prestige|skyline|panorama|k[üu]stenlage|waterfront/i; // Werbewörter, auch bei billigen Zimmern
  // R6-14: Sterne-Zahl im Titel (Ziffer, Zahlwort, „5*“ oder ⭐-Reihe). „5-Sterne-Bewertung“ oder „5-star host“ meint keine Hotel-Klasse.
  const STAR_WORD = { drei: 3, three: 3, trois: 3, tres: 3, tre: 3, vier: 4, four: 4, quatre: 4, cuatro: 4, quattro: 4, 'f\u00fcnf': 5, fuenf: 5, five: 5, cinq: 5, cinco: 5, cinque: 5 };
  const STAR_RE = new RegExp(`(?<![\\p{L}\\d.,])(?:([3-5])(?:\\s?\\*(?![\\d*])|[- ]?(?=[sée]))|(${Object.keys(STAR_WORD).join('|')})[- ](?=[sée]))(?:(?<=\\*)|(?:sterne|stars?|étoiles?|estrellas?|estrelas?|stelle)(?![\\p{L}]))(?![- ]?(?:bewert|review|rating|rated|host|gastgeber|note))|(?:(?:⭐|★)\\uFE0F?){3,}`, 'iu');
  function titleStars(txt) {
    const m = String(txt || '').match(STAR_RE);
    if (!m) return null;
    const n = m[1] ? +m[1] : m[2] ? STAR_WORD[m[2].toLowerCase()] : (m[0].match(/⭐|★/gu) || []).length;
    return n >= 3 && n <= 5 ? { n, word: m[0].trim() } : null;
  }
  // Treffer-Wörter für die Anzeige, ohne Doppelungen und in Originalschreibweise des Titels
  // R7: eine Stelle für „Superhost oder Gäste-Favorit“ (vorher dreimal dieselbe Regex)
  // Plakette zur Anzeige: „Gäste-Favorit“ ist die interne Kennung, angezeigt wird sie in der Sprache der Oberfläche
  const badgeLabel = b => (/^g[äa]ste-?favorit$/i.test(String(b)) ? t('rank.badge.fav') : /^(?:seltener fund|rare find)$/i.test(String(b)) ? t('rank.badge.rare') : b);
  const isTrusted = l => (l.badges || []).some(b => /favorit|superhost/i.test(b));
  const GLOBAL_RE = new Map(); // R7: globale Fassung je Muster nur einmal bauen
  const hits = (re, txt) => { let g = GLOBAL_RE.get(re); if (!g) GLOBAL_RE.set(re, g = new RegExp(re.source, 'gi')); g.lastIndex = 0; const out = []; for (const m of txt.matchAll(g)) { const w = m[0].trim(); if (w && !out.some(x => x.toLowerCase() === w.toLowerCase())) out.push(w); } return out; };
  // state: true = Luxus erkannt, false = klar kein Luxus (Zimmer), null = unbekannt (nie geraten)
  // R7: je Unterkunft und Kontext nur einmal rechnen (check, ok und rankListings fragen alle)
  // R8: Schlüssel = Kontext + Id (scoreListing rechnet mit einer Kopie von l: Objekt-Schlüssel griff daneben)
  const LUX_MEMO = new WeakMap();
  function luxuryInfo(l, ctx) {
    if (!ctx || typeof ctx !== 'object') return luxuryCalc(l, ctx);
    let byId = LUX_MEMO.get(ctx);
    if (!byId) LUX_MEMO.set(ctx, byId = { ids: new Map(), objs: new WeakMap() });
    const hit = l.id != null ? byId.ids.get(l.id) : byId.objs.get(l);
    const k = `${l.kind}|${l.title}|${(l.badges || []).join()}|${l.totalPrice}|${l.isTotal}|${(ctx.known?.get?.(l.id)?.luxuryAmenities || []).join()}`;
    if (hit && hit.k === k) return hit.v;
    const v = luxuryCalc(l, ctx);
    const rec = { k, v };
    if (l.id != null) byId.ids.set(l.id, rec); else byId.objs.set(l, rec);
    return v;
  }
  const AM_IN_TITLE = { sauna: /sauna/i, whirlpool: /whirlpool|jacuzzi/i, seaview: /meerblick|sea view|ocean view/i, concierge: /concierge/i };
  function luxuryCalc(l, ctx) {
    const txt = `${l.kind || ''} ${l.title || ''}`;
    const room = String(l.kind || l.title || ''); // R6-118: freier Titel nur ohne Art („Hostel-Feeling“ macht keine Wohnung zum Schlafsaal)
    if (PRIVATE_ROOM.test(room) || SHARED_ROOM.test(room)) return { state: false, words: [], level: 0 };
    const soft = hits(LUX_SOFT, txt), strong = hits(LUX_STRONG, txt), weak = hits(LUX_WEAK, txt).filter(w => !strong.some(x => x.toLowerCase().includes(w.toLowerCase()))); // „private pool“ nicht noch als „pool“ zählen
    const badge = (l.badges || []).some(b => /luxe|luxury|luxus/i.test(b));
    // R6-7: „Plus“ zählt wie ein starkes Wort, „Seltener Fund“ sagt nur etwas über die Nachfrage (wie ein Werbewort)
    // R6-14: 5 Sterne genügen allein, 4 Sterne zählen wie ein schwaches Wort
    const stars = titleStars(txt);
    if (stars?.n === 5) strong.push(stars.word); else if (stars?.n === 4) weak.push(stars.word);
    if ((l.badges || []).some(b => /^(?:airbnb )?plus$/i.test(b)) && !strong.includes('Plus')) strong.push('Plus');
    if ((l.badges || []).some(b => /^(?:seltener fund|rare find)$/i.test(b))) soft.push(t('rank.badge.rare'));
    const med = ctx?.medianNight?.[normCur(l.currency) || '€'];
    const pn = perNight(l, ctx?.nights ?? l.nights);
    const pricey = !!(med && pn && pn >= med * 1.8);
    const bath = l.baths != null && l.baths >= 3 && l.bedrooms != null && l.baths >= l.bedrooms;
    // R6-9: Ausstattung von der geöffneten Unterkunftsseite; was schon im Titel steht, zählt nicht doppelt
    const am = (ctx?.known?.get?.(l.id)?.luxuryAmenities || []).filter(k => !AM_IN_TITLE[k]?.test(txt));
    const words = [...(badge ? [t('rank.lux.luxe')] : []), ...strong, ...weak, ...soft, ...am.map(k => t(`rank.lux.am.${k}`))];
    if (pricey) words.push(t('rank.lux.pricey'));
    if (bath) words.push(t('rank.lux.baths', { b: sepNum(l.baths) }));
    // Stufe 0–1 als Punktesumme. Stark: ab 0,7 (Luxe-Kennzeichnung ab 0,9), jeder weitere Hinweis hebt.
    // Ohne starkes Wort zählen schwache Hinweise; erst zusammen ab 0,7 gilt es als Luxus.
    const points = badge || strong.length
      ? (badge ? 0.9 : 0.7) + Math.max(0, strong.length - 1) * 0.1 + weak.length * 0.1 + soft.length * 0.05 + (pricey ? 0.15 : 0) + (bath ? 0.1 : 0) + am.length * 0.05
      : weak.length * 0.45 + soft.length * 0.2 + (pricey ? 0.35 : 0) + (bath ? 0.25 : 0) + am.length * 0.2;
    const level = Math.min(1, Math.round(points * 100) / 100);
    return { state: level >= 0.7 ? true : null, words, level };
  }
  // R6-13: Hotels sind eine eigene Art, weder „Luxus“ noch „einfach“. „nahe Hotel Arts“ ist kein Hotel.
  const NEAR_HOTEL = /(?:\b(?:near|next to|close to|behind|opposite|nahe|neben|bei|beim|gegenüber(?: vom)?|unweit)\b|près d[eu]|cerca del?|vicino (?:a|all['’]))\s*(?:(?:the|the|dem|der|vom|l['’])\s*)?(?:[\p{L}]+[- ])?(?:hotel|hôtel)/giu;
  function hotelInfo(l) {
    const txt = `${l.kind || ''} | ${l.title || ''}`.replace(NEAR_HOTEL, ' ');
    const type = /apart[- ]?h[oô]tel/i.test(txt) ? 'apart' : /boutique[- ]?h[oô]tel/i.test(txt) ? 'boutique' : /\bh[oô]tel(?:s\b|\b|zimmer)/i.test(txt) ? 'hotel' : null;
    if (!type) return null;
    return { type, stars: titleStars(txt)?.n ?? null };
  }
  const ROOM_ONLY = /^\s*(?:chambre|habitaci[oó]n|camera|stanza|pok[oó]j|quarto|slaapkamer)\b|\b(?:chambre|camera|stanza|quarto)\s+(?:dans|chez|in|presso|em|no|na)\b|\bpok[oó]j\s+(?:w|u)\b|chambres? d'hôtes?|\bzimmer in\b|hotelzimmer|\broom in\b|hotel room|chambre d'hôtel|habitación en|stanza in/i;
  const WHOLE_PLACE = /inteir[oa]s?\b|entière?s?\b|cał[aey]\b|całą|\bgîte\b|dépendance|cabaña|mieszkanie|domek|\bwoning\b|\bhuis\b|casa vacanze|wohnung|apartment|appartement|apartamento|appartamento|entire|entero|logement entier|intero|hele |ganze|alojamento inteiro|cały|haus\b|\bpiso\b|vivienda|\bflat\b|\bcabin\b|h[üu]tte|\bhome\b|\bhouse\b|loft|studio|villa|ferienwohnung|condo|bungalow|cottage|chalet|townhouse|casa|maison/i;
  const PRIVATE_ROOM = /pok[oó]j prywatny|prywatny pok[oó]j|quarto privado|privat(?:e)? (?:værelse|rum|rom|soverom)|privatrum|yksityinen huone|soukrom[a-zà-ž]* pokoj|privatzimmer|private room|chambre privée|habitación privada|camera privata|\bkamer\b/i;
  const SHARED_ROOM = /wspólny pok[oó]j|współdzielon[a-zà-ž]*|pok[oó]j wieloosobowy|quarto (?:compartilhado|partilhado)|delt (?:værelse|rom)|delat rum|jaettu huone|sdílen[a-zà-ž]* pokoj|gedeelde kamer|gemeinsch|geteilt\w* zimmer|shared room|chambre partagée|habitación compartida|camera condivisa|hostel|schlafsaal|\bdorm\b|dormitory/i;
  const sepNum = (n, d = 1) => I18n.dec(Math.round(n * 10 ** d) / 10 ** d);

  // R5-100: Währungen vergleichbar machen („€“ = „EUR“)
  const CUR_ALIAS = { EUR: '€', GBP: '£', USD: '$', 'US$': '$', 'AU$': 'A$', 'C$': 'CA$', PLN: 'zł', CZK: 'Kč', HUF: 'Ft', INR: '₹', TRY: '₺', RON: 'lei', JPY: '¥', AUD: 'A$', CAD: 'CA$', NZD: 'NZ$', MXN: 'MX$', BRL: 'R$', KRW: '₩', THB: '฿', ILS: '₪', VND: '₫', PHP: '₱', IDR: 'Rp', SGD: 'S$', HKD: 'HK$', TWD: 'NT$' };
  const normCur = c => (c ? CUR_ALIAS[String(c).trim().toUpperCase()] || String(c).trim() : null);
  // R5-170: feste, grobe Kurse (Einheiten je 1 €, Stand Ende 2026 ungeprüft gerundet), kein Netz. Stark schwankende (₺) fehlen mit Absicht.
  const PER_EUR = { '€': 1, '$': 1.1, '£': 0.86, CHF: 0.94, 'zł': 4.3, 'Kč': 24.5, Ft: 400, lei: 5, DKK: 7.46, SEK: 11, NOK: 11.7, 'CA$': 1.55, 'A$': 1.7, 'NZ$': 1.9, 'MX$': 20, 'R$': 6, '¥': 165, '₹': 95 };
  // Betrag in eine andere Währung; null, wenn eine der beiden unbekannt ist
  const convertCurrency = (v, from, to) => {
    const a = PER_EUR[normCur(from)], b = PER_EUR[normCur(to)];
    return a && b && Number.isFinite(+v) ? Math.round(v / a * b) : null;
  };
  // R7: Betrag mit Währung; ohne gelesene Währung nur die Zahl (nicht still „€“)
  // R7: Zahlen gerundet und gruppiert („1.235“ statt „1234.5“)
  const fmtNum = v => (typeof v === 'number' && Number.isFinite(v) ? I18n.num(Math.round(v)) : String(v));
  const money = (v, c) => (c ? `${fmtNum(v)} ${c}` : fmtNum(v));

  const median = a => { const x = a.filter(v => v != null && isFinite(v)).sort((p, q) => p - q); if (!x.length) return null; const m = x.length >> 1; return x.length % 2 ? x[m] : (x[m - 1] + x[m]) / 2; };

  // Preis von Hand korrigieren oder ausschließen (fixes: { 'id|anreise|abreise': { price } | { exclude: true } }). Nur Nachtpreise, höchstens 200 Einträge.
  function applyPriceFixes(listings, fixes, scope = '') {
    if (!fixes || typeof fixes !== 'object') return listings;
    return listings.map(l => {
      const k = `${l.id}|${scope}`, f = Object.prototype.hasOwnProperty.call(fixes, k) ? fixes[k] : null;
      if (!f || typeof f !== 'object') return l;
      if (f.exclude) return { ...l, priceImplausible: true, priceExcluded: true };
      const p = Number(f.price);
      if (!Number.isFinite(p) || p <= 0) return l;
      const { nightPrice, allTotal, unitGuessed, priceStale, multiUnit, monthly, ...rest } = l;
      return { ...rest, totalPrice: p, isTotal: false, feesIncluded: undefined, priceWord: true, priceFixed: true, priceImplausible: false, discounted: false };
    });
  }

  // R5-83 / R5-110: Einheit und Plausibilität gegen den Median der Seite prüfen.
  // Fehlt in der Preiszeile jedes Wort für „gesamt“ / „pro Nacht“ (priceWord === false), wird sie als Nachtpreis
  // geraten. Liegt der Betrag aber etwa bei Nächte × Median, ist es wohl ein Gesamtpreis.
  // Preise unter 20 % des Medians sind eher ein Lesefehler als ein Schnäppchen.
  function normalizePrices(listings, ctx) {
    const nights = ctx.nights;
    const per = l => (l.totalPrice == null || l.monthly ? null : l.isTotal ? (nights ? l.totalPrice / nights : null) : l.totalPrice);
    const byCur = {};
    for (const l of listings) {
      if (l.priceWord === false || l.priceExcluded) continue; // unsichere Einheit zählt nicht für den Median
      const v = per(l); if (v == null) continue;
      (byCur[normCur(l.currency) || '€'] ||= []).push(v);
    }
    const med = {};
    for (const [c, v] of Object.entries(byCur)) if (v.length >= 3) med[c] = median(v);
    return listings.map(l => {
      const m = med[normCur(l.currency) || '€'];
      if (!m || l.totalPrice == null || l.priceFixed || l.priceExcluded) return l; // von Hand gesetzt: nichts raten
      let out = l;
      if (l.priceWord === false && !l.isTotal && nights >= 2 && l.totalPrice >= m * nights * 0.6 && l.totalPrice >= m * 1.8) out = { ...out, isTotal: true, unitGuessed: true };
      const v = per(out);
      if (v != null && v < m * 0.2) out = { ...out, priceImplausible: true };
      return out;
    });
  }

  // Eigene Gewichte: nur bekannte Teile, endliche Zahlen, begrenzt auf 0,25 bis 3 (1 = unverändert)
  function cleanTweak(t) {
    const out = {};
    if (t && typeof t === 'object') for (const k of Object.keys(WEIGHTS)) { const f = Number(t[k]); if (Number.isFinite(f) && f !== 1) out[k] = Math.max(0.25, Math.min(3, f)); }
    return out;
  }

  // R7-604: zweite Textvariante der Gründe in Einfacher Sprache (kurze Sätze ohne Fachwörter). Nur Belegtes.
  function plainReasons(l, { parts, area, wish, noBudget, scam, fake, visit, disliked }) {
    const good = [], bad = [], say = (list, key, vars) => list.push(t('rank.plain.' + key, vars));
    if (disliked) say(bad, 'disliked');
    if (scam) say(bad, 'scam');
    if (fake) say(bad, 'fake');
    if (l.rating == null) say(bad, 'noStars');
    else if (parts.rating >= 0.7) say(good, 'starsGood');
    else say(bad, parts.rating < 0.35 ? 'starsBad' : 'starsMid');
    if (l.rating != null && l.reviewCount > 0 && l.reviewCount < FEW_REVIEWS) say(bad, 'fewReviews');
    if (parts.price == null) say(bad, 'priceUnknown');
    else if (noBudget) say(parts.price >= 0.6 ? good : bad, parts.price >= 0.6 ? 'cheap' : parts.price < 0.4 ? 'expensive' : 'priceMid'); // ohne Budget: Vergleich mit der Seite
    else say(parts.price >= PRICE_OK ? good : bad, parts.price >= PRICE_OK ? 'priceOk' : parts.price < 0.3 ? 'muchTooExpensive' : 'littleExpensive');
    const kind = String(l.kind || '');
    if (SHARED_ROOM.test(kind)) say(bad, 'sharedRoom');
    else if (PRIVATE_ROOM.test(kind)) say(bad, 'privateRoom');
    else if (WHOLE_PLACE.test(kind)) say(good, 'whole');
    if (parts.beds != null) say(parts.beds >= 1 ? good : bad, parts.beds >= 1 ? 'bedsOk' : 'bedsShort');
    if (area) say(area.total >= 70 ? good : bad, area.total >= 70 ? 'areaGood' : 'areaNotGood');
    for (const x of wish.miss) say(bad, 'miss', { x });
    if (visit) say(bad, 'visit');
    return { good, bad };
  }

  // ctx: { people, adults?, budget, budgetPerNight?, tripNights?, nights, areas, taste, seen, disliked, wishes? }
  const AI_PER_WORD = 3, AI_MAX = 6; // R7-696: Abzug je übernommenem Warnwort
  function scoreListing(l, ctx) {
    const pe = resolvePeople(ctx), people = pe.people, solo = people === 1;
    // R5-99: Befunde von der Unterkunftsseite (Betrugs-Signale, Bewertungstexte, datierte Bewertungen) gelten auch in der Suche
    const kn = ctx.known?.get?.(l.id);
    const scamFromPage = !l.scamSignals && !!kn?.scamSignals, dupFromPage = !l.reviewTexts && !l.reviewDup && !!(kn?.reviewTexts || kn?.reviewDup);
    if (kn) l = { ...l, scamSignals: l.scamSignals || kn.scamSignals, reviewTexts: l.reviewTexts || kn.reviewTexts, reviewDup: l.reviewDup || kn.reviewDup };
    const wish = wishScore(l, ctx.wishes, ctx);
    const area = areaFor(l, ctx.areas);
    const budget = effectiveBudget(ctx);
    // Gesamtpreis aus dem Nachtpreis: Nächte der Suche × Nachtpreis, dazu der Gebührenanteil, den andere Karten dieser Seite zeigen (Median).
    // Die Annahme steht sichtbar in info/assumption; ohne Gebührenwerte der Seite bleibt es bei Nächte × Preis.
    const total0 = tripTotal(l, ctx.nights);
    const estimate = total0 != null && !l.isTotal && l.allTotal == null && ctx.feeMedian ? total0 / (1 - ctx.feeMedian) : null;
    // R7-496: zeigt die Karte auch den Gesamtpreis (mit Gebühren), gilt der statt der Rechnung Nächte × Nachtpreis
    const shown = total0 != null && !l.isTotal && feeShareOf(l, ctx.nights) != null ? l.allTotal : null;
    const total = shown ?? estimate ?? total0;
    const assumption = total0 != null && shown == null && !l.isTotal && l.totalPrice != null
      ? (estimate != null ? t('rank.assume.fees', { n: ctx.nights, price: money(l.totalPrice, l.currency), pct: Math.round(ctx.feeMedian * 100) }) : t('rank.assume.nofees', { n: ctx.nights, price: money(l.totalPrice, l.currency) }))
      : null;
    // R5-100: Budget und Preis nur vergleichen, wenn die Währung stimmt. R5-92: nicht bei flexiblen Daten / Monatsmiete.
    const curMismatch = !!(ctx.budgetCurrency && l.currency && normCur(l.currency) !== normCur(ctx.budgetCurrency));
    const priceBlocked = curMismatch || !!ctx.priceUnsure || !!l.priceImplausible;
    const lux = (ctx.wishes || []).includes('luxury');
    // Nur ohne jedes Budget; bei „Luxus“ nicht, sonst würde ausgerechnet günstig belohnt
    const noBudget = !budget && !ctx.budgetPerNight;
    const relative = noBudget && !priceBlocked && !lux ? quantileScore(perNight(l, ctx.nights), ctx.pagePrices?.[normCur(l.currency) || '€']) : null;
    const parts = {
      area: area ? area.total / 100 : null,
      rating: ratingScore(l.rating, l.reviewCount, ctx.ratingPrior ?? 4.6, ctx.ratingSpread),
      // ohne Nächtezahl bei Nachtpreis: nur mit Budget pro Nacht vergleichbar (Direkt-Modus), sonst kein Preis-Teil
      price: priceBlocked || l.monthly ? null : noBudget ? relative : total != null ? priceScore(total, budget, lux) : (!l.isTotal && ctx.budgetPerNight ? priceScore(l.totalPrice, ctx.budgetPerNight, lux) : null),
      wishes: wish.value,
      beds: solo ? null : bedScore(l, people, ctx.ownBed, ctx.children, ctx.couples), // eine Person: keine Betten-Wertung
      taste: tasteScore({ ...l, nights: ctx.nights }, ctx.taste),
    };
    // R6-108: Ein Nettopreis („zzgl. Steuern“) im Budget belegt nichts, der Endpreis ist höher. Über dem Budget zählt er weiter.
    const netUnsure = !noBudget && l.feesIncluded === false && parts.price != null && parts.price >= 0.75;
    if (netUnsure) parts.price = null;
    // Mehrfach-Angebot: der „ab“-Preis belegt nicht, dass die Unterkunft ins Budget passt. Zu teuer zählt weiter.
    if (l.multiUnit && parts.price >= PRICE_OK) parts.price = null;
    const weights = weightsFor(people, ctx.wishes);
    if (parts.taste != null) weights.taste *= Math.min(1, ctx.taste.likedCount / 5); // R6-121: ein 👍 ist noch kein Geschmack
    // R7 E: Stabilitätsprüfung rechnet mit leicht geänderten Gewichten
    // und mit den Reglern aus dem Panel (ctx.weightTweak, je Teil 0,25 bis 3)
    for (const [k, f] of Object.entries(cleanTweak(ctx.weightTweak))) if (weights[k] != null) weights[k] *= f;
    // fehlende Teile weglassen und Gewichte neu verteilen
    let s = 0, w = 0;
    for (const [k, v] of Object.entries(parts)) if (v != null) { s += v * weights[k]; w += weights[k]; }
    // R6-122: ist gar nichts bekannt, darf das Inserat keine bekannten mittelmäßigen Werte schlagen
    const base = w ? (s / w) * 100 : NO_DATA_SCORE;
    // Nr. 402: Anteile je Teil (Punkte summieren sich auf den Grundwert vor den Zu-/Abschlägen)
    const breakdown = Object.entries(parts).filter(([, v]) => v != null).map(([k, v]) => ({
      key: k, value: v, share: +(weights[k] / w).toFixed(3), points: +((v * weights[k] / w) * 100).toFixed(1),
    }));
    // Nr. 10 / R5-109: Warnungen aus Bewertungen, die du auf der Unterkunftsseite schon gesehen hast (⚠️ …).
    // Sie ändern den Passt-Wert nicht: nur besuchte Inserate hätten Abzüge, unbesuchte sähen besser aus. Eigenes Kennzeichen: visitWarnings
    const known = ctx.known?.get?.(l.id);
    const hintWarn = known?.hints?.length ? H().warnings(known.hints).map(x => x.replace(/^⚠️\s*/, '')) : [];

    const why = [], warn = [], info = [], unsuitableReasons = [], short = { why: [], warn: [] };
    // R7-703: Quelle je Begründungszeile. Ohne Eintrag stammt sie von der Suchseite; sonst 'room' | 'note' | 'finder'
    const src = {};
    const from = (kind, line) => { src[line] = kind; return line; };
    let adjust = 0;
    // R6-123: die eine Preiszeile (steht in why oder warn); das Panel zeigt genau diese als Preis
    let priceLine = null;
    const priceText = (list, text) => { priceLine = { text, warn: list === warn }; list.push(text); };
    // R5-105: bei weniger als 3 Teilen ist ein hoher Wert unsicher und rückt Richtung 50; niedrige Werte bleiben
    const thin = w && breakdown.length < 3 && base > 50 ? Math.round((base - 50) * (1 - breakdown.length / 3)) : 0;
    if (thin) { adjust -= thin; info.push(t('rank.thin', { have: breakdown.length, of: solo ? 5 : 6, n: thin })); }
    const disliked = !!ctx.disliked?.has(l.id);

    if (area) { why.push(from('finder', t('rank.area.why', { name: area.name, total: area.total, who: t(solo ? 'rank.area.you' : 'rank.area.group'), approx: area.approx ? t('rank.area.approxSuffix') : '' }))); short.why.push(t('rank.area.short', { total: area.total })); }
    if (area?.approx) warn.push(from('finder', t('rank.area.approx')));
    else if (area?.nearBorder) info.push(from('finder', borderText(area)));
    if (!solo && area?.minName && area.min < 40) warn.push(from('finder', t('rank.area.minName', { name: area.minName, min: area.min })));
    // A10: Zufriedenheit je Mitreisendem (nur wenn Namen und Werte zusammenpassen, sonst nichts erfinden)
    const who = Array.isArray(ctx.travellers) ? ctx.travellers : [];
    if (!solo && !area?.approx && Array.isArray(area?.scores) && who.length > 1 && who.length === area.scores.length)
      info.push(from('finder', t('rank.area.each', { list: who.map((n, i) => `${n || t('rank.area.person', { n: i + 1 })} ${area.scores[i]}`).join(' · ') })));
    if (l.rating != null) {
      // R7: Note aus dem aria-label hat keine Anzahl: nicht „bei 0 Bewertungen“
      const txt = l.reviewCount != null ? t('rank.rating.count', { r: sepNum(l.rating, 2), n: l.reviewCount }) : t('rank.rating.nocount', { r: sepNum(l.rating, 2) });
      (parts.rating >= 0.7 ? why : parts.rating < 0.35 ? warn : why).push(txt);
      (parts.rating < 0.35 ? short.warn : short.why).push(`⭐ ${sepNum(l.rating, 2)}`);
    } else if (l.isNew && experiencedHost(kn?.hostReviews, kn?.hostRating)) { why.push(t('rank.rating.newExperienced')); short.why.push(t('rank.rating.newShort')); }
    else if (l.isNew) { warn.push(t('rank.rating.new')); short.warn.push(t('rank.rating.newShort')); }
    else { warn.push(t('rank.rating.unread')); short.warn.push(t('rank.rating.unreadShort')); }
    for (const c of reviewConflicts(null, ctx.wishes, known?.subRatings)) warn.push(from('room', c)); // R7-519: Teilnote von der Unterkunftsseite
    for (const x of wish.hit) why.push(wish.fromPage.includes(x) ? from('room', `✓ ${x}`) : `✓ ${x}`);
    for (const x of wish.miss) { const line = t('rank.wish.miss', { x }); warn.push(wish.fromPage.includes(x) ? from('room', line) : line); short.warn.push(x); }
    const fake = fakeReviewHint(l);
    if (fake) warn.push(dupFromPage && fake === t('rank.fake.dup') ? from('room', fake) : fake);
    const tooCheap = tooCheapHint(l, ctx);
    if (tooCheap) { warn.push(tooCheap); short.warn.push(t('rank.tooCheapShort')); }
    warn.push(...scamWarnings(l).map(x => (scamFromPage ? from('room', x) : x)));

    // Preis: Beschriftung je nach Gesamt- oder Nachtpreis; Pro-Kopf immer auf die Reisesumme bezogen
    if (l.totalPrice != null) {
      // R7: ohne gelesene Währung keine erfundene „€“-Angabe
      const M = v => money(v, l.currency), pp = people > 1 && total != null ? fmtNum(total / people) : null;
      const unsure = l.multiUnit ? t('rank.price.unsure') : '';
      const nightLabel = total != null ? t('rank.price.nightTotal', { p: M(l.totalPrice), approx: estimate != null ? '≈ ' : '', t: M(Math.round(total)) }) : t('rank.price.night', { p: M(l.totalPrice) });
      if (l.monthly) {
        // R5-92 (main): Monatspreis wird als Warnung genannt; über priceText bleibt es die eine Preiszeile
        priceText(warn, t('rank.price.month', { p: M(l.totalPrice) }));
      } else if (l.multiUnit && (noBudget || parts.price == null)) {
        // Nie als Vorzug: Warnung statt Grund
        const label = l.isTotal ? t('rank.price.total', { p: M(l.totalPrice) }) : total != null || ctx.nights ? nightLabel : null;
        priceText(warn, label ? `${label}${pp ? t('rank.price.pp', { pp }) : ''}${unsure}` : t('rank.price.noNights', { p: M(l.totalPrice), unsure }));
        short.warn.push(t('rank.price.from', { p: `${M(Math.round(total ?? l.totalPrice))}${total == null && !l.isTotal ? t('rank.price.nightShort') : ''}` }));
      } else if (parts.price != null && !noBudget) { // Seitenvergleich: kein „über Budget“, keine Warnung
        const ok = parts.price >= PRICE_OK;
        const label = l.isTotal ? t('rank.price.total', { p: M(l.totalPrice) }) : nightLabel;
        priceText(ok ? why : warn, `${label}${pp ? t('rank.price.pp', { pp }) : ''}${ok ? '' : t('rank.price.over')}${unsure}`);
        const brief = `${M(Math.round(total ?? l.totalPrice))}${total == null ? t('rank.price.nightShort') : ''}`;
        (ok ? short.why : short.warn).push(l.multiUnit ? t('rank.price.from', { p: brief }) : brief);
        if (parts.price < 0.3) unsuitableReasons.push(t('rank.price.wayOver'));
      } else if (l.isTotal) {
        priceText(why, `${t('rank.price.total', { p: M(l.totalPrice) })}${pp ? t('rank.price.pp', { pp }) : ''}${unsure}`);
      } else if (ctx.nights) {
        // R7: normaler Nachtpreis ohne Budget ist keine Warnung
        priceText(why, `${nightLabel}${pp ? t('rank.price.pp', { pp }) : ''}${unsure}`);
      } else {
        priceText(warn, t('rank.price.noNights', { p: M(l.totalPrice), unsure }));
      }
      if (l.feesIncluded === false) warn.push(t(netUnsure ? 'rank.price.netUnsure' : 'rank.price.net'));
      if (curMismatch) warn.push(t('rank.price.curMismatch', { a: l.currency, b: ctx.budgetCurrency }));
      if (ctx.priceUnsure) warn.push(t('rank.price.flex'));
      if (l.priceExcluded) warn.push(t('rank.price.excluded'));
      else if (l.priceImplausible) warn.push(t('rank.price.implausible'));
      if (l.priceFixed) info.push(from('note', t('rank.price.fixed', { p: money(l.totalPrice, l.currency) })));
      if (l.unitGuessed) warn.push(t('rank.price.unitGuessed'));
      if (l.priceStale) warn.push(t('rank.price.stale'));
      if (l.multiUnit) warn.push(t('rank.price.multi'));
    }

    // R6-127: wenige Bewertungen immer nennen, hinter dem Preis (das Popup zeigt nur zwei Warnungen) (außer der Bestnoten-Hinweis nennt die Zahl schon)
    if (l.rating != null && l.reviewCount > 0 && l.reviewCount < FEW_REVIEWS && fake !== t('rank.fake.top', { n: l.reviewCount })) warn.push(t('rank.rating.few', { n: l.reviewCount }));

    // Betten
    if (parts.beds != null) {
      // R6-94: begrenzt die Gästezahl (oder ist sie alles, was wir wissen), nennt die Begründung sie
      const byGuests = l.maxGuests != null && (l.maxGuests < people || (l.sleeps == null && l.beds == null));
      const cap = byGuests ? t('rank.beds.guests', { n: l.maxGuests }) : l.sleeps != null ? t('rank.beds.sleeps', { n: l.sleeps }) : t('rank.beds.beds', { n: l.beds });
      (parts.beds >= 1 ? why : warn).push(t('rank.beds.line', { cap, br: l.bedrooms != null ? t('rank.beds.bedrooms', { n: l.bedrooms }) : '', people }));
      if (parts.beds < 1) short.warn.push(byGuests ? cap : t('rank.beds.short', { n: l.sleeps ?? l.beds, people }));
      if (parts.beds <= 0.25) unsuitableReasons.push(t('rank.beds.unsuitable', { people }));
    } else if (!solo && people && l.bedrooms != null && l.bedrooms * 3 < people && (l.bedrooms > 0 || people > 2)) {
      // R6-95: ein Studio (0 Schlafzimmer) ist für ein Paar normal, erst ab 3 Personen ein Hinweis
      warn.push(l.bedrooms ? t('rank.beds.bedroomsOnly', { n: l.bedrooms, people }) : t('rank.beds.studio', { people }));
    }

    // Bäder, Unterkunftsart, gewerblicher Gastgeber (Nr. 573–575). Kleine Abzüge, keine Teile der Gewichtung.
    if (people && l.baths != null && people / l.baths > 4) { warn.push(t('rank.baths.few', { n: l.baths, b: sepNum(l.baths), people })); short.warn.push(t('rank.baths.fewShort')); adjust -= 4; }
    if (fewPhotos(known?.photoCount, ctx.wishes)) warn.push(from('room', t('rank.photos.few', { n: known.photoCount }))); // R6-29: nur Hinweis, kein Abzug
    const kind = String(l.kind || '');
    // Bei einer Person bleiben Hinweise zur Art, aber „Privatzimmer für 1“ ist kein Mangel

    if (SHARED_ROOM.test(kind)) { warn.push(t('rank.room.shared')); short.warn.push(t('rank.room.sharedShort')); adjust -= 10; if (people >= 2) unsuitableReasons.push(t('rank.room.sharedShort')); }
    else if (PRIVATE_ROOM.test(kind) && people >= 3) { warn.push(t('rank.room.privOnly', { people })); short.warn.push(t('rank.room.privShort')); adjust -= 8; unsuitableReasons.push(t('rank.room.privReason', { people })); }
    // R6-130: mit Wunsch „kein Gewerbe“ zählt schon der verfehlte Wunsch, nicht noch ein Abzug
    if (l.pro) { warn.push(t('rank.proHost')); if (!(ctx.wishes || []).some(k => k === 'private' || k === 'invoice')) adjust -= 2; }

    if (l.badges?.length) why.push(l.badges.map(badgeLabel).join(' · '));
    // R7: neutrale Infos (kein Vorzug, keine Warnung)
    // (info steht oben bei why/warn)
    // R7 E: Lockpreis (Nacht billig, gesamt teuer), Gebühren-Anteil, Sterne relativ zur Seite, nur Einzelbetten für ein Paar
    const fees = feeShareOf(l, ctx.nights);
    const med = ctx.medianNight?.[normCur(l.currency) || '€'];
    if (med && l.nightPrice != null && ctx.nights && l.allTotal != null && l.nightPrice < med && l.allTotal / ctx.nights > med * 1.05) { warn.push(t('rank.lure')); short.warn.push(t('rank.lureShort')); }
    else if (fees != null && fees >= 0.25) warn.push(t('rank.fees', { pct: Math.round(fees * 100) }));
    // R6-62: Nachtpreis im Vergleich zum Median der bewerteten Unterkünfte (gleiche Währung), auch ohne Budget nützlich
    const ownNight = l.priceImplausible || ctx.priceUnsure ? null : perNight(l, ctx.nights);
    const offPct = med && ownNight != null ? Math.round((ownNight / med - 1) * 100) : 0;
    if (Math.abs(offPct) >= 5) info.push(t(offPct < 0 ? 'rank.price.belowMedian' : 'rank.price.aboveMedian', { pct: Math.abs(offPct) }));
    if (ctx.ratingMedian && l.rating != null && (l.reviewCount || 0) >= 5 && l.rating < ctx.ratingMedian - 0.1) info.push(t('rank.rating.below', { r: sepNum(l.rating, 2), m: sepNum(ctx.ratingMedian, 2) }));
    if (people === 2 && l.bedKinds && !l.bedKinds.double && (l.bedKinds.single || 0) >= 2) { warn.push(t('rank.singles')); short.warn.push(t('rank.singlesShort')); }
    const gap = ctx.couples && people === 4 && !ctx.ownBed ? couplesGap(l) : null;
    if (gap) { warn.push(t('rank.couples.' + gap)); short.warn.push(t('rank.couplesShort')); }
    if (assumption) info.push(assumption);
    if (ctx.seen?.has(l.id)) info.push(from('room', t('rank.seen')));
    if (disliked) warn.push(from('note', t('rank.disliked')));
    if (pe.mismatch) warn.push(from('finder', t('rank.people', { airbnb: pe.mismatch.airbnb, trip: pe.mismatch.trip })));

    for (const x of hintWarn) warn.push(from('room', t('rank.hintWarn', { x })));
    // R7-696: Regel für alles aus einem Modell: mit 🤖 gekennzeichnet, Punkte nur nach Zustimmung (ctx.aiPoints).
    // Hier: deine vom Modell vorgeschlagenen Warnwörter, die in gelesenen Bewertungen standen (nur besuchte Unterkünfte)
    const mine = new Set(ctx.aiWords || []);
    const aiHits = (Array.isArray(known?.aiWords) ? known.aiWords : []).filter(w => mine.has(w));
    if (aiHits.length) {
      const list = aiHits.join(', ');
      if (ctx.aiPoints) { const n = Math.min(AI_MAX, AI_PER_WORD * aiHits.length); adjust -= n; warn.push(t('rank.ai.minus', { words: list, n })); }
      else info.push(t('rank.ai.flag', { words: list }));
    }

    let score = Math.round(base) + adjust;
    // R5-107: kein Extra-Bonus für Favorit/Superhost: steckt schon in der Note und würde doppelt zählen
    score = Math.max(0, Math.min(100, score));
    if (disliked) score = Math.min(score, 20);

    const unsuitable = disliked || unsuitableReasons.length > 0;
    const badgeReason = disliked ? t('rank.dislikedReason') : (unsuitableReasons[0] ? unsuitableReasons[0] : (short.warn[0] || short.why.slice(0, 2).join(' · ')));
    // Preis pro Nacht und (nur bei mehreren Personen) pro Person und Nacht, für Panel, Plaketten und Vergleich
    const night = perNight(l, ctx.nights);
    const ppn = { night: night == null ? null : Math.round(night), person: night != null && people > 1 ? Math.round(night / people) : null };
    return {
      score, parts, area, why, warn, info, src, priceLine, ppn,
      plain: plainReasons(l, { parts, area, wish, noBudget, scam: scamWarnings(l).length > 0, fake, visit: hintWarn.length > 0, disliked }),
      stay: total == null ? null : Math.round(total), stayEstimated: estimate != null, assumption,
      disliked, unsuitable, unsuitableReasons, badgeReason,
      breakdown, adjust, people, peopleMismatch: pe.mismatch,
      visitWarnings: hintWarn,
      // Datenlage: auf wie vielen Teilen der Passt-Wert beruht (eine Person: Betten zählen nicht mit)
      coverage: { have: breakdown.length, of: solo ? 5 : 6 },
      budgetKnown: !!(budget || ctx.budgetPerNight), tripTotal: total, priceUncertain: !!l.multiUnit, feeShare: fees,
    };
  }

  // R7 E: Anteil der Gebühren, wenn die Karte Nacht- und Gesamtpreis zeigt
  function feeShareOf(l, nights) {
    if (l.nightPrice == null || l.allTotal == null || !nights) return null;
    const f = (l.allTotal - l.nightPrice * nights) / l.allTotal;
    return f > 0 && f < 0.9 ? f : null;
  }
  // R6-29: wenige Fotos sind nur bei Wunsch „Luxus“ eine Meldung wert, und nur wenn die Zahl auf der Unterkunftsseite gelesen wurde
  const FEW_PHOTOS = 10;
  const fewPhotos = (count, wishes) => (wishes || []).includes('luxury') && Number.isFinite(count) && count > 0 && count < FEW_PHOTOS;
  // R7 E: echte Schlafplätze (Schlafsofa halb), für „Preis pro Schlafplatz“
  function realSleeps(l) {
    const k = l.bedKinds;
    if (!k) return null;
    const n = (k.double || 0) * 2 + (k.single || 0) + (k.sofa || 0) * 0.5 + (k.bunk || 0) * 2;
    return n > 0 ? n : null;
  }

  // Nachtpreise je Währung; R6-61 vergleicht ab 3 Preisen, aufsteigend sortiert
  function nightPrices(norm, nights) {
    const byCur = {};
    for (const l of norm) { const v = l.priceImplausible ? null : perNight(l, nights); if (v) (byCur[normCur(l.currency) || '€'] ||= []).push(v); }
    return byCur;
  }
  const sortedPrices = byCur => Object.fromEntries(Object.entries(byCur).filter(([, v]) => v.length >= 3).map(([c, v]) => [c, [...v].sort((a, b) => a - b)]));
  const pagePricesOf = (listings, ctx) => sortedPrices(nightPrices(normalizePrices(listings || [], ctx), ctx.nights));

  function rankListings(listings, ctx) {
    const norm = normalizePrices(listings, ctx);
    const byCur = nightPrices(norm, ctx.nights);
    // einzeln nachgerechnete Unterkünfte (Vergleich aus dem Verlauf) bringen die Preise der Seite mit
    const medianNight = {}, pagePrices = ctx.pagePrices ?? sortedPrices(byCur);
    for (const [c, v] of Object.entries(byCur)) if (v.length >= 5) medianNight[c] = median(v);
    // R7: Bayes-Prior aus dem Notenmedian der Seite (ab 5 Noten, begrenzt auf 4,4–4,9)
    const ratings = norm.map(l => l.rating).filter(v => v != null && isFinite(v));
    const ratingPrior = ctx.ratingPrior ?? (ratings.length >= 5 ? Math.max(4.4, Math.min(4.9, median(ratings))) : 4.6);
    // R5-104: Streuung der Noten auf der Seite (ab 5 Noten)
    const bays = norm.filter(l => l.rating != null && isFinite(l.rating)).map(l => bayes(l.rating, l.reviewCount, ratingPrior)).sort((a, b) => a - b);
    const ratingSpread = bays.length >= 5 ? { lo: percentile(bays, 0.1), hi: percentile(bays, 0.9) } : null;
    // Gebührenanteil der Seite: Median über Karten, die Nacht- und Gesamtpreis zeigen (ab 3 Karten)
    const fs = ctx.nights ? norm.map(l => feeShareOf(l, ctx.nights)).filter(v => v != null) : [];
    const feeMedian = ctx.feeMedian ?? (fs.length >= 3 ? median(fs) : null);
    const ctx2 = { ...ctx, feeMedian, medianNight, pagePrices, ratingPrior, ratingSpread, ratingMedian: ratings.length >= 5 ? median(ratings) : null };
    // R7: Gleichstand: mit Wunsch „Luxus“ die luxuriösere, sonst die günstigere zuerst (unbekannter Preis zuletzt)
    const wantsLux = (ctx.wishes || []).includes('luxury');
    const pn = l => { const v = perNight(l, ctx.nights); return v == null ? Infinity : v; };
    // R6-126: danach Note × Anzahl, zuletzt die Id: die Reihenfolge der Sammlung (je nach geöffneter Seite) entscheidet nichts
    const proof = l => (l.rating || 0) * (l.reviewCount || 0);
    const sorted = markTwins(norm.map(l => ({ ...l, rank: { ...scoreListing(l, ctx2), luxury: luxuryInfo(l, ctx2), hotel: hotelInfo(l) } }))
      .sort((a, b) => b.rank.score - a.rank.score || (wantsLux ? b.rank.luxury.level - a.rank.luxury.level : pn(a) - pn(b)) || proof(b) - proof(a) || String(a.id).localeCompare(String(b.id))), ctx.nights);
    // R7-649: Stammwohnung. Sie steht oben, egal wie ihr Passt-Wert ist (der bleibt unverändert)
    const at = ctx.homeId ? sorted.findIndex(l => String(l.id) === String(ctx.homeId)) : -1;
    if (at < 0) return sorted;
    const [home] = sorted.splice(at, 1);
    home.rank.home = true;
    home.rank.why = [t('rank.home'), ...home.rank.why];
    return [home, ...sorted];
  }

  // IDEEN 826: Dieselbe Wohnung mehrfach eingestellt = fast gleiche Lage und mindestens eine gleiche Bilddatei,
  // ohne Widerspruch bei Schlafzimmern und Betten. Zimmer in Häusern mit mehreren Einheiten teilen sich Fotos: nie zusammenfassen.
  const TWIN_M = 150; // Airbnb verschiebt die Lage je Inserat etwas
  const picsOf = l => (l.images?.length ? l.images : [l.image]).filter(Boolean).map(u => String(u).split('?')[0].split('/').pop()).filter(x => x.length >= 8);
  const same = (a, b) => a == null || b == null || a === b;
  function twinGroups(list) {
    const rest = list.filter(l => l.lat != null && l.lon != null && !l.multiUnit).map(l => ({ l, pics: new Set(picsOf(l)) })).filter(x => x.pics.size);
    const groups = [];
    while (rest.length) {
      const g = [rest.shift()];
      for (let i = rest.length - 1; i >= 0; i--) {
        const x = rest[i];
        if (g.some(y => same(x.l.bedrooms, y.l.bedrooms) && same(x.l.beds, y.l.beds) && distM(x.l, y.l) <= TWIN_M && [...x.pics].some(p => y.pics.has(p)))) { g.push(x); rest.splice(i, 1); i = rest.length; }
      }
      if (g.length > 1) groups.push(g.map(x => x.l));
    }
    return groups;
  }
  // Eine Anzeige vertritt die Gruppe: nicht 👎, dann günstigste in derselben Währung, sonst die bestbewertete (Reihenfolge der Liste).
  // Die anderen rutschen aus den Top-Plätzen (unsuitable) und nennen die vertretende.
  function markTwins(list, nights) {
    for (const group of twinGroups(list)) {
      const members = group.sort((a, b) => list.indexOf(a) - list.indexOf(b));
      const open = members.filter(l => !l.rank.disliked), pool = open.length ? open : members;
      const price = l => (l.priceImplausible ? null : perNight(l, nights));
      const comparable = pool.every(l => price(l) != null && normCur(l.currency) === normCur(pool[0].currency));
      const main = comparable ? pool.reduce((a, b) => (price(b) < price(a) ? b : a)) : pool[0];
      main.rank.twins = members.filter(l => l !== main).map(l => l.id);
      main.rank.why.push(t(comparable && price(main) < Math.max(...pool.map(price)) ? 'rank.twin.cheapest' : 'rank.twin.main', { n: members.length }));
      for (const l of members) {
        if (l === main) continue;
        const reason = t('rank.twin.dupe', { title: String(main.title || main.kind || t('rank.share.place')).slice(0, 40) });
        l.rank.twinOf = main.id;
        l.rank.unsuitable = true;
        l.rank.unsuitableReasons.unshift(reason);
        if (!l.rank.disliked) l.rank.badgeReason = reason;
      }
    }
    return list;
  }

  // Nr. 399: Filter. minRating: Zahl oder true (= 4,7). Reihenfolge der Liste bleibt.
  // R7: einzige Filterfunktion (auch fürs Panel), kennt jetzt auch „nur Luxus“
  // IDEEN 536/539: warum eine Karte nicht passt, als Kurzgrund für die Plakette; '' = passt (Unbekanntes schließt nicht aus)
  const MIN_CARD_RATING = 4.5;
  function unfitShort(l) {
    const r = l.rank || {}, parts = r.parts || {};
    if (r.disliked) return '👎';
    if (parts.beds != null && parts.beds < 1) return t('rank.unfit.beds');
    const room = (r.unsuitableReasons || []).includes(t('rank.room.sharedShort')) ? t('rank.room.sharedShort') : '';
    if (room) return room;
    if (r.budgetKnown && parts.price != null && parts.price < PRICE_OK) return t('rank.unfit.price');
    if (l.rating != null && l.rating < MIN_CARD_RATING) return t('rank.unfit.rating');
    return r.unsuitable ? t('rank.room.privShort') : ''; // bleibt: Privatzimmer für eine Gruppe
  }

  function filterListings(list, f = {}) {
    const min = f.minRating === true ? 4.7 : f.minRating;
    return list.filter(l => {
      if (min && !(l.rating >= min)) return false;
      // ohne bekanntes Budget kann der Filter nichts aussortieren
      // R8: unbekannter Preis fliegt nicht still raus (wie bei Betten: unbekannt zählt als ok)
      if (f.inBudget && l.rank?.budgetKnown && l.rank.parts.price != null && l.rank.parts.price < PRICE_OK) return false;
      if (f.enoughBeds && l.rank?.parts.beds != null && l.rank.parts.beds < 1) return false; // unbekannt zählt als ok
      // R6-11: „nur Luxus“; mit luxUnknown bleiben Unterkünfte ohne Befund (null) drin, klar einfache (false) nie
      if (f.lux && l.rank?.luxury?.state !== true && !(f.luxUnknown && l.rank?.luxury?.state !== false)) return false;
      if (f.favorite && !isTrusted(l)) return false;
      if (f.lowFees && l.rank?.feeShare != null && l.rank.feeShare > 0.25) return false; // R7 E: unbekannte Gebühren bleiben drin
      return true;
    });
  }

  // Vergleichstabelle: Zeilen mit je einer Zelle pro Unterkunft (nur reine Texte, kein HTML)
  function compareRows(top, ctx = {}) {
    const fmt = (v, u = '') => v == null ? '–' : `${v}${u}`;
    const rows = [
      [t('rank.cmp.score'), l => `${l.rank.score}/100 · ${scoreWord(l.rank.score)}`, [1, l => l.rank.score]],
      [t('rank.cmp.coverage'), l => l.rank.coverage ? `${l.rank.coverage.have}/${l.rank.coverage.of}` : '–'],
      [t('rank.cmp.area'), l => l.rank.area ? `${l.rank.area.name} (${l.rank.area.total})` : (l.locality || '–'), [1, l => l.rank.area?.total]],
      [t('rank.cmp.total'), l => l.rank.stay == null ? '–' : `${l.rank.stayEstimated ? '≈ ' : ''}${money(l.rank.stay, l.currency)}`, [-1, l => l.rank.stay, true]],
      [t('rank.cmp.night'), l => l.rank.ppn?.night == null ? '–' : money(l.rank.ppn.night, l.currency), [-1, l => l.rank.ppn?.night, true]],
      ...(ctx.people > 1 ? [[t('rank.cmp.person'), l => l.rank.ppn?.person == null ? '–' : money(l.rank.ppn.person, l.currency), [-1, l => l.rank.ppn?.person, true]]] : []),
      [t('rank.cmp.stars'), l => l.rating == null ? t('rank.cmp.new') : `${I18n.dec(String(l.rating))} (${l.reviewCount || 0})`, [1, l => l.rating]],
      // R6-131: wie im Panel zählen die Schlafplätze, wenn sie bekannt sind
      [t('rank.cmp.beds'), l => l.sleeps != null ? t('rank.beds.sleeps', { n: l.sleeps }) : fmt(l.beds), [1, l => l.sleeps ?? l.beds]],
      [t('rank.cmp.baths'), l => l.baths == null ? '–' : I18n.dec(String(l.baths)), [1, l => l.baths]],
      [t('rank.cmp.bedrooms'), l => fmt(l.bedrooms), [1, l => l.bedrooms]],
      ...(ctx.people > 2 ? [[t('rank.cmp.perBed'), l => { const n = realSleeps(l); return n && l.rank.stay != null ? money(l.rank.stay / n, l.currency) : '–'; }, [-1, l => { const n = realSleeps(l); return n && l.rank.stay != null ? l.rank.stay / n : null; }, true]]] : []),
      // Storno kennt StayMatch nur nach einem Besuch der Unterkunftsseite
      [t('rank.cmp.cancel'), l => { const c = ctx.known?.get?.(l.id)?.cancellation; return !c || !c.kind ? '–' : c.kind === 'free' ? (c.until ? t('rank.cmp.freeUntil', { d: c.until }) : t('rank.cmp.free')) : c.kind === 'nonrefundable' ? t('rank.cmp.nonref') : t('rank.cmp.strict'); }],
      [t('rank.cmp.dist'), l => l.rank.area?.dist == null ? '–' : l.rank.area.dist >= 1000 ? I18n.far(l.rank.area.dist) : I18n.dist(l.rank.area.dist), [-1, l => l.rank.area?.dist]],
      [t('rank.cmp.wish'), l => l.wishlisted === true ? t('rank.cmp.yes') : l.wishlisted === false ? t('rank.cmp.no') : '–'], // Herz auf der Karte, nur gelesen
      // R6-132: Trefferwörter, an denen Luxus erkannt wurde; Zeile nur, wenn mindestens eine Unterkunft als Luxus gilt
      ...(top.some(l => l.rank.luxury?.state === true) ? [[t('rank.cmp.lux'), l => l.rank.luxury?.state === true ? l.rank.luxury.words.slice(0, 3).join(', ') : '–', [1, l => l.rank.luxury?.level]]] : []),
      [t('rank.cmp.badge'), l => (l.badges || []).map(badgeLabel).join(', ') || '–'], // R7: „Gäste-Favorit“ ist keine Gastgeber-Eigenschaft
      [t('rank.cmp.warn'), l => l.rank.warn.length ? String(l.rank.warn.length) + ': ' + l.rank.warn.slice(0, 2).join('; ') : t('rank.cmp.none')],
    ];
    // R5-112: beste Zelle je Zeile. Nur bei mindestens zwei Werten, die sich unterscheiden; Beträge nur in gleicher Währung
    const oneCur = new Set(top.map(l => normCur(l.currency))).size <= 1;
    const bestOf = ([dir, val, isMoney] = []) => {
      if (!dir || (isMoney && !oneCur)) return top.map(() => false);
      const v = top.map(l => { const x = val(l); return Number.isFinite(x) ? x * dir : null; });
      const known = v.filter(x => x != null), max = Math.max(...known);
      return v.map(x => new Set(known).size > 1 && x === max);
    };
    return rows.map(([label, f, best]) => ({ label, cells: top.map(f), best: bestOf(best) }));
  }

  // R6-133: Passt-Wert als Wort (gleiche Schwellen wie die Plakettenfarbe), damit die Farbe nicht allein trägt
  const scoreLevel = s => (s >= 75 ? 'good' : s >= 55 ? 'mid' : 'weak');
  const scoreWord = s => t(`rank.level.${scoreLevel(s)}`);

  // Text für den Gruppenchat. Nur Titel, Eckdaten und der Link, den die Gruppe selbst öffnet.
  // R7 E: meta.noPrices (ohne Beträge), meta.noEmoji (für Screenreader), meta.markdown (Tabelle), meta.stamp (Preisstand), meta.questions
  const stripEmoji = t => String(t).replace(/[\p{Extended_Pictographic}\u{FE0F}\u{200D}]/gu, '').replace(/ {2,}/g, ' ').trim();
  // Hosttitel können Zeilenumbrüche enthalten: im Kopiertext in eine Zeile zwingen (sonst täuscht ein Titel weitere Plätze vor)
  const one = v => String(v ?? '').replace(/[\r\n\u2028\u2029]+/g, ' ');
  function shareText(items, meta = {}) {
    const head = meta.title || t('rank.share.title');
    const star = meta.noEmoji ? t('rank.share.starPlain') : '⭐ ';
    const price = l => meta.noPrices ? [] : [
      (l.rank?.stay ?? l.stay) != null && t('rank.price.total', { p: money(l.rank?.stay ?? l.stay, l.currency) }),
      (l.rank?.ppn?.person ?? l.ppnPerson) != null && t('rank.share.pp', { p: money(l.rank?.ppn?.person ?? l.ppnPerson, l.currency) })].filter(Boolean);
    const stamp = meta.stamp && !meta.noPrices ? t('rank.share.stamp', { d: I18n.dateTime(meta.stamp, { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }) }) : null;
    let out;
    if (meta.markdown) {
      // R8: auch Markdown-Zeichen maskieren, sonst wird ein Hosttitel „[x](https://…)“ im Chat zum Link
      const esc = v => String(v ?? '–').replace(/[\r\n]+/g, ' ').replace(/[\\|[\]()<>*_`~]/g, '\\$&');
      const safeUrl = u => String(u).replace(/[()<>\s]/g, c => encodeURIComponent(c));
      const cols = ['#', t('rank.share.place'), t('rank.share.colPlace'), t('rank.share.colStars'), t('rank.share.colScore'), ...(meta.noPrices ? [] : [t('rank.share.colPrice')]), 'Link'];
      const rows = items.map((l, i) => [i + 1, l.title || l.kind || t('rank.share.place'), l.locality || '–', l.rating != null ? I18n.dec(String(l.rating)) : t('rank.cmp.new'), l.score != null ? `${l.score}/100` : '–', ...(meta.noPrices ? [] : [price(l).join(', ') || '–'])].map(esc).concat(l.url ? `[${t('rank.share.open')}](${safeUrl(l.url)})` : '–'));
      out = [`**${esc(head)}**`, meta.sub ? `_${esc(meta.sub)}_` : null, '', `| ${cols.join(' | ')} |`, `|${cols.map(() => ' --- ').join('|')}|`, ...rows.map(r => `| ${r.join(' | ')} |`), stamp ? `\n_${stamp}_` : null].filter(x => x != null).join('\n');
    } else {
      const lines = [head];
      if (meta.sub) lines.push(meta.sub);
      items.forEach((l, i) => {
        const bits = [l.locality && one(l.locality), l.rating != null && `${star}${I18n.dec(String(l.rating))}`, l.score != null && `${l.score}/100`, ...price(l)].filter(Boolean);
        lines.push('', `${i + 1}. ${one(l.title || l.kind || t('rank.share.place'))}${bits.length ? ' – ' + bits.join(' · ') : ''}`);
        if (l.note && meta.notes) lines.push(`   ${t('rank.share.note', { note: l.note })}`); // R7: private Notizen nur auf Wunsch
        if (l.url) lines.push(`   ${l.url}`);
      });
      if (stamp) lines.push('', stamp);
      if (meta.questions?.length) lines.push('', t('rank.share.decide'), ...meta.questions.map(q => `- ${q}`));
      out = lines.join('\n');
    }
    return meta.noEmoji ? out.split('\n').map(stripEmoji).join('\n') : out;
  }
  // R7 E: zwei Fragen aus dem größten Unterschied der Top 3 (Preis, Lage, Sterne, Größe)
  function decisionQuestions(top) {
    if (!top || top.length < 2) return [];
    const q = [];
    const [a, b] = top;
    const pa = a.rank?.stay, pb = b.rank?.stay;
    if (pa != null && pb != null && Math.abs(pa - pb) / Math.min(pa, pb) >= 0.15) q.push(t('rank.q.price', { rank: pa > pb ? '1' : '2', amount: money(Math.abs(pa - pb), a.currency) }));
    if (a.rank?.area && b.rank?.area && a.rank.area.name !== b.rank.area.name) q.push(t('rank.q.area', { a: a.rank.area.name, b: b.rank.area.name }));
    if (a.rating != null && b.rating != null && Math.abs(a.rating - b.rating) >= 0.15) q.push(t('rank.q.rating', { d: sepNum(Math.abs(a.rating - b.rating), 2) }));
    if (a.bedrooms != null && b.bedrooms != null && a.bedrooms !== b.bedrooms) q.push(t('rank.q.bedrooms', { max: Math.max(a.bedrooms, b.bedrooms), min: Math.min(a.bedrooms, b.bedrooms) }));
    return q.slice(0, 2);
  }

  root.StayMatchRank = {
    convertCurrency,
    rankListings, pagePricesOf, cleanTweak, applyPriceFixes, scoreListing, areaFor, outsideAreas, borderText, ratingScore, experiencedHost, isScamWarning, bayesStars, PRICE_OK, priceScore, bedScore, couplesGap, tasteScore, WEIGHTS, WISHES, wishScore, luxuryInfo, hotelInfo, titleStars, reviewConflicts, REVIEW_WISHES,
    weightsFor, buildTaste, dropTaste, learnedKinds, tasteVote, tasteItemsFor, partnerItems, mergeTaste, tasteDiff, topKind, tripFits, searchPlaces, effectiveBudget, potBudget, feeShareOf, realSleeps, decisionQuestions, resolvePeople, tripTotal, perNight, fakeReviewHint, reviewDupStats, filterListings, unfitShort, compareRows, scoreLevel, scoreWord, fewPhotos, shareText, normalizePrices, normCur, money, isTrusted, badgeLabel,
  };
})(typeof window !== 'undefined' ? window : globalThis);
