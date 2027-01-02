// Member ID card: canvas-rendered card (photo, name, church, service, code, real QR), preview, print and PDF.
import { $, esc, download } from '../core/util.js';
import { icon } from '../core/icons.js';
import { toast } from '../core/ui.js';
import { qrMatrix } from '../core/qr.js';
import { imagesToPdf } from '../core/pdf.js';
import * as P from '../data/people.js';
import * as Pl from '../data/platform.js';
import { drawCard } from '../core/idtpl.js';

const CARD_W = 85.6, CARD_H = 54;
let current = null;
export const openIdCard = id => { current = id; };
export { drawCard };

export function register(reg, go) {
  reg('member-id', {
    access: 'service', perm: 'viewMembers', title: 'بطاقة ID', back: true, backTo: 'member',
    mount(v, ctx) {
      const sid = ctx.service.id, m = current && P.getMember(sid, current); if (!m) return go('members');
      v.innerHTML = `<div class="nv-page idc"><section class="card nv-card"><h2><span class="ico violet">${icon('scan', 18)}</span> معاينة البطاقة</h2>
        <div class="idc-tpls"></div><div class="idc-stage"><canvas id="idc" aria-label="بطاقة ID ${esc(m.name)}"></canvas></div>
        <p class="sub">مقاس بطاقة شخصية (٨٥٫٦ × ٥٤ مم). الـ QR مرتبط بكود المخدوم الدائم <b dir="ltr">${esc(m.code)}</b>.</p></section>
        <div class="idc-btns"><button class="btn grow" data-pr>${icon('bookmark', 18)} طباعة</button><button class="btn green grow" data-pdf>${icon('download', 18)} تحميل PDF</button><button class="btn glass grow" data-back>${icon('edit', 18)} رجوع للتعديل</button></div></div>`;
      let cv = null; const show = $('#idc', v);
      const tpls = Pl.idTemplates(); let tid = localStorage.getItem('aripsalin.idtpl') || ''; if (!tpls.some(t => t.id === tid)) tid = tpls[0].id;
      const bar = $('.idc-tpls', v); const drawBar = () => { bar.innerHTML = tpls.length > 1 ? tpls.map(t => `<button class="chipb ${t.id === tid ? 'on' : ''}" data-t="${t.id}">${esc(t.name)}</button>`).join('') : ''; bar.querySelectorAll('[data-t]').forEach(b => b.onclick = () => { tid = b.dataset.t; try { localStorage.setItem('aripsalin.idtpl', tid); } catch {} drawBar(); render().catch(() => {}); }); };
      const render = async () => { cv = await drawCard(m, ctx.service, m.className, tpls.find(t => t.id === tid)); show.width = cv.width; show.height = cv.height; show.getContext('2d').drawImage(cv, 0, 0); };
      drawBar(); render().catch(e => toast('تعذر رسم البطاقة: ' + e.message, 'bad'));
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
