// Attendance (one record per member per day) and recitation. Local store for now.
import * as DB from './db.js';
import { fail, me } from './auth.js';
import { roleOf, requirePerm, inScope, canManageTeam } from './services.js';
import { uid, today, clone, isoDate } from '../core/util.js';

const D = () => DB.get();
const need = (sid, perm = 'attendance') => requirePerm(sid, perm);
const okDate = d => /^\d{4}-\d{2}-\d{2}$/.test(d) && d <= today();

export function dayRecords(sid, date) {
  need(sid); const ok = new Set(D().members.filter(m => m.serviceId === sid && inScope(sid, m)).map(m => m.id));
  return Object.fromEntries(D().attendance.filter(a => a.serviceId === sid && a.date === date && a.status === 'present' && ok.has(a.memberId)).map(a => [a.memberId, clone(a)]));
}
/* ---- service days: only scheduled days (or days the team opened as an exception) count for absence and statistics ---- */
const WD = ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];
export const weekdayName = d => WD[new Date(d + 'T12:00:00').getDay()];
const svc = sid => D().services.find(s => s.id === sid);
export function dayInfo(sid, date) {
  const s = svc(sid), scheduled = (s.days || []).includes(weekdayName(date)), exception = (s.exceptions || []).some(e => e.date === date);
  return { weekday: weekdayName(date), scheduled, exception, counted: scheduled || exception, records: D().attendance.filter(a => a.serviceId === sid && a.date === date).length };
}
export function openException(sid, date) {
  need(sid); if (!canManageTeam(sid)) throw fail('فتح استثناء لمسؤول الخدمة وأمينها فقط'); if (!okDate(date)) throw fail('تاريخ غير صحيح');
  const s = svc(sid); s.exceptions = s.exceptions || []; if (!s.exceptions.some(e => e.date === date)) s.exceptions.push({ date, at: Date.now(), by: me().id }); DB.commit();
}
export function closeException(sid, date) {
  need(sid); if (!canManageTeam(sid)) throw fail('لمسؤول الخدمة وأمينها فقط');
  if (D().attendance.some(a => a.serviceId === sid && a.date === date)) throw fail('يوجد حضور مسجل في هذا اليوم، احذفه أولاً');
  const s = svc(sid); s.exceptions = (s.exceptions || []).filter(e => e.date !== date); DB.commit();
}
/** Every counted service day (ascending): the weekdays the service runs, from its start until today. Today counts once someone is registered. */
export function sessionDates(sid) {
  const s = svc(sid), t = today(), recs = D().attendance.filter(a => a.serviceId === sid), first = recs.reduce((m, a) => a.date < m ? a.date : m, isoDate(new Date(s.createdAt)));
  const withRec = new Set(recs.map(a => a.date)), out = [];
  for (let d = new Date(first + 'T12:00:00'); isoDate(d) <= t; d.setDate(d.getDate() + 1)) { const iso = isoDate(d); if ((s.days || []).includes(WD[d.getDay()]) && (iso < t || withRec.has(iso))) out.push(iso); }
  return out;
}
/** Registers a member as present. Throws a friendly error if already registered that day. */
export function markPresent(sid, date, memberId, method = 'manual') {
  need(sid); if (!okDate(date)) throw fail('لا يمكن التسجيل في تاريخ مستقبلي');
  if (!dayInfo(sid, date).counted) throw fail('هذا اليوم (' + weekdayName(date) + ') ليس يوم خدمة. افتح استثناء أولاً');
  const m = D().members.find(x => x.id === memberId && x.serviceId === sid); if (!m || !inScope(sid, m)) throw fail('المخدوم غير موجود');
  if (D().attendance.some(a => a.serviceId === sid && a.date === date && a.memberId === memberId)) throw Object.assign(fail('«' + m.name + '» مسجل حضوره بالفعل'), { duplicate: true, member: clone(m) });
  D().attendance.push({ id: uid(), serviceId: sid, date, memberId, status: 'present', at: Date.now(), by: me().id, method });
  DB.commit(); return clone(m);
}
export function unmark(sid, date, memberId) {
  need(sid); if (!D().members.some(x => x.id === memberId && inScope(sid, x))) throw fail('المخدوم غير موجود'); D().attendance = D().attendance.filter(a => !(a.serviceId === sid && a.date === date && a.memberId === memberId)); DB.commit();
}
export function markByCode(sid, date, code) {
  need(sid); const c = String(code || '').trim().replace(/\D/g, '');
  if (!c) throw fail('اكتب كود المخدوم');
  const m = D().members.find(x => x.serviceId === sid && x.code === c);
  if (!m || !inScope(sid, m)) throw fail('لا يوجد مخدوم بالكود ' + c + (m ? ' في فصلك' : ' في هذه الخدمة'));
  return markPresent(sid, date, m.id, 'code');
}
/** Full history of one member: every service day as present/absent, plus recitations. */
export function memberHistory(sid, memberId) {
  need(sid, 'viewMembers');
  const days = sessionDates(sid).reverse();
  const mine = new Set(D().attendance.filter(a => a.serviceId === sid && a.memberId === memberId && a.status === 'present').map(a => a.date));
  const rec = D().recitation.filter(r => r.serviceId === sid && r.memberId === memberId && r.result !== 'none').sort((a, b) => b.date.localeCompare(a.date));
  let streak = 0; for (const d of days) { if (mine.has(d)) streak++; else break; }
  const present = days.filter(d => mine.has(d)).length;
  return { days: days.slice(0, 12).map(d => ({ date: d, present: mine.has(d) })), total: days.length, present, absent: days.length - present, rate: days.length ? Math.round(present / days.length * 100) : 0, streak, recs: rec.slice(0, 10).map(r => ({ date: r.date, item: r.item, result: r.result })), recCount: rec.length };
}
export function memberStats(sid, memberId) {
  need(sid, 'viewMembers');
  const days = new Set(sessionDates(sid));
  const mine = D().attendance.filter(a => a.serviceId === sid && a.memberId === memberId && a.status === 'present' && days.has(a.date)).length;
  return { present: mine, days: days.size };
}

/* ---- recitation ---- */
export const RESULTS = { excellent: 'ممتاز', good: 'جيد', review: 'يحتاج مراجعة', none: 'لم يسمّع' };
export function recitationDay(sid, date) {
  need(sid, 'recitation'); return Object.fromEntries(D().recitation.filter(r => r.serviceId === sid && r.date === date).map(r => [r.memberId, clone(r)]));
}
export function saveRecitation(sid, date, memberId, { item, result, note }) {
  need(sid, 'recitation'); if (!okDate(date)) throw fail('لا يمكن التسجيل في تاريخ مستقبلي');
  if (!D().members.some(x => x.id === memberId && x.serviceId === sid && inScope(sid, x))) throw fail('المخدوم غير موجود');
  if (!RESULTS[result]) throw fail('اختر نتيجة التسميع');
  const it = String(item || '').trim(); if (result !== 'none' && it.length < 2) throw fail('اكتب ما تم تسميعه');
  const rec = { serviceId: sid, date, memberId, item: it.slice(0, 120), result, note: String(note || '').trim().slice(0, 200), at: Date.now(), by: me().id };
  const old = D().recitation.find(r => r.serviceId === sid && r.date === date && r.memberId === memberId);
  if (old) Object.assign(old, rec); else D().recitation.push({ id: uid(), ...rec });
  DB.commit();
}
export function clearRecitation(sid, date, memberId) {
  need(sid, 'recitation'); D().recitation = D().recitation.filter(r => !(r.serviceId === sid && r.date === date && r.memberId === memberId)); DB.commit();
}
export function recitationStats(sid, memberId) {
  need(sid, 'viewMembers');
  const rows = D().recitation.filter(r => r.serviceId === sid && r.memberId === memberId && r.result !== 'none');
  return { count: rows.length, last: rows.sort((a, b) => b.at - a.at)[0] || null };
}
