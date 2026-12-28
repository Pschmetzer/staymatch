// Ersatz für die chrome-Schnittstellen der Erweiterung im Userscript (R7-706): Speicher des Userscript-Managers (GM_*),
// den die Airbnb-Seite nicht lesen kann. Keine Abfragen ins Netz. Ohne GM_* bleibt alles nur im Arbeitsspeicher.
const chrome = (function () {
  const hasGM = typeof GM_getValue === 'function' && typeof GM_setValue === 'function' && typeof GM_listValues === 'function' && typeof GM_deleteValue === 'function';
  const memory = new Map();
  const keys = () => (hasGM ? GM_listValues() : [...memory.keys()]);
  const read = k => { const v = hasGM ? GM_getValue(k) : memory.get(k); return v === undefined ? undefined : JSON.parse(v); };
  const write = (k, v) => (hasGM ? GM_setValue(k, JSON.stringify(v)) : memory.set(k, JSON.stringify(v)));
  const drop = k => (hasGM ? GM_deleteValue(k) : memory.delete(k));
  const listeners = [];
  const emit = changes => { if (Object.keys(changes).length) for (const f of listeners) f(changes, 'local'); };
  const local = {
    async get(q) {
      const defaults = q && typeof q === 'object' && !Array.isArray(q) ? q : null;
      const wanted = q == null ? keys() : defaults ? Object.keys(defaults) : [].concat(q);
      const out = {};
      for (const k of wanted) { const v = read(k); if (v !== undefined) out[k] = v; else if (defaults) out[k] = defaults[k]; }
      return out;
    },
    async set(o) {
      const changes = {};
      for (const [k, v] of Object.entries(o)) { if (v === undefined) continue; changes[k] = { oldValue: read(k), newValue: v }; write(k, v); }
      emit(changes);
    },
    async remove(list) {
      const changes = {};
      for (const k of [].concat(list)) { const old = read(k); if (old !== undefined) { changes[k] = { oldValue: old }; drop(k); } }
      emit(changes);
    },
  };
  // Drucken braucht eine Erweiterungsseite: sendMessage schlägt fehl, das Panel sagt „Drucken nicht möglich“
  return { storage: { local, onChanged: { addListener: f => listeners.push(f) } }, runtime: { id: 'staymatch-userscript', sendMessage: async () => { throw new Error('nicht im Userscript'); } } };
})();
