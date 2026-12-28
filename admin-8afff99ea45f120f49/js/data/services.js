// Services (each church service is independent), roles, quick-card layout, servant attendance.
import * as DB from './db.js';
import * as Cloud from './cloud.js';
import { me, setPrefs, publicUser, fail } from './auth.js';
import { uid, vText, vName, vPhone, today, clone } from '../core/util.js';

export const ROLES = { owner: 'مسؤول الخدمة', supervisor: 'أمين الخدمة', assistant: 'أمين مساعد', servant: 'خادم' };
export const WEEKDAYS = ['السبت', 'الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة'];
export const FEATURE_KEYS = ['attendance', 'recitation', 'curriculum', 'points', 'invitations', 'notifications', 'birthdays', 'members', 'add_member', 'stats', 'servants', 'classes', 'followup', 'print_pdf'];
const D = () => DB.get();

export function myServices() {
  const u = me(); if (!u) return [];
  return D().memberships.filter(m => m.userId === u.id).map(m => {
    const s = D().services.find(x => x.id === m.serviceId);
    return s && { ...clone(s), role: m.role };
  }).filter(Boolean);
}
export function currentService() {
  const list = myServices(); if (!list.length) return null;
  const u = me(); const id = (u.prefs || {}).serviceId;
  const hit = list.find(s => s.id === id);
  if (hit) return hit;
  if (list.length === 1) { setPrefs({ serviceId: list[0].id }); return list[0]; }
  return null;
}
export function switchService(id) {
  if (!myServices().some(s => s.id === id)) throw fail('الخدمة غير متاحة لك');
  setPrefs({ serviceId: id });
}
export async function createService({ name, church, days, stage, logo }) {
  const n = vText(name, 'اسم الخدمة', 2, 60), c = vText(church, 'اسم الكنيسة', 2, 60), st = vText(stage, 'المرحلة المستهدفة', 2, 60);
  for (const r of [n, c, st]) if (!r.ok) throw fail(r.msg);
  if (!days || !days.length) throw fail('اختر يوم خدمة واحد على الأقل');
  const u = me();
  const dup = myServices().some(s => s.role === 'owner' && s.name === n.value && s.church === c.value);
  if (dup) throw fail('لديك خدمة بنفس الاسم والكنيسة');
  const s = {
    id: uid(), name: n.value, church: c.value, logo: logo || null, ownerId: u.id, createdAt: Date.now(),
    days: days.filter(d => WEEKDAYS.includes(d)), stage: st.value,
    features: Object.fromEntries(FEATURE_KEYS.map(k => [k, true])),
    quick: { order: [], hidden: [] }
  };
  D().services.push(s);
  D().memberships.push({ serviceId: s.id, userId: u.id, role: 'owner', joinedAt: Date.now() });
  DB.commit(); setPrefs({ serviceId: s.id });
  return clone(s);
}
export function roleOf(serviceId) {
  const u = me(); const m = D().memberships.find(x => x.serviceId === serviceId && x.userId === u.id);
  return m ? m.role : null;
}
export function updateQuick(serviceId, { order, hidden }) {
  if (roleOf(serviceId) !== 'owner') throw fail('ترتيب الكروت لمسؤول الخدمة فقط');
  const s = D().services.find(x => x.id === serviceId);
  s.quick = { order: Array.isArray(order) ? order : [], hidden: Array.isArray(hidden) ? hidden : [] };
  DB.commit(); return clone(s.quick);
}
export function counts(serviceId) {
  const db = D(), t = today();
  const att = db.attendance.filter(a => a.serviceId === serviceId && a.date === t);
  const tm = db.memberships.filter(m => m.serviceId === serviceId);
  const sa = db.servantAtt.filter(a => a.serviceId === serviceId && a.date === t);
  return {
    members: db.members.filter(m => m.serviceId === serviceId).length,
    classes: db.classes.filter(c => c.serviceId === serviceId).length,
    servants: tm.length,
    presentToday: att.filter(a => a.status === 'present').length,
    absentToday: Math.max(0, db.members.filter(m => m.serviceId === serviceId).length - att.filter(a => a.status === 'present').length),
    servantsPresent: sa.length,
    followups: 0
  };
}
export function servantAttToday(serviceId) {
  const u = me(), t = today();
  const total = D().memberships.filter(m => m.serviceId === serviceId).length;
  const rows = D().servantAtt.filter(a => a.serviceId === serviceId && a.date === t);
  return { present: rows.length, total, mine: rows.some(a => a.userId === u.id) };
}
export function markMyAttendance(serviceId) {
  const u = me(), t = today();
  if (!D().memberships.some(m => m.serviceId === serviceId && m.userId === u.id)) throw fail('لست عضواً في هذه الخدمة');
  if (D().servantAtt.some(a => a.serviceId === serviceId && a.userId === u.id && a.date === t)) throw fail('تم تسجيل حضورك اليوم من قبل');
  D().servantAtt.push({ id: uid(), serviceId, userId: u.id, date: t, at: Date.now(), by: u.id });
  DB.commit(); return servantAttToday(serviceId);
}
export const authUser = () => publicUser(me());

/* ================= team, permissions, invitations, service settings ================= */
import { makePass, checkPass } from '../core/util.js';
export const PERMS = [['viewMembers', 'عرض المخدومين والفصول'], ['attendance', 'تسجيل الحضور'], ['recitation', 'تسجيل التسميع'], ['addMember', 'إضافة مخدومين جدد'], ['editMember', 'تعديل بيانات المخدومين']];
export const DEFAULT_PERMS = { viewMembers: true, attendance: true, recitation: true, addMember: false, editMember: false };
const ALL_ON = Object.fromEntries(PERMS.map(([k]) => [k, true]));
const mem = (sid, uid_) => D().memberships.find(m => m.serviceId === sid && m.userId === uid_);

/** Effective permissions of the signed-in user in a service (owner and supervisor can do everything). */
export function perms(sid) {
  const u = me(); const m = u && mem(sid, u.id); if (!m) return Object.fromEntries(PERMS.map(([k]) => [k, false]));
  if (m.role === 'owner' || m.role === 'supervisor') return { ...ALL_ON };
  const s = D().services.find(x => x.id === sid);
  const base = m.role === 'assistant' ? ALL_ON : { ...DEFAULT_PERMS, ...(s.defaultPerms || {}) };
  return { ...base, ...(m.perms || {}) };
}
export const can = (sid, key) => !!perms(sid)[key];
export function requirePerm(sid, key) { if (!roleOf(sid)) throw fail('لست عضواً في هذه الخدمة'); if (!can(sid, key)) throw fail('ليست لديك صلاحية لهذا الإجراء'); }
export const canManageTeam = sid => ['owner', 'supervisor'].includes(roleOf(sid));
/** A servant only sees the class they were assigned to. Returns null (no limit) or the class id ('-' = no class assigned, sees nothing). */
export function scopeOf(sid) { const u = me(); const m = u && mem(sid, u.id); if (!m || m.role !== 'servant') return null; return m.classId || '-'; }
export const inScope = (sid, member) => { const c = scopeOf(sid); return c === null || (member && member.classId === c); };
export function myHiddenCards(sid) { const u = me(); const m = u && mem(sid, u.id); return (m && m.hidden) || []; }

export function team(sid) {
  if (!roleOf(sid)) throw fail('لست عضواً في هذه الخدمة');
  const s = D().services.find(x => x.id === sid);
  return D().memberships.filter(m => m.serviceId === sid).map(m => {
    const u = D().users.find(x => x.id === m.userId);
    return { userId: m.userId, name: u ? u.name : '—', phone: u ? u.phone : '', photo: u ? u.photo : null, role: m.role, joinedAt: m.joinedAt, perms: { ...(m.role === 'assistant' ? ALL_ON : { ...DEFAULT_PERMS, ...(s.defaultPerms || {}) }), ...(m.perms || {}) }, custom: !!m.perms, hidden: m.hidden || [], classId: m.classId || '' };
  }).sort((a, b) => Object.keys(ROLES).indexOf(a.role) - Object.keys(ROLES).indexOf(b.role));
}
function targetCheck(sid, userId) {
  if (!canManageTeam(sid)) throw fail('إدارة الخدام لمسؤول الخدمة وأمينها فقط');
  const t = mem(sid, userId); if (!t) throw fail('الخادم غير موجود');
  if (t.role === 'owner') throw fail('لا يمكن تعديل مسؤول الخدمة');
  if (roleOf(sid) === 'supervisor' && t.role === 'supervisor') throw fail('لا يمكنك تعديل أمين خدمة آخر');
  return t;
}
export function updateTeamMember(sid, userId, { role, perms: p, hidden, reset, classId }) {
  const t = targetCheck(sid, userId);
  if (classId !== undefined) { if (classId && !D().classes.some(c => c.id === classId && c.serviceId === sid)) throw fail('الفصل غير موجود'); t.classId = classId || ''; }
  if (role) {
    if (!['supervisor', 'assistant', 'servant'].includes(role)) throw fail('دور غير صحيح');
    if (role === 'supervisor' && roleOf(sid) !== 'owner') throw fail('تعيين أمين الخدمة لمسؤول الخدمة فقط');
    t.role = role;
  }
  if (reset) t.perms = null;
  if (p) { const clean = {}; PERMS.forEach(([k]) => { if (k in p) clean[k] = !!p[k]; }); t.perms = { ...(t.perms || {}), ...clean }; }
  if (hidden) t.hidden = hidden.filter(k => typeof k === 'string');
  DB.commit();
}
export function removeTeamMember(sid, userId) {
  targetCheck(sid, userId); D().memberships = D().memberships.filter(m => !(m.serviceId === sid && m.userId === userId)); DB.commit();
}
export function setDefaultPerms(sid, p) {
  if (!canManageTeam(sid)) throw fail('لمسؤول الخدمة وأمينها فقط');
  const s = D().services.find(x => x.id === sid); const clean = {}; PERMS.forEach(([k]) => { clean[k] = !!p[k]; }); s.defaultPerms = clean; DB.commit();
}
export const getDefaultPerms = sid => { const s = D().services.find(x => x.id === sid); return { ...DEFAULT_PERMS, ...((s && s.defaultPerms) || {}) }; };

/* ---- invitations: a code plus a one-time temporary password ---- */
const ABC = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const rnd = (n, set) => Array.from(crypto.getRandomValues(new Uint32Array(n)), v => set[v % set.length]).join('');
export async function createInvite(sid, { role, label, phone, classId }) {
  if (!canManageTeam(sid)) throw fail('الدعوات لمسؤول الخدمة وأمينها فقط');
  if (!['supervisor', 'assistant', 'servant'].includes(role)) throw fail('اختر دور المدعو');
  if (role === 'supervisor' && roleOf(sid) !== 'owner') throw fail('دعوة أمين خدمة لمسؤول الخدمة فقط');
  let nm = String(label || '').trim().slice(0, 40), ph = '', cid = '';
  if (role === 'servant') {
    const n = vName(nm), p = vPhone(phone, true); if (!n.ok) throw fail('اسم الخادم: ' + n.msg); if (!p.ok) throw fail('رقم الخادم: ' + p.msg);
    if (!classId || !D().classes.some(c => c.id === classId && c.serviceId === sid)) throw fail('اختر الفصل الذي سيخدم فيه');
    nm = n.value; ph = p.value; cid = classId;
  }
  if (Cloud.enabled()) { const code = await Cloud.createInvite(sid, role, nm, ph, cid); return { code, expires: Date.now() + 300000 }; }
  const code = rnd(8, ABC), temp = rnd(6, ABC);
  D().invitations = D().invitations || [];
  D().invitations.push({ id: uid(), serviceId: sid, code, pass: await makePass(temp), role, label: nm, phone: ph, classId: cid, status: 'pending', createdAt: Date.now(), expires: Date.now() + 7 * 864e5, createdBy: me().id });
  DB.commit(); return { code, temp };
}
export function listInvites(sid) {
  if (!canManageTeam(sid)) throw fail('لمسؤول الخدمة وأمينها فقط');
  return (D().invitations || []).filter(i => i.serviceId === sid).sort((a, b) => b.createdAt - a.createdAt).map(i => ({ id: i.id, code: i.code, role: i.role, label: i.label, createdAt: i.createdAt, expires: i.expires, status: i.status === 'pending' && i.expires < Date.now() ? 'expired' : i.status }));
}
export function revokeInvite(sid, id) {
  if (!canManageTeam(sid)) throw fail('لمسؤول الخدمة وأمينها فقط');
  const i = (D().invitations || []).find(x => x.id === id && x.serviceId === sid); if (!i) throw fail('الدعوة غير موجودة');
  if (i.status === 'pending') { i.status = 'revoked'; DB.commit(true); if (Cloud.enabled()) Cloud.revokeInvite(i.code).catch(() => {}); }
}
const JOIN_ERR = { bad: 'الكود غير صحيح', locked: 'محاولات خاطئة كثيرة، حاول بعد 5 دقائق', revoked: 'هذه الدعوة ملغاة', used: 'هذه الدعوة استُخدمت من قبل', expired: 'انتهت صلاحية الدعوة (5 دقائق)، اطلب دعوة جديدة', member: 'أنت عضو في هذه الخدمة بالفعل' };
export async function joinByInvite(code, temp) {
  if (Cloud.enabled()) {
    const c = String(code || '').trim().toUpperCase(); if (!/^[A-Z2-9]{6}$/.test(c)) throw fail('الكود 6 أحرف أو أرقام');
    const r = await Cloud.redeemInvite(c); if (!r || !r.ok) throw fail(JOIN_ERR[r && r.error] || 'تعذر الانضمام');
    await Cloud.pull('full'); const sv = D().services.find(x => x.id === r.serviceId); if (!sv) throw fail('تم الانضمام، أعد فتح التطبيق لتظهر الخدمة');
    setPrefs({ serviceId: sv.id }); return clone(sv);
  }
  const u = me(); const key = 'inv:' + u.id; const a = D().attempts[key] || { n: 0, until: 0 };
  if (a.until > Date.now()) throw fail('محاولات خاطئة كثيرة، حاول بعد 5 دقائق');
  const i = (D().invitations || []).find(x => x.code === String(code || '').trim().toUpperCase());
  const bad = () => { a.n++; if (a.n >= 5) { a.until = Date.now() + 300000; a.n = 0; } D().attempts[key] = a; DB.commit(); throw fail('الكود أو كلمة المرور المؤقتة غير صحيحة'); };
  if (!i || !(await checkPass(i.pass, String(temp || '').trim().toUpperCase()))) return bad();
  if (i.status !== 'pending') throw fail(i.status === 'used' ? 'هذه الدعوة استُخدمت من قبل' : 'هذه الدعوة ملغاة');
  if (i.expires < Date.now()) throw fail('انتهت صلاحية الدعوة، اطلب دعوة جديدة');
  if (mem(i.serviceId, u.id)) throw fail('أنت عضو في هذه الخدمة بالفعل');
  D().memberships.push({ serviceId: i.serviceId, userId: u.id, role: i.role, joinedAt: Date.now(), classId: i.classId || '' });
  i.status = 'used'; i.usedBy = u.id; i.usedAt = Date.now(); D().attempts[key] = { n: 0, until: 0 }; DB.commit();
  setPrefs({ serviceId: i.serviceId }); return clone(D().services.find(s => s.id === i.serviceId));
}

/* ---- service settings ---- */
export async function updateService(sid, { name, church, stage, days, logo, features }) {
  if (!canManageTeam(sid)) throw fail('تعديل بيانات الخدمة لمسؤول الخدمة وأمينها فقط');
  if (features && roleOf(sid) !== 'owner') throw fail('تشغيل وإيقاف الميزات لمسؤول الخدمة فقط');
  const s = D().services.find(x => x.id === sid);
  if (name !== undefined) { const r = vText(name, 'اسم الخدمة', 2, 60); if (!r.ok) throw fail(r.msg); s.name = r.value; }
  if (church !== undefined) { const r = vText(church, 'اسم الكنيسة', 2, 60); if (!r.ok) throw fail(r.msg); s.church = r.value; }
  if (stage !== undefined) { const r = vText(stage, 'المرحلة المستهدفة', 2, 60); if (!r.ok) throw fail(r.msg); s.stage = r.value; }
  if (days !== undefined) { if (!days.length) throw fail('اختر يوم خدمة واحد على الأقل'); s.days = days.filter(d => WEEKDAYS.includes(d)); }
  if (logo !== undefined) s.logo = logo;
  if (features) FEATURE_KEYS.forEach(k => { if (k in features) s.features[k] = !!features[k]; });
  DB.commit(); return clone(s);
}
/** Two-step delete: the caller must retype the exact service name. */
export function deleteService(sid, typedName) {
  if (roleOf(sid) !== 'owner') throw fail('حذف الخدمة لمسؤول الخدمة فقط');
  const s = D().services.find(x => x.id === sid);
  if (String(typedName || '').trim() !== s.name) throw fail('اسم الخدمة غير مطابق');
  const db = D();
  db.services = db.services.filter(x => x.id !== sid); db.memberships = db.memberships.filter(x => x.serviceId !== sid);
  ['members', 'classes', 'attendance', 'recitation', 'servantAtt', 'curriculum', 'followups', 'distributions', 'messages', 'archives'].forEach(k => { db[k] = (db[k] || []).filter(x => x.serviceId !== sid); });
  db.invitations = (db.invitations || []).filter(x => x.serviceId !== sid);
  DB.commit();
}
