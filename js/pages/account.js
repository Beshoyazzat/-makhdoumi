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
      const inf = (ic, label, val) => `<div class="info"><span class="ic-chip">${icon(ic, 18)}</span><div><small>${label}</small><b>${val}</b></div></div>`;
      const tile = (ic, color, t, sm, go2) => `<button class="nv-tile" data-go="${go2}"><span class="ico ${color}">${icon(ic, 21)}</span><b>${t}</b>${sm ? `<small>${sm}</small>` : ''}</button>`;
      const hasSub = s && Pl.activeSubs(s.id).length;
      v.innerHTML = `<div class="nv-page"><div class="nv-grid2">
        <section class="card nv-card"><h2><span class="ico violet">${icon('user', 18)}</span> بيانات الحساب</h2>
          <div class="nv-me"><span class="avatar xl">${u.photo ? `<img src="${u.photo}" alt="">` : initial(u.name)}</span><div><b>${esc(u.name)}</b>${hasSub ? '<span class="nv-gold">' + icon('gem', 13) + ' مشترك</span>' : ''}</div></div>
          <div class="nv-info">${inf('phone', 'رقم الهاتف', `<span dir="ltr">${esc(u.phone)}</span>`)}${inf('mail', 'البريد الإلكتروني', u.email ? `<span dir="ltr">${esc(u.email)}</span>` : 'غير مضاف')}</div>
          <button class="btn block" data-go="acc-profile">${icon('edit', 18)} تعديل البيانات</button></section>
        ${s ? `<section class="card nv-card"><h2><span class="ico green">${icon('church', 18)}</span> بيانات الخدمة</h2><div class="nv-info two">
          ${inf('church', 'اسم الخدمة', esc(s.name))}${inf('pin', 'اسم الكنيسة', esc(s.church))}${inf('cap', 'المرحلة', esc(s.stage))}${inf('clock', 'أيام الخدمة', esc((s.days || []).join('، ') || '—'))}${inf('shield', 'دورك', Svc.ROLES[ctx.role])}${inf('cake', 'تاريخ إنشاء الحساب', fmtDate(new Date(u.createdAt || s.createdAt).toISOString().slice(0, 10)))}</div>
          <button class="btn glass block" data-go="acc-service">${icon('sliders', 18)} تفاصيل الخدمة</button></section>` : ''}
        <section class="card nv-card nv-wide"><h2><span class="ico orange">${icon('gear', 18)}</span> إعدادات الحساب</h2><div class="nv-tiles">
          ${tile('lock', 'violet', 'كلمة المرور', 'تغيير كلمة المرور', 'acc-password')}${tile('camera', 'orange', 'الصورة الشخصية', 'تغيير الصورة', 'acc-profile')}${tile('lang', 'green', 'اللغة', 'العربية', 'acc-lang')}
          ${tile('palette', 'violet', 'المظهر', 'الوضع والخط والخلفية', 'acc-theme')}${tile('bell', 'orange', 'الإشعارات', 'الصوت والتنبيهات', 'acc-notif')}${tile('phone', 'green', 'الأجهزة', 'الجلسات النشطة', 'acc-devices')}
          ${tile('gem', 'violet', 'الاشتراكات', hasSub ? 'اشتراك فعّال' : 'الباقات والمزايا', 'acc-subs')}${tile('bot', 'green', 'رفيقي', 'المرشد الروحي', 'companion')}${tile('msg', 'orange', 'مساعدة', 'أرسل فكرة أو مشكلة', 'acc-help')}
          ${tile('phonecall', 'green', 'تواصل معنا', 'أرقام وروابط', 'acc-contact')}${tile('info', 'gray', 'عن التطبيق', '', 'acc-about')}</div></section></div>
        <button class="btn danger block nv-out" data-out>${icon('out', 18)} تسجيل الخروج</button></div>`;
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
        <button class="btn block" type="submit">حفظ</button></form>`;
      bindForm($('form', v));
      $('#pf', v).onchange = async e => { const f = e.target.files[0]; if (!f) return; try { photo = await resizeImage(f, 320); $('#ph', v).innerHTML = `<img src="${photo}" alt="">`; } catch { toast('تعذر قراءة الصورة', 'bad'); } };
      const rm = $('[data-rm]', v); if (rm) rm.onclick = () => { photo = null; $('#ph', v).textContent = u.name.trim().charAt(0); };
      $('form', v).onsubmit = e => { e.preventDefault(); const d = e.target.elements; guard($('.btn', e.target), async () => { await Auth.updateProfile({ name: d.name.value, ...(photo !== undefined ? { photo } : {}) }); toast('تم الحفظ', 'ok'); go('account'); }); };
    }
  });

  reg('acc-password', { ...sub, title: 'كلمة المرور',
    mount(v) {
      v.innerHTML = `        <form class="card form" id="pw" novalidate style="max-width:560px;margin-inline:auto"><h3>تغيير كلمة المرور</h3>
        ${field({ label: 'الحالية', name: 'o', type: 'password', ac: 'current-password', ic: 'lock' })}${field({ label: 'الجديدة', name: 'n', type: 'password', ac: 'new-password', ic: 'lock' })}${field({ label: 'تأكيد الجديدة', name: 'c', type: 'password', ac: 'new-password', ic: 'lock' })}
        <button class="btn glass block" type="submit">تغيير كلمة المرور</button></form>`;
      bindForm($('#pw', v));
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
          <div class="card preview"><span class="logo">${'<img src="icons/logo.png" alt="مخدومي">'}</span><div class="grow"><b>معاينة مباشرة</b><br><small>أي تغيير يظهر فوراً في كل التطبيق</small></div><button class="btn sm" type="button" tabindex="-1">زر</button></div>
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
        $('[data-reset]', v).onclick = () => { applyPrefs(Auth.setPrefs({ theme: 'dark', skin: 'blue', style: 'glass', density: 'comfy', cardScale: 'md', iconScale: 'md', font: 'Cairo', bg: 'none', bgImage: null })); toast('تمت إعادة الإعدادات', 'ok'); draw(); };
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
      v.innerHTML = `<div class="card col center" style="max-width:560px;margin-inline:auto;align-items:center;text-align:center"><span class="logo ${lg ? 'img' : ''}" style="width:84px;height:84px;border-radius:24px">${lg ? `<img src="${lg}" alt="">` : '<img src="icons/logo.png" alt="مخدومي">'}</span><h2>${esc(A.title || 'مخدومي')}</h2><p style="color:var(--muted);white-space:pre-wrap;line-height:1.9">${esc(A.text || 'مخدومي: نظام لإدارة خدمات الكنيسة من الفصول والمخدومين إلى الحضور والمتابعة.')}</p></div>`;
    }
  });
}
