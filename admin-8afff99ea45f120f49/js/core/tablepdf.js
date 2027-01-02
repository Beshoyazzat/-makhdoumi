// Renders a report table to A4 pages (canvas, right-to-left, wrapped Arabic text) and packs them into a PDF.
import { imagesToPdf } from './pdf.js';
const F = 'Cairo, Tahoma, Arial, sans-serif';
function wrap(c, text, maxW) {
  const words = String(text == null ? '' : text).split(/\s+/), lines = []; let cur = '';
  const pieces = [];
  for (const w of words) { if (c.measureText(w).width <= maxW) { pieces.push(w); continue; } let part = ''; for (const ch of w) { if (part && c.measureText(part + ch).width > maxW) { pieces.push(part); part = ''; } part += ch; } if (part) pieces.push(part); }
  for (const w of pieces) { const t = cur ? cur + ' ' + w : w; if (c.measureText(t).width <= maxW || !cur) cur = t; else { lines.push(cur); cur = w; } }
  if (cur || !lines.length) lines.push(cur);
  return lines;
}
export async function reportPdf({ title, lines = [], head, rows, foot = '' }) {
  try { await Promise.all([document.fonts.load('700 30px Cairo'), document.fonts.load('400 30px Cairo')]); } catch {}
  const land = head.length > 6, PW = land ? 1754 : 1240, PH = land ? 1240 : 1754, M = 70, TW = PW - M * 2;
  const cols = ['#', ...head], c0 = document.createElement('canvas').getContext('2d'); c0.font = `400 24px ${F}`;
  // column widths: proportional to content (bounded), '#' narrow
  const ww = t => Math.max(0, ...String(t == null ? '' : t).split(/\s+/).map(x => c0.measureText(x).width));
  const want = cols.map((h, i) => { if (i === 0) return 50; const vals = [h, ...rows.slice(0, 200).map(r => r[i - 1])]; const full = Math.max(...vals.map(v => c0.measureText(String(v == null ? '' : v)).width)), word = Math.max(...vals.map(ww)); return [Math.min(360, Math.max(word + 30, Math.min(full + 30, 300), 90)), Math.min(360, Math.max(word + 30, 70))]; });
  const mins = want.map(x => x[1] || 50); want.forEach((x, i) => want[i] = Array.isArray(x) ? x[0] : x);
  let over = want.reduce((a, b) => a + b, 0) - TW; const room = want.map((x, i) => Math.max(0, x - mins[i])), roomSum = room.reduce((a, b) => a + b, 0);
  if (over > 0 && roomSum > 0) want.forEach((x, i) => want[i] = x - Math.min(over, roomSum) * room[i] / roomSum);
  const sum = want.reduce((a, b) => a + b, 0), w = want.map(x => x / sum * TW);
  const pages = []; let cv, c, y, pageNo = 0;
  const newPage = first => {
    cv = document.createElement('canvas'); cv.width = PW; cv.height = PH; c = cv.getContext('2d'); c.fillStyle = '#fff'; c.fillRect(0, 0, PW, PH); c.direction = 'rtl'; c.textBaseline = 'alphabetic'; pageNo++;
    c.fillStyle = '#0f2347'; c.fillRect(0, 0, PW, 16); c.fillStyle = '#d9b45f'; c.fillRect(0, 16, PW, 4);
    y = 90;
    if (first) { c.fillStyle = '#000'; c.textAlign = 'right'; c.font = `700 40px ${F}`; { const tl = wrap(c, title, TW); tl.forEach((t, k) => { if (k) y += 48; c.fillText(t, PW - M, y); }); } y += 14; c.font = `400 25px ${F}`; c.fillStyle = '#333'; for (const l of lines) for (const t of wrap(c, l, TW)) { y += 38; c.fillText(t, PW - M, y); } y += 26; }
    header(); pages.push(cv);
  };
  const header = () => { let x = PW - M; c.fillStyle = '#0f2347'; c.fillRect(M, y, TW, 52); c.fillStyle = '#fff'; c.font = `700 24px ${F}`; c.textAlign = 'center';
    cols.forEach((h, i) => { c.fillText(h, x - w[i] / 2, y + 35); x -= w[i]; }); y += 52; };
  newPage(true);
  rows.forEach((r, ri) => {
    c.font = `400 23px ${F}`; const cells = ['' + (ri + 1), ...r.map(v => v == null ? '' : String(v))];
    const wr = cells.map((t, i) => wrap(c, t, w[i] - 18)), n = Math.max(...wr.map(a => a.length)), h = n * 34 + 16;
    if (y + h > PH - 110) newPage(false);
    if (ri % 2) { c.fillStyle = '#f2f5fb'; c.fillRect(M, y, TW, h); }
    c.strokeStyle = '#ccd3e0'; c.lineWidth = 1; c.strokeRect(M, y, TW, h);
    let x = PW - M; c.fillStyle = '#000'; c.font = `400 23px ${F}`;
    wr.forEach((ls, i) => { c.textAlign = i === 0 ? 'center' : 'right'; ls.forEach((t, k) => c.fillText(t, i === 0 ? x - w[i] / 2 : x - 10, y + 34 + k * 34 - 6)); x -= w[i]; c.beginPath(); c.moveTo(x, y); c.lineTo(x, y + h); c.stroke(); });
    y += h;
  });
  if (foot) { if (y + 60 > PH - 110) newPage(false); y += 36; c.fillStyle = '#000'; c.textAlign = 'right'; c.font = `700 24px ${F}`; for (const t of wrap(c, foot, TW)) { if (y + 40 > PH - 110) { newPage(false); y += 36; c.fillStyle = '#000'; c.textAlign = 'right'; c.font = `700 24px ${F}`; } c.fillText(t, PW - M, y); y += 36; } }
  pages.forEach((p, i) => { const q = p.getContext('2d'); q.direction = 'rtl'; q.fillStyle = '#555'; q.font = `400 21px ${F}`; q.textAlign = 'right'; q.fillText('بواسطة مخدومي • mokhdomi.com', PW - M, PH - 40); q.textAlign = 'left'; q.fillText(`صفحة ${i + 1} من ${pages.length}`, M, PH - 40); });
  return imagesToPdf(pages.map(p => ({ canvas: p, wMm: land ? 297 : 210, hMm: land ? 210 : 297 })), 0.9);
}
