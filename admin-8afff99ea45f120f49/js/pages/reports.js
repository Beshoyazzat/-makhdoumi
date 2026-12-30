// Reports & export: choose a report, choose who and which columns, then download a real XLSX / PDF file or print.
import { $, $$, esc, today, fmtDate, download, normAr } from '../core/util.js';
import { icon } from '../core/icons.js';
import { toast, guard } from '../core/ui.js';
import { makeXlsx } from '../core/xlsx.js';
import { reportPdf } from '../core/tablepdf.js';
import * as DB from '../data/db.js';
import * as P from '../data/people.js';
import * as A from '../data/attendance.js';
import * as C from '../data/comms.js';
import * as S from '../data/services.js';

const addDays = (iso, n) => { const d = new Date(iso + 'T12:00:00'); d.setDate(d.getDate() + n); return d.toISOString().slice(0, 10); };
const lastFriday = () => { let d = addDays(today(), -1); while (new Date(d + 'T12:00:00').getDay() !== 5) d = addDays(d, -1); return d; };
const TYPES = [
  { k: 'abs_today', t: 'غياب اليوم', ic: 'x', people: true },
  { k: 'abs_fri', t: 'غياب الجمعة السابقة', ic: 'x', people: true },
  { k: 'att', t: 'الحضور', ic: 'usercheck', people: true, range: true },
  { k: 'rec', t: 'التسميع', ic: 'book', people: true, range: true },
  { k: 'members', t: 'بيانات المخدومين', ic: 'users', people: true },
  { k: 'servants', t: 'بيانات الخدام', ic: 'user' },
  { k: 'classes', t: 'بيانات الفصول', ic: 'cap' },
  { k: 'service', t: 'تقرير الخدمة', ic: 'church' },
  { k: 'stats', t: 'تقرير الإحصائيات', ic: 'chart' }
];
const COLS = {
  abs_today: [['name', 'الاسم'], ['code', 'الكود'], ['className', 'الفصل'], ['phone', 'رقم الهاتف'], ['parentPhone', 'رقم ولي الأمر']],
  att: [['name', 'الاسم'], ['code', 'الكود'], ['className', 'الفصل'], ['phone', 'رقم الهاتف'], ['present', 'مرات الحضور'], ['total', 'أيام الخدمة'], ['pct', 'نسبة الحضور %']],
  rec: [['date', 'التاريخ'], ['name', 'الاسم'], ['code', 'الكود'], ['className', 'الفصل'], ['item', 'المسمَّع'], ['result', 'النتيجة'], ['note', 'ملاحظات']],
  members: [['name', 'الاسم'], ['code', 'الكود'], ['phone', 'رقم الهاتف'], ['className', 'الفصل'], ['stage', 'المرحلة'], ['birthday', 'تاريخ الميلاد'], ['parentPhone', 'رقم ولي الأمر'], ['address', 'العنوان'], ['gender', 'النوع'], ['servant', 'الخادم'], ['addedAt', 'تاريخ الإضافة']],
  servants: [['name', 'الاسم'], ['role', 'الدور'], ['phone', 'رقم الهاتف'], ['joinedAt', 'تاريخ الانضمام']],
  classes: [['name', 'الفصل'], ['count', 'عدد المخدومين'], ['servants', 'الخدام'], ['assistants', 'الخدام المساعدون']],
  service: [['key', 'البند'], ['value', 'القيمة']],
  stats: [['name', 'الفصل'], ['count', 'المخدومون'], ['sessions', 'أيام الخدمة'], ['avg', 'متوسط الحضور %'], ['rec', 'مرات التسميع']]
};
COLS.abs_fri = COLS.abs_today;
const DEFAULT_OFF = { members: ['address', 'gender', 'servant', 'addedAt'] };

export function register(reg, go) {
  reg('reports', {
    access: 'service', perm: 'viewMembers', feature: 'print_pdf', title: 'التقارير والتصدير', back: true, backTo: 'home',
    mount(v, ctx) {
      const sid = ctx.service.id, svc = ctx.service, classes = P.listClasses(sid);
      const st = { type: 'members', mode: 'all', classId: '', picked: [], from: C.firstAttendanceDate(sid), to: today(), fmt: 'xlsx', cols: {}, q: '' };
      const allMembers = () => P.listMembers(sid);
      const colsOf = () => { const t = st.type; if (!st.cols[t]) st.cols[t] = Object.fromEntries(COLS[t].map(([k]) => [k, !(DEFAULT_OFF[t] || []).includes(k)])); return st.cols[t]; };
      const T = () => TYPES.find(x => x.k === st.type);

      /* ---------- data builders: real rows from the database ---------- */
      const scope = () => { const ms = allMembers();
        if (st.mode === 'class') return ms.filter(m => st.classId === 'none' ? !m.classId : m.classId === st.classId);
        if (st.mode === 'people') return ms.filter(m => st.picked.includes(m.id));
        return ms; };
      const servantOf = m => { const c = classes.find(x => x.id === m.classId); return c ? (c.servants || []).filter(s => s.role === 'servant').map(s => s.name).join('، ') : ''; };
      const label = () => st.mode === 'all' ? 'كل المخدومين' : st.mode === 'class' ? 'فصل ' + ((classes.find(c => c.id === st.classId) || {}).name || 'استثناء') : `${st.picked.length} من المخدومين المختارين`;
      function build() {
        const t = st.type, ms = scope(), lines = [svc.church + ' • ' + svc.name]; let rows = [], title = T().t, foot = '';
        if (T().people && !ms.length) throw new Error(st.mode === 'people' ? 'اختر شخصاً واحداً على الأقل' : 'لا يوجد مخدومون في هذا الاختيار');
        if (t === 'abs_today' || t === 'abs_fri') {
          const date = t === 'abs_today' ? today() : lastFriday(), rec = A.dayRecords(sid, date);
          if (!A.dayInfo(sid, date).records) throw new Error('لا يوجد تسجيل حضور في ' + fmtDate(date) + '، لذلك لا يمكن حساب الغياب');
          rows = ms.filter(m => !rec[m.id]).map(m => ({ name: m.name, code: m.code, className: m.className, phone: m.phone, parentPhone: m.parentPhone || '' }));
          lines.push(`${A.weekdayName(date)} ${fmtDate(date)} • ${label()}`); foot = `عدد الغائبين: ${rows.length} من ${ms.length}`;
        } else if (t === 'att') {
          const rep = C.attendanceReport(sid, { from: st.from, to: st.to }), ids = new Set(ms.map(m => m.id)), by = Object.fromEntries(ms.map(m => [m.name + '|' + m.code, 1]));
          rows = rep.rows.filter(r => by[r.name + '|' + r.code]).map(r => ({ ...r })); lines.push(`من ${fmtDate(st.from)} إلى ${fmtDate(st.to)} • ${label()}`); foot = `أيام الخدمة المسجلة: ${rep.days}`; void ids;
        } else if (t === 'rec') {
          const ids = Object.fromEntries(ms.map(m => [m.id, m]));
          rows = DB.get().recitation.filter(r => r.serviceId === sid && ids[r.memberId] && r.date >= st.from && r.date <= st.to).sort((a, b) => b.date.localeCompare(a.date))
            .map(r => ({ date: fmtDate(r.date), name: ids[r.memberId].name, code: ids[r.memberId].code, className: ids[r.memberId].className, item: r.item, result: A.RESULTS[r.result] || '', note: r.note || '' }));
          lines.push(`من ${fmtDate(st.from)} إلى ${fmtDate(st.to)} • ${label()}`);
        } else if (t === 'members') {
          rows = ms.map(m => ({ name: m.name, code: m.code, phone: m.phone, className: m.className, stage: svc.stage || '', birthday: m.birthday ? fmtDate(m.birthday) : '', parentPhone: m.parentPhone || '', address: m.address || '', gender: m.gender === 'f' ? 'أنثى' : 'ذكر', servant: servantOf(m), addedAt: m.createdAt ? fmtDate(new Date(m.createdAt).toISOString().slice(0, 10)) : '' }));
          lines.push(label()); foot = `عدد المخدومين: ${rows.length}`;
        } else if (t === 'servants') {
          rows = S.team(sid).map(u => ({ name: u.name, role: S.ROLES[u.role] || u.role, phone: u.phone || '', joinedAt: u.joinedAt ? fmtDate(new Date(u.joinedAt).toISOString().slice(0, 10)) : '' })); foot = `عدد الخدام: ${rows.length}`;
        } else if (t === 'classes') {
          rows = classes.map(c => ({ name: c.name, count: c.count, servants: (c.servants || []).filter(s => s.role === 'servant').map(s => s.name).join('، '), assistants: (c.servants || []).filter(s => s.role === 'assistant').map(s => s.name).join('، ') }));
          foot = `عدد الفصول: ${rows.length}`;
        } else if (t === 'service') {
          const d = DB.get(), all = allMembers(), days = A.sessionDates(sid), rep = C.attendanceReport(sid, { from: C.firstAttendanceDate(sid), to: today() });
          const kv = [['اسم الخدمة', svc.name], ['الكنيسة', svc.church], ['المرحلة', svc.stage || '—'], ['أيام الخدمة', (svc.days || []).join('، ') || '—'], ['تاريخ إنشاء الخدمة', svc.createdAt ? fmtDate(new Date(svc.createdAt).toISOString().slice(0, 10)) : '—'],
            ['عدد المخدومين', all.length], ['عدد الخدام', S.team(sid).length], ['عدد الفصول', classes.length], ['أيام الخدمة المسجلة', days.length], ['متوسط الحضور', rep.avg + '%'], ['عدد التسميعات', d.recitation.filter(r => r.serviceId === sid).length]];
          rows = kv.map(([key, value]) => ({ key, value }));
        } else if (t === 'stats') {
          const all = allMembers(), rep = C.attendanceReport(sid, { from: C.firstAttendanceDate(sid), to: today() }), rec = DB.get().recitation.filter(r => r.serviceId === sid);
          rows = classes.map(c => { const mem = all.filter(m => m.classId === c.id), rr = rep.rows.filter(r => r.className === c.name);
            return { name: c.name, count: mem.length, sessions: rep.days, avg: rr.length ? Math.round(rr.reduce((a, r) => a + r.pct, 0) / rr.length) : 0, rec: rec.filter(r => mem.some(m => m.id === r.memberId)).length }; });
          lines.push(`من ${fmtDate(C.firstAttendanceDate(sid))} إلى ${fmtDate(today())}`); foot = `متوسط الحضور العام: ${rep.avg}%`;
        }
        const chosen = COLS[t].filter(([k]) => colsOf()[k]); if (!chosen.length) throw new Error('اختر عموداً واحداً على الأقل');
        return { title, lines, foot, head: chosen.map(c => c[1]), rows: rows.map(r => chosen.map(([k]) => r[k] == null ? '' : r[k])) };
      }
      const fname = ext => `${T().t}-${svc.name}-${today()}`.replace(/[^\p{L}\p{N} \-]/gu, '').trim().replace(/ +/g, '-') + '.' + ext;
      function printTable(r) {
        const f = document.createElement('iframe'); f.style.cssText = 'position:fixed;width:0;height:0;border:0;right:0;bottom:0'; document.body.appendChild(f); const d = f.contentDocument;
        d.open(); d.write(`<!doctype html><html dir="rtl" lang="ar"><head><meta charset="utf-8"><title>${esc(r.title)}</title><style>@page{size:A4 ${r.head.length > 6 ? 'landscape' : 'portrait'};margin:12mm}body{font-family:Cairo,Tahoma,Arial,sans-serif;color:#000}h1{font-size:20px;margin:0 0 4px;border-bottom:3px solid #d9b45f;padding-bottom:6px}p{margin:2px 0;font-size:12px}table{width:100%;border-collapse:collapse;margin-top:10px;font-size:11.5px}th{background:#0f2347;color:#fff;padding:6px;border:1px solid #0f2347}td{padding:5px 6px;border:1px solid #bbb}tr:nth-child(even) td{background:#f2f5fb}thead{display:table-header-group}tr{page-break-inside:avoid}footer{margin-top:10px;font-size:11px}</style></head><body><h1>${esc(r.title)}</h1>${r.lines.map(l => `<p>${esc(l)}</p>`).join('')}<table><thead><tr><th>#</th>${r.head.map(h => `<th>${esc(h)}</th>`).join('')}</tr></thead><tbody>${r.rows.map((x, i) => `<tr><td>${i + 1}</td>${x.map(c => `<td>${esc(c)}</td>`).join('')}</tr>`).join('')}</tbody></table>${r.foot ? `<footer><b>${esc(r.foot)}</b></footer>` : ''}<footer>صدر بتاريخ ${fmtDate(today())} • بواسطة مخدومي • mokhdomi.com</footer></body></html>`); d.close();
        setTimeout(() => { try { f.contentWindow.focus(); f.contentWindow.print(); } catch { toast('تعذرت الطباعة، نزّل PDF واطبعه', 'warn'); } setTimeout(() => f.remove(), 60000); }, 400);
      }

      /* ---------- UI ---------- */
      const card = (t, ic, body) => `<section class="card nv-card"><h2><span class="ico violet">${icon(ic, 18)}</span> ${t}</h2>${body}</section>`;
      const chip = (attr, val, on, text) => `<button type="button" class="chipb ${on ? 'on' : ''}" ${attr}="${val}">${text}</button>`;
      function draw() {
        st.range = !!T().range; const t = T(), cols = colsOf(), ppl = st.mode === 'people';
        const found = ppl && st.q.trim() ? allMembers().filter(m => !st.picked.includes(m.id) && (normAr(m.name).includes(normAr(st.q)) || m.code.includes(st.q.trim()))).slice(0, 8) : [];
        v.innerHTML = `<div class="nv-page rpt">
          ${card('نوع التقرير', 'chart', `<div class="chips">${TYPES.map(x => chip('data-t', x.k, x.k === st.type, x.t)).join('')}</div>`)}
          ${t.people ? card('اختيار المخدومين', 'users', `<div class="chips">${chip('data-m', 'all', st.mode === 'all', 'جميع المخدومين')}${chip('data-m', 'class', st.mode === 'class', 'فصل معين')}${chip('data-m', 'people', st.mode === 'people', 'أشخاص محددون')}</div>
            ${st.mode === 'class' ? `<div class="chips" style="margin-top:10px">${[...classes.map(c => [c.id, c.name]), ['none', 'استثناء']].map(([k, n]) => chip('data-c', k, st.classId === k, esc(n))).join('')}</div>` : ''}
            ${ppl ? `<div class="fld" style="margin-top:10px"><div class="inp">${icon('search', 18)}<input id="rq" value="${esc(st.q)}" placeholder="ابحث بالاسم أو الكود ثم اضغط إضافة" autocomplete="off"></div></div>
              ${found.length ? `<div class="list">${found.map(m => `<div class="mrow"><span class="nm">${esc(m.name)}<small>${esc(m.className)} • ${m.code}</small></span><button class="btn sm" data-add="${m.id}">${icon('plus', 14)} إضافة</button></div>`).join('')}</div>` : (st.q.trim() ? '<p class="sub">لا توجد نتائج</p>' : '')}
              <div class="chips" style="margin-top:10px">${st.picked.length ? st.picked.map(id => { const m = allMembers().find(x => x.id === id); return m ? `<button class="chipb on" data-rm="${id}">${esc(m.name)} ${icon('x', 12)}</button>` : ''; }).join('') : '<p class="sub">لم تختر أحداً بعد</p>'}</div>` : ''}`) : ''}
          ${t.range ? card('الفترة', 'clock', `<div class="trio"><div class="fld"><label for="fr">من</label><div class="inp"><input id="fr" type="date" value="${st.from}" max="${today()}"></div></div><div class="fld"><label for="to">إلى</label><div class="inp"><input id="to" type="date" value="${st.to}" max="${today()}"></div></div></div>`) : ''}
          ${t.k === 'abs_fri' ? `<p class="sub" style="margin:0 6px">اليوم المقصود: ${fmtDate(lastFriday())}</p>` : ''}
          ${COLS[st.type].length > 2 ? card('الأعمدة المطلوبة', 'grid', `<div class="chips">${COLS[st.type].map(([k, n]) => chip('data-col', k, cols[k], n)).join('')}</div>`) : ''}
          ${card('صيغة التنزيل', 'download', `<div class="chips">${chip('data-f', 'xlsx', st.fmt === 'xlsx', 'Excel (XLSX)')}${chip('data-f', 'pdf', st.fmt === 'pdf', 'PDF')}${chip('data-f', 'print', st.fmt === 'print', 'طباعة مباشرة')}</div>
            <button class="btn block" data-go style="margin-top:12px">${icon(st.fmt === 'print' ? 'bookmark' : 'download', 18)} ${st.fmt === 'print' ? 'طباعة التقرير' : 'تجهيز وتنزيل الملف'}</button><p class="sub" id="cnt" style="text-align:center"></p>`)}</div>`;
        const on = (s, f) => $$(s, v).forEach(b => b.onclick = () => f(b));
        on('[data-t]', b => { st.type = b.dataset.t; if (!T().people) st.mode = 'all'; draw(); });
        on('[data-m]', b => { st.mode = b.dataset.m; draw(); });
        on('[data-c]', b => { st.classId = b.dataset.c; draw(); });
        on('[data-col]', b => { cols[b.dataset.col] = !cols[b.dataset.col]; draw(); });
        on('[data-f]', b => { st.fmt = b.dataset.f; draw(); });
        on('[data-add]', b => { st.picked.push(b.dataset.add); st.q = ''; draw(); });
        on('[data-rm]', b => { st.picked = st.picked.filter(x => x !== b.dataset.rm); draw(); });
        const q = $('#rq', v); if (q) { q.oninput = () => { st.q = q.value; const pos = q.selectionStart; draw(); const n = $('#rq', v); n.focus(); n.setSelectionRange(pos, pos); }; }
        const fr = $('#fr', v), to = $('#to', v); if (fr) { fr.onchange = () => { st.from = fr.value; }; to.onchange = () => { st.to = to.value; }; }
        $('[data-go]', v).onclick = e => guard(e.currentTarget, async () => {
          let r; try { if (st.range && st.from > st.to) throw new Error('الفترة غير صحيحة'); r = build(); } catch (er) { return toast(er.message, 'bad'); }
          if (!r.rows.length) return toast('لا توجد بيانات لهذا الاختيار', 'warn');
          if (st.fmt === 'xlsx') { download(makeXlsx({ sheet: r.title, title: [r.title, ...r.lines], head: ['#', ...r.head], rows: r.rows.map((x, i) => [i + 1, ...x]) }), fname('xlsx')); toast('تم تجهيز ملف Excel', 'ok'); }
          else if (st.fmt === 'pdf') { download(await reportPdf(r), fname('pdf')); toast('تم تجهيز ملف PDF', 'ok'); }
          else printTable(r);
        });
        try { const n = build().rows.length; $('#cnt', v).textContent = `سيحتوي التقرير على ${n} صف`; } catch (er) { $('#cnt', v).textContent = er.message; }
      }
      draw();
    }
  });
}
