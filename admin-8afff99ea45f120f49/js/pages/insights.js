// Curriculum, birthdays, follow-up, statistics, servant attendance.
import { ring, ringBox, arrow, ratio } from '../core/viz.js';
import * as PP from '../data/people.js';
import * as AA from '../data/attendance.js';
import { $, $$, esc, initial, today, fmtDate, resizeImage } from '../core/util.js';
import { icon } from '../core/icons.js';
import { field, toast, sheet, closeSheet, confirmSheet, guard, empty } from '../core/ui.js';
import * as I from '../data/insights.js';
import * as P from '../data/people.js';
import * as S from '../data/services.js';
import { localPref } from '../data/db.js';
import * as Fl from '../data/files.js';
import { openMember } from './people.js';

const av = m => `<span class="avatar">${m.photo ? `<img src="${m.photo}" alt="">` : initial(m.name)}</span>`;
let statMode = 'week';
const REQ = '<i class="req" aria-hidden="true">*</i>';
const waLink = p => 'https://wa.me/2' + p;
const ago = n => n === 0 ? 'اليوم' : n === 1 ? 'أمس' : n < 11 ? `منذ ${n} أيام` : `منذ ${n} يوماً`;
const toBlobUrl = (dataUrl) => { const [h, b] = dataUrl.split(','); const mime = /:(.*?);/.exec(h)[1]; const bin = atob(b); const a = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) a[i] = bin.charCodeAt(i); return URL.createObjectURL(new Blob([a], { type: mime })); };
const readFile = f => new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result); r.onerror = rej; r.readAsDataURL(f); });

export function register(reg, go) {
  /* ---------------- birthdays ---------------- */
  reg('birthdays', {
    access: 'service', perm: 'viewMembers', feature: 'birthdays', title: 'أعياد الميلاد', back: true, backTo: 'home',
    mount(v, ctx) {
      const list = I.birthdays(ctx.service.id);
      if (!list.length) { v.innerHTML = empty('لا توجد تواريخ ميلاد', 'أضف تاريخ الميلاد في ملف المخدوم لتظهر هنا.', 'cake'); return; }
      const groups = [['اليوم 🎂', r => r.days === 0], ['خلال 7 أيام', r => r.days > 0 && r.days <= 7], ['خلال 30 يوماً', r => r.days > 7 && r.days <= 30], ['لاحقاً', r => r.days > 30]];
      v.innerHTML = groups.map(([t, f]) => { const rows = list.filter(f); return rows.length ? `<section class="sect"><h3>${t.replace(' 🎂', '')}</h3><div class="list">${rows.map(r => `<button class="mrow" data-m="${r.id}">${av(r)}<span class="nm">${esc(r.name)}<small>${esc(r.className || 'استثناء')} • يكمل ${r.turning} سنة</small></span><span class="tag-pill ${r.days === 0 ? 'green' : ''}">${r.days === 0 ? 'اليوم' : r.days === 1 ? 'غداً' : fmtDate(r.next).replace(/ \d{4}$/, '')}</span></button>`).join('')}</div></section>` : ''; }).join('');
      $$('[data-m]', v).forEach(b => b.onclick = () => { openMember(b.dataset.m); go('member'); });
    }
  });

  /* ---------------- follow-up ---------------- */
  reg('followup', {
    access: 'service', perm: 'viewMembers', feature: 'followup', title: 'افتقاد المخدومين', back: true, backTo: 'home',
    mount(v, ctx) {
      const sid = ctx.service.id, canLog = S.can(sid, 'attendance');
      const draw = () => {
        const days = +localPref.get('fu_days_' + sid, '14');
        const r = I.followups(sid, days);
        const head = `<div class="card sect-card"><h2>الغياب لمدة</h2><div class="chips">${[7, 14, 21, 30].map(d => `<button class="chipb ${d === days ? 'on' : ''}" data-d="${d}">${d} يوماً أو أكثر</button>`).join('')}</div></div>`;
        v.innerHTML = head + (!r.started ? empty('لم يبدأ تسجيل الحضور', 'يظهر الافتقاد بعد تسجيل أول حضور من صفحة الحضور.', 'heart')
          : r.rows.length ? `<p class="sub">${r.rows.length} مخدوم يحتاج افتقاد</p><div class="list">${r.rows.map(m => { const recent = m.lastLog && Date.now() - m.lastLog.at < 7 * 864e5; return `<div class="fu"><button class="mrow" data-m="${m.id}">${av(m)}<span class="nm">${esc(m.name)}<small>${m.never ? 'لم يحضر بعد' : 'آخر حضور ' + ago(m.since)} • ${esc(m.className || 'استثناء')}</small></span>${recent ? `<span class="tag-pill green">تم افتقاده</span>` : `<span class="tag-pill red">${m.since} يوم</span>`}</button>
            <div class="fu-acts"><a class="btn glass sm" href="tel:${m.phone}">${icon('phonecall', 15)} اتصال</a><a class="btn glass sm" href="${waLink(m.phone)}" target="_blank" rel="noopener">${icon('msg', 15)} واتساب</a>${canLog ? `<button class="btn sm" data-log="${m.id}">${icon('check', 15)} تم الافتقاد</button>` : ''}</div>${m.lastLog ? `<small class="sub">آخر افتقاد: ${I.HOW[m.lastLog.how]} ${ago(Math.floor((Date.now() - m.lastLog.at) / 864e5))}${m.lastLog.note ? ' — ' + esc(m.lastLog.note) : ''}</small>` : ''}</div>`; }).join('')}</div>`
          : empty('لا أحد يحتاج افتقاد', `كل المخدومين حضروا خلال آخر ${days} يوماً.`, 'heart'));
        $$('[data-d]', v).forEach(b => b.onclick = () => { localPref.set('fu_days_' + sid, b.dataset.d); draw(); });
        $$('[data-m]', v).forEach(b => b.onclick = () => { openMember(b.dataset.m); go('member'); });
        $$('[data-log]', v).forEach(b => b.onclick = () => {
          let how = 'call';
          const s = sheet(`<h3>تسجيل افتقاد</h3><form class="form" novalidate><div class="fld"><label>الطريقة</label><div class="chips">${Object.entries(I.HOW).map(([k, t]) => `<button type="button" class="chipb ${k === how ? 'on' : ''}" data-h="${k}">${t}</button>`).join('')}</div></div>
            <div class="fld"><label for="fn">ملاحظة (اختياري)</label><div class="inp"><textarea id="fn" name="note" style="min-height:64px"></textarea></div></div><button class="btn block" type="submit">حفظ</button></form>`);
          $$('[data-h]', s.el).forEach(x => x.onclick = () => { how = x.dataset.h; $$('[data-h]', s.el).forEach(y => y.classList.toggle('on', y === x)); });
          $('form', s.el).onsubmit = e => { e.preventDefault(); guard($('form .btn', s.el), async () => { I.logFollowup(sid, b.dataset.log, { how, note: e.target.elements.note.value }); closeSheet(); toast('تم تسجيل الافتقاد', 'ok'); draw(); }); };
        });
      };
      draw();
    }
  });

  /* ---------------- statistics ---------------- */
  reg('stats', {
    access: 'service', perm: 'viewMembers', feature: 'stats', title: 'الإحصائيات', back: true, backTo: 'home',
    mount(v, ctx) {
      const st = I.stats(ctx.service.id, 12), isM = statMode === 'month', bk = isM ? st.months : st.buckets;
      if (!st.sessions && !st.buckets.some(b => b.sessions) && !st.months.some(b => b.sessions)) { v.innerHTML = empty('لا توجد أيام خدمة محسوبة بعد', 'تُحسب الإحصائيات من أيام الخدمة التي حددتها لخدمتك، وتظهر هنا بعد مرور أول يوم خدمة.', 'chart'); return; }
      const rated = bk.filter(b => b.rate != null), lastR = rated[rated.length - 1], prevR = rated[rated.length - 2];
      const delta = lastR && prevR ? lastR.rate - prevR.rate : null;
      let boys = 0, girls = 0, todayN = 0, tot = st.total;
      try { const ms = PP.listMembers(ctx.service.id, {}); boys = ms.filter(m => m.gender === 'm').length; girls = ms.filter(m => m.gender === 'f').length; todayN = Object.keys(AA.dayRecords(ctx.service.id, today())).length; } catch { /* no permission */ }
      const vis = `<section class="vz-hero">${ring(st.avg || 0, { size: 110 })}<div class="t"><b>متوسط الحضور</b><span>${arrow(delta)} <small>مقارنة بالفترة السابقة</small></span><small>${st.sessions} يوم خدمة محسوب</small></div></section>
        <div class="vz-row">${ringBox(tot ? Math.round(todayN / tot * 100) : 0, { label: 'حضور اليوم', sub: todayN + ' من ' + tot, color: 'var(--green)' })}${ringBox(lastR ? lastR.rate : 0, { label: 'آخر فترة', sub: lastR ? 'نسبة الحضور' : 'لا بيانات', color: 'var(--cyan)' })}</div>
        ${boys + girls ? `<section class="card sect-card"><h2>نسبة الذكور والإناث</h2>${ratio([{ v: boys, label: 'ذكور', color: '#3b82f6' }, { v: girls, label: 'إناث', color: '#ec4899' }])}</section>` : ''}`;
      const W = 340, H = 170, pl = 30, pb = 26, pt = 14, bw = (W - pl) / bk.length;
      const bars = bk.map((b, i) => { const h = b.rate == null ? 0 : (H - pb - pt) * b.rate / 100, x = pl + i * bw + 4, y = H - pb - h; const d = new Date(b.from + 'T00:00:00');
        return `<rect x="${x}" y="${y}" width="${bw - 8}" height="${Math.max(h, b.rate == null ? 0 : 2)}" rx="4" class="bar"/>${b.rate != null ? `<text x="${x + (bw - 8) / 2}" y="${y - 3}" class="val" text-anchor="middle">${b.rate}</text>` : ''}<text x="${x + (bw - 8) / 2}" y="${H - 8}" class="lbl" text-anchor="middle">${b.label || d.getDate() + '/' + (d.getMonth() + 1)}</text>`; }).join('');
      const grid = [0, 50, 100].map(g => { const y = H - pb - (H - pb - pt) * g / 100; return `<line x1="${pl}" x2="${W}" y1="${y}" y2="${y}" class="gl"/><text x="${pl - 4}" y="${y + 3}" class="lbl" text-anchor="end">${g}</text>`; }).join('');
      v.innerHTML = `<div class="stats"><div class="stat"><b>${st.avg}%</b><small>متوسط الحضور</small></div><div class="stat"><b>${st.sessions}</b><small>يوم خدمة محسوب</small></div><div class="stat"><b>${st.total}</b><small>مخدوم</small></div></div>
        ${vis}
        <div class="chips"><button class="chipb ${isM ? '' : 'on'}" data-sm="week">أسبوعي</button><button class="chipb ${isM ? 'on' : ''}" data-sm="month">شهري</button></div>
        <section class="card sect-card"><h2>نسبة الحضور (${isM ? 'آخر 6 شهور' : 'آخر 12 أسبوعاً'})</h2><svg viewBox="0 0 ${W} ${H}" class="chart" role="img" aria-label="رسم بياني لنسبة الحضور الأسبوعية">${grid}${bars}</svg><small class="sub">${isM ? 'كل عمود شهر' : 'كل عمود أسبوع (تاريخ أول يوم فيه)'}. تُحسب أيام الخدمة المحددة فقط، والغياب فيها يُحسب لمن لم يُسجَّل.${st.extra ? ` يوجد ${st.extra} حضور في أيام استثنائية لا تدخل في النسبة.` : ''}</small></section>
        ${st.classes.length ? `<section class="card sect-card"><h2>الفصول</h2>${st.classes.map(c => `<div class="bar-row"><span>${esc(c.name)}<small> • ${c.members} مخدوم</small></span><div class="track"><i style="width:${c.rate || 0}%"></i></div><b>${c.rate == null ? '—' : c.rate + '%'}</b></div>`).join('')}</section>` : ''}
        <section class="card sect-card"><h2>الأكثر التزاماً</h2>${st.top.length ? st.top.map((m, i) => `<div class="info"><span class="ic-chip">${i + 1}</span><div><b>${esc(m.name)}</b><small>${m.n} حضور</small></div></div>`).join('') : '<p class="sub">لا توجد بيانات</p>'}</section>
        <section class="card sect-card"><h2>الأقل حضوراً</h2>${st.low.map(m => `<div class="info"><span class="ic-chip">${icon('user', 16)}</span><div><b>${esc(m.name)}</b><small>${m.n} حضور</small></div></div>`).join('')}</section>`;
      $$('[data-sm]', v).forEach(b => b.onclick = () => { statMode = b.dataset.sm; go('stats'); });
    }
  });

  /* ---------------- servant attendance ---------------- */
  reg('servant-att', {
    access: 'service', feature: 'servants', title: 'حضور الخدام', back: true, backTo: 'home',
    mount(v, ctx) {
      const sid = ctx.service.id, manage = S.canManageTeam(sid); let day = today(), tab = 'day';
      const draw = () => {
        if (tab === 'day') {
          const rows = I.servantDay(sid, day), n = rows.filter(r => r.rec).length;
          v.innerHTML = `<div class="card day-card"><div class="row sb"><div><small>التاريخ</small><div class="datepick"><input id="day" type="date" value="${day}" max="${today()}"></div></div><div class="counts"><span class="cnt g"><b>${n}</b><small>حاضر</small></span><span class="cnt"><b>${rows.length}</b><small>الفريق</small></span></div></div></div>
            <div class="chips"><button class="chipb on" data-t="day">اليوم المحدد</button><button class="chipb" data-t="stat">آخر 12 أسبوعاً</button></div>
            <div class="list">${rows.map(r => `<div class="mrow att ${r.rec ? 'on' : ''}">${av(r)}<span class="nm">${esc(r.name)}<small>${S.ROLES[r.role]}</small></span>${r.rec ? (manage ? `<button class="tick" data-off="${r.userId}" aria-label="إلغاء">${icon('check', 18)}</button>` : `<span class="tick">${icon('check', 18)}</span>`) : (manage || r.userId === ctx.user.id ? `<button class="tick" data-on="${r.userId}" aria-label="تسجيل حضور">${icon('plus', 18)}</button>` : '<span class="tick"></span>')}</div>`).join('')}</div>`;
          $('#day', v).onchange = e => { day = e.target.value || today(); draw(); };
          $$('[data-on]', v).forEach(b => b.onclick = () => { try { I.setServantPresent(sid, day, b.dataset.on, true); toast('تم تسجيل الحضور', 'ok'); } catch (e) { toast(e.message, 'bad'); } draw(); });
          $$('[data-off]', v).forEach(b => b.onclick = () => { try { I.setServantPresent(sid, day, b.dataset.off, false); } catch (e) { toast(e.message, 'bad'); } draw(); });
        } else {
          const rows = I.servantStats(sid, 12);
          v.innerHTML = `<div class="chips"><button class="chipb" data-t="day">اليوم المحدد</button><button class="chipb on" data-t="stat">آخر 12 أسبوعاً</button></div>
            ${rows[0] && rows[0].days ? `<div class="card sect-card"><h2>الحضور خلال آخر 12 أسبوعاً</h2><small class="sub">${rows[0].days} يوم خدمة مسجّل للخدام</small>${rows.map(r => `<div class="bar-row"><span>${esc(r.name)}</span><div class="track"><i style="width:${Math.round(r.n / r.days * 100)}%"></i></div><b>${r.n}/${r.days}</b></div>`).join('')}</div>` : empty('لا توجد بيانات', 'سجّل حضور الخدام ليظهر الملخص هنا.', 'usercheck')}`;
        }
        $$('[data-t]', v).forEach(b => b.onclick = () => { tab = b.dataset.t; draw(); });
      };
      draw();
    }
  });

  /* ---------------- curriculum ---------------- */
  reg('curriculum', {
    access: 'service', perm: 'viewMembers', feature: 'curriculum', title: 'المنهج', back: true, backTo: 'home',
    mount(v, ctx) {
      const sid = ctx.service.id, editor = ['owner', 'supervisor', 'assistant'].includes(ctx.role), canDel = ['owner', 'supervisor'].includes(ctx.role);
      let cls = '';
      const classes = P.listClasses(sid);
      const IC = { text: 'bookmark', image: 'image', pdf: 'book', audio: 'bell', video: 'camera', doc: 'bookmark' };
      const draw = () => {
        const list = I.listCurriculum(sid, cls);
        v.innerHTML = `<div class="row sb"><p class="sub">${list.length} درس</p>${editor ? `<button class="btn sm" data-new>${icon('plus', 16)} درس جديد</button>` : ''}</div>
          <div class="chips">${[['', 'الكل'], ['all', 'كل الفصول'], ...classes.map(c => [c.id, c.name])].map(([k, t]) => `<button class="chipb ${cls === k ? 'on' : ''}" data-c="${k}">${esc(t)}</button>`).join('')}</div>
          ${list.length ? `<div class="list">${list.map(x => `<button class="mrow" data-id="${x.id}"><span class="cls-ic">${icon(IC[x.kind], 22)}</span><span class="nm">${esc(x.title)}<small>${I.KINDS[x.kind]} • ${esc(x.className)}${x.date ? ' • ' + fmtDate(x.date) : ''}</small></span><span class="chev">${icon('left', 18)}</span></button>`).join('')}</div>` : empty('لا يوجد منهج بعد', editor ? 'اضغط «درس جديد» لإضافة نص أو صورة أو PDF أو صوت.' : 'سيظهر هنا ما يضيفه المسؤولون.', 'bookmark')}`;
        $$('[data-c]', v).forEach(b => b.onclick = () => { cls = b.dataset.c; draw(); });
        const n = $('[data-new]', v); if (n) n.onclick = () => form();
        $$('[data-id]', v).forEach(b => b.onclick = () => view(list.find(x => x.id === b.dataset.id)));
      };
      const view = x => {
        const big = x.storage && x.storage.path, sz = big ? ` (${Fl.human(x.storage.size)})` : '';
        const body = x.kind === 'text' ? `<p style="white-space:pre-wrap;line-height:1.9">${esc(x.text)}</p>` : x.kind === 'image' ? `<img src="${x.file}" alt="${esc(x.title)}" style="width:100%;border-radius:16px">`
          : big ? `<div id="mv" class="col" style="gap:10px"><p class="sub">جاري تجهيز الملف...</p></div>`
          : x.kind === 'audio' ? `<audio controls src="${x.file}" style="width:100%"></audio>` : `<button class="btn block" data-open>${icon('book', 18)} فتح الملف (${esc(x.fileName || 'PDF')})</button>`;
        const s = sheet(`<h3>${esc(x.title)}</h3><p class="sub" style="margin-bottom:10px">${esc(x.className)}${x.date ? ' • ' + fmtDate(x.date) : ''}</p>${body}${editor ? `<div class="row" style="margin-top:14px"><button class="btn glass grow" data-e>${icon('edit', 16)} تعديل</button>${canDel ? `<button class="btn danger grow" data-d>${icon('trash', 16)} حذف</button>` : ''}</div>` : ''}`);
        if (big) Fl.url(x.storage.path).then(u => { const m = $('#mv', s.el); if (!m) return;
          m.innerHTML = (x.kind === 'video' ? `<video controls playsinline preload="metadata" src="${u}" style="width:100%;border-radius:14px;background:#000"></video>` : x.kind === 'audio' ? `<audio controls preload="metadata" src="${u}" style="width:100%"></audio>` : '')
            + `<a class="btn block" target="_blank" rel="noopener" href="${u}">${icon('book', 18)} فتح ${esc(x.fileName || 'الملف')}${sz}</a><button class="btn glass block" data-dl>${icon('download', 18)} تحميل</button>`;
          const dl = $('[data-dl]', m); if (dl) dl.onclick = async () => { try { const d = await Fl.url(x.storage.path, true); const a = document.createElement('a'); a.href = d; a.download = x.fileName || 'file'; document.body.appendChild(a); a.click(); a.remove(); } catch (er) { toast(er.message, 'bad'); } };
        }).catch(() => { const m = $('#mv', s.el); if (m) m.innerHTML = '<p class="sub">تعذر فتح الملف الآن، تأكد من الاتصال</p>'; });
        const o = $('[data-open]', s.el); if (o) o.onclick = () => { try { const u = toBlobUrl(x.file); const w = window.open(u, '_blank'); if (!w) toast('المعاينة لا تسمح بفتح الملف. يعمل بعد النشر على موقعك.', 'warn'); } catch { toast('تعذر فتح الملف', 'bad'); } };
        const e = $('[data-e]', s.el); if (e) e.onclick = () => { closeSheet(); form(x); };
        const d = $('[data-d]', s.el); if (d) d.onclick = async () => { closeSheet(); if (!await confirmSheet({ title: 'حذف الدرس', text: `سيتم حذف «${esc(x.title)}». لا يمكن التراجع.`, ok: 'حذف', danger: true })) return; try { I.deleteCurriculum(sid, x.id); if (x.storage) Fl.remove(x.storage.path).catch(() => {}); toast('تم الحذف', 'ok'); draw(); } catch (er) { toast(er.message, 'bad'); } };
      };
      const form = (x = {}) => {
        let kind = x.kind || 'text', file = null, fileName = '', storage = null, busy = null;
        const s = sheet(`<h3>${x.id ? 'تعديل الدرس' : 'درس جديد'}</h3><form class="form" novalidate>${field({ label: 'عنوان الدرس' + REQ, name: 'title', value: x.title || '', ic: 'bookmark' })}
          <div class="fld"><label>نوع المحتوى</label><div class="chips">${Object.entries(I.KINDS).map(([k, t]) => `<button type="button" class="chipb ${k === kind ? 'on' : ''}" data-k="${k}">${t}</button>`).join('')}</div></div>
          <div id="kb"></div>
          <div class="fld"><label for="cl">الفصل</label><div class="inp">${icon('cap', 18)}<select id="cl" name="classId"><option value="">كل الفصول</option>${classes.map(c => `<option value="${c.id}" ${x.classId === c.id ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}</select></div></div>
          <div class="fld"><label for="dt">تاريخ الدرس (اختياري)</label><div class="inp"><input id="dt" name="date" type="date" value="${x.date || ''}"></div></div>
          <button class="btn block" type="submit">حفظ</button></form>`);
        const ACC = { image: 'image/*', pdf: 'application/pdf', audio: 'audio/*', video: 'video/*', doc: '.doc,.docx,.xls,.xlsx,.ppt,.pptx,.txt,.zip,.rar' };
        const kb = () => { const big = I.BIG.includes(kind);
          $('#kb', s.el).innerHTML = kind === 'text' ? `<div class="fld"><label for="tx">نص الدرس${REQ}</label><div class="inp"><textarea id="tx" name="text" style="min-height:120px">${esc(x.text || '')}</textarea></div></div>` : `<div class="fld"><label for="fl">الملف${REQ}</label><div class="inp"><input id="fl" type="file" accept="${ACC[kind]}"></div><span class="hint">${x.id && x.kind === kind ? 'اتركه فارغاً للإبقاء على الملف الحالي. ' : ''}${big ? 'بدون حد من التطبيق — الحد هو ما تسمح به خطة التخزين في السيرفر. الملفات الكبيرة تُرفع على أجزاء وتكمل لو انقطع النت.' : 'الصور تُصغَّر تلقائياً.'}</span><div id="up" hidden><div class="bar"><i id="upb" style="width:0%"></i></div><small id="upt"></small> <button type="button" class="chipb" id="upc">إلغاء</button></div></div>`;
          const f = $('#fl', s.el); if (f) f.onchange = async e => { const fl = e.target.files[0]; if (!fl) return;
            try {
              if (kind === 'image') { file = await resizeImage(fl, 1400, false, 0.8); fileName = fl.name; return; }
              if (!Fl.available()) { toast('رفع الملفات يحتاج اتصالاً بالإنترنت', 'bad'); e.target.value = ''; return; }
              const up = $('#up', s.el), bar = $('#upb', s.el), tx = $('#upt', s.el), ac = new AbortController(); busy = ac; up.hidden = false; storage = null; $('form .btn[type=submit]', s.el).disabled = true;
              $('#upc', s.el).onclick = () => ac.abort();
              try { const r = await Fl.upload(sid, fl, p => { bar.style.width = Math.round(p * 100) + '%'; tx.textContent = Math.round(p * 100) + '% من ' + Fl.human(fl.size); }, ac.signal); storage = r; fileName = fl.name; tx.textContent = 'تم رفع ' + Fl.human(fl.size); toast('تم رفع الملف', 'ok'); }
              catch (er) { toast(er.message, 'bad'); e.target.value = ''; up.hidden = true; }
              busy = null; $('form .btn[type=submit]', s.el).disabled = false;
            } catch { toast('تعذر قراءة الملف', 'bad'); } }; };
        $$('[data-k]', s.el).forEach(b => b.onclick = () => { kind = b.dataset.k; file = null; storage = null; $$('[data-k]', s.el).forEach(y => y.classList.toggle('on', y === b)); kb(); });
        kb();
        $('form', s.el).onsubmit = e => { e.preventDefault(); const el = e.target.elements; guard($('form .btn[type=submit]', s.el), async () => { if (busy) return toast('انتظر انتهاء رفع الملف', 'warn'); I.saveCurriculum(sid, { id: x.id, kind, title: el.title.value, text: el.text ? el.text.value : '', classId: el.classId.value, date: el.date.value, file, fileName, storage }); if (storage && x.storage && x.storage.path !== storage.path) Fl.remove(x.storage.path).catch(() => {}); closeSheet(); toast('تم الحفظ', 'ok'); draw(); }); };
      };
      draw();
    }
  });
}
