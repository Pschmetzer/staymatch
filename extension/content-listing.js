// StayMatch – Unterkunftsseite: merkt sich den Besuch, 👍/👎, Notiz, Bewertungs-Stichworte (Teil von content-*.js, siehe content-common.js).
(() => {
  const P = window.StayMatchParse, R = window.StayMatchRank, C = window.StayMatchCore;
  const SMC = window.StayMatchContent, H = window.StayMatchHints, X = window.StayMatchExtras;
  const I18n = window.StayMatchI18n;
  const t = (k, v) => I18n.t(k, v);
  const AI = window.StayMatchAI, TR = window.StayMatchTranslate;
  const { warnText, getListing, saveListing, getTrip, h, panel, keys, T, copyText, scamHelp } = SMC;
  // Blick in die Straße (IDEEN 498): nur Links, nichts wird von selbst geladen. Airbnb nennt vor der Buchung nur die ungefähre Lage.
  const streetLinks = ({ lat, lon }) => {
    if (!Number.isFinite(+lat) || !Number.isFinite(+lon) || lat == null || lon == null) return null;
    const link = (href, text) => h('a', { href, target: '_blank', rel: 'noopener noreferrer' }, text);
    return h('div', { class: 'muted', title: t('room.street.title') }, t('room.street'), ' ',
      link(`https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=${+lat},${+lon}`, 'Street View'), ' · ',
      link(`https://www.mapillary.com/app/?lat=${+lat}&lng=${+lon}&z=17`, 'Mapillary'));
  };

  const VOTE_URL = 'https://staymatch.pro/abstimmung';
  const reviewHintData = window.StayMatchHints.reviewHintData; // einzige Quelle: hints.js
  // Nr. 200: Ersatz-Selektoren (ungeprüft live); der erste Treffer im Dokument gilt
  const BOOK = '[data-testid="book-it-default"], [data-section-id="BOOK_IT_SIDEBAR"], [data-plugin-in-point-id="BOOK_IT_SIDEBAR"], [data-section-id^="BOOK_IT"], [data-plugin-in-point-id^="BOOK_IT"]';
  const REVIEWS = '[data-review-id], [data-testid^="review-"], [data-section-id*="REVIEWS"] [role="listitem"], [data-plugin-in-point-id*="REVIEWS"] [role="listitem"]';
  // R7: verschachtelte Treffer derselben Bewertung nur einmal (nur die äußersten Elemente)
  const outer = sel => { const els = [...document.querySelectorAll(sel)]; return els.filter(e => !els.some(o => o !== e && o.contains(e))); };

  // R6-142: „Name - Ferienwohnungen zur Miete in …, … - Airbnb“ → „Name“. Nur mit Airbnb am Ende wird gekürzt,
  // und davor nur ein Teil, der nach Airbnbs Kategorie aussieht (Stichwort oder Ort mit zwei Kommas), nie ein Teil des Namens.
  const CATEGORY_RE = /zur Miete|Ferienwohnung|Ferienunterk|for rent|rentals?\b|en alquiler|à louer|in affitto|,[^,]*,/i;
  function cleanTitle(s) {
    const full = String(s || '').trim(), short = full.replace(/\s+[-–—|·•]\s+Airbnb(?:\.[a-z.]+)?$/i, '');
    if (short === full) return full;
    const parts = short.split(/(\s+[-–—]\s+)/);
    return parts.length > 1 && CATEGORY_RE.test(parts.at(-1)) ? parts.slice(0, -2).join('') : short;
  }

  // Nr. 183 / R8-A28: Übersicht der Seite vor JSON-LD; leere Felder bleiben weg und überschreiben nichts Gespeichertes
  function roomCounts(ovLines, place) {
    const d = ovLines.length ? P.details(ovLines) : {}, e = ovLines.length ? P.detailsExt(ovLines) : {};
    const domBeds = d.beds != null || e.sleeps != null;
    const out = {
      ...(domBeds ? { beds: d.beds, sleeps: e.sleeps ?? null, bedKinds: e.bedKinds || null } : { beds: place.beds, sleeps: place.sleeps, bedKinds: place.bedKinds }),
      bedrooms: d.bedrooms ?? place.bedrooms, baths: d.baths ?? place.baths, maxGuests: e.maxGuests ?? place.maxGuests,
    };
    return ovLines.length ? Object.fromEntries(Object.entries(out).map(([k, v]) => [k, v ?? null])) : Object.fromEntries(Object.entries(out).filter(([, v]) => v != null));
  }

  function roomData(id) {
    // R7: auch Objekte in „@graph“; der erste Treffer gilt (spätere Skripte überschreiben ihn nicht)
    let ld = null;
    for (const s of document.querySelectorAll('script[type="application/ld+json"]')) {
      try { const j = JSON.parse(s.textContent); ld = [].concat(j, j?.['@graph'] || []).find(x => x && (x.aggregateRating || x.geo || x.containsPlace)) || null; } catch {}
      if (ld) break;
    }
    ld ||= {};
    const ratingVal = parseFloat(String(ld.aggregateRating?.ratingValue ?? '').replace(',', '.')); // R7: „4,9“ wurde NaN
    const meta = n => document.querySelector(`meta[property="${n}"],meta[name="${n}"]`)?.content;
    const sp = P.searchParams(location.href);
    const ogParts = String(meta('og:title') || '').split(/\s[·•|]\s/);
    // Preis nur aus dem Buchungsbereich, nicht aus "ähnliche Unterkünfte"
    const book = document.querySelector(BOOK);
    // R7: Währung vorn oder hinten, alle Währungen aus parse.js, bei Rabatt der aktuelle Preis
    const bp = P.bookPrice(book?.innerText || '');
    // Nur echte Bewertungs-Blöcke: [data-testid*="review"] traf auch Überschrift, Histogramm und Knöpfe. Darum Tags und Mindestlänge prüfen.
    const isReviewBlock = e => !/^(H[1-6]|BUTTON|A|SVG|INPUT)$/i.test(e.tagName) && !e.closest('button, [role="progressbar"], [role="heading"]') && (e.innerText || '').trim().split(/\s+/).length >= 2;
    const reviewEls = outer(REVIEWS).filter(isReviewBlock);
    const reviews = reviewEls.map(e => e.innerText).join('\n');
    // R5-99: fertige Textparser aus parse.js anwenden (ungeprüft live: wo diese Abschnitte im echten Seitenaufbau stehen)
    // Nr. 200: fehlt data-section-id, gilt derselbe Name unter data-plugin-in-point-id (ungeprüft live)
    const sec = sel => {
      let els = [...document.querySelectorAll(sel)];
      if (!els.length) els = [...document.querySelectorAll(sel.replaceAll('data-section-id', 'data-plugin-in-point-id'))];
      return els.map(e => e.innerText || '').join('\n').slice(0, 20000);
    };
    const rulesText = sec('[data-section-id*="POLICIES"], [data-section-id*="HOUSE_RULES"], [data-section-id*="CANCELLATION"]');
    // R7: Storno nur aus dem Storno-Abschnitt, sonst trifft „streng“ aus den Hausregeln (Rückfall: ganzer Regeltext)
    const cancelText = sec('[data-section-id*="CANCELLATION"]') || rulesText;
    const descText = sec('[data-section-id*="DESCRIPTION"]');
    // R6-110: je Abschnitt einzeln kürzen, sonst verschluckt „Nicht enthalten“ auch die folgenden Abschnitte
    const amenText = [...document.querySelectorAll('[data-section-id*="AMENITIES"], [data-section-id*="ACCESSIBILITY"], [data-plugin-in-point-id*="AMENITIES"]:not([data-section-id]), [data-plugin-in-point-id*="ACCESSIBILITY"]:not([data-section-id])')].map(e => P.availableText(e.innerText)).join('\n').slice(0, 20000);
    const hostText = sec('[data-section-id*="MEET_YOUR_HOST"], [data-section-id*="HOST_PROFILE"]');
    const safetyText = sec('[data-section-id*="SAFETY"]');
    const all = (descText + '\n' + rulesText);
    // R7 E: Zusatz-Hinweise aus denselben Abschnitten (Kaution, Gebühren, Betten, Ausstattung, Regeln …)
    const hostLink = document.querySelector('[data-section-id*="MEET_YOUR_HOST"] a[href*="/users/show/"], [data-section-id*="HOST_PROFILE"] a[href*="/users/show/"]');
    const hostId = hostLink?.getAttribute('href')?.match(/\/users\/show\/(\d+)/)?.[1] || null;
    const reviewSec = sec('[data-section-id*="REVIEWS"]');
    const ovLines = sec('[data-section-id*="OVERVIEW"], [data-section-id*="SLEEPING"], [data-section-id*="BEDROOM"]').split(/\n|\s[·•]\s/).map(x => x.trim()).filter(Boolean);
    const bookText = book?.innerText || '';
    const extra = X ? X.roomExtras({ desc: descText, rules: rulesText, amen: amenText, safety: safetyText, host: hostText, book: book?.innerText || '' }) : null;
    const reviewTexts = outer('[data-review-id], [data-section-id*="REVIEWS"] [role="listitem"], [data-plugin-in-point-id*="REVIEWS"] [role="listitem"]').map(e => (e.innerText || '').slice(0, 600)).filter(Boolean).slice(0, 30);
    const noRooms = P.missingRoomPhotos(document, id); // Fotos-Check Bad/Schlafzimmer, null = unbekannt
    // R8-A28: JSON-LD ergänzt nur, was im sichtbaren Seitentext fehlt. Die Liste dort ist evtl. unvollständig:
    // darum nur Vorhandenes übernehmen und die Ausstattung nicht als „gelesen“ werten (fehlt ≠ nicht vorhanden).
    const place = P.ldPlace(ld);
    const ldAmen = !amenText && place.amenityText || '';
    const ldFound = ldAmen ? Object.fromEntries(Object.entries(P.amenities(ldAmen)).filter(([, v]) => v)) : {};
    const ldLux = ldAmen ? P.luxuryAmenities(ldAmen) : [];
    if (ldAmen && extra) Object.assign(extra.features, X.roomExtras({ amen: ldAmen }).features);
    // R7-540: Plaketten dieser Seite; null = nicht lesbar (ungeprüft live: wo Airbnb „Gäste-Favorit“ zeigt)
    const favText = sec('[data-section-id*="OVERVIEW"], [data-section-id*="TITLE"], [data-section-id*="GUEST_FAVORITE"]') + '\n' + reviewSec;
    const roomBadges = {
      superhost: hostText ? P.hostInfo(hostText).superhost : null,
      favorite: P.normBadge({ text: favText }) === P.BADGE_FAV ? true : reviewSec ? false : null,
    };
    const found = {
      roomBadges,
      houseRules: rulesText ? P.houseRules(rulesText) : null,
      checkinWindow: rulesText ? P.checkinWindow(rulesText) : null, // IDEEN 294
      amenities: amenText ? P.amenities(amenText) : Object.keys(ldFound).length ? ldFound : null,
      luxuryAmenities: amenText ? P.luxuryAmenities(amenText) : ldLux.length ? ldLux : null, // R6-9: merkt sich die Suche über `known`
      cancellation: cancelText ? P.cancellation(cancelText) : null,
      hostInfo: hostText ? P.hostInfo(hostText) : null,
      touristTax: all.trim() ? P.touristTax(all) : null,
      scamSignals: descText ? P.scamSignals(descText) : null,
      scamInfos: descText ? P.scamInfos(descText) : null, // R6-112: schwache Stufe (nur Messenger erwähnt)
      reviewDup: reviewTexts.length ? R.reviewDupStats(reviewTexts) : null,
      extra, hostId,
      pro: hostText && P.details([hostText]).pro ? true : null, // R7-596: gewerblich laut Gastgeber-Abschnitt
      // Nr. 183: Betten, Schlafzimmer, Bäder und Bettarten aus der Übersicht (ungeprüft live: Abschnittsname)
      // Betten: eine Quelle für beds, sleeps und bedKinds, sonst widersprechen sie sich
      ...roomCounts(ovLines, place),
      // R7 E: Teilnoten, Gastgeber-Bewertungen, Last-Minute-Hinweis, Normalpreis bei Rabatt
      subRatings: X && reviewSec ? X.subRatings(reviewSec) : null,
      hostReviews: X && hostText ? X.hostReviewCount(hostText) : null,
      hostRating: X && hostText ? X.hostRating(hostText) : null,
      lastMinute: X ? X.lastMinute(bookText) : null,
      deal: bookText ? P.dealKind(bookText, { badge: true }) || '' : null, // R7-501: '' überschreibt einen verschwundenen Rabatt
      wasPrice: bp.was ?? null,
    };
    return {
      ...found,
      reviewTexts, // R6-135: nur für die Auswertung auf dieser Seite, wird nicht gespeichert
      allTexts: reviewEls.map(e => e.innerText || ''),
      descText, // R7-693: ebenso, nur für die Stichpunkte auf Klick
      rulesText, // R7-681: ebenso, nur für die Übersetzung auf Klick
      pageText: [descText, rulesText, amenText].filter(Boolean).join('\n'), // R7-686
      // R7-687: nur die Fotos aus dem Titelbild-Bereich (nie die von „ähnlichen Unterkünften“), sonst das Titelbild allein (ungeprüft live)
      photos: P.photoList([...document.querySelectorAll('[data-section-id*="HERO"] img, [data-section-id*="PHOTO"] img')].map(i => i.src).concat(P.safeImage(meta('og:image')) || [])),
      id, url: location.origin + location.pathname,
      title: ld.name || cleanTitle(meta('og:title') || document.title),
      image: P.safeImage(meta('og:image')), // R7: wie auf der Suchseite nur echte https-Bilder
      photoCount: P.photoCount(document, id), // R6-29
      ...(noRooms ? { noRoomPhotos: noRooms } : {}),
      rating: Number.isFinite(ratingVal) ? ratingVal : null,
      reviewCount: +(ld.aggregateRating?.ratingCount || ld.aggregateRating?.reviewCount || 0) || null,
      lat: ld.geo?.latitude ?? null, lon: ld.geo?.longitude ?? null,
      // R7: addressLocality ist meist die Stadt; das Viertel steht eher im Titel („Wohnung in Gràcia · ★4,9“). Ungeprüft live.
      // Nur das strukturierte Format („Art in Ort · ★…“) nutzen, kein freier Inseratsname („Penthouse am Meer“)
      locality: (ogParts.length > 1 && P.localityFromTitle(ogParts[0])) || ld.address?.addressLocality || null,
      city: ld.address?.addressLocality || null,
      country: [ld.address?.addressCountry?.name, ld.address?.addressCountry].find(v => typeof v === 'string') || null, // R7-598
      kind: ogParts.length > 1 ? ogParts[0] : null, // R6-119: Art der Unterkunft fürs Geschmacksprofil (ungeprüft live)
      pricePerNight: bp.night != null ? bp.night : bp.total != null && sp.nights ? Math.round(bp.total / sp.nights) : null,
      currency: bp.currency, stayTotal: bp.total ?? null,
      checkin: sp.checkin, checkout: sp.checkout,
      hints: reviews ? reviewHintData(reviews, reviewEls.map(e => e.innerText)) : [], // R7-521
      reviewsRead: reviewEls.length || null, // wie viele Bewertungen auf der Seite gelesen wurden (Airbnb lädt nur einen Teil)
      _missing: P.roomDiagnose(document).missing, // R6-101: nur für das Panel, wird nicht gespeichert
      _readOk: { hints: !!reviews, scamSignals: !!descText, scamInfos: !!descText, luxuryAmenities: !!amenText, noRoomPhotos: !!noRooms }, // Abschnitt war lesbar: leeres Ergebnis darf Altes überschreiben
    };
  }

  // R6-141: 404 und Login-Wand haben höchstens „Airbnb“ als Titel: als Besuch zählt nur eine Seite mit Titel und (Preis oder Note)
  const worthSaving = d => !!d.title && !/^airbnb(\.[a-z.]+)?$/i.test(d.title.trim()) && (d.pricePerNight != null || d.stayTotal != null || d.rating != null);
  const unsaved = new Map(); // gelesen, aber nicht gespeichert: geht beim ersten Klick (👍, Notiz …) mit
  function save(id, patch) {
    const data = unsaved.get(id);
    unsaved.delete(id);
    return saveListing(id, data ? { ...data, visits: 1, ...patch } : patch);
  }
  const roomTimers = new Map(); // ein Timer pro Unterkunft
  const advanceNights = new Map(); // R7-562: getippte Nächte je Unterkunft, nur solange die Seite offen ist
  const pendingNotes = new Map(); // noch nicht gespeicherte Notiz je Unterkunft (R6-140)
  // IDEEN 723: kurz bestätigen, dass die Notiz gesichert ist (im gerade gezeigten Panel, auch nach einem Neuaufbau)
  let savedTimer = null;
  const showSaved = on => {
    const el = SMC.rootOf('sm-room')?.querySelector('[data-note-saved]');
    if (el) el.textContent = on ? t('room.note.saved') : '';
  };
  function flushNotes() {
    for (const [id, p] of pendingNotes) {
      if (!roomTimers.has(id)) continue; // schon gespeichert oder durch einen Klick (👍, gebucht …) mitgeschrieben
      clearTimeout(roomTimers.get(id)); roomTimers.delete(id);
      SMC.flushListing(id, { note: p.note.value }, { ...p.item, visits: p.item.visits || 1 });
    }
    pendingNotes.clear();
  }
  const roomTexts = new Map(); // Bewertungstexte je Unterkunft, nur solange die Seite offen ist (R6-135)
  const roomAllTexts = new Map(); // dasselbe ungekürzt und vollzählig (R7-534), auch nie gespeichert
  const roomDescs = new Map(); // Beschreibung je Unterkunft, ebenso nur im Speicher
  const roomRules = new Map(); // Hausregel-Text, ebenso
  const roomPageTexts = new Map(); // Beschreibung, Hausregeln und Ausstattung für „Frag die Beschreibung“
  const roomPhotos = new Map(); // Foto-Adressen für den Foto-Check
  let currentRoom = null;
  // R5-119: Airbnb lädt Bewertungen und Preis oft erst beim Scrollen. Stand beim letzten Lesen merken (nur Längen, billig)
  let seen = null;
  const pageState = () => ({ sections: 3 - P.roomDiagnose(document).missing.length, reviews: outer(REVIEWS).reduce((n, e) => n + e.textContent.length, 0), book: document.querySelector(BOOK)?.textContent || '',
    text: outer('[data-section-id*="SAFETY"], [data-section-id*="MEET_YOUR_HOST"], [data-section-id*="HOST_PROFILE"]').reduce((n, e) => n + e.textContent.length, 0) });
  const MAX_REREADS = 10;
  // Nach DOM-Änderungen (Router): nur neu lesen, wenn mehr Bewertungstext oder ein anderer Preis da ist
  function refreshRoom(id) {
    if (seen?.id !== id || seen.rereads >= MAX_REREADS) return;
    const now = pageState();
    if (!(now.sections > seen.sections || now.reviews > seen.reviews || now.text > seen.text || (now.book && now.book !== seen.book))) return;
    seen.rereads++;
    reread(id);
  }
  // Neu lesen und Panel neu bauen; nicht, solange jemand im Panel arbeitet (der Neuaufbau nähme Fokus und Eingabe mit)
  function reread(id) {
    if (!SMC.alive()) return;
    if (!location.pathname.includes(id)) return;
    if (roomTimers.has(id) || SMC.rootOf('sm-room')?.activeElement) return setTimeout(() => reread(id), 1500);
    handleRoom(id, 1, true).catch(e => SMC.logError('room', e));
  }
  async function handleRoom(id, attempt = 0, again = false) {
    if (!SMC.alive()) return;
    await SMC.ready; // Pause-Einstellung zuerst laden
    const old = await getListing(id);
    // R6-158: inzwischen weitergeblättert? Dann weder die fremde Seite lesen noch das Panel darauf bauen
    const left = () => location.pathname.match(P.ROOM_RE)?.[1] !== id;
    if (left()) return;
    const recent = old && old.visits !== 0 && Date.now() - (old.visitAt || old.lastSeen) < C.VISIT_WINDOW_MS; // Reload ≠ neuer Besuch; visits 0: nur im Suchpanel bewertet
    const { _readOk, _missing, reviewTexts, allTexts, descText, rulesText, pageText, photos, ...data } = roomData(id);
    // R5-176: Endpreis inkl. Gebühren nur mit Reisedaten merken, sonst ließe er sich keiner Suche zuordnen
    const trip0 = P.searchParams(location.href);
    if (data.stayTotal && trip0.checkin && trip0.checkout) data.finalPrice = { total: data.stayTotal, currency: data.currency || null, checkin: trip0.checkin, checkout: trip0.checkout, guests: trip0.guests || null, at: Date.now() };
    if (reviewTexts.length) roomTexts.set(id, reviewTexts);
    if (allTexts.length) roomAllTexts.set(id, allTexts);
    if (descText) roomDescs.set(id, descText);
    if (rulesText) roomRules.set(id, rulesText);
    if (pageText) roomPageTexts.set(id, pageText);
    if (photos.length) roomPhotos.set(id, photos);
    seen = { id, ...pageState(), rereads: seen?.id === id ? seen.rereads : 0 };
    SMC.reportStatus(P.pageStatus('room', data.title && (data.rating != null || data.image || data.lat != null || data.reviewCount) ? 1 : 0, null));
    SMC.recordQuality([data]);
    // fehlende Felder nicht mit null überschreiben. Ausnahme: war der Abschnitt lesbar und ist das Ergebnis leer, wird das Alte ersetzt
    // (ein verschwundener Hinweis bleibt sonst ewig im Verlauf)
    const clean = Object.fromEntries(Object.entries(data).filter(([k, v]) => (v != null && !(Array.isArray(v) && !v.length)) || (_readOk[k] && Array.isArray(v) && old?.[k]?.length)));
    // R7: Preisverlauf je Reise (Anreise, Nächte, Währung), sonst vergleicht er Juli mit November
    const priceHistory = [...(old?.priceHistory || [])];
    const sp = P.searchParams(location.href);
    const entry = { t: Date.now(), p: data.pricePerNight, c: data.currency || null, ci: sp.checkin || null, n: sp.nights || null };
    const last = priceHistory.at(-1);
    if (data.pricePerNight && !(last && last.p === entry.p && priceKey(last) === priceKey(entry))) priceHistory.push(entry);
    const drop = priceDropOf(old, entry);
    // R7-695: Treffer deiner Warnwörter merken (nur die Wörter, keine Bewertungstexte)
    const { myWarnWords = [] } = await chrome.storage.local.get('myWarnWords');
    if (left()) return;
    if (myWarnWords.length && reviewTexts.length) clean.aiWords = H.wordHits(myWarnWords, reviewTexts);
    let item;
    if (worthSaving(data)) {
      unsaved.delete(id);
      item = await saveListing(id, { ...clean, priceHistory: trimHistory(priceHistory), ...(drop !== undefined ? { priceDrop: drop } : {}), visits: (old?.visits || 0) + (recent || SMC.isPaused() ? 0 : 1), visitAt: Date.now() });
    } else if (old) item = old; // Fehlseite überschreibt nichts und zählt nicht
    else { unsaved.set(id, clean); item = { ...clean, id, visits: 0 }; }
    const saved = await getTrip();
    const { tripIgnored } = await chrome.storage.local.get('tripIgnored');
    const trip = saved && tripIgnored === SMC.tripKey(saved) ? null : saved; // im Such-Panel „ignoriert“
    const area = trip?.areas?.length ? R.areaFor(item, trip.areas) : null;
    const outside = R.outsideAreas(item, trip?.areas);
    const { quick = {}, lastSearch, 'min:sm-room': min, home } = await chrome.storage.local.get(['quick', 'lastSearch', 'min:sm-room', 'home']);
    const locClaim = X ? X.locationClaim(item, trip) : null; // R7-550
    // R7: Personen wie auf der Suchseite: Gästezahl der Airbnb-Adresse hat Vorrang
    const pe = R.resolvePeople({ people: trip?.people?.length || null, adults: sp.guests || null });
    // R5-172: Passt-Wert auch für Plätze hinter den ersten zehn
    const at = (lastSearch?.order || []).indexOf(id);
    const fromSearch = (lastSearch?.top || []).find(l => l.id === id) || (lastSearch?.scores?.[at] != null ? { score: lastSearch.scores[at] } : null);
    const pi = (lastSearch?.order || []).indexOf(id), place = pi >= 0 ? { rank: pi + 1, of: lastSearch.order.length } : null;
    const centre = place && lastSearch.centre; // nur für Unterkünfte aus dieser Suche
    // Ankunftszeit nur, wenn die Reise zu den Daten der Seite passt
    const arrival = trip?.arrival && (!sp.checkin || !trip.checkin || sp.checkin === trip.checkin) ? trip.arrival : null;
    const loc = X && trip ? X.locationNote(item, trip, area, item.extra?.claims) : null;
    const walks = X && trip ? X.personPlaces(item, trip) : null;
    const own = X && trip ? X.ownPlaces(item, trip) : null;
    const ctx = { arrival, own, walks, loc, locClaim, min: !!min, outside, centreM: centre && item.lat != null && item.lon != null ? window.StayMatchCore.distM(centre, item) : null, partyPeople: (trip?.people || []).filter(p => p?.type === 'party').length, tripPeople: trip?.people?.length || 0, tripTypes: (trip?.people || []).map(p => p?.type), peopleSource: pe.source, place, solo: !pe.people || pe.people === 1, people: pe.people, wishes: X ? X.autoWishes(quick.wishes || trip?.wishes, { children: sp.children, infants: sp.infants, nights: sp.nights }) : quick.wishes || trip?.wishes || [], fromSearch, sp, smoker: !!quick.smoker, couples: !!quick.couples, memory: await memoryFor(item, old) };
    ctx.paused = SMC.isPaused();
    ctx.home = home || null;
    // IDEEN 722: nur der gerade aus der Buchungsbox gelesene Gesamtpreis (ein gespeicherter gilt evtl. für andere Daten)
    ctx.bookTotal = data.stayTotal != null ? { total: data.stayTotal, currency: data.currency } : null;
    // IDEEN 720: nicht aus der letzten Suche gekommen → Passt-Wert hier rechnen
    if (!fromSearch && worthSaving(data)) ctx.here = await SMC.search.scoreRoom({ item, data, sp }).catch(e => { SMC.logError('room', e); return null; });
    ctx.revisitBlocked = !!item.revisit && !(await mayNotify());
    ctx.aiWords = myWarnWords;
    // R6-101: Bewertungen fehlen nur dann, wenn es welche gibt und auch sonst keine gelesen wurden
    ctx.unread = _missing.filter(k => k !== 'reviews' || (data.reviewCount > 0 && !data.reviewsRead));
    if (left()) return;
    if (currentRoom?.item.id === id && currentRoom.copiedContact) ctx.copiedContact = true;
    // beim erneuten Lesen ein mit ✕ geschlossenes Panel nicht wieder öffnen (gespeichert wurde oben trotzdem)
    if (!again || document.getElementById('sm-room')) roomPanel(item, area, ctx);
    // Langsame Leitung: Preis und Hinweise fehlen noch → einmal später nochmal lesen
    // (nicht, solange du gerade eine Notiz tippst: der Neuaufbau würde sie zurücksetzen)
    if (attempt < 1 && (!data.pricePerNight || !data.hints?.length) && P.ROOM_RE.test(location.pathname) && location.pathname.includes(id)) {
      setTimeout(() => reread(id), T.roomRetry ?? 4000);
    }
  }
  // 726: ehrlicher Entwurf an den Gastgeber. Nur was die Seite und deine Reise hergeben, nichts Erfundenes; gesendet wird nie.
  const introDrafts = new Map(); // offen je Unterkunft: der (ggf. geänderte) Text übersteht den Neuaufbau
  function introText(sp = {}, people = null) {
    const day = d => I18n.date(d + 'T12:00:00', { day: '2-digit', month: '2-digit', year: 'numeric' }); // Mittag: kein Zeitzonen-Sprung
    const solo = people === 1;
    const lines = [t('intro.hello'), '', solo ? t('intro.who.solo') : people > 1 ? t('intro.who.group', { k: people }) : t('intro.who.unknown')];
    if (sp.checkin && sp.checkout && sp.nights > 0) lines.push(t(solo ? 'intro.when.solo' : 'intro.when', { n: sp.nights, from: day(sp.checkin), to: day(sp.checkout) }));
    const also = ['children', 'infants', 'pets'].filter(k => sp[k] > 0).map(k => t('intro.with.' + k, { n: sp[k] }));
    if (also.length) lines.push(t('intro.also', { list: also.join(', ') }));
    lines.push('', t('intro.ask'), t('intro.bye'));
    return lines.join('\n');
  }
  T.introText = introText;
  function introBox(item, ctx) {
    const box = h('div', {});
    const toggle = h('button', { 'data-key': 'intro', 'aria-expanded': 'false', onclick: () => {
      if (introDrafts.has(item.id)) introDrafts.delete(item.id); else introDrafts.set(item.id, introText(ctx.sp, ctx.people));
      fill();
      box.querySelector('textarea')?.focus();
    } }, t('intro.button'));
    const fill = () => {
      const open = introDrafts.has(item.id);
      toggle.setAttribute('aria-expanded', String(open));
      box.replaceChildren(h('div', { class: 'row' }, toggle));
      if (!open) return;
      const text = h('textarea', { 'data-key': 'introtext', 'aria-label': t('intro.aria'), style: 'height:150px' });
      text.value = introDrafts.get(item.id);
      text.oninput = () => introDrafts.set(item.id, text.value);
      const copy = h('button', { 'data-key': 'introcopy', onclick: async e => { e.target.textContent = (await copyText(text.value)) ? t('panel.copied') : t('panel.notPossible'); } }, t('intro.copy'));
      box.append(text, h('div', { class: 'row' }, copy), h('div', { class: 'muted' }, t('intro.hint')));
    };
    fill();
    return box;
  }

  // R7-518: null/Fehler (Service Worker nicht erreichbar) zählt nicht als „fehlt“
  async function mayNotify() {
    try { return (await chrome.runtime.sendMessage({ type: 'sm-revisit-status' }))?.ok !== false; } catch { return true; }
  }
  const priceKey = e => [e.c || '', e.ci || '', e.n || ''].join('|');
  // Nr. 192: Preisalarm für gemerkte (👍) Unterkünfte, nur beim selbst geöffneten Besuch und nur für dieselbe Reise.
  // Liefert die Senkung, null (teurer geworden: alte Meldung löschen) oder undefined (nichts ändern).
  function priceDropOf(old, entry) {
    if (old?.vote !== 1 || !entry.p || !entry.ci || !entry.n) return undefined;
    const before = [...(old.priceHistory || [])].reverse().find(e => priceKey(e) === priceKey(entry));
    if (!before || before.p === entry.p) return undefined;
    return entry.p < before.p ? { from: before.p, to: entry.p, c: entry.c, ci: entry.ci, n: entry.n, t: entry.t } : null;
  }
  T.priceDropOf = priceDropOf;
  // R5-121: auf 30 kürzen, ohne den ersten Preis je Reise zu verlieren („seit dem ersten Besuch“ bliebe sonst nicht wahr)
  function trimHistory(history, max = 30) {
    const out = [...history];
    while (out.length > max) {
      const first = new Set();
      // ältesten Folgepreis verwerfen; gibt es nur erste Preise, die älteste Reise
      const i = out.findIndex(e => { const k = priceKey(e); if (first.has(k)) return true; first.add(k); return false; });
      out.splice(i >= 0 && i < out.length - 1 ? i : 0, 1);
    }
    return out;
  }
  T.trimHistory = trimHistory;

  // R7 E: was StayMatch aus deinem eigenen Verlauf weiß (Gastgeber-Gedächtnis, Plakette weg, neu eingestellt?, Grübel-Bremse)
  async function memoryFor(item, old) {
    const all = await SMC.allListings();
    return memoryOf(item, old, all, Date.now());
  }
  // Dieselbe Bilddatei in anderer Größe oder von a0/a1.muscache.com zählt als gleich; Airbnbs Platzhalter nicht
  const photoKey = u => {
    try { const p = new URL(u).pathname; return /\/pictures\//.test(p) && !/platform-assets|\/users?\//i.test(p) ? p : null; } catch { return null; }
  };
  function memoryOf(item, old, all, now) {
    const out = { warn: [], info: [], plus: [] };
    const others = all.filter(o => o.id !== item.id);
    if (item.hostId) {
      const same = others.filter(o => o.hostId === item.hostId);
      if (same.some(o => o.vote === -1)) out.warn.push(t('room.mem.hostDown'));
      else if (same.some(o => o.vote === 1)) out.plus.push(t('room.mem.hostUp'));
    }
    const lost = item.badgeLost;
    if (lost) out.warn.push(t('room.mem.badgeGone', { date: I18n.date(lost.at), badges: lost.names.map(b => R.badgeLabel(b)).join(', ') }));
    else if (old?.hostInfo?.superhost && item.hostInfo && !item.hostInfo.superhost) out.info.push(t('room.mem.superhostGone', { date: I18n.date(old.lastSeen) }));
    const nt = s => String(s || '').toLowerCase().replace(/\s+/g, ' ').trim();
    // R7-542: gleicher Titel oder gleiches Hauptbild wie ein schlecht bewertetes Inserat, jetzt ohne Bewertungen
    if (!item.reviewCount && item.rating == null) {
      const bad = others.filter(o => o.rating != null && o.rating < 4.6);
      const title = nt(item.title), photo = photoKey(item.image);
      const sameTitle = title.length >= 8 ? bad.find(o => nt(o.title) === title) : null;
      const twin = sameTitle || (photo ? bad.find(o => photoKey(o.image) === photo) : null);
      if (twin) out.warn.push(t(sameTitle ? 'room.mem.twin' : 'room.mem.twinPhoto', { r: I18n.dec(String(twin.rating)) }));
    }
    const recent = all.filter(o => o.lastSeen && now - o.lastSeen < 3 * 3600e3).length;
    if (recent >= 40) out.info.push(t('room.mem.many', { k: recent }));
    return out;
  }
  T.memoryOf = memoryOf;

  // R7 E: Bewertungen als Ganzes (Kritik-Quote, Lärmzeit, Gästemix, Sprachen, Zahlen, Trend)
  function reviewNotes(item, people, group = {}, checkin) {
    const rt = roomTexts.get(item.id) || item.reviewTexts || [], out = { quota: null, warn: [], info: [] };
    const cs = H.criticalShare?.(rt);
    if (cs) out.quota = (cs.single ? t('room.rv.single', { total: cs.total }) : t('room.rv.critical', { critical: cs.critical, total: cs.total }));
    const pr = H.politeReviews?.(rt);
    if (pr) out.info.push(t('room.rv.polite', { polite: pr.polite, five: pr.five }));
    const den = H.reviewDensity(roomAllTexts.get(item.id), item.reviewCount);
    if (den) {
      const since = new Date(den.since).toLocaleDateString(I18n.locale(), { month: '2-digit', year: 'numeric', timeZone: 'UTC' });
      out.info.push(t('room.rv.density', { k: I18n.dec(String(den.perMonth)), since }) + (den.perMonth >= 6 ? t('room.rv.densityHigh') : ''));
      if (den.gap) out.warn.push(t('room.rv.gap', { n: den.gap }));
    }
    const nz = H.noiseTimes?.(rt);
    if (nz) out.info.push(t('room.rv.noise', { when: nz }));
    const mix = H.guestMix?.(rt);
    const own = mix && H.ownGroup({ people, ...group });
    if (mix) out.info.push(t('room.rv.mix', { top: mix.label || mix.top }) + (own && own.kind !== mix.top ? t('room.rv.mixOwn.' + own.key, { people: people || (own.key === 'family' ? '?' : 2) }) : ''));
    const lang = H.languages?.(rt);
    if (lang >= 3) out.info.push(t('room.rv.langs', { k: lang }));
    else if (H.monoShort(rt)) out.info.push(t('room.rv.short'));
    const nf = H.numberFacts?.(rt) || [];
    if (nf.length) out.info.push(t('room.rv.facts', { list: nf.map(x => t('room.rv.quote', { x })).join(', ') }));
    for (const c of X?.claimConflicts(item.extra?.claims, item.hints) || []) out.warn.push(c);
    const hr = H.hostReplies?.(rt);
    if (hr) out.info.push(hr.replied ? t('room.rv.replied', { replied: hr.replied, critical: hr.critical }) + (hr.fixing ? t('room.rv.fixing', { fixing: hr.fixing }) : '') : t('room.rv.noReply', { critical: hr.critical }));
    const tr = H.keywordTrend?.(rt);
    if (tr) out.warn.push(tr);
    // Nr. 201: Häufung von 5 Sternen und Allerweltstexte, nur als vorsichtiger Hinweis
    const fake = window.StayMatchFake?.check(rt, item.reviewCount);
    if (fake?.burst) out.warn.push(t('room.fake.burst', fake.burst));
    if (fake?.generic) out.warn.push(t('room.fake.generic', fake.generic));
    // R7-520: was Gäste im selben Monat über Kälte oder Hitze schrieben
    const s = H.seasonReviews?.(rt, checkin, { lat: item.lat });
    if (s) out.season = { head: t('room.season.' + s.kind, { month: I18n.date(new Date(2026, s.month, 15), { month: 'long' }), n: s.n }), quotes: s.quotes };
    return out;
  }
  T.reviewNotes = reviewNotes;

  // Backlog 412: die gelesenen Bewertungen zusammenfassen, auf dem Gerät und erst nach Klick
  function summaryBox(id, reviews) {
    if (!AI?.supported('Summarizer') || reviews.length < 3) return null;
    return AI.box({ h, id: `ai-reviews-${id}`, label: t('ai.reviews.label', { n: reviews.length }), prompt: window.StayMatchPrompts.reviewSummary, data: { reviews },
      view: points => h('ul', {}, points.map(p => h('li', {}, p))) });
  }

  // Nr. 190: nur die Bewertungen, die Freunde oder eine Gruppe nennen. Texte liegen nur im Speicher der Seite.
  function groupSection(item, people, open) {
    const all = roomTexts.get(item.id) || item.reviewTexts || [];
    if (!all.length) return null;
    const group = H.groupReviews(all);
    if (!group.length) return people >= 3 ? h('div', { class: 'muted' }, t('room.group.none', { n: all.length })) : null;
    const hints = H.reviewHintData(group.join('\n'), group).map(H.hintLabel);
    const cut = s => { const x = String(s).replace(/\s+/g, ' ').trim(); return x.length > 220 ? x.slice(0, 219) + '…' : x; };
    return h('details', { 'data-key': 'group', open: open ? '' : null },
      h('summary', { 'data-key': 'groupsum' }, t('room.group.summary', { k: group.length, total: all.length })),
      hints.length ? h('div', {}, warnText(hints.join(' · '))) : null,
      h('ul', { style: 'overflow-wrap:anywhere' }, group.slice(0, 5).map(x => h('li', {}, cut(x)))),
      group.length > 5 ? h('div', { class: 'muted' }, t('room.group.more', { n: group.length - 5 })) : null);
  }

  // R6-111: Stornofrist („12. Mai“) als Datum: Tage vor der Anreise und Tage, die ab heute noch bleiben. null, wenn nicht lesbar.
  function cancelDays(c, checkin, now = Date.now()) {
    if (c?.kind !== 'free' || !c.until) return null;
    const day = window.StayMatchReminders?.parseCancelDate(c.until, { checkin, at: now });
    if (!day) return null;
    const utc = s => Date.UTC(...s.split('-').map((v, i) => +v - (i === 1 ? 1 : 0)));
    const d = new Date(now), today = Date.UTC(d.getFullYear(), d.getMonth(), d.getDate());
    return { before: /^\d{4}-\d{2}-\d{2}$/.test(checkin || '') ? Math.round((utc(checkin) - utc(day)) / 864e5) : null, left: Math.round((utc(day) - today) / 864e5) };
  }

  // Backlog 182: die sechs Merkmale aus dem Ausstattungs-Abschnitt. Airbnb zeigt dort nur eine Auswahl,
  // darum heißt das Fehlende „nicht gelesen“, nicht „gibt es nicht“.
  const AMENITY_KEYS = ['wifi', 'kitchen', 'parking', 'ac', 'pool', 'washer'];
  function amenityLine(a) {
    const names = keys => keys.map(k => t('room.am.' + k)).join(', ');
    const has = AMENITY_KEYS.filter(k => a?.[k]);
    if (!has.length) return null;
    const rest = AMENITY_KEYS.filter(k => !a[k]);
    return h('div', { class: 'muted' }, t('room.am.line', { list: names(has) }), rest.length ? ' · ' + t('room.am.unread', { list: names(rest) }) : '');
  }

  // Backlog 410: was die Gruppe wünscht, die gelesene Ausstattung aber nicht nennt. 'aircon' kommt aus dem Viertel-Finder.
  const WANTED_AMENITY = { wifi: 'wifi', aircon: 'ac', ac: 'ac', kitchen: 'kitchen' };
  const missingAmenities = (a, wishes) => a ? [...new Set((wishes || []).map(k => WANTED_AMENITY[k]).filter(k => k && !a[k]))] : [];

  // R7: Hausregeln, Storno, Gastgeber und Kurtaxe als eine kompakte Zeile
  function factsLine(item, days) {
    const r = item.houseRules || {}, c = item.cancellation || {}, hi = item.hostInfo || {}, tx = item.touristTax || {};
    return [
      c.kind === 'free' ? (c.until ? t('room.fact.freeUntil', { until: c.until }) + (days?.before >= 0 ? t('room.fact.beforeArrival', { n: days.before }) : '') : t('room.fact.free')) : c.kind === 'nonrefundable' ? t('room.fact.nonrefundable') : c.kind === 'strict' ? t('room.fact.strict') : null,
      r.noParties && t('room.fact.noParties'),
      r.quietHours && typeof r.quietHours === 'object' ? t('room.fact.quiet', { from: r.quietHours.from, to: r.quietHours.to }) : r.quietHours === true ? t('room.fact.quietHours') : null,
      r.noSmoking && t('room.fact.noSmoking'),
      r.noPets ? t('room.fact.noPets') : r.petsAllowed ? t('room.fact.pets') : null,
      hi.superhost && 'Superhost',
      hi.responseTime === 'hour' ? t('room.fact.replyHour') : null,
      // Backlog 187: Antwortrate und seit wann dabei (Jahreszahl oder Anzahl Jahre, je nachdem, was die Seite nennt)
      hi.responseRate ? t('room.fact.replyRate', { p: hi.responseRate }) : null,
      hi.since ? t('room.fact.hostSince', { year: hi.since }) : hi.years ? t('room.fact.hostYears', { n: +hi.years }) : null,
      tx.extraOnSite && t('room.fact.tax'),
    ].filter(Boolean);
  }

  // IDEEN 294: Ankunft aus dem Viertel-Finder gegen das Check-in-Fenster des Inserats
  const hhmm = x => `${String(Math.floor(x / 60) % 24).padStart(2, '0')}:${String(x % 60).padStart(2, '0')}`;
  function arrivalNotes(item, at, wishes = []) {
    const out = { warn: [], info: [] };
    if (!at) return out;
    const [h, m] = at.split(':').map(Number), mins = h * 60 + m, late = mins < 360 ? mins + 1440 : mins; // nach Mitternacht zählt als spät
    // IDEEN 295: ab 21 Uhr zählt Self-Check-in; steht er schon als Wunsch da, meldet ihn die Wunsch-Zeile
    if ((mins >= 1260 || mins < 360) && !wishes.includes('selfCheckin')) {
      if (item.extra?.features?.selfCheckin) out.info.push(t('room.arrival.self', { at }));
      else if (item.extra?.amenRead) out.warn.push(t('room.arrival.noSelf', { at }));
    }
    const w = item.checkinWindow;
    if (!w) return out;
    if (w.to != null && late > w.to) out.warn.push(t('room.arrival.late', { at, to: hhmm(w.to) }));
    else if (w.from != null && mins >= 360 && mins < w.from) out.warn.push(t('room.arrival.early', { at, from: hhmm(w.from) }));
    else out.info.push(t('room.arrival.ok', { at }));
    return out;
  }

  // R7-693: 3 Stichpunkte zu Lage, Betten, Regeln; das Original auf der Seite bleibt einen Klick entfernt
  function descriptionBox(item) {
    const text = roomDescs.get(item.id);
    if (!AI?.supported('Summarizer') || !text || text.length < 200) return null;
    const original = () => document.querySelector('[data-section-id*="DESCRIPTION"]')?.scrollIntoView({ block: 'start' });
    return AI.box({ h, id: `ai-desc-${item.id}`, label: t('ai.desc.label'), prompt: window.StayMatchPrompts.descriptionPoints, data: { text },
      view: points => h('div', {}, h('ul', {}, points.map(p => h('li', {}, p))), h('button', { onclick: original }, t('ai.desc.original'))) });
  }

  // R7-687: Fotos auf Schreibtisch, Badewanne, Kinderbett prüfen. Nur „gesehen“, nie „fehlt“.
  const MAX_CHECKED = 6;
  function photoBox(item) {
    const urls = (roomPhotos.get(item.id) || []).slice(0, MAX_CHECKED);
    const prompt = window.StayMatchPrompts?.photoCheck;
    if (!AI?.supported('LanguageModel') || !urls.length || !prompt) return null;
    const view = photos => {
      const seen = prompt.THINGS.map(k => [k, photos.filter(p => p.value.includes(k)).map(p => p.n)]).filter(([, at]) => at.length);
      return h('div', {},
        seen.length ? h('div', {}, h('b', {}, `${AI.MARK} ${t('ai.photo.seen')}`), ' ' + seen.map(([k, at]) => `${t('ai.photo.' + k)} (${t('ai.photo.n', { list: at.join(', ') })})`).join(' · ')) : h('div', {}, `${AI.MARK} ${t('ai.photo.nothing')}`),
        h('div', { class: 'muted' }, t('ai.photo.checked', { n: photos.length })));
    };
    return AI.box({ h, id: `ai-photo-${item.id}`, label: t('ai.photo.label'), data: { urls: urls.map(u => P.sizedImage(u, 720)) }, view,
      run: (d, o) => AI.askPhotos(prompt, d.urls, o) });
  }

  // R7-690: widersprüchliche Bewertungen nebeneinander. Nur zum Lesen: ändert weder Punkte noch Gespeichertes
  function contradictionBox(item) {
    const reviews = roomTexts.get(item.id);
    if (!AI?.supported('LanguageModel') || !(reviews?.length > 1)) return null;
    const side = s => h('blockquote', { style: 'flex:1;min-width:0;margin:0;padding:4px 6px;border-left:3px solid currentColor' }, t('room.rv.quote', { x: s.quote }));
    const view = pairs => pairs.length
      ? h('div', {}, pairs.map(p => h('div', {}, p.topic ? h('b', {}, p.topic) : null, h('div', { class: 'row' }, side(p.a), side(p.b)))), h('div', { class: 'muted' }, t('ai.contra.only')))
      : h('div', { class: 'muted' }, t('ai.contra.none'));
    return AI.box({ h, id: `ai-contra-${item.id}`, label: t('ai.contra.label'), prompt: window.StayMatchPrompts.contradictions, data: { reviews }, view });
  }

  // R7-686: Frage an den Seitentext. Antwort nur mit Zitat, sonst „steht nicht drin“
  const questions = new Map(); // je Unterkunft die zuletzt gestellte Frage
  function askBox(item) {
    const text = roomPageTexts.get(item.id);
    if (!AI?.supported('LanguageModel') || !text) return null;
    const out = h('div', {});
    const input = h('input', { type: 'text', maxlength: '200', 'data-key': 'ask', placeholder: t('ai.ask.placeholder'), 'aria-label': t('ai.ask.label'), style: 'font:inherit;flex:1;min-width:0' });
    input.value = questions.get(item.id) || '';
    const show = auto => {
      const question = questions.get(item.id);
      if (!question) return;
      const view = a => a.found ? h('div', {}, a.answer, h('blockquote', { class: 'muted', style: 'margin:4px 0 4px 8px' }, t('room.rv.quote', { x: a.quote }))) : h('div', {}, t('ai.ask.none'));
      out.replaceChildren(AI.box({ h, id: `ai-ask-${item.id}`, label: t('ai.ask.button'), prompt: window.StayMatchPrompts.askListing, data: { question, text }, view, auto }));
    };
    const ask = () => { const q = input.value.trim(); if (q) { questions.set(item.id, q); show(true); } };
    input.onkeydown = e => { if (e.key === 'Enter') ask(); };
    show(false);
    return h('div', {}, h('b', {}, t('ai.ask.label')), h('div', { class: 'row' }, input, h('button', { onclick: ask }, t('ai.ask.button'))), out);
  }

  // R7-685: Hausregel-Text in Felder, als gekennzeichnete Vermutung neben den gelesenen Regeln
  function rulesBox(item) {
    const rules = roomRules.get(item.id);
    if (!AI?.supported('LanguageModel') || !rules || rules.trim().length < 20) return null;
    const value = f => ['allowed', 'forbidden', 'limited'].includes(f.value) ? t('ai.hr.' + f.value) : f.key === 'minAge' ? t('ai.hr.years', { v: f.value }) : f.value;
    const view = fields => h('div', {}, h('b', {}, `${AI.MARK} ${t('ai.hr.guess')}`), fields.length
      ? h('ul', {}, fields.map(f => h('li', {}, `${t('ai.hr.' + f.key)}: ${value(f)}`, h('div', { class: 'muted' }, t('room.rv.quote', { x: f.quote })))))
      : h('div', { class: 'muted' }, t('ai.hr.none')));
    return AI.box({ h, id: `ai-rules-${item.id}`, label: t('ai.hr.label'), prompt: window.StayMatchPrompts.houseRules, data: { rules }, view });
  }

  // R7-681: Hausregeln und die ersten Bewertungs-Ausschnitte auf Klick in deine Sprache, nur anzeigen, nie speichern
  const MAX_SNIPPETS = 8, SNIPPET = 300, MAX_RULES = 1500;
  function translateBox(item) {
    if (!TR?.supported() || !AI) return null;
    const rules = (roomRules.get(item.id) || '').slice(0, MAX_RULES).trim();
    const reviews = (roomTexts.get(item.id) || []).slice(0, MAX_SNIPPETS).map(x => x.length > SNIPPET ? x.slice(0, SNIPPET) + ' …' : x);
    if (!rules && !reviews.length) return null;
    const names = new Intl.DisplayNames([I18n.locale()], { type: 'language' });
    const view = list => list.length
      ? h('ul', {}, list.map(x => h('li', {}, h('b', {}, x.i < (rules ? 1 : 0) ? t('ai.tr.rules') : t('ai.tr.review')), ` ${t('ai.tr.from', { lang: names.of(x.from) })} `, x.text)))
      : h('div', { class: 'muted' }, t('ai.tr.none'));
    return AI.box({ h, id: `ai-tr-${item.id}`, label: t('ai.tr.label'), data: { texts: rules ? [rules, ...reviews] : reviews, to: TR.userLang() }, view,
      run: (d, o) => TR.translate(d.texts, d.to, o) });
  }

  // R7-694: Schlagworte aus deiner Notiz vorschlagen. Etikett wird erst, was du anklickst (höchstens 5, wie von Hand)
  const tagNotes = new Map(); // je Unterkunft: Stand der Notiz beim Klick auf „vorschlagen“
  const tagMark = (item, tag) => (Array.isArray(item.aiTags) && item.aiTags.includes(tag) ? AI?.MARK || '🤖' : '🏷');
  function tagSuggest(item, note, accept) {
    const N = window.StayMatchPrompts?.noteTags;
    if (!N) return null;
    const out = h('div', { class: 'sm-tagsuggest' });
    const chips = (tags, fromModel) => h('div', { class: 'chips' }, tags.filter(x => !(item.tags || []).includes(x)).map(x =>
      h('button', { 'aria-label': t('ai.tags.add', { tag: x }), onclick: () => accept(x, fromModel) }, `＋ ${fromModel ? AI.MARK + ' ' : ''}${x}`)));
    const fill = () => {
      const text = tagNotes.get(item.id);
      if (text == null) return;
      const rules = N.split(text);
      out.replaceChildren(...[
        rules.length ? chips(rules, false) : h('div', { class: 'muted', role: 'status' }, t('ai.tags.none')),
        AI?.supported('LanguageModel') && text.trim() ? AI.box({ h, id: `ai-tags-${item.id}`, label: t('ai.tags.model'), prompt: N, data: { note: text }, view: tags => chips(tags, true) }) : null,
      ].filter(Boolean));
    };
    fill();
    return h('div', {}, h('button', { 'data-key': 'tagsuggest', onclick: () => { tagNotes.set(item.id, note.value); fill(); } }, t('ai.tags.rules')), out);
  }

  // R7-695: das Modell schlägt Wörter aus den gelesenen Bewertungen vor; in deine Liste kommt nur, was du anklickst
  const MAX_WARN_WORDS = 100;
  function warnWordsBox(item, ctx, area) {
    const reviews = roomTexts.get(item.id);
    if (!AI?.supported('LanguageModel') || !reviews?.length) return null;
    const accept = async word => {
      const { myWarnWords = [] } = await chrome.storage.local.get('myWarnWords');
      const words = [...new Set([...myWarnWords, word])].slice(-MAX_WARN_WORDS);
      await chrome.storage.local.set({ myWarnWords: words });
      ctx.aiWords = words;
      roomPanel(await save(item.id, { aiWords: H.wordHits(words, reviews) }), area, ctx);
    };
    const view = words => h('div', { class: 'chips' }, words.map(w => (ctx.aiWords || []).some(x => x.toLowerCase() === w.toLowerCase())
      ? h('span', { class: 'muted' }, `✓ ${AI.MARK} ${w}`)
      : h('button', { 'aria-label': t('ai.words.add', { word: w }), onclick: () => accept(w) }, `＋ ${AI.MARK} ${w}`)));
    return AI.box({ h, id: `ai-words-${item.id}`, label: t('ai.words.label'), prompt: window.StayMatchPrompts.warnWords, data: { reviews }, view });
  }

  // Stichworte anklickbar (Backlog 724): springt zu einer Bewertung auf der Seite, die das Stichwort enthält; weitere Klicks zur nächsten.
  // Ohne lesbare Bewertungen bleiben es schlichte Wörter. Geladen oder geklickt wird auf Airbnb nichts.
  const jumpAt = new Map(); // zuletzt gezeigter Treffer je Stichwort, solange die Seite offen ist
  const sameHint = (a, b) => a.key === b.key && a.positive === b.positive && !!a.negated === !!b.negated;
  function jumpToReview(hint) {
    const hits = outer(REVIEWS).filter(e => H.reviewHintData(e.innerText, [e.innerText]).some(x => sameHint(x, hint)));
    if (!hits.length) return null;
    const id = `${location.pathname}|${hint.key}|${hint.positive}|${!!hint.negated}`;
    const i = ((jumpAt.get(id) ?? -1) + 1) % hits.length;
    jumpAt.set(id, i);
    const el = hits[i];
    const calm = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
    el.scrollIntoView?.({ block: 'center', behavior: calm ? 'auto' : 'smooth' });
    // kurz hervorheben und fokussieren, damit auch Tastatur und Screenreader dort landen; danach alles zurück
    const had = el.getAttribute('tabindex');
    if (had == null) { el.setAttribute('tabindex', '-1'); el.addEventListener('blur', () => el.removeAttribute('tabindex'), { once: true }); }
    el.style.outline = '3px solid #5b47d6'; el.style.outlineOffset = '4px';
    clearTimeout(el.smTimer); el.smTimer = setTimeout(() => { el.style.outline = ''; el.style.outlineOffset = ''; }, 2500);
    el.focus({ preventScroll: true });
    return { i: i + 1, n: hits.length };
  }
  function keywords(hints) {
    const readable = outer(REVIEWS).length > 0;
    const status = h('span', { class: 'sr', role: 'status' }), missing = h('div', {});
    const parts = hints.map((x, i) => {
      const e = H.readHint(x), label = H.hintLabel(x);
      const word = readable && e.key ? h('button', { class: 'kw', 'data-key': 'kw-' + i, title: t('room.kw.title'), onclick: () => {
        const at = jumpToReview(e);
        missing.textContent = at ? '' : t('room.kw.missing');
        status.textContent = at ? t('room.kw.shown', at) : '';
      } }, warnText(label)) : warnText(label);
      return [i ? ' · ' : '', word];
    });
    return [...parts.flat(), status, missing];
  }

  // Fragen an den Gastgeber (Backlog 725), nur aus dem, was auf der Seite fehlt. Ein fehlender Abschnitt heißt „nicht gelesen“,
  // darum wird gefragt statt behauptet. StayMatch kopiert nur auf Klick und sendet nie etwas.
  const MAX_QUESTIONS = 5;
  function hostQuestions(item, ctx) {
    const x = item.extra || {}, f = x.features || {}, am = item.amenities, sp = ctx.sp || {}, out = [];
    const said = key => (item.hints || []).some(y => H.readHint(y).key === key);
    if (!f.elevator && !x.floor?.ground && !said('noelevator')) out.push('elevator');
    if (!item.bedKinds) out.push('beds');
    if (am && !am.wifi && !said('WLAN') && !said('WLAN defekt')) out.push('wifi');
    const month = +String(sp.checkin || '').slice(5, 7);
    const warm = (ctx.wishes || []).some(w => w === 'aircon' || w === 'ac') || (!!X && !!month && X.isSummer(item.lat, month));
    if (warm && !am?.ac && !f.ac && !said('noac')) out.push('ac');
    if (sp.nights >= 7 && !am?.washer && !f.washer) out.push('washer');
    if (!item.cancellation) out.push('cancel');
    return out.slice(0, MAX_QUESTIONS).map(k => t('room.ask.' + k));
  }
  function questionsBox(item, ctx, open) {
    const list = hostQuestions(item, ctx);
    if (!list.length) return null;
    return h('details', { 'data-key': 'ask', open: open ? '' : null }, h('summary', { 'data-key': 'asksum' }, t('room.ask.summary', { n: list.length })),
      h('ul', {}, list.map(q => h('li', {}, q))),
      h('button', { 'data-key': 'askcopy', onclick: async e => { const btn = e.target; btn.textContent = (await copyText(list.map(q => '- ' + q).join('\n'))) ? t('panel.copied') : t('panel.notPossible'); } }, t('room.ask.copy')),
      h('div', { class: 'muted' }, t('room.ask.note')));
  }

  function roomPanel(item, area, ctx = {}) {
    const setVote = async v => { clearTimeout(roomTimers.get(item.id)); roomTimers.delete(item.id); const { quick = {} } = await chrome.storage.local.get('quick'); roomPanel(await save(item.id, { vote: item.vote === v ? 0 : v, voteAt: Date.now(), tasteProfile: quick.profile || null, note: note.value }), area, ctx); }; // R7-597 // 2. Klick hebt auf
    // Sterne 1–5 setzen die Stimme mit; 2. Klick auf denselben Stern hebt beides auf
    const setStars = async n => {
      const stars = item.stars === n ? 0 : n;
      clearTimeout(roomTimers.get(item.id)); roomTimers.delete(item.id);
      roomPanel(await save(item.id, { stars, vote: stars ? Math.sign(stars - 3) : 0, voteAt: Date.now(), note: note.value }), area, ctx);
    };
    // Gruppen-Abstimmung ohne Server: Text mit Link kopieren; alles steht hinter „#“ und geht an keinen Server
    const voteText = () => {
      const data = { h: location.hostname, i: String(item.id), t: String(item.title || '').slice(0, 80), v: {} };
      return t('room.group.text', { title: data.t || t('search.place') }) + `\n${VOTE_URL}#a=${encodeURIComponent(JSON.stringify(data))}`;
    };
    if (currentRoom && currentRoom.item.id !== item.id) SMC.rootOf('sm-room')?.querySelector('.box')?.setAttribute('data-stale', '');
    currentRoom = { item, ctx, setVote, copiedContact: ctx.copiedContact, redraw: () => roomPanel(item, area, ctx), warnContact: () => { if (!ctx.copiedContact) roomPanel({ ...item, note: note.value }, area, { ...ctx, copiedContact: true }); } };
    // R7-534: Warnungen, die älter als eine gemeldete Renovierung sind, wandern abgeschwächt nach „Mehr Hinweise“
    const outdated = H.renovationOutdated(roomAllTexts.get(item.id) || []);
    const isOld = x => { const e = H.readHint(x); return !e.positive && outdated.includes(e.key); };
    const oldWarns = H.warnings((item.hints || []).filter(isOld)), hints = (item.hints || []).filter(x => !isOld(x));
    const conflicts = R.reviewConflicts(hints, ctx.wishes);
    // Warnungen, die schon als Konflikt mit deinen Wünschen genannt sind, nicht doppelt zeigen
    const safe = H.safety(item.hints), otherHints = (item.hints || []).filter(x => !H.isSafety(x));
    const safeLine = ['area', 'flat'].filter(k => safe[k].length).map(k => t('room.safety.' + k, { list: safe[k].join(', ') })).join(' · ');
    const warns = H.warnings(hints.filter(x => !H.isSafety(x))).filter(w => !conflicts.some(c => c.endsWith(w.replace(/^⚠️\s*/, ''))));
    const ppn = item.pricePerNight && ctx.people > 1 ? Math.round(item.pricePerNight / ctx.people) : null;
    // R6-83: sichtbare Beschriftung (der Platzhalter verschwindet beim Tippen) und verknüpfter Hilfetext
    const note = h('textarea', { id: 'sm-note', placeholder: t('room.note.placeholder'), 'aria-describedby': 'sm-note-hint' });
    // IDEEN 351: Noch nicht Gespeichertes geht beim Neuaufbau vor. value statt innerHTML → kein Code-Einschleusen
    note.value = pendingNotes.get(item.id)?.note.value ?? item.note ?? '';
    note.oninput = () => {
      item.note = note.value;
      clearTimeout(roomTimers.get(item.id)); clearTimeout(savedTimer); showSaved(false); pendingNotes.set(item.id, { note, item });
      roomTimers.set(item.id, setTimeout(async () => {
        roomTimers.delete(item.id); pendingNotes.delete(item.id);
        const value = note.value, saved = await save(item.id, { note: value });
        // nicht bei Fehlschlag, nach einem Update der Erweiterung oder wenn inzwischen weitergetippt wurde
        if (saved.failed || !SMC.alive() || note.value !== value || currentRoom?.item.id !== item.id) return;
        showSaved(true);
        clearTimeout(savedTimer); savedTimer = setTimeout(() => showSaved(false), T.savedShow ?? 2000);
      }, T.noteDelay ?? 400));
    };
    // Notizvorlagen: hängt eine Zeile an die Notiz an (schon vorhandene nicht doppelt) und speichert wie beim Tippen
    const templates = ['location', 'noise', 'bed', 'price', 'ask'].map(k => h('button', { onclick: () => {
      const line = t('room.tpl.' + k);
      if (!note.value.split('\n').includes(line)) note.value = [note.value.trimEnd(), line].filter(Boolean).join('\n');
      note.oninput();
      note.scrollTop = note.scrollHeight;
    } }, t('room.tpl.' + k)));
    // Etiketten („Plan A/B“): Schnellwahl plus eigene, bis zu 5; sichtbar und filterbar im Popup
    const tags = item.tags || [];
    // Schnellwahl: Pläne und häufige Schlagworte; gespeicherte Etiketten (auch aus der anderen Sprache) bleiben als Chip sichtbar
    const quickTags = ['Plan A', 'Plan B', 'Plan C', ...t('room.tag.quick').split('|')];
    const setTags = async (next, extra = {}) => roomPanel(await save(item.id, { tags: next.slice(0, 5), note: note.value, ...extra }), area, ctx);
    const acceptTag = (tag, fromModel) => {
      if (tags.includes(tag) || tags.length >= 5) return;
      setTags([...tags, tag], fromModel ? { aiTags: [...new Set([...(item.aiTags || []), tag])].slice(-20) } : {});
    };
    const tagInput = h('input', { type: 'text', maxlength: '20', placeholder: t('room.tag.placeholder'), 'aria-label': t('room.tag.aria'), style: 'width:110px;font:inherit' });
    tagInput.onkeydown = e => { if (e.key === 'Enter') { const t = tagInput.value.replace(/[<>]/g, '').trim().slice(0, 20); if (t && !tags.includes(t)) setTags([...tags, t]); } };
    const ph = item.priceHistory || [];
    const lastP = ph.at(-1), firstSame = lastP && ph.find(e => priceKey(e) === priceKey(lastP));
    const change = firstSame && firstSame !== lastP ? Math.round((lastP.p / firstSame.p - 1) * 100) : 0;
    const days = cancelDays(item.cancellation, ctx.sp?.checkin);
    const facts = factsLine(item, days), fs = ctx.fromSearch;
    const short = String(item.title || t('search.place')).slice(0, 60);
    const visitsText = item.visits > 1 ? t('room.visits.many', { n: item.visits }) : t('room.visits.first');
    // R7 E: Zusatz-Hinweise. Wichtiges sichtbar (warn), der Rest gesammelt in „Mehr Hinweise“
    const sp = ctx.sp || {};
    const nights = sp.nights || null;
    const total = item.stayTotal ?? (item.pricePerNight && nights ? item.pricePerNight * nights : null);
    const notes = X ? X.roomNotes(item.extra, { people: ctx.people, children: sp.children, infants: sp.infants, pets: sp.pets, nights, checkin: sp.checkin, lat: item.lat, lon: item.lon, country: item.country, wishes: ctx.wishes,
      beds: item.beds, sleeps: item.sleeps, bedKinds: item.bedKinds, partyPeople: ctx.partyPeople, tripPeople: ctx.tripPeople, peopleSource: ctx.peopleSource, total, currency: item.currency, responseTime: item.hostInfo?.responseTime, hostSince: item.hostInfo?.since, hostMonths: item.hostInfo?.months, noParties: item.houseRules?.noParties, quietHours: item.houseRules?.quietHours, noPets: item.houseRules?.noPets, noSmoking: item.houseRules?.noSmoking, smoker: ctx.smoker, couples: ctx.couples, bedrooms: item.bedrooms, myLangs: navigator.languages,
      city: [item.city, item.locality], kind: item.kind,
      text: `${item.title || ''}` }) : { warn: [], show: [], info: [], plus: [] };
    const missing = missingAmenities(item.amenities, ctx.wishes);
    // was schon als „gewünscht, aber nicht gefunden“ dasteht, nicht ein zweites Mal als einzelner Wunsch
    const xw = X ? (ctx.wishes || []).filter(k => X.EXTRA_WISHES[k] && !missing.includes(WANTED_AMENITY[k])).map(k => [X.EXTRA_WISHES[k], X.EXTRA_WISHES[k].check(item.extra, item, item)]) : [];
    const wishMiss = xw.filter(([w, r]) => r === false && w.no && !(w === X.EXTRA_WISHES.pets && X.assistance(ctx.wishes))).map(([w]) => t('room.wishMiss', { ok: w.ok, no: w.no }));
    const wishHit = xw.filter(([, r]) => r === true).map(([w]) => `✓ ${w.ok}`);
    const mem = ctx.memory || { warn: [], info: [], plus: [] };
    const topWarnExtra = [];
    const rv = reviewNotes(item, ctx.people, { children: sp.children, types: ctx.tripTypes }, ctx.sp?.checkin);
    if (oldWarns.length) rv.info.push(t('room.rv.beforeRenov', { list: oldWarns.map(x => x.replace(/^⚠️\s*/, '')).join(', ') }));
    const rt = roomTexts.get(item.id) || [], mentions = H.reviewMentions(rt);
    const fromGroups = ctx.people === 1 ? null : H.groupKeywords(rt); // Backlog 411: allein reisen interessiert das nicht
    // R7 E: Teilnoten, Rabatt, Last-Minute, Gastgeber-Bilanz, Videocall-Ruhe, Kontaktdaten kopiert
    const sr = X ? X.subRatingNotes(item.subRatings, ctx.wishes) : { warn: [], info: [] };
    rv.warn.push(...sr.warn); rv.info.push(...sr.info);
    const dealLine = SMC.dealText(item.deal || (item.lastMinute ? 'lastMinute' : null), sp);
    if (dealLine) rv.info.push(dealLine);
    const arr = arrivalNotes(item, ctx.arrival, ctx.wishes);
    rv.warn.push(...arr.warn); rv.info.push(...arr.info);
    const hist = (item.priceHistory || []).slice(0, -1), cur0 = (item.priceHistory || []).at(-1);
    const dh = X && cur0 ? X.discountHonesty(item.wasPrice, item.pricePerNight, hist, e => priceKey(e) === priceKey(cur0)) : null;
    if (dh) rv.warn.push(dh);
    // R7-549: ohne eigene Bewertungen zählt die Bilanz des Gastgebers; eine bekannte schwache Gesamtnote nimmt die Entwarnung zurück
    const newExperienced = !item.reviewCount && item.hostReviews >= 50 && (item.hostRating == null || R.experiencedHost(item.hostReviews, item.hostRating))
      ? t('room.newListing', { k: item.hostReviews }) : null;
    if ((ctx.wishes || []).includes('workspace') && H.findWarning(item.hints, ['Baustelle', 'laut', 'Klimaanlage laut'])) rv.warn.push(t('room.workspaceNoise'));
    if (ctx.locClaim) topWarnExtra.push(ctx.locClaim);
    if (ctx.copiedContact) topWarnExtra.push(t('room.copiedContact'));
    // R6-29: wenige Fotos nur bei Wunsch „Luxus“ melden
    if (R.fewPhotos(item.photoCount, ctx.wishes)) topWarnExtra.push(t('rank.photos.few', { n: item.photoCount }));
    // Studio (0 Schlafzimmer) braucht kein Schlafzimmer-Foto
    for (const r of item.noRoomPhotos || []) if (r === 'bath') rv.warn.push(t('room.photos.noBath')); else if (item.bedrooms !== 0) rv.warn.push(t('room.photos.noBedroom'));
    const aiOwn = H.wordHits(ctx.aiWords, roomTexts.get(item.id));
    if (aiOwn.length) topWarnExtra.push(t('ai.words.hit', { words: aiOwn.join(', ') }));
    // R7-703: alles von dieser Seite, außer was aus deinem Verlauf und deinen Stimmen stammt
    const own = new Set([...mem.warn, ...mem.info, ...mem.plus.map(x => '👍 ' + x)]);
    const icon = x => SMC.sourceIcon(own.has(x) ? 'note' : 'room');
    if (ctx.loc?.warn) rv.warn.push(ctx.loc.warn);
    const topWarn = [...topWarnExtra, ...wishMiss, ...notes.warn, ...mem.warn, ...rv.warn];
    const more = [...wishHit, ...notes.plus.map(x => '👍 ' + x), ...mem.plus.map(x => '👍 ' + x), ...notes.info, ...mem.info, ...rv.info];
    const booked = item.booked;
    const setBooked = async () => {
      const b = booked ? null : { at: Date.now(), score: fs?.score ?? null, checkin: sp.checkin || null, checkout: sp.checkout || null, nights, people: ctx.people || null, total, currency: item.currency || null,
        why: (fs?.why || []).slice(0, 3), cancel: item.cancellation?.kind === 'free' ? item.cancellation.until || 'ja' : null }; // Entscheidungsnotiz: die drei Hauptgründe aus der Suche
      clearTimeout(roomTimers.get(item.id)); roomTimers.delete(item.id);
      roomPanel(await save(item.id, { booked: b, note: note.value }), area, ctx);
    };
    // R7-649: Stammwohnung festlegen (höchstens eine, ein neuer Klick ersetzt sie)
    const isHome = ctx.home?.id === item.id;
    const setHome = async () => {
      // Stand frisch lesen: ein anderer Tab kann inzwischen eine andere Stammwohnung gesetzt haben
      const { home: cur = null } = await chrome.storage.local.get('home');
      let next = { id: item.id, title: String(item.title || '').slice(0, 120), lat: item.lat ?? null, lon: item.lon ?? null };
      if (isHome) next = cur?.id === item.id ? null : cur;
      if (!isHome) await chrome.storage.local.set({ home: next }); else if (cur?.id === item.id) await chrome.storage.local.remove('home');
      if (location.pathname.match(P.ROOM_RE)?.[1] !== item.id) return; // inzwischen weitergeblättert
      roomPanel({ ...item, note: note.value }, area, { ...ctx, home: next });
    };
    // R7-518: nur eine lokale Erinnerung; die Seite öffnest du selbst, der Preisverlauf vergleicht dann
    const setRevisit = async () => {
      const revisit = item.revisit ? null : { at: Date.now(), when: window.StayMatchReminders.revisitAt() };
      clearTimeout(roomTimers.get(item.id)); roomTimers.delete(item.id);
      const next = await save(item.id, { revisit, note: note.value });
      roomPanel(next, area, { ...ctx, revisitBlocked: !!revisit && !(await mayNotify()) });
    };
    const advInput = booked && ctx.people > 1 && total ? h('input', { type: 'text', id: 'sm-adv', 'data-key': 'advnights', maxlength: '300', placeholder: t('room.advance.placeholder'), style: 'display:block;width:100%;box-sizing:border-box;border:1px solid var(--line);border-radius:8px;padding:3px 6px;background:var(--bg);color:var(--fg);font:inherit' }) : null;
    if (advInput) { advInput.value = advanceNights.get(item.id) || ''; advInput.oninput = () => advanceNights.set(item.id, advInput.value); }
    const copyAdvance = async e => {
      const btn = e.target, typed = advInput.value.trim(), stays = typed ? X.parseStays(typed) : null;
      if (typed && !stays) { btn.textContent = t('room.advance.bad'); return; }
      btn.textContent = (await copyText(X.advanceText(total, ctx.people, item.currency, item.cancellation, { due: X.payBy(), stays }))) ? t('panel.copied') : t('panel.notPossible');
    };
    // eingeklappt und „Mehr Hinweise“ offen bleiben beim Neuaufbau erhalten
    const old = SMC.rootOf('sm-room');
    const minimized = old?.querySelector('.box')?.classList.contains('min') ?? !!ctx.min;
    const moreOpen = !!old?.querySelector('details[data-key="more"]')?.open;
    panel('sm-room', visitsText, [
      // R7: Betrugshinweise dort, wo gebucht wird, ganz oben
      item.scamSignals?.length ? h('div', { class: 'err', role: 'alert' }, h('b', {}, warnText(t('room.scam.head'))), item.scamSignals.join(' · '), t('room.scam.tail'), scamHelp()) : null,
      ctx.place ? h('div', {}, h('b', {}, t('room.place', { rank: ctx.place.rank, of: ctx.place.of })), t('room.place.tail')) : null,
      // R7: Passt-Wert aus deiner letzten Suche, wenn du von dort kommst
      fs?.score != null ? h('div', {}, h('b', { class: 'pill', style: `background:${SMC.scoreColor(fs.score)}` }, t('room.score', { score: fs.score })), ` · ${R.scoreWord(fs.score)}`, t('room.score.tail'), (fs.why || []).length ? ` · ${fs.why.slice(0, 2).join(' · ')}` : '') : null,
      fs?.score == null && ctx.here ? h('div', {}, h('b', {}, t('room.score', { score: ctx.here.score })), ` · ${R.scoreWord(ctx.here.score)}`, t('room.score.here'), ctx.here.why.length ? ` · ${ctx.here.why.slice(0, 2).join(' · ')}` : '',
        ctx.here.coverage.have < ctx.here.coverage.of ? h('div', { class: 'muted' }, t('search.coverage', { have: ctx.here.coverage.have, of: ctx.here.coverage.of })) : null) : null,
      ctx.centreM != null ? h('div', { class: 'muted' }, t('search.mapDistance', { d: I18n.far(ctx.centreM) })) : null,
      X?.holidayNote(SMC.settings.state, sp.checkin, sp.checkout) ? h('div', { class: 'muted sm-holidays' }, X.holidayNote(SMC.settings.state, sp.checkin, sp.checkout)) : null,
      ctx.paused ? h('div', { class: 'muted', role: 'status' }, t('room.paused')) : null,
      // R6-101: stiller Hinweis, welche Abschnitte nicht gelesen wurden (kein Alarm: Airbnb lädt manches erst beim Scrollen)
      ctx.unread?.length ? h('div', { class: 'muted' }, t('room.unread', { list: ctx.unread.map(k => t('room.unread.' + k)).join(', ') })) : null,
      h('div', {}, item.rating ? `⭐ ${item.rating}${item.reviewCount ? ` (${item.reviewCount})` : ''}` : t('room.noStars')),
      rv.quota ? h('div', { class: 'muted' }, rv.quota) : null, // R7-538: direkt bei den Sternen
      area ? h('div', {}, t(ctx.solo ? 'room.area.solo' : 'room.area.group', { name: area.name, total: area.total })) : null,
      ctx.loc?.line ? h('div', { class: 'muted' }, ctx.loc.line) : null,
      ctx.walks ? h('div', { class: 'muted' }, ctx.walks) : null,
      ctx.own ? h('div', { class: 'muted' }, ctx.own) : null,
      ...SMC.areaLines(area),
      ctx.outside ? h('div', { class: 'muted outside-areas' }, t('search.outsideAreas')) : null,
      area?.border && !area.approx ? h('div', { class: 'muted' }, R.borderText(area)) : null,
      SMC.spotLine(item, area),
      ppn ? h('div', {}, h('b', {}, R.money(ppn, item.currency)), t('room.perPersonNight')) : null,
      ctx.bookTotal && ctx.people > 1 ? h('div', {}, h('b', {}, R.money(ctx.bookTotal.total / ctx.people, ctx.bookTotal.currency)), t('room.perPersonTotal', { total: R.money(ctx.bookTotal.total, ctx.bookTotal.currency), n: ctx.people })) : null,
      facts.length ? h('div', { class: 'muted' }, facts.join(' · ')) : null,
      amenityLine(item.amenities),
      missing.length ? h('div', { class: 'warn' }, icon('amenities'), warnText('⚠️ ' + t('room.am.missing', { list: missing.map(k => t('room.am.' + k)).join(', ') }))) : null,
      streetLinks(item),
      days && days.left >= 0 && days.left < 7 ? h('div', { class: 'warn' }, '⚠️ ' + (days.left ? t('room.cancelSoon', { n: days.left }) : t('room.cancelToday'))) : null,
      booked ? h('div', {}, h('b', {}, h('span', { 'aria-hidden': 'true' }, '✅ '), t('room.booked').replace(/^✅\s*/, '')), booked.checkin ? ` · ${booked.checkin}${booked.checkout ? t('room.booked.to') + booked.checkout : ''}` : '', booked.why?.length ? h('div', { class: 'muted' }, t('room.booked.why') + booked.why.join(' · ')) : null) : null,
      ...conflicts.map(c => h('div', { class: 'warn' }, icon(c), warnText('⚠️ ' + c))),
      ...topWarn.map(c => h('div', { class: 'warn' }, icon(c), warnText('⚠️ ' + c))),
      X?.assistance(ctx.wishes) ? SMC.assistanceNote() : null,
      newExperienced ? h('div', {}, warnText('👍 ' + newExperienced)) : null,
      ...(notes.show || []).map(x => h('div', {}, warnText('ℹ️ ' + x))),
      rv.season ? h('div', { class: 'sm-season' }, h('b', {}, rv.season.head), h('ul', {}, rv.season.quotes.map(q => h('li', {}, t('room.rv.quote', { x: q }))))) : null,
      item.scamInfos?.length ? h('div', { class: 'muted' }, item.scamInfos.join(' · ')) : null, // R6-112: kein Alarm
      (ctx.copiedContact || notes.fraud) && !item.scamSignals?.length ? h('div', { class: 'muted' }, scamHelp()) : null,
      warns.length ? h('div', { class: 'err' }, h('b', {}, t('room.watchOut')), warns.map(x => x.replace(/^⚠️\s*/, '')).join(' · ')) : null,
      safeLine ? h('div', { class: H.warnings(hints.filter(H.isSafety)).length ? 'warn' : 'muted' }, h('b', {}, t('room.safety.head')), warnText(safeLine)) : null,
      otherHints.length ? h('div', { class: 'muted' }, (item.reviewsRead ? item.reviewCount ? t('room.fromReviewsReadOf', { read: item.reviewsRead, total: item.reviewCount }) : t('room.fromReviewsRead', { read: item.reviewsRead }) : t('room.fromReviews')), ...keywords(otherHints)) : null,
      item.vote === 1 && item.priceDrop && item.priceDrop.ci === ctx.sp?.checkin && item.priceDrop.n === ctx.sp?.nights && (!item.currency || item.priceDrop.c === item.currency) ? h('div', { role: 'status' }, h('b', {}, t('room.priceDrop', { from: R.money(item.priceDrop.from, item.priceDrop.c), to: R.money(item.priceDrop.to, item.priceDrop.c) }))) : null,
      descriptionBox(item),
      rulesBox(item),
      askBox(item),
      photoBox(item),
      contradictionBox(item),
      translateBox(item),
      warnWordsBox(item, ctx, area),
      mentions.length ? h('div', { class: 'muted' }, t('room.rv.mentions', { total: rt.length, list: mentions.map(m => t('room.rv.mention', { n: m.mentions, what: H.hintName(m) })).join(', ') })) : null,
      fromGroups?.hints.length ? h('div', { class: 'muted' }, t('room.rv.groups', { n: fromGroups.n }), warnText(fromGroups.hints.map(H.hintLabel).join(' · '))) : null,
      summaryBox(item.id, rt),
      change ? h('div', { class: 'muted' }, t('room.priceChange', { v: (change > 0 ? '+' : '') + change })) : null,
      more.length ? h('details', { 'data-key': 'more', open: moreOpen ? '' : null }, h('summary', { 'data-key': 'moresum' }, t('room.moreHints', { c: more.length })), h('ul', {}, more.map(x => h('li', {}, icon(x), warnText(x))))) : null,
      questionsBox(item, ctx, !!old?.querySelector('details[data-key="ask"]')?.open),
      groupSection(item, ctx.people, !!old?.querySelector('details[data-key="group"]')?.open),
      h('div', { class: 'row' },
        h('button', { 'data-key': 'like', class: item.vote === 1 ? 'on' : '', 'aria-pressed': String(item.vote === 1), 'aria-keyshortcuts': 'Alt+Shift+L', title: 'Alt+Shift+L', onclick: () => setVote(1) }, t('room.like')),
        h('button', { 'data-key': 'dislike', class: item.vote === -1 ? 'on' : '', 'aria-pressed': String(item.vote === -1), 'aria-keyshortcuts': 'Alt+Shift+N', title: 'Alt+Shift+N', onclick: () => setVote(-1) }, t('room.dislike')),
        h('button', { 'data-key': 'home', class: isHome ? 'on' : '', 'aria-pressed': String(isHome), onclick: setHome }, t(isHome ? 'room.home' : 'room.setHome'))),
      h('div', { class: 'row', role: 'group', 'aria-label': t('room.stars.aria') }, [1, 2, 3, 4, 5].map(n => h('button', { 'data-key': 'star' + n, class: item.stars === n ? 'on' : '', 'aria-pressed': String(item.stars === n), 'aria-label': t('room.stars.one', { n }), title: t('room.stars.one', { n }), onclick: () => setStars(n) }, n <= (item.stars || 0) ? '★' : '☆'))),
      h('div', { class: 'row' },
        h('button', { 'data-key': 'booked', class: booked ? 'on' : '', 'aria-pressed': String(!!booked), onclick: setBooked }, booked ? t('room.booked') : t('room.markBooked')),
        advInput && X ? h('button', { onclick: copyAdvance }, t('room.advance')) : null),
      advInput && X ? h('label', { for: 'sm-adv', class: 'muted', style: 'display:block' }, t('room.advance.nights'), advInput) : null,
      h('div', { class: 'row' },
        h('button', { 'data-key': 'revisit', class: item.revisit ? 'on' : '', 'aria-pressed': String(!!item.revisit), onclick: setRevisit }, t(item.revisit ? 'room.revisit.on' : 'room.revisit'))),
      ctx.revisitBlocked ? h('div', { class: 'muted', role: 'status' }, t('room.revisit.blocked'), ' ', h('button', { onclick: () => chrome.runtime.sendMessage({ type: 'sm-options' }) }, t('room.revisit.options'))) : null,
      h('div', { class: 'row' }, h('button', { 'data-key': 'group', title: t('room.group.title'), onclick: async e => { e.target.textContent = (await copyText(voteText())) ? t('panel.copied') : t('panel.notPossible'); } }, t('room.group.button'))),
      introBox(item, ctx),
      h('div', { class: 'chips', role: 'group', 'aria-label': t('room.labels.aria') }, ...[...quickTags, ...tags.filter(t => !quickTags.includes(t))].map(t => h('button', { class: tags.includes(t) ? 'on' : '', 'aria-pressed': String(tags.includes(t)), onclick: () => setTags(tags.includes(t) ? tags.filter(x => x !== t) : [...tags, t]) }, `${tagMark(item, t)} ${t}`)), tagInput),
      h('label', { for: 'sm-note', style: 'display:block;font-weight:600' }, t('room.note.label')),
      note,
      h('div', { class: 'chips', role: 'group', 'aria-label': t('room.tpl.aria') }, ...templates),
      h('div', { class: 'muted', id: 'sm-note-hint' }, t('room.note.hint')),
      h('div', { role: 'status', 'data-note-saved': '1', style: 'color:var(--good);font-weight:600' }),
      tagSuggest(item, note, acceptTag),
      AI?.notice(h),
      h('div', { class: 'muted' }, t('room.keys')),
    ], { minimized, label: `StayMatch: ${short}, ${visitsText}` }); // R7: Screenreader erfahren, worum es geht
  }

  // R7 E: Kopier-Warnung, wenn auf der Unterkunftsseite Telefonnummer oder Mailadresse markiert und kopiert wird
  // R7-649: Stammwohnung in einem anderen Tab geändert: offenes Panel nachziehen
  chrome.storage.onChanged?.addListener(ch => {
    const cur = currentRoom;
    if (!ch.home || !SMC.alive() || !cur || !document.getElementById('sm-room') || location.pathname.match(P.ROOM_RE)?.[1] !== cur.item.id) return;
    const home = ch.home.newValue || null;
    if ((cur.ctx.home?.id === cur.item.id) !== (home?.id === cur.item.id)) { cur.ctx.home = home; cur.redraw(); } else cur.ctx.home = home;
  });
  const onCopy = () => {
    if (!SMC.alive() || !currentRoom || !P.ROOM_RE.test(location.pathname) || !X) return;
    const sel = String(document.getSelection?.() || '');
    if (X.contactLike(sel)) currentRoom.warnContact();
  };
  document.addEventListener('copy', onCopy, true);
  const onHide = () => { if (document.visibilityState === 'hidden') flushNotes(); };
  window.addEventListener('pagehide', flushNotes);
  document.addEventListener('visibilitychange', onHide);
  SMC.onStop(() => { window.removeEventListener('pagehide', flushNotes); document.removeEventListener('visibilitychange', onHide); });
  SMC.onStop(() => { document.removeEventListener('copy', onCopy, true); for (const id of roomTimers.values()) clearTimeout(id); roomTimers.clear(); });
  keys.KeyL = () => { if (P.ROOM_RE.test(location.pathname) && currentRoom) { SMC.say(currentRoom.item.vote === 1 ? t('room.say.likeRemoved') : t('room.say.likeSet')); currentRoom.setVote(1); } };
  keys.KeyN = () => { if (P.ROOM_RE.test(location.pathname) && currentRoom) { SMC.say(currentRoom.item.vote === -1 ? t('room.say.dislikeRemoved') : t('room.say.dislikeSet')); currentRoom.setVote(-1); } };
  // R6-44: nach ✕ wieder aufbauen, mit frisch gelesenem Eintrag (Notiz inzwischen gespeichert)
  function show() {
    const cur = currentRoom;
    if (!cur || location.pathname.match(P.ROOM_RE)?.[1] !== cur.item.id) return false;
    currentRoom.ctx.min = false; chrome.storage.local.set({ 'min:sm-room': false });
    cur.redraw();
    return true;
  }
  const setMin = min => { if (currentRoom) currentRoom.ctx.min = min; };
  // Wann lohnt das erste Lesen? stamp() merkt beim Seitenwechsel den Stand der alten Seite, ready() wartet, bis Titel und Buchungsbereich da sind.
  const stamp = () => ({ title: document.querySelector('h1')?.textContent.trim() || '', book: document.querySelector(BOOK)?.textContent.trim() || '' });
  // other: vorher eine andere Unterkunft (dann darf der alte Titel nicht mehr dastehen); same: dieselbe mit neuer Adresse (neuer Preis abwarten)
  const ready = ({ other, same }) => { const now = stamp(); return !!now.title && !!now.book && now.title !== other && now.book !== same; };
  window.StayMatchContent.room = { handle: handleRoom, refresh: refreshRoom, reread, show, setMin, stamp, ready };
  window.StayMatchContent.start(); // letzte content-*.js-Datei: jetzt sind alle Module da
})();
