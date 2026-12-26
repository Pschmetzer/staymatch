// Englische Texte: Schlüssel = deutscher Text aus t('…') in app-way.js (Ankunft & Sicherheit)
(function (root) {
  const I = root.StayMatchI18n || require('./i18n.js');
  const en = {
    'Ankunft & Sicherheit': 'Arrival & safety',
    'Für welches Viertel?': 'For which area?',
    'Karte': 'Map',
    'Wird aus OpenStreetMap geladen …': 'Loading from OpenStreetMap …',
    'Laden fehlgeschlagen. Bitte nochmal versuchen.': 'Loading failed. Please try again.',
    '{m} m': '{m} m',
    'Notaufnahme': 'emergency room',
    'Notruf, Apotheken, Krankenhaus': 'Emergency numbers, pharmacies, hospital',
    'Notruf (europaweit)': 'Emergency (Europe-wide)',
    'Polizei': 'Police',
    'Rettung': 'Ambulance',
    'Feuerwehr': 'Fire brigade',
    'Für diese Stadt sind keine weiteren Nummern hinterlegt. 112 gilt in der EU; außerhalb bitte vorher prüfen.': 'No further numbers are stored for this city. 112 works across the EU; outside it, please check beforehand.',
    'Apotheken und Krankenhäuser in der Nähe suchen': 'Find pharmacies and hospitals nearby',
    'Apotheken bis 1,5 km:': 'Pharmacies within 1.5 km:',
    'Keine Apotheke bis 1,5 km eingetragen.': 'No pharmacy mapped within 1.5 km.',
    'Apotheke': 'Pharmacy',
    'Krankenhäuser bis 6 km:': 'Hospitals within 6 km:',
    'Kein Krankenhaus bis 6 km eingetragen.': 'No hospital mapped within 6 km.',
    'Krankenhaus': 'Hospital',
    'Laut OpenStreetMap. Öffnungszeiten und Notdienst bitte vor dem Weg prüfen.': 'According to OpenStreetMap. Check opening hours and emergency service before you go.',
  };
  I.add('en', en);
  if (typeof module !== 'undefined' && module.exports) module.exports = { keys: Object.keys(en) };
})(typeof window !== 'undefined' ? window : globalThis);
