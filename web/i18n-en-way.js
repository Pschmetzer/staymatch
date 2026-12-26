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
    'Heimweg: beleuchtet und belebt': 'Way home: lit and lively',
    'Keine Haltestelle bis 1,5 km gefunden. Trag oben einen Ankerpunkt ein.': 'No stop found within 1.5 km. Enter an anchor point above.',
    'Haltestelle': 'Stop',
    'Von wo nach Hause? Ziel ist die Mitte des Viertels.': 'Coming home from where? The destination is the centre of the area.',
    'Weg berechnen': 'Calculate route',
    'Kein durchgehender Fußweg in den Kartendaten gefunden.': 'No continuous walking route found in the map data.',
    '{m} m, etwa {min} Minuten zu Fuß.': '{m} m, about {min} minutes on foot.',
    'Beleuchtet: {lit} %, unbeleuchtet: {unlit} %, ohne Angabe: {unknown} %. Lokale oder Läden am Weg: {busy} %.': 'Lit: {lit}%, unlit: {unlit}%, not stated: {unknown}%. Venues or shops along the way: {busy}%.',
    'Keine Sicherheitsgarantie: Die Karte kennt weder Baustellen noch Kriminalität, und „belebt“ heißt nur, dass dort Lokale oder Läden eingetragen sind.': 'No safety guarantee: the map knows nothing about roadworks or crime, and “lively” only means that venues or shops are mapped there.',
  };
  I.add('en', en);
  if (typeof module !== 'undefined' && module.exports) module.exports = { keys: Object.keys(en) };
})(typeof window !== 'undefined' ? window : globalThis);
