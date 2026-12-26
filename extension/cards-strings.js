// StayMatch – Texte für Moodboard und Steckbrief (cards.html) und den Verweis im Popup.
(function (root) {
  const I18n = root.StayMatchI18n || (typeof require === 'function' ? require('./i18n.js') : null);
  I18n.add('de', {
    'cards.open': 'Moodboard und Steckbriefe',
    'cards.title': 'StayMatch: Moodboard und Steckbriefe',
    'cards.head': 'Moodboard und Steckbriefe',
    'cards.empty': 'Noch nichts gemerkt. Gib Unterkünften auf Airbnb ein 👍, dann erscheinen sie hier.',
    'cards.mood.head': 'Moodboard',
    'cards.mood.intro': 'Die Bilder eurer 👍-Unterkünfte als eine Datei zum Weitergeben. Beim Öffnen lädt der Browser die Bilder von Airbnb.',
    'cards.mood.btn': 'Moodboard speichern',
    'cards.mood.share': 'Moodboard teilen',
    'cards.mood.none': 'Keine 👍-Unterkunft mit Bild.',
    'cards.mood.title': 'Unser Moodboard',
    'cards.mood.saved': 'Datei gespeichert.',
    'cards.mood.foot': 'Erstellt mit StayMatch. Die Bilder gehören den Gastgebern und werden von Airbnb geladen.',
    'cards.stay': 'Unterkunft',
  });
  I18n.add('en', {
    'cards.open': 'Moodboard and profile cards',
    'cards.title': 'StayMatch: moodboard and profile cards',
    'cards.head': 'Moodboard and profile cards',
    'cards.empty': 'Nothing saved yet. Give places on Airbnb a 👍 and they show up here.',
    'cards.mood.head': 'Moodboard',
    'cards.mood.intro': 'The pictures of your 👍 places in one file to pass on. When it is opened, the browser loads the pictures from Airbnb.',
    'cards.mood.btn': 'Save moodboard',
    'cards.mood.share': 'Share moodboard',
    'cards.mood.none': 'No 👍 place with a picture.',
    'cards.mood.title': 'Our moodboard',
    'cards.mood.saved': 'File saved.',
    'cards.mood.foot': 'Made with StayMatch. The pictures belong to the hosts and are loaded from Airbnb.',
    'cards.stay': 'Place',
  });
})(typeof window !== 'undefined' ? window : globalThis);
