// StayMatch – liest Unterkünfte aus der Airbnb-Suchseite, die du geöffnet hast.
// Reine Funktionen ohne chrome.*, damit sie sich direkt in einem Tab testen lassen.
// Alles, was nur auf der echten Airbnb-Seite prüfbar ist, ist mit „ungeprüft live“ markiert.
(function (root) {
  const I18n = root.StayMatchI18n || (typeof require === 'function' ? require('./i18n.js') : null);
  const tx = (k, v) => I18n.t(k, v); // lokal tx statt t: mehrere Funktionen haben eine Variable t
  // R6-105: auch Luxe-Seiten (/luxury/listing/ID). Ungeprüft live.
  const ROOM_RE = /\/(?:rooms\/(?:[a-z]+\/)?|luxury\/listing\/)(\d+)/;
  const ROOM_LINKS = 'a[href*="/rooms/"], a[href*="/luxury/listing/"]';

  // Zahl: "1.234", "1 234", "12,50", "702", indisch "1,23,456" (R7), Schweiz "1’234" / "1'234" (R6-88)
  const AMT = '(?:\\d{1,2}(?:,\\d{2})+,\\d{3}|\\d{1,3}(?:[.,\\u00a0\\u202f\\u2009\\u2019\' ]\\d{3})+|\\d+)(?:[.,]\\d{1,2})?';
  // Währungen; Dollar-Arten zuerst, damit "US$" nicht als "$" zählt. Wortgrenze per Lookahead (\b geht bei "ł" nicht).
  // R9: auch indische/ungarische/türkische/asiatische Zeichen und ISO-Codes („INR 4.500“, „120 Ft“).
 // R7: kein Buchstabe davor („Una casa per lei“ ist keine Währung)
  // R6-87: weitere ISO-4217-Codes als Positivliste (kein beliebiges ABC; „ALL“, „TOP“, „CUP“ fehlen, weil sie Wörter sind)
  const ISO = 'AED|AMD|ARS|AZN|BAM|BDT|BHD|BOB|BWP|CLP|COP|CRC|DOP|DZD|EGP|ETB|FJD|GEL|GHS|GTQ|IDR|ILS|JMD|JOD|KES|KHR|KRW|KWD|KZT|LAK|LBP|LKR|MAD|MDL|MKD|MNT|MUR|MVR|MYR|NAD|NGN|NPR|OMR|PEN|PHP|PKR|PYG|QAR|RSD|SAR|TND|TTD|TWD|TZS|UAH|UGX|UYU|UZS|VND|XAF|XCD|XOF|XPF|ZMW';
  const CUR = '(?<![A-Za-zÀ-ÿ])(?:US\\$|CA\\$|AU\\$|NZ\\$|MX\\$|R\\$|A\\$|C\\$|€|CHF|£|¥|₹|\\$|zł|PLN|Kč|CZK|Ft|HUF|SEK|NOK|DKK|RON|lei|kr|₺|₩|₪|₴|₽|฿|₫|S\\$|HK\\$|NT\\$|Rs\\.?|Rp|лв\\.?|USD|EUR|GBP|AUD|CAD|NZD|MXN|BRL|INR|TRY|JPY|ZAR|SGD|HKD|CNY|THB|RUB|ISK|BGN|₱|₦|₲|₸|₾|₡|₮|' + ISO + ')(?![A-Za-z])';
  // R6-89: „kr“ sind drei Währungen. Die Domain sagt welche; auf anderen Domains bleibt es „kr“. Ungeprüft live:
  // ob airbnb.se/.no/.dk in fremder Anzeigewährung je „kr“ für eine andere Krone schreibt.
  const KRONE = { se: 'SEK', no: 'NOK', dk: 'DKK' };
  // Ein bloßes „$“ ist auf airbnb.com.au und .ca die Landeswährung, außer direkt dahinter steht ein anderer Code („$150 USD“).
  const DOLLAR = { 'com.au': 'A$', ca: 'CA$' }, DOLLAR_CODE = { USD: '$', AUD: 'A$', CAD: 'CA$', NZD: 'NZ$' };
  const iso = (c, after = '') => {
    const host = String(root.location?.hostname || '');
    if (c === '$') return DOLLAR_CODE[after.match(/^[\s\u00a0]*(?:\d[\d.,\s\u00a0]*)?(USD|AUD|CAD|NZD)\b/)?.[1]] || DOLLAR[host.match(/(?:^|\.)airbnb\.(com\.au|ca)$/)?.[1]] || c;
    return (c === 'kr' && KRONE[host.match(/(?:^|\.)airbnb\.(se|no|dk)$/)?.[1]]) || c;
  };
  const CUR_RE = new RegExp(CUR);
  const AMT_CUR = new RegExp(`(${AMT})\\s*(${CUR})|(${CUR})\\s*(${AMT})`);
  // Wörter, die einen Gesamtpreis (statt Preis pro Nacht) anzeigen. Ungeprüft live: welche Wörter Airbnb je Sprache nutzt.
  const TOTAL_RE = /gesamt|insgesamt|total|totaal|totalt|totale|łącznie|razem|celkem|samlet|i alt|yhteensä|összesen|toplam|σύνολο|συνολικ/i;

  const NIGHT_RE = /pro nacht|per night|par nuit|por noche|por noite|a notte|per nacht|za noc|na noc|natt\b|pr\.? nat\b|per nat\b|\/ ?nat\b|\/ ?yö\b|gecelik|gece başına|ανά βράδυ|ανά νύχτα|\bnight\b|\bnacht\b|\bnuit\b|\bnoche\b|\bnotte\b/i; // R7: auch „$120 night“, „80 € Nacht“

  // „500 € für 5 Nächte“ ist Airbnbs Gesamtpreis ohne das Wort „gesamt“; „pro Nacht“ in derselben Zeile hat Vorrang
  const FOR_NIGHTS_RE = /(?<![\p{L}])(?:für|for|pour|por|per|voor|za)\s+\d+\s+(?:nächte|nacht|nights?|nuits?|noches?|noites?|notti|notte|nachten|noce|nocy)(?![\p{L}])/iu;
  const PER_NIGHT_RE = /pro nacht|per night|par nuit|por noche|por noite|a notte|per nacht|za noc|na noc|\/ ?(?:nacht|night)/i;

  // R5-92: Monatspreis in der Preiszeile (lange Aufenthalte). Ein Monatsrabatt ist kein Monatspreis.
  const MONTH_RE = /pro monat|per month|\/ ?(?:monat|month|mois|mese|mes|mês|maand)(?![\p{L}])|monatlich(?!\p{L}| rabatt)|\bmonthly\b(?! (?:stay )?discount)|par mois|al mese|(?:por|al) mes(?![\p{L}])|por mês|per maand|miesięcznie|za miesiąc/iu;

  function toNumber(s) {
    const m = String(s).match(new RegExp(`^(\\d{1,2}(?:,\\d{2})+,\\d{3}|\\d{1,3}(?:[.,\\u00a0\\u202f\\u2009\\u2019' ]\\d{3})+|\\d+)(?:[.,](\\d{1,2}))?$`));
    if (!m) return null;
    return +(m[1].replace(/[.,    \u2019']/g, '') + (m[2] ? '.' + m[2] : ''));
  }

  function num(s) {
    // Betrag direkt am Währungszeichen: "4 Nächte: 702 €" → 702, "702 € Gesamtpreis, ursprünglich 896 €" → 702.
    // Ohne Währungszeichen: erste Zahl.
    const str = String(s || '');
    const c = str.match(AMT_CUR);
    if (c) return toNumber(c[1] || c[4]);
    const m = str.match(new RegExp(`(${AMT})`));
    return m ? toNumber(m[1]) : null;
  }

  function currency(s) {
    const str = String(s || '');
    const c = str.match(AMT_CUR);
    if (c) return iso(c[2] || c[3], str.slice(c.index + c[0].length));
    const m = str.match(CUR_RE);
    // R7: „lei“, „kr“, „Ft“ sind auch normale Wörter: ohne Betrag nicht als Währung werten
    return m && !/^(?:lei|kr|Ft|Rp|Rs\.?)$/i.test(m[0]) ? m[0] : null;
  }

  const REVIEW_WORD = /(?:Bewertung|review|avis|opini|reseña|recensi|beoordel|ocen|recenz|anmeld|arvost|avalia|αξιολόγ|κριτικ|değerlendir|yorum|omdöm|vurder)/.source;
  function rating(s) {
    // "4,59 (800)" | "4,9 · 12 Bewertungen" | "4.9 (12 reviews)" | "4,92 (1 234)" (NBSP) | "Neu" | undefined
    const str = String(s || '');
    let m = str.match(/(\d)[.,](\d{1,2})\s*\((\d[\d.,    ’']*)(?:\s*[A-Za-zÀ-ÿ]+)?\)/);
    if (!m) m = str.match(new RegExp(`(\\d)[.,](\\d{1,2})\\s*(?:[·•|,–-]\\s*)?(\\d[\\d.,\\u00a0\\u202f\\u2009\\u2019' ]*)\\s*${REVIEW_WORD}`, 'i'));
    return m ? { value: +(m[1] + '.' + m[2]), count: +m[3].replace(/\D/g, '') } : { value: null, count: null };
  }
  // R8: „4,92“ und „(123)“ in zwei Zeilen, oder „★ 4,92 (123)“: Note + Anzahl über aufeinanderfolgende Zeilen suchen
  function ratingFromLines(lines) {
    for (let i = 0; i < lines.length; i++) {
      const a = String(lines[i]).replace(/^[★⭐☆*\s]+/, '');
      if (!/^\d[.,]\d{1,2}(?:\s|$|\(|·|•|[|,–-])/.test(a)) continue;
      for (const c of [a, lines[i + 1] != null ? `${a} ${lines[i + 1]}` : null]) {
        if (!c) continue;
        const r = rating(c);
        if (r.value != null) return r;
      }
    }
    return { value: null, count: null };
  }
  // R5-84: Sterne aus dem aria-label („4,92 von 5 Sternen“), wenn die Textzeile nicht lesbar war
  function ratingFromAria(s) {
    const m = String(s || '').match(/(\d)[.,](\d{1,2})\s*(?:von|out of|sur|de|su|van|z|av|af|\/)\s*5/i);
    return m ? +(m[1] + '.' + m[2]) : null;
  }
  // R6-91: Anzahl aus demselben Satz. Erst die Note samt „von 5“ entfernen, sonst zählte die 5 mit.
  const COUNT_RE = new RegExp(`(?<![\\d.,])(\\d{1,3}(?:[.,\\u00a0\\u202f\\u2009\\u2019' ]\\d{3})+|\\d+)\\s*(?:(?:guest|verified)\\s+)?(?:${REVIEW_WORD}|commentaire|évaluation|comentari|comentário|hodnocen|értékel)`, 'i');
  function countFromAria(s) {
    const m = String(s || '').replace(/\d[.,]\d{1,2}\s*(?:von|out of|sur|de|su|van|z|av|af|\/)\s*5(?:[.,]0)?/i, '|').match(COUNT_RE);
    return m ? +m[1].replace(/\D/g, '') : null;
  }
  // R6-90: ganzer Satz aus einem Label („4,92 von 5, 210 Bewertungen“). Ungeprüft live: Feldname und Wortlaut.
  function ratingFromLabel(s) {
    const value = ratingFromAria(s);
    return { value, count: value == null ? null : countFromAria(s) };
  }
  // R5-85: „Neu“ ist etwas anderes als „nicht gelesen“
  const isNewLabel = s => /^\s*(?:neu|new|nouveau|nuevo|nuovo|nieuw|novo|nowy|ny|uusi|yeni|νέο)\s*$/i.test(String(s || ''));
  // R5-81: „Nicht verfügbar“ ist kein Mehrfachangebot
  const NOT_AVAIL = /nicht verfügbar|not available|unavailable|indisponible|no disponible|non disponibile|niet beschikbaar|indisponível|niedostępn\w*|ikke tilgængelig/gi;
  // R7: nur mit Anzahl davor („3 Wohnungen verfügbar“), nicht „Self check-in available“ oder „Sofort verfügbar“
  // R8: „3 Nächte verfügbar“ / „5 days available“ ist ein Zeitraum, kein Mehrfachangebot
  const TIME_UNIT = /(?<![\p{L}])(?:nächte|nacht|nächten|nights?|noches?|nuits?|notti|notte|nachten|noce|nocy|dagen|tage|tagen|days?|jours?|días|dias|giorni|wochen?|weeks?|semaines?|semanas?)(?![\p{L}])/iu;
  const MULTI_RE = /\d+\s+[\p{L} -]{0,30}?(?:verfügbar|available|disponibles?|beschikbaar|disponibili|disponíve(?:l|is)|dostępn\p{L}*)/giu;
  const isMultiUnit = t => [...String(t || '').replace(NOT_AVAIL, '').matchAll(MULTI_RE)].some(m => !TIME_UNIT.test(m[0]));
  // R5-95: Badge-Art vereinheitlichen, egal in welcher Sprache Airbnb den Text liefert
  const FAV_RE = /Gäste-?Favorit|Guest favou?rite|Coup de c(?:œ|oe)ur|Préféré des voyageurs|Preferito dagli ospiti|Gasten-?favoriet|Favorito (?:dos hóspedes|entre huéspedes)|Ulubione(?: (?:u|wśród) gości)?|Gästfavorit|Gæstefavorit|Gjestefavoritt|Vieraiden suosikki|Oblíbené u hostů|Misafirlerin favorisi|Αγαπημέν[οη] (?:των )?επισκεπτών/i; // R6-96: Wortlaut der weiteren Sprachen ungeprüft live
  const BADGE_FAV = 'Gäste-Favorit'; // interne Kennung (gespeicherte Daten, Vergleiche); angezeigt wird sie über rank.badgeLabel
  // R6-97: Plaketten auf der Karte nur aus Plaketten-Elementen oder als ganzer Abschnitt, nicht aus Titel oder Fließtext
  // („Superhost-Apartment“). Ungeprüft live: ob Airbnbs Plaketten „badge“ in data-testid tragen.
  const FAV_ONLY = new RegExp(`^(?:${FAV_RE.source})$`, 'i');
  const HOST_RE = /superhost|superanfitri/i, HOST_ONLY = /^(?:superhost|superanfitri(?:ón|ona|ão|ã)?|superhôte)$/i;
  function cardBadges(card, lines) {
    const parts = lines.join(' | ').split(/[|·•]/).map(p => p.trim());
    const inBadge = [...(card.querySelectorAll?.('[data-testid*="badge"]') || [])].map(textOf).join('\n'); // IDEEN 353: gemerkt wie der übrige Kartentext
    return [(FAV_RE.test(inBadge) || parts.some(p => FAV_ONLY.test(p))) && BADGE_FAV, (HOST_RE.test(inBadge) || parts.some(p => HOST_ONLY.test(p))) && 'Superhost'].filter(Boolean);
  }
  // R6-7: Qualitäts-Kennzeichen auf der Karte, nur als ganze Zeile (Titel wie „Luxe Loft“ zählen nicht). Ungeprüft live.
  /** @type {[RegExp, string][]} */
  const TIERS = [[/^(?:airbnb )?luxe$/i, 'Luxe'], [/^(?:airbnb )?plus$/i, 'Plus'], [/^(?:seltener fund|rare find)$/i, 'Seltener Fund']];
  const tierBadges = lines => TIERS.filter(([re]) => lines.some(l => re.test(l))).map(([, b]) => b);
  function normBadge(b) {
    const t = b?.loggingContext?.badgeType, txt = b?.text || '';
    if (/GUEST_FAVOU?RITE/i.test(t || '') || FAV_RE.test(txt)) return BADGE_FAV;
    if (/SUPERHOST/i.test(t || '') || /superhost|superanfitri/i.test(txt)) return 'Superhost';
    // R7: fremder Text landet in Pool, Vergleich und Plakette: Steuerzeichen weg, auf 40 Zeichen kürzen
    return String(txt).replace(/[\u0000-\u001f\u007f-\u009f]/g, ' ').trim().slice(0, 40) || null;
  }
  // R5-97: nur echte Bild-Adressen speichern, keine Platzhalter oder Data-URIs
  // R6-98: und nur von Airbnbs Bild-Server (wie isCdnImage im Popup), sonst landet Werbung der Seite im Speicher
  const CDN_HOST = /^https:\/\/(?:[a-z0-9-]+\.)*muscache\.com(?::443)?\//i;
  const safeImage = u => (typeof u === 'string' && CDN_HOST.test(u) && u.length < 500) ? u : null;
  // R6-25: passende Bildbreite anfordern. Nur Airbnbs Bild-Server und nur, wenn die Adresse schon ein „im_w“ trägt (ungeprüft live);
  // alles andere bleibt, wie es ist.
  const CDN_SIZED = /^https:\/\/[a-z0-9-]+\.muscache\.com\/[^#]*[?&]im_w=\d+/i;
  const sizedImage = (u, width) => CDN_SIZED.test(String(u)) ? String(u).replace(/([?&]im_w=)\d+/i, `$1${width}`) : u;
  // R6-21: alle Fotos einer Unterkunft (höchstens MAX_IMAGES, ohne Doppelte); Profilbilder und Symbole zählen nicht
  const MAX_IMAGES = 8;
  const NOT_PHOTO = /\/users?\/|profile_pic|platform-assets|\.svg(?:\?|$)/i;
  const photoList = urls => {
    const byPic = new Map(); // gleiche Datei in anderer Größe (?im_w=…) nur einmal
    for (const u of urls) { const s = safeImage(u); if (s && !NOT_PHOTO.test(s) && !byPic.has(s.split('?')[0])) byPic.set(s.split('?')[0], s); }
    return [...byPic.values()].slice(0, MAX_IMAGES);
  };
  // R5-80: bei Rabatten steht der durchgestrichene Preis vor dem aktuellen („896 € 702 €“): der niedrigere, spätere gilt
  function priceOf(line) {
    const str = String(line || '');
    const all = [...str.matchAll(new RegExp(`(${AMT})\\s*(${CUR})|(${CUR})\\s*(${AMT})`, 'g'))].map(m => ({ v: toNumber(m[1] || m[4]), c: iso(m[2] || m[3], str.slice(m.index + m[0].length)), i: m.index, e: m.index + m[0].length }));
    if (all.length >= 2 && !/urspr|originally|before|avant|antes|prima|oorspr|dawniej|pierwotnie|tidigare/i.test(str)) {
      const [a, b] = all;
      if (a.c === b.c && a.v > b.v && /^[\s ·•|,;/-]*$/.test(str.slice(a.e, b.i))) return { amount: b.v, currency: b.c, discounted: true };
    }
    return { amount: num(str), currency: currency(str), discounted: false };
  }

  // Schlafplätze je Bettart (Doppelbett = 2, Schlafsofa = 1 vorsichtig, Etagenbett = 2).
  // Ungeprüft live: wie Airbnb die Betten in der Karte schreibt.
  const BED_KINDS = [
    { re: /(\d+)\s*(?:Doppelbett(?:en)?|(?:Queen|King)[- ]?size[- ]?Bett(?:en)?|double beds?|queen(?:-size)?(?: beds?)?|king(?:-size)?(?: beds?)?|lits? doubles?|camas? (?:dobles?|matrimoniales?)|letti? matrimoniali?|camas? de casal|dubbelbedden?|łóżk\w* podwójn\w*|dobbeltseng\w*|dubbelsäng\w*)/gi, per: 2 },
    { re: /(\d+)\s*(?:Einzelbett(?:en)?|single beds?|lits? simples?|camas? individuales?|letti? singol[io]|camas? de solteiro|eenpersoonsbedden?|łóżk\w* pojedyncz\w*|enkeltseng\w*|enkelsäng\w*)/gi, per: 1 },
    { re: /(\d+)\s*(?:Schlafsofas?|Sofabett(?:en)?|Bettsofas?|Ausziehsofas?|Schlafcouch(?:es|en)?|(?:Boden|Luft)matratzen?|(?:floor|air) mattress(?:es)?|sofa beds?|couch(?:es)?|canapés?-lits?|sofás? cama)/gi, per: 1 },
    { re: /(\d+)\s*(?:Etagenbett(?:en)?|bunk beds?|lits? superposés?|literas?|letti? a castello)/gi, per: 2 },
  ];
  // R5-87: Kinderbetten zählen weder als Bett noch als Schlafplatz für Erwachsene
  const CRIB_RE = /(\d+)\s*(?:Kinderbett(?:en)?|Babybett(?:en)?|Reisebett(?:en)?|cribs?|baby cots?|cots?|lits? bébé|lits? parapluie|cunas?|culle?)/gi;

  // Bettenzahl ohne Bettart („3 Betten“)
  const BEDS_RE = /(\d+)\s*(?:Betten|Bett|beds?|lits?|camas?|letti|letto|bedden|bed|łóżka|łóżko|łóżek|sängar|säng|senger|senge|seng|vuodetta|vuode|κρεβάτια|κρεβάτι|postele|postelí|postel|lůžka|lůžko|lůžek|yatak)(?![\p{L}])/iu;

  // R6-95: „Studio“ = kein eigenes Schlafzimmer (0, nicht „unbekannt“). Nur ein Abschnitt, der die Art nennt
  // („Studio“, „Studio in Rom“, „Ganzes Studio“), nicht „Fitness-Studio“ oder ein Name wie „Studio Ghibli Loft“.
  const STUDIO_RE = /^(?:(?:ganzes|entire|gesamtes) )?(?:studio(?:[- ](?:apartment|wohnung|flat))?|monolocale|estudio|estúdio)(?:$| (?:in|im|à|en|a|em|w|na)\s)/iu;
  const isStudio = lines => lines.join(' | ').split(/[|·•]/).some(p => STUDIO_RE.test(p.trim()));

  function details(lines) {
    const t = lines.join(' | ').replace(CRIB_RE, '');
    const g = re => { const m = t.match(re); return m ? +m[1] : null; };
    // R5-86: auch „1 gemeinsames Bad“, „1 Privatbad“, „1 shared bath“ und weitere Sprachen
    const bath = t.match(/(\d+(?:[.,]5)?)\s*(?:[\p{L}-]+\s+)?(?:Badezimmer|Bäder|Privatbad|Bad|baths?|bathrooms?|salles? de bains?|salle d'eau|baños?|bagni|bagno|badkamers?|casas? de banho|banheiros?|banhos?|łazien(?:k\p{L}*|ek)|badeværelser?|badrum|badrom|kylpyhuone\p{L}*|μπάνι\p{L}*|koupel(?:n\p{L}*|en)|banyo)(?![\p{L}])/iu);
    let beds = g(BEDS_RE);
    if (beds == null) { // nur typisierte Betten ("2 Doppelbetten")
      let n = 0, any = false;
      for (const k of BED_KINDS) for (const m of t.matchAll(k.re)) { n += +m[1]; any = true; }
      beds = any ? n : null;
    }
    return {
      bedrooms: g(/(\d+)\s*(?:Schlafzimmer|bedrooms?|chambres?|dormitorios?|habitaci(?:ón|ones)|camere|camera da letto|slaapkamers?|quartos?|sypialni\w*|soveværelser?|sovrum|soverom|makuuhuonetta|makuuhuone\w*|υπνοδωμάτι\w*|ložnic\w*|yatak odası)/i) ?? (isStudio(lines) ? 0 : null),
      beds,
      baths: bath ? +bath[1].replace(',', '.') : null,
      // R7: alle Sprachen der Manifest-Domains
      pro: /gewerblich|professional host|hôte professionnel|anfitrión profesional|host professionista|professionele host|anfitri(?:ão|ã) profissional|professionel vært|profesjonell vert|professionell värd|ammattimainen majoittaja|profesjonaln\w* gospodarz|gospodarz profesjonaln\w*|profesionální hostitel|επαγγελματ\w* οικοδεσπ/i.test(t),
    };
  }

  // R6-94: „4 Gäste“ = höchstens so viele Personen. Nur ein Abschnitt, der aus der Angabe allein besteht:
  // „Von 30 Gästen geliebt“ oder „12 guest reviews“ zählen nicht. Ungeprüft live: wie Airbnb die Zeile je Sprache schreibt.
  const GUESTS_RE = /^(?:(?:max\.?|maximal|bis zu|up to|jusqu['’]à|hasta|fino a|até)\s*)?(\d{1,2})\+?\s*(?:gäste|gast|guests?|voyageurs?|huésped(?:es)?|ospit[ei]|hóspedes?|gasten|gości|goście|gäster|gäst|gjester|gjest|gæster|gæst|vierasta|vieras|hosté|hostů|misafir|επισκέπτ\p{L}*)(?:\s*max(?:\.|imum|imal)?)?$/iu;
  function guestsOf(lines) {
    for (const part of lines.join(' | ').split(/[|·•]/)) { const n = +(part.trim().match(GUESTS_RE)?.[1] || 0); if (n > 0) return n; }
    return null;
  }

  // Erweiterte Angaben (eigene Funktion, damit die Form von details() unverändert bleibt)
  // R7 E: Bettarten einzeln (Doppel, Einzel, Sofa, Etage) für Paar-Check und Preis pro echtem Schlafplatz
  const BED_KEYS = ['double', 'single', 'sofa', 'bunk'];
  function detailsExt(lines) {
    const t = lines.join(' | ').replace(CRIB_RE, '');
    let sleeps = 0, typed = false;
    const kinds = {};
    BED_KINDS.forEach((k, i) => { for (const m of t.matchAll(k.re)) { sleeps += k.per * +m[1]; typed = true; kinds[BED_KEYS[i]] = (kinds[BED_KEYS[i]] || 0) + +m[1]; } });
    const g = guestsOf(lines), guests = g ? { maxGuests: g } : {};
    if (!typed) return { sleeps: null, ...guests };
    // R5-87: „2 Betten · 1 Schlafsofa“: das Sofa kommt zu den Betten ohne Bettart hinzu, es ersetzt sie nicht.
    // Ohne bedKinds, weil die Art der 2 Betten unbekannt ist.
    const plain = t.match(BEDS_RE);
    if (plain && Object.keys(kinds).every(k => k === 'sofa')) return { sleeps: +plain[1] + sleeps, ...guests };
    return { sleeps, bedKinds: kinds, ...guests };
  }
  // R7 E: Nacht- UND Gesamtpreis, wenn beide in der Preiszeile stehen („120 € pro Nacht · 480 € gesamt“)
  function bothPrices(line) {
    const b = bookPrice(line);
    return b.night != null && b.total != null && b.total > b.night ? { nightPrice: b.night, allTotal: b.total } : {};
  }
  // R6-108: Sagt die Preiszeile, ob Gebühren und Steuern enthalten sind? „zzgl.“ gewinnt („inkl. Gebühren, zzgl. Steuern“).
  // null = nicht erwähnt. Ungeprüft live: welche Wörter Airbnb je Sprache nutzt.
  const FEES_EXCL = /(?<![\p{L}])(?:zzgl\.?|zuzüglich|exkl\.?|exklusive|excl\.?|excluding|before|plus|hors|sin|escluse?|esclusi)\s*(?:all(?:e[rn]?)?\s+)?(?:steuern|gebühren|taxes|fees|frais|impuestos|cargos|tasse|costi)|(?:steuern|gebühren|taxes|fees|frais)\s+(?:not included|nicht enthalten|non comprises?)/iu;
  const FEES_INCL = /(?<![\p{L}])(?:inkl\.?|inklusive|einschließlich|incl\.?|including|includes|incluye|incluidos?|inclusi)\s*(?:all(?:e[rn]?)?\s+)?(?:steuern|gebühren|taxes|fees|frais|impuestos|cargos|tasse|costi)|(?:steuern|gebühren|taxes|fees|frais)(?:\s+(?:and|et|und|&)\s+(?:taxes|fees|frais|gebühren|steuern))?\s+(?:included|inclus\w*|compris\w*|enthalten)/iu;
  const feesIncluded = text => (FEES_EXCL.test(text) ? false : FEES_INCL.test(text) ? true : null);
  // R8: Zeile mit Nacht- UND Gesamtpreis: die Einheit gilt für den ERSTEN Betrag („120 € pro Nacht · 480 € insgesamt“ → 120 je Nacht,
  // „480 € insgesamt · 120 € pro Nacht“ → 480 gesamt), nicht für die ganze Zeile.
  function priceFields(line, px, fallbackCur) {
    const fee = feesIncluded(String(line || '')), fees = fee == null ? {} : { feesIncluded: fee };
    if (MONTH_RE.test(line)) return { totalPrice: px.amount, currency: px.currency || fallbackCur || null, isTotal: false, priceWord: true, monthly: true, ...fees };
    const both = bothPrices(line);
    const cur = px.currency || fallbackCur || null;
    if (both.allTotal != null) {
      const firstV = [...line.matchAll(new RegExp(AMT_CUR.source, 'g'))].map(m => toNumber(m[1] || m[4])).find(v => v === both.nightPrice || v === both.allTotal);
      const lead = px.discounted ? both.nightPrice : firstV;
      return { totalPrice: px.amount, currency: cur, isTotal: lead === both.allTotal, priceWord: true, ...both, ...fees };
    }
    const total = TOTAL_RE.test(line) || (FOR_NIGHTS_RE.test(line) && !PER_NIGHT_RE.test(line));
    return { totalPrice: px.amount, currency: cur, isTotal: total, priceWord: total || NIGHT_RE.test(line), ...fees };
  }

  // "Ferienwohnung in Gràcia" → "Gràcia"; nimmt die LETZTE Präposition ("Zimmer im Zentrum in Rom" → "Rom")
  // R6-92: auch „in der Nähe von“, „near“, „près de“ sind Präpositionen, sonst bliebe „der Nähe von Rom“ als Ort
  const LOCALITY_RE = /^(.*)(?:^|\s)(in|im|à|en|a|i|em|ad|bei|dans|nel|nella|w|we(?=\s+W[rł])|na|v|ve|am|auf|σε|στο|στη|Nähe(?:\s+(?:von|des|der|zum|zur|zu))?|near|nahe|pr[èe]s\s+(?:de|du|des)|cerca\s+(?:de|del))\s+(.+?)\s*$/i; // R7: w, v, am, auf, σε; R5-88: polnisch „na“, „we Wrocławiu“
  // Nur kleingeschriebene Artikel: „Den Haag“, „La Latina“ und „The Hague“ sind Namen
  const ARTICLE = /^(?:der|dem|den|das|die|the)\s+(?=\S)/;
  // R6-93: nach „bei“ steht oft die Gastgeberin („Zimmer bei Familie Müller“). Als Ort zählt es nur groß geschrieben,
  // ohne Anrede und nicht bei Zimmern (dort ist „bei Anna“ von „bei Bonn“ nicht zu unterscheiden: lieber kein Ort als ein falscher).
  const HOST_WORD = /^(?:(?:der|dem|den|einer?|einem|uns)(?![\p{L}])|(?:Familie|Fam\.|Frau|Herrn?|Oma|Opa|Freunden)(?![\p{L}]))/u;
  const placeAfterBei = (rest, before) => /^\p{Lu}/u.test(rest) && !HOST_WORD.test(rest) && !/zimmer(?![\p{L}])/iu.test(before);
  function localityFromTitle(kind) {
    let text = String(kind || '');
    for (;;) {
      const m = text.match(LOCALITY_RE);
      if (!m) return null;
      // abgelehntes „bei …“ abschneiden und davor weitersuchen („Zimmer in Berlin bei Familie Müller“ → „Berlin“)
      if (m[2].toLowerCase() === 'bei' && !placeAfterBei(m[3], m[1])) { text = m[1]; continue; }
      // R5-88: „Wohnung in Gràcia, Barcelona“ → „Gràcia“ (erster Teil vor dem Komma)
      return m[3].split(',')[0].trim().replace(ARTICLE, '') || null;
    }
  }

  // 1) Daten, die Airbnb beim ersten Laden in die Seite schreibt.
  // Der Zustand ist nach Blättern/Kartenverschieben VERALTET (ungeprüft live); parseSearch nutzt ihn deshalb nur
  // für Felder, die DOM nicht liefert (Koordinaten, Details), und Preise kommen vom DOM.
  // JSON nur neu parsen, wenn sich der textContent ändert.
  const stateCache = { parts: null, results: [], note: 'missing', count: 0 };
  // R5-89: kein fester Pfad; rekursiv nach „staysSearch“ suchen, in allen data-deferred-state-Blöcken
  function findKey(o, key, depth = 0) {
    if (!o || typeof o !== 'object' || depth > 10) return null;
    if (o[key] && typeof o[key] === 'object') return o[key];
    for (const v of Array.isArray(o) ? o : Object.values(o)) { const r = findKey(v, key, depth + 1); if (r) return r; }
    return null;
  }
  function stateEls(doc) {
    const list = [...(doc.querySelectorAll?.('script[id^="data-deferred-state"]') || [])].filter(e => typeof e?.textContent === 'string');
    if (!list.length) { const one = doc.getElementById?.('data-deferred-state-0'); if (one) list.push(one); }
    // R9: Rückfall, wenn Airbnb die Skript-Kennung ändert: andere JSON-Skripte, die „staysSearch“/„searchResults“ nennen
    if (!list.length) {
      const others = [...(doc.querySelectorAll?.('script[type="application/json"]') || [])]
        .filter(e => typeof e?.textContent === 'string' && /staysSearch|searchResults/.test(e.textContent));
      list.push(...others.slice(0, 8));
    }
    return list;
  }
  function stateResults(doc) {
    const els = stateEls(doc);
    if (!els.length) { Object.assign(stateCache, { parts: null, results: [], note: 'missing', count: 0 }); return []; }
    // R8: kein MB-großer Sammelstring: je Skript einzeln vergleichen (gleiche Länge, gleicher Inhalt)
    const parts = els.map(e => e.textContent);
    const prev = stateCache.parts;
    if (prev && prev.length === parts.length && parts.every((p, i) => p.length === prev[i].length && p === prev[i])) return stateCache.results;
    // R7: Befund für diagnose() gleich mitschreiben (dort nicht noch einmal alles parsen)
    let results = [], note = 'invalid', count = 0;
    for (const e of els) {
      try {
        const parsed = JSON.parse(e.textContent);
        const ss = findKey(parsed, 'staysSearch');
        // R9: sonst irgendein „searchResults“-Array (Pfad geändert)
        let r = ss?.results?.searchResults;
        if (!Array.isArray(r)) { const alt = findKey(ss || parsed, 'searchResults'); if (Array.isArray(alt)) r = alt; }
        if (Array.isArray(r)) { note = 'ok'; count = r.length; if (r.length) { results = r; break; } } else if (note !== 'ok') note = 'shape';
      } catch {}
    }
    Object.assign(stateCache, { parts, results, note, count });
    return results;
  }
  // R5-90: Base64URL und fehlendes Padding verkraften
  function decodeId(s) {
    try {
      let b = String(s || '').replace(/-/g, '+').replace(/_/g, '/');
      while (b.length % 4) b += '=';
      return atob(b).split(':')[1] || null;
    } catch { return null; }
  }

  // R7-501: Rabatte, die an die Reisedaten gebunden sind. Ohne badge (Kartenzeile, sonst auch Inseratsname) nur mit Rabatt-Wort.
  // Ungeprüft live: wie Airbnb Plakette und Zeile nennt.
  /** @type {[string, RegExp][]} */
  const DEALS = [['lastMinute', /last[- _]?minute|kurzfristig\w*[- ]rabatt|dernière minute|última hora|ultimo minuto/i], ['earlyBird', /frühbucher|early[- _]?bird|réservation anticipée|reserva anticipada|prenotazione anticipata/i]];
  const DEAL_WORD = /rabatt|angebot|discount|deal|offer|réduction|remise|descuento|oferta|sconto|offerta/i;
  function dealKind(text, { badge = false } = {}) {
    for (const line of String(text || '').split(/[\n·•|]/)) for (const [kind, re] of DEALS)
      if (re.test(line) && (badge || (line.length < 60 && DEAL_WORD.test(line)))) return kind;
    return null;
  }

  /** @returns {Listing[]} */
  function fromState(doc) {
    return stateResults(doc).map(r => {
      const id = decodeId(r.demandStayListing?.id);
      const lines = [...(r.structuredContent?.primaryLine || []), ...(r.structuredContent?.secondaryLine || [])].map(x => x.body).filter(Boolean);
      const pl = r.structuredDisplayPrice?.primaryLine || {};
      const priceLabel = pl.accessibilityLabel || '';
      // R5-80: bei Rabatt gilt discountedPrice, sonst der Betrag aus dem Beschreibungstext
      const disc = pl.discountedPrice ? priceOf(pl.discountedPrice) : null;
      const px = disc && disc.amount != null ? disc : priceOf(priceLabel);
      const coord = r.demandStayListing?.location?.coordinate;
      let rt = rating(r.avgRatingLocalized);
      if (rt.value == null) rt = ratingFromLabel(r.avgRatingA11yLabel); // R6-90: Rückfall
      const deal = dealKind((r.badges || []).map(b => `${b?.text || ''}\n${b?.loggingContext?.badgeType || ''}`).join('\n'), { badge: true }) || dealKind(lines.join('\n'));
      return {
        id, propertyId: r.propertyId || null, ...(deal ? { deal } : {}),
        title: r.nameLocalized?.localizedStringWithTranslationPreference || r.subtitle || r.title || '',
        kind: r.title || '', locality: r.eyebrowLocation || null,
        rating: rt.value, reviewCount: rt.count, isNew: rt.value == null && isNewLabel(r.avgRatingLocalized),
        ...priceFields(priceLabel, px, currency(priceLabel)), discounted: !!(disc && disc.amount != null) || !!px.discounted, // R7: Rabatt mitnehmen
        lat: coord?.latitude ?? null, lon: coord?.longitude ?? null,
        multiUnit: lines.some(isMultiUnit),
        ...details(lines), ...detailsExt(lines),
        badges: [...new Set((r.badges || []).map(normBadge).filter(Boolean))],
        image: safeImage(r.contextualPictures?.[0]?.picture),
        images: photoList((r.contextualPictures || []).map(c => c?.picture)),
        source: 'state',
      };
    });
  }

  // 2) Karten im DOM (nach Blättern oder Karte verschieben ist der State veraltet)
  // R6-99: Karten-Selektoren an einer Stelle, je Feld mit Ersatz (erster Treffer gewinnt). Nur die jeweils ersten sind
  // aus dem bisherigen Code bekannt; die Ersatz-Selektoren sind ungeprüft live.
  const SELECTORS = {
    card: ['[data-testid="card-container"]', '[itemprop="itemListElement"]', '[data-testid*="card-container"]'],
    price: ['[data-testid="price-availability-row"]', '[data-testid*="price"]', '[data-testid*="Price"]'],
    title: ['[data-testid="listing-card-title"]', '[id^="title_"]', '[data-testid*="card-title"]'],
    name: ['[data-testid="listing-card-name"]', '[data-testid="listing-card-subtitle"]', '[id^="subtitle_"]', '[data-testid*="card-name"]'],
  };
  function cardNodes(doc) {
    const [known, ...others] = SELECTORS.card;
    const main = [...(doc.querySelectorAll(known) || [])];
    if (main.length) return main;
    // Ersatz nur mit Link zu einer Unterkunft: „itemListElement“ tragen auch Brotkrumen
    for (const sel of others) {
      const list = [...(doc.querySelectorAll(sel) || [])].filter(e => e.querySelector?.(ROOM_LINKS));
      if (list.length) return list;
    }
    return [];
  }
  // Text des ersten Selektors, der etwas Brauchbares liefert, sonst ''
  /** @param {(x: string) => unknown} [ok] */
  function pick(card, key, ok = Boolean) {
    for (const sel of SELECTORS[key]) { const text = textOf(card.querySelector(sel)); if (text && ok(text)) return text; }
    return '';
  }
  // R9: Fehlt data-testid="card-container", Karten über die Links zu /rooms/ finden: vom Link nach oben bis zum
  // ersten Vorfahren mit Preis- und Sternzeile (nie über einen Vorfahren hinaus, der Links anderer Unterkünfte enthält).
  const STAR_LINE = /(?:^|\n)\s*[★⭐☆*]?\s*\d[.,]\d{1,2}(?:\s|\(|·|•|$)/;
  // R6-106: innerText erzwingt Layout. Je Element merken, solange der textContent gleich bleibt (ganzer Text statt Hash: kurz und ohne Kollisionen).
  // Blendet Airbnb nur per CSS etwas um (textContent gleich), bleibt der alte Stand, bis sich der Text ändert.
  const textCache = new WeakMap();
  function textOf(el) {
    if (!el) return '';
    const raw = el.textContent, hit = textCache.get(el);
    if (hit && hit.raw === raw) return hit.text;
    const text = el.innerText ?? raw ?? '';
    textCache.set(el, { raw, text });
    return text;
  }
  function cardEls(doc) {
    const main = cardNodes(doc);
    if (main.length) return main;
    const byId = new Map(), claimed = new Set();
    for (const a of [...(doc.querySelectorAll(ROOM_LINKS) || [])]) {
      const id = a.getAttribute?.('href')?.match(ROOM_RE)?.[1];
      if (!id || byId.has(id)) continue;
      let el = a, found = null, firstPrice = null;
      for (let i = 0; i < 8 && el?.parentElement; i++) {
        const up = el.parentElement;
        const ids = new Set([...up.querySelectorAll(ROOM_LINKS)].map(x => x.getAttribute('href')?.match(ROOM_RE)?.[1]).filter(Boolean));
        if (ids.size > 1) break; // schon mehrere Unterkünfte: eine Stufe zu weit
        el = up;
        const t = textOf(el);
        if (!AMT_CUR.test(t)) continue;
        firstPrice = firstPrice || el;
        if (STAR_LINE.test(t) || /(?:^|\n)\s*(?:neu|new|nouveau|nuevo|nuovo|nieuw)\s*(?:\n|$)/i.test(t)) { found = el; break; }
      }
      const card = found || firstPrice;
      if (card && !claimed.has(card)) { claimed.add(card); byId.set(id, card); }
    }
    return [...byId.values()];
  }
  // R9: Art der Unterkunft, wenn listing-card-title fehlt: aria-labelledby, sonst erste Textzeile ohne Zahl/Preis
  function kindFallback(card, lines) {
    try {
      for (const el of [...(card.querySelectorAll?.('[aria-labelledby]') || [])]) {
        for (const id of String(el.getAttribute('aria-labelledby') || '').split(/\s+/).filter(Boolean)) {
          const t = textOf(card.querySelector?.(`[id="${id.replace(/"/g, '')}"]`)).trim().split('\n')[0];
          if (t && t.length < 120 && !CUR_RE.test(t)) return t;
        }
      }
    } catch {}
    return lines.find(l => l.length >= 4 && l.length < 120 && /\p{L}{3}/u.test(l) && !/^[★⭐☆*\s]*\d/.test(l) && !CUR_RE.test(l) && !FAV_RE.test(l) && !isNewLabel(l) && !tierBadges([l]).length) || '';
  }
  // Wunschliste-Herz einer Karte nur LESEN (nichts wird geklickt): true = gespeichert, false = nicht, null = Herz nicht erkannt
  const HEART_ON = /entfernen|gespeichert|remove|\bsaved\b|retirer|enregistré|eliminar|guardad[oa]|rimuovi|salvat[oa]|verwijder|opgeslagen|usuń|zapisan/i;
  const HEART_OFF = /hinzufügen|speichern|add to|\bsave\b|ajouter|enregistrer|añadir|guardar|aggiungi|\bsalva\b|toevoegen|opslaan|dodaj|zapisz/i;
  function heartOf(card) {
    const el = [...(card?.querySelectorAll?.('button, [role="button"]') || [])].find(e => /save|wishlist|heart|favorite/i.test(e.getAttribute('data-testid') || '') || /wunschliste|wishlist|liste de souhaits|lista de deseos|lista dei desideri|verlanglijst|lista życzeń/i.test(e.getAttribute('aria-label') || ''));
    if (!el) return null;
    const pr = el.getAttribute('aria-pressed');
    if (pr === 'true') return true; if (pr === 'false') return false;
    const lab = el.getAttribute('aria-label') || '';
    return HEART_ON.test(lab) ? true : HEART_OFF.test(lab) ? false : null;
  }
  // Note einer Karte: erst die Textzeilen, sonst das aria-label der Sterne
  function cardRating(card, lines) {
    let rt = ratingFromLines(lines);
    // R5-84: Fallback über das aria-label der Sterne; R5-85: „Neu“ getrennt von „nicht gelesen“
    if (rt.value == null) {
      // R7: nur Sterne-Elemente (role="img" oder Stern-Wort im Label), nicht Bildzähler oder Preislabels
      const STAR = /stern|star|étoile|estrella|stell|ster|gwiazd|hvězd|αστέρ|yıldız|tähte|stjern|stjärn/i;
      const aria = [...(card.querySelectorAll?.('[aria-label]') || [])].filter(e => e.getAttribute('role') === 'img' || STAR.test(e.getAttribute('aria-label') || '')).map(e => ratingFromLabel(e.getAttribute('aria-label'))).filter(r => r.value != null);
      if (aria.length) rt = aria.find(r => r.count != null) || aria[0]; // R6-91: möglichst mit Anzahl
    }
    return rt;
  }
  /** @returns {Listing[]} */
  function fromCards(doc) {
    return cardEls(doc).map(card => {
      const a = card.querySelector('a[href*="/rooms/"]') || card.querySelector('a[href*="/luxury/listing/"]');
      const id = a?.getAttribute('href')?.match(ROOM_RE)?.[1] || null;
      const txt = textOf(card);
      const lines = txt.split('\n').map(s => s.trim()).filter(Boolean);
      const priceLine = pick(card, 'price', x => CUR_RE.test(x) && /\d/.test(x)) || lines.find(l => CUR_RE.test(l) && /\d/.test(l)) || '';
      const rt = cardRating(card, lines);
      const isNew = rt.value == null && lines.some(isNewLabel);
      // Ungeprüft live: Airbnb lädt weitere Bilder des Karussells erst beim Blättern, dann stehen nur die geladenen hier
      const images = photoList([...(card.querySelectorAll?.('img') || [])].map(i => i.src));
      const px = priceOf(priceLine);
      const kind = pick(card, 'title') || kindFallback(card, lines);
      const name = pick(card, 'name');
      const feeLines = lines.filter(l => l !== priceLine && l.length < 60 && feesIncluded(l) != null);
      const fee = feesIncluded([priceLine, ...feeLines].join('\n'));
      const inBadge = [...(card.querySelectorAll?.('[data-testid*="badge"]') || [])].map(textOf).join('\n'); // IDEEN 353: gemerkt wie der übrige Kartentext
      const deal = dealKind(inBadge, { badge: true }) || dealKind(lines.filter(l => l !== name && l !== kind).join('\n'));
      return {
        ...(deal ? { deal } : {}), id, title: name || kind, titleFallback: !name, // R7: Rückfall auf die Art zählt quality() als noTitle
        discounted: !!px.discounted,
        kind, locality: localityFromTitle(kind),
        rating: rt.value, reviewCount: rt.count, isNew,
        ...priceFields(priceLine, px, null), ...(fee == null ? {} : { feesIncluded: fee }),
        lat: null, lon: null, multiUnit: isMultiUnit(txt),
        ...details(lines), ...detailsExt(lines), badges: [...cardBadges(card, lines), ...tierBadges(lines)],
        image: images[0] || safeImage(card.querySelector('img')?.src), images, source: 'dom', wishlisted: heartOf(card),
      };
    }).filter(x => x.id);
  }

  const PRICE_KEYS = ['totalPrice', 'currency', 'isTotal', 'priceWord', 'discounted', 'nightPrice', 'allTotal', 'feesIncluded', 'monthly', 'deal'];
  // Zusammenführen: State liefert Koordinaten/Details, DOM sagt, was gerade sichtbar ist.
  // Preis: Stimmt der DOM-Betrag mit dem State überein, gilt der State (er kennt "Gesamtpreis" sicher).
  // Weicht er ab (State veraltet, z. B. Seite 2 oder anderer Zeitraum), gilt der DOM-Betrag; "gesamt" nur,
  // wenn die Zeile selbst ein Gesamt- oder Nacht-Wort enthält, sonst bleibt die Einheit des States.
  // Ungeprüft live: ob die sichtbare Preiszeile überhaupt "gesamt" enthält.
  /** @returns {Listing[]} */
  function parseSearch(doc) {
    const state = fromState(doc), cards = fromCards(doc);
    // R7: Listing-Id und propertyId sind zwei Id-Räume: getrennte Maps, Listing-Id zuerst
    const byId = new Map(), byProp = new Map();
    for (const s of state) { if (s.id) byId.set(s.id, s); if (s.propertyId) byProp.set(String(s.propertyId), s); }
    /** @type {Listing[]} */
    const out = [];
    for (const c of cards) {
      const s = byId.get(c.id) || byProp.get(c.id);
      if (!s) { out.push(c); continue; }
      const stale = c.totalPrice != null && s.totalPrice != null && c.totalPrice !== s.totalPrice;
      const skip = stale || (c.totalPrice != null && s.totalPrice == null) ? PRICE_KEYS : [];
      // R7: leere State-Werte (badges: [], pro: false, multiUnit: false) überschreiben keinen DOM-Treffer.
      // Nur diese Merkmale: bei isTotal/priceWord gilt weiter der State (er kennt die Einheit sicher).
      const KEEP_DOM = ['badges', 'pro', 'multiUnit'];
      const empty = v => v === false || (Array.isArray(v) && !v.length);
      const fromS = Object.fromEntries(Object.entries(s).filter(([k, v]) => v != null && v !== '' && !skip.includes(k) && !(KEEP_DOM.includes(k) && empty(v) && c[k] != null && !empty(c[k]))));
      /** @type {Listing} */
      const merged = { ...c, ...fromS, id: c.id, source: 'state+dom', coordsMissing: s.lat == null || s.lon == null, priceFromDom: stale };
      // R6-21: Fotos beider Quellen zusammen (State zuerst, er kennt meist mehr)
      merged.images = photoList([...(s.images || []), ...(c.images || [])]);
      if (stale && !c.priceWord) merged.isTotal = s.isTotal;
      // R6-7: ein Kennzeichen von der Karte geht nicht verloren, wenn der State andere Plaketten hat
      const tiers = (c.badges || []).filter(b => TIERS.some(([, x]) => x === b));
      if (tiers.length) merged.badges = [...new Set([...(merged.badges || []), ...tiers])];
      if (s.title) merged.titleFallback = false;
      // R5-98: DOM-Preis noch nicht da → der State-Preis kann nach Datumswechsel veraltet sein
      if (c.totalPrice == null && s.totalPrice != null) merged.priceStale = true;
      // R5-85: „Neu“ gilt nur, wenn keiner der beiden Wege eine Note fand
      merged.isNew = merged.rating == null && !!(c.isNew || s.isNew);
      out.push(merged);
    }
    // Sicherheitsnetz: falls keine Karten gefunden wurden, nur State
    // R7: dann können die Preise nach Blättern oder Datumswechsel veraltet sein
    return out.length ? out : state.filter(s => s.id).map(s => s.totalPrice != null ? { ...s, priceStale: true } : s);
  }

  // Selbstdiagnose: Warum haben wir (nichts) gefunden? Liefert nur Zahlen und Stichworte, keine Seiteninhalte.
  function diagnose(doc) {
    stateResults(doc); // nutzt den Cache
    const d = { stateFound: stateCache.note === 'ok', stateCount: stateCache.count, stateNote: tx('parse.state.' + stateCache.note), stateCode: stateCache.note, cards: 0, roomLinks: 0 };
    d.cards = cardNodes(doc).length;
    if (!d.cards) { d.cards = cardEls(doc).length; if (d.cards) d.cardsFallback = true; } // R9
    d.roomLinks = new Set([...doc.querySelectorAll(ROOM_LINKS)].map(a => a.getAttribute('href')?.match(ROOM_RE)?.[1]).filter(Boolean)).size;
    // R6-100: je Feld zählen, in wie vielen Karten der Selektor bzw. die Sterne greifen (ohne Textzeilen-Rückfall)
    const els = cardEls(doc);
    if (els.length) {
      const n = f => els.filter(f).length;
      d.fields = {
        price: n(c => pick(c, 'price', x => CUR_RE.test(x) && /\d/.test(x))),
        title: n(c => pick(c, 'title')),
        name: n(c => pick(c, 'name')),
        stars: n(c => cardRating(c, textOf(c).split('\n').map(x => x.trim()).filter(Boolean)).value != null),
      };
    }
    return d;
  }
  // R6-101: Welche Abschnitte der Unterkunftsseite sind lesbar? Ohne sie bleiben Hinweise stumm aus.
  const section = name => `[data-section-id*="${name}"], [data-plugin-in-point-id*="${name}"]`; // Nr. 200: Ersatz ungeprüft live
  const ROOM_SECTIONS = { description: section('DESCRIPTION'), amenities: section('AMENITIES'), reviews: section('REVIEWS') };
  function roomDiagnose(doc) {
    const found = Object.fromEntries(Object.entries(ROOM_SECTIONS).map(([k, sel]) => [k, [...doc.querySelectorAll(sel)].some(e => (e.innerText || '').trim())]));
    return { found, missing: Object.keys(found).filter(k => !found[k]) };
  }
  // R6-103: Die Seitendaten sind lesbar und nennen null Treffer, und auf der Seite steht auch nichts, was wie eine Unterkunft aussieht.
  // Ungeprüft live: ob Airbnb bei „keine Treffer“ ein leeres searchResults-Array liefert.
  const noResults = d => d?.stateCode === 'ok' && d.stateCount === 0 && !d.cards && !d.roomLinks;
  // Seitenstatus für das Popup („Seite erkannt / nicht erkannt“): nur Zahlen und Stichworte, keine Seiteninhalte, nichts Persönliches.
  // kind: 'search' | 'wishlist' | 'room'; ok = es wurde mindestens eine Unterkunft (bzw. die Unterkunftsseite) gelesen.
  function pageStatus(kind, found, d) {
    const n = Number.isFinite(+found) && +found > 0 ? Math.floor(+found) : 0;
    return { kind: ['search', 'wishlist', 'room'].includes(kind) ? kind : 'search', ok: n > 0, found: n,
      ...(noResults(d) ? { empty: true } : {}), cards: Number.isFinite(d?.cards) ? d.cards : 0, roomLinks: Number.isFinite(d?.roomLinks) ? d.roomLinks : 0, state: typeof d?.stateNote === 'string' ? d.stateNote.slice(0, 20) : '' };
  }
  // Wie vollständig war das Gelesene? (Airbnb ändert gern einzelne Felder)
  function quality(listings) {
    const n = listings.length;
    const miss = f => listings.filter(l => l[f] == null).length;
    // R7: auch fehlende Titel (Rückfall auf die Art) und fehlende Koordinaten zählen
    return { n, noPrice: miss('totalPrice'), noRating: miss('rating'), noBeds: listings.filter(l => l.beds == null && l.bedrooms == null).length,
      noTitle: listings.filter(l => l.titleFallback === true).length, noCoords: listings.filter(l => l.coordsMissing === true).length };
  }
  function diagnosisText(d) {
    if (d.cards === 0 && d.roomLinks > 0) return tx('parse.diag.links');
    if (d.cards === 0 && d.stateCount > 0) return tx('parse.diag.state');
    if (d.cards === 0) return tx('parse.diag.none');
    return tx('parse.diag.nolink');
  }

  /** @returns {SearchParams} */
  function searchParams(url) {
    const q = new URL(url).searchParams;
    const ci = q.get('checkin') || q.get('check_in'), co = q.get('checkout') || q.get('check_out');
    // R5-91: ungültiges Datum ergibt null statt NaN
    const raw = ci && co ? Math.round((+new Date(co) - +new Date(ci)) / 864e5) : null;
    const nights = raw != null && isFinite(raw) ? Math.max(0, raw) : null;
    const n = k => +(q.get(k) || 0) || null;
    // R5-92: flexible Daten und Monatsmiete: Preise sind dann nicht je Nacht vergleichbar
    const flexible = !!(q.get('date_picker_type') === 'flexible_dates' || q.get('date_picker_type') === 'monthly_stay' || q.getAll('flexible_trip_lengths[]').length || q.get('monthly_length') || q.get('monthly_start_date'));
    // R5-91: Gäste, die ein Bett brauchen: Erwachsene und Kinder (Babys nicht)
    const guests = n('adults') ? n('adults') + (n('children') || 0) : null;
    return { checkin: ci, checkout: co, nights, guests, adults: n('adults'), children: n('children'), infants: n('infants'), pets: n('pets'), flexible };
  }

  // R5-93: Filter, die du in der Airbnb-Suche gesetzt hast. priceMax gilt je Nacht (ungeprüft live).
  function searchFilters(url) {
    const q = new URL(url).searchParams;
    const types = q.getAll('room_types[]');
    const max = +q.get('price_max');
    return { priceMax: max > 0 && isFinite(max) ? Math.round(max) : null, wholeOnly: types.length === 1 && types[0] === 'Entire home/apt' };
  }

  // ---- Textfunktionen für die Unterkunftsseite (reiner Text rein, Befund raus) ----
  const has = (t, re) => re.test(t);

  // R7-645: Check-in-Fenster und späteste Abreise in Stunden (16.5 = 16:30); nur was in den Regeln steht
  function stayTimes(t) {
    const TIME = /(\d{1,2})(?:[:.h](\d{2}))?\s*(uhr|h|[ap]\.?\s?m\.?)?/.source;
    const RANGE = /\s*(?:-|–|bis|to|and|und)\s*/.source;
    const hour = (h, m, ap) => {
      const x = String(ap || '').toLowerCase()[0];
      const v = x === 'p' && +h < 12 ? +h + 12 : x === 'a' && +h === 12 ? 0 : +h;
      return v <= 24 ? v + (+m || 0) / 60 : null;
    };
    const out = {};
    // Uhrzeit darf in der nächsten Zeile stehen („Check-in:\n16:00“), dort aber nur nach „ab“, „bis“ und Ähnlichem
    const GAP = /(?:[ \t]*:?[ \t]*\n[ \t]*(?:(?:ab|nach|von|bis|vor|after|from|before|by)[ \t]+)?|[^\d\n]{0,25})/.source;
    const i = t.match(new RegExp(`(${/(?:check[- ]?in|anreise|arrivée|llegada)/.source}${GAP})${TIME}(?:${RANGE}${TIME})?`, 'i'));
    if (i) {
      const [, label, h1, m1, a1, h2, m2, a2] = i;
      // „Check-in bis 22 Uhr“ nennt nur das Ende
      if (h2) { out.checkinFrom = hour(h1, m1, a1 || a2); out.checkinUntil = hour(h2, m2, a2); }
      else out[/(?<![\p{L}])(?:bis|before|until|by|vor|spätestens)[\s:]*$/iu.test(label) ? 'checkinUntil' : 'checkinFrom'] = hour(h1, m1, a1);
    }
    const o = t.match(new RegExp(/(?:check[- ]?out|abreise|départ|salida)/.source + GAP + TIME, 'i'));
    if (o) out.checkoutBy = hour(o[1], o[2], o[3]);
    return Object.fromEntries(Object.entries(out).filter(([, v]) => v != null));
  }

  // Nr. 186/408 Hausregeln
  function houseRules(text) {
    const t = String(text || '');
    const q = t.match(/(?:ruhezeit(?:en)?|quiet hours|heures? de silence|horas? de silencio|ore di silenzio)[^0-9]{0,20}(\d{1,2})[:.]?(\d{2})?\s*(uhr|h|[ap]\.?m\.?)?\s*(?:-|–|(?<![\p{L}])(?:bis|to|and|y|à|a|et|e)(?![\p{L}]))\s*(\d{1,2})[:.]?(\d{2})?\s*([ap]\.?m\.?)?/iu);
    // R7: „10 pm to 8 am“ → 22 bis 8
    const h24 = (h, ap) => { const x = String(ap || '').toLowerCase()[0]; return x === 'p' && h < 12 ? h + 12 : x === 'a' && h === 12 ? 0 : h; };
    return {
      ...stayTimes(t),
      noParties: has(t, /keine?\s+(?:partys?|feiern|veranstaltungen)|no (?:parties|events)|pas de (?:fêtes|soirées)|no (?:se permiten )?fiestas|vietato far feste/i),
      quietHours: q ? { from: h24(+q[1], q[3]), to: h24(+q[4], q[6]) } : has(t, /ruhezeit|quiet hours|heures de silence|horas de silencio|ore di silenzio/i) ? true : false,
      noSmoking: has(t, /nichtraucher|rauchen (?:ist )?(?:verboten|nicht erlaubt)|no smoking|non[- ]fumeur|prohibido fumar|vietato fumare/i),
      noPets: has(t, /keine haustiere|haustiere (?:sind )?nicht erlaubt|no pets|pets (?:are )?not (?:allowed|permitted)|animaux non admis|no se admiten mascotas|animali non ammessi/i),
      petsAllowed: has(t, /haustiere (?:sind )?(?:erlaubt|willkommen)|pets allowed|animaux admis|se admiten mascotas|animali ammessi/i),
    };
  }

  // IDEEN 294: Check-in-Fenster aus den Hausregeln in Minuten ab Mitternacht ({ from, to }, je null wenn nicht genannt).
  // Ohne „ab/bis“ zählt eine Zahl nur mit Minuten oder Uhr/am/pm, sonst träfe „Check-in: 2 Personen“.
  const CI_TIME = String.raw`(\d{1,2})(?:[:.](\d{2}))?(?!\d)\s*(uhr|h(?![a-z])|[ap]\.?m\.?)?`;
  const CI_WINDOW = new RegExp(String.raw`(?:check[- ]?in|einchecken|anreise)(?:[- ]?(?:zeit(?:en)?|time))?\s*:?\s*(ab|nach|from|after|zwischen|between|bis|before|until)?\s*${CI_TIME}(?:\s*(?:-|–|bis|to|and|und)\s*${CI_TIME})?`, 'i');
  function checkinWindow(text) {
    const m = String(text || '').match(CI_WINDOW);
    if (!m) return null;
    const [, word, h1, min1, u1, h2, min2, u2] = m;
    if (!word && !min1 && !u1 && !h2) return null;
    const at = (h, min, unit) => {
      let x = +h;
      const u = String(unit || '').toLowerCase()[0];
      if (u === 'p' && x < 12) x += 12; else if (u === 'a' && x === 12) x = 0;
      return x > 24 || +(min || 0) > 59 ? null : x * 60 + +(min || 0);
    };
    const a = at(h1, min1, u1 || (/^p/i.test(u2 || '') && +h1 < +h2 ? u2 : '')), b = h2 ? at(h2, min2, u2) : null;
    if (a == null) return null;
    if (/^(?:bis|before|until)$/i.test(word || '') && b == null) return { from: null, to: a };
    return { from: a, to: b != null && b <= a ? b + 1440 : b };
  }

  // R7: Preis im Buchungsbereich der Unterkunftsseite. Währung vorn oder hinten („$120 night“, „200 € pro Nacht“).
  // Nachtpreis = Betrag direkt vor dem Nacht-Wort (bei Rabatt steht der alte Preis davor), Gesamtpreis = Betrag am Gesamt-Wort.
  const NIGHT_AFTER = /^\s*(?:\/\s*|pro\s+|per\s+|par\s+|por\s+|a\s+|ανά\s+|za\s+|na\s+)?(?:nacht|night|nuit|noche|noite|notte|noc|natt|nat|yö|gecelik|gece|βράδυ|νύχτα)(?![\p{L}])/iu;
  const TOTAL_WORDS = /(?:insgesamt|gesamt\w*|total|totaal|totalt|totale|łącznie|razem|celkem|i alt|yhteensä|összesen|toplam|σύνολο|συνολικ\p{L}*)/u.source;
  const TOTAL_AFTER = new RegExp(`^\\s*${TOTAL_WORDS}(?![\\p{L}])`, 'iu');
  const TOTAL_BEFORE = new RegExp(`${TOTAL_WORDS}[^\\d\\n]{0,24}$`, 'iu');
  function bookPrice(text) {
    const t = String(text || '');
    const all = [...t.matchAll(new RegExp(`(${AMT})\\s*(${CUR})|(${CUR})\\s*(${AMT})`, 'g'))].map(m => ({ v: toNumber(m[1] || m[4]), c: iso(m[2] || m[3], t.slice(m.index + m[0].length)), i: m.index, e: m.index + m[0].length }));
    let night = null, total = null;
    for (const a of all) {
      if (a.v == null) continue;
      if (night == null && NIGHT_AFTER.test(t.slice(a.e, a.e + 24))) night = a;
      else if (TOTAL_AFTER.test(t.slice(a.e, a.e + 24)) || TOTAL_BEFORE.test(t.slice(Math.max(0, a.i - 40), a.i))) total = a;
    }
    // R7 E: durchgestrichener Normalpreis direkt vor dem Nachtpreis („150 € 120 € pro Nacht“)
    const k = night ? all.indexOf(night) : -1, prev = k > 0 ? all[k - 1] : null;
    const was = prev && prev.c === night.c && prev.v > night.v && /^[\s ·•|,;/-]*$/.test(t.slice(prev.e, night.i)) ? prev.v : null;
    return { night: night ? night.v : null, total: total ? total.v : null, currency: (night || total)?.c || null, was };
  }

  // R6-29: Zahl der Fotos auf der Unterkunftsseite, nur wenn sie belegt ist, sonst null (ungeprüft live: Knopftext und Feldname).
  // 1. Knopf „Alle 23 Fotos anzeigen“. 2. Fototour in den Seitendaten („mediaItems“), nur wenn das Skript diese Unterkunft nennt
  // (nach einem Seitenwechsel ohne Neuladen stehen dort noch die Daten der vorigen Seite).
  const PHOTO_BUTTON = /(?<![\p{L}])(?:alle|all|les|las|as|tutte le)\s+(\d{1,3})\s+(?:fotos|foto's|photos|foto|bilder|zdjęć|zdjęcia)(?![\p{L}])/iu;
  // Längste Fotoliste („mediaItems“) aus den Seitendaten dieser Unterkunft
  function mediaItems(doc, id) {
    const marks = id ? [`"${id}"`, ...['StayListing:', 'DemandStayListing:'].map(p => btoa(p + id).replace(/=+$/, ''))] : [];
    let best = [];
    const walk = (o, depth) => {
      if (!o || typeof o !== 'object' || depth > 12) return;
      if (Array.isArray(o.mediaItems)) { const list = o.mediaItems.filter(x => x?.baseUrl); if (list.length > best.length) best = list; }
      for (const v of Object.values(o)) walk(v, depth + 1);
    };
    for (const e of [...(doc.querySelectorAll?.('script[id^="data-deferred-state"]') || [])]) {
      if (!marks.some(k => e.textContent.includes(k))) continue;
      try { walk(JSON.parse(e.textContent), 0); } catch {}
    }
    return best;
  }
  function photoCount(doc, id) {
    for (const el of [...(doc.querySelectorAll?.('button, a') || [])]) {
      const m = `${el.getAttribute?.('aria-label') || ''} | ${el.textContent || ''}`.match(PHOTO_BUTTON);
      if (m) return +m[1];
    }
    return mediaItems(doc, id).length || null;
  }

  // Fotos-Check: Fehlen Fotos von Bad oder Schlafzimmer? Nur, wenn die Bildbeschriftungen der Fototour erkennbar Räume nennen
  // (mindestens die Hälfte, mindestens 4 Fotos) und die Liste vollständig ist. Sonst null = unbekannt (ungeprüft live: Feldnamen).
  const ROOM_BEDROOM = /schlafzimmer|schlafbereich|bed ?room|sleeping area|chambre|dormitorio|habitación|camera da letto|slaapkamer|quarto/i;
  const ROOM_BATH = /badezimmer|(?<![\p{L}])bad(?![\p{L}])|bath ?room|full bath|half bath|salle de bains?|salle d'eau|baño|bagno|badkamer|casa de banho|banheiro|toilette|(?<![\p{L}])wc(?![\p{L}])/iu;
  const ROOM_OTHER = /wohnzimmer|wohnbereich|küche|esszimmer|essbereich|balkon|terrasse|außenbereich|eingang|living ?room|kitchen|dining|balcony|patio|exterior|entrance|séjour|salon|cuisine|cocina|sala de estar|cucina|soggiorno|woonkamer|keuken|cozinha/i;
  function missingRoomPhotos(doc, id) {
    const list = mediaItems(doc, id), shown = photoCount(doc, id);
    if (list.length < 4 || shown > list.length) return null;
    // „Schlafzimmer-Bild 1“, „Full bathroom image 2“; freie Sätze des Gastgebers zählen mit, wenn sie den Raum nennen
    const labels = list.map(x => [x.accessibilityLabel, x.imageMetadata?.caption].filter(v => typeof v === 'string').join(' '));
    const named = labels.filter(l => ROOM_BEDROOM.test(l) || ROOM_BATH.test(l) || ROOM_OTHER.test(l)).length;
    if (named * 2 < list.length) return null;
    return [...(labels.some(l => ROOM_BEDROOM.test(l)) ? [] : ['bedroom']), ...(labels.some(l => ROOM_BATH.test(l)) ? [] : ['bath'])];
  }

  // Nr. 182 Ausstattung
  const AMENITIES = {
    wifi: /w-?lan|wifi|wi-fi|internet/i,
    kitchen: /küche|kitchen|cuisine|cocina|cucina/i,
    ac: /klimaanlage|air conditioning|climatisation|aire acondicionado|aria condizionata/i, // „AC“/„A/C“ nur großgeschrieben, siehe AC_CASE
    parking: /parkplatz|parking|stellplatz|garage|aparcamiento|parcheggio/i,
    pool: /(?<!billi?ards?[ \t-])\bpool\b(?!\s*(?:table|tisch)|[ \t-]*billi?ard)|schwimmbad|piscine|piscina|swimming/i, // R7: nicht „Pool table“
    washer: /waschmaschine|(?<!dish)washer|washing machine|lave-linge|lavadora|lavatrice/i,
    dishwasher: /geschirrspüler|spülmaschine|dishwasher|lave-vaisselle|lavavajillas|lavastoviglie|vaatwasser/i, // R7: eigenes Merkmal
    heating: /heizung|heating|chauffage|calefacción|riscaldamento/i,
    elevator: /aufzug|fahrstuhl|elevator|(?<![\p{L}])(?<!ski[\s-])lift(?![\p{L}])|ascenseur|ascensor|ascensore/iu, // R7: nicht „Skilift“
  };
  // R8: Verneinung wie in extras.present(): „Kein WLAN“, „ohne Parkplatz“, „Pool nicht vorhanden“ zählt nicht als vorhanden
  const AC_CASE = /(?<![\p{L}\p{N}])A\/?C(?![\p{L}\p{N}])/u; // R8: „ac“ in Fremdtext ist keine Klimaanlage
  const AM_NEG_BEFORE = /(?<![\p{L}])(?:kein\w*|ohne|nicht|no|not|without|sin|sans|senza|geen|pas de|non)(?![\p{L}])[^,;.\n|·•]{0,25}$/iu;
  const AM_NEG_AFTER = /^\s*(?:ist |sind |is |are )?(?:nicht|not|no)\s+(?:vorhanden|verfügbar|available|included|inklusive|enthalten)|^\s*:?\s*(?:nein|no)\b/i;
  // „kommt im Text vor und ist nicht verneint“
  const finder = text => {
    const clauses = String(text || '').split(/[,;.\n|·•]+/);
    return re => clauses.some(c => {
      const g = new RegExp(re.source, re.flags + 'g');
      for (const m of c.matchAll(g)) if (!AM_NEG_BEFORE.test(c.slice(0, m.index)) && !AM_NEG_AFTER.test(c.slice(m.index + m[0].length))) return true;
      return false;
    });
  };
  // R6-110: Airbnb listet unter „Nicht enthalten“ auch, was es NICHT gibt: ab dieser Überschrift (oder Zeile „Nicht verfügbar: …“)
  // wird abgeschnitten. Ungeprüft live: Wortlaut und dass dieser Block am Ende des Abschnitts steht.
  const UNAVAIL_HEAD = /^[ \t]*(?:nicht verfügbar|nicht enthalten|nicht inbegriffen|not included|unavailable|not available|non inclus|indisponible|no incluido|no disponible|non incluso|non disponibile|niet inbegrepen|niet beschikbaar)[ \t]*(?::|$)/im;
  const availableText = text => String(text || '').split(UNAVAIL_HEAD)[0];
  function amenities(text) {
    const out = {}, found = finder(availableText(text));
    for (const [k, re] of Object.entries(AMENITIES)) out[k] = found(re) || (k === 'ac' && found(AC_CASE));
    return out;
  }

  // R6-9: Ausstattung, die für Luxus spricht (Schlüssel = rank.lux.am.*). Ungeprüft live.
  const LUX_AMENITIES = {
    sauna: /sauna/i,
    whirlpool: /whirlpool|jacuzzi|hot ?tub|bain à remous|idromassaggio|bañera de hidromasaje/i,
    fireplace: /(?:innen)?kamin(?!kehr)|fireplace|cheminée|chimenea|caminetto/i,
    gym: /fitness(?:raum|studio| room| cent(?:er|re))|(?<![\p{L}])gym(?![\p{L}])|salle de sport|gimnasio|palestra/iu,
    seaview: /meerblick|sea view|ocean view|vue sur la mer|vista al mar|vista mare/i,
    aircon: /klimaanlage in jedem (?:raum|zimmer)|zentrale klimaanlage|central air|air conditioning in (?:every|each|all) rooms?/i,
    beach: /privatstrand|privater strand(?:zugang)?|private beach|plage privée|playa privada|spiaggia privata/i,
    concierge: /concierge|conserje|portineria/i,
    winecooler: /weinkühl|wine (?:cooler|fridge)|cave à vin|vinoteca|cantinetta/i,
  };
  function luxuryAmenities(text) {
    const found = finder(availableText(text));
    return Object.keys(LUX_AMENITIES).filter(k => found(LUX_AMENITIES[k]));
  }

  // R8-A28: Betten, Räume, Gäste und Ausstattung aus JSON-LD (schema.org: containsPlace → Accommodation).
  // Nur als Rückfall für das, was der sichtbare Seitentext nicht hergibt. Ungeprüft live: ob Airbnb containsPlace so liefert.
  // Schlüsselnamen nach Googles Vorgaben für Ferienunterkünfte; unbekannte Namen bleiben als Text stehen.
  const LD_AMENITY = { ac: 'air conditioning', airconditioned: 'air conditioning', freeparking: 'parking', parkingtype: 'parking', internettype: 'internet',
    gymfitnessequipment: 'gym', hottub: 'hot tub', washerdryer: 'washer, dryer', ovenstove: 'oven', selfcheckincheckout: 'self check-in', outdoorgrill: 'grill' };
  // Keine Ausstattung, sondern Regeln oder Buchungsart
  const LD_SKIP = /^(?:petsallowed|smokingallowed|instantbookable|childfriendly|wheelchairaccessible|licensenum)$/;
  const ldNum = v => { const n = Number(v && typeof v === 'object' ? v.value ?? v.maxValue : v); return v != null && v !== '' && Number.isFinite(n) && n >= 0 && n <= 100 ? n : null; };
  const ldBedKind = s => /crib|cot\b|baby|kinderbett/i.test(s) ? 'crib' : /bunk|etagen/i.test(s) ? 'bunk' : /sofa|couch|mattress|futon/i.test(s) ? 'sofa' : /double|queen|king|doppel/i.test(s) ? 'double' : /single|twin|einzel/i.test(s) ? 'single' : null;
  function ldPlace(ld) {
    const places = [].concat(ld?.containsPlace || []).filter(x => x && typeof x === 'object');
    const p = places.length === 1 ? places[0] : ld || {}; // mehrere Einträge = mehrere Zimmer: nichts davon gilt fürs Ganze
    const out = {}, set = (k, v) => { if (v != null) out[k] = v; };
    set('bedrooms', ldNum(p.numberOfBedrooms));
    set('baths', ldNum(p.numberOfBathroomsTotal));
    set('maxGuests', ldNum(p.occupancy) || null);
    let beds = 0, sleeps = 0, typed = true;
    const kinds = {};
    for (const b of [].concat(p.bed || [])) {
      const n = ldNum(b?.numberOfBeds), kind = ldBedKind(String(b?.typeOfBed?.name ?? b?.typeOfBed ?? ''));
      if (!n || kind === 'crib') continue;
      beds += n;
      if (!kind) { typed = false; continue; }
      kinds[kind] = (kinds[kind] || 0) + n;
      sleeps += n * (kind === 'double' || kind === 'bunk' ? 2 : 1);
    }
    if (beds) { out.beds = beds; if (typed) Object.assign(out, { sleeps, bedKinds: kinds }); }
    const names = [];
    for (const f of [].concat(p.amenityFeature || [])) {
      if (!f?.name || [false, 'false', 0, 'None', 'none'].includes(f.value)) continue;
      const key = String(f.name).toLowerCase().replace(/[^a-z]/g, '');
      if (!LD_SKIP.test(key)) names.push(LD_AMENITY[key] || String(f.name));
    }
    if (names.length) out.amenityText = names.join('\n').slice(0, 5000);
    return out;
  }

  // Nr. 185/409 Stornobedingung
  const STRICT_WORD = '(?:streng\\w*|strict|stricte|estricta|rigida)';
  const CANCEL_WORD = '(?:stornier\\w*|storno\\w*|cancell?ation|annulation|cancelaci\\w*|cancellazion\\w*|richtlinie|polic(?:y|ies)|politique|política|bedingung\\w*)';
  const STRICT_ALONE = new RegExp(`^\\s*${STRICT_WORD}\\s*$`, 'im');
  const STRICT_NEAR = new RegExp(`\\b${STRICT_WORD}\\b[^.\\n]{0,30}${CANCEL_WORD}|${CANCEL_WORD}[^.\\n]{0,30}\\b${STRICT_WORD}\\b`, 'i');
  function cancellation(text) {
    const t = String(text || '');
    // R7: erst die kostenlose Frist („… vor dem 12. Mai. Danach nicht erstattungsfähig.“), dann der Rest
    const free = t.match(/(?:kostenlos(?:e)? stornier\w*|free cancell?ation|annulation gratuite|cancelación gratuita|cancellazione gratuita)[^.\n]{0,30}?(?:bis|vor dem|before|until|avant|antes del?|entro)\s+(\d{1,2}\.?\s+[A-Za-zäéû]+|[A-Za-zäéû]+\s+\d{1,2}|\d{1,2}[./]\d{1,2}(?:[./]\d{2,4})?)/i);
    if (free) return { kind: 'free', until: free[1].trim() };
    if (/kostenlos(?:e)? stornier|free cancell?ation|annulation gratuite|cancelación gratuita|cancellazione gratuita/i.test(t)) return { kind: 'free', until: null };
    if (/nicht erstattungsfähig|non[- ]?refundable|non remboursable|no reembolsable|non rimborsabile/i.test(t)) return { kind: 'nonrefundable', until: null };
    // R7: „streng“ nur als eigene Zeile („Streng“) oder neben Stornierung/Richtlinie, nicht „Rauchen ist streng verboten“
    if (STRICT_ALONE.test(t) || STRICT_NEAR.test(t)) return { kind: 'strict', until: null };
    return { kind: null, until: null };
  }

  // Nr. 187 Gastgeber-Infos
  const SUPER_WORD = '(?:superhost(?:in|em)?|superhôte(?:sse)?|superanfitri(?:ón|ona|ão|ã))';
  const SUPER_BADGE = new RegExp(`^[^\\p{L}]*${SUPER_WORD}[^\\p{L}]*$`, 'iu');
  const SUPER_IS = new RegExp(`(?<!\\p{L})(?:ist|is|est|es|è|é|jest)\\s+(?:(?:ein|eine|a|an|un|una|um|uma|een)\\s+)?${SUPER_WORD}(?!\\p{L})`, 'iu');
  function hostInfo(text) {
    const t = String(text || '');
    const g = re => { const m = t.match(re); return m ? m[1] : null; };
    // R7-548: junge Konten nennt Airbnb in Monaten („2 Monate als Gastgeber“, „Gastgeber seit 2 Monaten“), ohne Jahreszahl
    const mo = t.match(/(?<!\d)(\d{1,2})\s*(?:monate?n?|months?|mois|meses|mesi)\s*(?:als\s+)?(?:gastgeber|hosting|d'hébergement|anfitri|de anfitri|come host)|(?:gastgeber(?:in)? seit|hosting for|hôte depuis|anfitrión desde hace)\s+(\d{1,2})\s*(?:monat|month|mois|mes)/i);
    return {
      months: mo ? +(mo[1] || mo[2]) : null,
      // R7: nur das Abzeichen (eigene Zeile oder „·“-Teil) oder „ist Superhost“, nicht „Superhost werden“ oder Erklärtexte
      superhost: t.split(/(?<=[.!?\n·•|])/).some(s => !/\?\s*$/.test(s) && (SUPER_BADGE.test(s) || SUPER_IS.test(s))),
      since: g(/(?:gastgeber(?:in)? seit|hosting since|hôte depuis|anfitrión desde)\s+(?:[A-Za-zäöü]+\s+)?(\d{4})/i),
      years: (g(/(\d+)\s*(?:jahre?|years?|ans|años)\s*(?:als )?(?:gastgeber|hosting|d'hébergement|anfitrión)/i) || null),
      responseRate: g(/(?:antwortrate|response rate|taux de réponse|tasa de respuesta)[:\s]*(\d{1,3})\s*%/i),
      responseTime: /innerhalb (?:von )?(?:einer|1) stunde|within an hour|dans l'heure|en una hora/i.test(t) ? 'hour' : /innerhalb (?:eines )?tages?|within a day|dans la journée|en un día/i.test(t) ? 'day' : null,
      verified: /identität verifiziert|identity verified|identité vérifiée|identidad verificada/i.test(t),
    };
  }

  // Nr. 291 Betrugsmuster: nur Hinweise, KEIN Beweis (ungeprüft live: wo solcher Text auf der Seite steht)
  /** @type {[RegExp, string][]} */
  const SCAM = [
    [/(?:außerhalb|ausserhalb) (?:von )?airbnb|outside (?:of )?airbnb|hors d'airbnb|fuera de airbnb/i, 'parse.scam.outside'],
    [/western union|moneygram|bitcoin|krypto|crypto|gift ?card|geschenkkarte/i, 'parse.scam.payment'],
    [/(?:iban|überweisung|bank transfer|virement)[^.\n]{0,40}(?:direkt|direct|vorab|upfront|im voraus)/i, 'parse.scam.upfront'],
    [/nur (?:heute|jetzt) (?:zum )?(?:buchen|reservieren)|book (?:now|today) (?:only|or lose)|last chance.*(?:pay|deposit)/i, 'parse.scam.urgency'],
  ];
  // R8: Messenger (WhatsApp, Telegram, Signal) ist allein nur ein Hinweis (scamInfos), stark erst mit Zahlungswörtern
  const MESSENGER = /\bwhatsapp\b|\btelegram\b|\bsignal[- ]?(?:app|messenger)\b|\b(?:per|via|über|auf|on|by|through)\s+signal\b/i;
  const PAY_WORDS = /zahl\w*|bezahl\w*|überweis\w*|anzahlung|vorkasse|\biban\b|paypal|\bpay(?:ment|ing)?\b|deposit|transfer|bitcoin|krypto|crypto|western union|moneygram|gift ?card|geschenkkarte|virement|pago|pagamento|bonifico/i;
  function scamSignals(text) {
    const t = String(text || '');
    const out = SCAM.filter(([re]) => re.test(t)).map(([, key]) => tx(key));
    if (MESSENGER.test(t) && PAY_WORDS.test(t)) out.unshift(tx('parse.scam.messenger'));
    return out;
  }
  function scamInfos(text) {
    const t = String(text || '');
    return MESSENGER.test(t) && !PAY_WORDS.test(t) ? [tx('parse.scam.messengerInfo')] : [];
  }

  // Nr. 293 Touristensteuer
  function touristTax(text) {
    const t = String(text || '');
    const m = t.match(/(?:touristensteuer|kurtaxe|ortstaxe|city tax|tourist tax|occupancy tax|taxe de séjour|tasa turística|impuesto turístico|imposta di soggiorno|tassa di soggiorno|toeristenbelasting)[^.\n]{0,80}/i);
    // R7: „plus“ nur mit Betrag oder Währung danach („plus 3 € Kurtaxe“), nicht jede Erwähnung
    const excluded = /(?:zzgl|exkl|plus\s*(?:\d|€|\$|£|CHF)|excl|not included|nicht (?:im preis )?enthalten|à payer sur place|a pagar en destino)[^.\n]{0,40}(?:steuer|tax|taxe|tasa|imposta)/i.test(t);
    return { mentioned: !!m, text: m ? m[0].trim() : null, extraOnSite: excluded };
  }

  root.StayMatchParse = {
    BADGE_FAV, ratingFromAria, ratingFromLabel, isNewLabel, isMultiUnit, normBadge, tierBadges, priceOf, decodeId, findKey,
    diagnose, roomDiagnose, noResults, pageStatus, quality, diagnosisText, parseSearch, dealKind, fromState, fromCards, searchParams, searchFilters, num, currency, rating, heartOf, details, detailsExt, localityFromTitle, ROOM_RE, ROOM_LINKS,
    ldPlace, bothPrices, checkinWindow, priceFields, scamInfos, ratingFromLines, houseRules, amenities, availableText, luxuryAmenities, cancellation, bookPrice, NIGHT_RE, safeImage, photoList, sizedImage, photoCount, missingRoomPhotos, hostInfo, scamSignals, SELECTORS, cardNodes, touristTax, TOTAL_RE,
  };
})(typeof window !== 'undefined' ? window : globalThis);
