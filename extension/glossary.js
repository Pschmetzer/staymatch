// GENERIERT aus shared/glossary.js – nicht bearbeiten! Änderungen in shared/glossary.js, dann: node scripts/sync-core.mjs | StayMatch – Glossar: kurze Erklärungen für Begriffe, die im Panel stehen (R7-701). Deutsch und Englisch.
// NUR HIER bearbeiten, danach `node scripts/sync-core.mjs`.
(function (root) {
  const TERMS = {
    bayes: {
      de: ['Bayes-Sterne', 'Wenige Bewertungen werden Richtung Mittelwert der Seite gezogen, als kämen 20 mittlere Noten dazu. So zählt 5,0 bei 3 Bewertungen weniger als 4,9 bei 300.'],
      en: ['Bayesian stars', 'Ratings with few reviews are pulled towards the page average, as if 20 average ratings were added. So 5.0 from 3 reviews counts for less than 4.9 from 300.'],
    },
    favorite: {
      de: ['Gäste-Favorit', 'Plakette von Airbnb für besonders gut bewertete Unterkünfte. StayMatch liest nur, ob sie auf der Karte steht.'],
      en: ['Guest favourite', 'A badge Airbnb gives to especially well-rated places. StayMatch only reads whether the card shows it.'],
    },
    proHost: {
      de: ['Gewerblicher Gastgeber', 'Airbnb kennzeichnet den Anbieter als Unternehmen oder Profi, nicht als Privatperson. Die Verbraucherrechte gelten dann anders als bei Privaten.'],
      en: ['Professional host', 'Airbnb marks the host as a business or professional rather than a private person. Consumer rights differ from booking with a private host.'],
    },
    fairness: {
      de: ['Fairness-Wertung', 'Im Viertel-Finder zählt bei Gruppen die am wenigsten zufriedene Person (ab 10 die zwei) stärker als der Schnitt, standardmäßig zu 60 %. So gewinnt nicht einfach die Mehrheit.'],
      en: ['Fairness score', 'In the neighbourhood finder, the least satisfied person in a group (two from 10 people) counts for more than the average, 60% by default. The majority does not simply win.'],
    },
  };
  // { term, text } in der Sprache ('de' oder 'en'), null für unbekannte Schlüssel
  function entry(key, lang) {
    if (!Object.prototype.hasOwnProperty.call(TERMS, key)) return null;
    const [term, text] = TERMS[key][lang === 'en' ? 'en' : 'de'];
    return { term, text };
  }
  const api = { keys: Object.keys(TERMS), entry, tip: (key, lang) => { const e = entry(key, lang); return e ? `${e.term}: ${e.text}` : ''; } };
  root.StayMatchGlossary = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
