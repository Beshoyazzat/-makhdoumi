// Accounts, login, sessions and devices.
import * as DB from './db.js';
import * as Cloud from './cloud.js';
import { uid, vPhone, vEmail, vName, vPass, makePass, checkPass, clone } from '../core/util.js';

export const fail = (m, extra) => Object.assign(new Error(m), { user: true }, extra);
const D = () => DB.get();
const DEFAULT_PREFS = { theme: 'system', skin: 'blue', style: 'glass', density: 'comfy', mode: 'grid', cardScale: 'md', iconScale: 'md', font: 'Cairo', bg: 'none', notif: true, sound: true, scanSound: true, serviceId: null };

export const publicUser = u => u && ({ id: u.id, name: u.name, phone: u.phone, email: u.email, photo: u.photo || null, createdAt: u.createdAt, prefs: { ...DEFAULT_PREFS, ...(u.prefs || {}) } });

/* ---- session ---- */
function deviceLabel() {
  const ua = navigator.userAgent || '';
  const os = /Android/i.test(ua) ? 'Android' : /iPhone|iPad/i.test(ua) ? 'iOS' : /Windows/i.test(ua) ? 'Windows' : /Mac/i.test(ua) ? 'Mac' : /Linux/i.test(ua) ? 'Linux' : 'جهاز';
  const br = /Edg/i.test(ua) ? 'Edge' : /Chrome/i.test(ua) ? 'Chrome' : /Firefox/i.test(ua) ? 'Firefox' : /Safari/i.test(ua) ? 'Safari' : 'متصفح';
  return os + ' • ' + br;
}
function startSession(user) {
  if (user.banned) throw fail('هذا الحساب موقوف. تواصل مع الدعم لإعادة تفعيله');
  const db = D();
  // one active device per account: signing in here ends the session on any other device
  db.sessions.filter(s => s.userId === user.id && s.active).forEach(s => { s.active = false; s.endedAt = Date.now(); s.endedReason = 'new-login'; });
  const s = { id: uid(), userId: user.id, deviceId: DB.deviceId(), device: deviceLabel(), createdAt: Date.now(), lastSeen: Date.now(), active: true };
  db.sessions.push(s); DB.sessionStore.set(s.id); DB.commit();
  return s;
}
export function session() {
  const id = DB.sessionStore.get(); if (!id) return null;
  return D().sessions.find(s => s.id === id) || null;
}
/** Returns {user} when the session is valid, or {reason} when it was ended elsewhere. */
export function validate() {
  const s = session(); if (!s) return { user: null };
  if (!s.active) { DB.sessionStore.del(); return { user: null, reason: s.endedReason === 'new-login' ? 'تم إنهاء الجلسة لأنك سجلت الدخول من جهاز آخر' : 'تم إنهاء الجلسة' }; }
  const u = D().users.find(x => x.id === s.userId);
  if (!u) { DB.sessionStore.del(); return { user: null }; }
  if (u.banned) { s.active = false; s.endedReason = 'banned'; DB.sessionStore.del(); DB.commit(); return { user: null, reason: 'تم إيقاف هذا الحساب. تواصل مع الدعم' }; }
  s.lastSeen = Date.now(); DB.commit();
  return { user: publicUser(u), session: s };
}
export function logout() {
  if (Cloud.enabled()) Cloud.signOut();
  const s = session(); if (s) { s.active = false; s.endedAt = Date.now(); s.endedReason = 'logout'; }
  DB.sessionStore.del(); DB.commit();
}
export function devices() {
  const s = session(); if (!s) return [];
  return D().sessions.filter(x => x.userId === s.userId && x.active).map(x => ({ ...clone(x), current: x.id === s.id }));
}
export function endSession(id) {
  const me = session(); const t = D().sessions.find(x => x.id === id && me && x.userId === me.userId);
  if (!t) throw fail('الجلسة غير موجودة');
  t.active = false; t.endedAt = Date.now(); t.endedReason = 'ended';
  if (t.id === me.id) DB.sessionStore.del();
  DB.commit();
}

/* ---- sign up / login ---- */
export async function signup({ name, phone, email, password, confirm }) {
  const n = vName(name), p = vPhone(phone, true), e = vEmail(email, false), w = vPass(password);
  for (const r of [n, p, e, w]) if (!r.ok) throw fail(r.msg);
  if (password !== confirm) throw fail('كلمتا المرور غير متطابقتين');
  if (Cloud.enabled()) {
    await Cloud.signUp({ name: n.value, phone: p.value, password });
    await Cloud.pull(); const cu = D().users.find(x => x.phone === p.value); if (!cu) throw fail('تعذر تحميل الحساب، سجّل الدخول');
    startSession(cu); return publicUser(cu);
  }
  const db = D();
  if (db.users.some(u => u.phone === p.value)) throw fail('هذا الرقم مسجل بالفعل، سجّل الدخول');
  if (e.value && db.users.some(u => u.email === e.value)) throw fail('هذا البريد مسجل بالفعل، سجّل الدخول');
  const u = { id: uid(), name: n.value, phone: p.value, email: e.value, pass: await makePass(w.value), photo: null, createdAt: Date.now(), prefs: {} };
  db.users.push(u); DB.commit(); startSession(u);
  return publicUser(u);
}
/** Step 1 of login: decide phone (password) or email (OTP). */
export function loginIdentify(raw) {
  const s = String(raw || '').trim();
  if (!s) throw fail('اكتب رقم الهاتف أو البريد الإلكتروني');
  const db = D();
  if (Cloud.enabled()) {
    if (s.includes('@')) throw fail('الدخول بالبريد سيتوفر قريباً، استخدم رقم الهاتف');
    const p = vPhone(s, true); if (!p.ok) throw fail(p.msg);
    return { kind: 'phone', value: p.value };
  }
  if (s.includes('@')) {
    const e = vEmail(s, true); if (!e.ok) throw fail(e.msg);
    if (!db.users.some(u => u.email === e.value)) throw fail('لا يوجد حساب بهذا البريد');
    return { kind: 'email', value: e.value };
  }
  const p = vPhone(s, true); if (!p.ok) throw fail(p.msg);
  if (!db.users.some(u => u.phone === p.value)) throw fail('لا يوجد حساب بهذا الرقم');
  return { kind: 'phone', value: p.value };
}
function throttle(key) {
  const a = D().attempts[key] || { n: 0, until: 0 };
  if (a.until > Date.now()) throw fail('محاولات خاطئة كثيرة، حاول بعد 5 دقائق');
  return a;
}
function miss(key, a) { a.n++; if (a.n >= 5) { a.until = Date.now() + 300000; a.n = 0; } D().attempts[key] = a; DB.commit(); }
export async function loginPassword(phone, password) {
  const a = throttle(phone);
  if (Cloud.enabled()) {
    try { await Cloud.signIn(phone, password || ''); } catch (er) { if (er.user && /غير صحيحة/.test(er.message)) miss(phone, a); throw er; }
    await Cloud.pull(); const cu = D().users.find(x => x.phone === phone); if (!cu) throw fail('تعذر تحميل الحساب، حاول مرة أخرى');
    D().attempts[phone] = { n: 0, until: 0 }; startSession(cu); return publicUser(cu);
  }
  const u = D().users.find(x => x.phone === phone);
  if (!u || !(await checkPass(u.pass, password || ''))) { miss(phone, a); throw fail('كلمة المرور غير صحيحة'); }
  D().attempts[phone] = { n: 0, until: 0 }; startSession(u); return publicUser(u);
}
/** Local preview only: the real email is sent by Supabase Auth at the connection stage. */
export function otpRequest(email) {
  throttle('otp:' + email);
  const code = String(Math.floor(100000 + Math.random() * 900000));
  D().otp = { email, code, exp: Date.now() + 600000 }; DB.commit();
  return { code };
}
export function otpVerify(email, code) {
  const a = throttle('otp:' + email); const o = D().otp;
  if (!o || o.email !== email || o.exp < Date.now()) throw fail('انتهت صلاحية الرمز، اطلب رمزاً جديداً');
  if (o.code !== String(code).trim()) { miss('otp:' + email, a); throw fail('الرمز غير صحيح'); }
  D().otp = null; const u = D().users.find(x => x.email === email); startSession(u); return publicUser(u);
}

/* ---- profile ---- */
export function me() { const s = session(); return s ? D().users.find(u => u.id === s.userId) : null; }
export async function updateProfile({ name, email, photo }) {
  const u = me(); if (!u) throw fail('سجّل الدخول أولاً');
  if (name !== undefined) { const n = vName(name); if (!n.ok) throw fail(n.msg); u.name = n.value; }
  if (false && email !== undefined) {   // the e-mail is the account identifier and cannot be changed
    const e = vEmail(email, false); if (!e.ok) throw fail(e.msg);
    if (e.value && D().users.some(x => x.id !== u.id && x.email === e.value)) throw fail('هذا البريد مسجل لحساب آخر');
    u.email = e.value;
  }
  if (photo !== undefined) u.photo = photo;
  DB.commit(); return publicUser(u);
}
export async function changePassword(oldp, newp, confirm) {
  const u = me();
  if (Cloud.enabled()) {
    const w = vPass(newp); if (!w.ok) throw fail(w.msg);
    if (newp !== confirm) throw fail('كلمتا المرور غير متطابقتين');
    try { await Cloud.signIn(u.phone, oldp || ''); } catch (er) { throw fail('كلمة المرور الحالية غير صحيحة'); }
    await Cloud.changePassword(newp); return;
  }
  if (!(await checkPass(u.pass, oldp || ''))) throw fail('كلمة المرور الحالية غير صحيحة');
  const w = vPass(newp); if (!w.ok) throw fail(w.msg);
  if (newp !== confirm) throw fail('كلمتا المرور غير متطابقتين');
  u.pass = await makePass(w.value); DB.commit();
}
export function setPrefs(p) { const u = me(); u.prefs = { ...DEFAULT_PREFS, ...(u.prefs || {}), ...p }; DB.commit(); return publicUser(u).prefs; }
export function sendFeedback({ kind, text }) {
  const t = String(text || '').trim(); if (t.length < 5) throw fail('اكتب ملاحظتك بتفصيل أكثر');
  const u = me(); D().feedback.push({ id: uid(), userId: u.id, kind: kind === 'bug' ? 'bug' : 'idea', text: t.slice(0, 1000), at: Date.now() }); DB.commit();
}
export const feedbackCount = () => { const u = me(); return D().feedback.filter(f => f.userId === u.id).length; };

/** Cloud mode, at start: make the local session agree with the server's. */
export async function restore() {
  if (!Cloud.enabled()) return;
  const au = await Cloud.sessionUser();
  if (!au) { if (session()) { const s = session(); s.active = false; DB.sessionStore.del(); DB.commit(true); } return; }
  await Cloud.pull();
  const u = D().users.find(x => x.id === au.id); if (!u) return;
  const s = session(); if (!s || !s.active || s.userId !== u.id) startSession(u);
  Cloud.startPolling();
}
