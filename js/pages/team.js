// Servants & supervisors, invitations, default servant permissions, service settings, joining by invitation.
import { $, $$, esc, initial, fmtDate, resizeImage } from '../core/util.js';
import { icon } from '../core/icons.js';
import { field, guard, toast, sheet, closeSheet, confirmSheet, empty } from '../core/ui.js';
import * as S from '../data/services.js';
import * as P from '../data/people.js';
import { CARDS } from '../core/cards.js';

const REQ = '<i class="req" aria-hidden="true">*</i>';
const sw = (k, t, on, extra = '') => `<label class="item"><span class="t">${t}</span><span class="switch"><input type="checkbox" data-k="${k}" ${on ? 'checked' : ''} ${extra}><i></i></span></label>`;
const copy = async (txt, ok = 'تم النسخ') => { try { await navigator.clipboard.writeText(txt); toast(ok, 'ok'); } catch { toast('انسخ يدوياً: ' + txt, 'warn'); } };
const ST = { pending: ['بانتظار الانضمام', 'orange'], used: ['تم الانضمام', 'green'], revoked: ['ملغاة', 'red'], expired: ['منتهية', 'red'] };

export function register(reg, go) {
  /* ---------- servants & supervisors ---------- */
  reg('servants', {
    access: 'service', feature: 'servants', title: 'الخدام والمشرفون', back: true, backTo: 'home',
    mount(v, ctx) {
      const sid = ctx.service.id, manage = S.canManageTeam(sid), me = ctx.user.id;
      const draw = () => {
        const list = S.team(sid), clsName = Object.fromEntries((manage ? P.listClasses(sid) : []).map(c => [c.id, c.name]));
        v.innerHTML = `<div class="row sb"><p class="sub">${list.length} في فريق الخدمة</p>${manage ? `<button class="btn sm" data-inv>${icon('mail', 16)} دعوة خادم</button>` : ''}</div>
          <div class="list">${list.map(m => `<button class="mrow" data-u="${m.userId}"><span class="avatar">${m.photo ? `<img src="${m.photo}" alt="">` : initial(m.name)}</span><span class="nm">${esc(m.name)}${m.userId === me ? ' (أنت)' : ''}<small>${S.ROLES[m.role]}${m.role === 'servant' ? ' • ' + (clsName[m.classId] || 'بدون فصل محدد') : ''}${m.custom ? ' • صلاحيات مخصصة' : ''}</small></span>${manage && m.role !== 'owner' ? `<span class="chev">${icon('left', 18)}</span>` : ''}</button>`).join('')}</div>`;
        const ib = $('[data-inv]', v); if (ib) ib.onclick = () => go('invites');
        $$('[data-u]', v).forEach(b => b.onclick = () => { const m = list.find(x => x.userId === b.dataset.u); if (manage && m.role !== 'owner') edit(m); });
      };
      const edit = m => {
        const isOwner = ctx.role === 'owner', locked = ctx.role === 'supervisor' && m.role === 'supervisor';
        const hid = new Set(m.hidden);
        const s = sheet(`<h3>${esc(m.name)}</h3><p class="sub" dir="ltr" style="text-align:start;margin-bottom:10px">${esc(m.phone)}</p>
          ${locked ? `<div class="notice">${icon('shield', 18)}<span>لا يمكنك تعديل أمين خدمة آخر.</span></div>` : `<form class="form" novalidate>
          <div class="fld"><label>الدور</label><div class="chips">${['supervisor', 'assistant', 'servant'].filter(r => r !== 'supervisor' || isOwner || m.role === 'supervisor').map(r => `<button type="button" class="chipb ${m.role === r ? 'on' : ''}" data-role="${r}">${S.ROLES[r]}</button>`).join('')}</div></div>
          ${m.role === 'servant' || true ? `<div class="fld" id="clw"><label for="mcl">الفصل المسؤول عنه</label><div class="inp">${icon('cap', 18)}<select id="mcl"><option value="">— غير محدد —</option>${P.listClasses(sid).map(c => `<option value="${c.id}" ${m.classId === c.id ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}</select></div><span class="hint">الخادم (بصفة «خادم») لا يرى إلا مخدومي هذا الفصل.</span></div>` : ''}
          <div class="fld"><label>الصلاحيات</label><div class="group">${S.PERMS.map(([k, t]) => sw(k, t, m.perms[k])).join('')}</div><span class="hint">أمين الخدمة ومسؤولها لهما كل الصلاحيات دائماً.</span></div>
          <div class="fld"><label>الكروت المخفية عنه في الرئيسية</label><div class="chips">${CARDS.filter(c => !c.owner && !c.team).map(c => `<button type="button" class="chipb ${hid.has(c.key) ? 'on' : ''}" data-h="${c.key}">${c.title}</button>`).join('')}</div></div>
          <button class="btn block" type="submit">حفظ</button>
          <div class="row"><button type="button" class="btn glass grow" data-reset>إرجاع للافتراضي</button><button type="button" class="btn danger grow" data-rm>إزالة من الخدمة</button></div></form>`}`);
        if (locked) return;
        let role = m.role;
        $$('[data-role]', s.el).forEach(b => b.onclick = () => { role = b.dataset.role; $$('[data-role]', s.el).forEach(x => x.classList.toggle('on', x === b)); });
        $$('[data-h]', s.el).forEach(b => b.onclick = () => { const k = b.dataset.h; hid.has(k) ? hid.delete(k) : hid.add(k); b.classList.toggle('on'); });
        $('form', s.el).onsubmit = e => { e.preventDefault(); const p = {}; $$('[data-k]', s.el).forEach(i => p[i.dataset.k] = i.checked);
          guard($('form .btn[type=submit]', s.el), async () => { S.updateTeamMember(sid, m.userId, { role, perms: p, hidden: [...hid], classId: $('#mcl', s.el).value }); closeSheet(); toast('تم الحفظ', 'ok'); draw(); }); };
        $('[data-reset]', s.el).onclick = () => { try { S.updateTeamMember(sid, m.userId, { reset: true, hidden: [] }); closeSheet(); toast('رجعت الصلاحيات للافتراضي', 'ok'); draw(); } catch (er) { toast(er.message, 'bad'); } };
        $('[data-rm]', s.el).onclick = async () => { closeSheet(); if (!await confirmSheet({ title: 'إزالة من الخدمة', text: `سيفقد «${esc(m.name)}» الوصول لهذه الخدمة. بياناته القديمة (الحضور المسجّل) تبقى كما هي.`, ok: 'إزالة', danger: true })) return;
          try { S.removeTeamMember(sid, m.userId); toast('تمت الإزالة', 'ok'); draw(); } catch (er) { toast(er.message, 'bad'); } };
      };
      draw();
    }
  });

  /* ---------- invitations ---------- */
  reg('invites', {
    access: 'service', feature: 'invitations', team: true, title: 'الدعوات', back: true, backTo: 'home',
    mount(v, ctx) {
      const sid = ctx.service.id;
      const draw = () => {
        const list = S.listInvites(sid);
        v.innerHTML = `<div class="row sb"><p class="sub">كود من 6 خانات، صالح 5 دقائق ولمرة واحدة</p><button class="btn sm" data-new>${icon('plus', 16)} دعوة جديدة</button></div>
          ${list.length ? `<div class="list">${list.map(i => { const [t, c] = ST[i.status]; return `<div class="mrow"><span class="cls-ic">${icon('mail', 20)}</span><span class="nm">${esc(i.label || S.ROLES[i.role])}<small>${S.ROLES[i.role]}${i.className ? ' • ' + esc(i.className) : ''} • ${fmtDate(new Date(i.createdAt).toISOString().slice(0, 10))}</small></span><span class="tag-pill ${c}">${t}</span>${i.status === 'pending' ? `<button class="ibtn" data-rv="${i.id}" aria-label="إلغاء الدعوة">${icon('x', 16)}</button>` : ''}</div>`; }).join('')}</div>`
            : empty('لا توجد دعوات', 'اضغط «دعوة جديدة» لإنشاء كود من 6 خانات لخادم جديد.', 'mail')}`;
        $('[data-new]', v).onclick = create;
        $$('[data-rv]', v).forEach(b => b.onclick = async () => { if (!await confirmSheet({ title: 'إلغاء الدعوة', text: 'لن يستطيع المدعو الانضمام بها.', ok: 'إلغاء الدعوة', danger: true })) return; try { S.revokeInvite(sid, b.dataset.rv); draw(); } catch (e) { toast(e.message, 'bad'); } });
      };
      const create = () => {
        let role = 'servant', classId = '';
        const classes = P.listClasses(sid);
        const s = sheet(`<h3>دعوة جديدة</h3><form class="form" novalidate>
          <div class="fld"><label>الدور</label><div class="chips">${['servant', 'assistant', ...(ctx.role === 'owner' ? ['supervisor'] : [])].map(r => `<button type="button" class="chipb ${r === role ? 'on' : ''}" data-role="${r}">${S.ROLES[r]}</button>`).join('')}</div></div>
          <div id="sv">
            ${field({ label: 'اسم الخادم' + REQ, name: 'label', ic: 'user', ph: 'الاسم ثلاثي' })}${field({ label: 'رقم الخادم' + REQ, name: 'phone', ic: 'phone', ltr: true, mode: 'tel', ph: '01xxxxxxxxx' })}
            <div class="fld"><label for="ci">الفصل الذي سيخدم فيه${REQ}</label><div class="inp">${icon('cap', 18)}<select id="ci" name="cid"><option value="">اختر الفصل</option>${classes.map(c => `<option value="${c.id}">${esc(c.name)}</option>`).join('')}</select></div>${classes.length ? '<span class="hint">لن يرى هذا الخادم إلا مخدومي هذا الفصل.</span>' : '<span class="hint">أضف فصلاً أولاً من صفحة الفصول.</span>'}</div></div>
          <div id="ot" hidden>${field({ label: 'اسم المدعو (للتذكير فقط)', name: 'label2', ic: 'user', ph: 'اختياري' })}</div>
          <button class="btn block" type="submit">إنشاء الدعوة</button></form>`);
        const sync = () => { $('#sv', s.el).hidden = role !== 'servant'; $('#ot', s.el).hidden = role === 'servant'; };
        $$('[data-role]', s.el).forEach(b => b.onclick = () => { role = b.dataset.role; $$('[data-role]', s.el).forEach(x => x.classList.toggle('on', x === b)); sync(); });
        $('form', s.el).onsubmit = e => { e.preventDefault(); const el = e.target.elements; guard($('form .btn[type=submit]', s.el), async () => {
          const r = await S.createInvite(sid, { role, label: role === 'servant' ? el.label.value : el.label2.value, phone: el.phone.value, classId: el.cid.value }); closeSheet();
          const t = `كود الدعوة في مخدومي: ${r.code}\nصالح 5 دقائق ولمرة واحدة.`;
          const sh = sheet(`<h3>تم إنشاء الدعوة</h3>
            <dl class="kv" style="margin:12px 0"><dt>الكود</dt><dd class="ltr" style="letter-spacing:.25em;font-size:1.6rem;font-weight:800">${r.code}</dd><dt>ينتهي بعد</dt><dd class="ltr" id="cd" style="font-size:1.1rem">05:00</dd></dl>
            <p class="sub" style="margin-bottom:12px">يسجّل الخادم حساباً ثم يختار «لدي كود دعوة» ويكتب الكود فقط.</p>
            <button class="btn block" data-cp>${icon('link', 16)} نسخ الكود</button>`, { onClose: () => { clearInterval(tm); draw(); } });
          const tick = () => { const ms = Math.max(0, r.expires - Date.now()), el2 = $('#cd', sh.el); if (!el2) return clearInterval(tm); el2.textContent = String(Math.floor(ms / 60000)).padStart(2, '0') + ':' + String(Math.floor(ms % 60000 / 1000)).padStart(2, '0'); if (!ms) { el2.textContent = 'انتهت'; clearInterval(tm); } };
          const tm = setInterval(tick, 1000); tick();
          $('[data-cp]', sh.el).onclick = () => copy(t); }); };
      };
      draw();
    }
  });

  /* ---------- default permissions for servants ---------- */
  reg('servant-settings', {
    access: 'service', feature: 'servants', team: true, title: 'إعدادات الخدام', back: true, backTo: 'home',
    mount(v, ctx) {
      const sid = ctx.service.id, p = S.getDefaultPerms(sid);
      v.innerHTML = `<div class="col"><div class="notice green">${icon('info', 18)}<span>هذه صلاحيات «الخادم» الجديد. تقدر تخصص صلاحيات أي خادم من صفحة الخدام والمشرفين.</span></div>
        <div class="group">${S.PERMS.map(([k, t]) => sw(k, t, p[k])).join('')}</div></div>`;
      $$('[data-k]', v).forEach(i => i.onchange = () => { const np = {}; $$('[data-k]', v).forEach(x => np[x.dataset.k] = x.checked); try { S.setDefaultPerms(sid, np); toast('تم الحفظ', 'ok'); } catch (e) { toast(e.message, 'bad'); i.checked = !i.checked; } });
    }
  });

  /* ---------- service settings ---------- */
  reg('settings', {
    access: 'service', team: true, title: 'إعدادات الخدمة', back: true, backTo: 'home',
    mount(v, ctx) {
      const s0 = ctx.service, sid = s0.id; let logo; const days = new Set(s0.days);
      const FT = { attendance: 'الحضور', recitation: 'التسميع', curriculum: 'المنهج', points: 'النقاط', invitations: 'الدعوات', notifications: 'الإشعارات والرسائل', birthdays: 'أعياد الميلاد', members: 'المخدومين', add_member: 'إضافة مخدوم', stats: 'الإحصائيات', servants: 'الخدام', classes: 'الفصول', followup: 'الافتقاد', print_pdf: 'طباعة PDF' };
      const c = S.counts(sid), isOwner = ctx.role === 'owner';
      v.innerHTML = `<form class="form narrow" novalidate id="sf"><div class="tiles quad"><div class="tile"><b>${c.members}</b><small>مخدوم</small></div><div class="tile"><b>${c.classes}</b><small>فصل</small></div><div class="tile"><b>${c.servants}</b><small>خادم</small></div><div class="tile g"><b>${c.presentToday}</b><small>حضور اليوم</small></div></div><div class="card sect-card"><h2>بيانات الخدمة</h2>
          ${field({ label: 'اسم الخدمة' + REQ, name: 'name', value: s0.name, ic: 'church' })}${field({ label: 'اسم الكنيسة' + REQ, name: 'church', value: s0.church, ic: 'home' })}${field({ label: 'المرحلة المستهدفة' + REQ, name: 'stage', value: s0.stage, ic: 'cap' })}
          <div class="fld"><label>أيام الخدمة</label><div class="chips">${S.WEEKDAYS.map(d => `<button type="button" class="chipb ${days.has(d) ? 'on' : ''}" data-d="${d}">${d}</button>`).join('')}</div></div>
          <div class="fld"><label for="lg">شعار الخدمة</label><div class="row"><span class="logo" id="lgp">${s0.logo ? `<img src="${s0.logo}" alt="">` : icon('church', 20)}</span><input id="lg" type="file" accept="image/*"></div></div>
          <button class="btn block" type="submit">حفظ البيانات</button></div>
        ${isOwner ? `<div class="card sect-card"><h2>الميزات</h2><p class="sub">إيقاف ميزة يخفي كارتها ويمنع فتح صفحتها لكل الفريق. بياناتها تبقى محفوظة.</p><div class="group">${S.FEATURE_KEYS.map(k => sw(k, FT[k] || k, s0.features[k] !== false)).join('')}</div></div>
        <div class="card sect-card danger-zone"><h2>منطقة الخطر</h2><p class="sub">حذف الخدمة يمسح كل مخدوميها وفصولها وحضورها نهائياً.</p><button type="button" class="btn danger block" data-del>${icon('trash', 18)} حذف الخدمة</button></div>` : ''}</form>`;
      $$('[data-d]', v).forEach(b => b.onclick = () => { const d = b.dataset.d; days.has(d) ? days.delete(d) : days.add(d); b.classList.toggle('on'); });
      $('#lg', v).onchange = async e => { const f = e.target.files[0]; if (!f) return; try { logo = await resizeImage(f, 256); $('#lgp', v).innerHTML = `<img src="${logo}" alt="">`; } catch { toast('تعذر قراءة الصورة', 'bad'); } };
      $$('[data-k]', v).forEach(i => i.onchange = async () => { try { await S.updateService(sid, { features: { [i.dataset.k]: i.checked } }); toast(i.checked ? 'تم تفعيل الميزة' : 'تم إيقاف الميزة', 'ok'); } catch (e) { toast(e.message, 'bad'); i.checked = !i.checked; } });
      $('#sf', v).onsubmit = e => { e.preventDefault(); const el = e.target.elements; guard($('#sf .btn[type=submit]', v), async () => { await S.updateService(sid, { name: el.name.value, church: el.church.value, stage: el.stage.value, days: [...days], ...(logo !== undefined ? { logo } : {}) }); toast('تم الحفظ', 'ok'); go('home'); }); };
      if ($('[data-del]', v)) $('[data-del]', v).onclick = async () => {
        if (!await confirmSheet({ title: 'حذف الخدمة', text: `هتحذف «${esc(s0.name)}» بكل بياناتها. الخطوة الجاية هتطلب منك كتابة اسم الخدمة.`, ok: 'متابعة', danger: true })) return;
        const sh = sheet(`<h3>تأكيد الحذف النهائي</h3><form class="form" novalidate><p class="sub">اكتب اسم الخدمة بالظبط للتأكيد:</p><p><b>${esc(s0.name)}</b></p>${field({ label: 'اسم الخدمة', name: 'typed', ic: 'lock' })}<button class="btn red block" type="submit">حذف نهائي</button></form>`);
        $('form', sh.el).onsubmit = e => { e.preventDefault(); guard($('form .btn', sh.el), async () => { S.deleteService(sid, e.target.elements.typed.value); closeSheet(); toast('تم حذف الخدمة', 'ok'); go(S.myServices().length ? 'choose-service' : 'new-service'); }); };
      };
    }
  });

  /* ---------- join by invitation ---------- */
  reg('join', {
    access: 'auth', title: 'لدي كود دعوة', back: true, backTo: 'choose-service',
    mount(v) {
      v.innerHTML = `<form class="card form narrow" novalidate><h2>الانضمام لخدمة</h2><p class="sub">اكتب كود الدعوة (6 خانات) اللي وصلك من أمين الخدمة. الكود صالح 5 دقائق.</p>
        ${field({ label: 'كود الدعوة', name: 'code', ltr: true, ic: 'link', ph: 'XXXXXX' })}<button class="btn block" type="submit">انضمام</button></form>`;
      $('form', v).onsubmit = e => { e.preventDefault(); const el = e.target.elements; guard($('form .btn', v), async () => { const s = await S.joinByInvite(el.code.value); toast('تم الانضمام إلى ' + s.name, 'ok'); go('home'); }); };
    }
  });
}
