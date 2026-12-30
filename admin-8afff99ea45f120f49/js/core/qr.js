// Compact QR Code generator (byte mode, error-correction level M, versions 1-10). Pure JS, no dependencies.
const ECC = [0, 10, 16, 26, 18, 24, 16, 18, 22, 22, 26], BLK = [0, 1, 1, 1, 2, 2, 4, 4, 4, 5, 5];
const FMT_M = 0; // format bits for level M = 00
const EXP = new Uint8Array(512), LOG = new Uint8Array(256);
(() => { let x = 1; for (let i = 0; i < 255; i++) { EXP[i] = x; LOG[x] = i; x <<= 1; if (x & 256) x ^= 0x11d; } for (let i = 255; i < 512; i++) EXP[i] = EXP[i - 255]; })();
const mul = (a, b) => (a && b ? EXP[LOG[a] + LOG[b]] : 0);
function rsGen(d) { let r = [1]; for (let i = 0; i < d; i++) { const n = new Array(r.length + 1).fill(0); for (let j = 0; j < r.length; j++) { n[j] ^= r[j]; n[j + 1] ^= mul(r[j], EXP[i]); } r = n; } return r; }
function rsRem(data, d) { const g = rsGen(d), res = new Array(d).fill(0); for (const b of data) { const f = b ^ res.shift(); res.push(0); if (f) for (let i = 0; i < d; i++) res[i] ^= mul(g[i + 1], f); } return res; }
const rawModules = v => { let r = (16 * v + 128) * v + 64; if (v >= 2) { const n = Math.floor(v / 7) + 2; r -= (25 * n - 10) * n - 55; if (v >= 7) r -= 36; } return r; };
const dataCap = v => Math.floor(rawModules(v) / 8) - ECC[v] * BLK[v];
export function qrMatrix(text) {
  const bytes = [...new TextEncoder().encode(String(text))];
  let ver = 1; while (ver <= 10 && bytes.length + (ver < 10 ? 2 : 3) > dataCap(ver)) ver++;
  if (ver > 10) throw new Error('النص أطول من اللازم للـ QR');
  const bits = []; const put = (val, n) => { for (let i = n - 1; i >= 0; i--) bits.push((val >>> i) & 1); };
  put(4, 4); put(bytes.length, ver < 10 ? 8 : 16); bytes.forEach(b => put(b, 8));
  const cap = dataCap(ver) * 8; put(0, Math.min(4, cap - bits.length)); while (bits.length % 8) bits.push(0);
  const cw = []; for (let i = 0; i < bits.length; i += 8) cw.push(parseInt(bits.slice(i, i + 8).join(''), 2));
  for (let p = 0xec; cw.length < dataCap(ver); p ^= 0xec ^ 0x11) cw.push(p);
  // blocks
  const nb = BLK[ver], ecl = ECC[ver], raw = Math.floor(rawModules(ver) / 8), shortN = nb - raw % nb, shortLen = Math.floor(raw / nb);
  const blocks = []; let k = 0;
  for (let i = 0; i < nb; i++) { const len = shortLen - ecl + (i < shortN ? 0 : 1); const d = cw.slice(k, k + len); k += len; blocks.push({ d, e: rsRem(d, ecl) }); }
  const out = [];
  for (let i = 0; i < blocks[nb - 1].d.length; i++) blocks.forEach((b, j) => { if (i < b.d.length) out.push(b.d[i]); });
  for (let i = 0; i < ecl; i++) blocks.forEach(b => out.push(b.e[i]));
  // matrix
  const n = ver * 4 + 17, M = Array.from({ length: n }, () => new Array(n).fill(0)), F = Array.from({ length: n }, () => new Array(n).fill(false));
  const set = (x, y, v) => { M[y][x] = v ? 1 : 0; F[y][x] = true; };
  const finder = (cx, cy) => { for (let dy = -4; dy <= 4; dy++) for (let dx = -4; dx <= 4; dx++) { const x = cx + dx, y = cy + dy; if (x < 0 || y < 0 || x >= n || y >= n) continue; const d = Math.max(Math.abs(dx), Math.abs(dy)); set(x, y, d !== 2 && d !== 4); } };
  finder(3, 3); finder(n - 4, 3); finder(3, n - 4);
  for (let i = 0; i < n; i++) { if (!F[6][i]) set(i, 6, i % 2 === 0); if (!F[i][6]) set(6, i, i % 2 === 0); }
  if (ver >= 2) { const na = Math.floor(ver / 7) + 2, step = ver === 32 ? 26 : Math.ceil((ver * 4 + 4) / (na * 2 - 2)) * 2; const pos = [6]; for (let p = n - 7; pos.length < na; p -= step) pos.splice(1, 0, p);
    pos.forEach((cy, a) => pos.forEach((cx, b) => { if ((a === 0 && b === 0) || (a === 0 && b === na - 1) || (a === na - 1 && b === 0)) return; for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) set(cx + dx, cy + dy, Math.max(Math.abs(dx), Math.abs(dy)) !== 1); })); }
  const fmtBits = mask => { const d = (FMT_M << 3) | mask; let r = d; for (let i = 0; i < 10; i++) r = (r << 1) ^ ((r >>> 9) * 0x537); return ((d << 10) | r) ^ 0x5412; };
  const drawFmt = mask => { const b = fmtBits(mask), g = i => (b >>> i) & 1;
    for (let i = 0; i <= 5; i++) set(8, i, g(i)); set(8, 7, g(6)); set(8, 8, g(7)); set(7, 8, g(8)); for (let i = 9; i < 15; i++) set(14 - i, 8, g(i));
    for (let i = 0; i < 8; i++) set(n - 1 - i, 8, g(i)); for (let i = 8; i < 15; i++) set(8, n - 15 + i, g(i)); set(8, n - 8, 1); };
  drawFmt(0);
  if (ver >= 7) { let r = ver; for (let i = 0; i < 12; i++) r = (r << 1) ^ ((r >>> 11) * 0x1f25); const b = (ver << 12) | r; for (let i = 0; i < 18; i++) { const bit = (b >>> i) & 1, a = n - 11 + i % 3, c = Math.floor(i / 3); set(a, c, bit); set(c, a, bit); } }
  const dbits = []; out.forEach(b => put2(b)); function put2(b) { for (let i = 7; i >= 0; i--) dbits.push((b >>> i) & 1); }
  let bi = 0; const place = []; 
  for (let right = n - 1; right >= 1; right -= 2) { if (right === 6) right = 5; for (let v = 0; v < n; v++) for (let j = 0; j < 2; j++) { const x = right - j, up = ((right + 1) & 2) === 0, y = up ? n - 1 - v : v; if (!F[y][x]) { place.push([x, y, bi < dbits.length ? dbits[bi] : 0]); bi++; } } }
  const MASKS = [(x, y) => (x + y) % 2 === 0, (x, y) => y % 2 === 0, (x, y) => x % 3 === 0, (x, y) => (x + y) % 3 === 0, (x, y) => (Math.floor(x / 3) + Math.floor(y / 2)) % 2 === 0, (x, y) => x * y % 2 + x * y % 3 === 0, (x, y) => (x * y % 2 + x * y % 3) % 2 === 0, (x, y) => ((x + y) % 2 + x * y % 3) % 2 === 0];
  const penalty = G => { let p = 0; const run = line => { let c = 1; for (let i = 1; i < n; i++) { if (line[i] === line[i - 1]) { c++; if (c === 5) p += 3; else if (c > 5) p++; } else c = 1; } }; 
    for (let y = 0; y < n; y++) { run(G[y]); run(G.map(r => r[y])); }
    for (let y = 0; y < n - 1; y++) for (let x = 0; x < n - 1; x++) { const c = G[y][x]; if (c === G[y][x + 1] && c === G[y + 1][x] && c === G[y + 1][x + 1]) p += 3; }
    const pat = '10111010000', pat2 = '00001011101'; for (let y = 0; y < n; y++) { const rs = G[y].join(''), cs = G.map(r => r[y]).join(''); for (let x = 0; x <= n - 11; x++) { if (rs.substr(x, 11) === pat || rs.substr(x, 11) === pat2) p += 40; if (cs.substr(x, 11) === pat || cs.substr(x, 11) === pat2) p += 40; } }
    const dark = G.flat().reduce((a, b) => a + b, 0), tot = n * n; p += Math.floor(Math.abs(dark * 20 - tot * 10) / tot) * 10; return p; };
  let best = null, bestP = 1e9;
  for (let mk = 0; mk < 8; mk++) { const G = M.map(r => r.slice()); place.forEach(([x, y, v]) => { G[y][x] = v ^ (MASKS[mk](x, y) ? 1 : 0); }); 
    const save = M.map(r => r.slice()); // draw format into copy
    const bits2 = fmtBits(mk), g = i => (bits2 >>> i) & 1; const s = (x, y, v) => { G[y][x] = v ? 1 : 0; };
    for (let i = 0; i <= 5; i++) s(8, i, g(i)); s(8, 7, g(6)); s(8, 8, g(7)); s(7, 8, g(8)); for (let i = 9; i < 15; i++) s(14 - i, 8, g(i));
    for (let i = 0; i < 8; i++) s(n - 1 - i, 8, g(i)); for (let i = 8; i < 15; i++) s(8, n - 15 + i, g(i)); s(8, n - 8, 1);
    const p = penalty(G); if (p < bestP) { bestP = p; best = G; } }
  return best;
}
// SVG string; quiet zone of 4 modules.
export function qrSvg(text, { fg = '#000', bg = '#fff', size = '100%' } = {}) {
  const m = qrMatrix(text), n = m.length, q = 4; let d = '';
  m.forEach((row, y) => { let x = 0; while (x < n) { if (row[x]) { let e = x; while (e < n && row[e]) e++; d += `M${x + q} ${y + q}h${e - x}v1h-${e - x}z`; x = e; } else x++; } });
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${n + q * 2} ${n + q * 2}" width="${size}" height="${size}" shape-rendering="crispEdges" role="img" aria-label="QR"><rect width="100%" height="100%" fill="${bg}"/><path d="${d}" fill="${fg}"/></svg>`;
}
