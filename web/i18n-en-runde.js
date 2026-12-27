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
