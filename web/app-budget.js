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
  root.SMBudgetSync = () => {
    const t = root.StayMatchI18n.t, v = Math.max(0, +field.value || 0), S = root.StayMatch, [sym, rate] = S.CURRENCIES[S.curCode(doc.getElementById('currency').value)];
    const scale = rate < 2 ? 1 : rate < 6 ? 5 : rate < 15 ? 10 : 25; // Kronen und Złoty brauchen größere Beträge als Euro
    const [top, step] = (RANGE[mode.value] || RANGE.total).map(x => x * scale);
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
