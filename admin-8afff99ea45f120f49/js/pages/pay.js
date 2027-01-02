// Subscription & payment flow: plans -> payment method -> transfer details -> request status.
import { $, $$, esc, resizeImage, fmtDate } from '../core/util.js';
import { icon } from '../core/icons.js';
import { field, bindForm, guard, toast } from '../core/ui.js';
import { CARDS } from '../core/cards.js';
import * as Pl from '../data/platform.js';

const sub = { access: 'service', back: true };
let chosen = { planId: '', method: '', company: '', reqId: '' };
const copy = async t => { try { await navigator.clipboard.writeText(t); toast('تم النسخ', 'ok'); } catch { toast('انسخ الرقم يدوياً', 'warn'); } };
const cardNames = p => p.all ? ['كل الميزات'] : p.cards.map(k => (CARDS.find(c => c.key === k) || { title: k }).title);
const steps = n => `<ol class="pay-steps">${['اختيار الباقة', 'طريقة الدفع', 'بيانات التحويل', 'إرسال الطلب'].map((t, i) => `<li class="${i < n ? 'done' : i === n ? 'on' : ''}"><i>${i < n ? icon('check', 13) : i + 1}</i><span>${t}</span></li>`).join('')}</ol>`;
const planBox = p => `<div class="pay-sum"><span class="pay-crown">${icon('gem', 26)}</span><div><b>${esc(p.name)}</b><small>${Pl.planLen(p)}</small></div><strong>${esc(p.price || '—')}</strong></div>`;
const planOf = id => Pl.listPlans().find(p => p.id === id);

export function register(reg, go) {
  /* ---- 1. plans ---- */
  reg('acc-subs', { ...sub, backTo: 'account', title: 'الباقات',
    mount(v, ctx) {
      const sid = ctx.service.id, all = Pl.allSubs(sid), act = all.filter(x => x.active), plans = Pl.listPlans(), c = Pl.getContacts(), reqs = Pl.myPayReqs();
      const last = reqs[0];
      const fmt = t => new Date(t).toLocaleDateString('ar-EG-u-nu-latn', { day: 'numeric', month: 'long', year: 'numeric' });
      const soon = act.some(x => x.left <= 7);
      const showPlans = !act.length || soon;   // a subscriber sees only his own plan (plus renew when it is about to end)
      const cur = x => { const total = Math.max(1, x.until - x.start), pct = Math.min(100, Math.max(0, Math.round((Date.now() - x.start) / total * 100))); return `<article class="pay-own"><div class="mrow"><span class="cls-ic">${icon('gem', 20)}</span><span class="nm">${esc(x.planName)}<small>${x.plan ? esc(Pl.planLen(x.plan)) : ''}</small></span><span class="tag-pill ${x.left <= 3 ? 'orange' : 'green'}">${x.left <= 3 ? 'ينتهي قريباً' : 'فعّال'}</span></div>
          <dl class="pay-dl"><dt>بدأ في</dt><dd>${fmt(x.start)}</dd><dt>ينتهي في</dt><dd>${fmt(x.until)}</dd><dt>المتبقي</dt><dd><b>${x.left}</b> يوم</dd></dl><div class="vz-hb"><i style="width:${pct}%;background:${x.left <= 3 ? 'var(--orange,#f59e0b)' : 'var(--green)'}"></i></div>${x.left <= 7 ? `<button class="btn block" data-plan="${x.planId}" style="margin-top:10px">جدّد الاشتراك ${icon('gem', 16)}</button>` : ''}</article>`; };
      const expired = !act.length && all[0] ? `<section class="card pay-exp"><h2>${icon('clock', 18)} انتهى اشتراكك</h2><p class="sub">انتهت باقة «${esc(all[0].planName)}» بتاريخ ${fmt(all[0].until)}. محتاج تجدّد لإعادة فتح الكروت المقفولة.</p></section>` : '';
      v.innerHTML = `<div class="pay-wrap">
        ${act.length ? `<section class="card pay-cur"><h2>${icon('check', 18)} اشتراكك الحالي</h2>${act.map(cur).join('')}</section>` : expired}
        ${last && last.status !== 'approved' ? `<button class="pay-banner ${last.status}" data-req="${last.id}">${icon(last.status === 'pending' ? 'clock' : 'x', 20)}<span><b>${last.status === 'pending' ? 'طلبك قيد المراجعة' : 'تم رفض آخر طلب'}</b><small>${esc(last.planName)}${last.status === 'rejected' && last.note ? ' • ' + esc(last.note) : ''}</small></span>${icon('left', 16)}</button>` : ''}
        <div class="pay-plans">${!showPlans ? '' : plans.length ? plans.filter(p => !act.some(x => x.planId === p.id && x.left > 7)).map(p => `<article class="pay-plan ${p.badge ? 'hot' : ''}">
          <span class="pay-crown big">${icon('gem', 38)}</span>${p.badge ? `<em class="pay-badge">${esc(p.badge)}</em>` : ''}
          <h3>${esc(p.name)}</h3>${p.desc ? `<p>${esc(p.desc)}</p>` : ''}
          <div class="pay-price"><b>${esc(p.price || 'بدون سعر')}</b>${p.oldPrice ? `<s>${esc(p.oldPrice)}</s>` : ''}${Pl.planLen(p) ? `<small>/ ${Pl.planLen(p)}</small>` : ''}</div>
          <ul>${cardNames(p).map(n => `<li>${icon('check', 15)} ${esc(n)}</li>`).join('')}</ul>
          <button class="btn block" data-plan="${p.id}">${all.some(x => x.planId === p.id) ? 'جدّد الاشتراك' : 'اشترك الآن'} ${icon('gem', 16)}</button></article>`).join('') : '<section class="card"><p class="sub">لا توجد باقات متاحة الآن. سيتم إضافتها قريباً.</p></section>'}</div>
        ${c.whatsapp ? `<a class="btn glass block" target="_blank" rel="noopener" href="${Pl.waLink(c.whatsapp, 'السلام عليكم، عندي استفسار عن الاشتراك في خدمة ' + ctx.service.name)}">${icon('msg', 18)} استفسار عبر واتساب</a>` : ''}</div>`;
      $$('[data-plan]', v).forEach(b => b.onclick = () => {
        if (!Pl.payMethods().length) return toast('الدفع غير متاح حالياً، تواصل معنا', 'warn');
        chosen = { planId: b.dataset.plan, method: '', company: '', reqId: '' }; go('pay-method');
      });
      const rb = $('[data-req]', v); if (rb) rb.onclick = () => { chosen.reqId = rb.dataset.req; go('pay-status'); };
    }
  });

  /* ---- 2. method ---- */
  reg('pay-method', { ...sub, backTo: 'acc-subs', title: 'تأكيد الاشتراك',
    mount(v) {
      const p = planOf(chosen.planId); if (!p) return go('acc-subs');
      const ms = Pl.payMethods(), info = Pl.payInfo(), ic = { wallet: 'wallet', instapay: 'sparkle', bank: 'church' };
      const sub2 = { wallet: 'فودافون - أورانج - اتصالات - WE', instapay: 'تحويل سريع وسهل', bank: 'عبر الحساب البنكي' };
      if (!chosen.method || !ms.includes(chosen.method)) chosen.method = ms[0] || '';
      const draw = () => {
        v.innerHTML = `<div class="pay-wrap narrow">${steps(1)}${planBox(p)}
          <section class="card sect-card"><h2>${icon('wallet', 18)} طريقة الدفع</h2><div class="pay-methods">${ms.map(k => `<button class="pay-m ${chosen.method === k ? 'on' : ''}" data-m="${k}"><span class="radio"></span><span class="t">${Pl.PAY_METHODS[k]}<small>${sub2[k]}</small></span><span class="ico violet">${icon(ic[k], 20)}</span></button>`).join('')}</div>
          ${chosen.method === 'wallet' ? `<div class="fld"><label>اختر شركة المحفظة</label><div class="pay-cos">${(info.wallet.companies || []).map(k => `<button class="pay-co ${chosen.company === k ? 'on' : ''}" data-co="${k}">${Pl.PAY_COMPANIES[k]}</button>`).join('')}</div></div>` : ''}</section>
          <button class="btn block lg" data-next>متابعة الدفع ${icon('arrowr', 18)}</button></div>`;
        $$('[data-m]', v).forEach(b => b.onclick = () => { chosen.method = b.dataset.m; chosen.company = ''; draw(); });
        $$('[data-co]', v).forEach(b => b.onclick = () => { chosen.company = b.dataset.co; draw(); });
        $('[data-next]', v).onclick = () => { if (chosen.method === 'wallet' && !chosen.company) return toast('اختر شركة المحفظة', 'bad'); go('pay-details'); };
      };
      if (!ms.length) { v.innerHTML = '<section class="card"><p class="sub">لا توجد طرق دفع متاحة الآن.</p></section>'; return; }
      draw();
    }
  });

  /* ---- 3. details ---- */
  reg('pay-details', { ...sub, backTo: 'pay-method', title: 'دفع الاشتراك',
    mount(v, ctx) {
      const p = planOf(chosen.planId); if (!p || !chosen.method) return go('acc-subs');
      const I = Pl.payInfo()[chosen.method]; let proof = '';
      const row = (label, val, ltr) => val ? `<div class="pay-dest"><span><small>${label}</small><b ${ltr ? 'dir="ltr"' : ''}>${esc(val)}</b></span><button type="button" class="btn glass sm" data-cp="${esc(val)}">${icon('swap', 14)} نسخ</button></div>` : '';
      const dest = chosen.method === 'wallet' ? row('رقم المحفظة' + (chosen.company ? ' (' + Pl.PAY_COMPANIES[chosen.company] + ')' : ''), I.number, true) + row('اسم صاحب المحفظة', I.name)
        : chosen.method === 'instapay' ? row('عنوان إنستا باي', I.handle, true) + row('اسم صاحب الحساب', I.name)
        : row('البنك', I.bank) + row('رقم الحساب', I.account, true) + row('اسم صاحب الحساب', I.name);
      v.innerHTML = `<div class="pay-wrap narrow">${steps(2)}${planBox(p)}
        <section class="card sect-card"><h2>${icon('wallet', 18)} حوّل المبلغ إلى</h2>${dest || '<p class="sub">لم يضف المطور بيانات هذه الطريقة بعد. اختر طريقة أخرى.</p>'}<p class="hint">المبلغ المطلوب: <b>${esc(p.price || '—')}</b></p></section>
        <form class="card sect-card form" novalidate><h2>${icon('check', 18)} بيانات التحويل</h2>
          ${field({ label: chosen.method === 'bank' ? 'رقم حسابك الذي حوّلت منه' : 'رقم الهاتف الذي حوّلت منه', name: 'from', ltr: true, mode: 'tel', ic: 'phone' })}
          ${field({ label: 'اسم صاحب الحساب', name: 'holder', ic: 'user', ph: 'الاسم كما هو في الحساب' })}
          <div class="fld"><label>صورة إثبات التحويل</label><label class="pay-up" for="pf"><span id="pv">${icon('image', 28)}<b>اضغط لرفع الصورة</b><small>لقطة شاشة لعملية التحويل</small></span></label><input id="pf" type="file" accept="image/*" hidden></div>
          <button class="btn block lg" type="submit">إرسال الطلب ${icon('arrowr', 18)}</button></form></div>`;
      bindForm($('form', v));
      $$('[data-cp]', v).forEach(b => b.onclick = () => copy(b.dataset.cp));
      $('#pf', v).onchange = async e => { const f = e.target.files[0]; if (!f) return; try { proof = await resizeImage(f, 900, false, 0.7); if (proof.length > 650000) proof = await resizeImage(f, 640, false, 0.6); $('#pv', v).innerHTML = `<img src="${proof}" alt="">`; } catch (er) { toast(er.message || 'تعذر قراءة الصورة', 'bad'); } };
      $('form', v).onsubmit = e => { e.preventDefault(); const d = e.target.elements; guard($('.btn[type=submit]', v), async () => {
        const r = Pl.submitPayment({ plan: p, serviceId: ctx.service.id, serviceName: ctx.service.name, method: chosen.method, company: chosen.company, fromNumber: d.from.value, holder: d.holder.value, proof });
        chosen.reqId = r.id; go('pay-status'); }); };
    }
  });

  /* ---- 4/5. status ---- */
  reg('pay-status', { ...sub, backTo: 'acc-subs', title: 'حالة الطلب', notabs: false,
    mount(v) {
      const r = Pl.getPayReq(chosen.reqId) || Pl.myPayReqs()[0]; if (!r) return go('acc-subs');
      const t = { pending: ['clock', 'blue', 'طلب قيد المراجعة', 'تم استلام طلبك بنجاح، ويجري مراجعته من قبل الإدارة.'], approved: ['check', 'green', 'تم تفعيل الاشتراك بنجاح!', 'يمكنك الآن الاستمتاع بجميع ميزات الباقة.'], rejected: ['x', 'red', 'تم رفض الطلب', r.note || 'لم نتمكن من التحقق من التحويل.'] }[r.status];
      const st = ['sent', 'review', 'done'], at = r.status === 'pending' ? 1 : 2;
      v.innerHTML = `<div class="pay-wrap narrow"><section class="card pay-state ${t[1]}"><span class="pay-big">${icon(t[0], 44)}</span><h2>${t[2]}</h2><p>${esc(t[3])}</p>
        <div class="pay-id"><small>رقم الطلب</small><b dir="ltr">#${esc(r.id.slice(-5).toUpperCase())}</b></div>
        <ol class="pay-tl">${[['تم الإرسال', 0], ['قيد المراجعة', 1], [r.status === 'rejected' ? 'مرفوض' : 'تم التفعيل', 2]].map(([n, i]) => `<li class="${i < at || (i === at && r.status !== 'pending') ? 'done' : i === at ? 'on' : ''}"><i>${icon(i < at || (i === at && r.status !== 'pending') ? 'check' : 'clock', 13)}</i><span>${n}</span></li>`).join('')}</ol></section>
        <div class="row">${r.status === 'rejected' ? `<button class="btn grow" data-again>إعادة المحاولة</button>` : ''}<button class="btn glass grow" data-home>${icon('home', 18)} العودة للرئيسية</button></div></div>`;
      const a = $('[data-again]', v); if (a) a.onclick = () => { chosen = { planId: r.planId, method: '', company: '', reqId: '' }; go('pay-method'); };
      $('[data-home]', v).onclick = () => go('home');
    }
  });
}
