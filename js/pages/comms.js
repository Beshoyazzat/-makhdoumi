// Service messages, printable reports, period archive.
import { $, $$, esc, today, fmtDate, fmtTime } from '../core/util.js';
import { icon } from '../core/icons.js';
import { field, toast, sheet, closeSheet, confirmSheet, guard, empty } from '../core/ui.js';
import * as C from '../data/comms.js';
import * as P from '../data/people.js';
import * as S from '../data/services.js';

const REQ = '<i class="req" aria-hidden="true">*</i>';

/** Builds a printable A4-style report. */
function paper(service, title, sub, head, rows, foot = '') {
  return `<article class="paper-doc"><header><h2>${esc(service.name)}</h2><p>${esc(service.church)}</p><h3>${esc(title)}</h3><small>${esc(sub)}</small></header>
    <table><thead><tr><th>#</th>${head.map(h => `<th>${esc(h)}</th>`).join('')}</tr></thead><tbody>${rows.map((r, i) => `<tr><td>${i + 1}</td>${r.map(c => `<td>${esc(c)}</td>`).join('')}</tr>`).join('')}</tbody></table>
    ${foot ? `<p class="foot">${esc(foot)}</p>` : ''}<footer>صدر بتاريخ ${fmtDate(today())} • مخدومي</footer></article>`;
}
function printHtml(html) {
  document.querySelectorAll('#printarea').forEach(x => x.remove());
  const el = document.createElement('div'); el.id = 'printarea'; el.innerHTML = html; document.body.appendChild(el);
  document.documentElement.classList.add('printing');
  const clean = () => { document.documentElement.classList.remove('printing'); el.remove(); window.removeEventListener('afterprint', clean); };
  window.addEventListener('afterprint', clean);
  try { window.print(); } catch { toast('الطباعة غير متاحة هنا. افتح التطبيق في المتصفح مباشرة.', 'warn'); clean(); return; }
  setTimeout(() => { if (document.documentElement.classList.contains('printing')) clean(); }, 1500);
}
const asText = (title, head, rows) => [title, head.join(' | '), ...rows.map(r => r.join(' | '))].join('\n');
function showReport(host, service, { title, sub, head, rows, foot }) {
  const html = paper(service, title, sub, head, rows, foot);
  host.innerHTML = `<div class="row"><button class="btn grow" data-print>${icon('download', 18)} طباعة / حفظ PDF</button><button class="btn glass grow" data-copy>${icon('link', 18)} نسخ كنص</button></div><p class="hint">من نافذة الطباعة اختر «حفظ كـ PDF». لو الطباعة لا تعمل داخل المعاينة، افتح الموقع في المتصفح مباشرة.</p><div class="paper-wrap">${html}</div>`;
  $('[data-print]', host).onclick = () => printHtml(html);
  $('[data-copy]', host).onclick = async () => { try { await navigator.clipboard.writeText(asText(title, head, rows)); toast('تم نسخ التقرير', 'ok'); } catch { toast('تعذر النسخ تلقائياً', 'warn'); } };
}
const attHead = ['الاسم', 'الكود', 'الفصل', 'حضر', 'من', 'النسبة'];
const attRows = rep => rep.rows.map(r => [r.name, r.code, r.className, r.present, r.total, r.pct + '%']);

export function register(reg, go) {
  /* ---------------- messages ---------------- */
  reg('messages', {
    access: 'service', feature: 'notifications', title: 'رسائل الخدمة', back: true, backTo: 'home',
    mount(v, ctx) {
      const sid = ctx.service.id, can = C.canPost(sid);
      const draw = () => {
        const list = C.listMessages(sid);
        v.innerHTML = `<div class="row sb"><p class="sub">${list.length ? `${list.filter(m => m.unread).length} غير مقروءة` : 'إعلانات الخدمة تظهر هنا'}</p>${can ? `<button class="btn sm" data-new>${icon('plus', 16)} رسالة جديدة</button>` : ''}</div>
          ${list.length ? `<div class="list">${list.map(m => `<button class="mrow" data-m="${m.id}"><span class="cls-ic">${icon('inbox', 20)}</span><span class="nm">${esc(m.title)}<small>${esc(m.byName)} • ${esc(m.audienceName)} • ${fmtTime(m.at)}</small></span>${m.unread ? '<span class="tag-pill orange">جديدة</span>' : ''}</button>`).join('')}</div>`
            : empty('لا توجد رسائل', can ? 'اضغط «رسالة جديدة» لإرسال إعلان للفريق أو لفصل محدد.' : 'ستظهر هنا إعلانات مسؤول الخدمة وأمنائها.', 'inbox')}`;
        const nb = $('[data-new]', v); if (nb) nb.onclick = compose;
        $$('[data-m]', v).forEach(b => b.onclick = () => open(list.find(x => x.id === b.dataset.m)));
      };
      const open = m => {
        C.markRead(sid, m.id);
        const s = sheet(`<h3>${esc(m.title)}</h3><p class="sub" style="margin-bottom:10px">${esc(m.byName)} • ${esc(m.audienceName)} • ${fmtTime(m.at)}</p><p style="white-space:pre-wrap;line-height:1.8">${esc(m.body)}</p>${m.mine || S.canManageTeam(sid) ? `<button class="btn danger block" data-del style="margin-top:14px">${icon('trash', 18)} حذف الرسالة</button>` : ''}`, { onClose: draw });
        const d = $('[data-del]', s.el); if (d) d.onclick = async () => { closeSheet(); if (!await confirmSheet({ title: 'حذف الرسالة', text: 'ستُحذف الرسالة للجميع نهائياً.', ok: 'حذف', danger: true })) return; try { C.deleteMessage(sid, m.id); toast('تم الحذف', 'ok'); draw(); } catch (e) { toast(e.message, 'bad'); } };
      };
      const compose = () => {
        const classes = P.listClasses(sid);
        const s = sheet(`<h3>رسالة جديدة</h3><form class="form" novalidate>
          <div class="fld"><label for="au">إلى${REQ}</label><div class="inp">${icon('users', 18)}<select id="au" name="aud"><option value="all">كل الفريق</option>${classes.map(c => `<option value="${c.id}">خدام فصل ${esc(c.name)}</option>`).join('')}</select></div></div>
          ${field({ label: 'العنوان' + REQ, name: 'title', ic: 'edit' })}
          <div class="fld"><label for="bd">الرسالة${REQ}</label><div class="inp"><textarea id="bd" name="body" style="min-height:110px" placeholder="اكتب الإعلان هنا"></textarea></div></div>
          <button class="btn block" type="submit">إرسال</button></form>`);
        $('form', s.el).onsubmit = e => { e.preventDefault(); const el = e.target.elements; guard($('form .btn', s.el), async () => { C.postMessage(sid, { title: el.title.value, body: el.body.value, audience: el.aud.value }); closeSheet(); toast('تم إرسال الرسالة', 'ok'); draw(); }); };
      };
      draw();
    }
  });

  /* ---------------- reports ---------------- */
  reg('reports', {
    access: 'service', perm: 'viewMembers', feature: 'print_pdf', title: 'تقارير PDF', back: true, backTo: 'home',
    mount(v, ctx) {
      const sid = ctx.service.id, classes = P.listClasses(sid); let kind = 'att', cls = '';
      v.innerHTML = `<div class="col" style="gap:14px"><div class="card sect-card"><h2>نوع التقرير</h2><div class="chips"><button class="chipb on" data-k="att">حضور فترة</button><button class="chipb" data-k="mem">قائمة المخدومين</button></div>
        <div id="rng" class="trio" style="margin-top:12px"><div class="fld"><label for="fr">من</label><div class="inp"><input id="fr" type="date" value="${C.firstAttendanceDate(sid)}" max="${today()}"></div></div><div class="fld"><label for="to">إلى</label><div class="inp"><input id="to" type="date" value="${today()}" max="${today()}"></div></div></div>
        ${classes.length > 1 || !ctx.scoped ? `<div class="fld"><label>الفصل</label><div class="chips" id="cc"></div></div>` : ''}
        <button class="btn block" data-go>${icon('chart', 18)} عرض التقرير</button></div><div id="out"></div></div>`;
      const chips = () => { const c = $('#cc', v); if (!c) return; c.innerHTML = [['', 'الكل'], ...classes.map(x => [x.id, x.name]), ...(ctx.scoped ? [] : [['none', 'استثناء']])].map(([k, t]) => `<button class="chipb ${cls === k ? 'on' : ''}" data-c="${k}">${esc(t)}</button>`).join(''); $$('[data-c]', c).forEach(b => b.onclick = () => { cls = b.dataset.c; chips(); }); };
      $$('[data-k]', v).forEach(b => b.onclick = () => { kind = b.dataset.k; $$('[data-k]', v).forEach(x => x.classList.toggle('on', x === b)); $('#rng', v).hidden = kind !== 'att'; });
      $('[data-go]', v).onclick = () => { try {
        const label = cls ? (classes.find(c => c.id === cls) || { name: 'استثناء' }).name : 'كل الفصول';
        if (kind === 'att') { const rep = C.attendanceReport(sid, { from: $('#fr', v).value, to: $('#to', v).value, classId: cls });
          if (!rep.rows.length) return toast('لا يوجد مخدومون في هذا الاختيار', 'warn');
          showReport($('#out', v), ctx.service, { title: 'تقرير الحضور', sub: `${label} • من ${fmtDate(rep.from)} إلى ${fmtDate(rep.to)}`, head: attHead, rows: attRows(rep), foot: `عدد أيام الخدمة المسجلة: ${rep.days} • متوسط الحضور: ${rep.avg}%` });
        } else { const rows = C.membersReport(sid, { classId: cls }); if (!rows.length) return toast('لا يوجد مخدومون في هذا الاختيار', 'warn');
          showReport($('#out', v), ctx.service, { title: 'قائمة المخدومين', sub: `${label} • ${rows.length} مخدوم`, head: ['الاسم', 'الكود', 'الفصل', 'الهاتف', 'ولي الأمر', 'العنوان'], rows: rows.map(r => [r.name, r.code, r.className, r.phone, r.parentPhone || '—', r.address])}); }
        $('#out', v).scrollIntoView({ behavior: 'smooth' });
      } catch (e) { toast(e.message, 'bad'); } };
      $('#rng', v).hidden = false; chips();
    }
  });

  /* ---------------- archive ---------------- */
  reg('archive', {
    access: 'service', team: true, title: 'الأرشيف', back: true, backTo: 'home',
    mount(v, ctx) {
      const sid = ctx.service.id, owner = ctx.role === 'owner';
      const draw = () => {
        const list = C.listArchives(sid);
        v.innerHTML = `<div class="notice green">${icon('shield', 18)}<span>الأرشفة تحفظ نسخة ثابتة من الحضور لفترة محددة. لا يُحذف أي شيء من البيانات الحالية.</span></div>
          <div class="row sb" style="margin-top:12px"><p class="sub">${list.length} أرشيف</p><button class="btn sm" data-new>${icon('plus', 16)} أرشفة فترة</button></div>
          ${list.length ? `<div class="list">${list.map(a => `<button class="mrow" data-a="${a.id}"><span class="cls-ic">${icon('bookmark', 20)}</span><span class="nm">${esc(a.title)}<small>${fmtDate(a.from)} ← ${fmtDate(a.to)} • ${a.report.days} يوم</small></span><span class="chev">${icon('left', 18)}</span></button>`).join('')}</div>` : empty('لا يوجد أرشيف', 'عند نهاية سنة الخدمة اضغط «أرشفة فترة» لحفظ نسخة منها.', 'bookmark')}`;
        $('[data-new]', v).onclick = create;
        $$('[data-a]', v).forEach(b => b.onclick = () => view(list.find(x => x.id === b.dataset.a)));
      };
      const create = () => {
        const y = new Date().getFullYear();
        const s = sheet(`<h3>أرشفة فترة</h3><form class="form" novalidate>${field({ label: 'اسم الأرشيف' + REQ, name: 'title', ic: 'bookmark', value: `سنة الخدمة ${y - 1}/${y}` })}
          <div class="trio"><div class="fld"><label for="af">من</label><div class="inp"><input id="af" name="from" type="date" value="${C.firstAttendanceDate(sid)}"></div></div><div class="fld"><label for="at">إلى</label><div class="inp"><input id="at" name="to" type="date" value="${today()}" max="${today()}"></div></div></div>
          <button class="btn block" type="submit">حفظ الأرشيف</button></form>`);
        $('form', s.el).onsubmit = e => { e.preventDefault(); const el = e.target.elements; guard($('form .btn', s.el), async () => { C.createArchive(sid, { title: el.title.value, from: el.from.value, to: el.to.value }); closeSheet(); toast('تمت الأرشفة', 'ok'); draw(); }); };
      };
      const view = a => {
        const s = sheet(`<h3>${esc(a.title)}</h3><p class="sub">أُنشئ ${fmtTime(a.createdAt)} بواسطة ${esc(a.byName)}</p><div id="rp" style="margin-top:12px"></div>${owner ? `<button class="btn danger block" data-del style="margin-top:12px">${icon('trash', 18)} حذف الأرشيف</button>` : ''}`);
        showReport($('#rp', s.el), ctx.service, { title: a.title, sub: `من ${fmtDate(a.from)} إلى ${fmtDate(a.to)}`, head: attHead, rows: attRows(a.report), foot: `عدد أيام الخدمة: ${a.report.days} • متوسط الحضور: ${a.report.avg}%` });
        const d = $('[data-del]', s.el); if (d) d.onclick = async () => { closeSheet(); if (!await confirmSheet({ title: 'حذف الأرشيف', text: `سيُحذف «${esc(a.title)}» نهائياً ولا يمكن استرجاعه.`, ok: 'حذف نهائي', danger: true })) return; try { C.deleteArchive(sid, a.id); toast('تم الحذف', 'ok'); draw(); } catch (e) { toast(e.message, 'bad'); } };
      };
      draw();
    }
  });
}
