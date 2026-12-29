// Englische Texte zu app-runde.js und app-anlass.js: Schlüssel = deutscher Text aus t('…')
(function (root) {
  const I = root.StayMatchI18n || require('./i18n.js');
  const en = {
    '🤝 Gruppenrunde': '🤝 Group round',
    '🃏 Joker: jede Person streicht genau ein Viertel': '🃏 Joker: each person strikes exactly one area',
    'Ab zwei Personen und mit Ergebnissen.': 'With two or more people and results.',
    '{name} streicht {area} mit dem Joker. Das geht nur einmal. Streichen?': '{name} strikes {area} with their joker. This works only once. Strike it?',
    '{name}: Joker gespielt, {area} ist gestrichen.': '{name}: joker played, {area} is struck.',
    '{name}: Joker verbraucht.': '{name}: joker used up.',
    'Viertel für den Joker von {name}': 'Area for {name}’s joker',
    'Streichen': 'Strike',
  };
  I.add('en', en);
  if (typeof module !== 'undefined' && module.exports) module.exports = { keys: Object.keys(en) };
})(typeof window !== 'undefined' ? window : globalThis);
// Frist (IDEEN 792)
(function (root) {
  const I = root.StayMatchI18n || require('./i18n.js');
  const en = {
    '⏰ Frist für die Gruppe': '⏰ Deadline for the group',
    'Bitte eintragen bis': 'Please sign up by',
    'Die Frist steht im Teilen-Link. Wer ihn öffnet, sieht den Countdown.': 'The deadline is part of the share link. Anyone who opens it sees the countdown.',
    '⏰ Die Frist ist am {day} abgelaufen.': '⏰ The deadline passed on {day}.',
    '⏰ Bitte heute noch eintragen ({day}).': '⏰ Please sign up today ({day}).',
    '⏰ Bitte bis {day} eintragen: noch 1 Tag.': '⏰ Please sign up by {day}: 1 day left.',
    '⏰ Bitte bis {day} eintragen: noch {n} Tage.': '⏰ Please sign up by {day}: {n} days left.',
  };
  I.add('en', en);
  if (typeof module !== 'undefined' && module.exports) (module.exports.keys ||= []).push(...Object.keys(en));
})(typeof window !== 'undefined' ? window : globalThis);
// „Wer passt wohin?“ (IDEEN 805)
(function (root) {
  const I = root.StayMatchI18n || require('./i18n.js');
  const en = {
    'Person {n}': 'Person {n}',
    'Bild nicht möglich in diesem Browser.': 'This browser cannot create the image.',
    'Bild gespeichert. Schick es in den Gruppenchat.': 'Image saved. Send it to the group chat.',
    'Wer passt wohin?': 'Who fits where?',
    '{n}/100': '{n}/100',
    'StayMatch · Daten © OpenStreetMap-Mitwirkende': 'StayMatch · Data © OpenStreetMap contributors',
    'Bild teilen': 'Share image',
    '🗺️ Wer passt wohin?': '🗺️ Who fits where?',
    '{name}: {area} ({n}/100)': '{name}: {area} ({n}/100)',
  };
  I.add('en', en);
  if (typeof module !== 'undefined' && module.exports) (module.exports.keys ||= []).push(...Object.keys(en));
})(typeof window !== 'undefined' ? window : globalThis);
// Gruppen-Playlist (IDEEN 806)
(function (root) {
  const I = root.StayMatchI18n || require('./i18n.js');
  const en = {
    'Party': 'Party', 'Entspannt': 'Relaxed', 'Genuss': 'Food', 'Entdecken': 'Exploring', 'Kultur': 'Culture', 'Bummeln': 'Strolling',
    'Playlists auf Spotify suchen ↗': 'Find playlists on Spotify ↗',
    'Viertel': 'Area',
    'Erst nach der Suche.': 'Available after a search.',
    '🎵 Gruppen-Playlist': '🎵 Group playlist',
    'Stimmung: {mood}': 'Mood: {mood}',
  };
  I.add('en', en);
  if (typeof module !== 'undefined' && module.exports) (module.exports.keys ||= []).push(...Object.keys(en));
})(typeof window !== 'undefined' ? window : globalThis);
// Sticker (IDEEN 808)
(function (root) {
  const I = root.StayMatchI18n || require('./i18n.js');
  const en = {
    'StayMatch-Sticker': 'StayMatch stickers',
    '🩷 Sticker für den Gruppenchat': '🩷 Stickers for the group chat',
    'PNG-Bilder mit den Typ-Figuren. In WhatsApp, Signal oder Telegram als Sticker hinzufügen.': 'PNG images of the type characters. Add them as stickers in WhatsApp, Signal or Telegram.',
    'Sticker unserer Gruppe': 'Stickers of our group',
    'Alle Typen': 'All types',
  };
  I.add('en', en);
  if (typeof module !== 'undefined' && module.exports) (module.exports.keys ||= []).push(...Object.keys(en));
})(typeof window !== 'undefined' ? window : globalThis);
// Reiseart und Erasmus (IDEEN 809)
(function (root) {
  const I = root.StayMatchI18n || require('./i18n.js');
  const en = {
    'keine besondere': 'nothing special',
    '🧳 Besondere Gruppenreise': '🧳 Special group trip',
    'Reiseart': 'Kind of trip',
    'Gewichte für „{name}“ übernommen.': 'Weights for “{name}” applied.',
    'Passende Gewichte für alle übernehmen': 'Apply matching weights to everyone',
    '{n} Personen: {units} Unterkünfte mit je bis zu {adults} Personen.': '{n} people: {units} places with up to {adults} people each.',
    'Unterkünfte für {adults} in {area} ↗': 'Places for {adults} in {area} ↗',
    'Teilnehmende': 'Participants',
    'je Unterkunft': 'per place',
    'Die Links stehen nach der Suche bereit. Mehrere Unterkünfte nah beieinander bucht ihr am besten nacheinander.': 'The links appear after a search. Book several places close to each other one right after the other.',
    'Erasmus und Studienreise': 'Erasmus and study trips',
    'Für ESN-Sektionen und Studierendengruppen: günstig, gut angebunden, abends etwas los.': 'For ESN sections and student groups: affordable, well connected, something going on at night.',
    'Budget pro Person rechnen': 'Calculate the budget per person',
    'Erasmus Student Network (ESN): Sektion vor Ort finden ↗': 'Erasmus Student Network (ESN): find the local section ↗',
  };
  I.add('en', en);
  if (typeof module !== 'undefined' && module.exports) (module.exports.keys ||= []).push(...Object.keys(en));
})(typeof window !== 'undefined' ? window : globalThis);
// Ort statt Viertel und Hochzeit (IDEEN 810)
(function (root) {
  const I = root.StayMatchI18n || require('./i18n.js');
  const en = {
    'Suche den Ort …': 'Looking up the place …',
    'Gefunden: {name}': 'Found: {name}',
    'Ort nicht gefunden. Versuch es mit Straße und Stadt.': 'Place not found. Try the street and town.',
    'Die Ortssuche ist gerade nicht erreichbar. Bitte gleich nochmal versuchen.': 'The place search is unavailable right now. Please try again shortly.',
    'Ort suchen': 'Find place',
    'Hochzeit: Unterkünfte für Gäste': 'Wedding: places for guests',
    'Kein Viertel nötig: die Suche liegt direkt rund um die Location.': 'No area needed: the search sits right around the venue.',
    'bis {km} km': 'up to {km} km',
    '✅ Kopiert': '✅ Copied',
    'Link für die Einladung kopieren': 'Copy link for the invitation',
    'Unterkünfte rund um {name} bei Airbnb ↗': 'Places around {name} on Airbnb ↗',
    'Umkreis': 'Radius',
    'Gäste je Buchung': 'Guests per booking',
    'Location der Feier': 'Venue of the celebration',
    'Reisedaten und Währung kommen aus dem Formular oben.': 'Dates and currency come from the form above.',
  };
  I.add('en', en);
  if (typeof module !== 'undefined' && module.exports) (module.exports.keys ||= []).push(...Object.keys(en));
})(typeof window !== 'undefined' ? window : globalThis);
// Anbindung ans Gelände und Festival (IDEEN 811)
(function (root) {
  const I = root.StayMatchI18n || require('./i18n.js');
  const en = {
    'Erst oben die Stadt suchen, dann nochmal auf „Ort suchen“.': 'Search the city above first, then press “Find place” again.',
    'Suche Linien am Gelände …': 'Looking up lines at the venue …',
    '{km} km Luftlinie': '{km} km as the crow flies',
    'direkt mit {lines}': 'direct by {lines}',
    'keine direkte Linie gefunden': 'no direct line found',
    '{n} Kneipen und Bars': '{n} pubs and bars',
    'Airbnb ↗': 'Airbnb ↗',
    'Die Linien ließen sich nicht laden. Sortiert nur nach Entfernung.': 'The lines could not be loaded. Sorted by distance only.',
    'Der Ort liegt weit weg von den Vierteln. Stimmt die Stadt?': 'The place is far from the areas. Is the city right?',
    'Linien und Haltestellen aus OpenStreetMap. Fahrzeiten, Nachtverkehr und Sonderzüge vorher beim Verkehrsbetrieb prüfen.': 'Lines and stops from OpenStreetMap. Check journey times, night services and special trains with the operator.',
    'Festival': 'Festival',
    'Welche Viertel kommen gut ans Gelände? Zuerst die Stadt suchen, dann das Gelände eintragen.': 'Which areas get to the grounds easily? Search the city first, then enter the grounds.',
    'Festivalgelände': 'Festival grounds',
  };
  I.add('en', en);
  if (typeof module !== 'undefined' && module.exports) (module.exports.keys ||= []).push(...Object.keys(en));
})(typeof window !== 'undefined' ? window : globalThis);
// Auswärtsfahrt (IDEEN 812)
(function (root) {
  const I = root.StayMatchI18n || require('./i18n.js');
  const en = {
    'Auswärtsfahrt zum Spiel': 'Away match trip',
    'Viertel mit Linie zum Stadion und vielen Kneipen. Zuerst die Stadt suchen, dann das Stadion eintragen.': 'Areas with a line to the stadium and plenty of pubs. Search the city first, then enter the stadium.',
    'Stadion': 'Stadium',
  };
  I.add('en', en);
  if (typeof module !== 'undefined' && module.exports) (module.exports.keys ||= []).push(...Object.keys(en));
})(typeof window !== 'undefined' ? window : globalThis);
// Abschlussfahrt und Vereinsreise (IDEEN 813)
(function (root) {
  const I = root.StayMatchI18n || require('./i18n.js');
  const en = {
    'Abschlussfahrt und Vereinsreise': 'School leavers’ and club trips',
    'Für Klassen, Jahrgänge und Vereine: ruhige Nächte, gute Bahn, viel zu sehen.': 'For classes, year groups and clubs: quiet nights, good public transport, plenty to see.',
    'Bei Airbnb bucht nur, wer volljährig ist. Plant je Unterkunft eine Aufsichtsperson ein.': 'Only adults can book on Airbnb. Plan one supervising adult per place.',
    'Fragt vor dem Buchen beim Gastgeber, ob Gruppen und die Zahl der Gäste passen. Feiern sind oft verboten.': 'Before booking, ask the host whether groups and the number of guests are fine. Parties are often not allowed.',
    'Für große Gruppen lohnt der Vergleich mit Jugendherbergen und Hostels, die Gruppenpreise anbieten.': 'For large groups, compare youth hostels and hostels that offer group rates.',
  };
  I.add('en', en);
  if (typeof module !== 'undefined' && module.exports) (module.exports.keys ||= []).push(...Object.keys(en));
})(typeof window !== 'undefined' ? window : globalThis);
