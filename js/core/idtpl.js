// Member ID card engine: template-driven canvas card. Templates are edited by the developer (positions, colors, fonts).
import { qrMatrix } from './qr.js';

export const W = 1011, H = 638;
export const ELS = [['logo', 'الشعار'], ['svc', 'اسم الخدمة'], ['church', 'اسم الكنيسة'], ['photo', 'الصورة'], ['name', 'الاسم'], ['cls', 'الفصل'], ['qr', 'QR'], ['code', 'الكود']];
export const FONTS = [['Cairo', 'Cairo (عادي)'], ['Amiri', 'Amiri (نسخ كلاسيكي)'], ['Reem Kufi', 'Reem Kufi (كوفي)'], ['Lalezar', 'Lalezar (عريض)']];
export const SWATCH = ['#0f2347', '#1d4f9e', '#0b6e4f', '#7a1f3d', '#4a2c82', '#b45309', '#111827', '#ffffff', '#f6efd9', '#d9b45f', '#e11d48', '#0ea5e9'];
const EL0 = { logo: { x: .92, y: .11, s: 1 }, svc: { x: .5, y: .11, s: 1 }, church: { x: .76, y: .28, s: 1 }, photo: { x: .76, y: .6, s: 1 }, name: { x: .28, y: .35, s: 1 }, cls: { x: .28, y: .45, s: 1 }, qr: { x: .28, y: .67, s: 1 }, code: { x: .28, y: .895, s: 1 } };
const mk = (id, name, o) => ({ id, name, on: true, c1: '#0f2347', c2: '#1d4f9e', panel: '#ffffff', ink: '#0f2347', head: '#ffffff', accent: '#d9b45f', font: 'Cairo', bgImg: '', frame: 'round', els: JSON.parse(JSON.stringify(EL0)), ...o });
export const DEFAULTS = () => [
  mk('t1', 'كلاسيك أزرق', {}),
  mk('t2', 'أخضر هادئ', { c1: '#0b6e4f', c2: '#14866a', ink: '#0b3d2e', accent: '#f1d58f', font: 'Amiri' }),
  mk('t3', 'عنابي ذهبي', { c1: '#4a1230', c2: '#7a1f3d', ink: '#4a1230', accent: '#e6c36f', font: 'Reem Kufi', frame: 'circle' })
];
export const merge = t => { const d = mk(t.id, t.name, {}); const o = { ...d, ...t, els: { ...d.els } }; for (const k of Object.keys(d.els)) o.els[k] = { ...d.els[k], ...((t.els || {})[k] || {}) }; return o; };

const loadImg = src => new Promise(r => { if (!src) return r(null); const i = new Image(); i.crossOrigin = 'anonymous'; i.onload = () => r(i); i.onerror = () => r(null); i.src = src; });
function rr(c, x, y, w, h, r) { c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r); c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath(); }
function fitFont(c, text, maxW, size, weight, font, min = 20) { let s = size; do { c.font = `${weight} ${s}px "${font}", Cairo, Tahoma, sans-serif`; s -= 2; } while (c.measureText(text).width > maxW && s > min); return s; }

// geometry of each element (center x,y; half-size box) — also used by the dev editor to hit-test drags
export function boxes(t) {
  const e = t.els, b = {};
  const add = (k, w, h) => { const s = e[k].s || 1; b[k] = { x: e[k].x * W, y: e[k].y * H, w: w * s, h: h * s }; };
  add('logo', 86, 86); add('svc', 520, 56); add('church', 330, 44); add('photo', 210, 244); add('name', 430, 60); add('cls', 300, 36); add('qr', 190, 190); add('code', 250, 56);
  return b;
}

export async function drawCard(m, service, classLabel, tpl, photoOverride) {
  const t = merge(tpl || DEFAULTS()[0]), B = boxes(t), F = t.font;
  try { await Promise.all([document.fonts.load(`700 30px "${F}"`), document.fonts.load('700 30px Cairo')]); } catch {}
  const cv = document.createElement('canvas'); cv.width = W; cv.height = H; const c = cv.getContext('2d'); c.direction = 'rtl'; c.textBaseline = 'alphabetic';
  // card body
  c.save(); rr(c, 0, 0, W, H, 36); c.clip();
  const bgI = await loadImg(t.bgImg);
  if (bgI) { const k = Math.max(W / bgI.width, H / bgI.height); c.drawImage(bgI, (W - bgI.width * k) / 2, (H - bgI.height * k) / 2, bgI.width * k, bgI.height * k); }
  else { const g = c.createLinearGradient(0, 0, W, H); g.addColorStop(0, t.c1); g.addColorStop(1, t.c2); c.fillStyle = g; c.fillRect(0, 0, W, H); }
  // light panel under the body so dark text stays readable
  rr(c, 26, 124, W - 52, H - 150, 28); c.fillStyle = t.panel; c.globalAlpha = .96; c.fill(); c.globalAlpha = 1;
  c.restore();
  rr(c, 6, 6, W - 12, H - 12, 32); c.lineWidth = 6; c.strokeStyle = t.accent; c.stroke();
  const mid = (k, f) => { const b = B[k]; return f(b.x, b.y, b); };
  // header: logo + service name only
  const logo = await loadImg('icons/logo.png');
  mid('logo', (x, y, b) => { rr(c, x - b.w / 2, y - b.h / 2, b.w, b.h, 20); c.fillStyle = '#fff'; c.fill(); if (logo) { c.save(); rr(c, x - b.w / 2, y - b.h / 2, b.w, b.h, 20); c.clip(); c.drawImage(logo, x - b.w / 2, y - b.h / 2, b.w, b.h); c.restore(); } });
  const sv = 'خدمة ' + (service.name || '');
  mid('svc', (x, y, b) => { c.textAlign = 'center'; c.fillStyle = t.head; fitFont(c, sv, b.w, 48 * (t.els.svc.s || 1), 800, F, 24); c.fillText(sv, x, y + 16 * (t.els.svc.s || 1)); });
  // church
  mid('church', (x, y, b) => { const ch = service.church || ''; c.textAlign = 'center'; fitFont(c, ch, b.w - 40, 30 * (t.els.church.s || 1), 700, F, 18); const w = Math.min(b.w, c.measureText(ch).width + 44); rr(c, x - w / 2, y - b.h / 2, w, b.h, b.h / 2); c.fillStyle = t.accent; c.globalAlpha = .28; c.fill(); c.globalAlpha = 1; c.lineWidth = 2; c.strokeStyle = t.accent; c.stroke(); c.fillStyle = t.ink; c.fillText(ch, x, y + 10); });
  // photo with a frame
  const img = photoOverride === undefined ? await loadImg(m.photo) : photoOverride;
  mid('photo', (x, y, b) => {
    const circ = t.frame === 'circle', r = circ ? Math.min(b.w, b.h) / 2 : 30, pw = circ ? r * 2 : b.w, ph = circ ? r * 2 : b.h, px = x - pw / 2, py = y - ph / 2;
    c.save(); if (circ) { c.beginPath(); c.arc(x, y, r, 0, 7); c.closePath(); } else rr(c, px, py, pw, ph, r); c.clip();
    if (img) { const k = Math.max(pw / img.width, ph / img.height), w = img.width * k, h = img.height * k; c.drawImage(img, x - w / 2, y - h / 2, w, h); }
    else { c.fillStyle = '#e8eefb'; c.fillRect(px, py, pw, ph); c.fillStyle = t.ink; c.font = `700 ${Math.round(pw * .55)}px "${F}", Cairo, sans-serif`; c.textAlign = 'center'; c.fillText(String(m.name || '?').trim().charAt(0), x, y + pw * .2); }
    c.restore();
    if (circ) { c.beginPath(); c.arc(x, y, r, 0, 7); c.lineWidth = 7; c.strokeStyle = t.ink; c.stroke(); c.beginPath(); c.arc(x, y, r + 11, 0, 7); c.lineWidth = 4; c.strokeStyle = t.accent; c.stroke(); }
    else { rr(c, px, py, pw, ph, r); c.lineWidth = 7; c.strokeStyle = t.ink; c.stroke(); rr(c, px - 11, py - 11, pw + 22, ph + 22, r + 9); c.lineWidth = 4; c.strokeStyle = t.accent; c.stroke(); }
  });
  // name (special font), class as plain text
  mid('name', (x, y, b) => { c.textAlign = 'center'; c.fillStyle = t.ink; fitFont(c, m.name, b.w, 56 * (t.els.name.s || 1), 800, F, 26); c.fillText(m.name, x, y + 18 * (t.els.name.s || 1)); });
  mid('cls', (x, y, b) => { const cl = classLabel || 'بدون فصل'; c.textAlign = 'center'; c.fillStyle = t.ink; c.globalAlpha = .8; fitFont(c, cl, b.w, 30 * (t.els.cls.s || 1), 600, F, 18); c.fillText(cl, x, y + 11); c.globalAlpha = 1; });
  // QR on a white plate
  mid('qr', (x, y, b) => { const qm = qrMatrix(m.code), n = qm.length, q = 2, cell = Math.max(2, Math.floor(b.w / (n + q * 2))), qd = cell * (n + q * 2), qx = x - qd / 2, qy = y - qd / 2;
    rr(c, qx - 10, qy - 10, qd + 20, qd + 20, 18); c.fillStyle = '#fff'; c.fill(); c.lineWidth = 4; c.strokeStyle = t.ink; c.stroke(); c.fillStyle = '#000';
    qm.forEach((row, yy) => row.forEach((v, xx) => { if (v) c.fillRect(qx + (xx + q) * cell, qy + (yy + q) * cell, cell, cell); })); });
  mid('code', (x, y, b) => { c.textAlign = 'center'; c.direction = 'ltr'; c.fillStyle = t.ink; c.font = `800 ${Math.round(48 * (t.els.code.s || 1))}px Cairo, sans-serif`; c.fillText(m.code, x, y + 16); c.direction = 'rtl'; });
  return cv;
}
