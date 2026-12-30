// Birthdays, follow-up, weekly statistics, servant attendance and curriculum. Local store for now.
import * as DB from './db.js';
import { fail, me } from './auth.js';
import { requirePerm, can, canManageTeam, team, roleOf, scopeOf, inScope } from './services.js';
import { uid, today, isoDate, clone, vText } from '../core/util.js';
import { sessionDates } from './attendance.js';

const D = () => DB.get();
const scoped = sid => D().members.filter(m => m.serviceId === sid && inScope(sid, m));
const addDays = (iso, n) => { const d = new Date(iso + 'T00:00:00'); d.setDate(d.getDate() + n); return isoDate(d); };
const diffDays = (a, b) => Math.round((new Date(a + 'T00:00:00') - new Date(b + 'T00:00:00')) / 864e5);

/* ---------------- birthdays ---------------- */
export function birthdays(sid) {
  requirePerm(sid, 'viewMembers');
  const t = today(), y = +t.slice(0, 4), cls = Object.fromEntries(D().classes.filter(c => c.serviceId === sid).map(c => [c.id, c.name]));
  return scoped(sid).filter(m => m.birthday).map(m => {
    const [by, bm, bd] = m.birthday.split('-').map(Number);
    let next = `${y}-${String(bm).padStart(2, '0')}-${String(bd).padStart(2, '0')}`;
    if (next < t) next = `${y + 1}-${String(bm).padStart(2, '0')}-${String(bd).padStart(2, '0')}`;
    return { id: m.id, name: m.name, photo: m.photo, className: cls[m.classId] || '', birthday: m.birthday, next, days: diffDays(next, t), turning: +next.slice(0, 4) - by, phone: m.phone };
  }).sort((a, b) => a.days - b.days);
}

/* ---------------- follow-up ---------------- */
export function followups(sid, days = 14) {
  requirePerm(sid, 'viewMembers');
  const t = today(), att = D().attendance.filter(a => a.serviceId === sid && a.status === 'present');
  if (!att.length) return { started: false, rows: [] };
  const last = {}; att.forEach(a => { if (!last[a.memberId] || a.date > last[a.memberId]) last[a.memberId] = a.date; });
  const cls = Object.fromEntries(D().classes.filter(c => c.serviceId === sid).map(c => [c.id, c.name]));
  const logs = D().followups.filter(f => f.serviceId === sid);
  const rows = [];
  scoped(sid).forEach(m => {
    const lp = last[m.id] || null, created = isoDate(new Date(m.createdAt));
    const since = diffDays(t, lp || created);
    if (since < days) return;
    const mine = logs.filter(f => f.memberId === m.id).sort((a, b) => b.at - a.at);
    rows.push({ id: m.id, name: m.name, photo: m.photo, phone: m.phone, parentPhone: m.parentPhone, className: cls[m.classId] || '', last: lp, never: !lp, since, lastLog: mine[0] || null, logCount: mine.length });
  });
  return { started: true, rows: rows.sort((a, b) => b.since - a.since) };
}
export function followupCount(sid, days = 14) { try { return followups(sid, days).rows.filter(r => !r.lastLog || Date.now() - r.lastLog.at > 7 * 864e5).length; } catch { return 0; } }
export function logFollowup(sid, memberId, { how, note }) {
  requirePerm(sid, 'attendance');
  if (!D().members.some(m => m.id === memberId && m.serviceId === sid)) throw fail('المخدوم غير موجود');
  if (!['call', 'visit', 'message'].includes(how)) throw fail('اختر طريقة الافتقاد');
  D().followups.push({ id: uid(), serviceId: sid, memberId, how, note: String(note || '').trim().slice(0, 200), at: Date.now(), by: me().id });
  DB.commit();
}
export const HOW = { call: 'اتصال', visit: 'زيارة', message: 'رسالة' };

/* ---------------- statistics (12 weeks) ---------------- */
export function stats(sid, weeks = 12) {
  requirePerm(sid, 'viewMembers');
  const t = today(), members = scoped(sid), total = members.length;
  const okIds = new Set(members.map(m => m.id)), all = D().attendance.filter(a => a.serviceId === sid && a.status === 'present' && okIds.has(a.memberId));
  const ses = sessionDates(sid), sset = new Set(ses), counted = all.filter(a => sset.has(a.date)), extra = all.filter(a => !sset.has(a.date)).length;
  const bucket = (from, to) => { const sd = ses.filter(d => d >= from && d <= to).length, pr = counted.filter(a => a.date >= from && a.date <= to).length; return { from, to, sessions: sd, present: pr, rate: sd && total ? Math.min(100, Math.round(pr / (sd * total) * 100)) : null }; };
  const buckets = Array.from({ length: weeks }, (_, i) => { const to = addDays(t, -7 * (weeks - 1 - i)); return bucket(addDays(to, -6), to); });
  const months = Array.from({ length: 6 }, (_, i) => { const d = new Date(t + 'T12:00:00'); d.setDate(1); d.setMonth(d.getMonth() - (5 - i)); const from = isoDate(d); const e = new Date(d); e.setMonth(e.getMonth() + 1); e.setDate(0); const to = isoDate(e) > t ? t : isoDate(e); return { ...bucket(from, to), label: d.toLocaleDateString('ar-EG', { month: 'long' }) }; });
  const start = addDays(t, -(weeks * 7) + 1), inRange = counted.filter(a => a.date >= start && a.date <= t), sessions = ses.filter(d => d >= start).length;
  const per = {}; inRange.forEach(a => { per[a.memberId] = (per[a.memberId] || 0) + 1; });
  const cls = D().classes.filter(c => c.serviceId === sid && (scopeOf(sid) === null || c.id === scopeOf(sid))).map(c => {
    const ms = members.filter(m => m.classId === c.id), n = ms.reduce((x, m) => x + (per[m.id] || 0), 0);
    return { id: c.id, name: c.name, members: ms.length, rate: sessions && ms.length ? Math.min(100, Math.round(n / (sessions * ms.length) * 100)) : null };
  });
  const ranked = members.map(m => ({ id: m.id, name: m.name, n: per[m.id] || 0 })).sort((a, b) => b.n - a.n);
  const avg = sessions && total ? Math.min(100, Math.round(inRange.length / (sessions * total) * 100)) : null;
  return { total, sessions, avg, buckets, months, extra, classes: cls, top: ranked.filter(r => r.n).slice(0, 5), low: sessions ? ranked.slice().reverse().slice(0, 5) : [] };
}

/* ---------------- servant attendance ---------------- */
export function servantDay(sid, date) {
  if (!roleOf(sid)) throw fail('لست عضواً في هذه الخدمة');
  const rec = Object.fromEntries(D().servantAtt.filter(a => a.serviceId === sid && a.date === date).map(a => [a.userId, a]));
  return team(sid).map(m => ({ ...m, rec: rec[m.userId] || null }));
}
export function setServantPresent(sid, date, userId, present) {
  if (!roleOf(sid)) throw fail('لست عضواً في هذه الخدمة');
  if (date > today()) throw fail('لا يمكن التسجيل في تاريخ مستقبلي');
  const self = userId === me().id;
  if (!self && !canManageTeam(sid)) throw fail('تسجيل حضور غيرك لمسؤول الخدمة وأمينها فقط');
  if (!self && present === false && !canManageTeam(sid)) throw fail('ليست لديك صلاحية');
  if (self && present === false && !canManageTeam(sid)) throw fail('إلغاء الحضور لمسؤول الخدمة وأمينها فقط');
  if (!D().memberships.some(m => m.serviceId === sid && m.userId === userId)) throw fail('الخادم غير موجود');
  const has = D().servantAtt.some(a => a.serviceId === sid && a.userId === userId && a.date === date);
  if (present && has) throw fail('الحضور مسجل بالفعل');
  if (present) D().servantAtt.push({ id: uid(), serviceId: sid, userId, date, at: Date.now(), by: me().id });
  else D().servantAtt = D().servantAtt.filter(a => !(a.serviceId === sid && a.userId === userId && a.date === date));
  DB.commit();
}
export function servantStats(sid, weeks = 12) {
  if (!roleOf(sid)) throw fail('لست عضواً في هذه الخدمة');
  const t = today(), start = addDays(t, -(weeks * 7) + 1);
  const rows = D().servantAtt.filter(a => a.serviceId === sid && a.date >= start && a.date <= t);
  const days = new Set(rows.map(a => a.date)).size;
  return team(sid).map(m => ({ userId: m.userId, name: m.name, role: m.role, n: rows.filter(a => a.userId === m.userId).length, days }));
}

/* ---------------- curriculum ---------------- */
export const KINDS = { text: 'نص', image: 'صورة', pdf: 'PDF', audio: 'صوت', video: 'فيديو', doc: 'ملف' };
export const BIG = ['pdf', 'audio', 'video', 'doc']; // stored in Supabase Storage
export const MAX_FILE = 1.5 * 1024 * 1024;
export function listCurriculum(sid, classId = '') {
  requirePerm(sid, 'viewMembers');
  const cls = Object.fromEntries(D().classes.filter(c => c.serviceId === sid).map(c => [c.id, c.name]));
  return D().curriculum.filter(x => x.serviceId === sid && (!classId || x.classId === classId || (classId === 'all' && !x.classId)))
    .sort((a, b) => (b.date || '').localeCompare(a.date || '') || b.createdAt - a.createdAt).map(x => ({ ...clone(x), className: x.classId ? cls[x.classId] || '' : 'كل الفصول' }));
}
export function saveCurriculum(sid, d) {
  if (!['owner', 'supervisor', 'assistant'].includes(roleOf(sid))) throw fail('إضافة المنهج لمسؤول الخدمة وأمينها ومساعده فقط');
  const t = vText(d.title, 'عنوان الدرس', 2, 80); if (!t.ok) throw fail(t.msg);
  if (!KINDS[d.kind]) throw fail('اختر نوع المحتوى');
  if (d.classId && !D().classes.some(c => c.id === d.classId && c.serviceId === sid)) throw fail('الفصل غير موجود');
  if (d.date && !/^\d{4}-\d{2}-\d{2}$/.test(d.date)) throw fail('التاريخ غير صحيح');
  let text = '', file = null, fileName = '', storage = null;
  if (d.kind === 'text') { text = String(d.text || '').trim(); if (text.length < 3) throw fail('اكتب نص الدرس'); text = text.slice(0, 5000); }
  else {
    const old = d.id && D().curriculum.find(x => x.id === d.id);
    if (BIG.includes(d.kind)) {
      storage = d.storage || (old && old.kind === d.kind ? old.storage : null) || null;
      file = !storage && old && old.kind === d.kind ? old.file : null; fileName = d.fileName || (old && old.fileName) || '';
      if (!storage && !file) throw fail('اختر ملفاً للرفع');
    } else {
      file = d.file || (old && old.kind === d.kind ? old.file : null); fileName = d.fileName || (old && old.fileName) || '';
      if (!file) throw fail('اختر ملفاً للرفع');
      if (file.length > MAX_FILE * 1.4) throw fail('حجم الصورة كبير');
    }
  }
  const rec = { title: t.value, kind: d.kind, classId: d.classId || '', date: d.date || '', text, file, fileName, storage };
  if (d.id) { const x = D().curriculum.find(y => y.id === d.id && y.serviceId === sid); if (!x) throw fail('الدرس غير موجود'); Object.assign(x, rec); }
  else D().curriculum.push({ id: uid(), serviceId: sid, ...rec, createdAt: Date.now(), by: me().id });
  DB.commit();
}
export function deleteCurriculum(sid, id) {
  if (!['owner', 'supervisor'].includes(roleOf(sid))) throw fail('الحذف لمسؤول الخدمة وأمينها فقط');
  D().curriculum = D().curriculum.filter(x => !(x.id === id && x.serviceId === sid)); DB.commit();
}
export { can };
