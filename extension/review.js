// StayMatch – Bewertungs-Helfer (review.html): aus den eigenen Notizen einen Entwurf für die Airbnb-Bewertung. Liest nur den lokalen Stand, sendet nichts.
// Was die Einteilung nicht sicher erkennt, bleibt draußen: Notizen enthalten oft Privates.
(() => {
  const I18n = window.StayMatchI18n, t = (k, v) => I18n.t(k, v);
  const $ = id => document.getElementById(id);

  // Vormerken vor der Buchung („Lärm prüfen“, „Gastgeber fragen“) gehört nie in eine Bewertung
  const TODO = /pr(ü|ue)fen|fragen|vergleichen|kl(ä|ae)ren|\bcheck\b|\bask\b|\bcompare\b|\?\s*$/i;
  const BAD = /(^|[^\p{L}])(nicht|kein\p{L}*|leider|laut|l(ä|ae)rm|dreck\p{L}*|schmutz\p{L}*|kaputt|defekt|schimmel|eng|fehlt\p{L}*|schlecht\p{L}*|kalt|heiß|stink\p{L}*|not|no|noisy|dirty|broken|mould|mold|missing|bad|cold|smell\p{L}*)($|[^\p{L}])/iu;
  const GOOD = /(^|[^\p{L}])(super|toll\p{L}*|sch(ö|oe)n\p{L}*|gut\p{L}*|sauber\p{L}*|ruhig\p{L}*|nett\p{L}*|freundlich\p{L}*|gem(ü|ue)tlich\p{L}*|zentral\p{L}*|perfekt\p{L}*|passt|top|great|good|clean|nice|friendly|quiet|central|cosy|cozy|comfortable|perfect)($|[^\p{L}])/iu;
  function classify(line) {
    if (TODO.test(line)) return 'skip';
    if (/^\s*(👎|⚠️?|[-−])/u.test(line)) return 'bad';
    if (/^\s*(👍|\+|✅)/u.test(line)) return 'good';
    return BAD.test(line) ? 'bad' : GOOD.test(line) ? 'good' : 'skip';
  }
  // Zeichen am Zeilenanfang und Satzzeichen am Ende weg; der Wortlaut bleibt
  const clean = line => line.replace(/^\s*(?:[-−+•*]|\p{Extended_Pictographic}️?)+\s*/u, '').replace(/[\s.;,]+$/, '');
  function draft({ lines, overall, lang, again }) {
    const d = I18n.DICT[lang] || I18n.DICT.de, list = kind => lines.filter(l => l.kind === kind).map(l => clean(l.text)).filter(Boolean).join('; ');
    const good = list('good'), bad = list('bad');
    return [overall && d[`review.text.overall${overall}`], good && d['review.text.good'].replace('{list}', () => good), bad && d['review.text.bad'].replace('{list}', () => bad), again && d['review.text.again']].filter(Boolean).join(' ');
  }

  let picked = new Map(); // von Hand gewählte Einteilung je Zeile; überlebt das Weitertippen
  const lines = () => $('notes').value.split('\n').map(s => s.trim()).filter(Boolean).map(text => ({ text, kind: picked.get(text) || classify(text) }));
  const el = (tag, attrs = {}, ...kids) => { const e = document.createElement(tag); for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v); e.append(...kids); return e; };
  function renderLines() {
    $('lines').replaceChildren(...lines().map(l => {
      const sel = el('select', { 'aria-label': `${t('review.kind')}: ${l.text}` }, ...['good', 'bad', 'skip'].map(k => el('option', { value: k }, t(`review.kind.${k}`))));
      sel.value = l.kind;
      sel.onchange = () => picked.set(l.text, sel.value);
      return el('li', {}, el('span', {}, l.text), sel);
    }));
  }

  async function load() {
    const all = await chrome.storage.local.get(null);
    I18n.setLang(all.settings?.lang); I18n.apply(document); document.documentElement.lang = I18n.lang();
    const stays = Object.entries(all).filter(([k, v]) => k.startsWith('l:') && v?.id && (v.booked || String(v.note || '').trim())).map(([, v]) => v)
      .sort((a, b) => !!b.booked - !!a.booked || (b.lastSeen || 0) - (a.lastSeen || 0));
    $('empty').hidden = stays.length > 0;
    $('form').hidden = !stays.length;
    if (!stays.length) return;
    $('stay').replaceChildren(...stays.map(s => el('option', { value: s.id }, s.title || s.kind || t('review.stayDefault'))));
    $('overall').replaceChildren(el('option', { value: '' }, t('review.overall.none')), ...[5, 4, 3, 2, 1].map(n => el('option', { value: String(n) }, t(`review.overall.${n}`))));
    $('lang').value = I18n.lang();
    const show = () => {
      const s = stays.find(x => String(x.id) === $('stay').value) || stays[0];
      picked = new Map(); $('notes').value = [s.note, ...(s.tags || [])].filter(Boolean).join('\n');
      $('draft').value = ''; $('info').textContent = ''; $('overall').value = ''; $('again').checked = false;
      renderLines();
    };
    $('stay').onchange = show;
    $('notes').oninput = renderLines;
    $('form').onsubmit = e => {
      e.preventDefault();
      $('draft').value = draft({ lines: lines(), overall: $('overall').value, lang: $('lang').value, again: $('again').checked });
      $('info').textContent = $('draft').value ? t('review.done') : t('review.nothing');
    };
    $('copy').onclick = async () => {
      if (!$('draft').value) { $('info').textContent = t('review.nothing'); return; }
      try { await navigator.clipboard.writeText($('draft').value); $('info').textContent = t('review.copied'); }
      catch { $('draft').select(); $('info').textContent = t('review.copyFail'); }
    };
    show();
  }
  window.StayMatchReview = { classify, clean, draft };
  load();
})();
