// Account menu (iOS-style list) and its sub-pages.
import { $, $$, esc, initial, resizeImage, fmtDate, fmtTime } from '../core/util.js';
import { icon } from '../core/icons.js';
import { field, bindForm, guard, toast, confirmSheet, infoSheet, applyPrefs, FONTS, BGS, SKINS, STYLES } from '../core/ui.js';
import * as Auth from '../data/auth.js';
import * as Svc from '../data/services.js';
import { socialIcon, safeUrl, KINDS } from '../core/social.js';
import * as Pl from '../data/platform.js';
import { planCards } from '../core/paywall.js';
import { DEV, DEV_PHONE } from '../config.js';
import { feedbackCount } from '../data/auth.js';

const sub = { access: 'service', back: true, backTo: 'account' };
const row = (ic, color, title, small, attrs, extra = '') => `<button class="item" ${attrs}><span class="ico ${color}">${icon(ic, 20)}</span><span class="t">${title}${small ? `<small style="color:var(--muted)">${small}</small>` : ''}</span>${extra}<span class="chev">${icon('left', 18)}</span></button>`;
const soon = '<span class="tag-pill orange">قريباً</span>';

export function register(reg, go) {
  reg('account', {
    access: 'auth', title: 'حسابي', back: true, backTo: 'home',
    mount(v, ctx) {
      const u = ctx.user, s = ctx.service;
      v.innerHTML = `<div class="col" style="gap:16px">
        <div class="card hero"><span class="avatar">${u.photo ? `<img src="${u.photo}" alt="">` : initial(u.name)}</span><div class="who"><b>${esc(u.name)}</b><small dir="ltr" style="color:var(--muted)">${esc(u.phone)}</small>${s ? `<br><small style="color:var(--muted)">${esc(s.name)} • ${Svc.ROLES[ctx.role]}</small>` : ''}</div></div>
        <div class="group">
          ${row('user', 'violet', 'البيانات الشخصية', 'الاسم والصورة والبريد', 'data-go="acc-profile"')}
          ${s ? row('church', 'green', 'بيانات الخدمة', esc(s.name), 'data-go="acc-service"') : ''}
          ${row('phone', 'orange', 'الأجهزة المرتبطة', 'الجلسات النشطة على حسابك', 'data-go="acc-devices"')}
        </div>
        <div class="group">
          ${row('palette', 'violet', 'المظهر والنظام', 'الوضع والخط والخلفية والأحجام', 'data-go="acc-theme"')}
          ${row('bell', 'orange', 'الإشعارات والصوت', '', 'data-go="acc-notif"')}
          ${row('lang', 'green', 'اللغة', 'العربية', 'data-go="acc-lang"')}
        </div>
        <div class="group">
          ${row('gem', 'violet', 'الاشتراكات', Pl.activeSubs(s ? s.id : '').length ? 'اشتراك فعّال' : 'الباقات والمزايا', 'data-go="acc-subs"')}
          ${row('bot', 'green', 'رفيقي في الخدمة', 'أبونا المرشد الروحي', 'data-go="companion"')}
        </div>
        <div class="group">
          ${row('msg', 'orange', 'مساعدة وملاحظات', 'أرسل فكرة أو بلّغ عن مشكلة', 'data-go="acc-help"')}
          ${row('phonecall', 'green', 'تواصل معنا', 'أرقام وروابط التواصل', 'data-go="acc-contact"')}
          ${row('info', 'gray', 'عن التطبيق', '', 'data-go="acc-about"')}
        </div>
        <button class="btn danger block" data-out>${icon('out', 18)} تسجيل الخروج</button></div>`;
      $$('[data-go]', v).forEach(b => b.onclick = () => go(b.dataset.go));
      $$('[data-soon]', v).forEach(b => b.onclick = () => { const [t, x] = b.dataset.soon.split('|'); infoSheet(t, x); });
      $('[data-out]', v).onclick = async () => { if (await confirmSheet({ title: 'تسجيل الخروج', text: 'هل تريد تسجيل الخروج من هذا الجهاز؟', ok: 'خروج', danger: true })) { Auth.logout(); go('login'); } };
    }
  });

  reg('acc-profile', { ...sub, title: 'البيانات الشخصية',
    mount(v, ctx) {
      const u = ctx.user; let photo;
      v.innerHTML = `<form class="card form" novalidate style="max-width:560px;margin-inline:auto">
        <div class="col" style="align-items:center"><span class="avatar xl" id="ph">${u.photo ? `<img src="${u.photo}" alt="">` : initial(u.name)}</span>
        <label class="btn glass sm" for="pf">تغيير الصورة</label><input id="pf" type="file" accept="image/*" hidden>${u.photo ? `<button type="button" class="link" data-rm>حذف الصورة</button>` : ''}</div>
        ${field({ label: 'الاسم', name: 'name', value: u.name, ic: 'user' })}
        <div class="fld"><label>رقم الهاتف</label><div class="inp">${icon('phone', 18)}<input dir="ltr" value="${esc(u.phone)}" disabled></div><span class="hint">لا يمكن تغيير رقم الهاتف لأنه معرّف الحساب</span></div>
        <div class="fld"><label>البريد الإلكتروني</label><div class="inp">${icon('mail', 18)}<input dir="ltr" value="${esc(u.email || 'غير مضاف')}" disabled></div><span class="hint">لا يمكن تغيير البريد لأنه معرّف الحساب</span></div>
        <button class="btn block" type="submit">حفظ</button></form>
        <form class="card form" id="pw" novalidate style="max-width:560px;margin:14px auto 0"><h3>تغيير كلمة المرور</h3>
        ${field({ label: 'الحالية', name: 'o', type: 'password', ac: 'current-password', ic: 'lock' })}${field({ label: 'الجديدة', name: 'n', type: 'password', ac: 'new-password', ic: 'lock' })}${field({ label: 'تأكيد الجديدة', name: 'c', type: 'password', ac: 'new-password', ic: 'lock' })}
        <button class="btn glass block" type="submit">تغيير كلمة المرور</button></form>`;
      bindForm($('form', v)); bindForm($('#pw', v));
      $('#pf', v).onchange = async e => { const f = e.target.files[0]; if (!f) return; try { photo = await resizeImage(f, 320); $('#ph', v).innerHTML = `<img src="${photo}" alt="">`; } catch { toast('تعذر قراءة الصورة', 'bad'); } };
      const rm = $('[data-rm]', v); if (rm) rm.onclick = () => { photo = null; $('#ph', v).textContent = u.name.trim().charAt(0); };
      $('form', v).onsubmit = e => { e.preventDefault(); const d = e.target.elements; guard($('.btn', e.target), async () => { await Auth.updateProfile({ name: d.name.value, ...(photo !== undefined ? { photo } : {}) }); toast('تم الحفظ', 'ok'); go('account'); }); };
      $('#pw', v).onsubmit = e => { e.preventDefault(); const d = e.target.elements; guard($('.btn', e.target), async () => { await Auth.changePassword(d.o.value, d.n.value, d.c.value); e.target.reset(); toast('تم تغيير كلمة المرور', 'ok'); }); };
    }
  });

  reg('acc-service', { ...sub, title: 'بيانات الخدمة',
    mount(v, ctx) {
      const s = ctx.service;
      v.innerHTML = `<div class="card" style="max-width:560px;margin-inline:auto"><dl class="kv">
        <dt>الاسم</dt><dd>${esc(s.name)}</dd><dt>الكنيسة</dt><dd>${esc(s.church)}</dd><dt>المرحلة</dt><dd>${esc(s.stage)}</dd>
        <dt>أيام الخدمة</dt><dd>${esc((s.days || []).join('، '))}</dd><dt>دورك</dt><dd>${Svc.ROLES[ctx.role]}</dd><dt>تاريخ الإنشاء</dt><dd>${fmtDate(new Date(s.createdAt).toISOString().slice(0, 10))}</dd></dl>
        ${Svc.canManageTeam(s.id) ? `<button class="btn block" data-s style="margin-top:14px">${icon('sliders', 18)} تعديل بيانات الخدمة</button>` : '<p class="hint" style="margin-top:12px">تعديل بيانات الخدمة لمسؤول الخدمة وأمينها.</p>'}</div>`;
      const sb = $('[data-s]', v); if (sb) sb.onclick = () => go('settings');
    }
  });

  reg('acc-devices', { ...sub, title: 'الأجهزة المرتبطة',
    mount(v) {
      const draw = () => {
        const list = Auth.devices();
        v.innerHTML = `<div class="col" style="max-width:560px;margin-inline:auto"><div class="notice">${icon('shield', 18)}<span>الحساب يعمل على جهاز واحد فقط: عند تسجيل الدخول من جهاز آخر تنتهي الجلسة هنا.</span></div>
          <div class="list">${list.map(d => `<div class="item"><span class="ico violet">${icon('phone', 20)}</span><span class="t">${esc(d.device)}${d.current ? ' <span class="tag-pill green">هذا الجهاز</span>' : ''}<small style="color:var(--muted)">بدأت ${fmtTime(d.createdAt)}</small></span><button class="btn danger sm" data-end="${d.id}">إنهاء</button></div>`).join('')}</div></div>`;
        $$('[data-end]', v).forEach(b => b.onclick = async () => {
          const cur = list.find(x => x.id === b.dataset.end).current;
          if (!await confirmSheet({ title: 'إنهاء الجلسة', text: cur ? 'سيتم تسجيل خروجك من هذا الجهاز.' : 'سيتم إنهاء الجلسة على ذلك الجهاز.', ok: 'إنهاء', danger: true })) return;
          Auth.endSession(b.dataset.end); if (cur) go('login'); else draw();
        });
      };
      draw();
    }
  });

  reg('acc-theme', { ...sub, title: 'المظهر والنظام',
    mount(v, ctx) {
      const draw = () => {
        const p = Auth.validate().user.prefs;
        const seg = (name, opts) => `<div class="chips">${opts.map(([k, t]) => `<button class="chipb ${p[name] === k ? 'on' : ''}" data-set="${name}:${k}">${t}</button>`).join('')}</div>`;
        v.innerHTML = `<div class="col narrow" style="gap:16px">
          <div class="card preview"><span class="logo">${icon('lyre', 24)}</span><div class="grow"><b>معاينة مباشرة</b><br><small>أي تغيير يظهر فوراً في كل التطبيق</small></div><button class="btn sm" type="button" tabindex="-1">زر</button></div>
          <div class="card sect-card"><h2>الوضع</h2>${seg('theme', [['system', 'حسب الجهاز'], ['light', 'فاتح'], ['dark', 'داكن']])}</div>
          <div class="card sect-card"><h2>ثيم التطبيق (الألوان)</h2><div class="skin-grid">${SKINS.map(([k, t, a, b]) => `<button class="skin ${p.skin === k ? 'on' : ''}" data-set="skin:${k}"><i style="background:linear-gradient(135deg,${a},${b})"></i>${t}</button>`).join('')}</div></div>
          <div class="card sect-card"><h2>شكل الأسطح</h2><div class="skin-grid">${STYLES.map(([k, t, d]) => `<button class="skin ${p.style === k ? 'on' : ''}" data-set="style:${k}"><span class="style-prev" data-sty="${k}"><b></b><b></b><b></b></span>${t}<small style="font-weight:500">${d}</small></button>`).join('')}</div></div>
          <div class="card sect-card"><h2>الكثافة</h2>${seg('density', [['comfy', 'مريح (الشكل الأصلي)'], ['medium', 'متوسط']])}<h2 style="margin-top:6px">حجم الكروت</h2>${seg('cardScale', [['sm', 'صغير'], ['md', 'متوسط'], ['lg', 'كبير']])}<h2 style="margin-top:6px">حجم الأيقونات</h2>${seg('iconScale', [['sm', 'صغير'], ['md', 'متوسط'], ['lg', 'كبير']])}</div>
          <div class="card sect-card"><h2>الخط</h2><div class="chips">${FONTS.map(([k, t]) => `<button class="chipb ${p.font === k ? 'on' : ''}" style="font-family:'${k}',Cairo" data-set="font:${k}">${t}</button>`).join('')}</div></div>
          <div class="card sect-card"><h2>الخلفية</h2><div class="swatches">${Object.entries(BGS).map(([k, [t, g]]) => `<button class="swatch ${p.bg === k ? 'on' : ''}" style="background:${g === 'none' ? 'var(--surface-solid)' : g};color:var(--fg)" data-set="bg:${k}">${t}</button>`).join('')}
            ${p.bgImage ? `<button class="swatch ${p.bg === 'custom' ? 'on' : ''}" style="background-image:url('${p.bgImage}')" data-set="bg:custom">صورتي</button>` : ''}</div>
            <div class="row"><label class="btn glass sm" for="bgf">${icon('image', 16)} رفع خلفية شخصية</label><input id="bgf" type="file" accept="image/*" hidden>${p.bgImage ? `<button class="link" data-rmbg>حذف</button>` : ''}</div></div>
          <button class="btn glass block" data-reset>إرجاع الإعدادات الافتراضية</button></div>`;
        $$('[data-set]', v).forEach(b => b.onclick = () => { const [k, val] = b.dataset.set.split(':'); const np = Auth.setPrefs({ [k]: val }); applyPrefs(np); draw(); });
        $('#bgf', v).onchange = async e => { const f = e.target.files[0]; if (!f) return; try { const img = await resizeImage(f, 1000, false, 0.7); applyPrefs(Auth.setPrefs({ bgImage: img, bg: 'custom' })); draw(); } catch { toast('تعذر قراءة الصورة', 'bad'); } };
        const r = $('[data-rmbg]', v); if (r) r.onclick = () => { applyPrefs(Auth.setPrefs({ bgImage: null, bg: 'none' })); draw(); };
        $('[data-reset]', v).onclick = () => { applyPrefs(Auth.setPrefs({ theme: 'system', skin: 'blue', style: 'glass', density: 'comfy', cardScale: 'md', iconScale: 'md', font: 'Cairo', bg: 'none', bgImage: null })); toast('تمت إعادة الإعدادات', 'ok'); draw(); };
      };
      draw();
    }
  });

  reg('acc-notif', { ...sub, title: 'الإشعارات والصوت',
    mount(v) {
      const p = Auth.validate().user.prefs;
      const sw = (k, t, d) => `<label class="item"><span class="t">${t}<small style="color:var(--muted)">${d}</small></span><span class="switch"><input type="checkbox" data-k="${k}" ${p[k] ? 'checked' : ''}><i></i></span></label>`;
      v.innerHTML = `<div class="col" style="max-width:560px;margin-inline:auto"><div class="group">${sw('notif', 'الإشعارات', 'تفضيلك لاستقبال إشعارات الخدمة')}${sw('sound', 'أصوات التطبيق', 'أصوات التنبيه داخل التطبيق')}${sw('scanSound', 'صوت نجاح المسح', 'يُسمع عند تسجيل حضور بالباركود')}</div>
        <p class="hint">التفضيلات محفوظة لحسابك. إرسال الإشعارات الفعلية يحتاج الربط بالخادم (المرحلة 8).</p></div>`;
      $$('[data-k]', v).forEach(i => i.onchange = () => { Auth.setPrefs({ [i.dataset.k]: i.checked }); toast('تم الحفظ', 'ok'); });
    }
  });

  reg('acc-lang', { ...sub, title: 'اللغة',
    mount(v) {
      v.innerHTML = `<div class="list" style="max-width:560px;margin-inline:auto"><div class="item"><span class="ico green">${icon('lang', 20)}</span><span class="t">العربية</span><span class="tag-pill green">الحالية</span></div>
        <div class="item" style="opacity:.6"><span class="ico gray">${icon('lang', 20)}</span><span class="t">English</span><span class="tag-pill orange">غير متاح</span></div></div>`;
    }
  });

  reg('acc-help', { ...sub, title: 'مساعدة وملاحظات',
    mount(v) {
      v.innerHTML = `<form class="card form" novalidate style="max-width:560px;margin-inline:auto"><div class="chips"><button type="button" class="chipb on" data-kind="idea">فكرة</button><button type="button" class="chipb" data-kind="bug">مشكلة</button></div>
        <div class="fld"><label for="ft">ملاحظتك</label><div class="inp"><textarea id="ft" name="text" placeholder="اكتب بالتفصيل"></textarea></div></div>
        <button class="btn block" type="submit">إرسال</button><p class="hint">لديك ${feedbackCount()} ملاحظة مسجلة. تصل للمطور بعد الربط بالخادم.</p></form>`;
      let kind = 'idea';
      $$('[data-kind]', v).forEach(b => b.onclick = () => { kind = b.dataset.kind; $$('[data-kind]', v).forEach(x => x.classList.toggle('on', x === b)); });
      $('form', v).onsubmit = e => { e.preventDefault(); guard($('.btn', v), async () => { Auth.sendFeedback({ kind, text: e.target.elements.text.value }); toast('تم حفظ ملاحظتك، شكراً', 'ok'); go('account'); }); };
    }
  });

  reg('acc-subs', { ...sub, title: 'الاشتراكات',
    mount(v, ctx) {
      const subs = Pl.activeSubs(ctx.service.id), plans = Pl.listPlans(), c = Pl.getContacts();
      v.innerHTML = `<div class="col narrow" style="gap:14px">
        <section class="card sect-card"><h2>اشتراك الخدمة</h2>${subs.length ? subs.map(x => `<div class="mrow"><span class="cls-ic">${icon('gem', 20)}</span><span class="nm">${esc(x.plan.name)}<small>ينتهي ${fmtDate(new Date(x.until).toISOString().slice(0, 10))}</small></span><span class="tag-pill green">فعّال</span></div>`).join('') : '<p class="sub">لا يوجد اشتراك فعّال لهذه الخدمة.</p>'}</section>
        <section class="card sect-card"><h2>الباقات المتاحة</h2>${planCards(plans, { serviceName: ctx.service.name })}</section>
        ${c.whatsapp ? `<a class="btn green block" target="_blank" rel="noopener" href="${Pl.waLink(c.whatsapp, 'السلام عليكم، أريد الاشتراك في خدمة ' + ctx.service.name)}">${icon('msg', 18)} اشترك عبر واتساب</a><p class="hint" style="text-align:center">رقم الاشتراك: <span dir="ltr">${esc(c.whatsapp)}</span></p>` : ''}</div>`;
    }
  });

  reg('acc-contact', { ...sub, title: 'تواصل معنا',
    mount(v) {
      const c = Pl.getContacts();
      const nums = [...(c.whatsapp ? [{ label: 'واتساب', number: c.whatsapp, wa: true }] : []), ...c.phones.map(p => ({ ...p, wa: false }))];
      const soc = c.socials.filter(x => safeUrl(x.url));
      v.innerHTML = `<div class="col narrow" style="gap:14px">
        ${nums.length ? `<section class="card sect-card"><h2>أرقام التواصل</h2><div class="list">${nums.map(n => `<div class="mrow"><span class="cls-ic">${icon(n.wa ? 'msg' : 'phonecall', 20)}</span><span class="nm">${esc(n.label || 'رقم')}<small dir="ltr" style="text-align:start">${esc(n.number)}</small></span><a class="ibtn" href="${n.wa ? Pl.waLink(n.number) : 'tel:' + esc(n.number)}" ${n.wa ? 'target="_blank" rel="noopener"' : ''} aria-label="تواصل">${icon(n.wa ? 'msg' : 'phonecall', 18)}</a></div>`).join('')}</div></section>` : ''}
        ${soc.length ? `<section class="card sect-card"><h2>تابعنا</h2><div class="soc">${soc.map(x => `<a href="${esc(safeUrl(x.url))}" target="_blank" rel="noopener" aria-label="${esc(KINDS[x.kind] || 'رابط')}">${socialIcon(x.kind)}</a>`).join('')}</div></section>` : ''}
        ${!nums.length && !soc.length ? `<div class="empty">${icon('phonecall', 30)}<b>لم تُضَف وسائل تواصل بعد</b></div>` : ''}</div>`;
    }
  });

  reg('acc-about', { ...sub, title: 'عن التطبيق',
    mount(v) {
      const A = Pl.getAbout(), lg = Pl.siteLogo();
      v.innerHTML = `<div class="card col center" style="max-width:560px;margin-inline:auto;align-items:center;text-align:center"><span class="logo ${lg ? 'img' : ''}" style="width:84px;height:84px;border-radius:24px">${lg ? `<img src="${lg}" alt="">` : icon('lyre', 38)}</span><h2>${esc(A.title || 'مخدومي')}</h2><p style="color:var(--muted);white-space:pre-wrap;line-height:1.9">${esc(A.text || 'مخدومي: نظام لإدارة خدمات الكنيسة من الفصول والمخدومين إلى الحضور والمتابعة.')}</p></div>`;
    }
  });
}
