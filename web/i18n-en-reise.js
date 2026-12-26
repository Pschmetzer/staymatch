// Englische Texte zu app-reise.js: Schlüssel = deutscher Text aus t('…')
(function (root) {
  const I = root.StayMatchI18n || require('./i18n.js');
  const en = {
    'Rund um die Reise': 'Around your trip',
    '🧳 Ihr seid gerade in {city}. Gute Reise!': '🧳 You are in {city} right now. Enjoy!',
    '⏳ Morgen geht es nach {city}.': '⏳ Tomorrow you leave for {city}.',
    '⏳ Noch {n} Tage bis {city}. Wer euren Teilen-Link öffnet, sieht denselben Countdown.': '⏳ {n} days to go until {city}. Anyone who opens your share link sees the same countdown.',
  };
  I.add('en', en);
  if (typeof module !== 'undefined' && module.exports) module.exports = { keys: Object.keys(en) };
})(typeof window !== 'undefined' ? window : globalThis);
