// StayMatch – Gruppen-Abstimmung zu EINER Unterkunft, ohne Server. Der Link aus dem Plugin trägt alles hinter „#a=“:
// { h: Airbnb-Host, i: Unterkunfts-ID, t: Titel, v: { Name: 1 | -1 } }. Der Teil hinter # geht nie an einen Server.
// Jede Person stimmt ab und schickt den neuen Link zurück; der Browser merkt sich die Stimmen und führt Antworten zusammen.
(() => {
  const HOST = /^www\.airbnb\.[a-z]{2,3}(\.[a-z]{2})?$/;
  const MAX_VOTERS = 30, STORE = 'sm_abstimmung';
  const cleanName = s => String(s ?? '').replace(/\s+/g, ' ').trim().slice(0, 30);
  const cleanVotes = v => new Map(Object.entries(v && typeof v === 'object' && !Array.isArray(v) ? v : {})
    .map(([n, x]) => [cleanName(n), x]).filter(([n, x]) => n && (x === 1 || x === -1)).slice(0, MAX_VOTERS));
  function decode(hash) {
    if (!hash.startsWith('#a=') || hash.length > 6000) return null;
    let j;
    try { j = JSON.parse(decodeURIComponent(hash.slice(3))); } catch { return null; }
    if (!j || !HOST.test(j.h) || !/^\d{1,20}$/.test(j.i)) return null;
    return { h: j.h, i: j.i, t: String(j.t || '').slice(0, 120), v: cleanVotes(j.v) };
  }

  const en = !/^de\b/i.test(navigator.language || 'de');
  const EN = { head: 'Vote on a place', none: 'This link is incomplete. Ask for it again.', open: 'View on Airbnb', name: 'Your name', yes: '👍 Yes', no: '👎 No', result: 'Votes', copy: 'Copy link with all votes',
    hint: 'Send the link back to the group chat. Votes are only in the link (after #) and in this browser, there is no server.' };
  const $ = id => document.getElementById(id);
  const say = (de, e) => (en ? e : de);
  if (en) {
    document.documentElement.lang = 'en';
    document.title = 'Vote on a place · StayMatch';
    for (const e of document.querySelectorAll('[data-t]')) e.textContent = EN[e.dataset.t];
  }

  const read = () => { try { return JSON.parse(localStorage.getItem(STORE)) || {}; } catch { return {}; } };
  const write = o => { try { localStorage.setItem(STORE, JSON.stringify(o)); } catch {} };
  let cur = null;
  const key = () => `${cur.h}/${cur.i}`;
  const link = () => `${location.origin}${location.pathname}#a=${encodeURIComponent(JSON.stringify({ h: cur.h, i: cur.i, t: cur.t, v: Object.fromEntries(cur.v) }))}`;

  function render() {
    const me = cleanName($('name').value), mine = cur.v.get(me);
    $('yes').setAttribute('aria-pressed', String(mine === 1));
    $('no').setAttribute('aria-pressed', String(mine === -1));
    const up = [...cur.v.values()].filter(x => x === 1).length, down = cur.v.size - up;
    $('tally').textContent = cur.v.size ? `👍 ${up} · 👎 ${down}` : say('Noch keine Stimme.', 'No votes yet.');
    $('votes').replaceChildren(...[...cur.v].map(([n, x]) => { const li = document.createElement('li'); li.textContent = `${x === 1 ? '👍' : '👎'} ${n}`; return li; }));
    $('copy').disabled = !cur.v.size;
  }
  function load() {
    cur = decode(location.hash);
    $('none').hidden = !!cur;
    $('box').hidden = !cur;
    if (!cur) return;
    const all = read(), me = cleanName(all.me), before = cleanVotes(all[key()]);
    // Antworten zusammenführen: die Stimmen aus dem Link gelten, nur die eigene bleibt die aus diesem Browser
    cur.v = new Map([...before, ...cur.v, ...(before.has(me) ? [[me, before.get(me)]] : [])].slice(-MAX_VOTERS));
    write({ ...all, [key()]: Object.fromEntries(cur.v) });
    $('title').textContent = cur.t || say('Unterkunft', 'Place');
    $('open').href = `https://${cur.h}/rooms/${cur.i}`;
    $('name').value = me;
    $('info').textContent = '';
    $('link').hidden = true;
    render();
  }
  function vote(value) {
    const me = cleanName($('name').value);
    if (!me) { $('info').textContent = say('Bitte zuerst deinen Namen eintragen.', 'Please enter your name first.'); $('name').focus(); return; }
    cur.v.set(me, value);
    write({ ...read(), me, [key()]: Object.fromEntries(cur.v) });
    history.replaceState(null, '', link()); // Adresse in der Leiste trägt die Stimme schon
    $('info').textContent = say('Stimme gezählt. Kopiere jetzt den Link und schick ihn zurück.', 'Vote counted. Now copy the link and send it back.');
    $('copied').textContent = '';
    render();
  }
  $('yes').onclick = () => vote(1);
  $('no').onclick = () => vote(-1);
  $('name').oninput = () => render();
  $('copy').onclick = async () => {
    try { await navigator.clipboard.writeText(link()); $('copied').textContent = say('Kopiert', 'Copied'); }
    catch { $('link').value = link(); $('link').hidden = false; $('link').select(); $('copied').textContent = say('Bitte von Hand kopieren.', 'Please copy it by hand.'); }
  };
  addEventListener('hashchange', load);
  load();
})();
