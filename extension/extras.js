// StayMatch – Zusatz-Hinweise (Runde 7 E). Reine Funktionen ohne chrome.* und ohne DOM.
// Teil 1: Texte der Unterkunftsseite (Beschreibung, Hausregeln, Ausstattung, Gastgeber, Buchungsbereich).
// Teil 2: Auswertungen über alle Karten der Suchseite (Preisanker, Lockpreis, Zwilling, Stabilität …).
// Alle Texte stehen in strings.js (Präfix extras.) und werden zur Aufrufzeit übersetzt. Ungeprüft live: wie Airbnb die Abschnitte genau schreibt.
(function (root) {
  const P = root.StayMatchParse || (typeof require === 'function' ? (require('./parse.js'), globalThis.StayMatchParse) : null);
  const I18n = root.StayMatchI18n || (typeof require === 'function' ? require('./i18n.js') : null);
  const tr = (k, v) => I18n.t(k, v); // (t ist in diesem Modul oft Parametername)
  const jn = a => a.join(', ');
  const R = () => root.StayMatchRank || globalThis.StayMatchRank;
  const S = v => String(v || '');
  const C = root.StayMatchCore || (typeof require === 'function' ? (require('./core.js'), globalThis.StayMatchCore) : null);
  const sep = (n, d = 1) => I18n.dec(String(Math.round(n * 10 ** d) / 10 ** d));
  const fmt = v => Math.round(v).toLocaleString(I18n.locale());
  const money = (v, c) => (c ? `${fmt(v)} ${c}` : fmt(v));
  // Betrag mit Währung im Satzstück nach einem Stichwort (ohne Währung kein Betrag: „3 Gäste“ ist kein Preis)
  function amountAfter(t, re, span = 70) {
    const m = S(t).match(re);
    if (!m) return null;
    const s = S(t).slice(m.index, m.index + m[0].length + span).split(/[\n]|\.(?!\d)/)[0];
    const c = P.currency(s);
    const v = c ? P.num(s) : null;
    return v != null ? { amount: v, currency: c } : null;
  }
  const sentences = t => S(t).split(/(?<=[.!?\n])\s+/);

  // ---------- Preise und Gebühren ----------
  // Kaution / Sicherheitsleistung
  const DEPOSIT = /kaution|sicherheitsleistung|sicherheitsdepot|security deposit|damage deposit|dépôt de garantie|caution\b|fianza|deposito cauzionale|cauzione/i;
  const deposit = t => amountAfter(t, DEPOSIT);

  // Zusatzgast-Gebühr: „ab 3 Gästen 20 € pro Person und Nacht“, „€20 per extra guest per night after 2 guests“
  const EXTRA_GUEST = /zusätzlich\w*\s+(?:gast|gäste|person)|weitere\s+(?:gast|gäste|person)|extra guests?|additional guests?|personne supplémentaire|huésped adicional|ospite aggiuntivo|ab\s+\d+\s+(?:gäst\w*|personen)/i;
  function extraGuestFee(t) {
    for (const s of sentences(t)) {
      if (!EXTRA_GUEST.test(s)) continue;
      const c = P.currency(s), v = c ? P.num(s) : null;
      if (v == null) continue;
      const ab = s.match(/\bab\s+(\d+)\s*(?:gäst|person)/i);
      const after = s.match(/(?:after|über|mehr als|more than|beyond|à partir de|a partir de)\s+(\d+)/i);
      const included = ab ? +ab[1] - 1 : after ? +after[1] : null;
      return { amount: v, currency: c, included, perNight: /nacht|night|nuit|noche|notte/i.test(s) };
    }
    return null;
  }
  function extraGuestCost(fee, people, nights) {
    if (!fee || fee.included == null || !people) return null;
    const extra = Math.max(0, people - fee.included);
    return extra ? extra * fee.amount * (fee.perNight ? nights || 1 : 1) : 0;
  }

  // Kosten, die erst vor Ort dazukommen
  const ONSITE = [
    [/strom\s+(?:nach|wird nach)\s+verbrauch|electricity (?:is )?(?:charged|paid) (?:separately|by consumption|on site)|électricité en sus/i, 'extras.onsite.electricity'],
    [/heiz(?:kosten|ung)\s+(?:nach verbrauch|extra|wird extra)|heating (?:is )?(?:charged|extra)/i, 'extras.onsite.heating'],
    [/(?:kurtaxe|ortstaxe|city tax|tourist tax|taxe de séjour|tasa turística|tassa di soggiorno)[^.\n]{0,40}(?:bar|vor ort|in cash|on site|on arrival|sur place|en efectivo|in contanti)/i, 'extras.onsite.tax'],
    [/endreinigung[^.\n]{0,30}vor ort|final cleaning[^.\n]{0,30}(?:on site|on arrival|cash)|ménage final[^.\n]{0,30}sur place/i, 'extras.onsite.cleaning'],
    [/bettwäsche[^.\n]{0,40}(?:gegen gebühr|gegen aufpreis|kostenpflichtig|extra|mieten)|(?:bed )?linens?[^.\n]{0,30}(?:for a fee|extra charge|not included|available for rent)|draps[^.\n]{0,30}(?:en supplément|non fournis)/i, 'extras.onsite.linen'],
  ];
  const onSiteCosts = t => ONSITE.filter(([re]) => re.test(S(t))).map(([, k]) => tr(k));

  // Putzliste beim Check-out
  const CHORES = [
    [/spülmaschine|geschirr\s+(?:spülen|abwaschen)|dishwasher|wash (?:the )?dishes|vaisselle/i, 'extras.chore.dishes'],
    [/bettwäsche\s+abziehen|betten\s+abziehen|strip (?:the )?beds?|enlever les draps/i, 'extras.chore.beds'],
    [/müll|abfall|trash|garbage|rubbish|poubelles?/i, 'extras.chore.trash'],
    [/handtücher\s+(?:sammeln|zusammen)|towels? (?:in|into) (?:a )?pile|gather (?:the )?towels/i, 'extras.chore.towels'],
    [/staubsaugen|fegen|vacuum|sweep/i, 'extras.chore.vacuum'],
    [/waschmaschine\s+(?:anstellen|laufen)|start (?:a |the )?(?:laundry|washing machine)/i, 'extras.chore.laundry'],
  ];
  function checkoutChores(t) {
    const s = S(t);
    const m = s.match(/(?:vor (?:der |deiner )?abreise|beim check-?out|check-?out[- ]?(?:anweisungen|anleitung|instructions)|before you leave|avant de partir)[\s\S]{0,400}/i);
    const part = m ? m[0] : '';
    return CHORES.filter(([re]) => re.test(part)).map(([, k]) => tr(k));
  }

  // Buchungsbereich: Reinigungs- und Servicegebühr. „Reinigungsgebühr 80 €“, „Cleaning fee $80“
  function fees(t) {
    const clean = amountAfter(t, /reinigungsgebühr|endreinigung|cleaning fee|frais de ménage|tarifa de limpieza|costi di pulizia/i, 30);
    const service = amountAfter(t, /servicegebühr|airbnb-servicegebühr|service fee|frais de service|tarifa de servicio|costi del servizio/i, 30);
    return { cleaning: clean?.amount ?? null, service: service?.amount ?? null, currency: clean?.currency || service?.currency || null };
  }
  // Anteil der Fixkosten (Reinigung + Service) am Gesamtpreis
  function feeShare(f, total) {
    if (!f || !total) return null;
    const fix = (f.cleaning || 0) + (f.service || 0);
    return fix > 0 && fix < total ? fix / total : null;
  }

  // Parkplatz gegen Gebühr
  const PARK_FEE = /(?:parkplatz|stellplatz|garage|parkhaus|tiefgarage|parking)[^.\n]{0,40}(?:gegen gebühr|kostenpflichtig|pro tag|per day|par jour|al día|for a fee|paid)/i;
  // R7-624: Betrag gilt je Tag (nur dann lässt er sich auf die Reise hochrechnen)
  const PARK_DAY = /(?:parkplatz|stellplatz|garage|parkhaus|parking)[^\n]{0,60}?(?:(?:pro|je) (?:tag|nacht)|\/ ?(?:tag|nacht|day|night)|per (?:day|night)|a day|daily|par (?:jour|nuit)|al (?:día|giorno)|por (?:día|noche))/i;
  function parkingInfo(t) {
    const s = S(t);
    const paid = PARK_FEE.test(s);
    const a = paid ? amountAfter(s, /parkplatz|stellplatz|garage|parkhaus|tiefgarage|parking/i, 60) : null;
    return {
      paid, amount: a?.amount ?? null, currency: a?.currency ?? null,
      perDay: !!a && PARK_DAY.test(s),
      garage: present(s, /\bgarage\b|tiefgarage|parkhaus|garaje|garage privé/i), // „keine Garage“ zählt nicht
      street: /straßenparkplatz|parken an der straße|street parking|on-street|stationnement dans la rue/i.test(s),
    };
  }

  // ---------- Räume, Betten, Fläche ----------
  const PASS_ROOM = /durchgangszimmer|zugang (?:nur )?über (?:ein |das )?(?:anderes )?schlafzimmer|offene?r? schlafbereich|walk[- ]through (?:bed)?room|access(?:ed)? through (?:another |a )?bedroom|open[- ]plan sleeping|chambre de passage/i;
  const HOST_NEAR = /wir wohnen (?:im|in der|nebenan|oben|unten)|gastgeber wohnt (?:im|nebenan|vor ort|im selben)|einliegerwohnung|gemeinsamer eingang|geteilter eingang|host lives (?:on site|on the property|next door|upstairs|downstairs)|we live (?:upstairs|downstairs|next door|on site|on the property)|shared entrance/i;
  const FLOORS = /(?:schlafzimmer|zimmer) (?:auf|über) (?:zwei|2|drei|3|verschiedenen) (?:etagen|stockwerken|ebenen)|nebengebäude|separate[ns]? (?:gäste)?haus|(?:bedrooms? (?:on|across) (?:two|2|different) (?:floors|levels))|annex|separate (?:building|cottage)/i;
  const LOFT = /hochbett|galerie mit leiter|leiter zum|mezzanin\w*|loft bed|sleeping loft|ladder to|lit mezzanine/i;
  // R7-577: ausdrücklich genannte Gefahren für Kleinkinder (Gastgeber-Text oder Airbnbs Sicherheitsangaben)
  const OPEN_POOL = /pool(?:\/whirlpool)?[^.\n]{0,30}(?:ohne (?:zaun|tor|absperrung|sicherung)|nicht (?:eingezäunt|umzäunt|abgesichert|gesichert))|(?:ungesicherte[rnm]?|nicht eingezäunte[rnm]?|unfenced|unsecured) pool|pool(?:\/hot tub)?[^.\n]{0,30}(?:without a (?:gate|fence|lock)|not fenced|unfenced)|piscine (?:non clôturée|sans clôture)/i;
  const OPEN_BALCONY = /(?:balkon|dachterrasse|terrasse|galerie|balcony|terrace)[^.\n]{0,30}(?:ohne (?:gitter|geländer|brüstung|absturzsicherung)|without (?:a )?(?:railings?|rails|guard))|(?:ungesicherte[rnm]?|unguarded|unsecured) (?:balkon|dachterrasse|terrasse|balcony|terrace)|höhe[n]? ohne (?:geländer|schutz)|heights? without (?:rails|protection)/i;
  function diningSeats(t) { const m = S(t).match(/(?:esstisch|tisch|dining table|table)\s+(?:für|for|pour)\s+(\d{1,2})|(\d{1,2})\s*(?:sitzplätze|sitzplätzen|seats?|places assises)(?:\s+am (?:ess)?tisch)?/i); return m ? +(m[1] || m[2]) : null; }
  function dishesFor(t) { const m = S(t).match(/(?:geschirr|besteck|tableware|dishes)\s+(?:für|for)\s+(\d{1,2})/i); return m ? +m[1] : null; }
  function bedWidth(t) { const m = S(t).match(/(\d{2,3})\s*(?:x\s*\d{3}\s*)?cm(?:[^.\n]{0,20}(?:bett|bed|matratze|lit|cama))|(?:bett|bed|matratze)[^.\n]{0,20}?(\d{2,3})\s*(?:x\s*\d{3}\s*)?cm/i); const w = m ? +(m[1] || m[2]) : null; return w && w >= 70 && w <= 220 ? w : null; }
  function area(t) {
    const str = S(t), re = /(\d{2,4})\s*(?:m²|m2|qm|quadratmeter|sq\.?\s*m|square met(?:er|re)s?)(?![\p{L}\d])/giu;
    // Grundstück, Garten, plot: Außenfläche ist keine Wohnfläche
    const OUT_BEFORE = /(?:grundst\w*|garten|plot|land|lot|terrain|jardin|garden|yard)[^.\n]{0,15}$/i, OUT_AFTER = /^\s*(?:grund\w*|garten|plot|land|terrain|jardin|garden|yard)/i;
    for (const m of str.matchAll(re)) {
      const before = str.slice(Math.max(0, m.index - 22), m.index), after = str.slice(m.index + m[0].length, m.index + m[0].length + 14);
      if (OUT_BEFORE.test(before) || OUT_AFTER.test(after)) continue;
      const v = +m[1];
      return v >= 8 && v <= 2000 ? v : null;
    }
    return null;
  }
  function sqft(t) { const m = S(t).match(/(\d{3,5})\s*(?:sq\.?\s*ft|square feet)/i); return m ? Math.round(+m[1] * 0.0929) : null; }
  function floorInfo(t) {
    const s = S(t);
    // Zahl zuerst („3. Stock, Fahrräder im Erdgeschoss“), sonst Erdgeschoss
    const m = s.match(/(\d{1,2})\.\s*(?:stock|etage|og|obergeschoss)|(\d{1,2})(?:st|nd|rd|th)\s+floor|(\d{1,2})(?:er|e|ème)\s+étage|(\d{1,2})[ºª°]\s*piso/i);
    if (m) return { ground: false, floor: +(m[1] || m[2] || m[3] || m[4]) };
    // „Café im Erdgeschoss“, „bakery on the ground floor“ beschreibt das Haus, nicht die Wohnung
    const g = s.replace(/(?:caf[eé]|restaurant|bar|bäckerei|bakery|supermarkt|supermarket|laden|geschäft|shop|store|fahrräder|bikes?)(?![a-z])[^.\n]{0,15}?(?:im erdgeschoss|(?:on|in) the ground floor|en la planta baja)/gi, '');
    return /erdgeschoss|parterre|ground floor|planta baja|rez-de-chaussée|piano terra/i.test(g) ? { ground: true, floor: 0 } : null;
  }

  // ---------- Ausstattung (Wunsch-Merkmale; true nur bei Treffer, sonst unbekannt) ----------
  // „Nicht verfügbar: Rauchmelder“ oder „Kein Rauchmelder“ ist kein Treffer
  const NOT_AVAIL = /(?:nicht verfügbar|nicht vorhanden|unavailable|not included|non disponible|no disponible)\s*:?\s*$/i;
  // Wortanfang: „no“ am Ende von „Kino“ verneint nichts. Zusammensetzung: „keine Nespresso-Kaffeemaschine“ verneint auch den zweiten Teil.
  const NO_WORD = /(?<!\p{L})(?:kein\p{L}*|ohne|no|sans|sin|senza)\s+(?:(?:exterior|outdoor|indoor|security|zusätzlichen?)\s+)*(?:[\p{L}\p{N}]+-)*$/iu;
  function present(t, re) {
    const s = S(t);
    const g = new RegExp(re.source, re.flags.includes('g') ? re.flags : re.flags + 'g');
    for (const m of s.matchAll(g)) {
      const before = s.slice(Math.max(0, m.index - 30), m.index);
      if (!NOT_AVAIL.test(before) && !NO_WORD.test(before)) return true;
    }
    return false;
  }
  const FEATURES = {
    bathtub: /badewanne|bathtub|baignoire|bañera|vasca da bagno/i,
    view: /meerblick|seeblick|bergblick|stadtblick|aussicht|blick (?:über|auf)|panoramablick|dachterrasse|roof[- ]?(?:top )?terrace|toit[- ]terrasse|sea view|ocean view|city view|mountain view|lake view|skyline view|vue sur|vista al mar|vista sul/i,
    workspace: /arbeitsplatz|schreibtisch|arbeitsbereich|dedicated workspace|workspace|(?<!front )(?<!reception )(?<!help )(?<!service )(?<!information )desk\b|espace de travail|escritorio|scrivania/i,
    monitor: /\bmonitor\b|zweiter bildschirm|external (?:monitor|screen)|écran externe/i,
    selfCheckin: /self[- ]check[- ]?in|selbst einchecken|schlüsselbox|schlüsselsafe|smart ?lock|keypad|lockbox|key ?safe|boîte à clés|caja de seguridad/i,
    lock: /schloss an der (?:schlaf)?zimmertür|abschließbar\w*|abschließbares zimmer|lock on (?:the )?bedroom door|serrure sur la porte/i,
    ev: /ladestation|wallbox|e-?auto laden|ev charger|electric vehicle charg|borne de recharge|cargador (?:para )?(?:vehículo|coche) eléctrico/i,
    bike: /fahrradkeller|fahrradabstell\w*|fahrradraum|fahrräder (?:inklusive|vorhanden|zur verfügung)|bike storage|bicycles? (?:available|included)|local à vélos/i,
    grill: /\bgrill\b|grillplatz|barbecue|\bbbq\b|barbacoa/i,
    blackout: /verdunkelung\w*|rollläden|rolladen|jalousien|blackout|room[- ]darkening|occultant/i,
    beach: /strandtücher|sonnenschirm|strandstühle|strandliegen|beach towels|beach umbrella|beach chairs|serviettes de plage/i,
    ski: /skiraum|skikeller|skiaufbewahrung|skibus|ski[- ]in|ski storage|ski room|local à skis/i,
    garden: /garten|innenhof|hinterhof|garden|backyard|patio|jardin|jardín|giardino/i,
    // „nicht eingezäunt“, „not fully fenced“, „unfenced“ sind kein Zaun
    fencedGarden: /(?<!(?:\bnicht|\bnot|n't|\bnon|\bpas|\bun)[ -]?(?:(?:komplett|vollständig|ganz|fully|completely|entièrement) )?)(?:eingezäunt\w*|umzäunt\w*|\bfenced|clôturé)/i,
    balcony: /balkon|terrasse|balcony|terrace|balcon|terraza|balcone|terrazza/i,
    crib: /kinderbett|babybett|reisebett|\bcrib\b|baby cot|travel cot|lit bébé|cuna/i,
    highchair: /hochstuhl|high ?chair|chaise haute|trona|seggiolone/i,
    babyBath: /babybadewanne|baby ?bath|baignoire bébé/i,
    toys: /spielzeug|kinderbücher|children'?s books|toys|jouets|juguetes/i,
    stairGate: /treppenschutzgitter|treppengitter|baby ?gates?|barrière de sécurité/i,
    outletCovers: /steckdosenschutz|steckdosensicherung|outlet covers|cache-prises/i,
    smoke: /rauchmelder|rauchwarnmelder|smoke (?:alarm|detector)|détecteur de fumée|detector de humo/i,
    co: /kohlenmonoxid|co-?melder|co-?warnmelder|carbon monoxide|monoxyde de carbone|monóxido de carbono/i,
    extinguisher: /feuerlöscher|fire extinguisher|extincteur|extintor/i,
    firstAid: /erste[- ]hilfe|first aid|premiers secours|botiquín/i,
    camera: /(?:außen|überwachungs|sicherheits)kamera\w*|(?:security|exterior|outdoor) cameras?|caméras? de surveillance/i,
    noiseSensor: /lärmmess\w*|lärmsensor\w*|geräuschmess\w*|schallpegel\w*|noise (?:decibel )?monitor\w*|noise sensor|dezibel[\w-]*mess\w*|decibel meter|décibelmètre|sonomètre/i,
    washer: /waschmaschine|washing machine|(?<!dish)washer|lave-linge|lavadora|lavatrice/i,
    dryer: /trockner|dryer|sèche-linge|secadora|asciugatrice/i,
    ac: /klimaanlage|air conditioning|climatisation|aire acondicionado|aria condizionata|\bairco/i,
    heating: /heizung|heating|chauffage|calefacción|riscaldamento|verwarming/i,
    elevator: /aufzug|fahrstuhl|elevator|(?<![\p{L}])(?<!ski[\s-])lift(?![\p{L}])|ascenseur|ascensor|ascensore/iu,
    pool: /\bpool\b(?!\s*(?:table|tisch|billard))|schwimmbad|piscine|piscina/i,
    fireplace: /kamin|fireplace|cheminée|chimenea|caminetto/i,
    sauna: /sauna/i,
    fridge: /(?<!mini[- ]?)kühlschrank|refrigerator|(?<!mini[- ]?)fridge|réfrigérateur|frigorífico|nevera|frigorifero/i,
    miniFridge: /minikühlschrank|mini[- ]?(?:fridge|kühlschrank)|minibar|kühlfach/i,
    freezer: /gefrierfach|gefrierschrank|tiefkühl\w*|freezer|congélateur|congelador/i,
    oven: /backofen|ofen\b|\boven\b|\b(?:le|un|du|au|de|d')\s?four\b|\bfour (?:à|électrique|encastrable)|horno|forno/i,
    stove: /\bherd\b|kochfeld|stove|cooktop|cuisinière|plaques? de cuisson|vitrocerámica|fornelli/i,
    dishwasher: /geschirrspüler|spülmaschine|dishwasher|lave-vaisselle|lavavajillas|lavastoviglie/i,
    microwave: /mikrowelle|microwave|micro-ondes|microondas/i,
    kitchenette: /kochnische|kitchenette|pantry|kochplatte|hot ?plate|plaque chauffante/i,
    basics: /öl,? salz|salz und pfeffer|gewürze|cooking basics|kochgrundlagen|oil,? salt|huile,? sel|aceite,? sal/i,
    coffeeTea: /kaffee und tee|tee und kaffee|coffee and tea|tea and coffee|café et thé/i,
    stepFree: /stufenlos\w*|ebenerdig\w*|barrierefrei\w*|step[- ]free|no stairs or steps|rollstuhlgerecht|wheelchair[- ]accessible|accès de plain-pied/i,
    wideDoor: /türbreite|breite tür\w*|wide (?:doorway|entrance|hallway)|(?:doorway|entrance)[^.\n]{0,20}(?:wider than|over) \d+|porte large/i,
    showerSeat: /duschsitz|duschhocker|duschstuhl|shower (?:chair|seat|bench)|siège de douche/i,
    grabBars: /haltegriff\w*|grab bars?|barres d'appui/i,
  };
  const COFFEE = [
    [/nespresso|kapselmaschine|kaffeekapsel|pod coffee|capsule|dolce gusto|tassimo|senseo|keurig/i, 'extras.coffee.capsule'],
    [/siebträger|espressomaschine|espresso machine|machine à expresso|cafetera express/i, 'extras.coffee.espresso'],
    [/vollautomat|kaffeevollautomat|bean[- ]to[- ]cup/i, 'extras.coffee.bean'],
    [/filterkaffee|filtermaschine|kaffeemaschine|drip coffee|coffee maker|cafetière filtre|cafetera de goteo/i, 'extras.coffee.filter'],
    [/french press|stempelkanne|cafetière à piston/i, 'extras.coffee.press'],
    [/moka|herdkanne|espressokocher|bialetti/i, 'extras.coffee.moka'],
    [/instant|löslich\w* kaffee|nescafé/i, 'extras.coffee.instant'],
  ];
  function features(t) {
    const out = {};
    for (const [k, re] of Object.entries(FEATURES)) if (present(t, re)) out[k] = true;
    if (present(t, /(?<![\p{L}\p{N}])A\/?C(?![\p{L}\p{N}])/u)) out.ac = true; // „AC“ nur großgeschrieben, wie in parse.js
    return out;
  }
  // R7-665: „keine Kaffeemaschine“ ist kein Treffer (present() wie bei der übrigen Ausstattung)
  const coffee = t => { const hit = COFFEE.find(([re]) => present(t, re)); return hit ? tr(hit[1]) : null; };
  // Küche in drei Stufen
  function kitchenLevel(f, t) {
    if (f.oven && (f.stove || f.dishwasher)) return 'full';
    if (f.kitchenette || (f.microwave && !f.stove && !f.oven)) return 'basic';
    if (/nur (?:eine )?mikrowelle|only (?:a )?microwave/i.test(S(t))) return 'basic';
    return f.stove || f.oven ? 'normal' : null;
  }

  // ---------- Hausregeln ----------
  const NOT_FOR_KIDS = /nicht (?:für|geeignet für) (?:kinder|kleinkinder|babys)|(?:kinder|kleinkinder)[^.\n]{0,20}nicht (?:geeignet|erlaubt|gestattet)|keine kinder|not suitable for (?:children|infants|kids)|no (?:children|kids)\b|children not allowed|ne convient pas aux enfants|no apto para niños|non adatto ai bambini/i;
  const NO_VISITORS = /keine (?:besucher|gäste von außen|externen gäste|zusätzlichen gäste)|besuch (?:ist )?nicht (?:erlaubt|gestattet)|no (?:visitors|outside guests|unregistered guests)|visiteurs (?:non autorisés|interdits)|no se permiten visitas/i;
  function minAge(t) { const m = S(t).match(/(?:mindestalter|gäste (?:ab|über)|nur (?:gäste )?(?:ab|über)|minimum age(?: of)?|guests (?:must be )?(?:over|at least|aged)|âge minimum(?: de)?|edad mínima(?: de)?)\s*:?\s*(\d{2})/i); const v = m ? +m[1] : null; return v && v >= 16 && v <= 35 ? v : null; }
  // R7-615: „no smoking allowed“, „kein Rauchen erlaubt“, „non-fumeurs“ sind Verbote
  const SMOKING_OK = /(?<!\b(?:no|non|not|kein|keine|nicht)[ -])(?:rauchen (?:ist )?(?:erlaubt|gestattet)|raucher willkommen|smoking (?:is )?(?:allowed|permitted)|fumeurs autorisés|se permite fumar|è consentito fumare)/i;
  const SMOKING_OUTSIDE = /(?:rauchen (?:ist )?(?:nur )?(?:erlaubt|gestattet)|smoking (?:is )?(?:only )?(?:allowed|permitted)) (?:only |nur )?(?:outside|outdoors|on the (?:balcony|terrace)|draußen|im freien|auf (?:dem balkon|der terrasse))/i;
  // Höchstzahl Tiere laut Regeln („max. 1 Haustier“), sonst null
  const PET_MAX = /(?:max(?:imal|\.)?|höchstens|up to|maximum(?: of)?)\s*(\d)\s*(?:haustier\w*|hund\w*|tier\w*|pets?|dogs?|animaux)/i;
  const petMax = t => { const m = S(t).match(PET_MAX); return m ? +m[1] : null; };
  function petLimits(t) {
    const s = S(t), out = [];
    if (/nur kleine? (?:hunde|haustiere|tiere)|small (?:dogs|pets) only|only small (?:dogs|pets)|petits chiens uniquement/i.test(s)) out.push(tr('extras.pet.small'));
    const max = petMax(s);
    if (max != null) out.push(tr('extras.pet.max', { n: max }));
    if (/keine katzen|no cats|pas de chats/i.test(s)) out.push(tr('extras.pet.nocats'));
    if (/keine hunde|no dogs|pas de chiens/i.test(s)) out.push(tr('extras.pet.nodogs'));
    return out;
  }
  const PET_FEE = /haustiergebühr|gebühr für (?:haus)?tiere|tierpauschale|pet fee|pet cleaning fee|frais (?:pour )?animaux|tarifa (?:por )?mascota/i;
  // Zeitraum und „pro Tier“ nur aus dem eigenen Satzteil, sonst zählt z. B. die Kurtaxe mit; „, pro Nacht“ gehört noch dazu
  const CLAUSE_END = /[\n;]|\.(?!\d)|(?:,(?!\d)|\+|\b(?:und|and|plus|sowie|zzgl\.?)\b)(?!\s*(?:pro|je|per)\b)/i;
  // R7-610: erst die Preisaufschlüsselung (dort steht der Betrag oft in der nächsten Zeile und ist im Gesamtpreis schon drin), sonst die Texte
  function petFee(text, book) {
    const lines = S(book).replace(/\n(?=\s*(?:\p{Sc}|(?:US|CA|AU|NZ|MX|HK|NT|[RACS])\$|Rs\.?|Rp|CHF|zł|Kč|Ft|kr|lei|лв\.?|[A-Z]{3})?\s*\d)/gu, ' ');
    const inBook = amountAfter(lines, PET_FEE, 40);
    if (inBook) return { ...inBook, included: true };
    const fee = amountAfter(text, PET_FEE, 40);
    if (!fee) return null;
    const m = S(text).match(PET_FEE), rest = S(text).slice(m.index + m[0].length, m.index + m[0].length + 60).split(CLAUSE_END)[0];
    return {
      ...fee,
      ...(/pro nacht|je nacht|\/\s*nacht|per night|\/\s*night|a night|par nuit|por noche/i.test(rest) ? { perNight: true } : {}),
      ...(/(?:pro|je) (?:haus)?(?:tier|hund|katze)|per (?:pet|dog|cat)|par animal|por mascota/i.test(rest) ? { perPet: true } : {}),
    };
  }
  // Allergie: Tiere leben in der Unterkunft, Teppich, Federbetten
  // „Gastgeber hat Hund“, „we have two cats“ („keinen Hund“ passt nicht, „Hundebett“ auch nicht)
  const OWNS_CAT = /(?:(?:gastgeber(?:in)?|host) (?:hat|has)|(?:wir haben|ich habe|we have|i have)) (?:(?:auch|also) )?(?:(?:einen?|zwei|drei|a|an|two|three|\d) )?(?:katzen?|kater|cats?)\b(?![ -](?:bed|bowl|flap))/i;
  const OWNS_DOG = /(?:(?:gastgeber(?:in)?|host) (?:hat|has)|(?:wir haben|ich habe|we have|i have)) (?:(?:auch|also) )?(?:(?:einen?|zwei|drei|a|an|two|three|\d) )?(?:hunde?|hündin|dogs?)\b(?![ -](?:bed|bowl|friendly))/i;
  const ALLERGY = [
    [/(?:katze|kater)\s+(?:lebt|wohnt)|(?:unsere?|meine?)\s+katzen?\b|cat lives|resident cat|(?:our|my) cats?\b|chat vit/i, 'extras.allergy.cat'],
    [/(?:hund)\s+(?:lebt|wohnt)|(?:unser|mein)\s+hund\b|dog lives|resident dog|(?:our|my) dogs?\b|chien vit/i, 'extras.allergy.dog'],
    [/teppichboden|teppiche\b|carpet(?:ed|ing)?\b|moquette/i, 'extras.allergy.carpet'],
    [/federbett\w*|daunen\w*|feather (?:duvet|pillows?)|down (?:duvet|comforter|pillows?)|couette en plumes/i, 'extras.allergy.feather'],
  ];
  const OWNED = { 'extras.allergy.cat': OWNS_CAT, 'extras.allergy.dog': OWNS_DOG };
  const allergy = t => ALLERGY.filter(([re, k]) => re.test(S(t)) || OWNED[k]?.test(S(t))).map(([, k]) => tr(k));
  // Regel-Dichte: Zeilen bzw. Sätze der Hausregeln
  const ruleCount = t => S(t).split(/\n|(?<=[.!])\s+/).map(x => x.trim()).filter(x => x.length >= 6).length;

  // ---------- Gastgeber ----------
  // R7-671: Sprachnamen (wie Airbnb sie je Seitensprache schreibt) → Kennung, aus Intl statt eigener Liste
  const LANG_CODES = 'de en fr es it pt nl pl ru uk tr ar zh ja ko da sv no fi cs sk hu el he hi ro bg hr sr sl ca'.split(' ');
  const baseLang = c => S(c).toLowerCase().split('-')[0].replace(/^n[bn]$/, 'no');
  let langNames;
  function langCode(name) {
    if (!langNames) {
      langNames = new Map([['mandarin', 'zh'], ['kantonesisch', 'zh'], ['cantonese', 'zh']]);
      for (const loc of ['de', 'en', 'fr', 'es', 'it', 'pt', 'nl', 'pl', 'da', 'sv', 'nb', 'fi', 'cs', 'el', 'tr']) {
        const dn = new Intl.DisplayNames([loc], { type: 'language' });
        for (const c of LANG_CODES) langNames.set(dn.of(c).toLowerCase(), c);
      }
    }
    return langNames.get(S(name).trim().toLowerCase()) || null;
  }
  // Nur wenn JEDE Gastgeber-Sprache erkannt ist und keine zu deinen passt (Unbekanntes könnte passen). null = keine Aussage
  function hostLangGap(host, mine) {
    const codes = (host || []).map(langCode), own = [...new Set((mine || []).map(baseLang).filter(Boolean))];
    if (!codes.length || !own.length || codes.some(c => !c || own.includes(c))) return null;
    const dn = new Intl.DisplayNames([I18n.lang()], { type: 'language' });
    return jn(own.map(c => dn.of(c)));
  }
  function hostExtra(t) {
    const s = S(t);
    const listings = s.match(/(\d{1,4})\s*(?:unterkünfte|inserate|listings|annonces|alojamientos|annunci)\b/i);
    const lives = s.match(/(?:lebt in|wohnt in|lives in|vit à|vive en|vive a)\s+([\p{L}][\p{L} .'-]{1,40}?)(?=[\n,.;]|$)/iu);
    const langs = s.match(/(?:spricht|speaks|parle|habla|parla)\s+([\p{L}][\p{L}, ]{1,80}?)(?=[\n.;]|$)/iu);
    return {
      listings: listings ? +listings[1] : null,
      livesIn: lives ? lives[1].trim() : null,
      languages: langs ? langs[1].split(/,|\bund\b|\band\b|\bet\b|\by\b|\be\b/).map(x => x.trim()).filter(x => x.length >= 3).slice(0, 6) : [],
      notVerified: /identität nicht (?:verifiziert|bestätigt)|identity not verified|not (?:yet )?verified|identité non vérifiée/i.test(s),
    };
  }

  // ---------- Sonstiges ----------
  const LICENSE = /(?:registriernummer|registrierungsnummer|lizenz(?:nummer)?|genehmigungsnummer|registration (?:number|no\.?)|licen[cs]e (?:number|no\.?)|policy number|numéro d['’]enregistrement|número de registro|n(?:úmero)? de licencia|codice identificativo|registrierungsdaten|registration details|(?<![A-Za-z])(?:CIN|CIR|AMA)(?![A-Za-z]))\s*[:#]?\s*([A-Z0-9][A-Z0-9/._-]{3,30})/i;
  // Nummern, die oft ohne Stichwort dastehen: Barcelona (HUTB), Lissabon/Porto (…/AL), Berlin, Amsterdam
  const LICENSE_BARE = /\b(HUTB-?\d{4,6}|\d{1,6}\/AL|\d{2}\/Z\/(?:AZ|NA)\/\d{4,6}(?:-\d{2})?|0363(?: ?[0-9A-F]{4}){4})\b/i;
  const license = t => { const m = S(t).match(LICENSE); return m && /\d/.test(m[1]) ? m[1] : S(t).match(LICENSE_BARE)?.[1] || null; };
  // R7-616: Städte mit Registrierpflicht für Kurzzeitvermietung (Stand 2026-12, ohne Gewähr; bei Änderungen hier pflegen)
  const LICENSE_CITIES = /^(?:paris|barcelona|amsterdam|berlin|lisbon|lisboa|lissabon|porto|oporto|rom|rome|roma|florence|florenz|firenze|venice|venedig|venezia|milan|mailand|milano|athens|athen|athina)$/i;
  // Stadtname aus dem Inserat („Paris, Île-de-France“), sonst null
  const licenseCity = names => [].concat(names || []).map(n => S(n).split(',')[0].trim()).find(n => LICENSE_CITIES.test(n)) || null;
  const GREEN = [[/ökostrom|grüner strom|green (?:energy|electricity)|renewable energy|énergie verte/i, 'extras.green.power'], [/solar\w*|photovoltaik|solar panels?|panneaux solaires/i, 'extras.green.solar'],
    [/wärmepumpe|heat pump|pompe à chaleur/i, 'extras.green.heatpump'], [/mülltrennung|recycling|tri sélectif|reciclaje/i, 'extras.green.recycling']];
  const greenClaims = t => GREEN.filter(([re]) => re.test(S(t))).map(([, k]) => tr(k));
  const SUPERLATIVE = /atemberaubend\w*|einzigartig\w*|traumhaft\w*|oase|paradies\w*|perle|juwel|unvergesslich\w*|spektakulär\w*|fantastisch\w*|exklusiv\w*|luxuriös\w*|wunderschön\w*|stunning|breathtaking|unique|oasis|paradise|gem\b|unforgettable|spectacular|amazing|gorgeous|magnifique|exceptionnel\w*|impresionante|espectacular/giu;
  function superlatives(t) { const s = S(t); const n = (s.match(SUPERLATIVE) || []).length; const words = s.split(/\s+/).filter(Boolean).length; return { count: n, words, share: words ? n / words : 0 }; }

  // Tageslänge (Sonnenaufgang bis -untergang) aus Breitengrad und Datum, Standardformel mit −0,833° Horizont
  function dayLength(lat, date) {
    const d = new Date(date);
    if (lat == null || !isFinite(lat) || isNaN(d)) return null;
    const start = Date.UTC(d.getUTCFullYear(), 0, 0);
    const N = Math.floor((Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()) - start) / 864e5);
    const rad = Math.PI / 180;
    const decl = 23.44 * rad * Math.sin(2 * Math.PI * (284 + N) / 365);
    const phi = lat * rad;
    const cosH = (Math.sin(-0.833 * rad) - Math.sin(phi) * Math.sin(decl)) / (Math.cos(phi) * Math.cos(decl));
    if (cosH <= -1) return 24;
    if (cosH >= 1) return 0;
    return 2 * Math.acos(cosH) / rad / 15;
  }

  // R7-589/590: Zeitzone des Reiseziels nur im Umkreis von 60 km um eine Stadt der Tabelle, sonst null (nie aus dem Längengrad raten)
  const ZONES = [
    ['Europe/Berlin', [52.52, 13.4], [53.55, 9.99], [48.14, 11.58], [50.94, 6.96], [50.11, 8.68], [48.78, 9.18], [51.34, 12.37], [51.05, 13.74]],
    ['Europe/Vienna', [48.21, 16.37], [47.81, 13.04], [47.27, 11.39]],
    ['Europe/Zurich', [47.38, 8.54], [46.2, 6.14], [46.95, 7.45]],
    ['Europe/Amsterdam', [52.37, 4.9], [51.92, 4.48]],
    ['Europe/Brussels', [50.85, 4.35], [51.22, 4.4]],
    ['Europe/Paris', [48.86, 2.35], [43.3, 5.37], [43.7, 7.27], [45.76, 4.84], [44.84, -0.58]],
    ['Europe/London', [51.51, -0.13], [55.95, -3.19], [53.48, -2.24]],
    ['Europe/Dublin', [53.35, -6.26]],
    ['Europe/Lisbon', [38.72, -9.14], [41.15, -8.61], [37.02, -7.93]],
    ['Atlantic/Madeira', [32.65, -16.91]],
    ['Atlantic/Canary', [28.12, -15.43], [28.46, -16.25]],
    ['Europe/Madrid', [40.42, -3.7], [41.39, 2.17], [39.47, -0.38], [36.72, -4.42], [39.57, 2.65], [37.39, -5.99], [38.91, 1.43], [43.26, -2.93]],
    ['Europe/Rome', [41.9, 12.5], [43.77, 11.25], [44.49, 11.34], [40.85, 14.27], [45.46, 9.19], [45.44, 12.32], [38.12, 13.36], [37.5, 15.09]],
    ['Europe/Prague', [50.08, 14.44]],
    ['Europe/Budapest', [47.5, 19.04]],
    ['Europe/Warsaw', [52.23, 21.01], [50.06, 19.94], [54.35, 18.65]],
    ['Europe/Copenhagen', [55.68, 12.57]],
    ['Europe/Stockholm', [59.33, 18.07]],
    ['Europe/Oslo', [59.91, 10.75]],
    ['Europe/Helsinki', [60.17, 24.94]],
    ['Atlantic/Reykjavik', [64.15, -21.94]],
    ['Europe/Athens', [37.98, 23.73], [35.34, 25.13], [36.43, 28.22]],
    ['Europe/Istanbul', [41.01, 28.98], [36.89, 30.71]],
    ['Europe/Zagreb', [45.81, 15.98], [43.51, 16.44], [42.65, 18.09]],
    ['Europe/Ljubljana', [46.06, 14.51]],
    ['Europe/Bucharest', [44.43, 26.1]],
    ['Europe/Sofia', [42.7, 23.32]],
    ['Europe/Belgrade', [44.79, 20.45]],
    ['Europe/Tallinn', [59.44, 24.75]],
    ['Europe/Riga', [56.95, 24.11]],
    ['Europe/Vilnius', [54.69, 25.28]],
    ['Europe/Malta', [35.9, 14.51]],
    ['Asia/Nicosia', [34.92, 33.62], [34.78, 32.42]],
    ['America/New_York', [40.71, -74.01], [42.36, -71.06], [25.76, -80.19], [38.91, -77.04], [28.54, -81.38]],
    ['America/Chicago', [41.88, -87.63], [29.95, -90.07], [30.27, -97.74]],
    ['America/Denver', [39.74, -104.99]],
    ['America/Los_Angeles', [34.05, -118.24], [37.77, -122.42], [32.72, -117.16], [36.17, -115.14], [47.61, -122.33]],
    ['America/Toronto', [43.65, -79.38], [45.5, -73.57]],
    ['America/Vancouver', [49.28, -123.12]],
    ['America/Mexico_City', [19.43, -99.13]],
    ['America/Cancun', [21.16, -86.85], [20.21, -87.47]],
    ['America/Bogota', [4.71, -74.07], [6.24, -75.58]],
    ['America/Lima', [-12.05, -77.04]],
    ['America/Argentina/Buenos_Aires', [-34.6, -58.38]],
    ['America/Sao_Paulo', [-23.55, -46.63], [-22.91, -43.17]],
    ['Africa/Casablanca', [31.63, -7.99]],
    ['Africa/Cairo', [30.04, 31.24]],
    ['Africa/Johannesburg', [-33.92, 18.42], [-26.2, 28.05]],
    ['Asia/Dubai', [25.2, 55.27]],
    ['Asia/Jerusalem', [32.09, 34.78]],
    ['Asia/Bangkok', [13.76, 100.5], [18.79, 98.99], [7.88, 98.39]],
    ['Asia/Singapore', [1.35, 103.82]],
    ['Asia/Makassar', [-8.65, 115.14], [-8.51, 115.26]],
    ['Asia/Ho_Chi_Minh', [10.82, 106.63]],
    ['Asia/Hong_Kong', [22.32, 114.17]],
    ['Asia/Tokyo', [35.68, 139.69], [34.69, 135.5], [35.01, 135.77]],
    ['Asia/Seoul', [37.57, 126.98]],
    ['Australia/Sydney', [-33.87, 151.21]],
    ['Australia/Melbourne', [-37.81, 144.96]],
    ['Pacific/Auckland', [-36.85, 174.76]],
  ];
  function placeZone(lat, lon) {
    if (!Number.isFinite(lat) || !Number.isFinite(lon)) return null;
    let best = null, bd = 60e3;
    for (const [zone, ...pts] of ZONES) for (const [a, o] of pts) { const d = distM({ lat, lon }, { lat: a, lon: o }); if (d <= bd) { best = zone; bd = d; } }
    return best;
  }
  // Abstand der Zone zu UTC in Minuten am Zeitpunkt ms
  function zoneOffset(zone, ms) {
    const p = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: zone, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric' }).formatToParts(new Date(ms)).map(x => [x.type, +x.value]));
    return Math.round((Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute) - Math.floor(ms / 6e4) * 6e4) / 6e4);
  }
  const zoneClock = (zone, ms) => new Intl.DateTimeFormat(I18n.locale(), { timeZone: zone, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(new Date(ms));
  // Sonnenuntergang am Ort als Zeitpunkt (UTC ms): Sonnenmittag mit Zeitgleichung plus halbe Tageslänge; null bei Polartag/-nacht
  function sunset(lat, lon, date) {
    const h = dayLength(lat, date), day = Date.parse(String(date).slice(0, 10));
    if (h == null || h <= 0 || h >= 24 || !Number.isFinite(lon)) return null;
    const N = Math.round((day - Date.UTC(new Date(day).getUTCFullYear(), 0, 0)) / 864e5), B = 2 * Math.PI * (N - 81) / 364;
    const eot = 9.87 * Math.sin(2 * B) - 7.53 * Math.cos(B) - 1.5 * Math.sin(B);
    return day + (12 - lon / 15 - eot / 60 + h / 2) * 36e5;
  }
  // „9 Uhr zu Hause ist dort …“ und Zeitumstellung zwischen An- und Abreise (bei dir oder dort)
  function timeZoneNotes(home, there, checkin, nights) {
    const out = [], day = Date.parse(String(checkin || '').slice(0, 10));
    if (!home || !there || !Number.isFinite(day)) return out;
    try {
      const nine = day + 9 * 36e5 - zoneOffset(home, day + 9 * 36e5) * 6e4;
      const diff = zoneOffset(there, nine) - zoneOffset(home, nine);
      if (diff) {
        const local = 540 + diff, shift = local < 0 ? tr('extras.tz.prevDay') : local >= 1440 ? tr('extras.tz.nextDay') : '';
        out.push(tr('extras.tz.nine', { time: zoneClock(there, nine), shift }));
      }
      for (let i = 1; i <= Math.min(nights || 0, 60); i++) {
        const a = day + (i - 0.5) * 864e5, b = a + 864e5;
        const thereMoves = zoneOffset(there, a) !== zoneOffset(there, b), homeMoves = zoneOffset(home, a) !== zoneOffset(home, b);
        if (!thereMoves && !homeMoves) continue;
        out.push(tr('extras.tz.dst.' + (thereMoves && homeMoves ? 'both' : thereMoves ? 'there' : 'home'), { date: I18n.date(day + i * 864e5, { day: 'numeric', month: 'long', timeZone: 'UTC' }) }));
        break;
      }
    } catch {} // unbekannte Zone: keine Aussage
    return out;
  }

  // R7-632: helle Nächte (hoher Norden bzw. tiefer Süden im Sommer): Verdunkelung vorschlagen
  const brightNights = (lat, date) => dayLength(lat, date) > 17;

  // Was die Beschreibung verspricht (für „Inserat sagt X, Gäste sagen Y“)
  // [Kennung, Muster der Beschreibung, widersprechende Warnungen (Kennungen aus hints.js)]
  const CLAIMS = [['quiet', /\bruhig\w*|quiet|calme|tranquil/i, ['laut', 'thinwalls', 'Baustelle', 'earplugs', 'ruhig', 'Klimaanlage laut']],
    ['wifi', /schnell\w* (wlan|internet|wifi)|fast (wifi|internet)|glasfaser|fibre|fiber/i, ['WLAN', 'WLAN defekt']],
    ['clean', /blitzsauber|sehr sauber|spotless|impeccably clean/i, ['schmutzig', 'Geruch/Feuchtigkeit', 'Ungeziefer', 'sauber']],
    ['bright', /lichtdurchflutet|sehr hell|bright|lumineux|luminoso/i, ['dunkel']]];
  const hintsApi = () => root.StayMatchHints || (require('./hints.js'), root.StayMatchHints);
  const claimLabel = id => tr('extras.claim.' + id);
  const claims = t => CLAIMS.filter(([, re]) => re.test(S(t))).map(([id]) => claimLabel(id));
  // Abgleich mit den Bewertungs-Stichworten
  function claimConflicts(cl, hints) {
    // gespeicherte Labels können in der anderen Sprache entstanden sein: Id oder Label (de/en) erkennen
    const find = l => CLAIMS.find(x => x[0] === l || claimLabel(x[0]) === l || I18n.DICT.de['extras.claim.' + x[0]] === l || I18n.DICT.en['extras.claim.' + x[0]] === l);
    return (cl || []).map(l => { const c = find(l); const bad = c && hints?.length ? hintsApi().findWarning(hints, c[2]) : null; return bad ? tr('extras.claimConflict', { claim: l, guests: bad.replace(/^⚠️\s*/, '') }) : null; }).filter(Boolean);
  }

  // ---------- Steckdosen (R7-598) ----------
  // Stand 2026-12, aus Websuche-Treffern zu Länder-Übersichten (u. a. worldstandards.eu, awayguides.com); iec.ch nicht geprüft.
  // Nur Länder, bei denen die Treffer übereinstimmten. adapter: 'yes' = EU-Stecker passen nicht, 'flat' = nur flache Eurostecker.
  // [Steckertypen, Volt, adapter, erkannte Ländernamen, erkannte Städte]
  const PLUGS = {
    GB: ['G', 230, 'yes', /^(?:united kingdom|uk|großbritannien|vereinigtes königreich)$/, /^(?:london|manchester|edinburgh)$/],
    IE: ['G', 230, 'yes', /^(?:ireland|irland)$/, /^(?:dublin)$/],
    CH: ['C/J', 230, 'flat', /^(?:switzerland|schweiz)$/, /^(?:zurich|zürich)$/],
    IT: ['C/F/L', 230, 'flat', /^(?:italy|italien)$/, /^(?:rom|roma|rome|bologna)$/],
    US: ['A/B', 120, 'yes', /^(?:united states|usa|vereinigte staaten)$/, /^(?:new york|los angeles|san francisco)$/],
    CA: ['A/B', 120, 'yes', /^(?:canada|kanada)$/, /^(?:toronto|vancouver)$/],
    MX: ['A/B', 127, 'yes', /^(?:mexico|mexiko)$/, /^(?:mexico city|mexiko-stadt)$/],
    JP: ['A/B', 100, 'yes', /^(?:japan)$/, /^(?:tokyo|tokio|kyoto|osaka)$/],
    AU: ['I', 230, 'yes', /^(?:australia|australien)$/, /^(?:sydney|melbourne)$/],
    NZ: ['I', 230, 'yes', /^(?:new zealand|neuseeland)$/, /^(?:auckland)$/],
  };
  const lc = v => S(v).trim().toLowerCase();
  // Land (Kürzel oder Name) geht vor; ohne Land hilft eine bekannte Stadt. Unbekannt oder EU-Stecker passen: null
  function plugInfo(country, city) {
    const c = lc(country), town = lc(city);
    const code = c ? Object.keys(PLUGS).find(k => k.toLowerCase() === c || PLUGS[k][3].test(c))
      : Object.keys(PLUGS).find(k => PLUGS[k][4].test(town));
    return code ? { type: PLUGS[code][0], volt: PLUGS[code][1], adapter: PLUGS[code][2] } : null;
  }

  // R7-631: Ruhe-Indizien in der Beschreibung (Plus). Verneinungen fängt present() ab.
  const QUIET_SIGNS = [
    ['yard', /(?:schlafzimmer|zimmer)[^.\n]{0,30}?(?:zum|in den|zur)\s+(?:\w+\s+)?(?:innen|hinter)?hof|hofseitig|(?:bedrooms?|rooms?)[^.\n]{0,30}?(?:courtyard|back of the building)|courtyard[- ]facing|chambre[^.\n]{0,20}?(?:sur|côté) (?:la )?cour|habitación[^.\n]{0,20}?(?:al|que da al) patio|camera[^.\n]{0,30}?cortile/i],
    ['windows', /schallisoliert\w*|schallschutz\w*|schalldicht\w*|soundproof\w*|sound[- ]insulated|insonoris\w*|insonorizad\w*|insonorizzat\w*|geluidsdicht\w*/i],
  ];
  const quietSigns = t => QUIET_SIGNS.filter(([, re]) => present(t, re)).map(([id]) => id);

  // R7-586: „5 Minuten zur U-Bahn“, „Metro direkt um die Ecke“ (nur Angaben des Inserats, höchstens 10 Minuten)
  const NEAR_STATION = /\b(?:[1-9]|10)\s*(?:geh)?min(?:ute[ns]?|\.)?(?![\p{L}])[^.\n]{0,30}?(?:u-bahn|s-bahn|metro\w*|tram\w*|straßenbahn|bahnhof|haltestelle|station|subway|underground|tube|métro|gare|estación|stazione)|(?:u-bahn|s-bahn|metro\w*|tram\w*|straßenbahn|bahnhof|haltestelle|station|subway|underground|tube|métro|gare|estación|stazione)[^.\n]{0,30}?(?:um die ecke|vor der (?:haus)?tür|direkt (?:nebenan|am haus)|around the corner|on (?:the|your) doorstep|(?<!\d)(?:[1-9]|10)[- ]min)/iu;

  // R7-589: Schlüsselbox (nicht „caja de seguridad“, das ist ein Tresor)
  const LOCKBOX = /schlüssel(?:box|safe|tresor)|lock ?box|key ?(?:box|safe)|boîte à clés|caja de llaves|cassetta (?:delle )?chiavi/i;

  // I-296: Lärmquellen der Lage laut Beschreibung. „an der Hauptstraße“ zählt nur mit Bezug zur Unterkunft, nicht „Läden an der Hauptstraße“.
  const NOISE_SPOTS = [
    ['road', /(?:wohnung|apartment|unterkunft|haus|studio|zimmer|schlafzimmer|fenster|liegt|gelegen|befindet sich)[^.!?\n]{0,40}?(?<!nicht )(?<![\p{L}])(?:an|zu|zur) (?:(?:einer|der) )?(?:(?:viel ?befahrenen|belebten|großen|lauten) )?(?:haupt(?:verkehrs)?straße\b|viel ?befahrenen straße)|(?:apartment|flat|room|bedroom|house|studio|windows?|located|situated|overlooks|faces)[^.!?\n]{0,40}?(?<!not )(?:on|facing|overlooking|overlooks|faces) (?:a |the )?(?:main|busy) (?:road|street)/iu],
    ['bar', /(?<![\p{L}])(?<!nicht )(?:direkt )?über (?:einer|der|einem|dem|unserer|unserem) (?:bar\b|kneipe|restaurant|club\b|nachtclub|disco|diskothek|pub\b)|(?:apartment|flat|room|studio|located|situated)[^.!?\n]{0,30}?(?<!not )above (?:a|the|our) (?:bar|pub|restaurant|club|nightclub)\b/iu],
    ['nightlife', /(?:mitten )?im (?:ausgeh|party|kneipen)viertel|in the (?:heart|middle) of the (?:nightlife|party district)/i],
  ];
  const noiseSpots = t => NOISE_SPOTS.filter(([, re]) => present(t, re)).map(([id]) => id);

  // I-298: im Inserat genanntes WLAN-Tempo („WLAN 250 Mbit/s“, „1 Gbit“) in Mbit/s; nicht genannt = null. MB/s (Megabyte) zählt nicht.
  function wifiMbps(t) {
    const m = S(t).match(/(?<![\d.,])(\d{1,4})(?:[.,]\d+)?\s*(g|m)(?:bit(?:\/s|ps)?|bps|egabits?)(?![\p{L}])/iu);
    return m ? +m[1] * (m[2].toLowerCase() === 'g' ? 1000 : 1) || null : null;
  }
  const SLOW_WIFI = 25; // darunter wird Videotelefonie zu zweit eng (grobe Faustregel)

  const ATTIC = /dachgeschoss|dachwohnung|\battic\b|top[- ]floor|sous les toits|\bático\b|mansarda/i; // R7-637

  // ---------- Alles auf einmal für die Unterkunftsseite ----------
  // sec: { desc, rules, amen, safety, host, book }  (reine Texte)
  // R7-641: Mindestaufenthalt aus Hausregeln, Beschreibung oder Buchungsbereich (nur Angaben von 2 bis 30 Nächten)
  function minNights(text) {
    const m = S(text).match(/(?:mindestaufenthalt|mindestbuchung|mindestens|minimum stay|min(?:imum|\.)? of|séjour minimum|estancia mínima|soggiorno minimo)(?:\s+(?:von|of|beträgt|is|de|di))?[\s:]*(?<!\d)(\d{1,2})\s*(?:nächte|nachte|nights?|nuits?|noches?|notti)/i)
      || S(text).match(/(?<!\d)(\d{1,2})[\s-]*(?:nächte|nights?)\s+(?:mindestaufenthalt|minimum)/i);
    const n = m ? +m[1] : 0;
    return n >= 2 && n <= 30 ? n : null;
  }

  function roomExtras(sec = {}) {
    const all = [sec.desc, sec.rules, sec.amen].map(S).join('\n');
    const f = features(S(sec.amen) + '\n' + S(sec.desc));
    // Außenkamera und Lärmsensor stehen oft nur unter „Sicherheit“ oder in den Hausregeln
    const safety = all + '\n' + S(sec.safety);
    for (const k of ['camera', 'noiseSensor']) if (present(safety, FEATURES[k])) f[k] = true;
    return {
      features: f, kitchen: kitchenLevel(f, all), coffee: coffee(all),
      minNights: minNights(all + '\n' + S(sec.book)), deposit: deposit(all), extraGuest: extraGuestFee(all + '\n' + S(sec.book)), onSite: onSiteCosts(all), chores: checkoutChores(S(sec.rules) + '\n' + S(sec.desc)),
      fees: fees(sec.book), parking: parkingInfo(all), passRoom: PASS_ROOM.test(all), hostNear: HOST_NEAR.test(all), floors: FLOORS.test(all), loft: LOFT.test(all), openPool: OPEN_POOL.test(all), openBalcony: OPEN_BALCONY.test(all),
      seats: diningSeats(all), dishes: dishesFor(all), bedWidth: bedWidth(all), area: area(all) || sqft(all), floor: floorInfo(sec.desc),
      notForKids: NOT_FOR_KIDS.test(S(sec.rules)), noVisitors: NO_VISITORS.test(S(sec.rules)), minAge: minAge(sec.rules), smokingOk: SMOKING_OK.test(S(sec.rules)), smokingOutside: SMOKING_OUTSIDE.test(S(sec.rules)),
      petLimits: petLimits(sec.rules), petMax: petMax(sec.rules), petFee: petFee(all, sec.book), allergy: allergy(S(sec.desc) + '\n' + S(sec.rules)), rules: ruleCount(sec.rules),
      host: hostExtra(sec.host), license: license(all), green: greenClaims(all), superlatives: superlatives(sec.desc),
      amenRead: !!S(sec.amen).trim(), descRead: !!S(sec.desc).trim(), claims: claims(sec.desc), station: present(sec.desc, NEAR_STATION), lockbox: present(all, LOCKBOX), quiet: quietSigns(sec.desc), noise: noiseSpots(sec.desc), wifiMbps: wifiMbps([sec.amen, sec.desc].map(S).join('\n')), attic: present(sec.desc, ATTIC),
      basement: new RegExp(hintsApi().BASEMENT, 'i').test(S(sec.desc)), // R7-593
      pets: petsOk([sec.rules, sec.amen, sec.desc].map(S).join('\n')),
    };
  }

  // R6-129: Haustiere erlaubt? Verbot zuerst („keine Haustiere erlaubt“ passt auf beide Muster); nichts gesagt = unbekannt
  function petsOk(text) {
    const r = P.houseRules(text);
    return r.noPets ? false : r.petsAllowed ? true : null;
  }

  const TROPIC_LAT = 30;
  // Kalte Jahreszeit (Kamin, Sauna, Außenpool)? lat: Breitengrad (Vorzeichen = Halbkugel), month 1–12. Tropen: nie.
  function isColdSeason(lat, month) {
    if (!month || lat == null || Math.abs(lat) <= TROPIC_LAT) return lat == null ? [10, 11, 12, 1, 2, 3].includes(month) : false;
    return (lat < 0 ? [4, 5, 6, 7, 8, 9] : [10, 11, 12, 1, 2, 3]).includes(month);
  }
  // R7-668: Sommer am Reiseziel (Grill vorschlagen)? Tropen: ohne Jahreszeiten, also nie. Ohne Breite wie Nordhalbkugel.
  function isSummer(lat, month) {
    if (!month || (lat != null && Math.abs(lat) <= TROPIC_LAT)) return false;
    return (lat < 0 ? [12, 1, 2] : [6, 7, 8]).includes(month);
  }
  // R7-633: grobe Klimatabelle [Breite, Länge, heiße Monate, kalte Monate] (Richtwerte, keine Messdaten).
  // heiß: Tageshöchstwert im Mittel etwa ab 28 °C (Klimaanlage wichtig), kalt: etwa bis 10 °C (Heizung wichtig)
  const HOT = { south: [6, 7, 8, 9], summer: [6, 7, 8], peak: [7, 8] }, COLD = { short: [12, 1], mid: [12, 1, 2], long: [11, 12, 1, 2], north: [11, 12, 1, 2, 3], far: [10, 11, 12, 1, 2, 3, 4] };
  const CLIMATE = [
    [37.39, -5.99, HOT.south], [37.89, -4.78, HOT.south], [37.98, 23.73, HOT.south], // Sevilla, Córdoba, Athen
    [40.42, -3.70, HOT.summer, COLD.short], [41.90, 12.50, HOT.summer], [43.77, 11.25, HOT.summer], [44.49, 11.34, HOT.summer, COLD.short], // Madrid, Rom, Florenz, Bologna
    [41.39, 2.17, HOT.peak], [39.47, -0.38, HOT.peak], [36.72, -4.42, HOT.peak], [39.57, 2.65, HOT.peak], [38.72, -9.14, HOT.peak], // Barcelona, Valencia, Málaga, Palma, Lissabon
    [40.85, 14.27, HOT.peak], [43.30, 5.37, HOT.peak], [43.70, 7.27, HOT.peak], [42.65, 18.09, HOT.peak], // Neapel, Marseille, Nizza, Dubrovnik
    [45.46, 9.19, HOT.peak, COLD.short], [45.44, 12.32, HOT.peak, COLD.short], [41.01, 28.98, HOT.peak, [1, 2]], [47.50, 19.04, HOT.peak, COLD.long], // Mailand, Venedig, Istanbul, Budapest
    [48.86, 2.35, [], COLD.mid], [51.51, -0.13, [], COLD.mid], [50.94, 6.96, [], COLD.mid], // Paris, London, Köln
    [48.21, 16.37, [], COLD.long], [47.38, 8.54, [], COLD.long], [50.85, 4.35, [], COLD.long], [51.22, 4.40, [], COLD.long], // Wien, Zürich, Brüssel, Antwerpen
    [50.08, 14.44, [], COLD.north], [52.52, 13.40, [], COLD.north], [53.55, 9.99, [], COLD.north], [48.14, 11.58, [], COLD.north], // Prag, Berlin, Hamburg, München
    [52.23, 21.01, [], COLD.north], [50.06, 19.94, [], COLD.north], [47.81, 13.04, [], COLD.north], [52.37, 4.90, [], COLD.north], // Warschau, Krakau, Salzburg, Amsterdam
    [53.35, -6.26, [], COLD.north], [55.95, -3.19, [], COLD.north], // Dublin, Edinburgh
    [55.68, 12.57, [], COLD.far], [59.33, 18.07, [], COLD.far], [59.91, 10.75, [], COLD.far], [60.17, 24.94, [], COLD.far], // Kopenhagen, Stockholm, Oslo, Helsinki
  ];
  // → 'ac' (heißer Monat), 'heating' (kalter Monat) oder null; nur im Umkreis von 30 km um eine Stadt der Tabelle
  function climateNeed(lat, lon, month) {
    if (!Number.isFinite(lat) || !Number.isFinite(lon) || !month) return null;
    const c = CLIMATE.find(([a, o]) => distM({ lat, lon }, { lat: a, lon: o }) <= 30e3);
    return c?.[2]?.includes(month) ? 'ac' : c?.[3]?.includes(month) ? 'heating' : null;
  }

  // R7-639: grobe Kästen um Bergregionen mit Skigebieten [Breite von, bis, Länge von, bis]
  const MOUNTAINS = [[45.0, 47.8, 5.8, 14.5], [42.2, 43.2, -1.0, 2.5], [49.0, 49.8, 19.3, 20.6]]; // Alpen, Pyrenäen, Tatra
  const inMountains = (lat, lon) => MOUNTAINS.some(([a, b, c, d]) => lat >= a && lat <= b && lon >= c && lon <= d);

  // Aus den gelesenen Merkmalen werden Hinweise für deine Reise.
  // ctx: { people, children, infants, pets, nights, checkin (YYYY-MM-DD), lat, wishes, total (Reisepreis), currency, pro, superhost, responseTime, ownBed, myLangs (Browser-Sprachen) }
  // → { warn: [] (wichtig, sichtbar), show: [] (sichtbar, ohne Warnung), info: [] (in „Mehr Hinweise“), plus: [] }
  function roomNotes(x, ctx = {}) {
    const warn = [], show = [], info = [], plus = [];
    if (!x) return { warn, show, info, plus };
    const f = x.features || {};
    const people = ctx.people || 0, kids = (ctx.children || 0) + (ctx.infants || 0);
    const month = ctx.checkin ? +String(ctx.checkin).slice(5, 7) : null;
    const south = ctx.lat != null && ctx.lat < 0;
    // In den Tropen (|Breite| ≤ 30°) gibt es keine „kalte Jahreszeit“ im Sinn des Hinweises
    const seasonal = ctx.lat == null || Math.abs(ctx.lat) > TROPIC_LAT;
    const summer = month && (south ? [12, 1, 2] : [6, 7, 8]).includes(month);
    const winter = seasonal && month && (south ? [5, 6, 7, 8, 9] : [11, 12, 1, 2, 3]).includes(month);
    const cur = ctx.currency || x.fees?.currency || null;
    // Preis
    if (x.deposit) info.push(tr('extras.deposit', { amount: money(x.deposit.amount, x.deposit.currency) }));
    const eg = extraGuestCost(x.extraGuest, people, ctx.nights);
    if (eg) warn.push(tr('extras.eg.warn', { amount: money(eg, x.extraGuest.currency), people, from: x.extraGuest.included + 1, night: x.extraGuest.perNight ? tr('extras.eg.perNight') : '' }));
    else if (x.extraGuest && x.extraGuest.included == null) info.push(tr('extras.eg.info', { amount: money(x.extraGuest.amount, x.extraGuest.currency) }));
    if (x.onSite?.length) warn.push(tr('extras.onsite.warn', { list: jn(x.onSite) }));
    const share = feeShare(x.fees, ctx.total);
    if (share != null && ctx.nights && ctx.nights <= 2) (share >= 0.25 ? warn : info).push(tr('extras.share', { pct: Math.round(share * 100) }));
    // R7-513: nur bei hoher Reinigungsgebühr (ab 10 % des Reisepreises; ohne Reisepreis zählt jede)
    const highCleaning = x.fees?.cleaning && (!ctx.total || x.fees.cleaning / ctx.total >= 0.1);
    if (highCleaning && x.chores?.length >= 2) warn.push(tr('extras.cleanChores', { amount: money(x.fees.cleaning, cur), list: jn(x.chores) }));
    else if (x.chores?.length >= 3) info.push(tr('extras.chores', { list: jn(x.chores) }));
    const pk = x.parking, driver = (ctx.wishes || []).includes('parking');
    if (pk?.paid) {
      // R7-624: mit Wunsch „Parkplatz“ (Anreise mit Auto) die Tagesgebühr auf die Nächte und den Reisepreis rechnen
      const sum = driver && pk.perDay && pk.amount && ctx.nights ? pk.amount * ctx.nights : null;
      if (sum) {
        const same = ctx.total && pk.currency === cur;
        warn.push(tr('extras.parking.trip', { amount: money(pk.amount, pk.currency), n: ctx.nights, sum: money(sum, pk.currency) }) + (same ? tr('extras.parking.total', { total: money(ctx.total + sum, cur) }) : ''));
      } else info.push(pk.amount ? tr('extras.parking.paidAmt', { amount: money(pk.amount, pk.currency) }) : tr('extras.parking.paid'));
    }
    if (pk?.garage && (driver || !pk.paid)) plus.push(tr('extras.parking.garage'));
    // R7-627: beim Roadtrip bleibt Gepäck im Auto, ein Straßenparkplatz ist dann schlechter als eine Garage
    else if (driver && pk?.street && !pk.garage) warn.push(tr('extras.parking.street'));
    // Räume und Betten
    if (x.passRoom && people >= 3) warn.push(tr('extras.passRoom'));
    if (x.seats && people && x.seats < people) warn.push(tr('extras.seats', { seats: x.seats, people }));
    if (x.dishes && people && x.dishes < people) warn.push(tr('extras.dishes', { n: x.dishes, people }));
    if (x.hostNear) info.push(tr('extras.hostNear'));
    if (x.floors && (kids || people >= 4)) info.push(tr('extras.floors'));
    if (x.loft) (kids ? warn : info).push(tr('extras.loft'));
    // Betten-Check (Nr. 183/184): genug Schlafplätze für die Gruppe? Nur mit gelesenen Betten, Kinderbetten zählen nicht.
    // Die Personenzahl enthält die Kinder der Airbnb-Suche schon (parse.searchParams.guests); Babys brauchen kein eigenes Bett
    if (people >= 2) {
      const kinds = ctx.bedKinds && typeof ctx.bedKinds === 'object' ? ctx.bedKinds : null;
      const list = kinds ? ['double', 'single', 'sofa', 'bunk'].filter(k => kinds[k]).map(k => tr('extras.bed.kind.' + k, { n: kinds[k] })) : [];
      // Nur ein Teil der Betten einer Bettart zugeordnet (z. B. 4 Betten, 1 Doppelbett erkannt): Kapazität unvollständig, nur die Bettenzahl prüfen
      const typedN = kinds ? Object.values(kinds).reduce((s, v) => s + (+v || 0), 0) : 0;
      const sleeps = ctx.sleeps != null && ctx.beds != null && typedN < ctx.beds ? null : ctx.sleeps;
      if (sleeps != null && sleeps < people) warn.push(tr('extras.bed.short', { sleeps, people, list: jn(list) }));
      else if (sleeps == null && ctx.beds != null && ctx.beds < Math.ceil(people / 2)) warn.push(tr('extras.bed.fewBeds', { beds: ctx.beds, people }));
      else if (kinds && kinds.sofa && sleeps != null && sleeps - kinds.sofa < people) info.push(tr('extras.bed.sofa', { people, list: jn(list) }));
    }
    // R7-569: zwei Paare (nur bei vier Personen)
    const gap = ctx.couples && people === 4 ? R().couplesGap(ctx) : null;
    if (gap) warn.push(tr('extras.couples.' + gap));
    if (x.bedWidth && people === 2 && x.bedWidth <= 140) info.push(tr('extras.bedWidth', { w: x.bedWidth }));
    if (x.area && people) { const pp = x.area / people; (pp < 10 ? warn : info).push(tr(pp < 10 ? 'extras.areaTight' : 'extras.area', { area: x.area, pp: sep(pp, 0) })); }
    // Lage: wer „ruhig“ wünscht, bekommt eine Warnung, sonst nur ein Hinweis
    for (const id of x.noise || []) ((ctx.wishes || []).includes('quiet') ? warn : info).push(tr('extras.noise.' + id));
    // WLAN-Tempo: nur wenn das Inserat eine Zahl nennt
    if (x.wifiMbps) {
      const remote = ['wifi', 'workspace'].some(k => (ctx.wishes || []).includes(k)), n = x.wifiMbps;
      if (remote && n < SLOW_WIFI) warn.push(tr('extras.wifi.slow', { n }));
      else (remote && n >= 100 ? plus : info).push(tr('extras.wifi.speed', { n }));
    }
    if (x.floor && !x.floor.ground && x.floor.floor >= 2 && !f.elevator) info.push(tr('extras.floor', { floor: x.floor.floor }));
    if (x.floor?.ground) plus.push(tr('extras.ground'));
    // R7-593: Souterrain ist für lange Arbeitstage eine Warnung, sonst nur ein Hinweis
    const plug = plugInfo(ctx.country, ctx.city); // R7-598
    if (plug) info.push(tr(plug.adapter === 'flat' ? 'extras.plug.flat' : plug.volt < 200 ? 'extras.plug.lowVolt' : 'extras.plug.adapter', { type: plug.type, volt: plug.volt }));
    if (x.basement) ((ctx.wishes || []).includes('workspace') ? warn : info).push(tr('extras.basement'));
    // Hausregeln
    if (x.notForKids && kids) warn.push(tr('extras.notForKids'));
    // Anteil an der gespeicherten Reisegruppe, aus der die Party-Zahl stammt (nicht an den Erwachsenen der Airbnb-Adresse)
    const partyBase = ctx.tripPeople > 0 ? ctx.tripPeople : people;
    // R7-565: junge Gruppen / Gruppen, die Freunde treffen (mindestens die Hälfte „Party“): Altersgrenze und Besucherverbot warnen
    const social = partyBase > 0 && (ctx.partyPeople || 0) * 2 >= partyBase ? warn : info;
    if (x.minAge) social.push(tr('extras.minAge', { age: x.minAge }));
    if (x.noVisitors) social.push(tr('extras.noVisitors'));
    // „Keine Partys“ (Nr. 186/408) gilt bei Airbnb seit 2022 in allen Unterkünften: nur ein Hinweis, keine Warnung zu diesem Inserat.
    // Ruhezeiten legt jeder Gastgeber selbst fest: für eine Party-Gruppe eine Warnung, sonst (wenige Feier-Fans) ein Hinweis
    if (ctx.partyPeople > 0 && partyBase > 0) {
      if (ctx.noParties) info.push(tr('extras.party.info'));
      const q = ctx.quietHours;
      if (q) (ctx.partyPeople * 2 >= partyBase ? warn : info).push(typeof q === 'object' ? tr('extras.party.quiet', { from: q.from, to: q.to }) : tr('extras.party.quietAny'));
    }
    // Warnung für alle, die nicht rauchen; „nur draußen“ bleibt ein Hinweis
    if (x.smokingOk) (ctx.smoker || x.smokingOutside ? info : warn).push(tr('extras.smokingOk'));
    const service = assistance(ctx.wishes); // R7-603: keine Haustier-Warnung für Assistenzhunde
    if (!service && ctx.pets && x.petLimits?.length) {
      // Nur eine Höchstzahl, die eure Tiere einhalten: Hinweis statt Warnung
      const over = x.petMax != null && ctx.pets > x.petMax, fits = x.petMax != null && !over && x.petLimits.length === 1;
      (fits ? info : warn).push(tr('extras.pets', { list: jn(x.petLimits) }) + (over ? tr('extras.pets.over', { n: ctx.pets }) : ''));
    }
    // R7-610: Gebühr in den Endpreis: aus der Aufschlüsselung schon enthalten, sonst obendrauf (nur in gleicher Währung)
    const pf = !service && ctx.pets ? x.petFee : null;
    if (pf) {
      const amount = money(pf.amount, pf.currency);
      const sum = pf.amount * (pf.perPet ? ctx.pets : 1) * (pf.perNight ? ctx.nights || 0 : 1);
      if (pf.included) info.push(tr('extras.petFee.included', { amount }));
      else if (ctx.total && sum && R().normCur(pf.currency) === R().normCur(ctx.currency)) warn.push(tr('extras.petFee.total', { fee: money(sum, pf.currency), total: money(ctx.total + sum, ctx.currency) }));
      else info.push(tr('extras.petFee', { amount }));
    }
    if (x.allergy?.length) ((ctx.wishes || []).includes('petFree') ? warn : info).push(tr('extras.allergy', { list: jn(x.allergy) }));
    if (x.rules >= 15) info.push(tr('extras.longRules', { n: x.rules }));
    if (ctx.smoker && ctx.noSmoking) (f.balcony ? info : warn).push(tr(f.balcony ? 'extras.smokeOutside' : 'extras.smokeNoOutdoor'));
    if (!service && ctx.pets && ctx.noPets) info.push(tr('extras.assistance'));
    // Sicherheit (nur wenn die Ausstattung gelesen wurde)
    if (x.amenRead) {
      const miss = [!f.smoke && tr('extras.safety.smoke'), !f.co && tr('extras.safety.co'), !f.extinguisher && tr('extras.safety.extinguisher')].filter(Boolean);
      if (miss.length) info.push(tr('extras.safety.missing', { list: jn(miss) }));
    }
    // Kamera und Lärmsensor immer sichtbar; mit Typ Party in der Gruppe als Warnung
    if (f.camera || f.noiseSensor) (ctx.partyPeople > 0 ? warn : show).push(tr(ctx.partyPeople > 0 ? 'extras.cam.party' : 'extras.cam.line', { list: [f.camera && tr('extras.cam.camera'), f.noiseSensor && tr('extras.cam.noise')].filter(Boolean).join(tr('extras.and')) }));
    // Familie
    // Baby an Bord: mit Babys in der Suche oder mit dem Chip, und nur wenn etwas gelesen wurde
    if (ctx.infants || ((ctx.wishes || []).includes('baby') && x.amenRead)) {
      const baby = [['crib', tr('extras.baby.crib')], ['highchair', tr('extras.baby.highchair')], ['babyBath', tr('extras.baby.bath')], ['toys', tr('extras.baby.toys')]];
      const have = baby.filter(([k]) => f[k]).map(([, l]) => l), miss = baby.filter(([k]) => !f[k]).map(([, l]) => l);
      info.push(tr('extras.baby.line', { have: have.length ? '✓ ' + jn(have) : tr('extras.baby.none'), missing: miss.length ? tr('extras.baby.missing', { list: jn(miss) }) : '' }));
    }
    if (kids) {
      if (x.openPool) warn.push(tr('extras.openPool'));
      else if (f.pool && !f.fencedGarden) info.push(tr('extras.poolFence'));
      if (x.openBalcony) warn.push(tr('extras.openBalcony'));
      if (f.stairGate || f.outletCovers) plus.push(tr('extras.childSafety.line', { list: jn([f.stairGate && tr('extras.childSafety.gate'), f.outletCovers && tr('extras.childSafety.outlet')].filter(Boolean)) }));
      if (f.garden) plus.push(tr(f.fencedGarden ? 'extras.garden.fenced' : 'extras.garden.plain'));
    }
    if (ctx.pets && f.fencedGarden) plus.push(tr('extras.garden.dogs'));
    else if (ctx.pets && f.garden) info.push(tr('extras.garden.open'));
    if ((kids || (ctx.nights || 0) >= 5) && f.washer) plus.push(tr('extras.washer'));
    else if ((ctx.nights || 0) >= 7 && x.amenRead && !f.washer && !(ctx.wishes || []).includes('washer')) info.push(tr('extras.noWasher'));
    // Ruhe
    if (x.quiet?.length) plus.push(tr('extras.quiet.line', { list: jn(x.quiet.map(k => tr('extras.quiet.' + k))) }));
    // Saison
    // R7-633: nur wenn die Ausstattung gelesen wurde, sonst ist „fehlt“ nicht belegt
    const need = x.amenRead ? climateNeed(ctx.lat, ctx.lon, month) : null;
    if (need === 'ac' && !f.ac) warn.push(tr('extras.climate.ac'));
    if (need === 'heating' && !f.heating) info.push(tr('extras.climate.heating'));
    if (f.pool && winter) info.push(tr('extras.poolWinter'));
    if (summer && !f.ac && (x.attic || present(ctx.text, ATTIC))) warn.push(tr('extras.attic'));
    if (month && ctx.checkin) {
      const md = String(ctx.checkin).slice(5, 10), nights = ctx.nights || 1;
      const end = new Date(Date.parse(ctx.checkin) + nights * 864e5).toISOString().slice(5, 10);
      const coversNye = md <= '12-31' && md >= '12-20' && end >= '01-01' && end <= '01-15';
      if (coversNye) { const s = [ctx.noParties && tr('extras.nye.noParties'), x.deposit && tr('extras.depositShort', { amount: money(x.deposit.amount, x.deposit.currency) }), x.noVisitors && tr('extras.nye.noVisitors'), x.minNights > 1 && tr('extras.nye.minNights', { n: x.minNights })].filter(Boolean); if (s.length) warn.push(tr('extras.nye.line', { list: jn(s) })); }
    }
    if ((ctx.nights || 0) >= 28) info.push(tr('extras.longStay'));
    const dl = ctx.lat != null && ctx.checkin ? dayLength(ctx.lat, ctx.checkin) : null;
    if (dl != null && (dl < 9 || dl > 17)) info.push(tr('extras.daylight', { h: sep(dl, 0) }));
    if (dl != null && dl > 17 && !f.blackout && x.amenRead) info.push(tr('extras.brightNights'));
    // R7-589/590: Ortszeit des Reiseziels
    const zone = ctx.checkin ? placeZone(ctx.lat, ctx.lon) : null;
    if (zone) {
      const down = x.lockbox ? sunset(ctx.lat, ctx.lon, ctx.checkin) : null;
      // vor 18 Uhr dunkel: dann ist eine Ankunft nach Sonnenuntergang gut möglich (die Ankunftszeit selbst kennt niemand)
      if (down != null && +zoneClock(zone, down).slice(0, 2) < 18) info.push(tr('extras.darkCheckin', { time: zoneClock(zone, down) }));
      info.push(...timeZoneNotes(ctx.homeZone || Intl.DateTimeFormat().resolvedOptions().timeZone, zone, ctx.checkin, ctx.nights));
    }
    // Gastgeber
    const hx = x.host || {};
    if (hx.notVerified) warn.push(tr('extras.host.unverified'));
    if (hx.listings != null && hx.listings >= 5) info.push(tr('extras.host.listings', { n: hx.listings }));
    const young = (ctx.hostMonths != null && ctx.hostMonths <= 12) || (ctx.hostSince && +ctx.hostSince >= new Date().getFullYear() - 1);
    const fraud = hx.listings >= 10 && !!young; // R7-552: dazu verlinkt das Panel die Schritte bei Verdacht
    if (fraud) warn.push(tr('extras.host.newMany', { n: hx.listings }));
    if (hx.livesIn) info.push(tr('extras.host.livesIn', { place: hx.livesIn }));
    if (hx.languages?.length) {
      const gap = hostLangGap(hx.languages, ctx.myLangs);
      if (gap) warn.push(tr('extras.host.langGap', { list: jn(hx.languages), mine: gap }));
      else info.push(tr('extras.host.speaks', { list: jn(hx.languages) }));
    }
    if (ctx.responseTime === 'day' && ctx.checkin) { const days = (Date.parse(ctx.checkin) - (ctx.now || Date.now())) / 864e5; if (days > -1 && days < 2) warn.push(tr('extras.host.slow')); } // days > -1: Anreise heute zählt mit
    // Sonstiges
    if (x.license) info.push(tr('extras.license', { n: x.license }));
    else {
      // nur, wenn die Beschreibung gelesen wurde; Hotels und Monatsmieten sind meist ausgenommen
      const city = x.descRead && !((ctx.nights || 0) >= 30) && !/hotel|hostel/i.test(S(ctx.kind)) ? licenseCity(ctx.city) : null;
      if (city) warn.push(tr('extras.licenseMissing', { city }));
    }
    if (x.green?.length) info.push(tr('extras.green', { list: jn(x.green) }));
    if (x.superlatives?.count >= 4 && x.superlatives.share >= 0.03) info.push(tr('extras.superlatives', { n: x.superlatives.count }));
    if (x.kitchen === 'basic') info.push(tr('extras.kitchen.basic'));
    else if (x.kitchen === 'full') plus.push(tr('extras.kitchen.full'));
    if (x.coffee) info.push(tr('extras.coffee.line', { x: x.coffee }));
    if (f.basics || f.coffeeTea) plus.push(tr('extras.basics'));
    if (f.miniFridge && !f.fridge && people >= 3) warn.push(tr('extras.miniFridge'));
    if (f.freezer) plus.push(tr('extras.freezer'));
    const access = [f.stepFree && tr('extras.access.stepFree'), f.wideDoor && tr('extras.access.wideDoor'), f.showerSeat && tr('extras.access.showerSeat'), f.grabBars && tr('extras.access.grabBars')].filter(Boolean);
    if (access.length) plus.push(tr('extras.access.line', { list: jn(access) }));
    return { warn, show, info, plus, fraud };
  }

  // ---------- Lage gegen die Werte aus dem Viertel-Finder (Backlog 413) ----------
  // Airbnb zeigt die Lage nur ungefähr, darum „≈“ und 50-m-Schritte. Viertel haben nur eine Mitte, keine Grenzen.
  const spot = p => ({ lat: p[0], lon: p[1] });
  const metres = m => { const r = Math.max(50, Math.round(m / 50) * 50); return r >= 1000 ? `${I18n.dec((r / 1000).toFixed(1))} km` : `${r} m`; };
  const MID_M = 400, EDGE_M = 700, AREA_MAX_M = 2000, STRIP_SHOW_M = 3000, STRIP_LOUD_M = 250;
  // → { line, warn } (beide ggf. null). area = R.areaFor(listing, trip.areas); claims = Versprechen aus der Beschreibung
  function locationNote(listing, trip, area, claimed) {
    const none = { line: null, warn: null };
    if (listing.lat == null || listing.lon == null || !area || area.approx || area.lat == null) return none;
    const d = distM(listing, area);
    if (d > AREA_MAX_M) return none;
    let line = tr(`extras.loc.${d <= MID_M ? 'mid' : d <= EDGE_M ? 'in' : 'edge'}`, { name: area.name, d: metres(d) });
    const s = trip?.places?.strip ? distM(listing, spot(trip.places.strip)) : null;
    if (s != null && s <= STRIP_SHOW_M) line += tr('extras.loc.strip', { d: metres(s) });
    const quiet = (claimed || []).includes(claimLabel('quiet'));
    return { line, warn: quiet && s != null && s <= STRIP_LOUD_M ? tr('extras.loc.quietClaim', { d: metres(s) }) : null };
  }

  // ---------- Weg zum wichtigsten Ort je Person (Backlog 414) ----------
  const walkMin = m => Math.max(1, Math.round(m * 1.3 / 80)); // Luftlinie plus Umweg, wie im Viertel-Finder
  const nearestOf = (from, points) => (points || []).reduce((best, p) => { const d = distM(from, spot(p)); return !best || d < best.d ? { d, name: p[2] || '' } : best; }, null);
  // Nur so weit, wie die mitgegebenen Orte vollständig sind: sonst gäbe es vielleicht einen näheren, den die Reise nicht kennt.
  function personPlaces(listing, trip) {
    const pl = trip?.places;
    if (listing.lat == null || listing.lon == null || !pl?.around?.length || !pl.cats || !Array.isArray(pl.wants)) return null;
    const cover = pl.radius - Math.min(...pl.around.map(a => distM(listing, spot(a))));
    const found = new Map();
    const parts = (trip.people || []).map((p, i) => {
      const cat = pl.wants[i];
      if (!cat || !p?.name) return null;
      if (!found.has(cat)) found.set(cat, nearestOf(listing, pl.cats[cat]));
      const n = found.get(cat);
      if (!n || n.d > cover) return null;
      const what = cat === 'sights' && n.name ? n.name : tr('extras.place.' + cat);
      return tr('extras.place.person', { name: p.name, n: walkMin(n.d), what: what === 'extras.place.' + cat ? cat : what });
    }).filter(Boolean);
    return parts.length ? tr('extras.place.line', { list: parts.join(', ') }) : null;
  }

  // ---------- Eigene Wunschorte aus dem Viertel-Finder (Backlog 415) ----------
  const OWN_SHOW = 5, OWN_MAX_M = 50000, OWN_WALK_M = 3000;
  function ownPlaces(listing, trip) {
    if (listing.lat == null || listing.lon == null) return null;
    const parts = (trip?.places?.own || []).map(p => ({ name: p[2] || tr('extras.own.unnamed'), d: distM(listing, spot(p)) }))
      .filter(p => p.d <= OWN_MAX_M).slice(-OWN_SHOW)
      .map(p => p.d <= OWN_WALK_M ? tr('extras.own.walk', { name: p.name, n: walkMin(p.d), d: metres(p.d) }) : tr('extras.own.far', { name: p.name, d: metres(p.d) }));
    return parts.length ? tr('extras.own.line', { list: parts.join(' · ') }) : null;
  }

  // ---------- Wünsche, die erst die Unterkunftsseite prüfen kann (Ausstattung) ----------
  // check(x) bekommt die gespeicherten roomExtras; true/false/null. false nur, wenn die Ausstattung gelesen wurde.
  const has = k => x => (x?.features?.[k] ? true : x?.amenRead ? false : null);
  // Texte (label/ok/no/src) entstehen erst beim Lesen (Getter), damit die Sprache zur Anzeigezeit gilt.
  const wish = (k, o) => ({
    get label() { return tr(`extras.wish.${k}.label`); },
    get ok() { return tr(`extras.wish.${k}.ok`); },
    get no() { return o.noText === false ? null : tr(`extras.wish.${k}.no`); },
    check: o.check,
    get src() { return tr(`extras.src.${o.src}`); },
    ...(o.season ? { season: o.season } : {}),
  });
  const EXTRA_WISHES = {
    workspace: wish('workspace', { check: has('workspace'), src: 'amen' }),
    selfCheckin: wish('selfCheckin', { check: has('selfCheckin'), src: 'amen' }),
    bathtub: wish('bathtub', { check: has('bathtub'), src: 'amenDesc' }),
    view: wish('view', { check: x => (x?.features?.view ? true : null), src: 'amenDesc' }),
    washer: wish('washer', { check: has('washer'), src: 'amen' }),
    kitchen: wish('kitchen', { check: x => (x?.kitchen ? true : x?.amenRead ? false : null), src: 'amen' }),
    ac: wish('ac', { check: has('ac'), src: 'amen' }),
    parking: wish('parking', { check: x => (x?.parking?.garage || x?.parking?.street || x?.parking?.paid ? true : null), src: 'amenDesc' }),
    ev: wish('ev', { check: has('ev'), src: 'amen' }),
    bike: wish('bike', { check: x => (x?.features?.bike ? true : null), src: 'amenDesc' }),
    grill: wish('grill', { check: has('grill'), src: 'amen' }),
    blackout: wish('blackout', { check: has('blackout'), src: 'amen' }),
    garden: wish('garden', { check: has('garden'), src: 'amenDesc' }),
    baby: wish('baby', { check: has('crib'), src: 'amen' }),
    lock: wish('lock', { check: x => (x?.features?.lock ? true : null), src: 'amen' }),
    monitor: wish('monitor', { check: x => (x?.features?.monitor ? true : null), src: 'amen' }),
    fireplace: wish('fireplace', { check: has('fireplace'), src: 'amen', season: 'winter' }),
    sauna: wish('sauna', { check: has('sauna'), src: 'amen', season: 'winter' }),
    stepFree: wish('stepFree', { check: x => (x?.features?.stepFree || x?.floor?.ground ? true : x?.amenRead ? false : null), src: 'access' }),
    beach: wish('beach', { check: x => (x?.features?.beach ? true : null), src: 'amen' }),
    ski: wish('ski', { check: x => (x?.features?.ski ? true : null), src: 'amenDesc', season: 'snow' }),
    petFree: wish('petFree', { check: x => (x?.allergy?.length ? false : null), src: 'descRules' }),
    elevator: wish('elevator', { check: has('elevator'), src: 'amen' }),
    // R7-601: Erdgeschoss, sonst Stockwerk aus dem Text mit dem Aufzug verbinden; ohne Stockwerk unbekannt
    groundFloor: wish('groundFloor', { check: x => (!x?.floor ? null : x.floor.ground || x.floor.floor === 0 || x.features?.elevator ? true : x.amenRead ? false : null), src: 'amenDesc' }),
    pets: wish('pets', { check: x => x?.pets ?? null, src: 'descRules' }),
    safe: wish('safe', { check: (x, l, item) => {
      const hs = (item?.hints || []).map(h => hintsApi().readHint(h));
      return hs.some(h => h.key === 'unsicher' && !h.positive) ? false : hs.some(h => h.key === 'sichere Gegend' && h.positive && !h.negated) ? true : null;
    }, src: 'reviews' }),
    nearStation: wish('nearStation', { check: x => (x?.station ? true : null), src: 'desc', noText: false }),
    fastReply: wish('fastReply', { check: (x, l, item) => ({ hour: true, day: false })[item?.hostInfo?.responseTime] ?? null, src: 'host' }),
    // R7-603: nichts zu prüfen (kein Vor- oder Nachteil); der Wunsch nimmt nur die Haustier-Warnungen weg und erklärt die Richtlinie
    assistanceDog: wish('assistanceDog', { check: () => null, src: 'airbnbPolicy', noText: false }),
    hostOnSite: wish('hostOnSite', { check: (x, l) => (x?.hostNear || /privatzimmer|private room|chambre privée/i.test(S(l?.kind)) ? true : null), src: 'kindDesc', noText: false }),
    // R7-596: nur ein Plus. Ob wirklich eine Rechnung kommt, sagt das Inserat nicht; privat ist kein Fehlschlag
    invoice: wish('invoice', { check: (x, l) => (l?.pro === true ? true : null), src: 'host', noText: false }),
  };
  // Profile: ein Klick setzt mehrere Wünsche
  const profile = (k, wishes) => ({ get label() { return tr('extras.profile.' + k); }, wishes });
  const PROFILES = {
    work: profile('work', ['wifi', 'workspace', 'quiet', 'selfCheckin']),
    holiday: profile('holiday', ['whole', 'trusted', 'clean']),
    solo: profile('solo', ['selfCheckin', 'safe', 'nearStation', 'fastReply', 'trusted', 'reviews']), // R7-586
    family: profile('family', ['whole', 'baby', 'washer', 'garden']),
  };
  // R7-582: Familien und Aufenthalte ab 5 Nächten brauchen eine Waschmaschine, auch ohne Klick (zählt nur bei geöffneten Unterkünften)
  const autoWishes = (wishes, { children, infants, nights } = {}) => {
    const w = wishes || [];
    return !w.includes('washer') && ((children || 0) + (infants || 0) > 0 || (nights || 0) >= 5) ? [...w, 'washer'] : w;
  };

  // Airbnb-Hilfe „Accessibility Policy“: Assistenzhunde sind auch bei „keine Haustiere“ willkommen, ohne Haustiergebühr
  const ASSISTANCE_ARTICLE = '/help/article/1869';
  const assistance = wishes => (wishes || []).includes('assistanceDog');
  const ASSISTANCE_WORDS = /(?:assistenz|blinden|service)hunde?|(?:assistance|service|guide)[- ]dogs?/gi;
  // „ruhige ganze Wohnung mit WLAN unter 120“ → Wünsche und Budget (ohne KI, nur Wortliste)
  const SENTENCE = [
    [/ruhig|quiet/i, 'quiet'], [/sauber|clean/i, 'clean'], [/wlan|wifi|wi-fi|internet/i, 'wifi'], [/ganze|gesamte|eigene wohnung|whole|entire/i, 'whole'],
    [/superhost|favorit/i, 'trusted'], [/luxus|luxur/i, 'luxury'], [/arbeitsplatz|schreibtisch|homeoffice|workspace|desk/i, 'workspace'], [/badewanne|bathtub/i, 'bathtub'],
    [/aussicht|blick|view/i, 'view'], [/waschmaschine|washer/i, 'washer'], [/klima|\bac\b|air ?con/i, 'ac'], [/parkplatz|parken|parking/i, 'parking'],
    [/self[- ]?check|schlüsselbox/i, 'selfCheckin'], [/grill|bbq/i, 'grill'], [/garten|garden/i, 'garden'], [/kinderbett|baby/i, 'baby'], [/stufenlos|rollstuhl|barrierefrei/i, 'stepFree'],
    [/erdgeschoss|ground floor|planta baja/i, 'groundFloor'], [/viele bewertungen|many reviews/i, 'reviews'], [/ladestation|e-auto|ev\b/i, 'ev'], [/fahrrad|bike/i, 'bike'], [/tierfrei|allergi/i, 'petFree'], [/rechnung|invoice|dienstreise|business trip/i, 'invoice'], [/kein gewerbe|privat/i, 'private'],
    // R6-129: „ohne Hund“, „kein Aufzug“ wünschen nichts; „hundert“ ist kein Hund, „Skilift“ kein Aufzug
    [/(?<!\b(?:ohne|kein[a-z]{0,2}|no|without)\s+(?:(?:a|an|einen?|einem)\s+)?)(?:aufzug|fahrstuhl|elevator|(?<!ski[\s-])\blift\b)/i, 'elevator'],
    [/(?<!\b(?:ohne|kein[a-z]{0,2}|no|without)\s+(?:(?:a|an|einen?|einem)\s+)?)(?:\bhund(?:e|en)?\b|mit haustier|haustierfreundlich|\bdogs?\b|pet[- ]friendly|with (?:a |my |our )?pet)/i, 'pets'],
  ];
  function wishesFromSentence(t) {
    const s = S(t);
    const rest = s.replace(ASSISTANCE_WORDS, ' '); // „service dog“ ist kein Wunsch „Haustiere“
    const wishes = [...new Set(SENTENCE.filter(([re]) => re.test(rest)).map(([, k]) => k))];
    // „ohne Assistenzhund“ ist kein Wunsch, sonst verschwänden die Haustier-Warnungen
    if ([...s.matchAll(ASSISTANCE_WORDS)].some(m => !/\b(?:ohne|kein(?:e[nm]?)?|no|not|without)\s+(?:(?:einen?|a|an)\s+)?$/i.test(s.slice(0, m.index)))) wishes.push('assistanceDog');
    const b = s.match(/(?:unter|bis|max(?:imal)?|höchstens|under|below|up to)\s*(\d{2,5})(?!\d)(?:\s*(?:€|eur|euro)|(?!\s*(?:personen|person|gäste|gästen|gast|min\w*|minutes?|people|guests?|persons?|km|meter|metern|nächte\w*|nights?|tage\w*|days?|betten|beds?|zimmer|rooms?|m²|m2)))/i);
    return { wishes, budgetNight: b ? +b[1] : null };
  }

  // Vorkasse-Text für die Gruppe: wer bucht, streckt vor
  // Anwesenheit je Person aus „Ana 5, Ben 3“ oder „5, 5, 3“; null, wenn etwas nicht lesbar ist
  function parseStays(text) {
    const parts = S(text).split(/[,;\n]+/).map(x => x.trim()).filter(Boolean);
    const out = parts.map((x, i) => {
      const m = x.match(/^(?:(.*?\D)[\s:=]+)?(\d{1,3})(?:\s*(?:nächte|nacht|nights?|n))?$/i);
      return m ? { name: (m[1] || '').replace(/[\s:=]+$/, '').slice(0, 30) || tr('extras.adv.person', { i: i + 1 }), nights: +m[2] } : null;
    });
    return out.length >= 2 && out.every(Boolean) && out.some(o => o.nights > 0) ? out : null;
  }
  // Nächster Freitag nach heute
  function payBy(now = new Date()) {
    const d = new Date(now);
    d.setDate(d.getDate() + ((5 - d.getDay() + 7) % 7 || 7));
    return d;
  }
  // opts: { due: Date, stays: parseStays(…) }
  function advanceText(total, people, cur, cancel, opts = {}) {
    const stays = opts.stays;
    if (!total || (!stays && (!people || people < 2))) return '';
    const c = cancel?.kind === 'free' ? (cancel.until ? tr('extras.adv.freeUntil', { until: cancel.until }) : tr('extras.adv.free')) : cancel?.kind === 'nonrefundable' ? tr('extras.adv.nonref') : '';
    const due = opts.due ? tr('extras.adv.due', { date: root.StayMatchI18n.date(opts.due, { weekday: 'long', day: 'numeric', month: 'numeric' }) }) : '';
    if (stays) {
      const sum = stays.reduce((n, s) => n + s.nights, 0);
      const list = stays.filter(s => s.nights > 0).map(s => tr('extras.adv.share', { n: s.nights, name: s.name, amount: money(Math.ceil(total * s.nights / sum), cur) })).join('; ');
      return tr('extras.adv.byNights', { total: money(total, cur), due, list, c });
    }
    return tr('extras.adv.line', { total: money(total, cur), each: money(Math.ceil(total / people), cur), due, people, c });
  }

  // ================= Teil 2: Suchseite (über alle bewerteten Karten) =================
  const med = a => { const x = a.filter(v => v != null && isFinite(v)).sort((p, q) => p - q); if (!x.length) return null; const m = x.length >> 1; return x.length % 2 ? x[m] : (x[m - 1] + x[m]) / 2; };
  const qt = (a, p) => { const x = a.filter(v => v != null && isFinite(v)).sort((u, v) => u - v); return x.length ? x[Math.min(x.length - 1, Math.max(0, Math.round((x.length - 1) * p)))] : null; };
  const title = l => { const t = String(l.title || l.kind || tr('extras.defaultTitle')); return t.length > 40 ? t.slice(0, 39) + '…' : t; };
  const isTrusted = l => (l.badges || []).some(b => /favorit|superhost/i.test(b));
  const curOf = l => R().normCur(l.currency) || '€';
  // Hauptwährung der Seite (die meisten Karten), damit € und $ nicht gemischt werden
  function mainCurrency(list) { const c = {}; for (const l of list) { const k = curOf(l); c[k] = (c[k] || 0) + 1; } return Object.entries(c).sort((a, b) => b[1] - a[1])[0]?.[0] || '€'; }
  // Währung der Seite: die der meisten Karten mit gelesener Währung (kein „€“ erfinden: ohne Karten mit Währung null)
  function pageCurrency(list) { const c = {}; for (const l of list || []) { const k = R().normCur(l.currency); if (k) c[k] = (c[k] || 0) + 1; } return Object.entries(c).sort((a, b) => b[1] - a[1])[0]?.[0] || null; }
  const night = (l, nights) => (l.priceImplausible ? null : R().perNight(l, nights));
  const PRIVATE = /privatzimmer|private room|chambre privée|habitación privada|camera privata/i;

  // R7-41: „€“ dient nur zum Gruppieren; angezeigt wird die Währung nur, wenn mindestens eine Karte sie nennt
  const shownCurrency = (list, cur) => (list.some(l => l.currency && curOf(l) === cur) ? cur : null);

  // Preisanker: günstigstes Zehntel, Median, teuerstes Zehntel pro Nacht
  function priceAnchor(list, ctx = {}) {
    const cur = mainCurrency(list);
    const v = list.filter(l => curOf(l) === cur).map(l => night(l, ctx.nights)).filter(x => x != null);
    if (v.length < 8) return null;
    const c = shownCurrency(list, cur);
    return { p10: qt(v, 0.1), median: med(v), p90: qt(v, 0.9), currency: c, text: tr('extras.priceAnchor', { p10: money(qt(v, 0.1), c), med: money(med(v), c), p90: money(qt(v, 0.9), c) }) };
  }
  // Budget-Hebel: was brächten 10 % mehr Budget?
  function budgetLever(list, ctx = {}) {
    const eb = R().effectiveBudget(ctx);
    const bn = ctx.budgetPerNight || (eb && ctx.nights ? eb / ctx.nights : null);
    if (!bn) return null;
    const extra = Math.max(5, Math.round(bn * 0.1));
    const gain = list.filter(l => { const n = night(l, ctx.nights); return n != null && n > bn && n <= bn + extra && isTrusted(l) && (l.rating || 0) >= 4.7; });
    return gain.length ? tr('extras.lever', { extra: money(extra, ctx.budgetCurrency || pageCurrency(list)), n: gain.length }) : null;
  }
  // Günstiger Zwilling: fast gleich gut (höchstens 3 Punkte weniger), deutlich günstiger
  function cheapTwins(top, list) {
    const ids = new Set(top.map(l => l.id)), out = [];
    top.forEach((t, i) => {
      if (t.rank?.stay == null) return;
      const c = list.filter(l => !ids.has(l.id) && !l.rank?.disliked && l.rank?.stay != null && curOf(l) === curOf(t) && l.rank.score >= t.rank.score - 3 && l.rank.stay <= t.rank.stay * 0.95)
        .sort((a, b) => a.rank.stay - b.rank.stay)[0];
      if (c) out.push({ for: i + 1, id: c.id, text: tr('extras.twin', { i: i + 1, title: title(c), score: c.rank.score, diff: money(t.rank.stay - c.rank.stay, c.currency) }) });
    });
    return out;
  }
  // Robuste Empfehlung: bleibt Platz 1, wenn Preis, Sterne oder Viertel etwas mehr zählen?
  // R7-679: bleiben die Top 3 dieselben, wenn Preis, Sterne oder Viertel etwas mehr zählen? pick = dieselbe Auswahl wie im Panel (👎, Filter)
  function robustness(listings, ctx, topIds, pick = r => r.filter(l => !ctx.disliked?.has?.(l.id))) {
    if (!topIds?.length || listings.length < 4) return null;
    const top = topIds.slice(0, 3), changed = [];
    for (const k of ['price', 'rating', 'area']) {
      const r = pick(R().rankListings(listings, { ...ctx, weightTweak: { ...ctx.weightTweak, [k]: (Number(ctx.weightTweak?.[k]) || 1) * 1.3 } }));
      const now = new Set(r.slice(0, top.length).map(l => l.id));
      if (top.some(id => !now.has(id))) changed.push(partName(k));
    }
    return changed.length ? { stable: false, text: tr('extras.robust.close', { list: changed.join(tr('extras.or')) }) } : { stable: true, text: tr('extras.robust.stable') };
  }
  // Abstand zu Platz 1: wo fehlen die Punkte?
  const PART_KEYS = ['area', 'rating', 'price', 'wishes', 'beds', 'taste'];
  const partName = k => (PART_KEYS.includes(k) ? tr('extras.part.' + k) : k);
  function gapToFirst(l, first) {
    if (!first || l === first || !l.rank || !first.rank) return null;
    const pts = x => Object.fromEntries((x.rank.breakdown || []).map(b => [b.key, b.points]));
    const a = pts(l), b = pts(first);
    const diff = Object.keys({ ...a, ...b }).map(k => [k, (a[k] || 0) - (b[k] || 0)]).filter(([, d]) => d <= -1).sort((x, y) => x[1] - y[1]).slice(0, 2);
    const gap = first.rank.score - l.rank.score;
    if (gap <= 0) return null;
    const line = tr('extras.gap', { n: gap, detail: diff.length ? tr('extras.gap.detail', { list: diff.map(([k, d]) => `${partName(k)} ${Math.round(d)}`).join(', ') }) : '' });
    // R7-700: dazu in Sternen und Geld, nur wo diese Karte wirklich zurückliegt (Preis nur in gleicher Währung)
    const raw = [];
    const stars = first.rating != null && l.rating != null ? Math.round((first.rating - l.rating) * 100) / 100 : 0;
    if (stars > 0) raw.push(tr('extras.gap.stars', { d: sep(stars, 2) }));
    const more = l.rank.stay != null && first.rank.stay != null && curOf(l) === curOf(first) ? Math.round(l.rank.stay - first.rank.stay) : 0;
    if (more >= 1) raw.push(tr('extras.gap.price', { diff: money(more, l.currency) }));
    return raw.length ? `${line} · ${raw.join(tr('extras.and'))}` : line;
  }
  // „Warum nicht Platz 1?“: Rang, Punkteabstand, die Teile mit dem größten Rückstand, Preisunterschied, eigene Warnungen
  function whyNotFirst(l, first, pos = {}) {
    if (!l?.rank) return [];
    const at = pos.rank ? (pos.of ? tr('extras.atOf', { rank: pos.rank, of: pos.of }) : tr('extras.at', { rank: pos.rank })) : null;
    if (!first || l === first || l.id === first.id) return [tr('extras.why.best', { at: at || tr('extras.first'), score: l.rank.score })];
    const out = [`${at ? at + ': ' : ''}${tr('extras.why.behind', { n: first.rank.score - l.rank.score, title: title(first) })}`];
    const pts = x => Object.fromEntries((x.rank.breakdown || []).map(b => [b.key, b.points]));
    const a = pts(l), b = pts(first);
    for (const [k, d] of Object.keys({ ...a, ...b }).map(k => [k, (a[k] || 0) - (b[k] || 0)]).filter(([, d]) => d <= -1).sort((x, y) => x[1] - y[1]).slice(0, 3))
      out.push(tr('extras.why.part', { part: partName(k), a: Math.round(a[k] || 0), b: Math.round(b[k] || 0), d: Math.round(d) }));
    for (const [k, d] of Object.keys({ ...a, ...b }).map(k => [k, (a[k] || 0) - (b[k] || 0)]).filter(([, d]) => d >= 1).slice(0, 1))
      out.push(tr('extras.why.better', { part: partName(k), d: Math.round(d) }));
    if (l.rank.stay != null && first.rank.stay != null && curOf(l) === curOf(first) && Math.abs(l.rank.stay - first.rank.stay) >= 10)
      out.push(tr(l.rank.stay > first.rank.stay ? 'extras.why.dearer' : 'extras.why.cheaper', { diff: money(Math.abs(l.rank.stay - first.rank.stay), l.currency), stay: money(l.rank.stay, l.currency) }));
    for (const w of (l.rank.warn || []).slice(0, 2)) out.push('⚠️ ' + w);
    return out;
  }
  // Rabattschwellen bei 7 und 28 Nächten
  function discountThreshold(nights) {
    if (nights === 5 || nights === 6) return tr('extras.disc.week');
    if (nights >= 25 && nights <= 27) return tr('extras.disc.month');
    return null;
  }
  // Dieselbe Suche mit Anreise ±1 Tag (du öffnest die Links selbst, nichts wird geladen)
  function shiftLinks(url) {
    let u; try { u = new URL(url); } catch { return []; }
    const ciK = u.searchParams.has('checkin') ? 'checkin' : u.searchParams.has('check_in') ? 'check_in' : null;
    const coK = ciK === 'checkin' ? 'checkout' : 'check_out';
    const ci = ciK && u.searchParams.get(ciK), co = u.searchParams.get(coK);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(ci || '') || !/^\d{4}-\d{2}-\d{2}$/.test(co || '')) return [];
    const shift = (d, n) => new Date(Date.parse(d + 'T00:00:00Z') + n * 864e5).toISOString().slice(0, 10);
    return [-1, 1].map(n => { const x = new URL(u); x.searchParams.set(ciK, shift(ci, n)); x.searchParams.set(coK, shift(co, n)); for (const k of ['items_offset', 'cursor', 'pagination_search']) x.searchParams.delete(k); return { label: tr(n < 0 ? 'extras.shift.earlier' : 'extras.shift.later'), url: x.href }; });
  }
  // Filter-Vorschlag: „Mindestens 2 Schlafzimmer setzen entfernt 18 unpassende“
  function filterSuggestion(url, list, people) {
    if (!people || people < 3) return null;
    const need = Math.ceil(people / 2);
    const bad = list.filter(l => l.bedrooms != null && l.bedrooms < need).length;
    if (bad < 5) return null;
    let u; try { u = new URL(url); } catch { return null; }
    if (+u.searchParams.get('min_bedrooms') >= need) return null;
    u.searchParams.set('min_bedrooms', String(need));
    return { url: u.href, text: tr('extras.filter', { need, bad }) };
  }
  // IDEEN 827: Plan B. Sucht man im Top-Viertel des Viertel-Finders und liegen dort kaum Unterkünfte im Budget,
  // gibt es denselben Suchlink mit dem Kartenausschnitt um Platz 2. areas: Viertel der Reise, bestes zuerst.
  const PLANB_MIN = 3, PLANB_NEAR_M = 1200, PLANB_HALF_M = 900;
  function planB(url, list, ctx = {}) {
    const [first, second] = (ctx.areas || []).filter(a => a && Number.isFinite(a.lat) && Number.isFinite(a.lon) && a.name);
    if (!second || !(R().effectiveBudget(ctx) || ctx.budgetPerNight) || !list.length) return null;
    let u; try { u = new URL(url); } catch { return null; }
    if (!/^\/s\//.test(u.pathname)) return null;
    const q = u.searchParams, num = k => (q.get(k) ? Number(q.get(k)) : NaN);
    const lat = (num('ne_lat') + num('sw_lat')) / 2, lon = (num('ne_lng') + num('sw_lng')) / 2;
    const inFirst = list.filter(l => l.rank.area?.name === first.name);
    // Ohne Kartenausschnitt in der Adresse: die meisten Karten liegen im Top-Viertel
    const there = Number.isFinite(lat) && Number.isFinite(lon) ? globalThis.StayMatchCore.distM({ lat, lon }, first) <= PLANB_NEAR_M : inFirst.length * 2 > list.length;
    if (!there) return null;
    const fit = inFirst.filter(l => !l.rank.disliked && !l.rank.twinOf && l.rank.parts.price != null && l.rank.parts.price >= R().PRICE_OK).length;
    // ohne einen einzigen bekannten Preis lässt sich nichts behaupten
    if (fit >= PLANB_MIN || !list.some(l => l.rank.parts.price != null)) return null;
    const dLat = PLANB_HALF_M / 111320, dLon = PLANB_HALF_M / (111320 * Math.cos(second.lat * Math.PI / 180));
    for (const k of ['items_offset', 'cursor', 'pagination_search', 'bbox', 'center_lat', 'center_lng', 'zoom', 'zoom_level', 'place_id', 'federated_search_session_id']) q.delete(k);
    q.set('ne_lat', (second.lat + dLat).toFixed(5)); q.set('ne_lng', (second.lon + dLon).toFixed(5));
    q.set('sw_lat', (second.lat - dLat).toFixed(5)); q.set('sw_lng', (second.lon - dLon).toFixed(5));
    q.set('search_by_map', 'true');
    return { url: u.href, first: first.name, second: second.name, fit };
  }
  // Allein reisen: gut bewertetes Privatzimmer als günstige Alternative zur ganzen Wohnung
  function soloAlternative(list, top, ctx = {}) {
    if (ctx.people !== 1 || !top[0]) return null;
    const t = top[0], tn = night(t, ctx.nights);
    if (!tn || PRIVATE.test(`${t.kind} ${t.title}`)) return null;
    const c = list.filter(l => PRIVATE.test(String(l.kind)) && isTrusted(l) && (l.rating || 0) >= 4.7 && curOf(l) === curOf(t) && night(l, ctx.nights) != null && night(l, ctx.nights) <= tn * 0.6)
      .sort((a, b) => night(a, ctx.nights) - night(b, ctx.nights))[0];
    return c ? { id: c.id, text: tr('extras.solo', { title: title(c), pct: Math.round((1 - night(c, ctx.nights) / tn) * 100) }) } : null;
  }
  // Ausreißer gegen die eigene Filterblase: sehr gut bewertet, aber anders als dein Geschmack
  function outlierPick(list, top, ctx = {}) {
    if (!ctx.taste) return null;
    const ids = new Set(top.map(l => l.id));
    const c = list.filter(l => !ids.has(l.id) && !l.rank?.disliked && l.rank?.parts?.taste != null && l.rank.parts.taste <= 0.5 && (l.rating || 0) >= 4.9 && (l.reviewCount || 0) >= 20 && l.rank.score >= 55)
      .sort((a, b) => b.rank.score - a.rank.score)[0];
    return c ? { id: c.id, text: tr('extras.outlier', { title: title(c), rating: sep(c.rating, 2), score: c.rank.score }) } : null;
  }
  // Weiterblättern lohnt nicht mehr: die zuletzt geöffnete Seite brachte nichts für die Top 3
  function stopPaging(pool, list, top) {
    if (!pool || (pool.pages || []).length < 3 || top.length < 3) return null;
    const last = pool.pages.at(-1), min = Math.min(...top.map(l => l.rank.score));
    const lastIds = new Set(Object.values(pool.items || {}).filter(i => i.page === last).map(i => i.id));
    if (!lastIds.size) return null;
    const better = list.filter(l => lastIds.has(l.id) && l.rank.score >= Math.max(70, min)).length;
    return better ? null : tr('extras.stopPaging');
  }
  // Kartenausschnitt-Tipp: alle besten Treffer in einer Ecke
  function mapCorner(list, top) {
    const pts = list.filter(l => l.lat != null && l.lon != null);
    const tp = top.filter(l => l.lat != null && l.lon != null);
    if (pts.length < 15 || tp.length < 3) return null;
    const lats = pts.map(l => l.lat), lons = pts.map(l => l.lon);
    const midLat = (Math.min(...lats) + Math.max(...lats)) / 2, midLon = (Math.min(...lons) + Math.max(...lons)) / 2;
    const quad = l => (l.lat >= midLat ? 'n' : 's') + (l.lon >= midLon ? 'e' : 'w');
    const qs = new Set(tp.map(quad));
    return qs.size === 1 ? tr('extras.mapCorner', { q: tr('extras.quad.' + [...qs][0]) }) : null;
  }
  // Budget-Rest für Platz 1 (Reisebudget ist in €)
  function budgetRest(first, ctx = {}) {
    const eb = R().effectiveBudget(ctx);
    if (!first || !eb || first.rank?.stay == null || first.rank?.parts?.price == null) return null;
    const share = first.rank.stay / eb;
    if (share > 1) return null;
    const rest = eb - first.rank.stay;
    return tr('extras.rest', { pct: Math.round(share * 100), rest: money(rest, ctx.budgetCurrency || R().normCur(first.currency)), pp: ctx.people > 1 ? tr('extras.rest.pp', { amount: money(rest / ctx.people, ctx.budgetCurrency || R().normCur(first.currency)) }) : '' });
  }
  // Was kostet ein Stern mehr? Lineare Regression Nachtpreis gegen Bayes-Sterne (ab 10 Karten mit ≥ 5 Bewertungen)
  function starPrice(list, ctx = {}) {
    const cur = mainCurrency(list);
    const pts = list.filter(l => l.rating != null && (l.reviewCount || 0) >= 5 && curOf(l) === cur).map(l => [R().bayesStars(l.rating, l.reviewCount), night(l, ctx.nights)]).filter(([, y]) => y != null);
    if (pts.length < 10) return null;
    const mx = pts.reduce((s, p) => s + p[0], 0) / pts.length, my = pts.reduce((s, p) => s + p[1], 0) / pts.length;
    const sxx = pts.reduce((s, p) => s + (p[0] - mx) ** 2, 0), sxy = pts.reduce((s, p) => s + (p[0] - mx) * (p[1] - my), 0);
    if (sxx < 0.01) return null;
    const per01 = sxy / sxx * 0.1;
    return per01 >= 1 ? tr('extras.starPrice', { amount: money(per01, shownCurrency(list, cur)) }) : null;
  }
  // Gesamtpreis-Schalter: Airbnb zeigt Nachtpreise ohne Gebühren
  function totalSwitchHint(list, nights) {
    const known = list.filter(l => l.priceWord && l.totalPrice != null);
    if (!nights || nights < 2 || known.length < 5) return null;
    return known.every(l => !l.isTotal) ? tr('extras.totalSwitch') : null;
  }
  // Preisanzeige wechselt zwischen den gesammelten Seiten (Gesamt- und Nachtpreise gemischt)
  function mixedUnits(pool) {
    const by = {};
    for (const i of Object.values(pool?.items || {})) if (i.priceWord && i.totalPrice != null) (by[i.page] ||= new Set()).add(i.isTotal ? 'T' : 'N');
    const units = new Set(Object.values(by).flatMap(x => x.size === 1 ? [...x] : []));
    return Object.keys(by).length >= 2 && units.size === 2 ? tr('extras.mixedUnits') : null;
  }
  // Zwei Wohnungen nebeneinander (unter 200 m) für große Gruppen, zusammen günstiger als die günstigste große?
  function distM(a, b) { const C = root.StayMatchCore; if (C?.distM) return C.distM(a, b); const r = Math.PI / 180, x = (b.lon - a.lon) * r * Math.cos((a.lat + b.lat) / 2 * r), y = (b.lat - a.lat) * r; return Math.sqrt(x * x + y * y) * 6371000; }
  function twoFlats(list, ctx = {}) {
    const people = ctx.people || 0;
    if (people < 6) return null;
    const cap = l => l.sleeps ?? l.beds ?? null;
    const big = list.filter(l => cap(l) >= people && l.rank?.stay != null).sort((a, b) => a.rank.stay - b.rank.stay)[0];
    const small = list.filter(l => l.lat != null && cap(l) != null && cap(l) < people && l.rank?.stay != null && (l.rating == null || l.rating >= 4.5)).slice(0, 200);
    let best = null;
    for (let i = 0; i < small.length; i++) for (let j = i + 1; j < small.length; j++) {
      const a = small[i], b = small[j];
      if (cap(a) + cap(b) < people || curOf(a) !== curOf(b)) continue;
      const d = distM(a, b);
      if (d > 200) continue;
      const sum = a.rank.stay + b.rank.stay;
      if (!best || sum < best.sum) best = { a, b, sum, d };
    }
    if (!best || (big && (curOf(big) !== curOf(best.a) || best.sum >= big.rank.stay * 0.95))) return null;
    return { ids: [best.a.id, best.b.id], text: tr('extras.twoFlats', { d: I18n.dist(Math.round(best.d)), a: title(best.a), b: title(best.b), sum: money(best.sum, best.a.currency), less: big ? tr('extras.twoFlats.less', { amount: money(big.rank.stay - best.sum, best.a.currency) }) : '' }) };
  }
  // Ungewöhnlich teuer / Wochenend-Aufschlag aus deinen eigenen früheren Suchen (log: [{ path, ci, nights, med, cur }])
  function priceHistoryNotes(log, now) {
    const out = [];
    if (!now || !now.med) return out;
    const same = (log || []).filter(e => e.path === now.path && e.cur === now.cur && e.ci !== now.ci && e.med);
    const prev = same.at(-1);
    if (prev && now.med / prev.med >= 1.5) out.push(tr('extras.hist.dear', { x: sep(now.med / prev.med), ci: prev.ci }));
    // R7-506: Suchen mit Anreise ±1 Tag und gleich vielen Nächten (z. B. über die Verschiebe-Links) direkt vergleichen
    const day = d => Date.parse(d + 'T00:00:00Z') / 864e5;
    for (const e of new Map(same.filter(e => e.nights === now.nights && Math.abs(day(e.ci) - day(now.ci)) === 1).map(e => [e.ci, e])).values()) {
      const pct = Math.round((e.med / now.med - 1) * 100);
      out.push(tr('extras.hist.shift' + (pct < -1 ? 'Cheaper' : pct > 1 ? 'Dearer' : 'Same'), { ci: e.ci, med: money(e.med, now.cur), pct: Math.abs(pct) }));
    }
    const wk = e => { const d = new Date(e.ci + 'T12:00:00Z').getUTCDay(); return (d === 5 || d === 6) && e.nights <= 3; };
    // je Anreise und Nächte nur die letzte Beobachtung, sonst zählt eine oft geöffnete Suche mehrfach
    const all = [...new Map([...same, now].filter(e => e.ci && e.nights).map(e => [e.ci + '|' + e.nights, e])).values()];
    const we = med(all.filter(wk).map(e => e.med)), wd = med(all.filter(e => !wk(e) && e.nights <= 4).map(e => e.med));
    if (we && wd && we / wd >= 1.1) out.push(tr('extras.hist.weekend', { pct: Math.round((we / wd - 1) * 100) }));
    return out;
  }
  // A3: Preisverlauf je Stadt. Je Suche (Stadt, Anreise, Nächte, Währung) und Tag ein Eintrag, der letzte des Tages zählt.
  // Gibt das neue Protokoll zurück oder null, wenn sich nichts geändert hat.
  const PRICE_LOG_MAX = 400; // IDEEN 281: der Preis-Kalender braucht mehr als die letzten paar Suchen (je Eintrag ca. 100 Bytes)
  function logPrice(log, entry) {
    const day = ms => new Date(ms).toDateString();
    const same = e => e.path === entry.path && e.ci === entry.ci && e.nights === entry.nights && e.cur === entry.cur;
    const old = (log || []).find(e => same(e) && e.at && day(e.at) === day(entry.at));
    if (old && old.med === entry.med) return null;
    // Einträge ohne Zeitstempel (frühere Version) ersetzt die neue Beobachtung derselben Suche
    return [...(log || []).filter(e => !(same(e) && (!e.at || e === old))), entry].slice(-PRICE_LOG_MAX);
  }
  // Die letzten fünf Beobachtungen dieser Stadt: Suchtag, Median je Nacht, Anreise (ohne Anreise sind Mediane nicht vergleichbar)
  function priceTimeline(log, now) {
    if (!now) return null;
    const pts = (log || []).filter(e => e.path === now.path && e.cur === now.cur && e.at && e.med && e.ci).sort((a, b) => a.at - b.at).slice(-5);
    if (pts.length < 2) return null;
    const day = d => I18n.date(d, { day: 'numeric', month: 'short' });
    return tr('extras.hist.line', { points: pts.map(e => tr('extras.hist.point', { at: day(e.at), med: money(e.med, e.cur), ci: day(e.ci + 'T12:00:00') })).join(' · ') });
  }
  // Monatsvergleich („Mai vs. Juni“): Mitte je Nacht nach Anreisemonat dieser Stadt und Währung. Je Anreise und Nächte zählt nur die
  // letzte Beobachtung. Verglichen wird der Monat der aktuellen Suche mit bis zu drei anderen (den nächstliegenden).
  function monthCompare(log, now) {
    if (!now?.ci || !now.med) return [];
    const same = (log || []).filter(e => e.path === now.path && e.cur === now.cur && e.ci && e.med);
    const months = new Map();
    for (const e of new Map([...same, now].map(e => [e.ci + '|' + e.nights, e])).values()) {
      const m = e.ci.slice(0, 7);
      months.set(m, [...(months.get(m) || []), e.med]);
    }
    const cur = now.ci.slice(0, 7), own = Math.round(med(months.get(cur)));
    const nr = m => +m.slice(0, 4) * 12 + +m.slice(5, 7);
    const name = m => I18n.date(m + '-15T12:00:00', { month: 'long', year: 'numeric' });
    return [...months.keys()].filter(m => m !== cur)
      .sort((a, b) => Math.abs(nr(a) - nr(cur)) - Math.abs(nr(b) - nr(cur)) || a.localeCompare(b)).slice(0, 3).sort()
      .map(m => {
        const other = Math.round(med(months.get(m))), pct = Math.round((own / other - 1) * 100);
        return tr(pct > 0 ? 'extras.month.dear' : pct < 0 ? 'extras.month.cheap' : 'extras.month.same',
          { month: name(cur), other: name(m), pct: Math.abs(pct), a: money(own, now.cur), b: money(other, now.cur), na: months.get(cur).length, nb: months.get(m).length });
      });
  }
  // Alles für den Abschnitt „Mehr zu dieser Seite“

  // „Seit deinem letzten Besuch“: Vergleich der Trefferliste dieser Suche mit dem Stand des vorigen Besuchs (alles lokal).
  // entry: { base: {id:[preis,isTotal]}|null, basePages, baseAt, cur: {...}, curPages, curAt }. Ein neuer Besuch beginnt nach 30 Minuten Pause.
  // „Verschwunden“ nur, wenn heute mindestens so viele Seiten offen waren wie damals (sonst fehlen die Treffer nur, weil du nicht geblättert hast).
  const VISIT_GAP = C.VISIT_WINDOW_MS, VISIT_MAX = 12;
  function sinceLastVisit(entry, listings, pages = 1, now = Date.now()) {
    const cur = {};
    for (const l of listings || []) if (l?.id) cur[l.id] = [l.totalPrice ?? null, !!l.isTotal];
    let e = entry && entry.cur ? { ...entry } : null;
    if (e && now - (e.curAt || 0) > VISIT_GAP) e = { base: e.cur, basePages: e.curPages || 1, baseAt: e.curAt, cur: {}, curPages: 0, curAt: now };
    if (!e) e = { base: null, basePages: 0, baseAt: 0, cur: {}, curPages: 0, curAt: now };
    const merged = { ...e.cur, ...cur }; // Seiten desselben Besuchs sammeln sich an
    const next = { ...e, cur: merged, curPages: Math.max(e.curPages || 0, pages), curAt: now };
    if (!e.base) return { entry: next, diff: null };
    const base = e.base, ids = Object.keys(merged);
    const fresh = ids.filter(id => !(id in base));
    const cheaper = ids.filter(id => id in base && base[id][0] != null && merged[id][0] != null && base[id][1] === merged[id][1] && merged[id][0] <= base[id][0] * 0.97)
      .map(id => ({ id, from: base[id][0], to: merged[id][0] }));
    const dearer = ids.filter(id => id in base && base[id][0] != null && merged[id][0] != null && base[id][1] === merged[id][1] && merged[id][0] >= base[id][0] * 1.03).length;
    const gone = pages >= (e.basePages || 1) ? Object.keys(base).filter(id => !(id in merged)) : [];
    return { entry: next, diff: { since: e.baseAt, fresh, cheaper, dearer, gone } };
  }
  function visitStore(visits, key, entry) {
    const all = { ...(visits || {}), [key]: entry };
    const keys = Object.keys(all).sort((a, b) => (all[b].curAt || 0) - (all[a].curAt || 0)).slice(0, VISIT_MAX);
    return Object.fromEntries(keys.map(k => [k, all[k]]));
  }
  function visitText(d, now = Date.now()) {
    if (!d || !(d.fresh.length || d.cheaper.length || d.gone.length)) return null;
    const days = Math.max(0, Math.floor((now - d.since) / 864e5));
    const when = days === 0 ? tr('extras.visit.today') : days === 1 ? tr('extras.visit.yesterday') : tr('extras.visit.ago', { days });
    const parts = [d.fresh.length && tr('extras.visit.new', { c: d.fresh.length }), d.cheaper.length && tr('extras.visit.cheaper', { c: d.cheaper.length }), d.gone.length && tr('extras.visit.gone', { c: d.gone.length })].filter(Boolean);
    return tr('extras.visit.line', { when, parts: jn(parts) });
  }

  function pageInsights(list, top, ctx = {}, opt = {}) {
    const lines = [];
    const add = x => { if (x) lines.push(typeof x === 'string' ? x : x.text); };
    add(budgetRest(top[0], ctx));
    add(budgetLever(list, ctx));
    cheapTwins(top, list).forEach(add);
    add(soloAlternative(list, top, ctx));
    add(twoFlats(list, ctx));
    add(outlierPick(list, top, ctx));
    add(discountThreshold(ctx.nights));
    add(starPrice(list, ctx));
    add(stopPaging(opt.pool, list, top));
    add(mapCorner(list, top));
    (opt.history || []).forEach(add);
    add(cancelTradeoff(top, ctx.known, opt.checkin));
    add(opt.lastYear);
    if (opt.listings) add(robustness(opt.listings, ctx, top.map(l => l.id), opt.pick));
    return lines;
  }

  // ================= Teil 3: Popup und Verlauf =================
  // Link-Echtheit: exakt eine Airbnb-Domain aus der Liste? Nachbauten („airbnb-secure-pay.com“) erkennen
  const OFFICIAL_EXTRA = ['abnb.me']; // Kurzlink-Domain
  function linkCheck(url, domains) {
    let u; try { u = new URL(String(url).trim()); } catch { return { ok: false, text: tr('extras.link.invalid') }; }
    const host = u.hostname.toLowerCase().replace(/^www\./, '');
    // abnb.me ist die offizielle Kurzlink-Domain; weitere offizielle Landesdomains
    if (domains.includes(host) || OFFICIAL_EXTRA.includes(host)) return u.protocol === 'https:' ? { ok: true, text: tr('extras.link.ok', { host }) } : { ok: false, text: tr('extras.link.nohttps') };
    if (/a[i1l]r[bh]n[bh]|airbnb/i.test(host)) return { ok: false, scam: true, text: tr('extras.link.fake', { host }) };
    return { ok: false, text: tr('extras.link.foreign', { host }) };
  }
  // Merkliste eines Freundes (Text aus „Merkliste kopieren“): Unterkunfts-Ids einsammeln
  function friendIds(text) { return [...new Set([...S(text).matchAll(/\/(?:rooms\/(?:[a-z]+\/)?|luxury\/listing\/)(\d+)/g)].map(m => m[1]))]; }
  // R7-645: aufeinanderfolgende gebuchte Etappen: passen Check-out, Fahrzeit und Check-in zusammen?
  // Fahrzeit nur grob (Luftlinie × 1,3 bei 70 km/h). Ohne Zeiten in den Hausregeln kein Urteil.
  const clock = h => `${Math.floor(h)}${h % 1 ? ':' + String(Math.round(h % 1 * 60)).padStart(2, '0') : ''}`;
  const booked = items => (items || []).filter(i => i.booked).sort((a, c) => S(a.booked.checkin).localeCompare(S(c.booked.checkin)));
  function stageLink(a, b) {
    if (!a.booked?.checkout || a.booked.checkout !== b.booked?.checkin) return null;
    const out = a.houseRules?.checkoutBy, from = b.houseRules?.checkinFrom ?? null;
    let until = b.houseRules?.checkinUntil ?? null;
    if (out == null || (from == null && until == null)) return null;
    const closes = until; // Anzeige wie im Inserat; „16 bis 0 Uhr“ endet für den Vergleich am nächsten Tag
    if (until != null && from != null && until <= from) until += 24;
    const known = [a.lat, a.lon, b.lat, b.lon].every(Number.isFinite);
    const drive = known ? Math.round(distM(a, b) * 1.3 / 70000 * 2) / 2 : null;
    const arrive = out + (drive || 0);
    // ohne Fahrzeit kein Urteil
    const problem = drive == null ? null : arrive > (until ?? 24) ? 'late' : from != null && from - arrive >= 1 ? 'wait' : null;
    const parts = [tr('extras.chain.out', { t: clock(out) }), drive == null ? tr('extras.chain.noDrive') : drive ? tr('extras.chain.drive', { h: sep(drive) }) : null,
      from != null ? tr('extras.chain.in', { t: clock(from) }) : tr('extras.chain.until', { t: clock(closes) })].filter(Boolean);
    const verdict = problem === 'late' ? tr('extras.chain.late', { t: clock(closes ?? 24) }) : problem === 'wait' ? tr('extras.chain.wait', { h: sep(Math.round((from - arrive) * 2) / 2) }) : drive == null ? '' : tr('extras.chain.ok');
    return { problem, text: parts.join(', ') + (verdict ? ` (${verdict})` : '') };
  }
  function chainNotes(items) {
    const b = booked(items);
    return b.slice(1).map((next, n) => { const l = stageLink(b[n], next); return l?.problem ? `${n + 1} → ${n + 2}: ${l.text}` : null; }).filter(Boolean);
  }

  // Gebuchte Etappen als Text: Reihenfolge, Daten, Preis pro Kopf, Storno-Kette, Wechselkosten (Reinigung)
  function tripsText(items) {
    const b = booked(items);
    if (!b.length) return '';
    const lines = [tr('extras.trip.head')];
    let clean = 0, cleanCur = null, cleanN = 0;
    b.forEach((i, n) => {
      const link = n ? stageLink(b[n - 1], i) : null;
      if (link) lines.push('', tr('extras.chain.line', { x: link.text }));
      const k = i.booked, pp = k.total && k.people > 1 ? tr('extras.trip.pp', { amount: money(k.total / k.people, k.currency) }) : k.total ? ` · ${money(k.total, k.currency)}` : '';
      lines.push('', `${n + 1}. ${i.title || tr('extras.defaultTitle')}${i.locality ? ` (${i.locality})` : ''}`, `   ${tr('extras.trip.dates', { from: k.checkin || '?', to: k.checkout || '?' })}${pp}`,
        `   ${tr('extras.trip.cancel', { x: k.cancel ? (k.cancel !== 'ja' ? tr('extras.trip.freeUntil', { d: k.cancel }) : tr('extras.trip.free')) : tr('extras.trip.notFree') })}`);
      if (i.url) lines.push(`   ${i.url}`);
      if (i.extra?.fees?.cleaning) { clean += i.extra.fees.cleaning; cleanCur = i.extra.fees.currency; cleanN++; }
    });
    if (b.length >= 2 && cleanN >= 2) lines.push('', tr('extras.trip.clean', { c: cleanN, amount: money(clean, cleanCur) }));
    return lines.join('\n');
  }
  // Datenauskunft: was liegt lokal?
  // R7-726: Einstellungen mit den Beschriftungen aus dem Popup; nur gespeicherte Werte
  function settingsText(st) {
    const label = k => tr(k).replace(/:\s*$/, '');
    const onOff = v => tr(v ? 'extras.store.on' : 'extras.store.off');
    const SHOW = {
      lang: ['popup.lang', v => (v === 'en' ? 'English' : 'Deutsch')], theme: ['popup.theme', v => tr('popup.theme.' + (['light', 'dark'].includes(v) ? v : 'auto'))],
      fontScale: ['popup.scale', v => Math.round(v * 100) + ' %'], topN: ['popup.topN', String], panelSide: ['popup.side', v => tr(v === 'left' ? 'opts.side.left' : 'opts.side.right')],
      showBadges: ['popup.badges', onOff], sortCards: ['popup.sortCards', onOff], hideUnfit: ['popup.hideUnfit', onOff], panelPhotos: ['popup.photos', onOff],
      scoreOnly: ['popup.scoreOnly', onOff], blind: ['popup.blind', onOff],
    };
    return Object.entries(SHOW).filter(([k]) => st?.[k] != null).map(([k, [name, show]]) => `${label(name)}: ${show(st[k])}`).join(' · ');
  }
  const NOTE_MAX = 10;
  function storageSummary(all) {
    const ls = Object.entries(all || {}).filter(([k]) => k.startsWith('l:')).map(([, v]) => v);
    const n = f => ls.filter(f).length;
    const noted = ls.filter(i => i.note), trip = all?.trip, quick = all?.quick || {};
    const wishes = (quick.wishes || []).map(k => R()?.WISHES?.[k]?.label || R()?.REVIEW_WISHES?.[k]?.[0] || EXTRA_WISHES[k]?.label || k);
    const settings = settingsText(all?.settings), struck = all?.tasteIgnore || [];
    const SHOWN = ['settings', 'trip', 'pool', 'priceLog', 'friendPool', 'friendLikes', 'quick', 'tasteIgnore'];
    const other = Object.keys(all || {}).filter(k => !k.startsWith('l:') && !SHOWN.includes(k)).length;
    return [
      tr('extras.store.history', { c: ls.length, up: n(i => i.vote === 1), down: n(i => i.vote === -1), notes: n(i => i.note), booked: n(i => i.booked) }),
      ...noted.slice(0, NOTE_MAX).map(i => `📝 ${i.title || tr('popup.stay')}: ${i.note}`),
      noted.length > NOTE_MAX ? tr('extras.store.moreNotes', { c: noted.length - NOTE_MAX }) : null,
      tr('extras.store.excerpts', { a: n(i => i.reviewTexts?.length), b: n(i => i.priceHistory?.length) }),
      trip ? tr('extras.store.trip', { city: trip.city || '?', c: trip.people?.length || 0 }) : tr('extras.store.noTrip'),
      trip?.checkin ? tr('extras.store.tripDates', { from: trip.checkin, to: trip.checkout || '?' }) : null,
      trip?.budget ? tr('extras.store.tripBudget', { b: trip.budget }) : null,
      all?.pool ? tr('extras.store.pool', { c: (all.pool.pages || []).length }) : null,
      all?.priceLog?.length ? tr('extras.store.priceLog', { c: all.priceLog.length }) : null,
      all?.friendPool ? tr('extras.store.friendPool', { c: Object.keys(all.friendPool.items || {}).length }) : null,
      all?.friendLikes ? tr('extras.store.friends', { c: Object.keys(all.friendLikes).length }) : null,
      all?.partnerTaste ? tr('extras.store.partner', { c: (all.partnerTaste.items || []).length }) : null,
      wishes.length ? tr('extras.store.wishes', { list: wishes.join(', ') }) : null,
      quick.budgetNight ? tr('extras.store.budgetNight', { b: quick.budgetNight }) : null,
      struck.length ? tr('extras.store.struck', { list: struck.join(', ') }) : null,
      settings ? tr('extras.store.settings', { list: settings }) : null,
      other ? tr('extras.store.rest', { c: other }) : null,
      tr('extras.store.local'),
    ].filter(Boolean);
  }

  // ================= Teil 4: weitere Hinweise =================
  // Last-Minute- oder Frühbucher-Rabatt im Buchungsbereich
  const lastMinute = t => /last[- ]?minute|kurzfristig\w* rabatt|frühbucher\w*|early[- ]bird|réduction de dernière minute|descuento de última hora/i.test(S(t));
  // Rabatt-Ehrlichkeit: war der „Normalpreis“ bei einem früheren Besuch (gleiche Reise) schon so niedrig?
  function discountHonesty(was, now, history, key) {
    if (!was || !now || was <= now) return null;
    const same = (history || []).filter(e => e.p && key(e));
    const low = same.length ? Math.min(...same.map(e => e.p)) : null;
    return low != null && low <= now * 1.02 ? tr('extras.honesty', { low: fmt(low) }) : null;
  }
  // Teilbewertungen (Sauberkeit, Genauigkeit, Check-in, Kommunikation, Lage, Preis-Leistung)
  const SUB = { clean: /sauberkeit|cleanliness|propreté|limpieza|pulizia/i, accuracy: /genauigkeit|accuracy|exactitude|veracidad|precisione/i, checkin: /check-?in|arrivée|llegada/i,
    communication: /kommunikation|communication|comunicación|comunicazione/i, location: /\blage\b|location|emplacement|ubicación|posizione/i, value: /preis-leistung|value|qualité-prix|calidad-precio|qualità-prezzo/i };
  function subRatings(t) {
    const out = {};
    for (const line of S(t).split(/\n/)) for (const [k, re] of Object.entries(SUB)) {
      if (out[k] != null || !re.test(line)) continue;
      const m = line.match(/(\d)[.,](\d)\b/) || null;
      if (m) out[k] = +(m[1] + '.' + m[2]);
    }
    // „Sauberkeit\n4,5“: Zahl in der nächsten Zeile
    const lines = S(t).split(/\n/).map(x => x.trim());
    lines.forEach((l, i) => { for (const [k, re] of Object.entries(SUB)) if (out[k] == null && re.test(l) && l.length < 30) { const m = (lines[i + 1] || '').match(/^(\d)[.,](\d)$/); if (m) out[k] = +(m[1] + '.' + m[2]); } });
    return Object.fromEntries(Object.entries(out).filter(([, v]) => v >= 1 && v <= 5));
  }
  const subName = k => tr('extras.sub.' + k);
  function subRatingNotes(sub, wishes) {
    const warn = [], info = [];
    if (!sub || !Object.keys(sub).length) return { warn, info };
    if ((wishes || []).includes('clean') && sub.clean != null && sub.clean < 4.6) warn.push(tr('extras.sub.warnClean', { v: sep(sub.clean) }));
    const low = Object.entries(sub).filter(([k, v]) => v < 4.5 && !(k === 'clean' && (wishes || []).includes('clean'))).map(([k, v]) => `${subName(k)} ${sep(v)}`);
    if (low.length) info.push(tr('extras.sub.low', { list: jn(low) }));
    return { warn, info };
  }
  // Kontaktdaten markiert (Telefon, Mail): außerhalb der Plattform zahlen ist ein häufiger Betrug
  const contactLike = t => /[\w.+-]+@[\w-]+\.[a-z]{2,}|(?:\+|00)\d[\d\s()/-]{7,}\d|(?<![\w.\-/])0[1-9]\d{1,4}[\s/-]?\d{6,}(?!\d)/i.test(S(t));
  // Gastgeber hat viele Bewertungen (Bilanz für neue Inserate)
  function hostReviewCount(t) { const m = S(t).match(/(\d{1,3}(?:[.,]\d{3})*|\d+)\s*(?:bewertungen|reviews|commentaires|evaluaciones|reseñas|recensioni)/i); return m ? +m[1].replace(/[.,]/g, '') : null; }
  // Gesamtnote des Gastgebers („4,9 ★“, „4,90 Bewertung“); nur mit Nachkommastelle, „1 Bewertung“ ist eine Anzahl
  function hostRating(t) { const m = S(t).match(/(?<![\d.,])([1-4][.,]\d{1,2}|5[.,]0{1,2})\s*(?:★|(?:von|out of)\s+5|sterne|stars|bewertung(?!en)|rating|durchschnittsbewertung)/i); return m ? +m[1].replace(',', '.') : null; }
  // R7-550: Behauptet der Titel „am Strand“ oder „5 Min. zur Metro“? Dann gegen Strände und Stationen aus dem Viertel-Finder rechnen.
  const PLACE = /(strand|beach|metro|u-?bahn|s-?bahn|subway|tube|tram|station|bahnhof|métro|metropolitana)(?![\p{L}])/.source;
  const MIN = /(?<!\d)(\d{1,2})\s*(?:min(?:uten|utes|ute|s)?(?![\p{L}])\.?|['′])/.source;
  const FILL = /\s*(?:(?:zu fuß|walk(?:ing)?|à pied)\s+)?(?:(?:zur|zum|zu|bis zur|bis zum|von der|vom|to|from|à la|du|al|del|a la)\s+)?(?:(?:the|der|dem)\s+)?/.source;
  const MIN_TO = new RegExp(MIN + FILL + PLACE, 'iu');
  const AT_BEACH = /(?<![\p{L}])(?:am strand|strandnah\w*|strandlage|direkt am meer|beachfront|on the beach|near (?:the )?beach|steps (?:to|from) (?:the )?beach)(?![\p{L}])/iu;
  const AT_METRO = /(?<![\p{L}])(?:nahe|near|next to|direkt an der)\s+(?:der\s+|the\s+)?(?:metro|u-?bahn|subway)(?![\p{L}])/iu;
  const BY_VEHICLE = /(?<![\p{L}])(?:auto|car|drive|driving|fahrt|fahrminuten|bus|taxi|rad|fahrrad|bike)(?![\p{L}])/iu;
  function placeClaim(title) {
    const s = S(title);
    let m = s.match(MIN_TO);
    if (m && /\d\s*(?:h|std\.?|stunden?|hours?|hrs?)\s*(?:(?:und|and)\s+)?$/i.test(s.slice(0, m.index))) return null; // „1h 5 min“ sind nicht 5 Minuten
    if (m && !BY_VEHICLE.test(s.slice(Math.max(0, m.index - 12), m.index + m[0].length + 12))) return { beach: /strand|beach/i.test(m[2]), claim: m[0], walk: +m[1] * 80 };
    if ((m = s.match(AT_BEACH))) return { beach: true, claim: m[0], walk: 500 };
    if ((m = s.match(AT_METRO))) return { beach: false, claim: m[0], walk: 400 };
    return null;
  }
  // Airbnb zeigt die Lage nur auf ±500 m, dazu 500 m Spielraum: erst deutlich weiter gilt als Widerspruch.
  // Nur nahe an einem Viertel der Reise, sonst fehlen dort die Daten und alles wirkte weit weg.
  function locationClaim(listing, trip) {
    const c = placeClaim(listing?.title);
    if (!c || listing.lat == null || listing.lon == null || R().areaFor(listing, trip?.areas)?.dist == null) return null;
    const points = (c.beach ? trip.beaches : trip.stations) || [];
    // Nur wenn die abgefragte Fläche den ganzen Umkreis abdeckt, kann nichts Näheres außerhalb liegen
    const limit = Math.max(1400, c.walk + 1000), [s, w, n, e] = trip.bbox || [];
    const lat0 = +listing.lat, lon0 = +listing.lon; // JSON-LD liefert Koordinaten auch als Text
    const dLat = limit / 111320, dLon = dLat / Math.cos(lat0 * Math.PI / 180);
    // Gespeicherte Orte können aus einer um bis zu 0,001° anderen Fläche stammen (Cache-Schlüssel auf 3, Abfrage auf 4 Stellen gerundet)
    const PAD = 0.0011;
    if (!(lat0 - dLat >= s + PAD && lat0 + dLat <= n - PAD && lon0 - dLon >= w + PAD && lon0 + dLon <= e - PAD)) return null;
    let m = Infinity;
    for (const [lat, lon] of points) m = Math.min(m, root.StayMatchCore.distM(listing, { lat, lon }));
    if (!Number.isFinite(m) || m <= limit) return null;
    return tr(c.beach ? 'extras.loc.beach' : 'extras.loc.station', { claim: c.claim, km: sep(m / 1000) });
  }
  // Storno-Preis-Abwägung: zwei fast gleich gute Top-Inserate, eines kostenlos stornierbar (von der Unterkunftsseite bekannt)
  function cancelTradeoff(top, known, checkin) {
    const k = l => known?.get?.(l.id)?.cancellation?.kind || null;
    for (let i = 0; i < top.length; i++) for (let j = 0; j < top.length; j++) {
      const a = top[i], b = top[j];
      if (i === j || k(a) !== 'free' || !k(b) || k(b) === 'free' || a.rank?.stay == null || b.rank?.stay == null) continue;
      if (Math.abs(a.rank.score - b.rank.score) > 5 || a.rank.stay <= b.rank.stay) continue;
      // R7-516: die Frist dazu, als Tage vor der Anreise (ohne Anreise oder unlesbar: wie Airbnb sie nennt)
      const until = known.get(a.id).cancellation.until || null;
      const day = until && root.StayMatchReminders?.parseCancelDate(until, { checkin });
      const n = day && /^\d{4}-\d{2}-\d{2}$/.test(checkin || '') ? Math.round((Date.parse(checkin) - Date.parse(day)) / 864e5) : null;
      const v = { i: i + 1, diff: money(a.rank.stay - b.rank.stay, a.currency), j: j + 1, n, until };
      return tr(n > 0 ? 'extras.cancelTradeoff.days' : until ? 'extras.cancelTradeoff.until' : 'extras.cancelTradeoff', v);
    }
    return null;
  }
  // Vorjahresvergleich: früher gebuchte Unterkunft in derselben Stadt
  function lastYear(booked, cityPath, medNow, cur) {
    const city = decodeURIComponent(String(cityPath || '').split('/')[2] || '').split(/--|[–,]/)[0].replace(/-/g, ' ').trim().toLowerCase();
    if (!city || !medNow) return null;
    const b = (booked || []).filter(i => i.booked && i.pricePerNight && String(i.city || i.locality || '').toLowerCase().replace(/-/g, ' ').includes(city) && (R().normCur(i.currency) || '€') === (cur || '€') && i.booked.checkin)
      .sort((x, y) => S(y.booked.checkin).localeCompare(S(x.booked.checkin)))[0];
    return b ? tr('extras.lastYear', { ci: b.booked.checkin, p: money(b.pricePerNight, b.currency), m: money(medNow, cur) }) : null;
  }

  // R7-581: Schulferien zu Hause. Tabelle aus ferien.js (erzeugt aus web/data/ferien/); kein Treffer heißt nicht „keine Ferien“
  const STATES = 'BW BY BE BB HB HH HE MV NI NW RP SL SN ST SH TH'.split(' ');
  function holidayNote(state, checkin, checkout, table = root.StayMatchFerien) {
    if (!STATES.includes(state) || !checkin) return null;
    const end = checkout || checkin;
    // Abreise am ersten Ferientag ist noch keine Ferienreise
    const hit = Object.values(table || {}).some(y => (y[state] || []).some(([from, to]) => checkin <= to && (end > from || checkin === from)));
    return hit ? tr('extras.holidays', { land: tr('extras.land.' + state) }) : null;
  }

  root.StayMatchExtras = {
    placeZone, sunset, timeZoneNotes, autoWishes, STATES, holidayNote, claimConflicts, lastMinute, discountHonesty, subRatings, subRatingNotes, contactLike, locationClaim, hostReviewCount, hostRating, cancelTradeoff, lastYear,
    linkCheck, friendIds, tripsText, chainNotes, storageSummary,
    priceAnchor, whyNotFirst, budgetLever, cheapTwins, robustness, gapToFirst, discountThreshold, shiftLinks, filterSuggestion, planB, soloAlternative, outlierPick, stopPaging, mapCorner,
    budgetRest, starPrice, totalSwitchHint, mixedUnits, twoFlats, priceHistoryNotes, logPrice, priceTimeline, monthCompare, pageInsights, sinceLastVisit, visitStore, visitText, VISIT_GAP, mainCurrency, pageCurrency,
    advanceText, parseStays, payBy,
    deposit, extraGuestFee, extraGuestCost, onSiteCosts, checkoutChores, fees, feeShare, parkingInfo, diningSeats, dishesFor, bedWidth, area, floorInfo,
    features, coffee, kitchenLevel, minAge, petLimits, petFee, allergy, ruleCount, hostExtra, license, greenClaims, superlatives, dayLength, brightNights, climateNeed, inMountains,
    roomExtras, noiseSpots, wifiMbps, roomNotes, locationNote, personPlaces, ownPlaces, ASSISTANCE_ARTICLE, assistance, plugInfo, isColdSeason, isSummer, EXTRA_WISHES, PROFILES, wishesFromSentence, FEATURES, money, _R: R,
  };
})(typeof window !== 'undefined' ? window : globalThis);
