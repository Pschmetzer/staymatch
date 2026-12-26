// StayMatch Viertel-Finder: rund um die Reise (I-246, I-257 bis I-265). Rechnungen ohne DOM (StayMatchTrip, in Node testbar),
// darunter das Panel. Zugriff auf den App-Zustand nur über window.SMApp.
(function (root) {
  const api = {};
  const core = root.StayMatchCore || (typeof require === 'function' ? require('./core.js') : null);
  const distM = (a, b) => core.distM(a, b);

  // ---------- Countdown ----------
  // Daten als 'JJJJ-MM-TT'. Liefert {phase: 'before'|'during'|'after', days} oder null.
  api.countdown = (checkin, checkout, today) => {
    const day = s => (/^\d{4}-\d{2}-\d{2}$/.test(s || '') ? Date.parse(s + 'T00:00:00Z') / 864e5 : NaN);
    const a = day(checkin), b = day(checkout), n = day(today);
    if (![a, b, n].every(Number.isFinite) || b <= a) return null;
    return n < a ? { phase: 'before', days: a - n } : n < b ? { phase: 'during', days: b - n } : { phase: 'after', days: n - b };
  };

  // ---------- Sehenswürdigkeiten für Tickets ----------
  // Bekannt = Eintrag bei Wikidata; ohne Denkmäler und Ruinen (dort gibt es meist nichts zu kaufen). Mehr Sitelinks bzw. näher am Zentrum zuerst.
  const TICKET = t => ['museum', 'attraction', 'gallery'].includes(t.tourism) || t.historic === 'castle';
  api.topSights = (pois, center, n = 8) => {
    const seen = new Set();
    return pois.filter(p => p.name && p.tags && p.tags.wikidata && TICKET(p.tags))
      .map(p => ({ name: p.name, lat: p.lat, lon: p.lon, rank: +p.tags.sitelinks || 0, dist: distM(p, center) }))
      .sort((a, b) => b.rank - a.rank || a.dist - b.dist)
      .filter(p => !seen.has(p.name) && seen.add(p.name)).slice(0, n);
  };
  // Reine Suchlinks ohne Partner-Kennung: StayMatch verdient daran nichts
  api.ticketLinks = q => ({
    gyg: 'https://www.getyourguide.com/s/?q=' + encodeURIComponent(q),
    viator: 'https://www.viator.com/searchResults/all?text=' + encodeURIComponent(q),
  });

  // ---------- Orte in der Nähe eines Punkts ----------
  api.nearest = (list, at, max = 5, maxM = Infinity) => {
    const seen = new Set();
    return list.map(p => ({ ...p, dist: Math.round(distM(p, at)) })).filter(p => p.dist <= maxM).sort((a, b) => a.dist - b.dist)
      .filter(p => { const k = p.name || `${p.lat},${p.lon}`; return !seen.has(k) && seen.add(k); }).slice(0, max);
  };

  // ---------- Regenplan: Orte mit Dach ----------
  api.RAIN = {
    museum: t => t.tourism === 'museum' || t.tourism === 'gallery',
    culture: t => ['cinema', 'theatre', 'arts_centre'].includes(t.amenity),
    shopping: t => t.shop === 'mall' || t.shop === 'department_store',
    cafe: t => t.amenity === 'cafe',
  };
  api.rainPlan = (pois, at, maxM = 2000) => Object.entries(api.RAIN).map(([kind, is]) => ({ kind, places: api.nearest(pois.filter(p => p.name && p.tags && is(p.tags)), at, 4, maxM) }))
    .filter(g => g.places.length);

  // ---------- Sonnenuntergang (Standardformel, ohne Netz; auf wenige Minuten genau) ----------
  const RAD = Math.PI / 180;
  api.sunset = (lat, lon, date) => {
    const n = Math.round(Date.parse(date + 'T12:00:00Z') / 864e5 + 2440587.5 - 2451545);
    if (!Number.isFinite(n)) return null;
    const j = n - lon / 360, M = (357.5291 + 0.98560028 * j) % 360;
    const c = 1.9148 * Math.sin(M * RAD) + 0.02 * Math.sin(2 * M * RAD) + 0.0003 * Math.sin(3 * M * RAD);
    const l = ((M + c + 282.9372) % 360) * RAD, transit = 2451545 + j + 0.0053 * Math.sin(M * RAD) - 0.0069 * Math.sin(2 * l);
    const decl = Math.asin(Math.sin(l) * Math.sin(23.4397 * RAD));
    const cos = (Math.sin(-0.833 * RAD) - Math.sin(lat * RAD) * Math.sin(decl)) / (Math.cos(lat * RAD) * Math.cos(decl));
    if (Math.abs(cos) > 1) return null; // Mitternachtssonne oder Polarnacht
    return new Date((transit + Math.acos(cos) / RAD / 360 - 2440587.5) * 864e5);
  };
  // Zeitzonen der Vorab-Städte. Für andere Orte ist sie unbekannt, dann zeigt das Panel die Zeit des Geräts und sagt das dazu.
  const ZONES = { Vienna: 'wien vienna salzburg', Madrid: 'barcelona madrid malaga palma', Lisbon: 'lissabon lisboa lisbon', Berlin: 'berlin', Prague: 'prag praha prague',
    Amsterdam: 'amsterdam', Paris: 'paris', Budapest: 'budapest', Rome: 'rom roma rome bologna', Brussels: 'antwerpen antwerp brussel brussels bruxelles', Warsaw: 'warschau warsaw warszawa', Zurich: 'zurich zuerich' };
  api.timeZone = city => {
    const k = String(city || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').split(',')[0].trim().toLowerCase();
    const z = Object.keys(ZONES).find(x => ZONES[x].split(' ').includes(k));
    return z ? 'Europe/' + z : null;
  };
  api.sunsetSpots = (pois, at) => api.nearest(pois.filter(p => p.tags && (p.tags.tourism === 'viewpoint' || p.tags.natural === 'beach')), at, 5, 4000);

  // ---------- Aussichtspunkte und Fotospots: erst Aussichten, dann Kunst im Freien, je nach Nähe ----------
  api.photoSpots = (pois, at) => ['viewpoint', 'artwork'].map(kind => ({ kind, places: api.nearest(pois.filter(p => p.tags && p.tags.tourism === kind && (p.name || kind === 'viewpoint')), at, 6, 4000) }))
    .filter(g => g.places.length);

  // ---------- Abfragen auf Knopfdruck (Overpass; die Vorab-Daten enthalten diese Orte nicht) ----------
  const around = (m, at) => `(around:${m},${at.lat.toFixed(4)},${at.lon.toFixed(4)})`;
  const query = (body, max) => `[out:json][timeout:25];(${body});out center tags ${max};`;
  api.parse = json => ((json && json.elements) || []).map(e => {
    const tags = e.tags || {};
    return { lat: e.lat ?? (e.center && e.center.lat), lon: e.lon ?? (e.center && e.center.lon), tags, name: core.cleanText(tags.name || tags.operator || tags.brand || '') };
  }).filter(p => Number.isFinite(p.lat) && Number.isFinite(p.lon));

  // ---------- Strände. Wasserqualität misst die EU; StayMatch ruft sie nicht ab, sondern verlinkt die Karte dorthin ----------
  api.WATER_URL = 'https://www.eea.europa.eu/en/topics/in-depth/bathing-water';
  api.beachQuery = at => query(`nwr["natural"="beach"]["name"]${around(30000, at)};`, 300);

  // ---------- Tagesausflüge: Städte und Burgen mit Wikidata-Eintrag, grob bis 1 Stunde Fahrt ----------
  api.dayTripQuery = at => query(`node["place"~"^(city|town)$"]["wikidata"]${around(55000, at)};nwr["historic"="castle"]["wikidata"]["name"]${around(55000, at)};`, 600);
  // Grob geschätzt, keine Route: Straße 30 % länger als Luftlinie, 60 km/h, 10 Minuten aus der Stadt heraus
  api.driveMin = m => Math.round((10 + m * 1.3 / 1000) / 5) * 5;
  api.dayTrips = (found, center) => {
    const all = api.nearest(found, center, Infinity).map(p => ({ ...p, min: api.driveMin(p.dist) })).filter(p => p.name && p.dist >= 12000 && p.min <= 60);
    const pop = p => +p.tags.population || 0;
    return { towns: all.filter(p => p.tags.place).sort((a, b) => pop(b) - pop(a) || a.dist - b.dist).slice(0, 6), castles: all.filter(p => p.tags.historic === 'castle').slice(0, 5) };
  };

  // ---------- Nahverkehr: günstigste Kombination aus Preisen, die die Gruppe selbst einträgt (keine erfundenen Tarife) ----------
  // f: {single, day, group, groupSize, multi, multiDays}; leere oder 0 = gibt es nicht. Liefert die Angebote, günstigstes zuerst.
  api.fares = (f, people, days, rides) => {
    const num = x => (Number.isFinite(+x) && +x > 0 ? +x : 0), int = (x, max) => Math.min(max, Math.floor(num(x)));
    const p = int(people, 50), d = int(days, 60), r = int(rides, 30);
    if (!p || !d) return [];
    const single = num(f.single) * r, day = num(f.day), group = num(f.group), size = int(f.groupSize, 50), multi = num(f.multi), span = int(f.multiDays, 60);
    const out = [], add = (kind, total) => out.push({ kind, total: Math.round(total * 100) / 100 });
    if (single) add('single', single * p * d);
    if (day) add('day', day * p * d);
    if (multi && span) add('multi', multi * Math.ceil(d / span) * p);
    // Mischen: Gruppenkarten plus für den Rest das günstigere von Einzelfahrten und Tageskarte
    const one = Math.min(...[single, day].filter(Boolean), Infinity);
    if (group && size) {
      let best = Infinity;
      for (let k = 0; k <= Math.ceil(p / size); k++) { const rest = Math.max(0, p - k * size); if (!rest || one < Infinity) best = Math.min(best, k * group + (rest ? rest * one : 0)); }
      add('group', best * d);
    }
    // Mehrtageskarte für die vollen Zeiträume, die übrigen Tage einzeln
    if (multi && span && one < Infinity) for (let m = 1; m * span < d; m++) out.push({ kind: 'mix', total: Math.round((m * multi + (d - m * span) * one) * p * 100) / 100 });
    const seen = new Set();
    return out.sort((a, b) => a.total - b.total).filter(x => !seen.has(x.kind) && seen.add(x.kind));
  };

  // ---------- Fahrrad- und Roller-Verleih ----------
  api.RENTALS = ['bicycle_rental', 'kick-scooter_rental', 'scooter_rental', 'motorcycle_rental'];
  api.rentalQuery = at => query(`nwr["amenity"~"^(${api.RENTALS.join('|')})$"]${around(1500, at)};nwr["shop"="bicycle"]["service:bicycle:rental"="yes"]${around(1500, at)};`, 200);
  api.rentalKind = tags => (api.RENTALS.includes(tags.amenity) ? tags.amenity : 'shop');

  // ---------- Ankunft: Supermärkte und Einkaufsliste für den ersten Abend und Morgen ----------
  api.marketQuery = at => query(`nwr["shop"="supermarket"]${around(1000, at)};`, 100);
  api.shopping = (people, kids, babies) => {
    const n = Math.max(1, people + kids);
    return [['water', n * 2], ['coffee'], ['milk', Math.ceil(n / 3)], ['bread', Math.ceil(n / 4)], ['eggs', n * 2], ['spread'], ['fruit'], ['paper', Math.ceil(n / 2)], ['dish'], ['bags'], ['snacks'], ...(babies ? [['diapers']] : [])]
      .map(([id, count]) => ({ id, count }));
  };

  // ---------- Rollkoffer-Wert (I-786): Kopfsteinpflaster, Treppen und Steigung zwischen Bahnhof und Viertel ----------
  // Fernbahnhof oder Regionalbahnhof; U-Bahn, Tram und Museumsbahnen zählen nicht als Ankunft
  api.stationQuery = at => query(`nwr["railway"="station"]["station"!~"^(subway|light_rail|tram|monorail|funicular)$"]["usage"!="tourism"]${around(8000, at)};`, 40);
  // Ausgewertet werden alle Wege bis 60 m neben der geraden Linie (keine Route): Längen gesamt und mit Pflaster, Treppen, Wege mit ab 6 % Steigung
  api.ROLL_MAX = 3000; // weiter zieht niemand freiwillig einen Koffer (Luftlinie)
  api.rollQuery = (from, to) => {
    const line = `(around:60,${[from.lat, from.lon, to.lat, to.lon].map(n => n.toFixed(5)).join(',')})`, len = 'make stat len=sum(length());out;';
    return `[out:json][timeout:25];way["highway"]${line};${len}way["highway"]["surface"~"^(sett|cobblestone|unhewn_cobblestone)$"]${line};${len}`
      + `way["highway"="steps"]${line};out count;way["highway"]["incline"~"^-?([6-9]|[1-9][0-9])([.,][0-9]+)? ?%"]${line};out count;`;
  };
  api.rollStats = json => {
    const e = (json && json.elements) || [], stat = e.filter(x => x.type === 'stat'), count = e.filter(x => x.type === 'count');
    if (stat.length < 2 || count.length < 2) return null;
    const total = +stat[0].tags.len || 0;
    return total ? { total, cobble: Math.min(1, (+stat[1].tags.len || 0) / total), steps: +count[0].tags.total || 0, steep: +count[1].tags.total || 0 } : null;
  };
  // 100 = glatt und kurz. slope = typische Steigung im Viertel in Prozent (Höhendaten der Vorab-Städte), sonst unbekannt.
  api.rollScore = ({ cobble, steps, steep, dist, slope }) => {
    const cap = (v, max) => Math.min(max, Math.max(0, v));
    return Math.round(cap(100 - cap(cobble * 150, 45) - cap(steps * 5, 25) - cap(steep * 5, 15) - cap(((slope || 0) - 3) * 3, 25) - cap((dist - 800) / 100, 20), 100));
  };

  // ---------- Viertel-Zwilling (I-787): „wie Prenzlauer Berg“, verglichen mit denselben Werten wie web/twins.json ----------
  const plan = () => root.StayMatchPlan || require('./plan.js');
  api.TWIN_FAR = 1.5; // Abstand der Profile; darüber ist es nicht mehr ähnlich (etwa 8 von 10 Vierteln liegen darunter)
  // twins.json zählt im Umkreis von 800 m: Zahlen eines anderen Umkreises auf die Fläche umrechnen
  api.profileAt = (counts, r = 800) => plan().profileOf(counts).map(n => n * (800 / r) ** 2);
  api.twinOf = (counts, r, home, cities) => {
    const P = plan(), here = api.profileAt(counts, r), hit = P.closest(here, home.areas, P.scaleOf(cities));
    if (!hit || hit.d > api.TWIN_FAR) return null;
    return { name: hit.name, d: hit.d, here: here.map(Math.round), there: home.areas.find(a => a[0] === hit.name).slice(1) };
  };

  // ---------- Heimat-Eichung (I-788): aus dem Lieblingsviertel zu Hause wird ein Profil ----------
  // Je Wert zählt, wie das Viertel in seiner Stadt liegt (Anteil der Viertel mit weniger): über der Mitte wird er wichtig,
  // Bars und Clubs im untersten Viertel stören. Nichts Besonderes dran: dann zählen wenigstens Parks und Cafés etwas.
  api.homeWeights = (name, home) => {
    const P = plan(), area = home.areas.find(a => a[0] === name);
    if (!area) return null;
    const w = Object.fromEntries(Object.keys((root.StayMatchCore || core).CATEGORIES).map(k => [k, 0]));
    P.TWIN_CATS.forEach((k, i) => {
      const mine = area[i + 1], below = home.areas.filter(a => a[i + 1] < mine).length, same = home.areas.filter(a => a[i + 1] === mine).length - 1;
      const q = home.areas.length > 1 ? (below + same / 2) / (home.areas.length - 1) : 0.5;
      w[k] = q > 0.5 ? Math.round((q - 0.5) * 20) / 10 : k === 'party' && q < 0.25 ? -Math.round((0.25 - q) * 40) / 10 : 0;
    });
    w.clubs = w.party;
    if (!Object.values(w).some(x => x > 0)) w.chill = 0.5;
    return w;
  };

  // ---------- Geheime Wünsche (I-790): nur das Gruppenergebnis, nie der Wert einer einzelnen Person ----------
  api.SECRET_MIN = 2;
  // areas: bewertete Viertel (mit norm); liefert die besten als {name, total}, verändert nichts
  api.secretRank = (areas, people, { fairness, r, maxCentre = 0, max = 5 }) => {
    const S = root.StayMatch, ppl = people.map(p => ({ ...p, w: S.weightsOf(p) }));
    return S.eligibleAreas(areas, ppl, maxCentre).withData.filter(a => !S.vetoes(a.norm, ppl, a.counts, a.nearest, r).length)
      .map(a => ({ name: a.name, total: S.groupScore(a.norm, ppl, fairness).total })).sort((a, b) => b.total - a.total || a.name.localeCompare(b.name)).slice(0, max);
  };

  // ---------- Joker (I-791): jede Person darf je Stadt genau ein Viertel streichen ----------
  // list: [{ name, key, area }] einer Stadt; neue Liste oder null, wenn die Person ihren Joker schon gespielt hat oder das Viertel weg ist
  api.playJoker = (list, name, key, area) => (list.some(j => j.name === name || j.key === key) ? null : [...list, { name, key, area }]);

  // ---------- Entscheidungs-Frist (I-792): „&bis=JJJJ-MM-TT“ im Link, gilt bis zum Ende dieses Tages ----------
  api.cleanDeadline = s => {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s || ''); if (!m) return '';
    const d = new Date(+m[1], +m[2] - 1, +m[3]);
    return d.getDate() === +m[3] && d.getMonth() === +m[2] - 1 ? s : '';
  };
  api.deadlineOf = hash => api.cleanDeadline((/[#&]bis=([^&]*)/.exec(String(hash)) || [])[1]);
  // Restzeit bis 23:59:59 Ortszeit; null ohne gültige Frist
  api.timeLeft = (deadline, now) => {
    if (!api.cleanDeadline(deadline)) return null;
    const [y, m, d] = deadline.split('-').map(Number), ms = new Date(y, m - 1, d, 23, 59, 59) - now;
    return ms < 0 ? { over: true, days: 0, hours: 0, minutes: 0 } : { over: false, days: Math.floor(ms / 864e5), hours: Math.floor(ms / 36e5) % 24, minutes: Math.floor(ms / 6e4) % 60 };
  };

  // ---------- „Wer passt wohin?“ (I-805): je Person das Viertel mit ihrem höchsten Wert, bei Gleichstand das bessere für die Gruppe ----------
  api.favourites = (areas, people) => (areas.length ? people.map((p, i) => {
    const best = areas.reduce((a, b) => (b.group.scores[i] - a.group.scores[i] || b.group.total - a.group.total) > 0 ? b : a);
    return { name: p.name, area: best.name, score: best.group.scores[i] };
  }) : []);

  // ---------- Gruppen-Playlist (I-806): Stimmung = höchster Wert des Viertels (relativ zur Stadt), als Suche nach öffentlichen Playlists ----------
  api.MOODS = { party: 'party hits', chill: 'chill lofi', arts: 'indie', food: 'dinner jazz', sights: 'walking city' };
  api.moodOf = norm => Object.keys(api.MOODS).reduce((a, b) => ((norm[b] || 0) > (norm[a] || 0) ? b : a), 'chill');
  api.playlistUrl = (mood, city) => `https://open.spotify.com/search/${encodeURIComponent(`${api.MOODS[mood]} ${String(city).split(',')[0]}`)}/playlists`;

  // ---------- Sticker-Set (I-808): Typ-Figur (Zeichen aus dem Typnamen) und Name ----------
  api.stickerOf = label => { const [figure, ...words] = String(label).split(' '); return { figure, name: words.join(' ') }; };

  root.StayMatchTrip = api;
  // ---------- Änderungen gegenüber der vorigen Version (IDEEN 834): „Tom: Chill → Party“ ----------
  // Nur wenn mindestens ein Name in beiden steht, sonst ist es eine andere Gruppe. typeText(p) liefert die Anzeige des Typs.
  api.groupChanges = (before, after, typeText, weightsOf) => {
    const key = p => String(p.name).trim().toLowerCase(), old = new Map(before.map(p => [key(p), p])), now = new Set(after.map(key));
    if (!after.some(p => old.has(key(p)))) return [];
    return [...after.map(p => {
      const o = old.get(key(p));
      if (!o) return { kind: 'added', name: p.name, to: typeText(p) };
      const from = typeText(o), to = typeText(p);
      if (from !== to) return { kind: 'type', name: p.name, from, to };
      return JSON.stringify(weightsOf(o)) === JSON.stringify(weightsOf(p)) ? null : { kind: 'weights', name: p.name };
    }), ...before.filter(p => !now.has(key(p))).map(p => ({ kind: 'removed', name: p.name }))].filter(Boolean);
  };
  if (typeof module === 'object' && module.exports) module.exports = api;

  // ---------- Panel ----------
  const doc = root.document, A = root.SMApp, SM = root.StayMatch;
  if (!doc || !A || !SM || !doc.getElementById('excluded')) return;
  const I = root.StayMatchI18n, { t } = I, esc = SM.escapeHtml;
  const $ = id => doc.getElementById(id);

  const box = doc.createElement('div'); box.id = 'reise'; box.className = 'xbox'; box.hidden = true;
  const heading = t('Rund um die Reise'), fromLabel = t('Ausgehend von');
  box.innerHTML = `<h2>${heading}</h2><p id="rCount" class="rcount"></p><p class="xform" id="rFromRow"><label for="rFrom">${fromLabel}</label> <select id="rFrom"></select></p>`;
  $('excluded').after(box);

  const diff = doc.createElement('p'); diff.id = 'linkDiff'; diff.className = 'hint warn'; diff.hidden = true; diff.setAttribute('role', 'status');
  $('undo').before(diff);
  const typeName = k => t(SM.PRESETS[k].label).replace(/^\P{L}+/u, '');
  const typeText = p => (SM.isQuiet(p) ? t('Ruhig') : p.custom ? t('eigene Werte') : p.type2 ? `${typeName(p.type)} + ${typeName(p.type2)}` : typeName(p.type));
  const changeText = c => (c.kind === 'type' ? `${c.name}: ${c.from} → ${c.to}` : c.kind === 'added' ? t('+ {name} ({type})', { name: c.name, type: c.to })
    : c.kind === 'removed' ? t('− {name}', { name: c.name }) : t('{name}: Gewichte geändert', { name: c.name }));
  const showChanges = () => {
    const s = root.SMShared, changes = s ? api.groupChanges(s.before, s.after, typeText, SM.weightsOf) : [];
    diff.hidden = !changes.length;
    diff.textContent = changes.length ? t('Geändert gegenüber deiner vorigen Version: {list}', { list: changes.map(changeText).join(' · ') }) : '';
  };
  root.addEventListener('staymatch:shared', showChanges);
  showChanges();

  const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
  const sections = []; // je Funktion: (Zustand) => zeichnet ihren Teil neu
  // Ausgangspunkt für „in der Nähe“: der eigene Ankerpunkt (Unterkunft), sonst ein Viertel der Liste
  const origins = v => [...(v.anchor ? [{ name: v.anchor.name || t('Ankerpunkt'), lat: v.anchor.lat, lon: v.anchor.lon }] : []), ...v.ranked];
  const state = () => {
    const v = A.view(), d = A.data();
    if (!v || !d || !v.ranked.length) return null;
    const from = origins(v), sel = $('rFrom'), keep = sel.value, names = from.map(a => `<option value="${esc(a.name)}">${esc(a.name)}</option>`).join('');
    if (sel.dataset.sig !== names) { sel.innerHTML = names; sel.dataset.sig = names; sel.value = keep; if (sel.selectedIndex < 0) sel.selectedIndex = 0; }
    return { v, d, city: d.geo.name, at: from[Math.max(0, sel.selectedIndex)] };
  };

  sections.push(s => {
    const c = $('flexOn').checked ? null : api.countdown($('checkin').value, $('checkout').value, today()), city = s.city;
    $('rCount').textContent = !c || c.phase === 'after' ? ''
      : c.phase === 'during' ? t('🧳 Ihr seid gerade in {city}. Gute Reise!', { city })
        : c.days === 1 ? t('⏳ Morgen geht es nach {city}.', { city })
          : t('⏳ Noch {n} Tage bis {city}. Wer euren Teilen-Link öffnet, sieht denselben Countdown.', { n: c.days, city });
  });

  // Gemeinsame Bausteine: aufklappbarer Abschnitt (bleibt beim Neuzeichnen offen) und Link nach außen
  const section = (id, title, html = '') => {
    const d = doc.createElement('details'); d.id = id;
    d.innerHTML = `<summary>${esc(title)}</summary><div class="body">${html}</div>`;
    box.append(d);
    return d.querySelector('.body');
  };
  const link = (href, text) => `<a href="${esc(href)}" target="_blank" rel="noopener noreferrer">${esc(text)}</a>`;
  const list = items => (items.length ? `<ul class="xlist">${items.map(x => `<li>${x}</li>`).join('')}</ul>` : '');

  const osm = p => link(`https://www.openstreetmap.org/?mlat=${p.lat.toFixed(5)}&mlon=${p.lon.toFixed(5)}#map=17/${p.lat.toFixed(5)}/${p.lon.toFixed(5)}`, p.name || t('Ort ohne Namen'));
  const meters = m => (m < 950 ? t('{n} m', { n: Math.max(10, Math.round(m / 10) * 10) }) : t('{n} km', { n: (m / 1000).toLocaleString(I.locale(), { maximumFractionDigits: 1 }) }));
  const place = p => `${osm(p)} · ${meters(p.dist)}`;

  const tickets = section('rTickets', t('Tickets für Sehenswürdigkeiten'));
  sections.push(s => {
    const top = api.topSights(s.d.pois, s.d.geo);
    const hint = t('Reine Suchlinks zu zwei Anbietern, ohne Provision. Oft ist es an der Kasse oder auf der offiziellen Seite günstiger.');
    const none = t('Hier kennt OpenStreetMap keine passenden Sehenswürdigkeiten mit Wikidata-Eintrag.');
    tickets.innerHTML = top.length ? `<p class="hint">${hint}</p>` + list(top.map(p => {
      const l = api.ticketLinks(`${p.name} ${s.city}`);
      return `<b>${esc(p.name)}</b> · ${link(l.gyg, 'GetYourGuide')} · ${link(l.viator, 'Viator')}`;
    })) : `<p class="hint">${none}</p>`;
  });

  const rain = section('rRain', t('Regenplan: Orte mit Dach'));
  let wet = null; // vom geladenen Wetter in app-trip.js, nur wenn es nass wird
  const rainNames = { museum: t('Museen und Galerien'), culture: t('Kino, Theater, Kulturhäuser'), shopping: t('Einkaufszentren'), cafe: t('Cafés zum Aussitzen') };
  sections.push(s => {
    const plan = api.rainPlan(s.d.pois, s.at), name = s.at.name;
    const hint = t('Falls es regnet: Ziele höchstens 2 km von {name}. Lädst du oben das Wetter und es wird nass, klappt dieser Plan von selbst auf.', { name: esc(name) });
    const why = !wet ? '' : wet.year ? t('☔ Um diese Zeit war es {year} oft nass: an {wet} von {days} Tagen Regen.', wet) : t('☔ Laut Vorhersage eher nass: an {wet} von {days} Tagen Regen.', wet);
    const none = t('Im Umkreis von 2 km kennt OpenStreetMap keine passenden Orte.');
    rain.innerHTML = (why ? `<p class="warn">${esc(why)}</p>` : '') + `<p class="hint">${hint}</p>` + (plan.map(g => `<h3>${rainNames[g.kind]}</h3>` + list(g.places.map(place))).join('') || `<p class="hint">${none}</p>`);
  });

  const sun = section('rSun', t('Sonnenuntergang und Spots'));
  sections.push(s => {
    const date = $('checkin').value, when = api.sunset(s.at.lat, s.at.lon, date), zone = api.timeZone(s.city);
    if (!when) { sun.innerHTML = ''; return; }
    const fmt = (d, o) => new Intl.DateTimeFormat(I.locale(), { ...o, ...(zone && { timeZone: zone }) }).format(d);
    const time = d => fmt(d, { hour: '2-digit', minute: '2-digit' }), day = fmt(new Date(date + 'T12:00:00Z'), { day: 'numeric', month: 'long' });
    const head = t('Am {day} geht die Sonne um {time} unter. Schönes Licht ab etwa {golden}.', { day, time: time(when), golden: time(new Date(when - 36e5)) });
    const note = zone ? '' : t('Uhrzeit in der Zeitzone deines Geräts.') + ' ';
    const hint = note + t('Aussichtspunkte und Strände im Umkreis von 4 km. Ob man dort nach Westen schaut, weiß StayMatch nicht.');
    sun.innerHTML = `<p>${head}</p><p class="hint">${hint}</p>` + list(api.sunsetSpots(s.d.pois, s.at).map(place));
  });

  const photo = section('rPhoto', t('Aussichtspunkte und Fotospots'));
  const photoNames = { viewpoint: t('Aussichtspunkte'), artwork: t('Kunst im Freien') };
  sections.push(s => {
    const none = t('Im Umkreis von 4 km kennt OpenStreetMap keine Aussichtspunkte oder Kunstwerke.');
    photo.innerHTML = api.photoSpots(s.d.pois, s.at).map(g => `<h3>${photoNames[g.kind]}</h3>` + list(g.places.map(place))).join('') || `<p class="hint">${none}</p>`;
  });

  // Ein Abschnitt mit Knopf: erst der Klick fragt einen Overpass-Server, die Antwort gilt für diesen Ausgangspunkt
  const cache = new Map();
  async function overpass(q, parse = api.parse) {
    let err;
    for (const url of root.StayMatchCore.OVERPASS_SERVERS) {
      const ctrl = new AbortController(), timer = setTimeout(() => ctrl.abort(), 30000);
      try {
        const r = await fetch(url, { method: 'POST', body: 'data=' + encodeURIComponent(q), headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, signal: ctrl.signal });
        if (!r.ok) throw new Error(String(r.status));
        const j = await r.json();
        if (j.remark && !(j.elements || []).length) throw new Error(j.remark); // Zeitlimit auf dem Server: 200 mit leerer Liste
        return parse(j);
      } catch (e) { err = e; } finally { clearTimeout(timer); }
    }
    throw err;
  }
  function onDemand(id, title, label, intro, makeQuery, draw) {
    const body = section(id, title, `<p class="hint">${intro}</p><button type="button" class="link">${esc(label)}</button><div role="status"></div>`);
    const btn = body.querySelector('button'), out = body.querySelector('div');
    let shown = '', s = null;
    const paint = () => {
      const q = makeQuery(s.at), hit = cache.get(q);
      btn.hidden = !!hit;
      if (hit) out.innerHTML = draw(hit, s);
      else if (shown !== q) out.textContent = '';
      shown = q;
    };
    btn.onclick = async () => {
      const q = makeQuery(s.at);
      btn.disabled = true; out.textContent = t('Wird aus OpenStreetMap geladen …');
      try { cache.set(q, await overpass(q)); paint(); }
      catch (e) { console.debug(e); out.textContent = t('Laden hat nicht geklappt. Bitte später nochmal versuchen.'); }
      btn.disabled = false;
    };
    sections.push(state_ => { s = state_; paint(); });
  }
  const empty = text => `<p class="hint">${esc(text)}</p>`;

  onDemand('rBeach', t('Strände'), t('Strände suchen'), esc(t('Benannte Strände bis 30 km, nach Entfernung. Fragt einen Overpass-Server von OpenStreetMap.')), api.beachQuery, (found, s) => {
    const near = api.nearest(found, s.at, 8);
    const water = t('Wasserqualität: Karte der EU-Badegewässer');
    return (list(near.map(place)) || empty(t('Keinen Strand im Umkreis von 30 km gefunden.'))) + `<p>${link(api.WATER_URL, water)}</p>`;
  });

  onDemand('rTrips', t('Tagesausflüge'), t('Ausflugsziele suchen'), esc(t('Städte und Burgen bis etwa 1 Stunde Fahrt, gerechnet ab der Stadtmitte. Fragt einen Overpass-Server von OpenStreetMap.')),
    () => api.dayTripQuery(A.data().geo), (found, s) => {
      const trips = api.dayTrips(found, s.d.geo);
      const drive = min => t('etwa {min} Min. mit dem Auto', { min });
      const item = p => `${osm(p)} · ${drive(p.min)}`;
      const towns = t('Städte'), castles = t('Burgen und Schlösser'), note = t('Fahrzeit grob aus der Luftlinie geschätzt. Prüfe die echte Verbindung, vor allem mit Bahn oder Fähre.');
      const html = (trips.towns.length ? `<h3>${towns}</h3>${list(trips.towns.map(item))}` : '') + (trips.castles.length ? `<h3>${castles}</h3>${list(trips.castles.map(item))}` : '');
      return html ? `${html}<p class="hint">${note}</p>` : empty(t('Keine Ausflugsziele in dieser Entfernung gefunden.'));
    });

  {
    const hint = t('Wie gut rollt der Koffer vom nächsten Bahnhof ins Viertel? Geschätzt aus OpenStreetMap entlang der Luftlinie (keine Route): Pflaster, Treppen, steile Wege, dazu die Steigung im Viertel. Erst der Klick fragt einen Overpass-Server.');
    const go = t('Weg prüfen');
    const body = section('rRoll', t('Rollkoffer-Wert ab Bahnhof'), `<p class="hint">${esc(hint)}</p><button type="button" class="link">${esc(go)}</button><div role="status"></div>`);
    const btn = body.querySelector('button'), out = body.querySelector('div'), done = new Map();
    let s = null;
    const key = () => `${s.city}|${s.at.lat},${s.at.lon}`;
    const paint = () => { const hit = done.get(key()); btn.hidden = !!hit; out.innerHTML = hit || ''; };
    const run = async at => {
      const station = api.nearest(await overpass(api.stationQuery(at)), at, 1)[0];
      const noStation = t('Keinen Bahnhof im Umkreis von 8 km gefunden.');
      if (!station) return `<p class="hint">${esc(noStation)}</p>`;
      const name = station.name || t('Ort ohne Namen'), way = meters(station.dist);
      const from = `<p><b>${esc(t('Ab {station}: {way} Luftlinie', { station: name, way }))}</b></p>`;
      const tooFar = t('Zu weit zum Ziehen: Nehmt Bahn, Bus oder Taxi.'), thin = t('Für diesen Weg hat OpenStreetMap zu wenig Daten.'), label = t('Rollkoffer-Wert');
      if (station.dist > api.ROLL_MAX) return from + `<p>${esc(tooFar)}</p>`;
      const stats = await overpass(api.rollQuery(station, at), api.rollStats);
      if (!stats) return from + `<p class="hint">${esc(thin)}</p>`;
      const score = api.rollScore({ ...stats, dist: station.dist, slope: at.slope });
      const verdict = score >= 75 ? t('rollt gut') : score >= 45 ? t('geht so') : t('besser Rucksack');
      const rows = [t('Kopfsteinpflaster: etwa {n} % der Wege', { n: Math.round(stats.cobble * 100) }), t('Treppen am Weg: {n}', { n: stats.steps }),
        t('Wege mit mindestens 6 % Steigung: {n} (nur wo eingetragen)', { n: stats.steep }),
        at.slope != null ? t('Steigung im Viertel: typisch {n} %', { n: at.slope }) : t('Steigung im Viertel: nicht bekannt')];
      return from + `<p>🧳 <b>${score}/100</b> · ${esc(verdict)} <meter min="0" max="100" low="45" high="75" optimum="100" value="${score}" aria-label="${esc(label)}"></meter></p>` + list(rows.map(esc));
    };
    btn.onclick = async () => {
      const at = s.at, k = key();
      btn.disabled = true; out.textContent = t('Wird aus OpenStreetMap geladen …');
      try { done.set(k, await run(at)); paint(); }
      catch (e) { console.debug(e); out.textContent = t('Laden hat nicht geklappt. Bitte später nochmal versuchen.'); }
      btn.disabled = false;
    };
    sections.push(state_ => { s = state_; paint(); });
  }

  const fares = section('rFares', t('Nahverkehr: welches Ticket ist am günstigsten?'));
  {
    const field = (id, label, step = '0.1') => `<label for="${id}">${esc(label)}</label> <input type="number" id="${id}" min="0" step="${step}">`;
    const fields = [['fPeople', t('Personen'), '1'], ['fDays', t('Tage'), '1'], ['fRides', t('Fahrten je Person und Tag'), '1'], ['fSingle', t('Einzelfahrt (€)')], ['fDay', t('Tageskarte je Person (€)')],
      ['fGroup', t('Gruppen-Tageskarte (€)')], ['fGroupSize', t('gilt für Personen'), '1'], ['fMulti', t('Mehrtageskarte je Person (€)')], ['fMultiDays', t('gilt für Tage'), '1']];
    const hint = t('Trag die Preise vom Verkehrsbetrieb ein. StayMatch kennt keine Tarife. Leer lassen, was es nicht gibt.');
    fares.innerHTML = `<p class="hint">${hint}</p><div class="rfares">${fields.map(([id, l, st_]) => `<p>${field(id, l, st_)}</p>`).join('')}</div><div id="fOut" role="status"></div>`;
    const ids = fields.map(f => f[0]), keys = ['people', 'days', 'rides', 'single', 'day', 'group', 'groupSize', 'multi', 'multiDays'];
    const kinds = { single: t('Einzelfahrten'), day: t('Tageskarten'), group: t('Gruppen-Tageskarten'), multi: t('Mehrtageskarten'), mix: t('Mehrtageskarte, Resttage einzeln') };
    let cityKey = '';
    const calc = () => {
      const v = Object.fromEntries(ids.map((id, i) => [keys[i], $(id).value]));
      const res = api.fares(v, v.people, v.days, v.rides);
      const eur = n => n.toLocaleString(I.locale(), { style: 'currency', currency: 'EUR' });
      $('fOut').innerHTML = list(res.map((o, i) => (i ? `${kinds[o.kind]}: ${eur(o.total)}` : `<b>✅ ${kinds[o.kind]}: ${eur(o.total)}</b>`)));
    };
    fares.addEventListener('input', () => { A.store.set(cityKey, Object.fromEntries(ids.map((id, i) => [keys[i], $(id).value]))); calc(); });
    sections.push(s => {
      const key = 'sm_fares_' + s.d.q;
      if (key !== cityKey) { // Preise je Stadt merken; Personen und Tage aus der Reise vorbelegen
        cityKey = key;
        const saved = A.store.get(key, {}) || {}, preset = { people: A.people().length, days: (A.nights() || 3) + 1, rides: 4, groupSize: 5 };
        ids.forEach((id, i) => { $(id).value = saved[keys[i]] ?? preset[keys[i]] ?? ''; });
      }
      calc();
    });
  }

  const rentNames = { bicycle_rental: t('Leihräder'), 'kick-scooter_rental': t('E-Scooter'), scooter_rental: t('Motorroller'), motorcycle_rental: t('Motorräder und Roller'), shop: t('Fahrradladen mit Verleih') };
  onDemand('rRent', t('Fahrrad- und Roller-Verleih'), t('Verleih suchen'), esc(t('Stationen und Läden bis 1,5 km. Fragt einen Overpass-Server von OpenStreetMap.')), api.rentalQuery, (found, s) => {
    const near = api.nearest(found, s.at, 8);
    return list(near.map(p => `${rentNames[api.rentalKind(p.tags)]}: ${place(p)}`)) || empty(t('Keinen Verleih im Umkreis von 1,5 km gefunden. Sharing-Anbieter ohne feste Station stehen meist nicht in OpenStreetMap.'));
  });

  onDemand('rShop', t('Supermarkt und Einkaufsliste für die Ankunft'), t('Supermärkte suchen'), esc(t('Supermärkte bis 1 km. Fragt einen Overpass-Server von OpenStreetMap.')), api.marketQuery,
    (found, s) => list(api.nearest(found, s.at, 6).map(place)) || empty(t('Keinen Supermarkt im Umkreis von 1 km gefunden.')));
  {
    const items = { water: t('Wasser (Liter)'), coffee: t('Kaffee oder Tee'), milk: t('Milch (Liter)'), bread: t('Brot'), eggs: t('Eier'), spread: t('Butter und Aufstrich'), fruit: t('Obst'),
      paper: t('Toilettenpapier (Rollen)'), dish: t('Spülmittel'), bags: t('Müllbeutel'), snacks: t('Snacks'), diapers: t('Windeln') };
    const shop = doc.createElement('div'); $('rShop').querySelector('.body').append(shop);
    const done = () => { const v = A.store.get('sm_shop', []); return Array.isArray(v) ? v : []; };
    shop.addEventListener('change', e => { const id = e.target.value, rest = done().filter(x => x !== id); A.store.set('sm_shop', e.target.checked ? [...rest, id] : rest); });
    sections.push(() => {
      const num = id => Math.max(0, Math.floor(+$(id).value || 0)), checked = done();
      const title = t('Einkaufsliste');
      shop.innerHTML = `<h3>${title}</h3>` + list(api.shopping(A.people().length, num('kids'), num('babys')).map(x =>
        `<label class="xcheck"><input type="checkbox" value="${x.id}"${checked.includes(x.id) ? ' checked' : ''}> ${x.count ? x.count + ' × ' : ''}${items[x.id]}</label>`));
    });
  }

  function render() {
    const s = state();
    box.hidden = !s;
    if (s) for (const f of sections) try { f(s); } catch (e) { console.debug(e); }
  }
  addEventListener('staymatch:render', render);
  addEventListener('staymatch:rain', e => { wet = e.detail; render(); if (wet) $('rRain').open = true; });
  $('rFrom').addEventListener('change', render);
  for (const id of ['checkin', 'checkout', 'flexOn', 'kids', 'babys']) $(id).addEventListener('change', render);
  render();
})(typeof window !== 'undefined' ? window : globalThis);
// StayMatch Viertel-Finder: Extras für die Gruppe (I-787 bis I-808). Hier, weil app.html in offenen Pull Requests liegt.
// Rechnungen stehen oben in StayMatchTrip; Zugriff auf die App nur über window.SMApp.
(function (root) {
  const doc = root.document, A = root.SMApp, SM = root.StayMatch, X = root.StayMatchTrip;
  if (!doc || !A || !SM || !X || !doc.getElementById('excluded')) return;
  const I = root.StayMatchI18n, { t } = I, esc = SM.escapeHtml;
  const $ = id => doc.getElementById(id);
  const el = (tag, props = {}, ...kids) => { const e = Object.assign(doc.createElement(tag), props); e.append(...kids); return e; };
  const btn = text => el('button', { type: 'button', className: 'link', textContent: text });
  const note = text => el('p', { className: 'hint', textContent: text });
  const status = () => { const p = el('p', { className: 'hint' }); p.setAttribute('role', 'status'); return p; };
  const field = (label, control) => el('label', { className: 'blk' }, label + ' ', control);
  const select = options => el('select', {}, ...options.map(([value, textContent]) => el('option', { value, textContent })));
  // Aufklappbarer Abschnitt mit eigener id
  const fold = (id, title) => { const body = el('div', { className: 'body' }), d = el('details', { id, className: 'xbox' }, el('summary', { textContent: title }), body); return { d, body }; };
  const typeName = k => t(SM.PRESETS[k].label), catName = k => t(SM.CATEGORIES[k].label);
  const render = []; // je Funktion: (Ansicht, Daten) => nach jeder neuen Wertung
  const onCard = []; // je Funktion: (Viertel, Karte, Ansicht, Daten) => zeichnet ihre Zeile
  // Zeile auf einer Ergebniskarte (vor den Knöpfen), ersetzt die eigene vom letzten Mal
  const cardRow = (art, cls) => { art.querySelector('.' + cls)?.remove(); const row = el('div', { className: 'muted ' + cls }); art.querySelector('.actions')?.before(row); return row; };

  // IDEEN 835: „Fehlt hier was?“ öffnet den OSM-Editor am Viertel, ohne Vorlage (anders als „Fehlt ein Viertel?“, app-extra.js)
  onCard.push((a, art) => {
    const href = `https://www.openstreetmap.org/edit?editor=id#map=18/${a.lat.toFixed(5)}/${a.lon.toFixed(5)}`;
    cardRow(art, 'xmissing').append(el('a', { className: 'sub2', href, target: '_blank', rel: 'noopener' }, t('Fehlt hier was? Im OSM-Editor eintragen'), el('span', { className: 'sr', textContent: ' ' + t('(öffnet in neuem Tab)') })));
  });

  // Städteprofile der vorab geladenen Städte (web/twins.json), erst geholt, wenn jemand sie braucht
  let twins = null;
  const twinData = () => twins || (twins = fetch('/twins.json').then(r => { if (!r.ok) throw new Error(String(r.status)); return r.json(); }).then(j => j.cities).catch(e => { twins = null; throw e; }));
  const HOME = 'sm_home';
  const homeKey = () => { const k = A.store.get(HOME, ''); return typeof k === 'string' ? k : ''; };
  const homeSelects = [];
  // Auswahl „Eure Stadt“: füllt sich beim ersten Aufklappen, gilt für Zwilling und Heimat-Eichung
  function homeSelect(section, onChange) {
    const sel = select([['', t('bitte wählen')]]), msg = status();
    const fill = async () => {
      if (sel.options.length > 1) return;
      try {
        const cities = await twinData();
        if (sel.options.length > 1) return;
        for (const [k, c] of Object.entries(cities).sort((a, b) => a[1].name.localeCompare(b[1].name))) sel.append(el('option', { value: k, textContent: c.name }));
        sel.value = homeKey(); msg.textContent = '';
      } catch (e) { console.debug(e); msg.textContent = t('Die Städteprofile sind gerade nicht erreichbar.'); }
    };
    section.d.addEventListener('toggle', fill);
    sel.addEventListener('focus', fill);
    sel.onchange = () => { A.store.set(HOME, sel.value); for (const [other, f] of homeSelects) { other.value = sel.value; f(); } };
    homeSelects.push([sel, onChange]);
    section.body.append(field(t('Eure Stadt'), sel), msg);
    return { sel, fill };
  }

  // ---------- Viertel-Zwilling ----------
  const twin = fold('xTwin', t('🪞 Viertel-Zwilling: mit zu Hause vergleichen'));
  twin.body.append(note(t('Neben jedem Viertel steht das ähnlichste Viertel eurer Stadt, nach Zahl der Bars, Lokale, Parks, Sehenswürdigkeiten, Läden, Kultur und Haltestellen (OpenStreetMap). Zur Wahl stehen die vorab geladenen Städte.')));
  const drawCards = () => {
    const v = A.view(), d = A.data(); if (!v || !d) return;
    v.ranked.forEach((a, i) => { const art = $('area-' + i); if (art) for (const f of onCard) try { f(a, art, v, d); } catch (e) { console.debug(e); } });
  };
  homeSelect(twin, () => drawCards());
  onCard.push(async (a, art, v, d) => {
    art.querySelector('.xtwin')?.remove();
    const key = homeKey(); if (!key) return;
    const cities = await twinData(), home = cities[key];
    if (!home || !art.isConnected || SM.cityKeys(d.geo.name).includes(key)) return; // nicht mit sich selbst vergleichen
    const hit = X.twinOf(a.counts, v.r, home, cities), row = cardRow(art, 'xtwin');
    const o = { area: a.name, twin: hit && hit.name, city: home.name };
    if (!hit) { row.textContent = '🪞 ' + t('In {city} gibt es kein wirklich ähnliches Viertel.', o); return; }
    const cats = root.StayMatchPlan.TWIN_CATS;
    const values = el('details', {}, el('summary', { textContent: '🪞 ' + t('{area} ist wie {twin} ({city})', o) }),
      el('ul', {}, ...cats.map((k, i) => el('li', { textContent: t('{what}: {here} hier, {there} dort', { what: catName(k), here: hit.here[i], there: hit.there[i] }) }))));
    row.append(values);
  });

  const extras = el('div', { id: 'xtras', hidden: true }, twin.d);
  $('excluded').after(extras);
  addEventListener('staymatch:render', () => {
    const v = A.view(), d = A.data();
    extras.hidden = !v || !v.ranked.length;
    if (!v || !d) return;
    for (const f of render) try { f(v, d); } catch (e) { console.debug(e); }
    drawCards();
  });
  // ---------- Heimat-Eichung: Lieblingsviertel zu Hause statt Typ ----------
  const cal = fold('xHome', t('🏠 Heimat-Eichung: Lieblingsviertel statt Typ'));
  cal.body.append(note(t('Jede Person nennt ihr Lieblingsviertel zu Hause, StayMatch stellt daraus ihre Regler ein. Zur Wahl stehen die vorab geladenen Städte.')));
  const calRows = el('div'), calMsg = status(), calList = el('datalist', { id: 'xHomeAreas' });
  let calHome = null;
  const drawRows = () => {
    calRows.replaceChildren(...(calHome ? A.people().map((p, i) => {
      const input = el('input', { autocomplete: 'off', maxLength: 80 }), go = btn(t('Profil übernehmen'));
      input.setAttribute('list', calList.id);
      go.onclick = () => {
        const name = calHome.areas.find(a => a[0].toLowerCase() === input.value.trim().toLowerCase())?.[0], w = name && X.homeWeights(name, calHome);
        if (!w) { calMsg.textContent = t('Dieses Viertel kenne ich in {city} nicht. Wähle einen Vorschlag aus der Liste.', { city: calHome.name }); return; }
        const ppl = A.people().slice();
        if (!ppl[i]) return;
        A.offerUndo(t('Profil von {name} geändert.', { name: ppl[i].name }));
        ppl[i] = SM.cleanPerson({ ...ppl[i], custom: w, type2: undefined });
        A.setPeople(ppl);
        calMsg.textContent = '✅ ' + t('{name} sucht jetzt nach dem, was {area} ausmacht.', { name: ppl[i].name, area: name });
      };
      return el('p', {}, field(t('Lieblingsviertel von {name}', { name: p.name }), input), go);
    }) : []));
  };
  const loadHome = async () => {
    try { calHome = (await twinData())[homeKey()] || null; } catch (e) { console.debug(e); calHome = null; }
    calList.replaceChildren(...(calHome ? calHome.areas.map(a => el('option', { value: a[0] })) : []));
    drawRows();
  };
  const calSel = homeSelect(cal, () => { calMsg.textContent = ''; loadHome(); });
  cal.body.append(calRows, calMsg, calList);
  cal.d.addEventListener('toggle', async () => { if (cal.d.open) { await calSel.fill(); await loadHome(); } });
  $('paste').closest('details').before(cal.d);

  // ---------- Geheime Wünsche: Handy herumgeben, Eingaben bleiben verdeckt (nur im Arbeitsspeicher) ----------
  const sec = fold('xSecret', t('🤫 Geheime Wünsche: ohne Gruppendruck'));
  sec.body.append(note(t('Gebt das Gerät herum: Jede Person trägt verdeckt ein, was sie will. Gezeigt wird nur, welche Viertel für die Gruppe am besten passen, nie ein Einzelwert. Nichts wird gespeichert oder gesendet.')));
  let secrets = [];
  const secName = el('input', { maxLength: 40, autocomplete: 'off' }), secType = select(Object.keys(SM.PRESETS).map(k => [k, typeName(k)]));
  const vetoBoxes = ['party', 'clubs'].map(k => el('input', { type: 'checkbox', value: k }));
  const nope = el('fieldset', {}, el('legend', { textContent: t('Auf keinen Fall (Viertel fällt ganz heraus)') }), ...vetoBoxes.map(b => el('label', { className: 'xcheck' }, b, ' ' + catName(b.value))));
  const secSave = btn(t('Verdeckt speichern und weitergeben')), secShow = btn(t('Gruppenergebnis zeigen')), secClear = btn(t('Alle Eingaben verwerfen'));
  const secCount = status(), secOut = status();
  const reset = () => { secName.value = ''; secType.selectedIndex = 0; vetoBoxes.forEach(b => { b.checked = false; }); };
  const count = () => {
    secCount.textContent = secrets.length === 1 ? t('1 Person hat eingetragen.') : t('{n} Personen haben eingetragen.', { n: secrets.length });
    secShow.disabled = secrets.length < X.SECRET_MIN;
    secOut.replaceChildren();
  };
  secSave.onclick = () => {
    const name = secName.value.trim() || t('Person {n}', { n: secrets.length + 1 });
    secrets.push(SM.cleanPerson({ name, type: secType.value, veto: vetoBoxes.filter(b => b.checked).map(b => b.value) }));
    reset(); count(); secName.focus();
  };
  secShow.onclick = () => {
    const v = A.view(), d = A.data(); if (!v || !d) return;
    const top = X.secretRank(d.areas, secrets, { fairness: A.fair(), r: v.r, maxCentre: (+$('maxcenter').value || 0) * 1000 });
    secOut.replaceChildren(top.length ? el('ol', {}, ...top.map(a => el('li', { textContent: t('{name}: {n} von 100 für die Gruppe', { name: a.name, n: a.total }) })))
      : el('p', { textContent: t('Kein Viertel passt zu allen Grenzen.') }));
  };
  secClear.onclick = () => { secrets = []; reset(); count(); };
  sec.body.append(field(t('Dein Name'), secName), field(t('Du bist eher'), secType), nope, secSave, secCount, secShow, secClear, secOut);
  count();
  extras.append(sec.d);
  render.push(() => secOut.replaceChildren()); // neue Stadt oder Einstellungen: altes Ergebnis weg

  // ---------- Joker: je Person und Stadt ein Viertel streichen ----------
  const JOKERS = 'sm_jokers';
  const jokerStore = () => { const s = A.store.get(JOKERS, {}); return s && typeof s === 'object' && !Array.isArray(s) ? s : {}; };
  const jokers = q => (Array.isArray(jokerStore()[q]) ? jokerStore()[q] : []).filter(j => j && typeof j.name === 'string' && typeof j.key === 'string' && typeof j.area === 'string');
  const setJokers = (q, list) => { A.store.set(JOKERS, { ...jokerStore(), [q]: list }); A.rescore(); };
  root.SMStruck = q => new Set(jokers(q).map(j => j.key)); // app.js lässt diese Viertel weg
  const jokerBox = el('div', { id: 'xJoker', className: 'xbox', hidden: true });
  extras.prepend(jokerBox);
  render.push((v, d) => {
    const list = jokers(d.q);
    jokerBox.hidden = !list.length;
    jokerBox.replaceChildren(el('h2', { textContent: t('Gestrichen per Joker') }), el('ul', {}, ...list.map(j => {
      const back = btn(t('zurücknehmen'));
      back.onclick = () => setJokers(d.q, jokers(d.q).filter(x => x.key !== j.key));
      return el('li', {}, t('{area}: Joker von {name}', j) + ' ', back);
    })));
  });
  onCard.push((a, art, v, d) => {
    art.querySelector('.xjoker')?.remove();
    const free = v.ppl.map(p => p.name).filter(n => !jokers(d.q).some(j => j.name === n));
    if (v.ppl.length < 2 || !free.length) return; // allein gibt es „Nicht interessiert“
    const row = cardRow(art, 'xjoker'), who = select(free.map(n => [n, n])), go = btn('🃏 ' + t('Joker: streichen'));
    who.setAttribute('aria-label', t('Wessen Joker für {name}?', { name: a.name }));
    go.onclick = () => {
      const next = X.playJoker(jokers(d.q), who.value, A.areaKey(a), a.name);
      if (next) setJokers(d.q, next);
    };
    row.append(who, ' ', go);
  });

  // ---------- Entscheidungs-Frist: steht im Link, mit Countdown ----------
  const DEADLINE = 'sm_deadline';
  const deadline = () => X.cleanDeadline(A.store.get(DEADLINE, ''));
  const banner = el('p', { id: 'xDeadline', className: 'warn', hidden: true });
  banner.setAttribute('role', 'status');
  $('status').before(banner);
  const dateIn = el('input', { type: 'date', id: 'xUntil' });
  let timer = 0; // läuft nur, solange eine Frist gesetzt ist
  const tick = () => {
    const d = deadline(), left = X.timeLeft(d, new Date());
    banner.hidden = !left;
    if (!left || left.over) { root.clearInterval(timer); timer = 0; } else if (!timer) timer = root.setInterval(tick, 60000);
    if (!left) return;
    const day = new Date(d + 'T12:00:00').toLocaleDateString(I.locale(), { weekday: 'long', day: 'numeric', month: 'long' });
    const rest = left.days ? t('noch {d} Tg. {h} Std.', { d: left.days, h: left.hours }) : t('noch {h} Std. {m} Min.', { h: left.hours, m: left.minutes });
    const text = '⏰ ' + (left.over ? t('Die Frist ({day}) ist abgelaufen.', { day }) : t('Bitte bis {day} eintragen: {rest}', { day, rest }));
    if (banner.textContent !== text) banner.textContent = text; // sonst liest der Screenreader jede Minute dasselbe
  };
  const setDeadline = d => { A.store.set(DEADLINE, d); dateIn.value = d; tick(); };
  const read = hash => { const d = X.deadlineOf(hash); if (d) setDeadline(d); };
  root.SMDeadline = { read, suffix: () => (deadline() && !X.timeLeft(deadline(), new Date()).over ? '&bis=' + deadline() : '') };
  dateIn.value = deadline();
  dateIn.onchange = () => setDeadline(X.cleanDeadline(dateIn.value));
  const untilLabel = t('Frist für die Gruppe (steht im Link, leer = keine)');
  $('shareHint').after(el('label', { className: 'hint blk' }, untilLabel + ' ', dateIn));
  read(root.SMDeadlineHash || root.location.hash);
  root.addEventListener('hashchange', () => read(root.location.hash));
  tick();

  // Bild teilen (Handy) oder herunterladen
  const shareImages = async (files, title, msg) => {
    try { if (root.navigator.canShare?.({ files })) { await root.navigator.share({ files, title }); return; } }
    catch (e) { if (e && e.name === 'AbortError') return; }
    for (const f of files) {
      const url = URL.createObjectURL(f), a = el('a', { href: url, download: f.name });
      a.click(); setTimeout(() => URL.revokeObjectURL(url), 4000);
    }
    msg.textContent = t('Bild gespeichert. Schick es in euren Gruppenchat.');
  };
  const png = (canvas, name) => new Promise((ok, no) => canvas.toBlob(b => (b ? ok(new File([b], name, { type: 'image/png' })) : no(new Error('kein Bild'))), 'image/png'));
  // Text so weit verkleinern, dass er in die Breite passt
  const fit = (g, text, x, y, width, size, weight = '') => {
    do g.font = `${weight} ${size}px system-ui, sans-serif`; while (g.measureText(text).width > width && --size > 14);
    g.fillText(text, x, y);
  };

  // ---------- „Wer passt wohin?“-Bild ----------
  function whoImage(rows, city) {
    const c = el('canvas'), g = c.getContext('2d'), line = 170, top = 260;
    if (!g) throw new Error('kein Canvas');
    c.width = 1080; c.height = top + rows.length * line + 100;
    g.fillStyle = '#0b0b0d'; g.fillRect(0, 0, c.width, c.height);
    g.textAlign = 'left'; g.fillStyle = '#ffffff';
    fit(g, t('Wer passt wohin?'), 60, 120, 960, 76, 'bold');
    g.fillStyle = '#b9b9c2'; fit(g, city, 60, 190, 960, 44);
    const colors = ['#f4b942', '#5bb5a2', '#e8788a', '#7c6cf0', '#4aa3df', '#d36bd0', '#2fbf85', '#e6a23c'];
    rows.forEach((r, i) => {
      const y = top + i * line;
      g.fillStyle = colors[i % colors.length]; g.fillRect(60, y, 14, line - 30);
      g.fillStyle = '#b9b9c2'; fit(g, r.name, 104, y + 48, 760, 40);
      g.fillStyle = '#ffffff'; fit(g, r.area, 104, y + 116, 760, 56, 'bold');
      g.textAlign = 'right'; g.fillStyle = colors[i % colors.length]; fit(g, String(r.score), 1020, y + 100, 140, 64, 'bold'); g.textAlign = 'left';
    });
    g.fillStyle = '#b9b9c2'; fit(g, 'staymatch.pro · © OpenStreetMap', 60, c.height - 40, 960, 30);
    return c;
  }
  const who = el('div', { id: 'xWho', className: 'xbox', hidden: true }), whoGo = btn('🖼️ ' + t('„Wer passt wohin?“ als Bild teilen')), whoMsg = status();
  who.append(whoGo, whoMsg);
  extras.append(who);
  render.push(v => { who.hidden = v.ppl.length < 2; whoMsg.textContent = ''; });
  whoGo.onclick = async () => {
    const v = A.view(), d = A.data(); if (!v || !d) return;
    try { await shareImages([await png(whoImage(X.favourites(v.okAreas, v.ppl), d.geo.name), 'staymatch-wer-passt-wohin.png')], t('Wer passt wohin?'), whoMsg); }
    catch (e) { console.debug(e); whoMsg.textContent = t('Das Bild konnte nicht erstellt werden.'); }
  };

  // ---------- Gruppen-Playlist: Link auf die Playlist-Suche, gesendet wird erst beim Klick ----------
  onCard.push((a, art, v, d) => {
    const mood = X.moodOf(a.norm), row = cardRow(art, 'xplay');
    const link = el('a', { href: X.playlistUrl(mood, d.geo.name), target: '_blank', rel: 'noopener noreferrer', textContent: t('Gruppen-Playlist zur Stimmung ({mood}) auf Spotify suchen', { mood: catName(mood) }) });
    row.append('🎧 ', link);
  });

  // ---------- Sticker-Set: je Typ ein PNG mit durchsichtigem Hintergrund ----------
  const stickers = fold('xStickers', t('✨ Sticker für den Gruppenchat'));
  stickers.body.append(note(t('Die Figuren der Reisetypen als Bilder mit durchsichtigem Hintergrund, zum Teilen oder Speichern.')));
  const STICKER_COLORS = ['#f4b942', '#5bb5a2', '#e8788a', '#7c6cf0', '#4aa3df', '#d36bd0', '#2fbf85', '#e6a23c'];
  function sticker(key) {
    const c = el('canvas', { width: 512, height: 512 }), g = c.getContext('2d'), s = X.stickerOf(typeName(key));
    if (!g) throw new Error('kein Canvas');
    g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round';
    g.beginPath(); g.arc(256, 225, 200, 0, 2 * Math.PI);
    g.fillStyle = STICKER_COLORS[Object.keys(SM.PRESETS).indexOf(key) % STICKER_COLORS.length]; g.fill();
    g.lineWidth = 18; g.strokeStyle = '#ffffff'; g.stroke();
    g.fillStyle = '#000000'; g.font = '220px system-ui, sans-serif'; g.fillText(s.figure, 256, 240);
    let size = 76;
    do g.font = `bold ${size}px system-ui, sans-serif`; while (g.measureText(s.name).width > 470 && --size > 24);
    g.lineWidth = 16; g.strokeStyle = '#ffffff'; g.strokeText(s.name, 256, 445);
    g.fillStyle = '#0b0b0d'; g.fillText(s.name, 256, 445);
    return png(c, `staymatch-sticker-${key}.png`);
  }
  const mine = btn(t('Sticker eurer Typen')), all = btn(t('Ganzes Set')), stickerMsg = status();
  const make = async keys => {
    try { await shareImages(await Promise.all(keys.map(sticker)), t('StayMatch-Sticker'), stickerMsg); }
    catch (e) { console.debug(e); stickerMsg.textContent = t('Das Bild konnte nicht erstellt werden.'); }
  };
  mine.onclick = () => make([...new Set(A.people().flatMap(p => [p.type, p.type2]).filter(Boolean))]);
  all.onclick = () => make(Object.keys(SM.PRESETS));
  stickers.body.append(mine, ' ', all, stickerMsg);
  $('typeInfo').closest('details').after(stickers.d);

  // @extras-end
})(typeof window !== 'undefined' ? window : globalThis);
