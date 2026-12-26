// StayMatch Viertel-Finder: Anzeige zu reise.js. Zugriff auf den App-Zustand nur über window.SMApp.
(function () {
  const A = window.SMApp, T = window.StayMatchTrip;
  if (!A || !T || !document.getElementById('occasion')) return;
  const { t } = window.StayMatchI18n;
  const $ = id => document.getElementById(id);

  // ---------- Anlass-Vorlagen ----------
  const sel = $('occasion');
  sel.value = String(A.store.get('sm_occasion', ''));
  if (sel.selectedIndex < 0) sel.value = '';
  sel.onchange = () => {
    A.store.set('sm_occasion', sel.value);
    const g = T.occasionGroup(sel.value, A.people(), n => t('Person {n}', { n }));
    if (!g) { A.setPeople(A.people()); return; }
    A.offerUndo(t('Anlass „{name}“ übernommen.', { name: sel.selectedOptions[0].textContent }), true); // sichert Gruppe, Wünsche und Formular
    if (g.kids && !(+$('kids').value > 0)) { $('kids').value = g.kids; $('kids').dispatchEvent(new Event('input', { bubbles: true })); }
    A.setWishes([...new Set([...A.wishes(), ...g.wishes])]);
    A.setPeople(g.people);
  };
})();
