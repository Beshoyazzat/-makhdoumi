// Choose an existing service or create a new one.
import { $, esc, resizeImage } from '../core/util.js';
import { icon } from '../core/icons.js';
import { field, guard, toast } from '../core/ui.js';
import * as Svc from '../data/services.js';
import * as Auth from '../data/auth.js';
import * as Ap from '../data/apply.js';

export function register(reg, go) {
  /* first screen after creating an account: create a service or join one with an invite code */
  reg('start', {
    access: 'auth', title: 'ابدأ خدمتك', notabs: true,
    mount(v) {
      if (Svc.myServices().length) return go('choose-service');
      const u = Auth.validate().user;
      v.innerHTML = `<div class="col st-wrap"><div class="st-hi"><b>أهلاً ${esc((u && u.name || '').split(' ')[0] || '')}</b><small>اختر كيف تريد أن تبدأ في مخدومي</small></div>
        <button class="st-card a" data-new><span class="st-ic">${icon('church', 30)}</span><b>إنشاء خدمة جديدة</b><small>أنت مسؤول الخدمة، وتضيف الفصول والخدام والمخدومين</small></button>
        <button class="st-card b" data-join><span class="st-ic">${icon('link', 30)}</span><b>الانضمام كخادم بكود دعوة</b><small>معك كود من مسؤول الخدمة؟ اكتبه وادخل خدمتك</small></button></div>`;
      v.querySelector('[data-new]').onclick = () => go(Ap.gate() ? 'apply' : 'new-service');
      v.querySelector('[data-join]').onclick = () => go('join');
    }
  });

  reg('choose-service', {
    access: 'auth', title: 'اختيار الخدمة',
    mount(v) {
      const list = Svc.myServices();
      if (!list.length) return go('start');
      v.innerHTML = `<div class="col"><h2>اختر الخدمة</h2><div class="list">${list.map(s => `<button class="item" data-id="${s.id}"><span class="ico violet">${icon('church', 22)}</span><span class="t">${esc(s.name)}<small>${esc(s.church)} • ${Svc.ROLES[s.role]}</small></span><span class="chev">${icon('left', 18)}</span></button>`).join('')}
        <button class="item" data-new><span class="ico green">${icon('plus', 22)}</span><span class="t">إنشاء خدمة جديدة</span></button><button class="item" data-join><span class="ico orange">${icon('mail', 22)}</span><span class="t">لدي كود دعوة</span></button></div></div>`;
      $('[data-join]', v).onclick = () => go('join');
      v.querySelectorAll('[data-id]').forEach(b => b.onclick = () => { Svc.switchService(b.dataset.id); go('home'); });
      $('[data-new]', v).onclick = () => go('new-service');
    }
  });

  reg('new-service', {
    access: 'auth', title: 'خدمة جديدة', back: true, backTo: 'home',
    mount(v) {
      let logo = null; const days = new Set();
      v.innerHTML = `<form class="card form" novalidate style="max-width:560px;margin-inline:auto"><h2>إنشاء خدمة</h2>
        <p style="color:var(--muted)">كل خدمة مستقلة تماماً ببياناتها، وأنت تكون مسؤولها.</p>
        ${field({ label: 'اسم الخدمة', name: 'name', ic: 'church', ph: 'مثال: خدمة ثانوي' })}
        ${field({ label: 'اسم الكنيسة', name: 'church', ic: 'home' })}
        ${field({ label: 'المرحلة المستهدفة', name: 'stage', ic: 'cap', ph: 'مثال: ثانوي' })}
        <div class="fld"><label>أيام الخدمة</label><div class="chips">${['السبت','الأحد','الاثنين','الثلاثاء','الأربعاء','الخميس','الجمعة'].map(d => `<button type="button" class="chipb" data-d="${d}">${d}</button>`).join('')}</div></div>
        <div class="fld"><label for="lg">شعار الخدمة (اختياري)</label><div class="row"><span class="logo" id="lgp">${icon('church', 20)}</span><input id="lg" type="file" accept="image/*"></div></div>
        <button class="btn block" type="submit">إنشاء الخدمة</button><button type="button" class="link" data-join>لدي كود دعوة بدلاً من ذلك</button></form>`;
      $('[data-join]', v).onclick = () => go('join');
      v.querySelectorAll('[data-d]').forEach(b => b.onclick = () => { const d = b.dataset.d; days.has(d) ? days.delete(d) : days.add(d); b.classList.toggle('on'); });
      $('#lg', v).onchange = async e => { const f = e.target.files[0]; if (!f) return; try { logo = await resizeImage(f, 256); $('#lgp', v).innerHTML = `<img src="${logo}" alt="">`; } catch { toast('تعذر قراءة الصورة', 'bad'); } };
      $('form', v).onsubmit = e => { e.preventDefault(); const d = Object.fromEntries(new FormData(e.target)); guard($('.btn', v), async () => { await Svc.createService({ name: d.name, church: d.church, stage: d.stage, days: [...days], logo }); toast('تم إنشاء الخدمة', 'ok'); go('home'); }); };
    }
  });
}
