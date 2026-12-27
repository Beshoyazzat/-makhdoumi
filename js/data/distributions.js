// Fair random draws (readings, altar service) and their history. Local store for now.
import * as DB from './db.js';
import { fail, me } from './auth.js';
import { requirePerm, roleOf } from './services.js';
import { uid, today, isoDate, clone } from '../core/util.js';
import { genderOf } from '../core/gender.js';

const D = () => DB.get();
export const READINGS = ['البولس', 'الكاثوليكون', 'الإبركسيس', 'الإنجيل'];
export const KIND = { reading: 'قراءة القداس', altar: 'خدمة الهيكل' };
export const FEASTS = ['عيد الميلاد المجيد', 'عيد الغطاس', 'عيد البشارة', 'أحد الشعانين', 'خميس العهد', 'عيد القيامة المجيد', 'عيد الصعود', 'عيد العنصرة', 'عيد التجلي', 'عيد الصليب'];
export const canDraw = sid => ['owner', 'supervisor', 'assistant'].includes(roleOf(sid));

/** Uniform random integer in [0, n) without modulo bias. */
export function randInt(n) {
  const max = Math.floor(0x100000000 / n) * n; const a = new Uint32Array(1);
  do { crypto.getRandomValues(a); } while (a[0] >= max);
  return a[0] % n;
}
export function shuffle(arr) { const a = arr.slice(); for (let i = a.length - 1; i > 0; i--) { const j = randInt(i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; }

/** Engagement = attendance + recitations in the last 12 weeks. */
export function candidates(sid) {
  requirePerm(sid, 'viewMembers');
  const start = isoDate(new Date(Date.now() - 84 * 864e5)), t = today();
  const sc = {};
  D().attendance.filter(a => a.serviceId === sid && a.status === 'present' && a.date >= start && a.date <= t).forEach(a => { sc[a.memberId] = (sc[a.memberId] || 0) + 1; });
  D().recitation.filter(r => r.serviceId === sid && r.result !== 'none' && r.date >= start && r.date <= t).forEach(r => { sc[r.memberId] = (sc[r.memberId] || 0) + 1; });
  const cls = Object.fromEntries(D().classes.filter(c => c.serviceId === sid).map(c => [c.id, c.name]));
  return D().members.filter(m => m.serviceId === sid && genderOf(m) !== 'f').map(m => ({ id: m.id, name: m.name, photo: m.photo, classId: m.classId, className: cls[m.classId] || '', score: sc[m.id] || 0 }));
}
export function saveDraw(sid, { kind, item, picks, method, pool }) {
  if (!canDraw(sid)) throw fail('التوزيعات لمسؤول الخدمة وأمينها ومساعده فقط');
  if (!KIND[kind] || !picks || !picks.length) throw fail('لا توجد نتيجة للحفظ');
  const names = Object.fromEntries(D().members.filter(m => m.serviceId === sid && genderOf(m) !== 'f').map(m => [m.id, m.name]));
  const rec = { id: uid(), serviceId: sid, kind, item: item || KIND[kind], date: today(), picks: picks.filter(id => names[id]).map(id => ({ memberId: id, name: names[id] })), method, pool, at: Date.now(), by: me().id };
  if (!rec.picks.length) throw fail('المخدومون غير موجودين');
  D().distributions.unshift(rec); DB.commit(); return clone(rec);
}
export function history(sid) { requirePerm(sid, 'viewMembers'); return D().distributions.filter(d => d.serviceId === sid).sort((a, b) => b.at - a.at).map(clone); }
export function deleteDraw(sid, id) {
  if (!['owner', 'supervisor'].includes(roleOf(sid))) throw fail('الحذف لمسؤول الخدمة وأمينها فقط');
  D().distributions = D().distributions.filter(d => !(d.id === id && d.serviceId === sid)); DB.commit();
}
