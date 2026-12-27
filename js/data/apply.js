// Church applications («تقديم في مخدومي») and visit booking. The developer sets the visit slots; bookings can never double up.
import * as DB from './db.js';
import { fail, me } from './auth.js';
import { plat } from './platform.js';
import { weekdayName } from './attendance.js';
import { uid, today, isoDate, clone, vText, vPhone } from '../core/util.js';

export const SERVICES = ['الحضور والغياب', 'التسميع', 'المنهج', 'الافتقاد', 'أعياد الميلاد', 'الإحصائيات', 'حضور الخدام', 'رسائل الخدمة', 'التقارير', 'رفيقي (أبونا)'];
export const STATUS = { new: 'قيد المراجعة', approved: 'مقبول', hold: 'معلّق', rejected: 'مرفوض' };
export const statusOf = a => STATUS[a.status] ? a.status : 'new';
export const apps = () => (DB.get().applications = DB.get().applications || []);
const slots = w => { const m = t => +t.slice(0, 2) * 60 + +t.slice(3), f = n => String(Math.floor(n / 60)).padStart(2, '0') + ':' + String(n % 60).padStart(2, '0'), out = []; for (let x = m(w.from); x + w.step <= m(w.to); x += w.step) out.push(f(x) + '-' + f(x + w.step)); return out; };
export const visits = () => { const P = plat(); const v = P.visits = P.visits || {}; if (!v.open) v.open = { days: [], months: [], years: [] }; if (!v.window) v.window = { from: '10:00', to: '18:00', step: 60 }; v.times = slots(v.window); v.bookings = v.bookings || []; return v; };
const isOpen = (v, iso) => v.open.days.includes(iso) || v.open.months.includes(iso.slice(0, 7)) || v.open.years.includes(+iso.slice(0, 4));
export const myApp = () => { const a = apps().find(x => x.userId === me().id); return a ? clone(a) : null; };
const one = t => { const [h, m] = String(t).split(':').map(Number); return ((h % 12) || 12) + (m ? ':' + String(m).padStart(2, '0') : ''); };
export const fmtTime12 = t => { const [a, b] = String(t).split('-'); if (!b) return one(a) + ' ' + (+a.split(':')[0] < 12 ? 'ص' : 'م'); const pa = +a.split(':')[0] < 12 ? 'ص' : 'م', pb = +b.split(':')[0] < 12 ? 'ص' : 'م'; return 'من ' + one(a) + (pa === pb ? '' : ' ' + pa) + ' إلى ' + one(b) + ' ' + pb; };

export function submitApp({ church, address, fathers, services, stage, notes }) {
  if (myApp()) throw fail('لقد قدّمت طلباً من قبل');
  const c = vText(church, 'اسم الكنيسة', 2, 80), ad = vText(address, 'العنوان', 8, 200), st = vText(stage, 'المرحلة المخدومة', 2, 60);
  for (const r of [c, ad, st]) if (!r.ok) throw fail(r.msg);
  const fs = (fathers || []).filter(f => String(f.name || '').trim() || String(f.phone || '').trim()).map(f => { const n = vText(f.name, 'اسم الأب', 3, 60), ph = vPhone(f.phone); if (!n.ok) throw fail(n.msg); if (!ph.ok) throw fail('رقم الأب «' + n.value + '»: ' + ph.msg); return { name: n.value, phone: ph.value }; });
  if (!fs.length) throw fail('اكتب أباً مسؤولاً واحداً على الأقل مع رقمه');
  const sv = (services || []).filter(Boolean).slice(0, 20); if (!sv.length) throw fail('اختر خدمة واحدة على الأقل');
  const u = me(); apps().push({ id: uid(), userId: u.id, userName: u.name, userPhone: u.phone, church: c.value, address: ad.value, fathers: fs, services: sv, stage: st.value, notes: String(notes || '').trim().slice(0, 500), status: 'new', createdAt: Date.now() });
  DB.commit();
}

/** Open days (picked days, whole months or whole years) from today on that still have at least one free time range. */
export function freeDays() {
  const v = visits(); if (!v.times.length) return [];
  const t = today(), out = [], taken = new Set(v.bookings.map(b => b.date + '|' + b.time));
  for (let d = new Date(t + 'T12:00:00'), n = 0; n < 400; d.setDate(d.getDate() + 1), n++) {
    const iso = isoDate(d); if (!isOpen(v, iso)) continue;
    const times = v.times.filter(x => !taken.has(iso + '|' + x)); if (times.length) out.push({ date: iso, weekday: weekdayName(iso), times });
  }
  return out;
}
export const dayTable = iso => { const v = visits(); return v.times.map(t => { const b = v.bookings.find(x => x.date === iso && x.time === t); return { time: t, booked: !!b, appId: b ? b.appId : '' }; }); };
export const dayOpen = iso => isOpen(visits(), iso);
export function skipVisit() { const a = apps().find(x => x.userId === me().id); if (a) { a.noVisit = true; DB.commit(); } }
export function unskipVisit() { const a = apps().find(x => x.userId === me().id); if (a) { a.noVisit = false; DB.commit(); } }
export function resetApp() { const a = apps().find(x => x.userId === me().id); if (!a || statusOf(a) !== 'rejected') throw fail('غير متاح'); cancelBooking(); DB.get().applications = apps().filter(x => x !== a); DB.commit(); }
/** Who may enter the app: an approved application, or a servant who joined by invitation. Developer and demo are exempt (checked by the caller). */
export function gate() {
  const a = myApp(); if (a && statusOf(a) === 'approved') return null;
  const ms = DB.get().memberships.filter(m => m.userId === me().id); if (ms.length && ms.every(m => m.role !== 'owner')) return null;
  return 'apply';
}
export const myBooking = () => { const a = myApp(); const b = a && visits().bookings.find(x => x.appId === a.id); return b ? { ...clone(b), weekday: weekdayName(b.date) } : null; };
export function book(date, time, phone) {
  const a = apps().find(x => x.userId === me().id); if (!a) throw fail('قدّم طلبك أولاً');
  const ph = vPhone(phone); if (!ph.ok) throw fail('رقم التواصل: ' + ph.msg);
  const v = visits(); if (!freeDays().some(d => d.date === date && d.times.includes(time))) throw fail('هذا الموعد لم يعد متاحاً، اختر موعداً آخر');
  v.bookings = v.bookings.filter(b => b.appId !== a.id); v.bookings.push({ id: uid(), appId: a.id, userId: a.userId, date, time, phone: ph.value, at: Date.now() }); a.noVisit = false; DB.commit();
}
export function cancelBooking() { const a = apps().find(x => x.userId === me().id); if (!a) return; const v = visits(); v.bookings = v.bookings.filter(b => b.appId !== a.id); DB.commit(); }

/** «بعد 12 يوماً» / «بعد شهرين و5 أيام» until a date. */
export function countdown(date) {
  const d = Math.round((new Date(date + 'T12:00:00') - new Date(today() + 'T12:00:00')) / 864e5);
  if (d < 0) return 'مضى الموعد'; if (d === 0) return 'اليوم'; if (d === 1) return 'غداً'; if (d === 2) return 'بعد يومين';
  const mo = Math.floor(d / 30), dd = d % 30, dtxt = n => n === 1 ? 'يوم' : n === 2 ? 'يومان' : n + (n <= 10 ? ' أيام' : ' يوماً');
  if (!mo) return 'بعد ' + dtxt(d); return 'بعد ' + (mo === 1 ? 'شهر' : mo === 2 ? 'شهرين' : mo + (mo <= 10 ? ' شهور' : ' شهراً')) + (dd ? ' و' + dtxt(dd) : '');
}
export function seeApproved() { const a = apps().find(x => x.userId === me().id); if (a) { a.seenApproved = true; DB.commit(); } }
