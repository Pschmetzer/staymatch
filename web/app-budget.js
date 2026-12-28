// StayMatch Viertel-Finder: Budget-Schieberegler (IDEEN 111). Schreibt ins Budget-Feld und löst dessen „input“ aus,
// damit Rechnung und Airbnb-Links wie beim Tippen mitlaufen. app.js ruft SMBudgetSync, wenn sich Feld oder Einheit ändern.
(function (root) {
  const doc = root.document, field = doc.getElementById('budget'), mode = doc.getElementById('budgetMode'), info = doc.getElementById('budgetInfo');
  if (!field || !mode || !info) return;
  const RANGE = { total: [5000, 50], pp: [2000, 25], night: [1000, 10] }; // Einheit → [höchster Wert, Schritt]
  const slider = doc.createElement('input');
  slider.type = 'range';
  slider.id = 'budgetRange';
  slider.min = '0';
  (field.closest('.seg') || info).after(slider); // direkt unter dem Budget-Feld
  // IDEEN 663: mit Tausendertrennzeichen anzeigen; beim Tippen stehen nur die Ziffern da
  const show = () => {
    if (/\d/.test(field.value)) field.value = new Intl.NumberFormat(root.StayMatchI18n.locale(), { maximumFractionDigits: 0 }).format(root.budgetVal());
    else field.value = '';
  };
  field.addEventListener('focus', () => { if (/\d/.test(field.value)) field.value = String(root.budgetVal()); });
  field.addEventListener('blur', show);
  root.SMBudgetSync = () => {
    const t = root.StayMatchI18n.t, v = root.budgetVal(), S = root.StayMatch, [sym, rate] = S.CURRENCIES[S.curCode(doc.getElementById('currency').value)];
    const scale = rate < 2 ? 1 : rate < 6 ? 5 : rate < 15 ? 10 : 25; // Kronen und Złoty brauchen größere Beträge als Euro
    const [top, step] = (RANGE[mode.value] || RANGE.total).map(x => x * scale);
    doc.getElementById('budgetCur').textContent = sym;
    if (doc.activeElement !== field) show();
    slider.step = String(step);
    slider.max = String(Math.max(top, Math.ceil(v / step) * step)); // höhere Beträge aus dem Feld passen auch drauf
    slider.value = String(v);
    slider.setAttribute('aria-label', t('Budget-Schieberegler'));
    slider.setAttribute('aria-valuetext', v ? `${v} ${sym} ${mode.selectedOptions[0].textContent}` : t('kein Preisfilter'));
  };
  slider.addEventListener('input', () => {
    field.value = +slider.value ? slider.value : ''; // ganz links: nichts eingetragen
    field.dispatchEvent(new root.Event('input', { bubbles: true }));
  });
})(typeof window !== 'undefined' ? window : globalThis);

// Betrag aus dem Budget-Feld als ganze Zahl ab 0. Punkt, Komma und Leerzeichen trennen Tausender („1.200“, „1,200“);
// nur ein oder zwei Ziffern dahinter sind Nachkommastellen („800,50“). Minus und Text zählen als nichts.
function budgetVal() {
  const s = document.getElementById('budget').value.trim();
  if (s.startsWith('-')) return 0;
  const m = /^(.*?)(?:[.,](\d{1,2}))?$/.exec(s);
  return Math.round(+`${m[1].replace(/\D/g, '')}.${m[2] || 0}`) || 0;
}

// Hilfen rund ums Budget für app.js (Funktionsdeklarationen: global; ohne Zugriff auf den Zustand von app.js, alles kommt als Argument).
// Betrag in der gewählten Währung („100 €“, auf /en „€100“)
function money(n) {
  return new Intl.NumberFormat(window.StayMatchI18n.locale(), { style: 'currency', currency: window.StayMatch.curCode(document.getElementById('currency').value), maximumFractionDigits: 0, useGrouping: false }).format(Math.round(n)).replace(/\u00a0/g, ' ');
}
// Schwellen sind in Euro festgelegt
function inCur(eur) { return Math.round(eur * window.StayMatch.CURRENCIES[window.StayMatch.curCode(document.getElementById('currency').value)][1]); }
// Darunter ist Hotel-Stil pro Nacht und Zimmer meist knapp (Schätzung, in Euro)
function luxRoomNight() { return 150; }
// Zwei je Schlafzimmer; Kinder zählen mit (Babys nicht, sie sind für Airbnb keine Gäste)
function bedroomsFor(adults, kids) { return Math.max(1, Math.ceil((adults + kids) / 2)); }
// Mit Luxus-Wunsch blendet die Airbnb-Suche Unterkünfte unter dem halben Budget aus
function luxMinNight(perNight, wishes) { return wishes.includes('luxury') ? Math.round(perNight / 2) : 0; }
// „Gebühren abziehen“: Reinigung und Service (rund 15 %) kommen auf den Inseratspreis. Nur der Preisfilter der Airbnb-Suche sinkt;
// das Budget selbst (Rechnung, Warnungen, Übergabe ans Plugin, das Gesamtpreise vergleicht) bleibt.
function searchNight(perNight) { return document.getElementById('fees').checked ? Math.floor(perNight * 0.85) : perNight; }
