// Code 128 (set C for even digit strings, set B otherwise) rendered as inline SVG.
const P = '212222 222122 222221 121223 121322 131222 122213 122312 132212 221213 221312 231212 112232 122132 122231 113222 123122 123221 223211 221132 221231 213212 223112 312131 311222 321122 321221 312212 322112 322211 212123 212321 232121 111323 131123 131321 112313 132113 132311 211313 231113 231311 112133 112331 132131 113123 113321 133121 313121 211331 231131 213113 213311 213131 311123 311321 331121 312113 312311 332111 314111 221411 431111 111224 111422 121124 121421 141122 141221 112214 112412 122114 122411 142112 142211 241211 221114 413111 241112 134111 111242 121142 121241 114212 124112 124211 411212 421112 421211 212141 214121 412121 111143 111341 131141 114113 114311 411113 411311 113141 114131 311141 411131 211412 211214 211232'.split(' ');
const STOP = '2331112';
export const patterns = P;
export function encode(text) {
  const s = String(text); let vals;
  if (/^\d+$/.test(s) && s.length % 2 === 0) { vals = [105]; for (let i = 0; i < s.length; i += 2) vals.push(+s.slice(i, i + 2)); }
  else { vals = [104]; for (const ch of s) { const c = ch.charCodeAt(0) - 32; if (c < 0 || c > 94) throw new Error('unsupported char'); vals.push(c); } }
  const sum = vals.reduce((a, v, i) => a + (i ? v * i : v), 0);
  vals.push(sum % 103);
  return vals.map(v => P[v]).join('') + STOP;
}
export function barcodeSvg(text, h = 64, unit = 2) {
  const mods = encode(text); let x = 10 * unit, bars = '', bar = true;
  for (const w of mods) { const n = +w * unit; if (bar) bars += `<rect x="${x}" y="0" width="${n}" height="${h}"/>`; x += n; bar = !bar; }
  const W = x + 10 * unit;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${h}" width="100%" height="${h}" preserveAspectRatio="none" role="img" aria-label="باركود ${text}" fill="#000">${bars}</svg>`;
}
