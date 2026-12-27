// «تقديم في مخدومي»: one route, three steps on a progress strip: 1 البيانات → 2 الزيارة → 3 المراجعة.
import { $, $$, esc, fmtDate } from '../core/util.js';
import { icon } from '../core/icons.js';
import { field, toast, guard, confirmSheet } from '../core/ui.js';
import * as Ap from '../data/apply.js';

const STEPS = ['البيانات', 'الزيارة', 'المراجعة'];
const strip = n => `<ol class="stp" aria-label="مراحل التقديم">${STEPS.map((t, i) => `<li class="${i + 1 < n ? 'done' : i + 1 === n ? 'now' : ''}"><i>${i + 1 < n ? icon('check', 14) : i + 1}</i><span>${t}</span></li>`).join('')}</ol>`;

export function register(reg, go) {
  let changing = false;
  reg('apply', { access: 'auth', title: 'التقديم', notabs: true,
    mount(v) {
      const a = Ap.myApp(), st = a && Ap.statusOf(a);
      if (st === 'approved' && (a.seenApproved || !Ap.myBooking())) { Ap.seeApproved(); return go('home'); }
      const join = `<button class="btn glass block" data-join style="margin-top:10px">${icon('mail', 16)} لدي كود دعوة</button>`;
      const bindJoin = () => { const j = $('[data-join]', v); if (j) j.onclick = () => go('join'); };
      if (!a) return stepData();
      if (st === 'new' && !a.noVisit && (!Ap.myBooking() || changing)) return stepVisit(a);
      return stepWait(a, st);

      /* ---- step 1 ---- */
      function stepData() {
        const fathers = [{ name: '', phone: '' }], sv = new Set(); let vals = null;
        const draw = () => {
          v.innerHTML = `<div class="col" style="max-width:600px;margin-inline:auto;gap:12px">${strip(1)}<form class="card form" novalidate><div class="col center" style="align-items:center;text-align:center;gap:4px"><h2 style="margin:0">بيانات الكنيسة</h2></div>
            ${field({ label: 'اسم الكنيسة', name: 'church', ic: 'church', ph: 'مثال: كنيسة مارجرجس' })}
            ${field({ label: 'العنوان بالتفصيل', name: 'address', ic: 'pin', ph: 'المحافظة، المدينة، الشارع، علامة مميزة' })}
            <div class="fld"><label>الآباء المسؤولون وأرقامهم</label><div class="col" style="gap:8px">${fathers.map((f, i) => `<div class="row" style="gap:8px"><div class="inp grow"><input data-fn="${i}" value="${esc(f.name)}" placeholder="اسم الأب" aria-label="اسم الأب"></div><div class="inp grow"><input data-fp="${i}" dir="ltr" inputmode="tel" value="${esc(f.phone)}" placeholder="01xxxxxxxxx" aria-label="رقم الأب"></div>${fathers.length > 1 ? `<button type="button" class="ibtn" data-fx="${i}" aria-label="حذف">${icon('x', 16)}</button>` : ''}</div>`).join('')}</div><button type="button" class="btn glass" data-fadd style="margin-top:8px">${icon('plus', 15)} أب آخر</button></div>
            <div class="fld"><label>الخدمات التي تحتاجونها</label><div class="chips">${Ap.SERVICES.map(s => `<button type="button" class="chipb ${sv.has(s) ? 'on' : ''}" data-s="${s}">${s}</button>`).join('')}</div></div>
            ${field({ label: 'المرحلة المخدومة', name: 'stage', ic: 'cap', ph: 'مثال: ثانوي' })}
            <div class="fld"><label for="nt">ملاحظات</label><div class="inp"><textarea id="nt" name="notes" style="min-height:80px" placeholder="أي شيء تريد إضافته"></textarea></div></div>
            <button class="btn block" type="submit">التالي: حجز الزيارة</button></form>${join}</div>`;
          const keep = () => { const f = $('form', v); fathers.forEach((x, i) => { x.name = $('[data-fn="' + i + '"]', v).value; x.phone = $('[data-fp="' + i + '"]', v).value; }); vals = { church: f.elements.church.value, address: f.elements.address.value, stage: f.elements.stage.value, notes: f.elements.notes.value }; };
          if (vals) Object.entries(vals).forEach(([k, x]) => { $('form', v).elements[k].value = x; });
          $('[data-fadd]', v).onclick = () => { keep(); fathers.push({ name: '', phone: '' }); draw(); };
          $$('[data-fx]', v).forEach(b => b.onclick = () => { keep(); fathers.splice(+b.dataset.fx, 1); draw(); });
          $$('[data-s]', v).forEach(b => b.onclick = () => { const s = b.dataset.s; sv.has(s) ? sv.delete(s) : sv.add(s); b.classList.toggle('on'); });
          $('form', v).onsubmit = e => { e.preventDefault(); keep(); guard($('.btn[type=submit]', v), async () => { Ap.submitApp({ ...vals, fathers, services: [...sv] }); go('apply'); }); };
          bindJoin();
        };
        draw();
      }

      /* ---- step 2 ---- */
      function stepVisit(app) {
        const days = Ap.freeDays(), byDate = Object.fromEntries(days.map(d => [d.date, d])), months = [...new Set(days.map(d => d.date.slice(0, 7)))];
        let mon = months[0] || '', day = '', time = '';
        const MN = k => new Date(k + '-01T12:00:00').toLocaleDateString('ar-EG', { month: 'long', year: 'numeric' });
        const draw = () => {
          if (!days.length) { v.innerHTML = `<div class="col" style="max-width:600px;margin-inline:auto;gap:12px">${strip(2)}<div class="card"><div class="empty">${icon('clock', 30)}<b>لا توجد مواعيد متاحة الآن</b><small>يمكنك المتابعة وسنتواصل معك لتحديد الزيارة.</small></div><button class="btn block" data-skip>متابعة بدون موعد</button></div></div>`; $('[data-skip]', v).onclick = () => { changing = false; Ap.skipVisit(); go('apply'); }; return; }
          const first = new Date(mon + '-01T12:00:00'), pad = (first.getDay() + 1) % 7, n = new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate();
          const cells = Array.from({ length: pad }, () => '<i></i>').concat(Array.from({ length: n }, (_, i) => { const k = mon + '-' + String(i + 1).padStart(2, '0'); return byDate[k] ? `<button type="button" class="cal-d ${k === day ? 'on' : ''}" data-d="${k}">${i + 1}</button>` : `<span class="cal-d off">${i + 1}</span>`; }));
          const d = byDate[day];
          v.innerHTML = `<div class="col" style="max-width:640px;margin-inline:auto;gap:12px">${strip(2)}<form class="card form" novalidate><h2 style="margin:0">اختر موعد الزيارة</h2>
            <div class="chips">${months.map(k => `<button type="button" class="chipb ${k === mon ? 'on' : ''}" data-mo="${k}">${MN(k)}</button>`).join('')}</div>
            <div class="cal"><div class="cal-h">${['سبت', 'أحد', 'اثنين', 'ثلاثاء', 'أربعاء', 'خميس', 'جمعة'].map(x => `<b>${x}</b>`).join('')}</div><div class="cal-g">${cells.join('')}</div></div>
            ${d ? `<div class="fld"><label>الساعة المتاحة يوم ${d.weekday} ${fmtDate(day)}</label><div class="chips">${d.times.map(t => `<button type="button" class="chipb ${t === time ? 'on' : ''}" data-t="${t}">${Ap.fmtTime12(t)}</button>`).join('')}</div></div>` : '<small class="sub">اختر يوماً من الأيام المفتوحة.</small>'}
            ${d && time ? `${field({ label: 'رقم للتواصل معك قبل الزيارة', name: 'phone', ltr: true, mode: 'tel', ic: 'phonecall', ph: '01xxxxxxxxx' })}<button class="btn block" type="submit">تأكيد وإرسال للمراجعة</button>` : ''}</form>${changing ? '<button class="btn glass block" data-back>رجوع</button>' : ''}</div>`;
          $$('[data-mo]', v).forEach(b => b.onclick = () => { mon = b.dataset.mo; day = ''; time = ''; draw(); });
          $$('[data-d]', v).forEach(b => b.onclick = () => { day = b.dataset.d; time = ''; draw(); });
          $$('[data-t]', v).forEach(b => b.onclick = () => { time = b.dataset.t; draw(); });
          const bk = $('[data-back]', v); if (bk) bk.onclick = () => { changing = false; go('apply'); };
          const f = $('form', v); if (d && time) f.onsubmit = e => { e.preventDefault(); guard($('.btn[type=submit]', v), async () => { Ap.book(day, time, f.elements.phone.value); changing = false; go('apply'); }); };
        };
        draw();
      }

      /* ---- step 3 ---- */
      function stepWait(app, st) {
        const bk = Ap.myBooking();
        const msg = { approved: ['check', 'تم قبول طلبك', 'مرحباً بك في مخدومي. أنشئ خدمتك وابدأ.'], new: ['clock', 'طلبك قيد المراجعة', 'انتظر بعض الوقت. سنرد عليك بقبول الطلب أو غيره.'], hold: ['info', 'طلبك معلّق', 'علّقنا الطلب مؤقتاً. سنتواصل معك قريباً.'], rejected: ['x', 'تم رفض الطلب', 'لم نتمكن من قبول طلبك.'] }[st];
        v.innerHTML = `<div class="col" style="max-width:600px;margin-inline:auto;gap:12px">${strip(3)}
          <section class="card col center" style="align-items:center;text-align:center;gap:8px"><span class="qic" style="background:var(--g-${st === 'rejected' ? 'red' : st === 'hold' ? 'orange' : st === 'approved' ? 'green' : 'sky'})">${icon(msg[0], 28)}</span><h2 style="margin:0">${msg[1]}</h2><p style="margin:0;color:var(--muted)">${msg[2]}</p>${app.note ? `<div class="freebar" style="white-space:pre-wrap">${esc(app.note)}</div>` : ''}${bk && st === 'approved' ? `<div class="freebar">${icon('clock', 14)} موعد الزيارة ${bk.weekday} ${fmtDate(bk.date)} • <b>${Ap.countdown(bk.date)}</b></div>` : ''}${st === 'rejected' ? `<button class="btn" data-again>تقديم طلب جديد</button>` : ''}${st === 'approved' ? `<button class="btn green" data-enter>${icon('check', 16)} ابدأ</button>` : ''}</section>
          <section class="card sect-card"><h2>${esc(app.church)}</h2><dl class="kv"><dt>العنوان</dt><dd>${esc(app.address)}</dd><dt>المرحلة</dt><dd>${esc(app.stage)}</dd><dt>الآباء</dt><dd>${app.fathers.map(f => `${esc(f.name)} <span dir="ltr">${esc(f.phone)}</span>`).join('<br>')}</dd><dt>الخدمات</dt><dd>${app.services.map(esc).join('، ')}</dd></dl></section>
          ${st !== 'rejected' && st !== 'approved' ? `<section class="card sect-card"><h2>الزيارة</h2>${bk ? `<div class="mrow"><span class="cls-ic">${icon('clock', 20)}</span><span class="nm">${bk.weekday || ''} ${fmtDate(bk.date)}<small>${Ap.fmtTime12(bk.time)} • <span dir="ltr">${esc(bk.phone)}</span></small></span></div><div class="row" style="gap:8px"><button class="btn glass grow" data-change>تغيير الموعد</button><button class="btn danger grow" data-cancel>إلغاء الحجز</button></div>` : `<p class="sub">لا يوجد موعد زيارة.</p><button class="btn block" data-book>حجز موعد</button>`}</section>` : ''}${join}</div>`;
        const b = $('[data-change]', v) || $('[data-book]', v); if (b) b.onclick = () => { changing = true; if (app.noVisit) Ap.unskipVisit(); go('apply'); };
        const c = $('[data-cancel]', v); if (c) c.onclick = async () => { if (await confirmSheet({ title: 'إلغاء الحجز', text: 'سيُتاح هذا الموعد لغيرك.', ok: 'إلغاء الحجز', danger: true })) { Ap.cancelBooking(); toast('تم إلغاء الحجز', 'ok'); go('apply'); } };
        const en = $('[data-enter]', v); if (en) en.onclick = () => { Ap.seeApproved(); go('home'); };
        const ag = $('[data-again]', v); if (ag) ag.onclick = async () => { Ap.resetApp(); go('apply'); };
        bindJoin();
      }
    } });
  reg('apply-status', { access: 'auth', title: 'طلبي', notabs: true, mount() { go('apply'); } });
  reg('apply-visit', { access: 'auth', title: 'حجز', notabs: true, mount() { go('apply'); } });
}
