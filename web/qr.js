// QR-Code (ISO 18004): Byte-Modus, Fehlerkorrektur L, Version 1–40. Ohne Fremdbibliothek, nichts verlässt den Browser.
// StayMatchQR(text) → { size, version, dark(x, y) } oder null, wenn der Text nicht hineinpasst.
(function (root) {
  // je Version (Index 1–40), Stufe L: Korrektur-Wörter je Block und Zahl der Blöcke
  const ECC = [0, 7, 10, 15, 20, 26, 18, 20, 24, 30, 18, 20, 24, 26, 30, 22, 24, 28, 30, 28, 28, 28, 28, 30, 30, 26, 28, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30];
  const BLOCKS = [0, 1, 1, 1, 1, 1, 2, 2, 2, 2, 4, 4, 4, 4, 4, 6, 6, 6, 6, 7, 8, 8, 9, 9, 10, 12, 12, 12, 13, 14, 15, 16, 17, 18, 19, 19, 20, 21, 22, 24, 25];
  // Zahl der Daten- und Korrektur-Wörter einer Version
  const rawWords = v => { let r = (16 * v + 128) * v + 64; if (v >= 2) { const a = Math.floor(v / 7) + 2; r -= (25 * a - 10) * a - 55; if (v >= 7) r -= 36; } return r >> 3; };
  const dataWords = v => rawWords(v) - ECC[v] * BLOCKS[v];
  // Reed-Solomon über GF(256) mit Polynom 0x11D
  const mul = (x, y) => { let z = 0; for (let i = 7; i >= 0; i--) { z = (z << 1) ^ ((z >>> 7) * 0x11d); z ^= ((y >>> i) & 1) * x; } return z; };
  function divisor(n) {
    const out = Array(n).fill(0); out[n - 1] = 1;
    for (let i = 0, a = 1; i < n; i++, a = mul(a, 2)) for (let j = 0; j < n; j++) out[j] = mul(out[j], a) ^ (j + 1 < n ? out[j + 1] : 0);
    return out;
  }
  function remainder(data, div) {
    const out = div.map(() => 0);
    for (const b of data) { const f = b ^ out.shift(); out.push(0); div.forEach((c, i) => { out[i] ^= mul(c, f); }); }
    return out;
  }
  // Daten in Blöcke teilen, je Block Korrektur anhängen, verschachteln
  function interleave(data, v) {
    const n = BLOCKS[v], ecc = ECC[v], total = rawWords(v), short = n - total % n, len = Math.floor(total / n) - ecc, div = divisor(ecc), blocks = [];
    for (let i = 0, at = 0; i < n; i++) { const d = data.slice(at, at += len + (i < short ? 0 : 1)); blocks.push({ d, e: remainder(d, div) }); }
    const out = [];
    for (let i = 0; i <= len; i++) for (const b of blocks) if (i < b.d.length) out.push(b.d[i]);
    for (let i = 0; i < ecc; i++) for (const b of blocks) out.push(b.e[i]);
    return out;
  }
  const MASKS = [(x, y) => (x + y) % 2, (x, y) => y % 2, x => x % 3, (x, y) => (x + y) % 3, (x, y) => (Math.floor(x / 3) + Math.floor(y / 2)) % 2,
    (x, y) => x * y % 2 + x * y % 3, (x, y) => (x * y % 2 + x * y % 3) % 2, (x, y) => ((x + y) % 2 + x * y % 3) % 2];
  // Strafpunkte: lange Läufe, 2×2-Flächen, Muster wie die Suchmarken, Ungleichgewicht
  function penalty(m) {
    const n = m.length; let p = 0, dark = 0;
    for (const vertical of [false, true]) for (let i = 0; i < n; i++) {
      let line = '';
      for (let j = 0; j < n; j++) line += (vertical ? m[j][i] : m[i][j]) ? '1' : '0';
      for (const run of line.match(/0{5,}|1{5,}/g) || []) p += run.length - 2;
      p += 40 * (('0000' + line + '0000').match(/(?=00001011101|10111010000)/g) || []).length;
    }
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      if (m[y][x]) dark++;
      if (x && y && m[y][x] === m[y][x - 1] && m[y][x] === m[y - 1][x] && m[y][x] === m[y - 1][x - 1]) p += 3;
    }
    return p + 10 * Math.floor(Math.abs(dark * 20 - n * n * 10) / (n * n));
  }
  function encode(text) {
    const bytes = new TextEncoder().encode(String(text));
    let v = 1;
    while (v <= 40 && 4 + (v < 10 ? 8 : 16) + 8 * bytes.length > 8 * dataWords(v)) v++;
    if (v > 40) return null;
    const bits = [], put = (val, len) => { for (let i = len - 1; i >= 0; i--) bits.push((val >>> i) & 1); };
    put(4, 4); put(bytes.length, v < 10 ? 8 : 16); for (const b of bytes) put(b, 8);
    put(0, Math.min(4, 8 * dataWords(v) - bits.length)); put(0, (8 - bits.length % 8) % 8);
    const data = [];
    for (let i = 0; i < bits.length; i += 8) data.push(parseInt(bits.slice(i, i + 8).join(''), 2));
    for (let pad = 0xec; data.length < dataWords(v); pad ^= 0xec ^ 0x11) data.push(pad);
    const size = v * 4 + 17, grid = () => Array.from({ length: size }, () => Array(size).fill(false));
    const m = grid(), fixed = grid();
    const set = (x, y, d) => { m[y][x] = !!d; fixed[y][x] = true; };
    for (let i = 0; i < size; i++) { set(6, i, i % 2 === 0); set(i, 6, i % 2 === 0); } // Taktlinien
    for (const [cx, cy] of [[3, 3], [size - 4, 3], [3, size - 4]]) for (let dy = -4; dy <= 4; dy++) for (let dx = -4; dx <= 4; dx++) { // Suchmarken mit Rand
      const d = Math.max(Math.abs(dx), Math.abs(dy)), x = cx + dx, y = cy + dy;
      if (x >= 0 && x < size && y >= 0 && y < size) set(x, y, d !== 2 && d !== 4);
    }
    if (v > 1) { // Ausrichtungsmuster
      const num = Math.floor(v / 7) + 2, step = v === 32 ? 26 : Math.ceil((v * 4 + 4) / (num * 2 - 2)) * 2, pos = [6];
      for (let p = size - 7; pos.length < num; p -= step) pos.splice(1, 0, p);
      pos.forEach((cy, i) => pos.forEach((cx, j) => {
        if ((!i && !j) || (!i && j === num - 1) || (i === num - 1 && !j)) return; // dort liegen die Suchmarken
        for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) set(cx + dx, cy + dy, Math.max(Math.abs(dx), Math.abs(dy)) !== 1);
      }));
    }
    const format = mask => { // Stufe L (Kennung 1) und Maske, BCH-gesichert, zweimal
      const d = 8 | mask; let r = d; for (let i = 0; i < 10; i++) r = (r << 1) ^ ((r >>> 9) * 0x537);
      const f = ((d << 10) | r) ^ 0x5412, bit = i => (f >>> i) & 1;
      for (let i = 0; i <= 5; i++) set(8, i, bit(i));
      set(8, 7, bit(6)); set(8, 8, bit(7)); set(7, 8, bit(8));
      for (let i = 9; i < 15; i++) set(14 - i, 8, bit(i));
      for (let i = 0; i < 8; i++) set(size - 1 - i, 8, bit(i));
      for (let i = 8; i < 15; i++) set(8, size - 15 + i, bit(i));
      set(8, size - 8, 1);
    };
    format(0); // Felder belegen, bevor die Daten kommen
    if (v >= 7) {
      let r = v; for (let i = 0; i < 12; i++) r = (r << 1) ^ ((r >>> 11) * 0x1f25);
      const f = (v << 12) | r;
      for (let i = 0; i < 18; i++) { const a = size - 11 + i % 3, b = Math.floor(i / 3), d = (f >>> i) & 1; set(a, b, d); set(b, a, d); }
    }
    const words = interleave(data, v); // Zickzack von rechts unten, Spalte 6 wird übersprungen
    for (let right = size - 1, i = 0; right >= 1; right -= 2) {
      if (right === 6) right = 5;
      for (let k = 0; k < size; k++) for (let j = 0; j < 2; j++) {
        const x = right - j, y = (right + 1) & 2 ? k : size - 1 - k;
        if (!fixed[y][x] && i < words.length * 8) { m[y][x] = !!((words[i >>> 3] >>> (7 - (i & 7))) & 1); i++; }
      }
    }
    const flip = mask => { for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) if (!fixed[y][x] && MASKS[mask](x, y) === 0) m[y][x] = !m[y][x]; };
    let best = 0, low = Infinity;
    for (let k = 0; k < 8; k++) { flip(k); format(k); const p = penalty(m); if (p < low) { low = p; best = k; } flip(k); }
    flip(best); format(best);
    return { size, version: v, dark: (x, y) => m[y][x] };
  }
  root.StayMatchQR = encode;
  if (typeof module !== 'undefined' && module.exports) module.exports = encode;
})(typeof window !== 'undefined' ? window : globalThis);
