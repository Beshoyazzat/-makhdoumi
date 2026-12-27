// Service messages, printable reports and period archives. Local store for now.
import * as DB from './db.js';
import { fail, me } from './auth.js';
import { roleOf, requirePerm, canManageTeam, scopeOf, inScope } from './services.js';
import { uid, today, vText, clone } from '../core/util.js';

const D = () => DB.get();
const col = k => (D()[k] = D()[k] || []);
const POSTERS = ['owner', 'supervisor', 'assistant'];
export const canPost = sid => POSTERS.includes(roleOf(sid));

/* ---------------- messages ---------------- */
function visible(sid, m) {
  if (m.serviceId !== sid) return false;
  const sc = scopeOf(sid); return m.audience === 'all' || sc === null || sc === m.audience;
}
export function listMessages(sid) {
  if (!roleOf(sid)) throw fail('لست عضواً في هذه الخدمة');
  const uidMe = me().id, cls = Object.fromEntries(D().classes.filter(c => c.serviceId === sid).map(c => [c.id, c.name]));
  return col('messages').filter(m => visible(sid, m)).sort((a, b) => b.at - a.at)
    .map(m => ({ ...clone(m), unread: !m.readBy.includes(uidMe), audienceName: m.audience === 'all' ? 'كل الفريق' : m.audience === 'managers' ? 'المسؤول والأمناء' : (cls[m.audience] || 'فصل محذوف'), mine: m.by === uidMe }));
}
export function unreadCount(sid) { try { return listMessages(sid).filter(m => m.unread).length; } catch { return 0; } }
export function markRead(sid, id) { const m = col('messages').find(x => x.id === id && visible(sid, x)); if (m && !m.readBy.includes(me().id)) { m.readBy.push(me().id); DB.commit(); } }
// A servant cannot delete: he asks, and the request lands in the managers' service messages.
export function requestDelete(sid, memberId) {
  const role = roleOf(sid); if (!role) throw fail('لست عضواً في هذه الخدمة');
  const m = D().members.find(x => x.id === memberId && x.serviceId === sid); if (!m) throw fail('المخدوم غير موجود');
  const cls = D().classes.find(c => c.id === m.classId);
  col('messages').push({ id: uid(), serviceId: sid, kind: 'request', title: 'طلب حذف مخدوم', body: `طلب ${me().name} حذف المخدوم «${m.name}»${cls ? ' من فصل ' + cls.name : ''}.`, audience: 'managers', by: me().id, byName: me().name, at: Date.now(), readBy: [me().id] });
  DB.commit();
}
export function postMessage(sid, { title, body, audience }) {
  if (!canPost(sid)) throw fail('إرسال الرسائل لمسؤول الخدمة والأمناء فقط');
  const t = vText(title, 'العنوان', 2, 80), b = vText(body, 'نص الرسالة', 3, 1000); if (!t.ok) throw fail(t.msg); if (!b.ok) throw fail(b.msg);
  if (audience !== 'all' && !D().classes.some(c => c.id === audience && c.serviceId === sid)) throw fail('اختر من تُرسل له الرسالة');
  col('messages').push({ id: uid(), serviceId: sid, title: t.value, body: b.value, audience, by: me().id, byName: me().name, at: Date.now(), readBy: [me().id] });
  DB.commit();
}
export function deleteMessage(sid, id) {
  const m = col('messages').find(x => x.id === id && x.serviceId === sid); if (!m) throw fail('الرسالة غير موجودة');
  if (m.by !== me().id && !canManageTeam(sid)) throw fail('لا يمكنك حذف هذه الرسالة');
  D().messages = D().messages.filter(x => x.id !== id); DB.commit();
}

/* ---------------- reports ---------------- */
const clsMap = sid => Object.fromEntries(D().classes.filter(c => c.serviceId === sid).map(c => [c.id, c.name]));
export function firstAttendanceDate(sid) { const d = D().attendance.filter(a => a.serviceId === sid).map(a => a.date).sort(); return d[0] || today(); }
/** Attendance per member over a date range (only members the caller may see). */
export function attendanceReport(sid, { from, to, classId = '' }) {
  requirePerm(sid, 'viewMembers');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(from) || !/^\d{4}-\d{2}-\d{2}$/.test(to) || from > to) throw fail('اختر فترة صحيحة (من قبل إلى)');
  const cls = clsMap(sid), att = D().attendance.filter(a => a.serviceId === sid && a.status === 'present' && a.date >= from && a.date <= to);
  const days = [...new Set(att.map(a => a.date))].sort();
  const members = D().members.filter(m => m.serviceId === sid && inScope(sid, m) && (!classId || (classId === 'none' ? !m.classId : m.classId === classId)));
  const rows = members.map(m => { const p = att.filter(a => a.memberId === m.id).length; return { name: m.name, code: m.code, className: cls[m.classId] || 'استثناء', phone: m.phone, present: p, total: days.length, pct: days.length ? Math.round(p / days.length * 100) : 0 }; })
    .sort((a, b) => b.pct - a.pct || a.name.localeCompare(b.name, 'ar'));
  const avg = rows.length && days.length ? Math.round(rows.reduce((s, r) => s + r.pct, 0) / rows.length) : 0;
  return { from, to, days: days.length, rows, avg };
}
export function membersReport(sid, { classId = '' } = {}) {
  requirePerm(sid, 'viewMembers'); const cls = clsMap(sid);
  return D().members.filter(m => m.serviceId === sid && inScope(sid, m) && (!classId || (classId === 'none' ? !m.classId : m.classId === classId)))
    .sort((a, b) => a.name.localeCompare(b.name, 'ar')).map(m => ({ name: m.name, code: m.code, className: cls[m.classId] || 'استثناء', phone: m.phone, parentPhone: m.parentPhone || '', birthday: m.birthday || '', address: m.address }));
}

/* ---------------- archive: read-only snapshots, nothing is ever deleted by archiving ---------------- */
export function createArchive(sid, { title, from, to }) {
  if (!canManageTeam(sid)) throw fail('الأرشفة لمسؤول الخدمة وأمينها فقط');
  const t = vText(title, 'اسم الأرشيف', 2, 60); if (!t.ok) throw fail(t.msg);
  const rep = attendanceReport(sid, { from, to });
  if (!rep.days) throw fail('لا يوجد حضور مسجل في هذه الفترة لأرشفته');
  col('archives').push({ id: uid(), serviceId: sid, title: t.value, from, to, createdAt: Date.now(), by: me().id, byName: me().name, report: rep });
  DB.commit();
}
export function listArchives(sid) {
  if (!roleOf(sid)) throw fail('لست عضواً في هذه الخدمة'); if (scopeOf(sid) !== null) throw fail('الأرشيف لا يُعرض للخادم المحدد بفصل');
  return col('archives').filter(a => a.serviceId === sid).sort((a, b) => b.createdAt - a.createdAt).map(clone);
}
export function deleteArchive(sid, id) {
  if (roleOf(sid) !== 'owner') throw fail('حذف الأرشيف لمسؤول الخدمة فقط');
  D().archives = col('archives').filter(a => !(a.id === id && a.serviceId === sid)); DB.commit();
}
