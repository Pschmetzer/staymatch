// GENERIERT aus shared/core.js – nicht bearbeiten! Änderungen in shared/core.js, dann: node scripts/sync-core.mjs | StayMatch – gemeinsamer Kern für Web-App, Plugin und Skripte.
// NUR HIER bearbeiten, danach `node scripts/sync-core.mjs` (kopiert nach web/ und extension/).
// Das Plugin bekommt nur, was es braucht: Blöcke zwischen @web-only-start und @web-only-end fehlen in extension/core.js.
// Klassisches Skript (MV3-Content-Scripts können keine ES-Module): setzt globalThis.StayMatchCore,
// in Node zusätzlich module.exports.
(function (root) {
  // @web-only-start
  // Kategorien der Orte aus OpenStreetMap: [Schlüssel, Wert]-Paare. Namen und Symbol stehen nur hier (R6-242):
  // label = was jemandem wichtig ist („Chill“), short = die gezählten Orte („Parks/Cafés“), icon = Symbol vor der Zahl
  const CATEGORIES = {
    party: { label: 'Barszene', short: 'Bars', icon: '🍸', tags: [['amenity', 'bar'], ['amenity', 'pub'], ['amenity', 'biergarten']] },
    chill: { label: 'Chill', short: 'Parks/Cafés', icon: '🌿', tags: [['leisure', 'park'], ['amenity', 'cafe'], ['leisure', 'garden'], ['natural', 'beach'], ['leisure', 'spa'], ['leisure', 'bathing_place'], ['leisure', 'beach_resort']] },
    sights: { label: 'Sightseeing', short: 'Sehenswürdigkeiten', icon: '🏛️', tags: [['tourism', 'attraction'], ['tourism', 'museum'], ['tourism', 'viewpoint'], ['historic', 'monument'], ['historic', 'castle'], ['historic', 'memorial'], ['historic', 'ruins'], ['historic', 'palace'], ['tourism', 'gallery']] },
    food: { label: 'Essen', short: 'Restaurants', icon: '🍝', tags: [['amenity', 'restaurant'], ['amenity', 'fast_food']] },
    transit: { label: 'ÖPNV', short: 'Stationen', icon: '🚇', tags: [['railway', 'station'], ['railway', 'subway_entrance'], ['railway', 'tram_stop'], ['railway', 'halt'], ['railway', 'funicular'], ['public_transport', 'station']] },
    shop: { label: 'Einkaufen', short: 'Einkaufen', icon: '🛍️', tags: [['shop', 'mall'], ['shop', 'department_store'], ['amenity', 'marketplace']] },
    sport: { label: 'Sport', short: 'Sport', icon: '🏃', tags: [['leisure', 'fitness_centre'], ['leisure', 'sports_centre']] },
    kids: { label: 'Kinder', short: 'Kinderorte', icon: '🧸', tags: [['leisure', 'playground'], ['tourism', 'zoo'], ['tourism', 'theme_park']] },
    // Bühnen und Kinos getrennt von Sehenswürdigkeiten (Museen, Denkmäler)
    arts: { label: 'Kultur', short: 'Kultur', icon: '🎭', tags: [['amenity', 'theatre'], ['amenity', 'cinema'], ['amenity', 'arts_centre'], ['amenity', 'music_venue']] },
    // Orte zum Fotografieren: Aussichtspunkte (zählen auch bei Sightseeing) und Kunstwerke im Freien (Murals, Skulpturen)
    photo: { label: 'Fotospots', short: 'Fotospots', icon: '📸', tags: [['tourism', 'viewpoint'], ['tourism', 'artwork']] },
    // Orte, die für eine gehobene Gegend sprechen (R6-181); Theater zählen auch bei Kultur
    lux: { label: 'Luxusorte', short: 'Luxusorte', icon: '💎', tags: [['shop', 'jewelry'], ['shop', 'fashion'], ['shop', 'boutique'], ['leisure', 'golf_course'], ['amenity', 'casino'], ['amenity', 'theatre']] },
    // Laute Clubs getrennt von Bars (R6-281). Neue Kategorien nur HINTEN anhängen: Teilen-Links speichern eigene Regler der Reihe nach
    clubs: { label: 'Clubszene', short: 'Clubs', icon: '🪩', tags: [['amenity', 'nightclub']] },
    // Versorgung für Selbstkocher und Familien (R6-282)
    daily: { label: 'Alltag', short: 'Versorgung', icon: '🛒', tags: [['shop', 'supermarket'], ['shop', 'convenience'], ['shop', 'kiosk'], ['shop', 'bakery'], ['amenity', 'pharmacy']] },
    // Etappen-Viertel für Roadtrips (R7-626): Autobahn-Anschlussstellen und Parkhäuser; gewertet nach dem Weg zur nächsten Auffahrt
    car: { label: 'Auto', short: 'Auffahrten/Parkhäuser', icon: '🚗', tags: [['highway', 'motorway_junction'], ['amenity', 'parking']] },
  };

  // Gewichte je Typ: positiv = wichtig, negativ = stört. Jeder Typ will etwas Essen und ÖPNV.
  // @weights-start (generiert aus shared/weights.json, nicht hier ändern)
  const WEIGHT_KEYS = 'party chill sights food transit shop sport kids arts photo lux clubs daily car'.split(' ');
  const WEIGHTS = Object.fromEntries(Object.entries({
    party: [1,0.1,0.1,0.4,0.4,0,0,0,0,0,0,0.2,0,0],
    chill: [-1,1,0.2,0.5,0.2,0.1,0,0,0,0,0,-0.3,0,0],
    sights: [0.1,0.2,1,0.4,0.7,0.1,0,0,0,0,0,0,0,0],
    foodie: [0.2,0.2,0.2,1,0.3,0,0,0,0,0,0,0,0,0],
    family: [-0.6,1,0.6,0.6,0.5,0.2,0.1,1,0,0,0,-0.3,0.3,0],
    nature: [-0.2,1,0.4,0.3,0.2,0,0.2,0.2,0,0,0,-0.2,0,0],
    shopping: [0,0.2,0.2,0.4,0.4,1,0,0,0,0,0,0,0,0],
    sport: [-0.1,0.5,0.1,0.3,0.3,0,1,0,0,0,0,-0.1,0,0],
    culture: [-0.1,0.3,0.6,0.5,0.6,0.1,0,0,1,0,0,-0.1,0,0],
    photos: [0,0.3,0.4,0.3,0.4,0,0,0,0.2,1,0,0,0,0],
    daily: [0,0.2,0.1,0.4,0.5,0,0,0,0,0,0,0,1,0],
    romantic: [-0.5,0.9,0.7,0.8,0.3,0,0,0,0.4,0.6,0,-0.2,0,0],
    nightowl: [1,0,0,0.7,0.8,0,0,0,0.3,0,0,0.4,0,0],
    earlybird: [-0.7,0.8,0.6,0.3,0.6,0,0.4,0,0,0.3,0,-0.3,0,0],
    backpacker: [0.5,0.3,0.5,0.8,1,0.2,0,0,0,0,0,0.2,0,0],
    locals: [0.2,0.6,0,0.7,0.4,0,0,0,0,0,0,0,0.8,0],
    luxury: [-0.2,0.5,0.6,0.8,0.2,0.7,0,0,0,0,0.8,-0.2,0,0],
    quiet: [-0.7,1,0.1,0.4,0.3,0,0,0,0,0,0,-0.3,0,0],
  }).map(([type, v]) => [type, Object.fromEntries(WEIGHT_KEYS.map((k, i) => [k, v[i]]))]));
  // @weights-end
  const PRESETS = {
    party: { label: '🎉 Party', w: WEIGHTS.party },
    chill: { label: '🌿 Chill', w: WEIGHTS.chill },
    sights: { label: '🏛️ Sightseeing', w: WEIGHTS.sights },
    foodie: { label: '🍝 Foodie', w: WEIGHTS.foodie },
    family: { label: '👨‍👩‍👧 Familie', w: WEIGHTS.family },
    nature: { label: '🌲 Natur', w: WEIGHTS.nature },
    shopping: { label: '🛍️ Shopping', w: WEIGHTS.shopping },
    sport: { label: '🏃 Sport', w: WEIGHTS.sport },
    culture: { label: '🎭 Kultur', w: WEIGHTS.culture },
    photos: { label: '📸 Fotospots', w: WEIGHTS.photos },
    daily: { label: '🛒 Alltag', w: WEIGHTS.daily },
    romantic: { label: '🕯️ Romantik', w: WEIGHTS.romantic },
    nightowl: { label: '🦉 Nachteule', w: WEIGHTS.nightowl },
    earlybird: { label: '🌅 Frühaufsteher', w: WEIGHTS.earlybird },
    backpacker: { label: '🎒 Backpacker', w: WEIGHTS.backpacker },
    // IDEEN 426: Wohnviertel statt Hotspot; dazu der Hotspot-Abzug in scoring.js
    locals: { label: '🏘️ Locals', w: WEIGHTS.locals },
    luxury: { label: '✨ Luxus/Komfort', w: WEIGHTS.luxury },
  };

  // Orte, die angezeigt, aber nie gewertet werden (keine Kategorie, keine Regler): [Schlüssel, Wert]
  const EXTRA_TAGS = [['tourism', 'hostel'], ['amenity', 'pharmacy'], ['amenity', 'atm'], ['shop', 'laundry'], ['amenity', 'place_of_worship'], ['amenity', 'library'], ['highway', 'pedestrian'], ['place', 'square'], ['amenity', 'university'], ['playground', 'splash_pad'], ['playground', 'water'], ['tourism', 'apartment'], ['tourism', 'guest_house'], ['tourism', 'hotel'], ['aeroway', 'runway']];
  // Kirchen, Moscheen, Synagogen und Tempel zählen nur mit Wikidata-Eintrag als Sehenswürdigkeit: sonst zählte jede Gemeindekirche
  const isNotableWorship = t => t.amenity === 'place_of_worship' && !!t.wikidata;
  // @web-only-end

  // Radien in Metern
  const RADIUS = {
    area: 800, // Umkreis eines Viertels (Orte zählen, Airbnb-Kartenausschnitt, Highlights)
    diverse: 1200, // Mindestabstand zwischen zwei empfohlenen Vierteln
    disturb: 200, // Umkreis für „stört mich“ (negative Gewichte): Lärm zählt nur in Hörweite, nicht im ganzen Viertel. 150 m ließ in Madrid das lauteste Viertel (Sol) für Chill gewinnen: der Viertelpunkt liegt selten genau an der Barstraße
    match: 1500, // gleiches Viertel / Unterkunft gehört noch zum Viertel
  };
  // @web-only-start
  // Grober Preisindex je Vorab-Stadt (0 = günstig … 1 = teuer, 0,5 = mittel; Schlüssel wie die Dateinamen in web/data/). Eine Schätzung aus
  // allgemeinem Wissen über Unterkunftspreise, keine Messung: er verschiebt nur die €-Stufen eines Viertels (Prag und Paris haben nicht dieselbe
  // Verteilung), nie die Reihenfolge der Viertel. Unbekannte Städte rechnen mit 0,5. Liegt hier und nicht in index.json, weil dort
  // jeder Eintrag ein Dateiname sein muss (Service Worker, Städtevergleich, Build, Datenprüfung lesen ihn so).
  const PRICE_INDEX = { zurich: 0.95, paris: 0.85, amsterdam: 0.85, palma: 0.75, barcelona: 0.7, rom: 0.7, wien: 0.65, salzburg: 0.65, berlin: 0.6, madrid: 0.6, bologna: 0.6, antwerpen: 0.6, brussel: 0.6, lissabon: 0.55, malaga: 0.55, budapest: 0.35, prag: 0.35, warschau: 0.3 };
  const MIN_HALF = 0.04; // Mindestgröße der Suchfläche (Grad, ca. 4,4 km vom Zentrum)
  const BBOX_HALF = 0.075; // Große Städte auf ca. 16 × 16 km um das Zentrum begrenzen (Overpass-Last)
  // Viertel weiter als das vom Zentrum der Stadt sind meist eigene Nachbargemeinden (Diemen, Meudon, Budaörs), kein Ziel für die Reise
  const MAX_AREA_DIST = 8000;
  // Fast Food zählt nur zu einem Drittel wie ein Restaurant (deterministisch: jedes dritte Lokal), die Abfrage bleibt gleich
  const FAST_FOOD_WEIGHT = 1 / 3;
  // @web-only-end
  const VISIT_WINDOW_MS = 30 * 60 * 1000; // Reload innerhalb von 30 Min. ≠ neuer Besuch

  const APP_URL = 'https://staymatch.pro/app';
  // Muss zu extension/manifest.json passen (Test prüft das)
  const AIRBNB_DOMAINS = ['airbnb.de', 'airbnb.com', 'airbnb.at', 'airbnb.ch', 'airbnb.co.uk', 'airbnb.fr', 'airbnb.es', 'airbnb.it', 'airbnb.nl', 'airbnb.pt',
    'airbnb.pl', 'airbnb.be', 'airbnb.dk', 'airbnb.se', 'airbnb.no', 'airbnb.fi', 'airbnb.ie', 'airbnb.gr', 'airbnb.cz', 'airbnb.com.au', 'airbnb.ca',
    'airbnb.co.nz', 'airbnb.mx', 'airbnb.com.br',
    'airbnb.com.ro', 'airbnb.hu', 'airbnb.co.kr', 'airbnb.jp', 'airbnb.com.tr', 'airbnb.com.ar', 'airbnb.cl', 'airbnb.com.sg', 'airbnb.co.in', 'airbnb.is', 'airbnb.ae'];
  // @web-only-start
  const STAYMATCH_ORIGINS = ['https://staymatch.pro', 'https://staymatch-tau.vercel.app', 'http://localhost:8765'];

  const OVERPASS_SERVERS = ['https://overpass-api.de/api/interpreter', 'https://overpass.kumi.systems/api/interpreter', 'https://overpass.private.coffee/api/interpreter'];
  // OSM-Schlüssel der Abfrage in fester Reihenfolge, mit Elementtyp. Die Werte kommen aus CATEGORIES.
  const OSM_KEYS = [['amenity', 'nwr'], ['leisure', 'nwr'], ['tourism', 'nwr'], ['historic', 'nwr'], ['natural', 'nwr'], ['railway', 'node'], ['public_transport', 'node'], ['shop', 'nwr'], ['highway', 'nwr'], ['playground', 'nwr']];
  const PLACE_TYPES = ['suburb', 'neighbourhood', 'quarter', 'borough'];
  // R6-324: Boroughs (London, New York) sind viel größer als ein Viertel; sie zählen nur, wenn es sonst weniger als so viele gibt
  const FEW_AREAS = 10;
  // Spalten der CSV-Antwort (und der vorab geladenen Dateien in web/data/)
  // name:de und name:en (R6-283): Ortsnamen, die man auch ohne die Landessprache lesen kann
  const FIELDS = ['lat', 'lon', 'place', 'name', ...OSM_KEYS.map(([k]) => k), 'opening_hours', 'wheelchair', 'dog', 'diet:vegan', 'diet:vegetarian', 'smoking', 'lgbtq', 'wikidata', 'religion', 'bells', 'aeroway', 'ref', 'admin_level', 'name:de', 'name:en', 'fee', 'stars', 'website'];
  const FILE_VERSION = 2; // höchstes Format (Feld v) der Dateien in web/data/, das fileRows/fileTags lesen können
  // Später dazugekommene Spalten, die nur angezeigt werden (R5-163): ältere Dateien in web/data/ dürfen ohne sie sein
  const OPTIONAL_FIELDS = ['highway', 'opening_hours', 'wheelchair', 'dog', 'diet:vegan', 'diet:vegetarian', 'smoking', 'lgbtq', 'name:de', 'name:en', 'fee', 'playground', 'admin_level', 'stars', 'religion', 'bells', 'aeroway', 'ref', 'website'];

  // @web-only-end
  function distM(a, b) {
    const R = 6371000, toR = Math.PI / 180;
    const dLat = (b.lat - a.lat) * toR, dLon = (b.lon - a.lon) * toR;
    const x = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * toR) * Math.cos(b.lat * toR) * Math.sin(dLon / 2) ** 2;
    return 2 * R * Math.asin(Math.sqrt(x));
  }

  // @web-only-start
  // Parks, Gärten und Strände liegen in OSM oft in Teilflächen: gleicher Name bis 400 m ist ein Ort (R6-228)
  // Hat der Ort (an irgendeinem Tag) mindestens bis 2 Uhr offen? Grobe Auswertung von opening_hours: rund um die Uhr
  // oder eine Spanne, die nach Mitternacht frühestens um 2 Uhr (höchstens 9 Uhr) endet, auch als „26:00“ geschrieben.
  function opensLate(hours) {
    const s = String(hours || '');
    if (/^\s*24\/7/.test(s)) return true;
    for (const m of s.matchAll(/(\d{1,2}):\d{2}\s*-\s*(\d{1,2}):\d{2}/g)) {
      const from = +m[1], to = +m[2];
      if (to >= 26 || (to >= 2 && to <= 9 && to < from) || (from === 0 && to === 24)) return true;
    }
    return false;
  }
  const isBeachTags = t => !!t && (t.natural === 'beach' || t.leisure === 'bathing_place' || t.leisure === 'beach_resort'); // auch Badestellen und Strandbäder
  const isGreen = p => !!p.name && !!p.tags && (p.tags.leisure === 'park' || p.tags.leisure === 'garden' || isBeachTags(p.tags));
  // Private und Schulgärten sind kein Ort zum Chillen (R6-229); garden:type ist nur dort bekannt, wo die Quelle es liefert
  const PRIVATE_GARDEN = /privat|priv[ée]e?s?(?![a-z])|privad[oa]|\bschul[- ]?garten|hausgarten|vorgarten/i;
  const isPrivateGarden = t => t.leisure === 'garden' && (t['garden:type'] === 'residential' || PRIVATE_GARDEN.test(t.name || ''));
  // @web-only-end
  // Buchstaben, die NFD nicht in Grundbuchstabe + Akzent zerlegt
  const FOLD = { 'ß': 'ss', 'ø': 'o', 'æ': 'ae', 'œ': 'oe', 'ł': 'l', 'đ': 'd', 'ð': 'd', 'þ': 'th', 'ı': 'i', 'ħ': 'h' };
  const ARTICLE = /^(vila de|barri de|el barri de|el|la|les|els|l|los|las|le|il|lo|der|die|das)\s+/;
  // Viertel-/Ortsnamen vergleichen (Plugin): Akzente, Satzzeichen und Artikel weg: "l'Eixample" = "Eixample", "la Vila de Gràcia" = "Gracia".
  // Buchstaben aller Schriften bleiben (Østerbro → osterbro, Греция, Ελλάδα).
  function norm(s) {
    let t = String(s || '').toLowerCase().replace(/[ßøæœłđðþıħ]/g, c => FOLD[c]).normalize('NFD').replace(/\p{M}+/gu, '').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
    for (let prev; prev !== t;) { prev = t; t = t.replace(ARTICLE, ''); } // "la vila de gracia" → "vila de gracia" → "gracia"
    return t;
  }
  // @web-only-start
  // Stadtname für den Index der vorab geladenen Städte: klein, ohne Akzente, Satzzeichen bleiben
  const normCity = s => String(s).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim();

  const WIDE = [0.05, 0.07]; // Grad Breite, Länge: Zugabe zur Suchfläche für Orte, die außerhalb zählen
  function overpassFilter(type, key, values) {
    return values.length === 1 ? `${type}["${key}"="${values[0]}"]` : `${type}["${key}"~"^(${values.join('|')})$"]`;
  }

  // Overpass-Abfrage (CSV, ca. 6x kleiner als JSON) aus CATEGORIES erzeugt
  function overpassQuery(bbox) {
    const b = bbox.map(x => x.toFixed(4)).join(',');
    const lines = [overpassFilter('nwr', 'place', [...PLACE_TYPES, ...EXTRA_TAGS.filter(([k]) => k === 'place').map(([, v]) => v)])];
    // Manche Städte tragen Viertel nur als Verwaltungsgrenze ein (IDEEN 643)
    lines.push('relation["boundary"="administrative"]["admin_level"~"^(9|10)$"]');
    for (const [key, type] of OSM_KEYS) {
      const values = [];
      for (const cat of Object.values(CATEGORIES)) for (const [k, v] of cat.tags) if (k === key && !values.includes(v)) values.push(v);
      for (const [k, v] of EXTRA_TAGS) if (k === key && !values.includes(v)) values.push(v);
      // Parkplätze und Auffahrten brauchen eigene Zeilen (unten): alle Parkplätze wären viel zu viele
      const plain = values.filter(v => !(key === 'amenity' && v === 'parking') && !(key === 'highway' && v === 'motorway_junction'));
      if (plain.length) lines.push(overpassFilter(type, key, plain));
    }
    lines.push('nwr["amenity"="place_of_worship"]["wikidata"]'); // nur die bekannten, siehe isNotableWorship
    // R7-626: nur Parkhäuser und Tiefgaragen; Auffahrten auch etwas außerhalb der Fläche (ca. 5 km), dort liegen sie meist
    const wide = [bbox[0] - WIDE[0], bbox[1] - WIDE[1], bbox[2] + WIDE[0], bbox[3] + WIDE[1]].map(x => x.toFixed(4)).join(',');
    const extra = [`nwr["amenity"="parking"]["parking"~"^(multi-storey|underground)$"]["access"!~"^(private|no)$"](${b});`, `node["highway"="motorway_junction"](${wide});`];
    // R7-630: Startbahnen bis ca. 10 km außerhalb, ihre Einflugschneise reicht in die Stadt
    const far = [bbox[0] - 2 * WIDE[0], bbox[1] - 2 * WIDE[1], bbox[2] + 2 * WIDE[0], bbox[3] + 2 * WIDE[1]].map(x => x.toFixed(4)).join(',');
    extra.push(`way["aeroway"="runway"](${far});`);
    const cols = FIELDS.slice(2).map(f => (f.includes(':') ? `"${f}"` : f)).join(','); // Spalten mit „:“ brauchen Anführungszeichen
    return `[out:csv(::lat,::lon,${cols};true;"\t")][timeout:90];(\n${[...lines.map(l => `    ${l}(${b});`), ...extra.map(l => '    ' + l)].join('\n')}\n  );out center qt;`;
  }

  // Nominatim-Suche. lang: accept-language-Parameter; App und Vorabladen nutzen ihn beide, so kommen dieselben Stadtnamen.
  // limit: Anzahl Treffer (App und Vorabladen: 5, dann StayMatch.placeChoices)
  function nominatimUrl(q, lang, limit = 1) {
    return `https://nominatim.openstreetmap.org/search?format=json&limit=${limit}${lang ? `&accept-language=${lang}` : ''}&q=${encodeURIComponent(q)}`;
  }

  // Overpass setzt CSV-Werte mit Komma oder Anführungszeichen in "…" und verdoppelt innere ": "Café ""X""" → Café "X"
  const unquoteCsv = x => (x.length > 1 && x[0] === '"' && x[x.length - 1] === '"' ? x.slice(1, -1).replace(/""/g, '"') : x);

  // Overpass-CSV (Kopfzeile + Zeilen mit Tabulator, damit „Bar | Lounge“ ganz bleibt) → Zeilen als Arrays in FIELDS-Reihenfolge.
  // Zeilen mit falscher Spaltenzahl (z. B. Tabulator im Namen) werden verworfen und gezählt.
  function parseOverpassCsv(text) {
    const rows = []; let dropped = 0;
    for (const line of String(text).split(/\r?\n/).slice(1)) {
      if (!line) continue;
      // Tabulator statt „|“: Namen mit „|“ (und „||“ in opening_hours) bleiben damit ganz, die Zerlegungsregel von R7-711/712 entfällt
      const v = line.split('\t');
      if (v.length !== FIELDS.length) { dropped++; continue; }
      rows.push(v.map(unquoteCsv));
    }
    return { rows, dropped };
  }

  // R6-301: Namen aus OpenStreetMap, Links und Dateien ohne Steuer- und Formatzeichen (U+202E dreht die Anzeige um und fälscht Namen).
  // ZWNJ und ZWJ bleiben: sie drehen nichts und gehören zu persischen Namen und Emoji.
  const cleanText = s => String(s).replace(/[\t\n\r]+/g, ' ').replace(/(?![\u200C\u200D])[\p{Cc}\p{Cf}]/gu, '');

  // Zeilen (Arrays, Spalten laut fields) → Tag-Objekte; leere Zellen fallen weg
  function rowsToTags(fields, rows) {
    return rows.map(v => {
      const t = {};
      fields.forEach((f, i) => { let x = v[i]; if (typeof x === 'string') x = cleanText(x); if (x !== '' && x != null) t[f] = x; });
      return t;
    });
  }

  // Zeilen einer Datei aus web/data/ in fields-Reihenfolge. Format 2 (R6-305) speichert spaltenweise (cols): lat/lon als Ganzzahlen
  // (Grad × COORD_SCALE, je Wert die Differenz zum Vorgänger), Spalten mit dict als Codes (dict[f][Code - 1]), 0 = leere Zelle.
  // Format 1 (rows) bleibt lesbar, etwa aus dem Offline-Zwischenspeicher.
  const COORD_SCALE = 1e5;
  // Eine Spalte entschlüsseln: emit(Zeile, Wert) nur für belegte Zellen
  function eachCell(d, f, n, emit) {
    const col = d.cols[f], words = d.dict[f];
    if (!col || col.length !== n) throw new Error('Spalte unvollständig: ' + f);
    if (f === 'lat' || f === 'lon') for (let r = 0, sum = 0; r < n; r++) emit(r, (sum += col[r]) / COORD_SCALE);
    else for (let r = 0; r < n; r++) {
      const x = col[r];
      if (x === 0) continue;
      if (words && words[x - 1] === undefined) throw new Error('Unbekannter Code in Spalte ' + f);
      const v = words ? words[x - 1] : x, c = typeof v === 'string' ? cleanText(v) : v; // R6-301
      if (c !== '') emit(r, c);
    }
  }
  const rowCount = d => (d.cols ? d.cols[d.fields[0]].length : d.rows.length);
  // Datei → Zeilen als Arrays in fields-Reihenfolge (Skripte)
  function fileRows(d) {
    if (!d.cols) return d.rows;
    const n = rowCount(d), rows = Array.from({ length: n }, () => new Array(d.fields.length).fill(''));
    d.fields.forEach((f, i) => eachCell(d, f, n, (r, x) => { rows[r][i] = x; }));
    return rows;
  }
  // Datei → Tag-Objekte wie rowsToTags, ohne Umweg über Zeilen (App, Widget, Städtevergleich)
  function fileTags(d) {
    if (!d.cols) return rowsToTags(d.fields, d.rows);
    const n = rowCount(d), tags = Array.from({ length: n }, () => ({}));
    for (const f of d.fields) eachCell(d, f, n, (r, x) => { tags[r][f] = x; });
    return tags;
  }

  // Nur echte Viertel (PLACE_TYPES) mit Namen gelten als Viertel. Plätze, Inseln, Fluren (place=square, islet, locality …)
  // kommen über ihre anderen Tags als Orte in die Wertung (z. B. Platz mit tourism=attraction = Sehenswürdigkeit).
  const isArea = t => !!(t && t.name && PLACE_TYPES.includes(t.place));

  const isAdminArea = t => !!(t && t.name && (t.admin_level === '9' || t.admin_level === '10') && !isArea(t));

  // Viertel außerhalb von MAX_AREA_DIST ums Zentrum weglassen (center: {lat, lon}; ohne Zentrum bleibt alles)
  function filterAreas(areas, center, maxDist = MAX_AREA_DIST) {
    if (!center || !Number.isFinite(+center.lat) || !Number.isFinite(+center.lon)) return areas;
    return areas.filter(a => distM(a, center) <= maxDist);
  }

  // Freizeitparks tragen ihre Themenbereiche oft als place=neighbourhood („Nickelodeon Land“, „Naturaleza“). Overpass liefert vom
  // Park nur den Mittelpunkt, keine Fläche: erst ab PARK_MIN verschiedenen „Vierteln“ im Umkreis von PARK_NEAR gelten sie als
  // Parkbereiche. Zoos bleiben außen vor, um sie herum liegen oft mehrere echte Viertel (Amsterdam, Antwerpen, Málaga).
  const PARK_NEAR = 300, PARK_MIN = 3;
  function parkSections(tags) {
    const places = tags.filter(isArea), out = new Set();
    for (const p of tags) {
      if (p.tourism !== 'theme_park') continue;
      const at = { lat: +p.lat, lon: +p.lon }, near = places.filter(a => distM(at, { lat: +a.lat, lon: +a.lon }) <= PARK_NEAR);
      if (new Set(near.map(a => norm(a.name))).size >= PARK_MIN) near.forEach(a => out.add(a));
    }
    return out;
  }

  // Gleicher Schlüssel oder der kürzere (≥ 5 Zeichen) steht als ganze Wörter im längeren: „Eixample“ in „Dreta de l'Eixample“
  const sameAreaKey = (a, b) => {
    if (a === b) return true;
    const [s, l] = a.length <= b.length ? [a, b] : [b, a];
    return s.length >= 5 && (' ' + l + ' ').includes(' ' + s + ' ');
  };

  // place=suburb ist oft ein ganzer Bezirk, dessen Mittelpunkt im Nichts liegt (IDEEN 642): liegen um einen solchen dünnen Punkt
  // (unter 30 Orte im Umkreis) mindestens zwei feinere Viertel, treten diese an seine Stelle. Belebte Stadtteile bleiben.
  const DISTRICT_MIN_PLACES = 30, DISTRICT_MIN_PARTS = 2;
  function dropEmptyDistricts(areas, raw) {
    const fine = areas.filter(a => !a.district);
    return areas.filter(a => {
      if (!a.district || fine.filter(f => distM(a, f) < RADIUS.match).length < DISTRICT_MIN_PARTS) return true;
      const near = new Set();
      for (const p of raw) if (Math.abs(p.lat - a.lat) < 0.01 && distM(a, p) <= RADIUS.area) near.add(p.tags);
      return near.size >= DISTRICT_MIN_PLACES;
    });
  }

  // Grenzen (IDEEN 643) ergänzen nur: nicht, wenn es das Viertel dem Namen nach schon gibt oder eines nahe an ihrer Mitte liegt.
  // Sie gelten wie suburb als Bezirk (dropEmptyDistricts).
  function addAdminAreas(areas, admins) {
    for (const t of admins) {
      const at = { lat: +t.lat, lon: +t.lon }, key = norm(t.name) || t.name;
      if (areas.some(a => { const d = distM(a, at); return d < RADIUS.match / 2 || (d < 2 * RADIUS.match && sameAreaKey(a.key, key)); })) continue;
      areas.push({ name: t.name, ...at, key, district: true, ...(t.noise ? { noise: +t.noise } : {}), ...(t.coast ? { coast: 1 } : {}), ...(t.slope ? { slope: +t.slope - 1 } : {}) });
    }
    return areas;
  }

  // Tag-Objekte → Viertel (gleicher Name nach norm() im Umkreis von RADIUS.match nur einmal: „Raval“ = „el Raval“) und Orte je Kategorie.
  // categoriesOf kommt aus web/scoring.js (StayMatch.categoriesOf). center (optional) kappt Viertel in Nachbargemeinden.
  function splitRows(tags, categoriesOf, center) {
    const areas = [], raw = [], extras = [], admins = [], boroughs = [];
    const inPark = parkSections(tags);
    let fast = 0;
    for (const t of tags) {
      const lat = +t.lat, lon = +t.lon;
      if (!lat) continue;
      if (isAdminArea(t)) admins.push(t);
      if (isArea(t) && !inPark.has(t)) {
        // OSM-Schreibfehler „Reichenberger kiez“ (R6-374). Nur dieses deutsche Wort: „el Gòtic“ oder „sídliště“ sind richtig klein.
        const name = String(t.name).replace(/([ -])kiez$/, '$1Kiez');
        const key = norm(name) || name;
        const dup = areas.find(a => sameAreaKey(a.key, key) && distM(a, { lat, lon }) < RADIUS.match);
        // R8-D17: deutsche und englische Schreibweise für die Anzeige mitnehmen, der Name (Schlüssel für Favoriten, Links) bleibt
        const alt = {};
        if (t['name:de']) alt.de = t['name:de'];
        if (t['name:en']) alt.en = t['name:en'];
        const district = t.place === 'suburb';
        const area = { name, lat, lon, key, district, ...(t.noise ? { noise: +t.noise } : {}), ...(t.coast ? { coast: 1 } : {}), ...(t.slope ? { slope: +t.slope - 1 } : {}), ...alt };
        if (t.place === 'borough') boroughs.push(area);
        else if (!dup) areas.push(area);
        else {
          if (!district) dup.district = false;
          if (key.length < dup.key.length) Object.assign(dup, { name, key }); // kürzerer Name gewinnt
        }
        // kein continue: ein Viertel mit Ort-Tag (tourism=attraction) zählt auch als Ort
      }
      if (t.amenity === 'fast_food') { fast += FAST_FOOD_WEIGHT; if (fast < 1) continue; fast -= 1; }
      for (const cat of categoriesOf(t)) raw.push({ lat, lon, cat, name: t.name, tags: t });
      for (const [k, v] of EXTRA_TAGS) if (t[k] === v) extras.push({ lat, lon, kind: v, name: t.name, ...(t.stars ? { stars: t.stars } : {}), ...(k === 'aeroway' || v === 'place_of_worship' ? { tags: t } : {}) });
    }
    // R6-282: ältere Daten haben einzelne Bäcker oder Supermärkte nur zufällig (über andere Spalten), Apotheken werden auch ohne
    // „Alltag“ abgefragt (zur Anzeige). Erst Supermärkte in nennenswerter Zahl zeigen, dass die Kategorie erhoben wurde.
    const count = v => raw.reduce((n, p) => n + (p.cat === 'daily' && (p.tags.amenity === v || p.tags.shop === v) ? 1 : 0), 0);
    const pharmacies = count('pharmacy'), asked = pharmacies > 0 && count('supermarket') >= pharmacies / 10;
    if (areas.length < FEW_AREAS) for (const b of boroughs) if (!areas.some(a => sameAreaKey(a.key, b.key) && distM(a, b) < RADIUS.match)) areas.push(b);
    return { areas: filterAreas(dropEmptyDistricts(addAdminAreas(areas, admins), raw), center).map(({ key, district, ...a }) => a), raw: asked ? raw : raw.filter(p => p.cat !== 'daily'), extras };
  }

  // Umkreis automatisch (Stadtseiten): derselbe Standard wie in der App (800 m). Früher 1200 m ab 60 ÖPNV-Orten, das traf wegen der
  // großen Suchfläche auf alle Städte zu und wich von der App ab.
  const autoRadius = () => RADIUS.area;

  // Erster Nominatim-Treffer → Zentrum, begrenzte Bbox [s, w, n, e], Kurzname
  function geoFromNominatim(hit) {
    const lat = +(hit && hit.lat), lon = +(hit && hit.lon);
    if (!hit || !Number.isFinite(lat) || !Number.isFinite(lon)) return null;
    const bb = Array.isArray(hit.boundingbox) ? hit.boundingbox.map(Number) : [];
    // Ohne (brauchbare) Bounding-Box: Fläche um das Zentrum
    let [s, n, w, e] = bb.length === 4 && bb.every(Number.isFinite) ? bb : [lat, lat, lon, lon];
    const h = BBOX_HALF, hl = h / Math.cos(lat * Math.PI / 180);
    s = Math.max(s, lat - h); n = Math.min(n, lat + h);
    w = Math.max(w, lon - hl); e = Math.min(e, lon + hl);
    // Winzige Treffer (ein Viertel statt einer Stadt) auf mindestens ca. 9 × 9 km aufweiten, sonst finden wir keine Nachbarviertel
    const m = MIN_HALF, ml = m / Math.cos(lat * Math.PI / 180);
    const widened = n - s < 2 * m - 1e-9 || e - w < 2 * ml - 1e-9;
    s = Math.min(s, lat - m); n = Math.max(n, lat + m); w = Math.min(w, lon - ml); e = Math.max(e, lon + ml);
    const parts = cleanText(hit.display_name || hit.name || '').split(',').map(x => x.trim());
    const name = parts[0];
    return { lat, lon, bbox: [s, w, n, e], name, widened, wide: widened ? (parts[1] || name) : '' };
  }

  // Nominatim-Treffer → eindeutige, ähnlich wichtige Orte (Paris, Frankreich vs. Paris, Texas). Mehr als einer = nachfragen.
  function placeChoices(results, max = 4, accept) {
    if (!Array.isArray(results)) return [];
    const ok = results.filter(r => r && r.boundingbox && r.display_name && Number.isFinite(+r.lat) && Number.isFinite(+r.lon));
    const top = Math.max(0, ...ok.map(r => +r.importance || 0));
    const seen = new Set(), out = [];
    for (const r of ok) {
      if (top && (+r.importance || 0) < top * 0.5) continue; // Schwelle vor accept: sonst rückt ein unwichtiger Namensvetter an die Stelle des Aussortierten
      if (accept && !accept(r)) continue;
      const key = r.display_name.split(',').map(x => x.trim()).filter((_, i, arr) => i === 0 || i >= arr.length - 2).join('|').toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key); out.push({ ...r, display_name: cleanText(r.display_name) }); // R6-301
      if (out.length >= max) break;
    }
    return out;
  }

  // Alte Schlüssel („Name@Breite“) auf die der aktuellen Viertel abbilden: gleicher Name und höchstens 600 m Abstand. Unbekannte bleiben unverändert.
  function remapKeys(keys, areas, keyOf) {
    const by = new Map();
    for (const a of areas) (by.get(a.name) || by.set(a.name, []).get(a.name)).push(a);
    return (keys || []).map(k => {
      const i = String(k).lastIndexOf('@'), name = String(k).slice(0, i), lat = parseFloat(String(k).slice(i + 1));
      const c = (by.get(name) || []).filter(a => Math.abs(a.lat - lat) < 0.0054).sort((x, y) => Math.abs(x.lat - lat) - Math.abs(y.lat - lat))[0];
      return c ? keyOf(c) : k;
    });
  }
  // @web-only-end
  // Reise vorbei: der Abreisetag (checkout, JJJJ-MM-TT, Ortszeit) liegt vor heute. Ohne Abreisedatum läuft sie nicht ab.
  function tripOver(trip, now = new Date()) {
    const two = n => String(n).padStart(2, '0');
    return /^\d{4}-\d{2}-\d{2}$/.test(trip?.checkout || '') && trip.checkout < `${now.getFullYear()}-${two(now.getMonth() + 1)}-${two(now.getDate())}`;
  }
  const api = {
    RADIUS, VISIT_WINDOW_MS, APP_URL, AIRBNB_DOMAINS, distM, norm, tripOver,
  };
  // @web-only-start
  Object.assign(api, {
    opensLate, isGreen, isBeachTags, isPrivateGarden, isNotableWorship, EXTRA_TAGS, CATEGORIES, PRESETS, QUIET_W: WEIGHTS.quiet, PRICE_INDEX, BBOX_HALF, STAYMATCH_ORIGINS, OVERPASS_SERVERS, OSM_KEYS, PLACE_TYPES, FIELDS, OPTIONAL_FIELDS, FILE_VERSION, COORD_SCALE, fileRows, fileTags, rowCount, placeChoices, remapKeys,
    normCity, filterAreas, MAX_AREA_DIST, FAST_FOOD_WEIGHT, overpassQuery, nominatimUrl, geoFromNominatim,
    parseOverpassCsv, unquoteCsv, cleanText, rowsToTags, isArea, splitRows, autoRadius,
  });
  // @web-only-end
  root.StayMatchCore = api;
  if (typeof module === 'object' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
