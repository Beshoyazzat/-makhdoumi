// Member ID card: canvas-rendered card (photo, name, church, service, code, real QR), preview, print and PDF.
import { $, esc, download } from '../core/util.js';
import { icon } from '../core/icons.js';
import { toast } from '../core/ui.js';
import { qrMatrix } from '../core/qr.js';
import { imagesToPdf } from '../core/pdf.js';
import * as P from '../data/people.js';

const W = 1011, H = 638, CARD_W = 85.6, CARD_H = 54; // CR80 at 300dpi
let current = null;
export const openIdCard = id => { current = id; };

const loadImg = src => new Promise(r => { if (!src) return r(null); const i = new Image(); i.onload = () => r(i); i.onerror = () => r(null); i.src = src; });
function rr(c, x, y, w, h, r) { c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r); c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath(); }
function fit(c, text, maxW, size, weight = 700, min = 22) { let s = size; do { c.font = `${weight} ${s}px Cairo, Tahoma, sans-serif`; s -= 2; } while (c.measureText(text).width > maxW && s > min); return c.font; }

export async function drawCard(m, service, classLabel) {
  try { await Promise.all([document.fonts.load('700 30px Cairo'), document.fonts.load('400 30px Cairo')]); } catch {}
  const cv = document.createElement('canvas'); cv.width = W; cv.height = H; const c = cv.getContext('2d'); c.direction = 'rtl'; c.textBaseline = 'alphabetic';
  const FONT = 'Cairo, Tahoma, sans-serif', NAVY = '#0f2347', GOLD = '#d9b45f';
  // white card, navy frame, thin gold inner line
  rr(c, 0, 0, W, H, 36); c.fillStyle = '#fff'; c.fill();
  c.save(); rr(c, 0, 0, W, H, 36); c.clip();
  const bg = c.createLinearGradient(0, 0, W, 0); bg.addColorStop(0, NAVY); bg.addColorStop(1, '#1d4f9e'); c.fillStyle = bg; c.fillRect(0, 0, W, 118); c.fillRect(0, H - 22, W, 22);
  c.fillStyle = GOLD; c.fillRect(0, 118, W, 5); c.fillRect(0, H - 27, W, 5); c.restore();
  rr(c, 0, 0, W, H, 36); c.lineWidth = 12; c.strokeStyle = NAVY; c.stroke();
  // header: site logo (right), service name (centre, featured), card label (left)
  const logo = await loadImg('icons/logo.png');
  rr(c, W - 38 - 76, 20, 76, 76, 18); c.fillStyle = '#fff'; c.fill(); if (logo) { c.save(); rr(c, W - 38 - 76, 20, 76, 76, 18); c.clip(); c.drawImage(logo, W - 38 - 76, 20, 76, 76); c.restore(); }
  c.textAlign = 'right'; c.fillStyle = '#fff'; fit(c, 'خدمة ' + (service.name || ''), 560, 46, 700, 26); c.fillText('خدمة ' + (service.name || ''), W - 38 - 76 - 22, 72);
  c.textAlign = 'left'; c.fillStyle = '#f1d58f'; c.font = `700 24px ${FONT}`; c.direction = 'ltr'; c.fillText('MEMBER ID', 44, 70); c.direction = 'rtl';
  // right column: photo, then name and class under it
  const cx = 735, pw = 200, ph = 232, py = 146;
  c.save(); rr(c, cx - pw / 2, py, pw, ph, 30); c.clip();
  const img = await loadImg(m.photo);
  if (img) { const k = Math.max(pw / img.width, ph / img.height), w = img.width * k, h = img.height * k; c.drawImage(img, cx - w / 2, py + ph / 2 - h / 2, w, h); }
  else { c.fillStyle = '#e8eefb'; c.fillRect(cx - pw / 2, py, pw, ph); c.fillStyle = NAVY; c.font = `700 120px ${FONT}`; c.textAlign = 'center'; c.fillText(String(m.name || '?').trim().charAt(0), cx, py + ph / 2 + 42); }
  c.restore(); rr(c, cx - pw / 2, py, pw, ph, 30); c.lineWidth = 6; c.strokeStyle = NAVY; c.stroke(); rr(c, cx - pw / 2 - 9, py - 9, pw + 18, ph + 18, 38); c.lineWidth = 3; c.strokeStyle = GOLD; c.stroke();
  c.textAlign = 'center'; c.fillStyle = '#000'; fit(c, m.name, 440, 50, 700, 28); c.fillText(m.name, cx, py + ph + 62);
  const cl = classLabel || 'استثناء'; c.font = `700 26px ${FONT}`; const cw = c.measureText(cl).width + 50;
  rr(c, cx - cw / 2, py + ph + 80, cw, 46, 23); c.fillStyle = '#f6efd9'; c.fill(); c.lineWidth = 2; c.strokeStyle = GOLD; c.stroke(); c.fillStyle = '#000'; c.fillText(cl, cx, py + ph + 113);
  // left column: QR + code
  const qm = qrMatrix(m.code), n = qm.length, q = 2, cell = Math.floor(285 / (n + q * 2)), qd = cell * (n + q * 2), qx = 275 - qd / 2, qy = 150;
  rr(c, qx - 12, qy - 12, qd + 24, qd + 24, 18); c.lineWidth = 4; c.strokeStyle = NAVY; c.stroke(); c.fillStyle = '#000';
  qm.forEach((row, y) => row.forEach((v, x) => { if (v) c.fillRect(qx + (x + q) * cell, qy + (y + q) * cell, cell, cell); }));
  c.textAlign = 'center'; c.direction = 'ltr'; c.font = `700 46px ${FONT}`; c.fillText(m.code, 275, qy + qd + 62); c.direction = 'rtl';
  c.font = `400 24px ${FONT}`; c.fillStyle = '#333'; c.fillText('كود المخدوم', 275, qy + qd + 96);
  // church above the footer strip
  c.fillStyle = '#1b3a73'; fit(c, service.church || '', W - 160, 34, 700, 22); c.textAlign = 'center'; c.fillText(service.church || '', W / 2, H - 92);
  c.fillStyle = GOLD; c.fillRect(70, H - 76, W - 140, 2);
  c.fillStyle = '#000'; c.font = `400 22px ${FONT}`; c.textAlign = 'right'; c.fillText('بواسطة مخدومي', W - 70, H - 42);
  c.textAlign = 'left'; c.direction = 'ltr'; c.fillText('mokhdomi.com', 70, H - 42);
  return cv;
}

export function register(reg, go) {
  reg('member-id', {
    access: 'service', perm: 'viewMembers', title: 'بطاقة ID', back: true, backTo: 'member',
    mount(v, ctx) {
      const sid = ctx.service.id, m = current && P.getMember(sid, current); if (!m) return go('members');
      v.innerHTML = `<div class="nv-page idc"><section class="card nv-card"><h2><span class="ico violet">${icon('scan', 18)}</span> معاينة البطاقة</h2>
        <div class="idc-stage"><canvas id="idc" aria-label="بطاقة ID ${esc(m.name)}"></canvas></div>
        <p class="sub">مقاس بطاقة شخصية (٨٥٫٦ × ٥٤ مم). الـ QR مرتبط بكود المخدوم الدائم <b dir="ltr">${esc(m.code)}</b>.</p></section>
        <div class="idc-btns"><button class="btn grow" data-pr>${icon('bookmark', 18)} طباعة</button><button class="btn green grow" data-pdf>${icon('download', 18)} تحميل PDF</button><button class="btn glass grow" data-back>${icon('edit', 18)} رجوع للتعديل</button></div></div>`;
      let cv = null; const show = $('#idc', v);
      const render = async () => { cv = await drawCard(m, ctx.service, m.className); show.width = cv.width; show.height = cv.height; show.getContext('2d').drawImage(cv, 0, 0); };
      render().catch(e => toast('تعذر رسم البطاقة: ' + e.message, 'bad'));
      const fname = `بطاقة-${m.name.replace(/[^\p{L}\p{N} ]/gu, '').trim().replace(/ +/g, '-')}-${m.code}`;
      $('[data-back]', v).onclick = () => go('member');
      $('[data-pdf]', v).onclick = async e => { if (!cv) return; const b = e.currentTarget; b.disabled = true; try { download(await imagesToPdf([{ canvas: cv, wMm: CARD_W, hMm: CARD_H }]), fname + '.pdf'); toast('تم تجهيز ملف PDF', 'ok'); } catch (er) { toast('تعذر إنشاء PDF: ' + er.message, 'bad'); } b.disabled = false; };
      $('[data-pr]', v).onclick = () => { if (!cv) return; const f = document.createElement('iframe'); f.style.cssText = 'position:fixed;width:0;height:0;border:0;right:0;bottom:0'; document.body.appendChild(f);
        const d = f.contentDocument; d.open(); d.write(`<!doctype html><html dir="rtl"><head><meta charset="utf-8"><title>${esc(m.name)}</title><style>@page{size:${CARD_W}mm ${CARD_H}mm;margin:0}html,body{margin:0;padding:0}img{display:block;width:${CARD_W}mm;height:${CARD_H}mm}</style></head><body><img id="i" src="${cv.toDataURL('image/png')}"></body></html>`); d.close();
        const go2 = () => { try { f.contentWindow.focus(); f.contentWindow.print(); } catch (er) { toast('تعذرت الطباعة، حمّل PDF واطبعه', 'warn'); } setTimeout(() => f.remove(), 60000); };
        const im = d.getElementById('i'); if (im.complete) go2(); else im.onload = go2; };
    }
  });
}
