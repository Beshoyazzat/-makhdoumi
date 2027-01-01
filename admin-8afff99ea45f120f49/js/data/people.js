// Classes and members (per service). Local store for now; replaced by Supabase later.
import { guessGender, genderOf } from '../core/gender.js';
import * as DB from './db.js';
import { fail } from './auth.js';
import { roleOf, requirePerm, can, scopeOf, inScope } from './services.js';
import { uid, vText, vName, vPhone, clone, normAr } from '../core/util.js';

const D = () => DB.get();
const need = (sid, ...roles) => { const r = roleOf(sid); if (!r) throw fail('لست عضواً في هذه الخدمة'); if (roles.length && !roles.includes(r)) throw fail('ليست لديك صلاحية لهذا الإجراء'); return r; };
const MANAGE = ['owner', 'supervisor', 'assistant'];
export const canManage = sid => MANAGE.includes(roleOf(sid));
export { can };

/* ---- classes ---- */
export function listClasses(sid) {
  requirePerm(sid, 'viewMembers');
  const sc = scopeOf(sid);
  return D().classes.filter(c => c.serviceId === sid && (sc === null || c.id === sc)).sort((a, b) => a.name.localeCompare(b.name, 'ar'))
    .map(c => ({ ...clone(c), count: D().members.filter(m => m.classId === c.id).length }));
}
export function serviceServants(sid) {
  requirePerm(sid, 'viewMembers'); const ids = new Set(D().memberships.filter(m => m.serviceId === sid).map(m => m.userId));
  return D().users.filter(u => ids.has(u.id)).map(u => u.name);
}
function cleanServants(list) {
  const out = [];
  for (const x of list || []) {
    const raw = String(x.name || '').trim(); if (!raw && x.role === 'extra') continue;
    const role = x.role === 'assistant' ? 'assistant' : 'servant';
    const lbl = role === 'assistant' ? 'اسم الخادم المساعد' : 'اسم الخادم';
    if (!raw) throw fail(lbl + ' مطلوب');
    const n = vName(raw); if (!n.ok) throw fail(lbl + ': ' + n.msg);
    if (out.some(o => normAr(o.name) === normAr(n.value))) throw fail('الاسم ' + n.value + ' مكرر في نفس الفصل');
    out.push({ name: n.value, role });
  }
  if (!out.some(o => o.role === 'servant')) throw fail('اسم الخادم مطلوب');
  if (!out.some(o => o.role === 'assistant')) throw fail('اسم الخادم المساعد مطلوب');
  return out;
}
export function saveClass(sid, { id, name, servants }) {
  need(sid, ...MANAGE);
  const n = vText(name, 'اسم الفصل', 2, 50); if (!n.ok) throw fail(n.msg);
  const sv = cleanServants(servants);
  const dup = D().classes.some(c => c.serviceId === sid && c.id !== id && normAr(c.name) === normAr(n.value));
  if (dup) throw fail('يوجد فصل بنفس الاسم');
  if (id) {
    const c = D().classes.find(x => x.id === id && x.serviceId === sid); if (!c) throw fail('الفصل غير موجود');
    c.name = n.value; c.servants = sv;
  } else D().classes.push({ id: uid(), serviceId: sid, name: n.value, servants: sv, createdAt: Date.now() });
  DB.commit();
}
export function deleteClass(sid, id) {
  need(sid, 'owner', 'supervisor');
  const c = D().classes.find(x => x.id === id && x.serviceId === sid); if (!c) throw fail('الفصل غير موجود');
  if (D().members.some(m => m.classId === id)) throw fail('لا يمكن حذف فصل به مخدومين. انقلهم لفصل آخر أولاً');
  D().classes = D().classes.filter(x => x.id !== id); DB.commit();
}

/* ---- members ---- */
// 4 digits, all different, unique inside the service (random, never reused even after a delete)
function nextCode(sid) {
  const sv = D().services.find(x => x.id === sid);
  const used = new Set(D().members.filter(m => m.serviceId === sid).map(m => m.code)); (sv.retiredCodes || []).forEach(c => used.add(c));
  const ok = c => new Set(c).size === 4;
  for (let i = 0; i < 400; i++) { const c = String(1000 + Math.floor(Math.random() * 9000)); if (ok(c) && !used.has(c)) return c; }
  for (let n = 1023; n <= 9876; n++) { const c = String(n); if (ok(c) && !used.has(c)) return c; }
  throw fail('اكتملت الأكواد المتاحة لهذه الخدمة');
}
export function listMembers(sid, { q = '', classId = '' } = {}) {
  requirePerm(sid, 'viewMembers');
  const nq = normAr(q);
  const cls = Object.fromEntries(D().classes.filter(c => c.serviceId === sid).map(c => [c.id, c.name]));
  return D().members.filter(m => m.serviceId === sid && inScope(sid, m) && (!classId || (classId === 'none' ? !m.classId : m.classId === classId))
    && (!nq || normAr(m.name).includes(nq) || m.code.includes(nq) || (m.phone || '').includes(nq)))
    .sort((a, b) => a.name.localeCompare(b.name, 'ar')).map(m => ({ ...clone(m), className: cls[m.classId] || 'استثناء' }));
}
export function getMember(sid, id) {
  requirePerm(sid, 'viewMembers'); const m = D().members.find(x => x.id === id && x.serviceId === sid); if (!m || !inScope(sid, m)) return null;
  const c = D().classes.find(x => x.id === m.classId); return { ...clone(m), gender: genderOf(m), className: c ? c.name : 'استثناء' };
}
export function saveMember(sid, d) {
  requirePerm(sid, d.id ? 'editMember' : 'addMember');
  const n = vName(d.name), p = vPhone(d.phone, true), pp = vPhone(d.parentPhone, false);
  for (const r of [n, p, pp]) if (!r.ok) throw fail(r.msg);
  const adr = String(d.address || '').trim(); if (adr.length < 5) throw fail('اكتب العنوان بالتفصيل (5 أحرف على الأقل)');
  if (d.birthday && (!/^\d{4}-\d{2}-\d{2}$/.test(d.birthday) || d.birthday > new Date().toISOString().slice(0, 10) || d.birthday < '1940-01-01')) throw fail('تاريخ الميلاد غير صحيح');
  const sc = scopeOf(sid); if (sc !== null) d = { ...d, classId: sc };
  const exception = d.classId === 'exception';
  if (!exception) { if (!d.classId) throw fail('اختر الفصل، أو اختر «استثناء» إن لم يكن له فصل'); if (!D().classes.some(c => c.id === d.classId && c.serviceId === sid)) throw fail('الفصل غير موجود'); }
  const dup = D().members.find(m => m.serviceId === sid && m.id !== d.id && normAr(m.name) === normAr(n.value));
  if (dup) throw fail('يوجد مخدوم بنفس الاسم بالفعل (الكود ' + dup.code + ')');
  const rec = { name: n.value, phone: p.value, parentPhone: pp.value, birthday: d.birthday || '', address: adr.slice(0, 150), classId: exception ? '' : d.classId, exception, notes: String(d.notes || '').trim().slice(0, 300), photo: d.photo === undefined ? undefined : d.photo };
  if (!d.id) rec.gender = guessGender(n.value);
  if (d.id) {
    const m = D().members.find(x => x.id === d.id && x.serviceId === sid); if (!m || !inScope(sid, m)) throw fail('المخدوم غير موجود');
    Object.assign(m, rec, rec.photo === undefined ? { photo: m.photo } : {}); if (!m.genderSet) m.gender = guessGender(n.value); DB.commit(); return clone(m);
  }
  const m = { id: uid(), serviceId: sid, code: nextCode(sid), ...rec, photo: rec.photo || null, createdAt: Date.now() };
  D().members.push(m); DB.commit(); return clone(m);
}
export function setGender(sid, id, g) { requirePerm(sid, 'editMember'); if (!['m', 'f'].includes(g)) throw fail('اختر ذكر أو أنثى'); const m = D().members.find(x => x.id === id && x.serviceId === sid); if (!m || !inScope(sid, m)) throw fail('المخدوم غير موجود'); m.gender = g; m.genderSet = true; DB.commit(); }
export function deleteMember(sid, id) {
  need(sid, 'owner', 'supervisor');
  const m = D().members.find(x => x.id === id && x.serviceId === sid); if (!m) throw fail('المخدوم غير موجود');
  { const sv = D().services.find(x => x.id === sid); sv.retiredCodes = [...(sv.retiredCodes || []), m.code]; }
  D().members = D().members.filter(x => x.id !== id);
  D().attendance = D().attendance.filter(a => a.memberId !== id);
  DB.commit();
}
