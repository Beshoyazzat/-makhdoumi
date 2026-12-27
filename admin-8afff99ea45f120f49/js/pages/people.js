// Classes, members list, add/edit member, member profile.
import { $, $$, esc, initial, resizeImage, fmtDate, vName, vPhone } from '../core/util.js';
import { icon } from '../core/icons.js';
import { barcodeSvg } from '../core/barcode.js';
import { field, bindForm, guard, toast, sheet, closeSheet, confirmSheet, empty } from '../core/ui.js';
import * as Cm from '../data/comms.js';
import * as P from '../data/people.js';
import * as A from '../data/attendance.js';

let selected = null, filterClass = '', query = '';
const REQ = '<i class="req" aria-hidden="true">*</i>';
const avatar = (m, cls = '') => `<span class="avatar ${cls}">${m.photo ? `<img src="${m.photo}" alt="">` : initial(m.name)}</span>`;
const age = b => { if (!b) return ''; const d = new Date(b + 'T00:00:00'), n = new Date(); let a = n.getFullYear() - d.getFullYear(); if (n < new Date(n.getFullYear(), d.getMonth(), d.getDate())) a--; return a + ' سنة'; };
const MONTHS = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'];
const waLink = p => 'https://wa.me/2' + p;
const info = (ic, label, val) => `<div class="info"><span class="ic-chip">${icon(ic, 18)}</span><div><small>${label}</small><b>${val}</b></div></div>`;

export const openMember = id => { selected = id; };

export function register(reg, go) {
  /* ---------- classes: only add + count; tap opens its members ---------- */
  reg('classes', {
    access: 'service', perm: 'viewMembers', feature: 'classes', title: 'الفصول', back: true, backTo: 'home',
    mount(v, ctx) {
      const sid = ctx.service.id, can = P.canManage(sid), del = ['owner', 'supervisor'].includes(ctx.role);
      const names = P.serviceServants(sid);
      const form = (c = {}) => {
        const sv = (c.servants || []);
        const rows = [{ role: 'servant', name: (sv.find(x => x.role === 'servant') || {}).name || '' }, { role: 'assistant', name: (sv.find(x => x.role === 'assistant') || {}).name || '' }];
        const used = new Set([rows[0].name, rows[1].name]); let seenS = false, seenA = false;
        sv.forEach(x => { if (x.role === 'servant' && !seenS) { seenS = true; return; } if (x.role === 'assistant' && !seenA) { seenA = true; return; } rows.push({ role: x.role, name: x.name, extra: true }); });
        const rowHtml = (r, i) => `<div class="fld" data-row="${i}"><label for="sv${i}">${r.extra ? (r.role === 'assistant' ? 'خادم مساعد إضافي' : 'خادم إضافي') : (r.role === 'servant' ? 'الخادم' : 'الخادم المساعد')}${r.extra ? '' : REQ}</label>
          <div class="inp"><input id="sv${i}" data-role="${r.role}" ${r.extra ? 'data-extra' : ''} list="svn" value="${esc(r.name)}" placeholder="الاسم ثلاثي">${r.extra ? `<button type="button" class="eye" data-rm="${i}" aria-label="حذف">${icon('x', 16)}</button>` : ''}</div></div>`;
        const s = sheet(`<h3>${c.id ? 'تعديل الفصل' : 'فصل جديد'}</h3><form class="form" novalidate>
          ${field({ label: 'اسم الفصل' + REQ, name: 'name', value: c.name || '', ic: 'cap', ph: 'مثال: أولى ثانوي' })}
          <div class="sect" id="svs">${rows.map(rowHtml).join('')}</div><datalist id="svn">${names.map(n => `<option value="${esc(n)}">`).join('')}</datalist>
          <div class="row"><button type="button" class="btn glass sm" data-add="servant">${icon('plus', 14)} خادم</button><button type="button" class="btn glass sm" data-add="assistant">${icon('plus', 14)} خادم مساعد</button></div>
          <button class="btn block" type="submit">حفظ</button>${c.id && del ? `<button type="button" class="btn danger block" data-del>حذف الفصل</button>` : ''}</form>`);
        let n = rows.length;
        const bindRm = () => $$('[data-rm]', s.el).forEach(b => b.onclick = () => b.closest('.fld').remove());
        bindRm();
        $$('[data-add]', s.el).forEach(b => b.onclick = () => { const role = b.dataset.add; $('#svs', s.el).insertAdjacentHTML('beforeend', rowHtml({ role, name: '', extra: true }, n++)); bindRm(); $('#svs .fld:last-child input', s.el).focus(); });
        $('form', s.el).onsubmit = e => {
          e.preventDefault();
          const servants = $$('#svs input', s.el).map(i => ({ name: i.value, role: i.dataset.extra !== undefined ? (i.value.trim() ? i.dataset.role : 'extra') : i.dataset.role }));
          guard($('form .btn[type=submit]', s.el), async () => { P.saveClass(sid, { id: c.id, name: e.target.elements.name.value, servants }); closeSheet(); toast('تم الحفظ', 'ok'); draw(); });
        };
        const d = $('[data-del]', s.el); if (d) d.onclick = async () => {
          closeSheet(); if (!await confirmSheet({ title: 'حذف الفصل', text: `سيتم حذف «${esc(c.name)}». لا يمكن التراجع.`, ok: 'حذف', danger: true })) return;
          try { P.deleteClass(sid, c.id); toast('تم حذف الفصل', 'ok'); draw(); } catch (er) { toast(er.message, 'bad'); }
        };
      };
      const draw = () => {
        const list = P.listClasses(sid);
        v.innerHTML = `<div class="row sb"><p class="sub">${list.length ? `${list.length} فصل` : 'ابدأ بإضافة أول فصل'}</p>${can ? `<button class="btn sm" data-new>${icon('plus', 16)} فصل جديد</button>` : ''}</div>
          ${list.length ? `<div class="list">${list.map(c => `<div class="cls"><button class="cls-main" data-id="${c.id}"><span class="cls-ic">${icon('cap', 22)}</span><span class="nm">${esc(c.name)}</span><span class="tag-pill">${c.count} مخدوم</span></button>${can ? `<button class="ibtn" data-edit="${c.id}" aria-label="تعديل ${esc(c.name)}">${icon('edit', 18)}</button>` : ''}</div>`).join('')}</div>`
            : empty('لا توجد فصول بعد', can ? 'اضغط «فصل جديد» لإضافة أول فصل.' : 'سيظهر هنا ما يضيفه مسؤول الخدمة.', 'cap')}`;
        $$('[data-id]', v).forEach(b => b.onclick = () => { filterClass = b.dataset.id; query = ''; go('members'); });
        $$('[data-edit]', v).forEach(b => b.onclick = () => form(list.find(x => x.id === b.dataset.edit)));
        const n = $('[data-new]', v); if (n) n.onclick = () => form();
      };
      draw();
    }
  });

  /* ---------- members list ---------- */
  reg('members', {
    access: 'service', perm: 'viewMembers', feature: 'members', title: 'المخدومين', back: true, backTo: 'home',
    mount(v, ctx) {
      const sid = ctx.service.id;
      v.innerHTML = `<div class="toolbar"><div class="inp">${icon('search', 18)}<input id="q" type="search" placeholder="ابحث بالاسم أو الكود أو الرقم" value="${esc(query)}" aria-label="بحث"></div>${P.can(sid, 'addMember') ? `<button class="btn sm" data-new>${icon('userplus', 16)} مخدوم جديد</button>` : ''}</div>
        <div class="chips" id="chips"></div><div id="cinfo"></div><div id="res"></div>`;
      const classes = P.listClasses(sid);
      const chips = () => {
        $('#chips', v).innerHTML = [['', 'الكل'], ...classes.map(c => [c.id, c.name]), ['none', 'استثناء']].map(([k, t]) => `<button class="chipb ${filterClass === k ? 'on' : ''}" data-c="${k}">${esc(t)}</button>`).join('');
        $$('[data-c]', v).forEach(b => b.onclick = () => { filterClass = b.dataset.c; chips(); list(); });
      };
      const list = () => {
        const cl = classes.find(c => c.id === filterClass);
        $('#cinfo', v).innerHTML = cl && cl.servants && cl.servants.length ? `<div class="card slim"><b>${esc(cl.name)}</b><div class="sub">${cl.servants.map(s => `${s.role === 'assistant' ? 'مساعد' : 'خادم'}: ${esc(s.name)}`).join(' • ')}</div></div>` : '';
        const rows = P.listMembers(sid, { q: query, classId: filterClass });
        $('#res', v).innerHTML = rows.length
          ? `<p class="sub" style="margin-bottom:8px">${rows.length} مخدوم</p><div class="list">${rows.map(m => `<button class="mrow" data-m="${m.id}">${avatar(m)}<span class="nm">${esc(m.name)}<small>${esc(m.className || 'استثناء')}</small></span><span class="code">${m.code}</span></button>`).join('')}</div>`
          : (query || filterClass ? empty('لا نتائج مطابقة', 'جرّب كلمة أخرى أو اختر «الكل».', 'search') : empty('لا يوجد مخدومون بعد', 'اضغط «مخدوم جديد» لإضافة أول مخدوم.', 'users'));
        $$('[data-m]', v).forEach(b => b.onclick = () => { selected = b.dataset.m; go('member'); });
      };
      $('#q', v).oninput = e => { query = e.target.value; list(); };
      const nb = $('[data-new]', v); if (nb) nb.onclick = () => { selected = null; go('add-member'); };
      chips(); list();
    }
  });

  /* ---------- add / edit ---------- */
  const memberForm = (v, ctx, m) => {
    const sid = ctx.service.id; let photo;
    const classes = P.listClasses(sid), scoped = ctx.scoped;
    const [by, bm, bd] = m && m.birthday ? m.birthday.split('-').map(Number) : [0, 0, 0];
    const thisYear = new Date().getFullYear();
    const sel = (id, label, opts, cur) => `<div class="fld"><label for="${id}">${label}</label><div class="inp"><select id="${id}" name="${id}"><option value="">${label}</option>${opts.map(([k, t]) => `<option value="${k}" ${+k === cur ? 'selected' : ''}>${t}</option>`).join('')}</select></div></div>`;
    v.innerHTML = `<form class="form narrow" novalidate>
      <div class="photo-pick"><span class="avatar xl dashed" id="ph">${m && m.photo ? `<img src="${m.photo}" alt="">` : (m ? initial(m.name) : icon('camera', 32))}</span>
        <label class="link" for="pf">${m && m.photo ? 'تغيير الصورة' : 'إضافة صورة (اختياري)'}</label><input id="pf" type="file" accept="image/*" hidden></div>
      <div class="card sect-card"><h2>البيانات الأساسية</h2>
        ${field({ label: 'الاسم ثلاثي' + REQ, name: 'name', value: m ? m.name : '', ic: 'user', ph: 'اكتب اسم المخدوم' })}
        ${field({ label: 'رقم المخدوم' + REQ, name: 'phone', value: m ? m.phone : '', ltr: true, mode: 'tel', ic: 'phone', ph: '01xxxxxxxxx' })}
        <div class="fld"><label for="cl">الفصل${REQ}</label><div class="inp">${icon('cap', 18)}<select id="cl" name="classId"><option value="">اختر الفصل</option>${classes.map(c => `<option value="${c.id}" ${(m && m.classId === c.id) || (!m && filterClass === c.id) ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}${scoped ? '' : `<option value="exception" ${(m && m.exception) || (!m && filterClass === 'none') ? 'selected' : ''}>استثناء (لا فصل له أو سنه أكبر من الفصول)</option>`}</select></div>${classes.length || !scoped ? '<span class="hint">الاستثناء للمخدوم الذي ليس له فصل مناسب، أو سنه أكبر من كل الفصول.</span>' : ''}</div></div></div>
      <div class="card sect-card"><h2>تفاصيل إضافية</h2>
        <div class="fld"><label>تاريخ الميلاد</label><div class="trio">${sel('bd', 'اليوم', Array.from({ length: 31 }, (_, i) => [i + 1, i + 1]), bd)}${sel('bm', 'الشهر', MONTHS.map((t, i) => [i + 1, t]), bm)}${sel('by', 'السنة', Array.from({ length: 40 }, (_, i) => [thisYear - i, thisYear - i]), by)}</div></div>
        <div class="fld"><label for="ad">العنوان بالتفصيل${REQ}</label><div class="inp">${icon('pin', 18)}<textarea id="ad" name="address" placeholder="الشارع، المنطقة، علامة مميزة" style="min-height:72px">${esc(m ? m.address : '')}</textarea></div></div>
        ${field({ label: 'رقم ولي الأمر', name: 'parentPhone', value: m ? m.parentPhone : '', ltr: true, mode: 'tel', ic: 'phonecall' })}
        <div class="fld"><label for="nt">ملاحظات</label><div class="inp"><textarea id="nt" name="notes" style="min-height:64px">${esc(m ? m.notes : '')}</textarea></div></div></div>
      <button class="btn block lg" type="submit">${m ? 'حفظ التعديلات' : 'إضافة المخدوم'}</button></form>`;
    bindForm($('form', v), {
      name: x => { const r = vName(x); return r.ok ? { ok: true, note: 'الاسم مقبول' } : r; },
      phone: x => { const r = vPhone(x, true); return r.ok ? { ok: true, note: 'رقم صحيح' } : r; },
      parentPhone: x => { const r = vPhone(x, false); return r.ok ? { ok: true } : r; }
    });
    $('#pf', v).onchange = async e => { const f = e.target.files[0]; if (!f) return; try { photo = await resizeImage(f, 320); $('#ph', v).innerHTML = `<img src="${photo}" alt="">`; } catch { toast('تعذر قراءة الصورة', 'bad'); } };
    $('form', v).onsubmit = e => {
      e.preventDefault(); const d = Object.fromEntries(new FormData(e.target));
      const p2 = n => String(n).padStart(2, '0');
      const part = [d.by, d.bm, d.bd].filter(Boolean).length;
      guard($('form .btn[type=submit]', v), async () => {
        if (part && part < 3) throw Object.assign(new Error('أكمل تاريخ الميلاد (اليوم والشهر والسنة) أو اتركه فارغاً'), { user: true });
        const birthday = part === 3 ? `${d.by}-${p2(d.bm)}-${p2(d.bd)}` : '';
        const saved = P.saveMember(sid, { ...d, birthday, id: m && m.id, photo });
        selected = saved.id; toast(m ? 'تم الحفظ' : `تمت الإضافة، كود المخدوم ${saved.code}`, 'ok'); go('member');
      });
    };
  };
  reg('add-member', { access: 'service', perm: 'addMember', feature: 'add_member', title: 'مخدوم جديد', back: true, backTo: 'members', mount: (v, ctx) => memberForm(v, ctx, null) });
  reg('edit-member', { access: 'service', perm: 'editMember', title: 'تعديل المخدوم', back: true, backTo: 'member', mount(v, ctx) { const m = selected && P.getMember(ctx.service.id, selected); if (!m) return go('members'); memberForm(v, ctx, m); } });

  /* ---------- member profile ---------- */
  reg('member', {
    access: 'service', perm: 'viewMembers', title: 'ملف المخدوم', back: true, backTo: 'members',
    mount(v, ctx) {
      const sid = ctx.service.id;
      const m = selected && P.getMember(sid, selected); if (!m) return go('members');
      const del = ['owner', 'supervisor'].includes(ctx.role);
      const cl = P.listClasses(sid).find(c => c.id === m.classId);
      const sv = cl ? (cl.servants || []).filter(s => s.role === 'servant').map(s => s.name).join('، ') : '';
      const as = cl ? (cl.servants || []).filter(s => s.role === 'assistant').map(s => s.name).join('، ') : '';
      const h = A.memberHistory(sid, m.id);
      const num = p => `<span dir="ltr">${esc(p)}</span>`;
      v.innerHTML = `<div class="narrow col" style="gap:14px">
        <section class="pf-hero">${avatar(m, 'xl ring')}<h2>${esc(m.name)}</h2><span class="pf-cls">${icon('cap', 14)} ${esc(m.className || 'استثناء')}</span>
          <div class="pf-code"><small>كود المخدوم الدائم</small><b>${m.code}</b><div class="bars">${barcodeSvg(m.code, 54, 2)}</div></div></section>
        <div class="row">
          <a class="btn grow" href="tel:${m.phone}">${icon('phonecall', 18)} اتصال</a>
          <a class="btn green grow" href="${waLink(m.phone)}" target="_blank" rel="noopener">${icon('msg', 18)} واتساب</a></div>
        <div class="seg" role="tablist"><button class="on" data-tab="info" role="tab">البيانات</button><button data-tab="stats" role="tab">الإحصائيات</button></div>
        <div id="tab-info" class="col" style="gap:14px">
        <section class="card sect-card"><h2>التواصل</h2>${info('phone', 'رقم المخدوم', num(m.phone))}${info('phonecall', 'رقم ولي الأمر', m.parentPhone ? num(m.parentPhone) : '—')}</section>
        <section class="card sect-card"><h2>البيانات الشخصية</h2>${info('cake', 'تاريخ الميلاد', m.birthday ? `${fmtDate(m.birthday)} • ${age(m.birthday)}` : '—')}${info('pin', 'العنوان', esc(m.address))}</section>
        <section class="card sect-card"><h2>النوع</h2><div class="gsel"><button class="gbtn ${m.gender === 'm' ? 'on m' : ''}" data-g="m">ذكر</button><button class="gbtn ${m.gender === 'f' ? 'on f' : ''}" data-g="f">أنثى</button></div><small class="sub">يُحدَّد من الاسم، ويمكنك تصحيحه. البنات لا يدخلن في التوزيعات (قراءات القداس وخدمة الهيكل).</small></section>
        <section class="card sect-card"><h2>الخدمة</h2>${info('cap', 'الفصل', esc(m.className || 'استثناء'))}${sv ? info('user', 'الخادم', esc(sv)) : ''}${as ? info('users', 'الخادم المساعد', esc(as)) : ''}${info('clock', 'تاريخ الإضافة', fmtDate(new Date(m.createdAt).toISOString().slice(0, 10)))}</section>
        ${m.notes ? `<section class="card sect-card"><h2>ملاحظات</h2><p>${esc(m.notes)}</p></section>` : ''}</div>
        <div id="tab-stats" class="col" style="gap:14px" hidden>
        ${h.total ? `<section class="card sect-card"><h2>الحضور</h2><div class="rate"><div class="ring" style="--p:${h.rate}"><b>${h.rate}%</b></div><div class="rate-t"><b>${h.present} من ${h.total} يوم</b><small>نسبة الحضور من كل أيام الخدمة المسجلة</small></div></div>
          <div class="tiles"><div class="tile g"><b>${h.present}</b><small>حضر</small></div><div class="tile r"><b>${h.absent}</b><small>غاب</small></div><div class="tile"><b>${h.streak}</b><small>متتالية</small></div></div></section>
          <section class="card sect-card"><h2>آخر أيام الخدمة</h2><div class="dayrow">${h.days.map(d => `<div class="dchip ${d.present ? 'on' : ''}"><small>${fmtDate(d.date)}</small><span>${icon(d.present ? 'check' : 'x', 14)}</span></div>`).join('')}</div></section>`
          : `<section class="card sect-card"><h2>الحضور</h2><p class="sub">لم يبدأ تسجيل الحضور بعد، وستظهر النسبة هنا بعد أول يوم خدمة.</p></section>`}
        <section class="card sect-card"><h2>التسميع</h2>${h.recs.length ? `<div class="list flat">${h.recs.map(r => `<div class="mrow"><span class="nm">${esc(r.item)}<small>${fmtDate(r.date)}</small></span><span class="tag-pill ${r.result === 'excellent' || r.result === 'good' ? 'green' : 'orange'}">${A.RESULTS[r.result]}</span></div>`).join('')}</div>` : '<p class="sub">لا يوجد تسميع مسجل لهذا المخدوم بعد.</p>'}</section></div>
        <div class="row">${P.can(sid, 'editMember') ? `<button class="btn grow" data-e>${icon('edit', 18)} تعديل</button>` : ''}${del ? `<button class="btn danger grow" data-d>${icon('trash', 18)} حذف</button>` : `<button class="btn glass grow" data-rq>${icon('inbox', 18)} طلب حذف</button>`}</div></div>`;
      $$('[data-g]', v).forEach(b => b.onclick = () => { try { P.setGender(sid, m.id, b.dataset.g); toast('تم الحفظ', 'ok'); go('member'); } catch (e) { toast(e.message, 'bad'); } });
      $$('[data-tab]', v).forEach(b => b.onclick = () => { $$('[data-tab]', v).forEach(x => x.classList.toggle('on', x === b)); $('#tab-info', v).hidden = b.dataset.tab !== 'info'; $('#tab-stats', v).hidden = b.dataset.tab !== 'stats'; });
      const eb = $('[data-e]', v); if (eb) eb.onclick = () => go('edit-member');
      const rq = $('[data-rq]', v); if (rq) rq.onclick = async () => { if (!await confirmSheet({ title: 'طلب حذف المخدوم', text: `سيصل طلب حذف «${esc(m.name)}» إلى المسؤول والأمناء في رسائل الخدمة، ولن يُحذف إلا بموافقتهم.`, ok: 'إرسال الطلب' })) return; try { Cm.requestDelete(sid, m.id); toast('تم إرسال الطلب', 'ok'); } catch (er) { toast(er.message, 'bad'); } };
      const d = $('[data-d]', v); if (d) d.onclick = async () => {
        if (!await confirmSheet({ title: 'حذف المخدوم', text: `سيتم حذف «${esc(m.name)}» وكل سجلات حضوره نهائياً. لا يمكن التراجع.`, ok: 'حذف نهائي', danger: true })) return;
        try { P.deleteMember(sid, m.id); selected = null; toast('تم الحذف', 'ok'); go('members'); } catch (er) { toast(er.message, 'bad'); }
      };
    }
  });
}
