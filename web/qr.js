// QR-код адреса: байтовый режим, версии 1–5, коррекция L. Этого хватает на ссылку до 106 символов.
"use strict";

function qrMatrix(text) {
  const data = new TextEncoder().encode(text), caps = [19, 34, 55, 80, 108], eccs = [7, 10, 15, 20, 26];
  const v = caps.findIndex(c => data.length + 2 <= c) + 1;
  if (!v) return null;
  const cap = caps[v - 1], ecc = eccs[v - 1], n = 17 + 4 * v;
  const bits = [];
  const put = (x, k) => { for (let i = k - 1; i >= 0; i--) bits.push(x >> i & 1); };
  put(4, 4); put(data.length, 8); data.forEach(b => put(b, 8)); put(0, Math.min(4, cap * 8 - bits.length));
  while (bits.length % 8) bits.push(0);
  const words = [];
  for (let i = 0; i < bits.length; i += 8) words.push(parseInt(bits.slice(i, i + 8).join(""), 2));
  for (let i = 0; words.length < cap; i++) words.push(i % 2 ? 17 : 236);

  const exp = [], log = [];
  for (let i = 0, x = 1; i < 255; i++) { exp[i] = x; log[x] = i; x = x << 1 ^ (x > 127 ? 285 : 0); }
  const mul = (a, b) => a && b ? exp[(log[a] + log[b]) % 255] : 0;
  let gen = [1];
  for (let i = 0; i < ecc; i++) gen = [...gen, 0].map((c, j) => c ^ (j ? mul(gen[j - 1], exp[i]) : 0));
  const rem = [...words, ...Array(ecc).fill(0)];
  for (let i = 0; i < words.length; i++) { const f = rem[i]; gen.forEach((c, j) => { rem[i + j] ^= mul(c, f); }); }
  const all = [...words, ...rem.slice(words.length)];

  const m = Array.from({ length: n }, () => Array(n).fill(null));
  const finder = (r, c) => { for (let i = -1; i < 8; i++) for (let j = -1; j < 8; j++) if (m[r + i]?.[c + j] !== undefined) {
    const d = Math.max(Math.abs(i - 3), Math.abs(j - 3)); m[r + i][c + j] = d !== 2 && d < 4 ? 1 : 0; } };
  finder(0, 0); finder(0, n - 7); finder(n - 7, 0);
  if (v > 1) { const p = n - 7; for (let i = -2; i < 3; i++) for (let j = -2; j < 3; j++) m[p + i][p + j] = Math.max(Math.abs(i), Math.abs(j)) !== 1 ? 1 : 0; }
  for (let i = 8; i < n - 8; i++) m[6][i] = m[i][6] = 1 - i % 2;
  let fmt = 1 << 3 | 0, f = fmt << 10;
  for (let i = 14; i >= 10; i--) if (f >> i & 1) f ^= 0x537 << i - 10;
  fmt = (fmt << 10 | f) ^ 0x5412;
  for (let i = 0; i < 15; i++) {
    const b = fmt >> i & 1;
    m[i < 6 ? i : i < 8 ? i + 1 : n - 15 + i][8] = b;
    m[8][i < 8 ? n - 1 - i : i === 8 ? 7 : 14 - i] = b;
  }
  m[n - 8][8] = 1;
  let k = 0;
  for (let c = n - 1, up = true; c > 0; c -= 2, up = !up) {
    if (c === 6) c--;
    for (let i = 0; i < n; i++) for (const x of [c, c - 1]) {
      const y = up ? n - 1 - i : i;
      if (m[y][x] !== null) continue;
      const bit = k < all.length * 8 ? all[k >> 3] >> 7 - (k & 7) & 1 : 0; k++;
      m[y][x] = bit ^ ((y + x) % 2 === 0 ? 1 : 0);
    }
  }
  return m;
}

function qrCanvas(text, px = 8) {
  const m = qrMatrix(text), c = document.createElement("canvas");
  if (!m) return c;
  const n = m.length + 8; c.width = c.height = n * px;
  const g = c.getContext("2d"); g.fillStyle = "#fff"; g.fillRect(0, 0, c.width, c.height); g.fillStyle = "#000";
  m.forEach((row, y) => row.forEach((b, x) => { if (b) g.fillRect((x + 4) * px, (y + 4) * px, px, px); }));
  return c;
}
