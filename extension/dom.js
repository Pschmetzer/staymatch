// StayMatch – DOM-Helfer für Panel (content-*.js) und Popup. Klassisches Skript: setzt globalThis.StayMatchDom.
(function (root) {
  const URL_ATTRS = new Set(['href', 'src', 'action', 'formaction', 'xlink:href', 'srcset', 'poster', 'data']);
  const SAFE_URL = /^(https?:\/\/|blob:|#|\/(?!\/))/i;
  // Element bauen: h('a', { href, class, onclick }, …Kinder). null/false bei Attributen und Kindern heißt „weglassen“.
  function h(tag, attrs = {}, ...kids) {
    const e = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs)) {
      if (v == null || v === false) continue; // sonst würde disabled="null" gelten
      if (k === 'style') e.style.cssText = v;
      else if (k.startsWith('on')) { if (typeof v === 'function') e[k] = v; } // nie Text als Handler
      else if (URL_ATTRS.has(k.toLowerCase()) && !SAFE_URL.test(String(v))) continue; // kein javascript:/data: aus Seitendaten
      else e.setAttribute(k, v);
    }
    for (const k of kids.flat(Infinity)) if (k != null && k !== false) e.append(k instanceof Node ? k : String(k));
    if (tag === 'a' && attrs.target === '_blank') e.addEventListener('click', () => { e.target = (root.StayMatchDom.linkTarget || (() => '_blank'))(e.href); });
    return e;
  }
  root.StayMatchDom = { h, linkTarget: null };
})(typeof window !== 'undefined' ? window : globalThis);
