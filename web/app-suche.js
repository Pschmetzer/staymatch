// Rund um eine laufende Suche: am Handy das Ergebnis unter dem klebenden Kopf zeigen (IDEEN 666), im Hintergrund-Tab
// den Tab-Titel ändern (668) und auf Wunsch nach langen Suchen benachrichtigen (669). Gespeichert wird nur sm_notify.
(() => {
  const { t } = window.StayMatchI18n;
  const $ = id => document.getElementById(id);
  const go = $('go'), status = $('status');
  const DONE = t('✓ Ergebnis da'), LONG_MS = 10000;
  let started = 0, rendered = false, title = null;

  const pref = () => { try { return localStorage.getItem('sm_notify') === '1'; } catch { return false; } };
  const setPref = on => { try { if (on) localStorage.setItem('sm_notify', '1'); else localStorage.removeItem('sm_notify'); } catch {} };

  // Die Wahl steht in der Ladeanzeige: Sie erscheint nur, wenn eine Suche etwas dauert
  if ('Notification' in window) {
    const label = document.createElement('label'), box = document.createElement('input'), msg = document.createElement('p');
    label.className = 'hint blk'; box.type = 'checkbox'; box.id = 'notify';
    box.checked = pref() && Notification.permission === 'granted';
    label.append(box, ' ' + t('Benachrichtigen, wenn eine lange Suche fertig ist'));
    msg.className = 'hint'; msg.id = 'notifyMsg'; msg.setAttribute('role', 'status');
    box.onchange = async () => {
      msg.textContent = '';
      if (box.checked && await Notification.requestPermission() !== 'granted') {
        box.checked = false; msg.textContent = t('Der Browser blockiert Benachrichtigungen. Erlaube sie in den Einstellungen dieser Seite.');
      }
      setPref(box.checked);
    };
    $('loader').querySelector('.ldbody').append(label, msg);
  }

  // Android erlaubt den Konstruktor nicht, dort geht es nur über den Service Worker
  async function notify(body) {
    const opts = { body, icon: '/apple-touch-icon.png', tag: 'staymatch-suche' };
    try { const n = new Notification(DONE, opts); n.onclick = () => { window.focus(); n.close(); }; }
    catch { try { const reg = await navigator.serviceWorker?.getRegistration(); await reg?.showNotification(DONE, opts); } catch (e) { console.debug(e); } }
  }
  const restore = () => { if (title !== null && document.title.startsWith(DONE)) document.title = title; title = null; };
  document.addEventListener('visibilitychange', () => { if (!document.hidden) restore(); });

  // Der Kopf bricht auf schmalen Fenstern um und ist dann höher als der feste Scroll-Abstand
  const nav = document.querySelector('nav.top');
  const measure = () => document.documentElement.style.setProperty('--navh', `${nav.offsetHeight + 8}px`);
  measure(); addEventListener('resize', measure);

  function finished(ms) {
    // Am Handy rutscht die Zusammenfassung nach dem ersten Scrollen noch (Ladeanzeige verschwindet): nachziehen.
    // Nur wenn app.js den Fokus dorthin gesetzt hat, also nicht beim Wiederherstellen oder einem verlinkten Viertel.
    if (matchMedia('(max-width:900px)').matches && document.activeElement === status) {
      measure(); requestAnimationFrame(() => status.scrollIntoView({ block: 'start' }));
    }
    if (!document.hidden) return;
    title = document.title; document.title = `${DONE} · ${title}`;
    if (ms >= LONG_MS && pref() && window.Notification?.permission === 'granted') notify(status.textContent);
  }

  addEventListener('staymatch:run', () => { restore(); started = Date.now(); rendered = false; });
  addEventListener('staymatch:render', () => { rendered = true; });
  // Ende der Suche = der Suchknopf ist wieder frei; ohne neue Wertung (Fehler, Abbruch, Rückfrage) passiert nichts
  new MutationObserver(() => {
    if (go.disabled || !started) return;
    const ms = Date.now() - started; started = 0;
    if (rendered) finished(ms);
  }).observe(go, { attributes: true, attributeFilter: ['disabled'] });
})();
