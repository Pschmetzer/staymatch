// Englische Texte zu app-reise.js: Schlüssel = deutscher Text aus t('…')
(function (root) {
  const I = root.StayMatchI18n || require('./i18n.js');
  const en = {
    'Rund um die Reise': 'Around your trip',
    '🧳 Ihr seid gerade in {city}. Gute Reise!': '🧳 You are in {city} right now. Enjoy!',
    '⏳ Morgen geht es nach {city}.': '⏳ Tomorrow you leave for {city}.',
    '⏳ Noch {n} Tage bis {city}. Wer euren Teilen-Link öffnet, sieht denselben Countdown.': '⏳ {n} days to go until {city}. Anyone who opens your share link sees the same countdown.',
    'Tickets für Sehenswürdigkeiten': 'Tickets for sights',
    'Reine Suchlinks zu zwei Anbietern, ohne Provision. Oft ist es an der Kasse oder auf der offiziellen Seite günstiger.': 'Plain search links to two providers, no commission. The ticket desk or the official website is often cheaper.',
    'Hier kennt OpenStreetMap keine passenden Sehenswürdigkeiten mit Wikidata-Eintrag.': 'OpenStreetMap has no suitable sights with a Wikidata entry here.',
    'Ausgehend von': 'Starting from',
    'Ankerpunkt': 'Anchor point',
    'Ort ohne Namen': 'Unnamed place',
    '{n} m': '{n} m',
    '{n} km': '{n} km',
    'Regenplan: Orte mit Dach': 'Rain plan: places with a roof',
    'Museen und Galerien': 'Museums and galleries',
    'Kino, Theater, Kulturhäuser': 'Cinemas, theatres, arts centres',
    'Einkaufszentren': 'Shopping centres',
    'Cafés zum Aussitzen': 'Cafés to sit it out',
    'Falls es regnet: Ziele höchstens 2 km von {name}. StayMatch ruft keine Wettervorhersage ab.': 'If it rains: places at most 2 km from {name}. StayMatch does not fetch a weather forecast.',
    'Im Umkreis von 2 km kennt OpenStreetMap keine passenden Orte.': 'OpenStreetMap knows no suitable places within 2 km.',
    'Sonnenuntergang und Spots': 'Sunset and spots',
    'Am {day} geht die Sonne um {time} unter. Schönes Licht ab etwa {golden}.': 'On {day} the sun sets at {time}. Nice light from about {golden}.',
    'Uhrzeit in der Zeitzone deines Geräts.': 'Time shown in your device’s time zone.',
    'Aussichtspunkte und Strände im Umkreis von 4 km. Ob man dort nach Westen schaut, weiß StayMatch nicht.': 'Viewpoints and beaches within 4 km. StayMatch does not know whether you look west there.',
    'Aussichtspunkte und Fotospots': 'Viewpoints and photo spots',
    'Aussichtspunkte': 'Viewpoints',
    'Kunst im Freien': 'Outdoor art',
    'Im Umkreis von 4 km kennt OpenStreetMap keine Aussichtspunkte oder Kunstwerke.': 'OpenStreetMap knows no viewpoints or artworks within 4 km.',
    'Wird aus OpenStreetMap geladen …': 'Loading from OpenStreetMap …',
    'Laden hat nicht geklappt. Bitte später nochmal versuchen.': 'Loading failed. Please try again later.',
    'Strände': 'Beaches',
    'Strände suchen': 'Find beaches',
    'Benannte Strände bis 30 km, nach Entfernung. Fragt einen Overpass-Server von OpenStreetMap.': 'Named beaches within 30 km, by distance. Queries an OpenStreetMap Overpass server.',
    'Wasserqualität: Karte der EU-Badegewässer': 'Water quality: EU bathing water map',
    'Keinen Strand im Umkreis von 30 km gefunden.': 'No beach found within 30 km.',
  };
  I.add('en', en);
  if (typeof module !== 'undefined' && module.exports) module.exports = { keys: Object.keys(en) };
})(typeof window !== 'undefined' ? window : globalThis);
