// StayMatch – Abstimmen ohne Server (Daumen, Rangliste, Punkte). Reine Funktionen (StayMatchBallot, auch in Node testbar).
// Alles steht im Teil des Links hinter „#“: { m: Methode, c: Stadt, v: { Name: { Schlüssel: Zahl } } }. Nie dem Link trauen.
(function (root) {
  const METHODS = ['thumbs', 'rank', 'points'];
  const MAX_VOTERS = 30, MAX_KEYS = 20, BUDGET = 10, PLACES = 3, MAX_TOKEN = 12000;
  const enc = o => btoa(String.fromCharCode(...new TextEncoder().encode(JSON.stringify(o)))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  function dec(tok, max = MAX_TOKEN) {
    if (typeof tok !== 'string' || !tok || tok.length > max || !/^[A-Za-z0-9_-]+$/.test(tok)) return null;
    try {
      const o = JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(tok.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0))));
      return o && typeof o === 'object' && !Array.isArray(o) ? o : null;
    } catch { return null; }
  }
  const cleanName = s => (typeof s === 'string' ? s.replace(/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/g, '').replace(/\s+/g, ' ').trim().slice(0, 40) : '');
  // { Name: Wert } mit sauberen Namen; Object.fromEntries hält auch „__proto__“ als eigenen Eintrag
  const byName = (o, f) => Object.fromEntries(Object.entries(o && typeof o === 'object' && !Array.isArray(o) ? o : {})
    .slice(0, MAX_VOTERS).map(([n, x]) => [cleanName(n), f(x)]).filter(([n, x]) => n && x));

  // Eine Stimme: Daumen ±1, Rangliste Platz 1..3 (jeder Platz einmal), Punkte 1..10 (zusammen höchstens 10)
  function cleanVote(m, raw) {
    const out = [], used = new Set();
    let left = BUDGET;
    for (const [k, v] of Object.entries(raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {}).slice(0, MAX_KEYS)) {
      if (!k || k.length > 120 || !Number.isInteger(v)) continue;
      if (m === 'thumbs') { if (v === 1 || v === -1) out.push([k, v]); }
      else if (m === 'rank') { if (v >= 1 && v <= PLACES && !used.has(v)) { used.add(v); out.push([k, v]); } }
      else if (m === 'points' && v >= 1 && left > 0) { const p = Math.min(v, left); left -= p; out.push([k, p]); }
    }
    return out.length ? Object.fromEntries(out) : null;
  }
  const cleanVoters = (m, v) => byName(v, x => cleanVote(m, x));
  // Setzt einen Wert in einer Stimme (0 = zurücknehmen). Rangliste: der Platz wandert zur neuen Wahl. Punkte: nur, was noch übrig ist.
  function setValue(m, vote, key, value) {
    const next = Object.assign(Object.create(null), vote);
    delete next[key];
    let v = Math.trunc(+value) || 0;
    if (m === 'rank') for (const k of Object.keys(next)) if (next[k] === v) delete next[k];
    if (m === 'points') v = Math.min(v, BUDGET - Object.values(next).reduce((a, b) => a + b, 0));
    if (v) next[key] = v;
    return cleanVote(m, next) || {};
  }
  const worth = (m, v) => (m === 'rank' ? PLACES + 1 - v : v);
  // Ergebnis: [{ key, score, names }], beste zuerst; bei Gleichstand mehr Stimmen, dann der Schlüssel
  function tally(m, voters) {
    const map = new Map();
    for (const [n, vote] of Object.entries(cleanVoters(m, voters))) for (const [k, v] of Object.entries(vote)) {
      const e = map.get(k) || map.set(k, { key: k, score: 0, names: [] }).get(k);
      e.score += worth(m, v); e.names.push(n);
    }
    return [...map.values()].sort((a, b) => b.score - a.score || b.names.length - a.names.length || a.key.localeCompare(b.key));
  }
  // Antworten zusammenführen: fremde Stimmen aus dem Link ersetzen den alten Stand, die eigene bleibt die aus diesem Browser
  function merge(local, incoming, me) {
    const out = new Map([...Object.entries(local || {}), ...Object.entries(incoming || {})]);
    if (me && local && Object.hasOwn(local, me)) out.set(me, local[me]);
    return Object.fromEntries([...out].slice(-MAX_VOTERS));
  }

  root.StayMatchBallot = { METHODS, BUDGET, PLACES, MAX_VOTERS, encode: enc, decode: dec, cleanName, byName, cleanVote, cleanVoters, setValue, tally, merge };
  if (typeof module !== 'undefined' && module.exports) module.exports = root.StayMatchBallot;
})(typeof window !== 'undefined' ? window : globalThis);
