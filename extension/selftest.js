// StayMatch – Selbsttest (Nr. 200): liest eine eingebaute Beispielseite mit denselben Funktionen wie auf Airbnb
// und zeigt die lokal gesammelten Zahlen und Fehler. Keine Anfragen.
(() => {
  const P = window.StayMatchParse, I18n = window.StayMatchI18n, t = (k, v) => I18n.t(k, v);
  const $ = id => document.getElementById(id);
  const li = (ok, text) => {
    const e = document.createElement('li'), mark = document.createElement('span');
    mark.setAttribute('aria-hidden', 'true'); mark.textContent = ok ? '✅ ' : '❌ ';
    if (!ok) e.className = 'bad';
    e.append(mark, text);
    return e;
  };
  const note = text => { const e = document.createElement('li'); e.className = 'muted'; e.textContent = text; return e; };
  // selbst gebaute Karte, kein Airbnb-HTML; DOMParser führt nichts aus
  const SAMPLE = `<div data-testid="card-container"><a href="/rooms/1">.</a>
    <div data-testid="listing-card-title">Wohnung in Gràcia</div><div data-testid="listing-card-name">Beispiel-Loft</div>
    <div>2 Schlafzimmer</div><div>4 Betten</div><div>4,9 (120)</div><div data-testid="price-availability-row">600 € Gesamtpreis</div></div>`;

  function sample() {
    const box = $('fixture');
    box.replaceChildren(...new DOMParser().parseFromString(SAMPLE, 'text/html').body.childNodes);
    let l = null;
    try { l = P.parseSearch(box)[0] || null; } catch {}
    box.replaceChildren();
    const checks = [['self.f.card', !!l], ['self.f.price', l?.totalPrice === 600], ['self.f.title', l?.title === 'Beispiel-Loft'],
      ['self.f.stars', l?.rating === 4.9], ['self.f.beds', l?.beds === 4]];
    $('sample').replaceChildren(...checks.map(([k, ok]) => li(ok, t(ok ? 'self.ok' : 'self.fail', { field: t(k) }))));
  }

  async function render() {
    const { pageQuality: q, errorLog } = await chrome.storage.local.get(['pageQuality', 'errorLog']);
    $('live').replaceChildren(...(q?.n > 0
      ? [note(t('self.live.at', { d: I18n.dateTime(q.at) })), ...['price', 'stars', 'beds', 'coords'].map(f => li(q.n - q[f] > 0, t('self.live.line', { field: t('popup.check.' + f), have: q.n - q[f], n: q.n })))]
      : [note(t('self.live.none'))]));
    const errors = Array.isArray(errorLog) ? errorLog : [];
    $('errors').replaceChildren(...(errors.length
      ? errors.slice().reverse().map(e => note(`${I18n.dateTime(e.at)} · ${e.where} · ${e.msg}${e.n > 1 ? ` (${e.n}×)` : ''}`))
      : [note(t('self.errors.none'))]));
    $('clear').hidden = !errors.length;
  }
  $('clear').onclick = async () => { await chrome.storage.local.remove('errorLog'); await render(); };

  chrome.storage.local.get('settings').catch(() => ({})).then(async r => {
    I18n.setLang(r.settings?.lang); I18n.apply(document);
    sample();
    await render();
  }).catch(e => { $('live').replaceChildren(note(String(e?.message || e))); });
})();
