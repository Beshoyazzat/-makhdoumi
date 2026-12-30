// Classes, members list, add/edit member, member profile.
import { $, $$, esc, initial, resizeImage, fmtDate, vName, vPhone } from '../core/util.js';
import { icon } from '../core/icons.js';
import { barcodeSvg } from '../core/barcode.js';
import { field, bindForm, guard, toast, sheet, closeSheet, confirmSheet, empty } from '../core/ui.js';
import * as Cm from '../data/comms.js';
import * as P from '../data/people.js';
import * as A from '../data/attendance.js';
import { openIdCard } from './idcard.js';
import * as Pl from '../data/platform.js';
import { paywall } from '../core/paywall.js';

let selected = null, filterClass = '', query = '', viewMode = 'cards';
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
      const sid = ctx.service.id, classes = P.listClasses(sid), all = P.listMembers(sid, {});
      const last = m => { const h = A.memberHistory(sid, m.id); return h.total ? (h.days[0] && h.days[0].present ? 'present' : 'absent') : 'none'; };
      const st = Object.fromEntries(all.map(m => [m.id, last(m)]));
      const boys = all.filter(m => m.gender === 'm').length, girls = all.filter(m => m.gender === 'f').length;
      const tile = (ic, c, n, t) => `<div class="nv-stat ${c}"><span class="ico ${c}">${icon(ic, 20)}</span><b>${n}</b><small>${t}</small></div>`;
      v.innerHTML = `<div class="nv-page">
        <div class="nv-head"><div><h1>المخدومين</h1><small>${esc(ctx.service.stage || '')}${ctx.service.stage ? ' • ' : ''}${esc(ctx.service.name)}</small></div>${P.can(sid, 'addMember') ? `<button class="btn" data-new>${icon('userplus', 18)} مخدوم جديد</button>` : ''}</div>
        <div class="nv-stats">${tile('users', 'violet', all.length, 'إجمالي المخدومين')}${tile('user', 'sky', boys, 'ذكور')}${tile('heart', 'pink', girls, 'إناث')}${tile('cap', 'green', classes.length, 'الفصول')}</div>
        <div class="nv-bar"><div class="inp nv-search">${icon('search', 18)}<input id="q" type="search" placeholder="ابحث بالاسم أو الكود أو الرقم" value="${esc(query)}" aria-label="بحث"></div>
          <label class="nv-sel"><span>الفصل</span><select id="fc"><option value="">الكل</option>${classes.map(c => `<option value="${c.id}" ${filterClass === c.id ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}<option value="none" ${filterClass === 'none' ? 'selected' : ''}>استثناء</option></select></label>
          <label class="nv-sel"><span>الحالة</span><select id="fs"><option value="">الكل</option><option value="present">حضر آخر يوم</option><option value="absent">غاب آخر يوم</option><option value="none">بدون سجل</option></select></label>
          <label class="nv-sel"><span>النوع</span><select id="fg"><option value="">الكل</option><option value="m">ذكور</option><option value="f">إناث</option></select></label>
          <div class="nv-view" role="group" aria-label="طريقة العرض"><button data-vw="cards" class="${viewMode === 'cards' ? 'on' : ''}" aria-label="بطاقات">${icon('grid', 18)}</button><button data-vw="table" class="${viewMode === 'table' ? 'on' : ''}" aria-label="جدول">${icon('scan', 18)}</button></div></div>
        <div id="cinfo"></div><div id="res"></div></div>`;
      let fs = '', fg = '';
      const list = () => {
        const cl = classes.find(c => c.id === filterClass);
        $('#cinfo', v).innerHTML = cl && cl.servants && cl.servants.length ? `<div class="card slim"><b>${esc(cl.name)}</b><div class="sub">${cl.servants.map(s => `${s.role === 'assistant' ? 'مساعد' : 'خادم'}: ${esc(s.name)}`).join(' • ')}</div></div>` : '';
        const rows = P.listMembers(sid, { q: query, classId: filterClass }).filter(m => (!fs || st[m.id] === fs) && (!fg || m.gender === fg));
        const dot = m => `<i class="nv-dot ${st[m.id]}" title="${{ present: 'حضر آخر يوم', absent: 'غاب آخر يوم', none: 'بدون سجل' }[st[m.id]]}"></i>`;
        $('#res', v).innerHTML = rows.length
          ? `<p class="sub nv-count">${rows.length} مخدوم</p>` + (viewMode === 'table'
            ? `<div class="nv-table"><table><thead><tr><th>المخدوم</th><th>الكود</th><th>الفصل</th><th>الهاتف</th><th>الحالة</th></tr></thead><tbody>${rows.map(m => `<tr data-m="${m.id}" tabindex="0"><td><span class="nv-cell">${avatar(m)}<b>${esc(m.name)}</b></span></td><td><span class="code">${m.code}</span></td><td>${esc(m.className || 'استثناء')}</td><td dir="ltr">${esc(m.phone || '—')}</td><td>${dot(m)}</td></tr>`).join('')}</tbody></table></div>`
            : `<div class="nv-cards">${rows.map(m => `<button class="nv-mcard" data-m="${m.id}">${avatar(m, 'lg')}<b>${esc(m.name)}</b><span class="nv-tag">${icon('cap', 12)} ${esc(m.className || 'استثناء')}</span><span class="code">${m.code}</span>${dot(m)}</button>`).join('')}</div>`)
          : (query || filterClass || fs || fg ? empty('لا نتائج مطابقة', 'جرّب كلمة أخرى أو غيّر الفلاتر.', 'search') : empty('لا يوجد مخدومون بعد', 'اضغط «مخدوم جديد» لإضافة أول مخدوم.', 'users'));
        $$('[data-m]', v).forEach(b => { b.onclick = () => { selected = b.dataset.m; mTab = 'overview'; go('member'); }; b.onkeydown = e => { if (e.key === 'Enter') b.click(); }; });
      };
      $('#q', v).oninput = e => { query = e.target.value; list(); };
      $('#fc', v).onchange = e => { filterClass = e.target.value; list(); };
      $('#fs', v).onchange = e => { fs = e.target.value; list(); };
      $('#fg', v).onchange = e => { fg = e.target.value; list(); };
      $$('[data-vw]', v).forEach(b => b.onclick = () => { viewMode = b.dataset.vw; $$('[data-vw]', v).forEach(x => x.classList.toggle('on', x === b)); list(); });
      const nb = $('[data-new]', v); if (nb) nb.onclick = () => { selected = null; go('add-member'); };
      list();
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
    $('#pf', v).onchange = async e => { const f = e.target.files[0]; if (!f) return; try { photo = await resizeImage(f, 288, true, 0.8); $('#ph', v).innerHTML = `<img src="${photo}" alt="">`; } catch { toast('تعذر قراءة الصورة', 'bad'); } };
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

  /* ---------- member profile: tabs ---------- */
  let mTab = 'overview';
  reg('member', {
    access: 'service', perm: 'viewMembers', title: 'ملف المخدوم', back: true, backTo: 'members',
    mount(v, ctx) {
      const sid = ctx.service.id;
      const m = selected && P.getMember(sid, selected); if (!m) return go('members');
      const del = ['owner', 'supervisor'].includes(ctx.role);
      const cl = P.listClasses(sid).find(c => c.id === m.classId);
      const sv = cl ? (cl.servants || []).filter(s => s.role === 'servant').map(s => s.name).join('، ') : '';
      const as = cl ? (cl.servants || []).filter(s => s.role === 'assistant').map(s => s.name).join('، ') : '';
      const h = A.memberHistory(sid, m.id), rs = A.recitationStats(sid, m.id);
      const num = p => `<span dir="ltr">${esc(p)}</span>`;
      const TABS = [['overview', 'نظرة عامة', 'grid'], ['personal', 'البيانات الشخصية', 'user'], ['contact', 'التواصل', 'phone'], ['service', 'بيانات الخدمة', 'church'], ['att', 'الحضور', 'usercheck'], ['rec', 'التسميع', 'book'], ['stats', 'الإحصائيات', 'chart']];
      const ring = `<div class="rate"><div class="ring" style="--p:${h.rate}"><b>${h.rate}%</b></div><div class="rate-t"><b>${h.present} من ${h.total} يوم</b><small>نسبة الحضور من كل أيام الخدمة المسجلة</small></div></div>`;
      const tiles = `<div class="tiles"><div class="tile g"><b>${h.present}</b><small>حضر</small></div><div class="tile r"><b>${h.absent}</b><small>غاب</small></div><div class="tile"><b>${h.streak}</b><small>متتالية</small></div></div>`;
      const recList = h.recs.length ? `<div class="list flat">${h.recs.map(r => `<div class="mrow"><span class="nm">${esc(r.item)}<small>${fmtDate(r.date)}</small></span><span class="tag-pill ${r.result === 'excellent' || r.result === 'good' ? 'green' : 'orange'}">${A.RESULTS[r.result]}</span></div>`).join('')}</div>` : '<p class="sub">لا يوجد تسميع مسجل لهذا المخدوم بعد.</p>';
      const card = (t, ic, body) => `<section class="card nv-card"><h2><span class="ico violet">${icon(ic, 18)}</span> ${t}</h2>${body}</section>`;
      const pane = {
        overview: `<div class="nv-grid2">${card('الحضور', 'usercheck', h.total ? ring + tiles : '<p class="sub">لم يبدأ تسجيل الحضور بعد، وستظهر النسبة هنا بعد أول يوم خدمة.</p>')}
          ${card('كود المخدوم الدائم', 'scan', `<div class="pf-code flat"><b>${m.code}</b><div class="bars">${barcodeSvg(m.code, 54, 2)}</div></div>`)}
          ${card('الفصل', 'cap', info('cap', 'الفصل', esc(m.className || 'استثناء')) + (sv ? info('user', 'الخادم', esc(sv)) : ''))}
          ${card('آخر تسميع', 'book', rs.last ? `<p><b>${esc(rs.last.item || '')}</b></p><span class="tag-pill green">${A.RESULTS[rs.last.result]}</span><p class="sub">${rs.count} تسميع مسجل</p>` : '<p class="sub">لا يوجد تسميع بعد.</p>')}</div>`,
        personal: `<div class="nv-grid2">${card('البيانات الشخصية', 'user', info('cake', 'تاريخ الميلاد', m.birthday ? `${fmtDate(m.birthday)} • ${age(m.birthday)}` : '—') + info('pin', 'العنوان', esc(m.address)))}
          ${card('النوع', 'users', `<div class="gsel"><button class="gbtn ${m.gender === 'm' ? 'on m' : ''}" data-g="m">ذكر</button><button class="gbtn ${m.gender === 'f' ? 'on f' : ''}" data-g="f">أنثى</button></div><small class="sub">يُحدَّد من الاسم، ويمكنك تصحيحه. البنات لا يدخلن في التوزيعات (قراءات القداس وخدمة الهيكل).</small>`)}
          ${m.notes ? card('ملاحظات', 'edit', `<p>${esc(m.notes)}</p>`) : ''}</div>`,
        contact: `<div class="nv-grid2">${card('بيانات التواصل', 'phone', info('phone', 'رقم المخدوم', num(m.phone)) + info('phonecall', 'رقم ولي الأمر', m.parentPhone ? num(m.parentPhone) : '—'))}
          ${card('تواصل سريع', 'msg', `<div class="row"><a class="btn grow" href="tel:${m.phone}">${icon('phonecall', 18)} اتصال</a><a class="btn green grow" href="${waLink(m.phone)}" target="_blank" rel="noopener">${icon('msg', 18)} واتساب</a></div>${m.parentPhone ? `<div class="row"><a class="btn glass grow" href="tel:${m.parentPhone}">${icon('phonecall', 18)} اتصال بولي الأمر</a></div>` : ''}`)}</div>`,
        service: `<div class="nv-grid2">${card('بيانات الخدمة', 'church', info('cap', 'الفصل', esc(m.className || 'استثناء')) + (sv ? info('user', 'الخادم', esc(sv)) : '') + (as ? info('users', 'الخادم المساعد', esc(as)) : '') + info('clock', 'تاريخ الإضافة', fmtDate(new Date(m.createdAt).toISOString().slice(0, 10))))}</div>`,
        att: h.total ? `<div class="nv-grid2">${card('نسبة الحضور', 'usercheck', ring + tiles)}${card('آخر أيام الخدمة', 'clock', `<div class="dayrow">${h.days.map(d => `<div class="dchip ${d.present ? 'on' : ''}"><small>${fmtDate(d.date)}</small><span>${icon(d.present ? 'check' : 'x', 14)}</span></div>`).join('')}</div>`)}</div>` : card('الحضور', 'usercheck', '<p class="sub">لم يبدأ تسجيل الحضور بعد، وستظهر النسبة هنا بعد أول يوم خدمة.</p>'),
        rec: card('التسميع', 'book', recList),
        stats: `<div class="nv-stats">${[['usercheck', 'green', h.rate + '%', 'نسبة الحضور'], ['check', 'violet', h.present, 'أيام الحضور'], ['x', 'pink', h.absent, 'أيام الغياب'], ['book', 'sky', rs.count, 'مرات التسميع']].map(([i, c, n, t]) => `<div class="nv-stat ${c}"><span class="ico ${c}">${icon(i, 20)}</span><b>${n}</b><small>${t}</small></div>`).join('')}</div>`
      };
      v.innerHTML = `<div class="nv-page mp">
        <section class="mp-top"><span class="avatar xl mp-av">${m.photo ? `<img src="${m.photo}" alt="">` : initial(m.name)}</span><h2>${esc(m.name)}</h2>
          <div class="mp-sub"><span class="nv-tag">${icon('cap', 13)} ${esc(m.className || 'استثناء')}</span><span class="code">${m.code}</span></div>
          <div class="mp-stats"><div><b>${h.total ? h.rate + '%' : '—'}</b><small>نسبة الحضور</small></div><div><b>${h.present}</b><small>حضر</small></div><div><b>${h.absent}</b><small>غاب</small></div></div>
          <div class="mp-act"><a class="mp-b blue" href="tel:${m.phone}" aria-label="اتصال">${icon('phonecall', 20)}<small>اتصال</small></a><a class="mp-b green" href="${waLink(m.phone)}" target="_blank" rel="noopener" aria-label="واتساب">${icon('msg', 20)}<small>واتساب</small></a><button class="mp-b gold" data-id aria-label="إنشاء ID">${icon('scan', 20)}<small>إنشاء ID</small></button>${P.can(sid, 'editMember') ? `<button class="mp-b violet" data-e aria-label="تعديل">${icon('edit', 20)}<small>تعديل</small></button>` : ''}</div></section>
        <div class="nv-tabs" role="tablist">${TABS.map(([k, t, ic]) => `<button role="tab" class="${mTab === k ? 'on' : ''}" data-tab="${k}">${icon(ic, 16)}<span>${t}</span></button>`).join('')}</div>
        <div id="pane">${pane[mTab]}</div>
        <div class="row nv-danger">${del ? `<button class="btn danger" data-d>${icon('trash', 18)} حذف المخدوم</button>` : `<button class="btn glass" data-rq>${icon('inbox', 18)} طلب حذف</button>`}</div></div>`;
      const bind = () => {
        $$('[data-g]', v).forEach(b => b.onclick = () => { try { P.setGender(sid, m.id, b.dataset.g); toast('تم الحفظ', 'ok'); go('member'); } catch (e) { toast(e.message, 'bad'); } });
      };
      bind();
      $$('[data-tab]', v).forEach(b => b.onclick = () => { mTab = b.dataset.tab; $$('[data-tab]', v).forEach(x => x.classList.toggle('on', x === b)); $('#pane', v).innerHTML = pane[mTab]; bind(); });
      const ib = $('[data-id]', v); if (ib) ib.onclick = () => { if (Pl.isMaint('member-id')) return toast('بطاقة ID تحت الصيانة حالياً', 'warn'); if (Pl.isLocked('member-id', sid)) return paywall('member-id', ctx.service.name); openIdCard(m.id); go('member-id'); };
      const eb = $('[data-e]', v); if (eb) eb.onclick = () => go('edit-member');
      const rq = $('[data-rq]', v); if (rq) rq.onclick = async () => { if (!await confirmSheet({ title: 'طلب حذف المخدوم', text: `سيصل طلب حذف «${esc(m.name)}» إلى المسؤول والأمناء في رسائل الخدمة، ولن يُحذف إلا بموافقتهم.`, ok: 'إرسال الطلب' })) return; try { Cm.requestDelete(sid, m.id); toast('تم إرسال الطلب', 'ok'); } catch (er) { toast(er.message, 'bad'); } };
      const d = $('[data-d]', v); if (d) d.onclick = async () => {
        if (!await confirmSheet({ title: 'حذف المخدوم', text: `سيتم حذف «${esc(m.name)}» وكل سجلات حضوره نهائياً. لا يمكن التراجع.`, ok: 'حذف نهائي', danger: true })) return;
        try { P.deleteMember(sid, m.id); selected = null; toast('تم الحذف', 'ok'); go('members'); } catch (er) { toast(er.message, 'bad'); }
      };
    }
  });
}
