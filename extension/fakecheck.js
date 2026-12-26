// StayMatch – Nr. 201: zwei Auffälligkeiten in den gelesenen Bewertungen. Grobe Heuristik, KEIN Beweis. Reine Funktion.
// 1) Häufung: viele 5-Sterne-Bewertungen aus demselben Monat. Nur wenn fast alle Bewertungen geladen sind, sonst
//    hätte jede gut gebuchte Unterkunft (Airbnb zeigt zuerst neue) scheinbar eine Häufung.
// 2) Kurze Allerweltstexte („Alles super“, „Great stay“). Datum und Sterne im Bewertungstext sind ungeprüft live:
//    passt das Format nicht, erscheint der Hinweis einfach nicht.
(function (root) {
  // Monatsnamen als Muster (Erkennung von Seitentexten, keine Oberfläche), Reihenfolge = Januar bis Dezember
  const MONTHS = [/januar|january|jänner/, /februar|february/, /märz|march/, /april/, /mai|may/, /juni|june/, /juli|july/, /august/, /september/, /oktober|october/, /november/, /dezember|december/];
  const MONTH_RE = new RegExp(`(?:^|[\\s·,])(${MONTHS.map(r => r.source).join('|')})\\s+(20\\d\\d)(?!\\d)`, 'i');
  const monthIndex = name => MONTHS.findIndex(r => new RegExp(`^(?:${r.source})$`, 'i').test(name));
  const AGO_RE = /(?:vor\s+(\d+|einem|einer)\s+(tag|woche|monat)[en]*|(\d+|a|one)\s+(day|week|month)s?\s+ago)/i;
  const DAYS = { tag: 1, day: 1, woche: 7, week: 7, monat: 30, month: 30 };

  // „2026-05“ oder null; gesucht nur im Kopf der Bewertung (die ersten Zeilen), damit Sätze im Text nicht zählen
  function monthOf(review, now) {
    const head = String(review).split('\n').filter(x => x.trim()).slice(0, 4).join('\n');
    const key = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
    const m = head.match(MONTH_RE);
    if (m) return `${m[2]}-${String(monthIndex(m[1]) + 1).padStart(2, '0')}`;
    const a = head.match(AGO_RE);
    if (!a) return null;
    const n = +(a[1] || a[3]) || 1;
    return key(new Date(now - n * DAYS[(a[2] || a[4]).toLowerCase()] * 864e5));
  }
  const fiveStars = r => /(?:^|[^\d.,])5\s*(?:sterne|stars|★)|★{5}/i.test(String(r));

  const GENERIC = /^(?:alles|super|top|toll(?:e|es)?|gut(?:e|er)?|sehr|schön(?:e|es)?|perfekt|wunderbar|prima|klasse|gerne|wieder|danke|war|unterkunft|wohnung|aufenthalt|lage|gastgeber|nett|empfehlenswert|und|ein|eine|great|good|nice|very|amazing|perfect|excellent|lovely|awesome|wonderful|stay|place|host|location|apartment|thanks|thank|you|all|was|everything|would|again|recommend(?:ed)?|a|the|and)$/;
  // Text der Bewertung: die längste Zeile (Name, Ort, Datum und Sterne sind kurz)
  const body = r => String(r).split('\n').map(x => x.trim()).filter(x => x && !MONTH_RE.test(x) && !AGO_RE.test(x) && !/\d\s*(?:sterne|stars)|★/i.test(x)).sort((a, b) => b.length - a.length)[0] || '';
  function isGeneric(review) {
    const text = body(review).toLowerCase(), words = text.match(/\p{L}+/gu) || [];
    return text.length <= 60 && words.length > 0 && words.every(w => GENERIC.test(w));
  }

  // texts: gelesene Bewertungen; total: Anzahl laut Seite. Ergebnis: { burst: {k, of} | null, generic: {k, of} | null }
  function check(texts, total, now = Date.now()) {
    const list = (texts || []).filter(Boolean);
    let burst = null, generic = null;
    if (list.length >= 6 && total > 0 && total <= list.length * 1.25) {
      const dated = list.map(r => ({ month: monthOf(r, now), five: fiveStars(r) })).filter(x => x.month);
      const per = {};
      for (const x of dated) if (x.five) per[x.month] = (per[x.month] || 0) + 1;
      const k = Math.max(0, ...Object.values(per));
      if (dated.length >= 6 && k >= 5 && k / dated.length >= 0.6) burst = { k, of: dated.length };
    }
    const k = list.filter(isGeneric).length;
    if (list.length >= 6 && k / list.length >= 0.6) generic = { k, of: list.length };
    return { burst, generic };
  }

  root.StayMatchFake = { check, monthOf, fiveStars, isGeneric };
  if (typeof module === 'object' && module.exports) module.exports = root.StayMatchFake;
})(typeof window !== 'undefined' ? window : globalThis);
