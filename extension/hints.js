// StayMatch – Stichworte aus Bewertungstexten, die DU auf der Unterkunftsseite geöffnet hast.
// Reine Funktion ohne chrome.* und ohne DOM, damit sie sich testen lässt.
(function (root) {
  const I18n = root.StayMatchI18n || (typeof require === 'function' ? require('./i18n.js') : null);
  const t = (k, v) => I18n.t(k, v);
  // R7: \b ist in JS nur ASCII („zu heiß“, „Überteuert“ fielen durch). Daher echte Unicode-Wortgrenze.
  // R9: \p{L} ist in V8 sehr teuer zu kompilieren (jedes \b wird sechsfach ausgeschrieben: ~2,5 s beim ersten Aufruf).
  // Darum ein ausgeschriebener Buchstabenbereich (Latein inkl. Erweiterungen, Griechisch, Kyrillisch) statt \p{L}.
  const LET = 'A-Za-z\\u00C0-\\u024F\\u0370-\\u04FF';
  const WB = `(?:(?<![0-9${LET}])(?=[0-9${LET}])|(?<=[0-9${LET}])(?![0-9${LET}]))`;
  const U = re => new RegExp(re.source.replace(/\\b/g, WB).replace(/\\p\{L\}/g, `[${LET}]`), 'iu');
  // R9: FR/ES/IT/NL/PL. Zusätzliche Alternativen je Label (gleiche Bedeutung/Flags wie DE/EN).
  // Vorsicht: Muster mit eigener Verneinung („sans ascenseur“) gehören zu Labels ohne Umdrehen.
  const w = s => '\\b(?:' + s + ')\\b';
  const EXTRA = {
    'sauber': [
      String.raw`(?:(?:était|etait|est|très|tres|pas|vraiment|bien|super|parfaitement)\s+)+propres?|impeccable\p{L}*|nickel|propreté irréprochable`,
      String.raw`(?:(?:estaba|estaban|muy|súper|super|nada|no|todo|bien)\s+)+limpi[oa]s?|impecable\p{L}*|limpísim[oa]s?|inmaculad[oa]s?`,
      String.raw`(?:(?:era|erano|molto|davvero|non|tutto|sempre|super|estremamente)\s+)+pulit[aeio]|pulitissim[aeio]|impeccabil[ei]`,
      String.raw`schoon|brandschoon|smetteloos|spic en span|keurig schoon`,
      String.raw`czyst[aeoyi]|czyściutk\p{L}*|czystość|czystości`,
    ],
    'location': [
      String.raw`emplacement\s+(?:idéal|parfait|excellent|top|central|super|génial)|(?:excellent|parfait|super|idéal|bel)\s+emplacement|(?:idéalement|très bien|parfaitement)\s+situé\p{L}*|situation\s+(?:idéale|parfaite|excellente|centrale)`,
      String.raw`(?:excelente|perfecta|magnífica|fantástica|ideal|inmejorable)\s+(?:ubicaci[oó]n|localizaci[oó]n)|ubicaci[oó]n\s+(?:excelente|perfecta|ideal|inmejorable|céntrica|genial|estupenda)|muy bien ubicad[oa]s?`,
      String.raw`(?:posizione|ubicazione)\s+(?:ottima|perfetta|eccellente|ideale|centrale|strategica|fantastica)|(?:ottima|perfetta|eccellente|splendida|fantastica)\s+(?:posizione|ubicazione)`,
      String.raw`(?:perfecte|prima|geweldige|uitstekende|ideale|fantastische|centrale)\s+(?:locatie|ligging)|(?:locatie|ligging)\s+(?:is\s+|was\s+)?(?:perfect|prima|geweldig|uitstekend|top|ideaal|fantastisch|centraal)`,
      String.raw`(?:doskonał\p{L}*|idealn\p{L}*|świetn\p{L}*|znakomit\p{L}*|centraln\p{L}*|wspaniał\p{L}*)\s+(?:lokalizacj\p{L}*|położeni\p{L}*)|lokalizacj\p{L}*\s+(?:jest\s+|była\s+)?(?:doskonał\p{L}*|idealn\p{L}*|świetn\p{L}*|znakomit\p{L}*|centraln\p{L}*)`,
    ],
    'Gastgeber': [
      String.raw`(?:hôte|hote|propriétaire)[^.]{0,40}\b(?:sympa\p{L}*|gentil\p{L}*|accueillant\p{L}*|serviable\p{L}*|réactif\p{L}*|adorable\p{L}*|charmant\p{L}*|génial\p{L}*|incroyable|exceptionnel\p{L}*)`,
      String.raw`anfitri[oó]n\p{L}*[^.]{0,40}\b(?:amable\p{L}*|atent[oa]\p{L}*|encantador\p{L}*|genial\p{L}*|maravillos[oa]|servicial\p{L}*|excelente|increíble|fantástic\p{L}*)`,
      String.raw`(?:host|proprietari[oa]|padrone di casa)[^.]{0,40}\b(?:gentil\p{L}*|disponibil\p{L}*|cordial\p{L}*|simpatic\p{L}*|fantastic\p{L}*|premuros\p{L}*|accogliente)`,
      String.raw`(?:gastheer|gastvrouw|verhuurder|host)[^.]{0,40}\b(?:vriendelijk\p{L}*|behulpzaam\p{L}*|aardig\p{L}*|geweldig\p{L}*|fantastisch\p{L}*|attent\p{L}*|gastvrij\p{L}*)`,
      String.raw`(?:gospodarz\p{L}*|gospodyni|właściciel\p{L}*)[^.]{0,40}\b(?:miły\p{L}*|mili|uprzejm\p{L}*|pomocn\p{L}*|sympatyczn\p{L}*|wspaniał\p{L}*|świetn\p{L}*|kontaktow\p{L}*|przemił\p{L}*)`,
    ],
    'laut': [
      String.raw`bruyant\p{L}*|bruits?|tapage\p{L}*|nuisances? sonores?`,
      String.raw`ruidos[oa]s?|ruidos?`,
      String.raw`rumoros[aeio]|rumore|rumori|chiassos[aeio]|baccano`,
      String.raw`lawaai\p{L}*|luidruchtig\p{L}*|rumoerig`,
      String.raw`głośn\p{L}*|hałaś\p{L}*|hałas\p{L}*`,
    ],
    'thinwalls': [
      String.raw`murs (?:très )?(?:fins|minces)|cloisons (?:fines|minces)|on entend (?:tout|les voisins)`,
      String.raw`paredes (?:muy )?(?:finas|delgadas)|se (?:oye|escucha|oía|escuchaba) todo`,
      String.raw`(?:pareti|muri) sottili|si sent(?:e|iva) tutto`,
      String.raw`dunne (?:muren|wanden)|gehorig|je hoort alles|hoorde alles`,
      String.raw`cienkie (?:ściany|mury)|cienkich ścian|słychać wszystko|wszystko słychać`,
    ],
    'Baustelle': [
      String.raw`chantier|travaux`,
      String.raw`obras|construcción`,
      String.raw`cantiere|lavori in corso|lavori edili`,
      String.raw`bouwwerkzaamheden|bouwterrein|verbouwing\p{L}*|wegwerkzaamheden`,
      String.raw`budowa|budowy|budowie|budowę|remont\p{L}*`,
    ],
    'schmutzig': [
      String.raw`(?:très|assez|trop|vraiment|était|etait|est|bien|un peu|tout)\s+sales?|crasseu\p{L}*|poussiéreu\p{L}*|dégoûtant\p{L}*|saleté\p{L}*`,
      String.raw`sucio|sucia|sucios|sucias|suciedad|mugre|mugros[oa]s?`,
      String.raw`sporc[oa]|sporch[ie]|sporcizia|sudici\p{L}*|schifos[aeio]`,
      String.raw`vies|vuil|vuile|vuilig\p{L}*|smerig\p{L}*|vervuild\p{L}*`,
      String.raw`brudn\p{L}*|brud|zabrudzon\p{L}*|niedomyt\p{L}*|syf\p{L}*`,
    ],
    'Ungeziefer': [
      String.raw`cafards?|punaises? de lit|souris|fourmis|vermine`,
      String.raw`cucarachas?|chinches|hormigas|ratones|ratas|plagas?`,
      String.raw`scarafagg\p{L}*|blatte|cimici|formiche|topi`,
      String.raw`kakkerlakken?|bedwantsen|bedwants|muizen|ratten|mieren|ongedierte`,
      String.raw`karaluch\p{L}*|pluskw\p{L}*|myszy|mrówk\p{L}*|szczur\p{L}*|robactw\p{L}*`,
    ],
    'Bett unbequem': [
      String.raw`inconfortable\p{L}*|lit (?:était |etait )?(?:très )?(?:dur|inconfortable)`,
      String.raw`incómod[oa]s?|poco cómod[oa]s?`,
      String.raw`scomod[aeio]`,
      String.raw`oncomfortabel\p{L}*|ongemakkelijk\p{L}*|slecht bed|hard bed|harde bedden`,
      String.raw`niewygodn\p{L}*`,
    ],
    'WLAN': [
      String.raw`(?:wifi|wi-fi|internet|connexion)\b[^.]{0,30}\b(?:mauvais\p{L}*|lent\p{L}*|faible|nul|capricieux|instable|inexistant\p{L}*)`,
      String.raw`(?:wifi|wi-fi|internet|conexión)\b[^.]{0,30}\b(?:malo|mala|lento|lenta|débil|pésim\p{L}*|inestable|horrible)`,
      String.raw`(?:wifi|wi-fi|internet|connessione)\b[^.]{0,30}\b(?:scadente|lent[oa]|debole|pessim\p{L}*|instabile|inesistente)`,
      String.raw`(?:wifi|wi-fi|internet|wlan)\b[^.]{0,30}\b(?:slecht\p{L}*|langzaam|traag|zwak|onstabiel)`,
      String.raw`(?:wifi|wi-fi|internet)\b[^.]{0,30}\b(?:słab\p{L}*|wolno|wolny|wolne|fatalny|kiepski)`,
    ],
    'Treppen': [
      String.raw`(?:beaucoup d'|trop d'|de nombreux |\d+ )(?:escaliers|marches)|escaliers? (?:raides?|étroits?|très raides?)`,
      String.raw`(?:muchas|demasiadas)\s+escaleras|escaleras\s+(?:empinadas|estrechas|muy empinadas)|\d+\s+(?:tramos de\s+)?escaleras`,
      String.raw`(?:molte|tante|\d+)\s+(?:scale|gradini)|scale\s+(?:ripide|strette|molto ripide)`,
      String.raw`(?:veel|\d+)\s+trappen|steile\s+trapp?en?|smalle\s+trapp?en?`,
      String.raw`(?:dużo|wiele|\d+)\s+(?:schodów|stopni)|strome schody|wąskie schody|schody\s+(?:strome|wąskie)`,
    ],
    'noelevator': [
      String.raw`sans ascenseur|pas d'ascenseur|aucun ascenseur`,
      String.raw`sin ascensor|no (?:hay|tiene|había) (?:ascensor|elevador)`,
      String.raw`senza ascensore|niente ascensore|non c'(?:è|era) (?:l')?ascensore`,
      String.raw`geen lift|zonder lift|geen liften`,
      String.raw`bez windy|brak windy|nie (?:ma|było) windy`,
    ],
    'cleaningfee': [
      String.raw`frais de ménage (?:élevés|excessifs|exorbitants)|ménage (?:hors de prix|trop cher)`,
      String.raw`(?:tasa|gastos) de limpieza (?:alt[oa]s?|elevad[oa]s?|excesiv[oa]s?|abusiv[oa]s?)`,
      String.raw`(?:costi|spese) di pulizia (?:alt[ie]|elevat[ie]|eccessiv[ie])`,
      String.raw`schoonmaakkosten (?:hoog|te hoog|erg hoog|buitensporig)|hoge schoonmaakkosten`,
      String.raw`opłata za sprzątanie (?:wysoka|zawyżona|duża)|wysoka opłata za sprzątanie`,
    ],
    'noac': [
      String.raw`(?:pas de|sans|aucune?)\s+(?:climatisation|clim)|trop chaud|chaleur étouffante`,
      String.raw`(?:sin|no hay|no tiene|no había)\s+(?:aire acondicionado|climatizaci[oó]n)|demasiado calor`,
      String.raw`(?:senza|niente|non c'(?:è|era))\s+(?:l')?(?:aria condizionata|condizionatore|climatizzazione)|troppo caldo`,
      String.raw`(?:geen|zonder)\s+(?:airco|airconditioning)|te warm|veel te warm`,
      String.raw`(?:brak|bez|nie ma)\s+klimatyzacji|zbyt gorąco|za gorąco|upał`,
    ],
    'Matratze schlecht': [
      String.raw`matelas\s+(?:était\s+|etait\s+|très\s+)?(?:dur|mou|usé|affaissé|défoncé|vieux|inconfortable)`,
      String.raw`colch[oó]n\s+(?:estaba\s+|era\s+|muy\s+)*(?:duro|blando|viejo|hundido|incómodo|malo|gastado)`,
      String.raw`materasso\s+(?:era\s+|molto\s+)*(?:duro|morbido|vecchio|scomodo|scadente|consumato|sfondato)`,
      String.raw`matras\s+(?:was\s+|erg\s+|te\s+|zeer\s+)*(?:hard|zacht|oud|slecht|doorgezakt|versleten|oncomfortabel)|doorgezakte matras`,
      String.raw`materac\p{L}*\s+(?:był\s+|była\s+|było\s+|bardzo\s+|zbyt\s+)*(?:twardy|miękki|stary|zapadnięty|niewygodny|zużyty|zły)`,
    ],
    'Warmwasser': [
      String.raw`pas d'eau chaude|plus d'eau chaude|eau chaude\s+(?:insuffisante|limitée|froide)|peu d'eau chaude|faible pression`,
      String.raw`(?:sin|no había|no hay|no tenía)\s+agua caliente|agua caliente\s+(?:se acabó|limitada|escasa|fría)|poca presión`,
      String.raw`(?:senza|niente|non c'(?:è|era))\s+acqua calda|acqua calda\s+(?:finita|poca|fredda|scarsa)|poca pressione`,
      String.raw`(?:geen|weinig)\s+warm water|warm water\s+(?:was\s+)?(?:op|koud|beperkt)|lage waterdruk|weinig waterdruk`,
      String.raw`(?:brak|nie było|nie ma)\s+ciepłej wody|ciepłej wody\s+(?:brakowało|zabrakło)|słabe ciśnienie|niskie ciśnienie`,
    ],
    'Geruch/Feuchtigkeit': [
      String.raw`moisissure\p{L}*|humid\p{L}*|odeur (?:de )?(?:moisi|humidité|tabac|cigarette|fumée)|sent le (?:moisi|renfermé|tabac)|renfermé`,
      String.raw`moho|humedad|olor a (?:humedad|tabaco|moho|cerrado|humo)|huele a (?:humedad|tabaco|moho|cerrado)|mal olor|malos olores`,
      String.raw`muffa|umidità|odore di (?:muffa|chiuso|fumo|umido)|puzza|puzzava|cattivo odore|odore sgradevole`,
      String.raw`schimmel\p{L}*|vochtig\p{L}*|muf\p{L}*|rookgeur|sigarettenlucht|stank|stinkt\p{L}*`,
      String.raw`pleśń|pleśni|wilgoć\p{L}*|wilgotn\p{L}*|stęchli\p{L}*|zapach (?:stęchlizny|wilgoci|dymu|papierosów)|śmierdzi\p{L}*|smród`,
    ],
    'returning': [
      String.raw`(?:deuxième|troisième|\d+(?:e|ème))\s+(?:fois|séjour)|nous reviendrons|on reviendra|reviendrai|reviendrons`,
      String.raw`(?:segunda|tercera|cuarta)\s+vez|volveremos|volveré|volver[eé] seguro|repetiremos`,
      String.raw`(?:seconda|terza|quarta)\s+volta|torneremo|ritorneremo|tornerei`,
      String.raw`(?:tweede|derde|vierde)\s+keer|we komen (?:zeker\s+)?terug|komen graag terug|komen zeker weer`,
      String.raw`(?:drugi|trzeci|kolejny)\s+raz|wrócimy|wrócę`,
    ],
    'Gastgeber hat storniert': [
      String.raw`l'ospite ha annullato|l'host ha (?:annullato|cancellato)|de (?:gastheer|host) heeft (?:[^.]{0,30}\s)?geannuleerd|gospodarz anulował\p{L}*`,
    ],
    'ruhig': [
      String.raw`très calme|au calme|calme absolu|insonoris\p{L}*|vraiment calme|super calme|(?:logement|quartier|endroit|appartement) calme`,
      String.raw`muy tranquil[oa]s?|muy silencios[oa]s?|(?:zona|barrio) tranquil[oa]|insonorizad[oa]s?|súper tranquil[oa]|silencio absoluto`,
      String.raw`molto tranquill[oa]|molto silenzios[oa]|zona tranquilla|insonorizzat[oa]|silenzio assoluto|tranquillissim[oa]`,
      String.raw`heel rustig|zeer rustig|erg rustig|super rustig|rustige (?:buurt|straat|locatie|omgeving|ligging)|geluidsdicht`,
      String.raw`bardzo cich[oay]|cicha okolica|cich[ae]\s+(?:okolica|ulica|dzielnica|lokalizacja)|wyciszon\p{L}*|bardzo spokojn\p{L}*|cisza`,
    ],
    'anders als im Inserat': [
      String.raw`pas comme (?:sur|dans) les photos|différente? des photos|photos? trompeuses?`,
      String.raw`(?:diferente|distint[oa]) (?:a|de) las fotos|no (?:es|era) como en las fotos|fotos engañosas`,
      String.raw`divers[oa] dalle foto|non (?:è|era) come (?:nelle|in) foto|foto ingannevoli`,
    ],
    'neighbours': [
      String.raw`voisins (?:se sont plaints|se plaignent)|plaintes? des voisins`,
      String.raw`(?:los )?vecinos (?:se quejaron|se han quejado)|quejas de (?:los )?vecinos`,
      String.raw`(?:i )?vicini si sono lamentati|lamentele dei vicini`,
    ],
    'sichere Gegend': [
      String.raw`quartier (?:très |bien )?(?:sûr|sécurisé)`,
      String.raw`(?:barrio|zona) (?:muy |bastante )?segur[oa]`,
      String.raw`(?:quartiere|zona) (?:molto |abbastanza )?sicur[oa]`,
    ],
    'unsicher': [
      String.raw`quartier (?:peu sûr|mal famé|dangereux|qui craint)`,
      String.raw`(?:barrio|zona) (?:poco segur[oa]|insegur[oa]|peligros[oa])`,
      String.raw`(?:quartiere|zona) (?:poco sicur[oa]|pericolos[oa]|malfamat[oa])`,
    ],
    'hostfixes': [
      String.raw`(?:a )?(?:réglé|réparé|résolu) (?:très )?(?:vite|rapidement|immédiatement|tout de suite)|a réagi (?:tout de suite|immédiatement|très vite)`,
      String.raw`(?:solucionó|arregló|resolvió) (?:enseguida|rápidamente|de inmediato)|respondió (?:enseguida|de inmediato)`,
      String.raw`ha risolto (?:subito|rapidamente|immediatamente)|ha risposto (?:subito|immediatamente)`,
    ],
    'earplugs': [
      String.raw`boules quies|bouchons d'oreilles? (?:indispensables?|nécessaires?|recommandés?|conseillés?)`,
      String.raw`(?:trae|lleva|llevad|traed) tapones|tapones (?:para los oídos )?(?:necesarios|imprescindibles|recomendables)`,
      String.raw`(?:portate|portatevi|servono) (?:i )?tappi|tappi (?:per le orecchie )?(?:necessari|indispensabili|consigliati)`,
    ],
    'Klimaanlage laut': [
      String.raw`(?:clim|climatisation|climatiseur) (?:est |était )?(?:très |un peu )?bruyante?`,
      String.raw`aire acondicionado (?:es |era )?(?:muy |un poco )?ruidoso`,
      String.raw`(?:condizionatore|aria condizionata) (?:è |era )?(?:molto |un po' )?rumoros[oa]`,
    ],
    'hell': [
      String.raw`(?<!pas )très lumineu(?:x|se)|beaucoup de lumière`,
      String.raw`(?<!no )muy luminos[oa]|mucha luz`,
      String.raw`(?<!non )molto luminos[oa]|molta luce|tanta luce`,
    ],
    'dunkel': [
      String.raw`(?:appartement|chambre|logement) (?:est |était )?(?:très |assez |un peu )?sombre|peu de lumière`,
      String.raw`(?:apartamento|piso|habitación) (?:es |era )?(?:muy |bastante |un poco )?oscur[oa]|poca luz`,
      String.raw`(?:appartamento|camera|stanza) (?:è |era )?(?:molto |abbastanza |un po' )?(?:buio|buia|scur[oa])|poca luce`,
    ],
    'wheelchair': [
      String.raw`avec (?:mon|notre) (?:fauteuil roulant|déambulateur)`,
      String.raw`con (?:mi|nuestr[oa]) (?:silla de ruedas|andador)`,
      String.raw`con la (?:mia|nostra) (?:sedia a rotelle|carrozzina)|con il (?:mio|nostro) deambulatore`,
    ],
    'dog': [
      String.raw`avec (?:mon|notre) chien|chiens? bienvenus?`,
      String.raw`con (?:mi|nuestr[oa]) perr[oa]`,
      String.raw`con il (?:mio|nostro) cane|con la (?:mia|nostra) cagnolina`,
    ],
  };
  // R5-177: Straße, Nachtclub, Check-in spät, Parkplatz (FR, ES, IT, NL, PL)
  Object.assign(EXTRA, {
    'street': [
      String.raw`rue (?:est |était )?(?:très |assez |un peu )?(?:bruyante|passante|fréquentée)`,
      String.raw`calle (?:es |era )?(?:muy |bastante |un poco )?(?:ruidosa|transitada)`,
      String.raw`(?:strada|via) (?:è |era )?(?:molto |abbastanza |un po' )?(?:rumorosa|trafficata)`,
      String.raw`(?:drukke|lawaaiige) (?:straat|weg)`,
      String.raw`(?:głośna|ruchliwa) ulica`,
    ],
    'nightclub': [
      String.raw`(?:boîte de nuit|discothèque)`,
      String.raw`discoteca|club nocturno`,
      String.raw`discoteca|locale notturno`,
      String.raw`nachtclub|discotheek`,
      String.raw`klub nocny|dyskotek\p{L}*`,
    ],
    'latecheckin': [
      String.raw`(?:arrivée tardive|check-?in tardif) (?:est |était )?(?:impossible|compliquée?|difficile)|pas d'arrivée tardive`,
      String.raw`(?:llegada|check-?in) tard[ií][oa] (?:es |era )?(?:imposible|complicad[oa]|difícil)|no (?:hay|permiten) check-?in tard[ií]o`,
      String.raw`check-?in (?:in )?tard[oi] (?:è |era )?(?:impossibile|complicato|difficile)`,
      String.raw`(?:laat inchecken|late check-?in) (?:is |was )?(?:niet mogelijk|lastig|moeilijk)`,
      String.raw`(?:późne zameldowanie|późny check-?in) (?:jest |było |był )?(?:niemożliw[ey]|utrudnion[ey]|problem\p{L}*)`,
    ],
    'noparking': [
      String.raw`pas de (?:place de )?(?:parking|stationnement)|(?:difficile de se garer|se garer (?:est |était )?(?:difficile|compliqué))`,
      String.raw`(?:sin|no hay|no tiene) (?:aparcamiento|estacionamiento|parking)|(?:difícil|imposible) aparcar`,
      String.raw`(?:senza|niente|non c'è|non c'era) parcheggio|(?:difficile|impossibile) parcheggiare`,
      String.raw`geen parkeer(?:plaats|plek|gelegenheid)|(?:lastig|moeilijk) parkeren|parkeren (?:is |was )?(?:lastig|moeilijk|duur)`,
      String.raw`brak parkingu|nie ma parkingu|(?:trudno|problem) (?:z )?(?:zaparkować|parkowaniem)`,
    ],
    'parking': [
      String.raw`parking (?:gratuit|privé)|place de parking (?:privée|gratuite|disponible)`,
      String.raw`(?:aparcamiento|estacionamiento|parking) (?:gratis|gratuito|privado|propio)`,
      String.raw`parcheggio (?:gratuito|privato|comodo)`,
      String.raw`(?:gratis parkeren|eigen parkeer(?:plaats|plek))`,
      String.raw`(?:darmowy|bezpłatny|własny|prywatny) parking`,
    ],
  });
  // R6-113/114: weitere Alternativen (eigene Tabelle). Niederländisch für die Labels, die es noch nicht hatten.
  const MORE = {
    'anders als im Inserat': [String.raw`anders dan (?:op )?de foto's|niet zoals (?:op )?de foto's|misleidende foto's`, /(?:fotos|bilder) (?:sind |waren |sehen )?(?:deutlich |viel )?besser(?: aus)? als (?:die )?(?:wirklichkeit|realität)|(?:photos|pictures) (?:look(?:ed)? |are |were )?(?:much |way )?better than (?:reality|the real (?:thing|place))/.source],
    'neighbours': [String.raw`(?:de )?buren (?:hebben )?(?:geklaagd|klaagden)|klachten van (?:de )?buren`],
    'sichere Gegend': [String.raw`veilige (?:buurt|wijk|omgeving)`],
    'unsicher': [String.raw`onveilige (?:buurt|wijk|omgeving)|voelden? (?:me|ons) onveilig`],
    'hostfixes': [String.raw`(?:meteen|direct|snel) (?:gerepareerd|opgelost|gereageerd)`],
    'earplugs': [String.raw`oordopjes (?:nodig|aanbevolen|meenemen)`],
    'Klimaanlage laut': [String.raw`(?:lawaaiige|luide) airco|airco (?:is |was )?(?:erg |heel )?(?:luid|lawaaiig)`],
    'hell': [String.raw`(?<!niet )veel (?:dag)?licht|(?:heel|erg|zeer) licht (?:appartement|huis)`],
    'dunkel': [String.raw`(?:appartement|kamer|woning) (?:is |was )?(?:erg |heel )?donker|weinig (?:dag)?licht`],
    'wheelchair': [String.raw`met (?:mijn|onze) (?:rolstoel|rollator)`],
    'dog': [String.raw`met (?:onze|mijn) hond|hondvriendelijk\p{L}*`],
  };
  // R6-113: Lob für Personal/Service und Frühstück (DE, EN, FR, ES, IT, NL); „nicht freundlich“ dreht um
  const SERVICE = [
    String.raw`(?:toller|super|hervorragender|ausgezeichneter|erstklassiger|aufmerksamer) service|(?:freundliches|hilfsbereites|aufmerksames|nettes) personal|personal (?:war |ist )?(?:(?:sehr|nicht|äußerst) )?(?:freundlich|hilfsbereit|aufmerksam|nett|zuvorkommend)`,
    String.raw`(?:great|excellent|outstanding|attentive) service|(?:friendly|helpful|attentive) staff|staff (?:was|were|is) (?:(?:very|really|not) )?(?:friendly|helpful|attentive|great|lovely)`,
    String.raw`(?:excellent|super) service|service (?:impeccable|irréprochable|excellent|attentionné)|personnel (?:très )?(?:accueillant|serviable|aimable|attentionné|sympathique)`,
    String.raw`(?:excelente|gran) servicio|servicio (?:excelente|impecable)|personal (?:muy )?(?:amable|atento|servicial)`,
    String.raw`(?:ottimo|eccellente) servizio|servizio (?:ottimo|eccellente|impeccabile)|personale (?:molto )?(?:gentile|disponibile|cordiale|attento)`,
    String.raw`(?:uitstekende|geweldige|prima) service|vriendelijk personeel|personeel (?:is |was )?(?:(?:erg|heel|zeer|niet) )?(?:vriendelijk|behulpzaam|attent)`,
  ];
  const BREAKFAST = [
    String.raw`(?:leckeres|tolles|super|hervorragendes|ausgezeichnetes|reichhaltiges) frühstück|frühstück (?:war |ist )?(?:(?:sehr|nicht) )?(?:lecker|toll|super|hervorragend|ausgezeichnet|reichhaltig|gut)`,
    String.raw`(?:great|delicious|excellent|amazing|generous) breakfast|breakfast (?:was|is) (?:(?:very|really|not) )?(?:great|delicious|excellent|amazing|good)`,
    String.raw`(?:excellent|délicieux) petit[- ]déjeuner|petit[- ]déjeuner (?:était )?(?:très )?(?:délicieux|excellent|copieux|bon)`,
    String.raw`(?:excelente|rico) desayuno|desayuno (?:estaba |era )?(?:muy )?(?:delicioso|excelente|rico|abundante)`,
    String.raw`(?:ottima|eccellente) colazione|colazione (?:era )?(?:molto )?(?:ottima|buona|abbondante|eccellente)`,
    String.raw`(?:heerlijk|lekker|uitstekend) ontbijt|ontbijt (?:was )?(?:(?:erg|heel|niet) )?(?:heerlijk|lekker|uitstekend|uitgebreid)`,
  ];
  const alt = list => new RegExp(list.map(w).join('|'));
  // R6-114: Luxus-Hinweise aus Bewertungen. Nur mit Lob/Tadel, die bloße Erwähnung („der Concierge“) sagt nichts.
  // Reihenfolge je Liste: DE, EN, FR, ES, IT, NL
  const CONCIERGE = [
    /(?:toller|super|hilfsbereiter|freundlicher) concierge|concierge (?:war |ist )?(?:(?:sehr|nicht) )?(?:hilfsbereit|freundlich|toll|super|großartig)/.source,
    /(?:great|helpful|friendly|excellent) concierge|concierge (?:was |is )?(?:(?:very|not) )?(?:helpful|great|amazing|friendly)/.source,
    String.raw`concierge (?:très )?(?:serviable|efficace|aimable)|conserje (?:muy )?(?:amable|atento)|(?:portiere|concierge) (?:molto )?(?:gentile|disponibile)|behulpzame conci[eë]rge`,
  ];
  const VIEW = [
    /(?:tolle[rn]?|traumhafte[rn]?|herrliche[rn]?|fantastische[rn]?|wunderschöne[rn]?|schöne[rn]?|atemberaubende[rn]?) (?:aussicht|ausblick|blick)/.source,
    /(?:great|amazing|stunning|beautiful|wonderful|gorgeous) views?/.source,
    String.raw`vue (?:magnifique|superbe|splendide|imprenable)|(?:magnifique|superbe|belle) vue`,
    String.raw`vistas? (?:increíbles?|preciosas?|espectaculares?|impresionantes?)|vista (?:stupenda|mozzafiato|splendida|bellissima|magnifica)`,
    String.raw`(?:prachtig|mooi|geweldig) uitzicht`,
  ];
  const PRIVACY = [
    /(?:viel|absolute|völlige|keine) privatsphäre/.source,
    /(?:lots of|total|complete|great|no) privacy/.source,
    String.raw`beaucoup d'intimité|mucha privacidad|(?:molta|tanta) privacy|veel privacy`,
  ];
  const POOL = [
    /(?:toller|schöner|sauberer|großartiger|super|herrlicher) pool|pool (?:war |ist )?(?:(?:sehr|nicht) )?(?:toll|schön|sauber|super|großartig|herrlich)/.source,
    /(?:great|lovely|beautiful|amazing|clean) pool|pool (?:was |is )(?:(?:very|not) )?(?:great|lovely|beautiful|amazing|clean)/.source,
    String.raw`(?:superbe|belle) piscine|piscine (?:est |était )?(?:très )?(?:superbe|propre|agréable)`,
    String.raw`piscina (?:estaba |era )?(?:muy |molto )?(?:limpia|genial|preciosa|estupenda|pulita|bella|stupenda)|(?:heerlijk|mooi|schoon) zwembad`,
  ];
  const POOL_BAD = [
    /pool (?:war |ist )?(?:(?:leider|sehr|zu|viel zu) )?(?:kalt|eiskalt|geschlossen|gesperrt|schmutzig|dreckig|außer betrieb|nicht nutzbar)/.source,
    /pool (?:was |is )(?:(?:unfortunately|very|too) )?(?:cold|freezing|closed|dirty|unusable|out of (?:order|service))|(?:freezing|cold) pool/.source,
    String.raw`piscine (?:est |était )?(?:(?:très|trop) )?(?:froide|fermée|sale)`,
    String.raw`piscina (?:estaba |era )?(?:(?:muy|molto|troppo) )?(?:fría|cerrada|sucia|fredda|chiusa|sporca)`,
    String.raw`zwembad (?:was |is )?(?:(?:erg|te) )?(?:koud|gesloten|dicht|vies)`,
  ];
  // R7-593: Wohnen im Souterrain (wenig Tageslicht). Nur mit Wohnbezug: „Waschmaschine im Souterrain“ zählt nicht.
  const BASEMENT = String.raw`souterrain[- ]?(?:wohnung|zimmer|apartment|studio)|(?:wohnung|zimmer|apartment|studio|unterkunft)\s+(?:ist\s+|liegt\s+|befindet\s+sich\s+)?im\s+souterrain|basement\s+(?:apartment|flat|room|studio|suite|unit)|(?:apartment|flat|studio|unit)\s+(?:is\s+)?(?:located\s+)?in\s+(?:the|a)\s+basement`;
  // [Kennung, Muster, positiv?, Verneinung umdrehen?]. Anzeigetext: t('hints.l.<Kennung>'); bei Verneinung t('hints.neg.<Kennung>') (sonst „nicht <Text>“)
  // Negative Muster, die selbst schon "kein/ohne" enthalten, werden nicht umgedreht.
  const HINTS = [
    ['sauber', /\b(sauber|blitzsauber|spotless|very clean|super clean|so clean)\b/, true, true],
    ['location', /\b(tolle|super|perfekte|zentrale) lage\b|\b(great|perfect|excellent) location\b/, true, true],
    ['Gastgeber', /\bgastgeber\w*\b[^.]{0,40}\b(nett|freundlich|hilfsbereit)\b|\bhost was (great|helpful|friendly|amazing)\b/, true, true],
    // R7: „laut“ als Präposition („Laut Beschreibung …“) ist kein Lärm
    ['laut', /\b((?<!klimaanlage\s+(?:war\s+)?(?:sehr\s+)?)laut(?!\s+(?:der|dem|den|des|einer?|eigenen?|beschreibung|inserat|anzeige|gastgeber\w*|airbnb|bewertung\w*|website|foto\w*))|\p{L}*(?<!bau)lärm(?:(?:end|ig|belästigung|belastung|pegel|quelle|emission)\p{L}*)?|noisy|noise)\b/, false, true], // R: auch Zusammensetzungen (Straßenlärm, Verkehrslärm), aber nicht „lärmarm“, „lärmgeschützt“; Baulärm gehört zu „Baustelle“
    ['thinwalls', /\b(hellhörig|dünne wände|thin walls|paper[- ]thin)\b/, false, false],
    ['Baustelle', /\b(baustelle|baulärm|construction (site|work|noise))\b/, false, true],
    ['schmutzig', /\b(schmutzig|dreckig|dirty|unclean)\b/, false, true],
    ['Ungeziefer', /\b(kakerlake\w*|ungeziefer|bettwanzen|cockroach\w*|bed ?bugs?|ameisen|mäuse|mice)\b/, false, true],
    ['Bett unbequem', /\b(unbequem\w*|uncomfortable)\b/, false, true],
    ['WLAN', /\b(wlan|wifi|wi-fi)\b[^.]{0,30}\b(schlecht|langsam|bad|slow|poor)\b/, false, true],
    ['Treppen', /\b(viele|steile|steilen|enge|engen|\d+)\s+(treppen|stufen|stockwerke|stairs|flights)\b|\b(steile|steilen)\s+treppe\w*|\b(steep|narrow|many|lots of) stairs\b|\bwalk[- ]?up\b|\bohne aufzug\b/, false, true],
    ['noelevator', /\b(kein|keinen|ohne)\s+(aufzug|fahrstuhl|lift)\b|\bno (elevator|lift)\b/, false, false],
    ['cleaningfee', /\b(hohe|hohen|teure|teuren|überteuerte|high|expensive|steep)\s+(reinigungsgebühr\w*|endreinigung|putzgebühr\w*|cleaning fee)|\b(reinigungsgebühr\w*|endreinigung|putzgebühr\w*|cleaning fee)\b[^.]{0,40}\b(hoch|teuer|überteuert|zu viel|high|expensive|steep)\b/, false, false],
    ['noac', /\b(kein\w*|ohne)\s+klima\w*|\bno (air ?conditioning|a\/c)\b|\b(zu heiß|too hot)\b/, false, false],
    ['anders als im Inserat', /\b(anders als (auf )?(den )?(fotos|bildern)|nicht wie (auf )?(den )?(fotos|bildern)|not as (pictured|described)|misleading (photos|pictures))\b/, false, false],
    // R7 E: weitere Kategorien (Runde 7 E, Bewertungs-Analyse)
    ['Matratze schlecht', /\b((matratzen?|schlafsofa|schlafcouch)\s+(?:(?:war|ist|waren|sind)\s+)?(?:(?:sehr|viel|total|echt|ziemlich|etwas)\s+)?(?:zu\s+)?(durchgelegen|alt|weich|hart|kaputt|unbequem)|durchgelegen\w*|(saggy|old|worn|lumpy|hard)\s+(mattress(es)?|sofa ?bed)|(mattress(es)?|sofa ?bed)\s+(?:(?:was|were|is|are)\s+)?(?:(?:very|really|too)\s+)?(saggy|old|worn|lumpy|hard|uncomfortable)|(mattress(es)?|sofa ?bed)\s+(was|were|is|are)\s+(too|very)\s+soft)\b/, false, false],
    ['Warmwasser', /\b(kein\w*\s+warm(es)?\s*wasser|warmwasser\s+(war\s+)?(knapp|kalt|aus)|boiler\s+(?:(?:war|ist)\s+)?(?:(?:viel|etwas|deutlich)\s+)?(?:zu\s+)?klein|(?:wenig|kaum|kein)\s+wasserdruck|wasserdruck\s+(war\s+)?(schwach|gering)|no hot water|(low|poor|weak) water pressure|hot water ran out)\b/, false, false],
    ['Geruch/Feuchtigkeit', /\b(schimmel\w*|muffig\w*|modrig\w*|feucht(?!tuch|tücher|igkeitscreme|igkeitspflege)\w*|rauchgeruch|roch nach (rauch|zigaretten)|mou?ld\w*|musty|damp|mildew|smelled of smoke|smell of smoke)\b/, false, true],
    ['neighbours', /\b(nachbarn?\s+(haben\s+sich\s+)?beschwer\w*|hausverwaltung\s+kam|neighbou?rs?\s+complained|building manager came)\b/, false, false],
    // R7-551: Sicherheit getrennt nach Lage („Gegend“) und Wohnung (Schloss, Tür, Haus)
    ['sichere Gegend', /\b(nachts\s+((fühlt\w*|man|sich|wir|uns|ich|mich|es|ist|war|sehr|auch|total|absolut|völlig|immer|nicht)\s+){0,5}sicher|(gegend|viertel|nachbarschaft)\s+(ist|war|wirkt\w*)\s+(sehr\s+|absolut\s+|nicht\s+)?sicher|sichere\w*\s+(gegend|viertel|nachbarschaft)|felt (very )?safe(?! in(side)? (the|our) (apartment|flat|room|house))|safe (area|neighbou?rhood))\b/, true, true],
    ['unsicher', /\b(unsichere\w*\s+(gegend|viertel|straße)|(fühlte\w*)\s+(mich|uns)\s+(nachts\s+)?unsicher|dunkle[rnms]?\s+hinterhof|hinterhof\s+(ist|war)\s+(sehr\s+|ziemlich\s+)?dunkel|dunkle\w*\s+gasse|felt unsafe(?! in(side)? (the|our) (apartment|flat|room|house))|unsafe (area|neighbou?rhood)|sketchy)\b/, false, false],
    ['Wohnung sicher', /\b((wohnung|unterkunft|haus)\s+(ist|war|wirkt\w*)\s+(sehr\s+|gut\s+|nicht\s+)?(sicher|gesichert)|(gutes?|sichere[sr]?)\s+(tür)?schloss|sichere\w*\s+(wohnung|unterkunft)|secure (apartment|flat|building)|felt (very )?safe in(side)? (the|our) (apartment|flat|room|house))\b/, true, true],
    ['Wohnung unsicher', /\b((tür)?schloss\s+(war\s+|ist\s+)?(kaputt|defekt)|(kaputtes|defektes)\s+(tür)?schloss|(wohnungs|haus|eingangs|zimmer)?tür\s+(\S+\s+){0,2}?(ließ|liess|lässt|laesst|konnten?|kann|ging)\s+(\S+\s+){0,2}nicht\s+(richtig\s+)?(ab(ge)?(schließen|schlossen)|verschließen)|konnten?\s+(\S+\s+){0,3}?(wohnungs|haus|eingangs|zimmer)?tür\s+nicht\s+(richtig\s+)?(ab(ge)?(schließen|schlossen)|verschließen)|(haus|wohnungs)tür\s+(stand|war)\s+(immer\s+|ständig\s+)?offen|broken (door )?lock|lock (was )?broken|door (would not|wouldn't|did not|didn't|could not|couldn't) lock|(?<!\b(kein\w*|nie|nicht|niemand|ohne|no|never|not|nobody|\w+n['’]t)\s+(\w+\s+){0,2})(eingebrochen|einbruch|broke(n)? into|break-?in)|felt unsafe in(side)? (the|our) (apartment|flat|room|house))\b/, false, false],
    ['hostfixes', /\b(sofort\s+(reagiert|repariert|gekümmert)|schnell\s+(repariert|behoben|gelöst)|innerhalb\s+(einer|1)\s+stunde\s+(repariert|behoben|da)|fixed (it )?(right away|immediately|quickly)|responded immediately|resolved (it )?quickly)\b/, true, false],
    ['returning', /\b(zum\s+(zweiten|dritten|vierten|\d+\.)\s+mal|kommen\s+(gerne\s+)?wieder|wiederkommen|stayed here (again|before)|(second|third|fourth) (time|stay)|will (definitely )?(be back|come back|return))\b/, true, true],
    ['Gastgeber hat storniert', /\b(gastgeber\w*\s+hat\s+[^.]{0,40}storniert|host canceled|host cancelled|l'hôte a annulé|el anfitrión canceló)\b/, false, false],
    ['earplugs', /\b((ohrstöpsel|oropax)\s+(waren\s+|sind\s+)?(nötig|notwendig|gebraucht|benötigt|empfehlenswert|ein muss|mitnehmen)|brauchten\s+(\w+\s+)?(ohrstöpsel|oropax)|(needed|bring|recommend)\s+earplugs|earplugs\s+(are\s+|were\s+)?(a must|needed|necessary|recommended))\b/, false, true],
    ['Klimaanlage laut', /\b(klimaanlage\s+(war\s+)?(sehr\s+)?laut|laute\s+klimaanlage|(ac|air conditioning|air conditioner)\s+(was\s+)?(very\s+)?(loud|noisy)|noisy (ac|air conditioning))\b/, false, false],
    ['hell', /\b(lichtdurchflutet\w*|sehr\s+hell(?!hörig)\w*|viel\s+(tages)?licht|bright and|so bright|lots of (natural )?light|flooded with light)\b/, true, false],
    ['dunkel', new RegExp(/\b((wohnung|zimmer|apartment|room)\s+(war\s+|was\s+)?(sehr\s+|very\s+)?dunkel|wenig\s+(tages)?licht|kaum\s+licht|(dark|gloomy) (apartment|room|flat)|not much (natural )?light)\b/.source + '|' + BASEMENT), false, false],
    ['wheelchair', /\b(mit\s+(dem\s+|meinem\s+|unserem\s+)?(rollstuhl|rollator)|(in|with) a wheelchair|wheelchair user|with (my |our )?walker)\b/, true, false],
    ['dog', /\b(mit\s+(unserem|meinem|dem)\s+hund|with (our|my) dog|hundefreundlich|dog[- ]friendly)\b/, true, false],
    ['ruhig', /\b(schlafzimmer\s+zum\s+hof|schallisoliert\w*|sehr\s+ruhig|absolut\s+ruhig|very quiet|super quiet|soundproof\w*)\b/, true, true],
    // R9: Heizung/WLAN-Ausfall in allen Sprachen (eigene Verneinung im Muster, nicht umdrehen)
    ['Heizung defekt', new RegExp([
      String.raw`heizung\s+(?:war\s+|ging\s+)?(?:kaputt|defekt|aus|kalt)|(?:keine|ohne)\s+heizung|zu kalt|eiskalt`,
      String.raw`no heating|heating\s+(?:was\s+|did\s*n't\s+|didn't\s+|did not\s+|wasn't\s+|not\s+)?(?:broken|work|working|on)|(?:too|very) cold|freezing`,
      String.raw`(?:pas de|sans|aucun) chauffage|chauffage\s+(?:en panne|ne marchait pas|ne fonctionnait pas|défaillant)|trop froid|très froid|glacial`,
      String.raw`(?:sin|no hay|no había|no tiene)\s+calefacci[oó]n|calefacci[oó]n\s+(?:no funcionaba|rota|averiada)|mucho frío|demasiado frío`,
      String.raw`(?:senza|niente|non c'era|non c'è)\s+riscaldamento|riscaldamento\s+(?:non funzionava|rotto|guasto)|troppo freddo|gelido`,
      String.raw`(?:geen|zonder)\s+verwarming|verwarming\s+(?:werkte niet|was kapot|stuk|defect)|te koud|ijskoud`,
      String.raw`(?:brak|bez|nie ma)\s+ogrzewania|ogrzewanie\s+(?:nie działało|nie działa|było zepsute|zepsute)|za zimno|bardzo zimno|lodowat\p{L}*`,
    ].map(w).join('|')), false, false],
    ['WLAN defekt', new RegExp([
      String.raw`(?:wlan|wifi|wi-fi|internet)\b[^.]{0,20}\b(?:funktionierte nicht|ging nicht|did(?:n't| not) work|not working|ne marchait pas|ne fonctionnait pas|no funcionaba|non funzionava|werkte niet|nie działał\p{L}*)`,
    ].map(w).join('|')), false, false],
    // R5-177: Flip aus (eigene Verneinung im Muster); eine Verneinung davor hebt den Treffer auf (DROP_IF_NEGATED)
    ['street', /\b(laute\s+straße|viel\s+befahrene\w*\s+straße|stark\s+befahrene\w*\s+straße|(noisy|busy|loud) (street|road))\b/, false, false],
    ['nightclub', /\b(nachtclub|night ?club|diskothek|disco|clubs? (unten|nebenan|im haus))\b/, false, false],
    ['latecheckin', /\b(spät\w*\s+(check-?in|anreise|ankunft)\s+(war\s+|ist\s+)?(nicht möglich|schwierig|umständlich|ein problem)|kein\w*\s+spät\w*\s+check-?in|late (check-?in|arrival) (was |is )?(not possible|impossible|difficult|a problem)|no late check-?in)\b/, false, false],
    ['noparking', /\b(kein\w*\s+park(platz|plätze|möglichkeit\w*)|parkplatzsuche\s+(war\s+|ist\s+)?(schwierig|schwer|nervig|ein problem)|schwer\s+(zu\s+parken|einen parkplatz)|no (free )?parking|parking (was |is )?(difficult|hard|a nightmare|expensive)|hard to park)\b/, false, false],
    ['parking', /\b((kostenlose\w*|eigene\w*|private\w*)\s+park(platz|plätze)|parkplatz\s+(direkt\s+)?(vor der tür|am haus|inklusive)|free parking|private parking|own parking (space|spot))\b/, true, false],
    ['service', alt(SERVICE), true, true],
    ['breakfast', alt(BREAKFAST), true, true],
    ['concierge', alt(CONCIERGE), true, true],
    ['view', alt(VIEW), true, true],
    ['privacy', alt(PRIVACY), true, true],
    ['pool', alt(POOL), true, true],
    ['poolbad', alt(POOL_BAD), false, false],
  ].map(([label, re, pos, flip]) => {
    const extra = [...(EXTRA[label] || []), ...(MORE[label] || [])];
    return [label, U(extra.length ? new RegExp(re.source + '|' + extra.map(w).join('|')) : re), pos, flip];
  });
  const NEG = U(/\b(nicht|kein|keine|keinen|nie|not|never|no|wasn't|isn't|pas|jamais|aucun\p{L}*|sans|nunca|sin|nada|tampoco|non|mai|senza|niente|niet|geen|nooit|zonder|bez|brak|nigdy|żadn\p{L}*)\b/);
  // Muster ohne Umdrehen: eine Verneinung direkt davor („war nicht zu heiß“, „no thin walls“) hebt den Treffer auf
  const DROP_IF_NEGATED = ['thinwalls', 'noac', 'anders als im Inserat', 'Matratze schlecht', 'street', 'nightclub', 'parking'];
  // „unbequem“ zählt nur fürs Bett, wenn im selben Teilsatz eines vorkommt (nicht „unbequeme Stühle“)
  const BED_WORD = U(/bett|matratze|schlafsofa|schlafcouch|kissen|\bbeds?\b|mattress|pillow|\blit\b|matelas|\bcama\b|colch[oó]n|\bletto\b|materass|matras|łóżk|materac/);
  // R9: „sans doute“, „sin duda“ … sind keine Verneinung; Verneinung gilt nur im selben Teilsatz
  const NO_DOUBT = new RegExp(U(/\b(sans (aucun )?doute|sin (ninguna )?duda|senza dubbio|zonder twijfel|bez wątpienia|ohne frage|without a doubt)\b/).source, 'giu');
  const CLAUSE = U(/[,;:–—]|\b(aber|und|sondern|but|and|et|mais|pero|y|maar|ma|e|ale|oraz)\b/g);
  const CLAUSE_G = new RegExp(CLAUSE.source, 'giu');
  // R5-125: Entwarnung NACH dem Treffer („laut, aber nicht schlimm“) → keine Warnung. Nur mit Komma/„aber“ angeschlossen und mit
  // fester Füllwort-Liste, damit „laut, aber das WLAN war kein Problem“ den Lärm nicht mit entschuldigt.
  const BUT = 'aber|doch|jedoch|allerdings|but|though|however|mais|pero|ma|però';
  const FILL = BUT + "|das|es|dies|war|ist|hat|uns|mich|halb|wirklich|it|that|this|was|is|did|really|ce|c'est|c'était|n'est|ça|ne|nous|a|eso|era|fue|nos|me|è|ci|mi|ha";
  const CALM = [
    String.raw`nicht (?:so |wirklich |allzu |weiter )?(?:schlimm|störend|gestört|dramatisch|tragisch)|kein (?:großes )?problem|störte (?:(?:uns|mich) )?(?:aber )?nicht`,
    String.raw`not (?:too |that |so |very )?bad|not (?:a |an )?(?:big )?(?:problem|issue|deal)|no (?:big )?(?:problem|issue)|(?:didn't|did not|not) (?:bother|disturb)(?:ed)? (?:us|me)|didn't mind`,
    String.raw`pas (?:trop |très |vraiment )?(?:grave|gênant|dérangeant|dérangés?|gênés?)|pas (?:un )?(?:gros )?(?:problème|souci)|rien de grave`,
    String.raw`no (?:(?:es|era|fue) )?(?:(?:muy |tan )?(?:grave|molesto)|(?:un )?problema)|no (?:nos|me) (?:molestó|molestaba)|nada grave`,
    String.raw`non (?:(?:è|era) )?(?:(?:troppo |così )?(?:grave|fastidioso)|(?:un )?problema)|non (?:ci|mi) ha (?:dato fastidio|disturbato)|niente di grave`,
  ].join('|');
  const CALMED = U(new RegExp(String.raw`^(?:\s+[^\s,;.!?]+){0,2}?(?:\s*[,;–—]\s*(?:(?:${BUT})\s+)?|\s+(?:${BUT})\s+)(?:(?:${FILL})\s+){0,4}(?:${CALM})\b`));
  // R7: „nicht nur sauber, sondern …“ ist keine Verneinung
  const NOT_ONLY = U(/\b(nicht nur|not only|not just|non solo|pas seulement|no solo)\b/g);
  const NOT_ONLY_G = new RegExp(NOT_ONLY.source, 'giu'); // R8: einmal bauen, nicht je Satz

  // R6-115: Verneinung NACH dem Treffer, nur direkt dahinter und bis zum Ende des Teilsatzes.
  // „Lärm: kein Problem“ → keine Warnung; „Laut war es nicht“ → umgedreht („ruhig“).
  const END = String.raw`(?=\s*(?:[.!?,;)]|$))`;
  const NO_PROBLEM = U(new RegExp(String.raw`^\s*(?::|–|—)?\s*(?:(?:war|ist|waren|was|is|were)\s+)?(?:(?:es|das|it|that)\s+)?(?:(?:überhaupt|gar|absolut|really)\s+)?(?:kein(?:e)?\s+(?:großes\s+)?probleme?|nicht (?:das |ein )?problem|no (?:big )?(?:problem|issue)s?|not (?:a |an )?(?:big )?(?:problem|issue))` + END));
  const NOT_AFTER = U(new RegExp(String.raw`^\s+(?:(?:it|they)\s+)?(?:war|ist|waren|sind|was|is|were|are)\s+(?:(?:es|das|er|sie)\s+)?(?:(?:leider|gar|überhaupt|really)\s+)?(?:nicht|not)(?:\s+at all)?` + END));
  // R7-530: was Fotos nie zeigen, wiegt beim Sortieren dreifach, damit eine einzelne Nennung nicht hinten herausfällt
  const heavy = e => (!e.pos && e.id === 'Geruch/Feuchtigkeit' ? 3 : 1);
  const weight = e => heavy(e) * e.n;
  // Treffer je Kennung zählen: { pos, id, negated, n } (Reihenfolge: häufigste zuerst, gewichtet). Anzeigetexte entstehen erst in reviewHints (Sprache zur Aufrufzeit).
  // R7-602: „mit Rollstuhl“ ist nur dann ein Beleg, wenn der Satz nichts Gegenteiliges sagt (lieber kein Beleg als ein falscher)
  const WHEEL_FINE = /(?:kein\w*\s+(?:großes\s+)?|ohne\s+(?:jede\s+)?)probleme?|problemlos|no (?:big )?(?:problem|issue)s?|without (?:any )?(?:problem|issue|difficult)\w*|sans (?:aucun )?(?:problème|souci)|sin (?:ningún )?problemas?|senza (?:alcun )?problem\w*|zonder problemen|bez (?:żadnych )?problemów/gi;
  const WHEEL_BAD = U(/unmöglich|schwierig|schwer\b|mühsam|leider|impossible|difficult|struggl\p{L}*|unfortunately|couldn't|can't|cannot|impossible|difficile|malheureusement|imposible|difícil|lamentablemente|impossibile|purtroppo|onmogelijk|moeilijk|helaas|niemożliw\p{L}*|trudn\p{L}*|niestety/);
  function hintCounts(text) {
    // Zeilenumbruch beendet den Satz: sonst verneint „Mai 2026“ aus dem Kopf (italienisch „mai“ = nie) die erste Textzeile
    const sentences = String(text || '').split(/(?<=[.!?])\s+|\n+/);
    const counts = new Map();
    for (const raw of sentences) {
      NOT_ONLY_G.lastIndex = 0;
      const s = raw.replace(/[’‘]/g, "'").replace(NOT_ONLY_G, ' ').replace(NO_DOUBT, ' ');
      for (const [label, re, pos, flip] of HINTS) {
        const m = s.match(re);
        if (!m) continue;
        const after = s.slice(m.index + m[0].length);
        if (!pos && NO_PROBLEM.test(after)) continue;
        const before = s.slice(Math.max(0, m.index - 30), m.index).split(CLAUSE_G).pop();
        // R7: Verneinung auch im Treffer selbst („Gastgeber war nicht freundlich“, „WLAN war nicht schlecht“)
        const negated = flip && (NEG.test(before) || NEG.test(m[0]) || NOT_AFTER.test(after));
        const isPos = negated ? !pos : pos;
        if (label === 'wheelchair') { const rest = s.replace(WHEEL_FINE, ' '); if (NEG.test(rest) || WHEEL_BAD.test(rest)) continue; }
        if (DROP_IF_NEGATED.includes(label) && NEG.test(before.trim().split(/\s+/).slice(-2).join(' '))) continue;
        if (label === 'Bett unbequem' && !isPos && !BED_WORD.test(before + m[0] + s.slice(m.index + m[0].length).split(CLAUSE_G)[0])) continue;
        if (!isPos && CALMED.test(s.slice(m.index + m[0].length))) continue;
        const key = (isPos ? '+' : '-') + (negated ? 'n' : 'p') + label;
        const e = counts.get(key) || { pos: isPos, id: label, negated: !!negated, n: 0 };
        e.n++; counts.set(key, e);
      }
    }
    return [...counts.values()].sort((a, b) => weight(b) - weight(a));
  }
  const hintText = e => e.negated && I18n.has('hints.neg.' + e.id) ? t('hints.neg.' + e.id) : e.negated ? t('hints.not', { label: t('hints.l.' + e.id) }) : t('hints.l.' + e.id);
  // R7-112: gespeichert wird { key, positive, negated?, n }, nie ein Anzeigetext. Erkannt wird über key und positive.
  // Antwort des Gastgebers: „wir freuen uns, wenn ihr wiederkommt“ ist kein Lob eines Gastes
  const REPLY_RE = /antwort (?:des|vom|von) gastgeber|response from|réponse de l'hôte|respuesta del anfitrión|risposta dell'host|antwoord van de gastheer|odpowiedź gospodarza/i;
  const returningGuests = texts => (texts || []).filter(x => hintCounts(String(x).split(REPLY_RE)[0]).some(e => e.id === 'returning' && e.pos && !e.negated)).length;
  // Backlog 189: mit den einzelnen Bewertungen (texts) zählen neuere mehr: bis 1 Jahr voll, bis 2 Jahre halb, älter ein Viertel,
  // ohne lesbares Datum voll. Danach wird sortiert; stammt ein Stichwort nur aus Bewertungen über 2 Jahre, ist es „old“.
  const YEAR_MS = 365 * 864e5;
  const ageWeight = (date, now) => (date == null || now - date <= YEAR_MS ? 1 : now - date <= 2 * YEAR_MS ? 0.5 : 0.25);
  const keyOf = e => (e.pos ? '+' : '-') + (e.negated ? 'n' : 'p') + e.id;
  function reviewHintData(text, texts, now = Date.now()) {
    const perReview = (texts || []).map(x => ({ date: reviewDate(x, now), found: hintCounts(x) }));
    return hintCounts(text).flatMap(e => {
      // R7-521: mit den einzelnen Bewertungen (texts) zählt „kamen wieder“ Gäste statt Sätze (guests: true)
      if (texts && e.id === 'returning' && e.pos && !e.negated) {
        const g = returningGuests(texts);
        return g ? [{ data: { key: e.id, positive: e.pos, n: g, guests: true }, weight: g }] : [];
      }
      let n = 0, weighted = 0, recent = false;
      for (const r of perReview) {
        const hit = r.found.find(f => keyOf(f) === keyOf(e));
        if (!hit) continue;
        n += hit.n;
        weighted += hit.n * ageWeight(r.date, now);
        if (r.date == null || now - r.date <= 2 * YEAR_MS) recent = true;
      }
      // was sich keiner einzelnen Bewertung zuordnen lässt, zählt voll
      const data = { key: e.id, positive: e.pos, ...(e.negated ? { negated: true } : {}), n: e.n, ...(n && !recent && n >= e.n ? { old: true } : {}) };
      return [{ data, weight: heavy(e) * (weighted + Math.max(0, e.n - n)) }];
    }).sort((a, b) => b.weight - a.weight).map(x => x.data);
  }
  function reviewMentions(texts, max = 3) {
    const count = new Map();
    for (const x of texts || []) for (const e of hintCounts(x)) {
      if (e.pos) continue;
      const c = count.get(keyOf(e)) || { key: e.id, positive: false, ...(e.negated ? { negated: true } : {}), mentions: 0 };
      c.mentions++; count.set(keyOf(e), c);
    }
    return [...count.values()].filter(c => c.mentions >= 2).sort((a, b) => b.mentions - a.mentions).slice(0, max);
  }
  // Früher gespeicherte Texte („⚠️ laut (2×)“, deutsch oder englisch) beim Lesen zurückübersetzen; Unbekanntes bleibt als Text
  function readHint(x) {
    if (typeof x !== 'string') return x || {};
    const [, mark, label, n] = x.match(/^(👍|⚠️?)?\s*(.*?)(?:\s+\((\d+)×\))?$/u) || [];
    const base = { positive: !mark?.startsWith('⚠'), n: +n || 1 };
    for (const dict of Object.values(I18n.DICT)) {
      const plain = HINTS.find(([id]) => dict['hints.l.' + id] === label);
      if (plain) return { ...base, key: plain[0] };
      const neg = HINTS.find(([id]) => (dict['hints.neg.' + id] ?? dict['hints.not']?.replace('{label}', dict['hints.l.' + id])) === label);
      if (neg) return { ...base, key: neg[0], negated: true };
    }
    return { ...base, text: label ?? x };
  }
  // → "👍 sauber", "⚠️ laut (2×)" in der Sprache der Oberfläche
  function hintLabel(x) {
    const e = readHint(x);
    if (e.guests && e.key === 'returning') return `👍 ${t('hints.returned', { n: e.n })}`;
    const k = `${e.positive ? '👍' : '⚠️'} ${e.key ? hintText({ id: e.key, negated: e.negated }) : e.text || ''}`;
    const counted = e.n > 1 ? `${k} (${e.n}×)` : k;
    return e.old ? `${counted} · ${t('hints.old')}` : counted;
  }
  // Nur der Name eines Stichworts („laut“), ohne Zeichen und Zähler
  const hintName = x => { const e = readHint(x); return e.key ? hintText({ id: e.key, negated: e.negated }) : e.text || ''; };
  // → ["👍 sauber", "⚠️ laut (2×)", …], häufigste zuerst
  const reviewHints = text => reviewHintData(text).map(hintLabel);

  // Mängel, die nur noch alte Bewertungen nennen, sind keine Warnung mehr (sie stehen weiter bei den Stichworten)
  const warnings = hints => (hints || []).filter(x => { const e = readHint(x); return !e.positive && !e.old; }).map(hintLabel);
  // R7-551: Sicherheit ist eine eigene Kategorie, getrennt nach Lage und Wohnung
  const SAFETY = { area: ['sichere Gegend', 'unsicher'], flat: ['Wohnung sicher', 'Wohnung unsicher'] };
  const isSafety = x => { const k = readHint(x).key; return SAFETY.area.includes(k) || SAFETY.flat.includes(k); };
  const safety = hints => Object.fromEntries(Object.entries(SAFETY).map(([part, keys]) => [part, (hints || []).filter(x => keys.includes(readHint(x).key)).map(hintLabel)]));
  // Erste Warnung zu einer der Kennungen (angezeigt in der Sprache der Oberfläche), sonst undefined
  const findWarning = (hints, keys) => warnings((hints || []).filter(x => keys.includes(readHint(x).key)))[0];

  // ---------- R7 E: Auswertungen über einzelne Bewertungen (reviewTexts: je Bewertung ein Text) ----------
  // R8: je Text nur einmal rechnen (criticalShare, hostReplies fragen denselben Text mehrfach)
  const CRIT_CACHE = new Map();
  const critical = t => {
    const k = String(t || '');
    let v = CRIT_CACHE.get(k);
    if (v === undefined) {
      v = reviewHints(k).some(x => x.startsWith('⚠️'));
      if (CRIT_CACHE.size > 500) CRIT_CACHE.clear();
      CRIT_CACHE.set(k, v);
    }
    return v;
  };
  // „4 von 30 Bewertungen kritisch“; ein Kritiker unter vielen Lobenden ist ein Einzelfall
  function criticalShare(texts) {
    const list = (texts || []).filter(Boolean);
    if (list.length < 5) return null;
    const n = list.filter(critical).length;
    return { critical: n, total: list.length, single: n === 1 && list.length >= 15 };
  }
  // Wann ist es laut? Uhrzeiten in Sätzen mit Lärm-Wörtern
  const NOISE = U(/\b(laut(?!\s+(?:der|dem|den|des|beschreibung))|\p{L}*lärm(?:(?:end|ig|belästigung|belastung|pegel|quelle|emission)\p{L}*)?|noisy|noise|müllabfuhr|garbage truck|party|feiern|bars?|bruits?|bruyant\p{L}*|ruidos?|ruidos[oa]s?|rumore|rumori|lawaai|hałas\p{L}*|głośn\p{L}*)\b/);
  // „um 6 Müllabfuhr“, „ab 2 laut“: Stunde ohne „Uhr“, nur nach ab/um/gegen und vor Lärm-Wort, Tageszeit oder Satzende
  const BARE_HOUR = /(?<![\p{L}])(?:ab|um|gegen)\s+(\d{1,2})(?:[:.](\d{2}))?(?=\s*(?:$|[.,;!?)](?!\d)|(?:die )?müllabfuhr|laut|lärm|morgens|nachts|früh))/giu;
  function noiseTimes(texts) {
    let night = 0, morning = 0;
    for (const s of String((texts || []).join('\n')).split(/(?<=[.!?\n])\s+/)) {
      if (!NOISE.test(s)) continue;
      // R8: „am“/„pm“ nur als eigenes Wort („2 amazing nights“ ist keine Uhrzeit)
      for (const m of s.matchAll(/(?<![\d:.,])\b(\d{1,2})(?:[:.](\d{2}))?\s*(uhr\b|h\b|(?:am|pm)(?![\p{L}])|a\.m\.|p\.m\.)/giu)) {
        let h = +m[1]; const ap = m[3].toLowerCase();
        if (ap.startsWith('p') && h < 12) h += 12; if (ap.startsWith('a') && h === 12) h = 0;
        if (h >= 22 || h <= 4) night++; else if (h >= 5 && h <= 9) morning++;
      }
      for (const m of s.matchAll(BARE_HOUR)) { const h = +m[1]; if (h >= 22 && h <= 24 || h <= 4) night++; else if (h >= 5 && h <= 9) morning++; }
      if (/nachts|in der nacht|at night|all night|bis spät|la nuit|toute la nuit|de nuit|de noche|por la noche|toda la noche|di notte|tutta la notte|'s nachts|snachts|de hele nacht|w nocy|całą noc|nocą/i.test(s)) night++;
      if (/morgens|früh am morgen|in the morning|early morning|le matin|por la mañana|di mattina|al mattino|'s ochtends|vroeg in de ochtend|rano\b|wcześnie rano/i.test(s)) morning++;
    }
    if (!night && !morning) return null;
    return night >= morning ? t('hints.noise.night') : t('hints.noise.morning');
  }
  // Gästemix: wer war dort?
  const MIX = [['Paare', /\b(mein(e|em|er)? (freund|freundin|partner\w*|mann|frau)|wir (beide|zwei)|romantisch\w*|my (husband|wife|partner|boyfriend|girlfriend)|couple|honeymoon)\b/], ['Familien', /\b(kinder|kids|familie|family|baby|tochter|sohn|daughter|son)\b/], ['Dienstreisen', /\b(dienstreise|geschäftsreise|business trip|work trip|arbeiten|homeoffice|remote work)\b/], ['Freunde', /\b(freunde\w*|freundesgruppe|mädelstrip|jungs|friends|group of)\b/]].map(([l, re]) => [l, U(re)]);
  function guestMix(texts) {
    const c = {}; let n = 0;
    for (const t of texts || []) { const hit = MIX.filter(([, re]) => re.test(t)); if (hit.length) n++; for (const [l] of hit) c[l] = (c[l] || 0) + 1; }
    const top = Object.entries(c).sort((a, b) => b[1] - a[1])[0];
    return top && n >= 4 && top[1] / n >= 0.5 ? { top: top[0], label: t('hints.mix.' + top[0]), share: top[1] / n, n } : null;
  }
  // Nr. 190: Stimmen von Gruppenreisen („mit Freunden“, „Gruppe“). Nur ausdrückliche Nennungen, „freundlich“ zählt nicht.
  const GROUP = U(/\b(freunde[n]?|freundinnen|freundesgruppe|freundeskreis|mädelstrip|mädelswochenende|jungs(trip|wochenende)?|kumpels|gruppe[n]?|gruppenreise|zu (viert|fünft|sechst|siebt|acht)|friends|group|groups|stag (do|party)|hen (do|party)|entre amis|con amigos|con amici|met vrienden|przyjaciółmi|znajomymi)\b/);
  const groupReviews = texts => (texts || []).filter(x => GROUP.test(String(x)));
  // R7-535: die eigene Gruppe im selben Raster wie der Gästemix; allein oder unbekannt: kein Vergleich
  function ownGroup({ people, children, types } = {}) {
    if (+children > 0 || (types || []).filter(x => x === 'family').length * 2 > (types || []).length) return { kind: 'Familien', key: 'family' };
    if (+people === 2) return { kind: 'Paare', key: 'two' };
    return +people >= 3 ? { kind: 'Freunde', key: 'friends' } : null;
  }
  // Sprachen der Bewertungen über häufige Füllwörter (grob, nur Hinweis)
  const LANGS = { de: /\b(und|nicht|sehr|wir|war)\b/i, en: /\b(the|and|was|very|we)\b/i, fr: /\b(et|très|nous|était|le|la)\b/i, es: /\b(muy|y|el|la|nosotros|fue)\b/i, it: /\b(molto|e|era|abbiamo|il)\b/i, nl: /\b(het|en|zeer|was|wij|erg)\b/i, pt: /\b(muito|e|foi|nós|o)\b/i, pl: /\b(nie|bardzo|jest|oraz|dla|ale|tylko)\b/i };
  function languages(texts) {
    const seen = new Set();
    for (const t of texts || []) { let best = null, bs = 0; for (const [k, re] of Object.entries(LANGS)) { const n = (String(t).match(new RegExp(re.source, 'gi')) || []).length; if (n > bs) { bs = n; best = k; } } if (best && bs >= 2) seen.add(best); }
    return seen.size;
  }
  // R7-537: viele Bewertungen, alle kurz und in derselben Sprache (grob, nur ein Zusatzhinweis)
  const monoShort = texts => (texts || []).length >= 8 && texts.every(x => String(x).length < 80) && languages(texts) === 1;
  // Konkrete Zahlen aus Bewertungen („10 Minuten zur Metro“, „3. Stock ohne Aufzug“)
  function numberFacts(texts) {
    const out = [];
    const re = /\b\d{1,2}\s*(?:min(?:uten|\.)?|minutes?)\s+(?:zu[mr]?|bis zu[mr]?|to the|from the|walk to)\s+[\p{L}-]{3,20}|\b\d{1,2}\.\s*(?:stock|etage)\s+ohne\s+(?:aufzug|lift)|\b\d{1,2}(?:st|nd|rd|th)\s+floor\s+(?:without|no)\s+(?:elevator|lift)/giu;
    for (const t of texts || []) for (const m of String(t).matchAll(re)) { const s = m[0].trim(); if (!out.some(x => x.toLowerCase() === s.toLowerCase())) out.push(s); if (out.length >= 4) return out; }
    return out;
  }
  // Renovierung: „neu renoviert“, „neue Matratzen“ in den jüngsten Bewertungen
  const RENOV = U(/\b(neu\s+renoviert|frisch\s+renoviert|renovier\w*|neue\s+matratze\w*|newly renovated|just renovated|new mattress\w*)\b/);
  // R8: „jüngste“ stimmt nur, wenn die Texte neueste zuerst kommen. Airbnb sortiert standardmäßig nach Relevanz:
  // ohne opts.newestFirst (der Aufrufer muss die Sortierung kennen) gibt es keine Aussage über „zuletzt“.
  const renovated = (texts, recent = 5, opts = {}) => !!opts?.newestFirst && (texts || []).slice(0, recent).some(t => RENOV.test(t));
  // Datum einer Bewertung aus ihrem Kopf („März 2026“, „vor 2 Wochen“); der erste Treffer zählt, der Text danach nicht
  const MONTHS = { jan: 0, feb: 1, mär: 2, mar: 2, apr: 3, mai: 4, may: 4, jun: 5, jul: 6, aug: 7, sep: 8, okt: 9, oct: 9, nov: 10, dez: 11, dec: 11 };
  const MONTH_YEAR = /(?<!\p{L})(januar|january|februar|february|märz|march|april|mai|may|juni|june|juli|july|august|september|oktober|october|november|dezember|december)\s+(20\d\d)/iu;
  const AGO = /(?<!\p{L})(?:vor\s+(\d+|einem|einer)\s+(tag|woche|monat|jahr)|(\d+|an?)\s+(day|week|month|year)s?\s+ago)/iu;
  const DAYS = { tag: 1, day: 1, woche: 7, week: 7, monat: 30, month: 30, jahr: 365, year: 365 };
  function reviewDate(text, now = Date.now()) {
    const head = String(text || '').slice(0, 250), abs = head.match(MONTH_YEAR), rel = head.match(AGO);
    if (rel && (!abs || rel.index < abs.index)) return now - (+(rel[1] || rel[3]) || 1) * DAYS[(rel[2] || rel[4]).toLowerCase()] * 864e5;
    if (!abs) return null;
    return Date.UTC(+abs[2], MONTHS[abs[1].slice(0, 3).toLowerCase()], 1);
  }
  // R7-536: Bewertungen je Monat und längste Lücke. Nur wenn ALLE Bewertungen gelesen und auf den Monat datiert sind:
  // Airbnb zeigt nach Relevanz eine Auswahl, daraus folgt weder ein Beginn noch eine Lücke. „vor 2 Jahren“ ist zu grob.
  const MONTH_MS = 30.44 * 864e5;
  function reviewDensity(texts, total, now = Date.now()) {
    const list = texts || [];
    if (!total || total < 5 || list.length < total) return null;
    if (list.some(x => /(?<!\p{L})(jahren?|years?\s+ago)(?!\p{L})/iu.test(String(x).slice(0, 80)))) return null;
    const dates = list.map(x => reviewDate(x, now));
    if (dates.some(d => d == null)) return null;
    dates.sort((a, b) => a - b);
    const gap = Math.max(...dates.map((d, i) => Math.floor(((dates[i + 1] ?? now) - d) / MONTH_MS)));
    return { perMonth: Math.round(list.length / Math.max(1, (now - dates[0]) / MONTH_MS) * 10) / 10, since: dates[0], gap: gap >= 8 ? gap : null };
  }
  // R7-534: Renovierung oder neue Matratzen in Bewertungen des letzten Jahres entwerten ältere Warnungen dazu.
  // Nur wenn jede Bewertung mit dieser Warnung datiert und älter ist; eine neuere Klage hebt das auf.
  // „renovierungsbedürftig“ oder „keine neuen Matratzen“ zählen nicht.
  const NEW_BED = U(/\b(neuen?\s+matratzen?|new\s+mattress(es)?)\b/);
  const NEW_FLAT = U(/\b((neu|frisch|kürzlich)\s+renovierte?[nrs]?|(newly|freshly|recently|just)\s+renovated)\b/);
  const BED_IDS = ['Matratze schlecht', 'Bett unbequem'], FLAT_IDS = [...BED_IDS, 'Geruch/Feuchtigkeit', 'Warmwasser'];
  const says = (text, re) => String(text).split(/(?<=[.!?])\s+|\n+/).some(s => { const m = s.match(re); return !!m && !NEG.test(s.slice(0, m.index).split(CLAUSE_G).pop()); });
  function renovationOutdated(texts, now = Date.now()) {
    const list = (texts || []).map(x => ({ x: String(x).split(REPLY_RE)[0], d: reviewDate(x, now) }));
    const newest = Math.max(...list.map(r => r.d ?? -Infinity));
    const since = new Map(); // Kennung → frühestes Datum einer jüngeren Bewertung, die Neues meldet
    for (const r of list) {
      if (r.d == null || newest - r.d > 365 * 864e5) continue;
      const ids = says(r.x, NEW_FLAT) ? FLAT_IDS : says(r.x, NEW_BED) ? BED_IDS : [];
      for (const id of ids) since.set(id, Math.min(since.get(id) ?? Infinity, r.d));
    }
    if (!since.size) return [];
    const found = list.map(r => ({ d: r.d, ids: new Set(hintCounts(r.x).filter(e => !e.pos).map(e => e.id)) }));
    return [...since].filter(([id, d]) => {
      const complaints = found.filter(r => r.ids.has(id));
      return complaints.length && complaints.every(r => r.d != null && r.d < d);
    }).map(([id]) => id);
  }
  // R7-520: Bewertungen aus dem Reisemonat, die Kälte (Winter) oder Hitze (Sommer) erwähnen. Südhalbkugel: getauscht.
  const COLD = U(/\b(eiskalt\p{L}*|kalt\p{L}*|kälte|friert|gefroren|heizung\p{L}*|cold|freezing|chilly|heating|heater)\b/);
  const HOT = U(/\b(heiß\p{L}*|hitze|überhitzt\p{L}*|stickig\p{L}*|schwül\p{L}*|hot(?!\s+(water|tub|shower|chocolate))|heat|stuffy|sweltering)\b/);
  function seasonReviews(texts, checkin, { lat, now = Date.now() } = {}) {
    const month = /^\d{4}-\d{2}-\d{2}$/.test(checkin || '') ? +checkin.slice(5, 7) - 1 : null;
    if (month == null) return null;
    const north = [11, 0, 1].includes(month) ? 'cold' : [5, 6, 7].includes(month) ? 'hot' : null;
    const kind = north && lat < -23.5 ? (north === 'cold' ? 'hot' : 'cold') : north;
    if (!kind) return null;
    const quotes = [];
    for (const x of texts || []) {
      const text = String(x), d = reviewDate(text, now);
      // „vor 1 Jahr“ nennt keinen Monat
      if (d == null || /(?<!\p{L})(jahr(en)?|years?\s+ago)(?!\p{L})/iu.test(text.slice(0, 80)) || new Date(d).getUTCMonth() !== month) continue;
      const hit = text.split(/(?<=[.!?])\s+|\n+/).find(s => (kind === 'cold' ? COLD : HOT).test(s));
      if (hit) quotes.push(hit.trim().length > 120 ? hit.trim().slice(0, 119) + '…' : hit.trim());
    }
    return quotes.length ? { kind, month, n: quotes.length, quotes: quotes.slice(0, 2) } : null;
  }
  // Stichwort-Trend: Lob in den neuesten 10 gegen ältere, je Stichwort. Airbnb sortiert nach Relevanz, darum wird nach dem
  // Datum im Bewertungskopf sortiert; fehlt eines und die Reihenfolge ist nicht bekannt (newestFirst), gibt es keine Aussage.
  const TREND = ['sauber', 'ruhig', 'location', 'Gastgeber', 'breakfast'];
  function keywordTrend(texts, label, opts = {}) {
    let list = texts || []; if (list.length < 16) return null;
    if (!opts?.newestFirst) {
      const dated = list.map(x => [reviewDate(x), x]);
      if (dated.some(([d]) => d == null)) return null;
      list = dated.sort((a, b) => b[0] - a[0]).map(([, x]) => x);
    }
    const found = list.map(x => new Set(hintCounts(x).filter(e => e.pos && !e.negated).map(e => e.id)));
    const out = (label ? [label] : TREND).filter(id => {
      const rate = a => a.filter(s => s.has(id)).length / a.length;
      const alt = rate(found.slice(10));
      return alt >= 0.3 && rate(found.slice(0, 10)) <= alt / 2;
    }).map(id => t('hints.trend', { label: t('hints.l.' + id) }));
    return out.join(' · ') || null;
  }
  // Höflichkeits-Bewertung: 5 Sterne im Kopf, aber der Text nennt Mängel (Antwort des Gastgebers zählt nicht mit)
  const FIVE = /(?<!\p{L})(?:bewertung|rating)\s*[:,]?\s*5\s*(?:sterne|stars)|(?<![\d.,])5 (?:von|out of) 5 (?:sternen|stars)/iu;
  function politeReviews(texts) {
    const five = (texts || []).filter(x => FIVE.test(String(x).slice(0, 250)));
    const polite = five.filter(x => critical(String(x).split(REPLY_RE)[0])).length;
    return five.length >= 5 && polite ? { polite, five: five.length } : null;
  }
  // Gastgeber antwortet auf Kritik? Kritische Bewertungen mit Antwort, lösungsorientiert („behoben“, „ersetzt“)
  function hostReplies(texts) {
    const crit = (texts || []).filter(critical);
    if (crit.length < 2) return null;
    const replied = crit.filter(t => REPLY_RE.test(t));
    const fix = replied.filter(t => /behoben|repariert|ersetzt|ausgetauscht|neu gekauft|fixed|replaced|repaired|resolved|réparé|remplacé|riparato|sostituito|risolto|gerepareerd|vervangen|opgelost|naprawion|wymienion|arreglado|reparado|solucionado/i.test(t));
    return { critical: crit.length, replied: replied.length, fixing: fix.length };
  }

  // R7-695: eigene Warnwörter (vom Modell vorgeschlagen, von dir übernommen) als ganze Wörter in Bewertungen suchen.
  // „kein Schimmel“ und „no mold“ zählen nicht.
  function wordHits(words, texts) {
    const all = (texts || []).join('\n');
    return (words || []).filter(word => {
      const esc = String(word).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      if (!esc.trim()) return false;
      const re = new RegExp(`(?<![0-9${LET}])(?<!(?<![0-9${LET}])(?:kein|keine|keinen|keiner|ohne|nie|no|not|without)\\s+)${esc}(?![0-9${LET}])`, 'iu');
      return re.test(all);
    });
  }

  // Backlog 411: Bewertungen von Gruppen („mit Freunden“, „zu fünft“, „our group“). „friendly“ oder „Freunden empfehlen“ zählt nicht.
  const GROUP_REVIEW = U(/\b(?:mit\s+(?:(?:\d+|ein\p{L}*\s+paar|meinen|unseren|zwei|drei|vier|fünf)\s+)?(?:freund(?:en|innen)|freund\*innen|kumpels|mädels|jungs)|freundes?gruppe|freundesrunde|(?:unsere|als|eine)\s+gruppe|gruppe\s+von|gruppenreise|zu\s+(?:dritt|viert|fünft|sechst|siebt|acht)|jga|junggesell\p{L}*abschied|with\s+(?:(?:my|our|some|a\s+few|\d+)\s+)?friends|group\s+of|our\s+group|as\s+a\s+group|(?:entre|avec)\s+(?:des\s+)?amis|con\s+(?:unos\s+)?amigos|grupo\s+de\s+amigos|(?:con|tra)\s+(?:degli\s+)?amici|met\s+(?:een\s+groep\s+)?vrienden)\b/);
  const groupReviews = texts => (texts || []).filter(x => GROUP_REVIEW.test(String(x)));
  // Stichworte nur aus diesen Bewertungen
  function groupKeywords(texts, now = Date.now()) {
    const list = groupReviews(texts);
    return { n: list.length, hints: list.length ? reviewHintData(list.join('\n'), list, now) : [] };
  }

  root.StayMatchHints = { groupReviews, groupKeywords, wordHits, BASEMENT, reviewHints, reviewHintData, readHint, hintLabel, returningGuests, warnings, isSafety, safety, findWarning, HINTS, criticalShare, noiseTimes, guestMix, ownGroup, languages, monoShort, numberFacts, renovated, renovationOutdated, reviewDensity, keywordTrend, hostReplies, reviewDate, reviewMentions, hintName, seasonReviews, politeReviews };
})(typeof window !== 'undefined' ? window : globalThis);
