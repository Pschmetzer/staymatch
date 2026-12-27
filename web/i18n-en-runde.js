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
