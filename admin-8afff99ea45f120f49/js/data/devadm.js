// Developer-only data operations (developer build only). In the real system these run on the server behind RLS.
import * as DB from './db.js';
import * as Cloud from './cloud.js';
import { fail } from './auth.js';
import { plat, addMonths, planUntil, allIdTemplates } from './platform.js';
import { DEV, DEV_PHONE } from '../config.js';
const DEV_PHONE_REF = () => DEV_PHONE;
import { uid, vText, clone, makePass, checkPass } from '../core/util.js';
import * as Media from '../core/media.js';
import * as Fl from './files.js';
import * as Ap from './apply.js';

const need = () => { if (!DEV) throw fail('غير متاح'); return plat(); };

export function overview() {
  need(); const d = DB.get(), P = plat(), now = Date.now(), day = 864e5;
  return { payNew: ((P.payReqs || []).filter(r => r.status === 'pending').length), users: d.users.length, banned: d.users.filter(u => u.banned).length, newUsers: d.users.filter(u => now - u.createdAt < 7 * day).length, services: d.services.length, suspended: d.services.filter(x => x.suspended).length, members: d.members.length, classes: d.classes.length, attendance: d.attendance.length, subs: P.subs.filter(s => s.until > now).length, expiring: P.subs.filter(s => s.until > now && s.until - now < 7 * day).length, plans: P.plans.length, ads: P.ads.length, threads: P.threads.length, unread: P.threads.reduce((a, t) => a + t.unreadDev, 0), locks: P.locks.length, maint: P.maint.length, aiUsed: Object.values(P.aiUsage).reduce((a, b) => a + b, 0), apps: Ap.apps().length, newApps: Ap.apps().filter(a => a.status === 'new').length, upcoming: Ap.visits().bookings.filter(b => b.date >= new Date().toISOString().slice(0, 10)).length };
}
export function listUsers() { need(); const d = DB.get(), P = plat(); return d.users.map(u => ({ id: u.id, name: u.name, phone: u.phone, email: u.email || '', createdAt: u.createdAt, banned: u.banned || null, services: d.memberships.filter(m => m.userId === u.id).length, owned: d.memberships.filter(m => m.userId === u.id && m.role === 'owner').length, aiUsed: P.aiUsage[u.id] || 0, lastSeen: Math.max(0, ...d.sessions.filter(s => s.userId === u.id).map(s => s.lastSeen || 0)) })); }
export function userDetail(id) {
  need(); const d = DB.get(), u = d.users.find(x => x.id === id); if (!u) return null; const P = plat();
  return { ...listUsers().find(x => x.id === id), memberships: d.memberships.filter(m => m.userId === id).map(m => { const s = d.services.find(x => x.id === m.serviceId); return { serviceId: m.serviceId, name: s ? s.name : '—', church: s ? s.church : '', role: m.role }; }), devices: d.sessions.filter(s => s.userId === id && s.active).length, sessions: d.sessions.filter(s => s.userId === id).length, thread: (P.threads.find(t => t.userId === id) || {}).id || null };
}
export function listServices() {
  need(); const d = DB.get();
  return d.services.map(s => { const own = d.memberships.find(m => m.serviceId === s.id && m.role === 'owner'), u = own && d.users.find(x => x.id === own.userId);
    return { id: s.id, name: s.name, church: s.church, stage: s.stage, days: s.days || [], suspended: !!s.suspended, createdAt: s.createdAt, owner: u ? u.name : '—', ownerId: u ? u.id : '', ownerPhone: u ? u.phone : '', team: d.memberships.filter(m => m.serviceId === s.id).length, members: d.members.filter(m => m.serviceId === s.id).length, classes: d.classes.filter(c => c.serviceId === s.id).length, attendance: d.attendance.filter(a => a.serviceId === s.id).length, subs: plat().subs.filter(x => x.serviceId === s.id && x.until > Date.now()).map(x => ({ id: x.id, name: (plat().plans.find(p => p.id === x.planId) || {}).name || x.planName || '—', start: x.start || x.grantedAt, until: x.until })), subsOld: plat().subs.filter(x => x.serviceId === s.id && x.until <= Date.now()).map(x => ({ id: x.id, name: (plat().plans.find(p => p.id === x.planId) || {}).name || x.planName || '—', start: x.start || x.grantedAt, until: x.until })) }; });
}
export function setBan(userId, on, reason = '') {
  need(); const d = DB.get(), u = d.users.find(x => x.id === userId); if (!u) throw fail('المستخدم غير موجود');
  if (on) { u.banned = { at: Date.now(), reason: String(reason).slice(0, 120) }; d.sessions.filter(s => s.userId === userId && s.active).forEach(s => { s.active = false; s.endedReason = 'banned'; }); } else delete u.banned;
  DB.commit();
}
export function setSuspend(serviceId, on) { need(); const s = DB.get().services.find(x => x.id === serviceId); if (!s) throw fail('الخدمة غير موجودة'); if (on) s.suspended = Date.now(); else delete s.suspended; DB.commit(); }
export function deleteServiceHard(serviceId) {
  need(); const db = DB.get();
  db.services = db.services.filter(x => x.id !== serviceId); db.memberships = db.memberships.filter(x => x.serviceId !== serviceId);
  ['members', 'classes', 'attendance', 'recitation', 'servantAtt', 'curriculum', 'followups', 'distributions', 'messages', 'archives', 'invitations'].forEach(k => { db[k] = (db[k] || []).filter(x => x.serviceId !== serviceId); });
  const P = plat(); P.subs = P.subs.filter(x => x.serviceId !== serviceId); DB.commit();
}

/* plans */
export function savePlan({ id, name, price, oldPrice, badge, days, months, cards, all, desc, promo, lockKeys }) {
  const P = need(); const n = vText(name, 'اسم الباقة', 2, 40); if (!n.ok) throw fail(n.msg);
  const mo = Math.round(+months || 0), d = Math.round(+days || 0);
  if (mo) { if (!(mo >= 1 && mo <= 60)) throw fail('المدة بالشهور من 1 إلى 60'); } else if (!(d >= 1 && d <= 3650)) throw fail('المدة بالأيام من 1 إلى 3650');
  if (!all && !(cards || []).length) throw fail('اختر كارتاً واحداً على الأقل أو «كل الميزات»');
  const rec = { name: n.value, price: String(price || '').trim().slice(0, 30), oldPrice: String(oldPrice || '').trim().slice(0, 30), badge: String(badge || '').trim().slice(0, 20), months: mo, days: mo ? 0 : d, cards: all ? [] : cards, all: !!all, desc: String(desc || '').trim().slice(0, 140), promo: promo && promo.on ? { on: true, title: String(promo.title || '').trim().slice(0, 50), text: String(promo.text || '').trim().slice(0, 140), max: Math.max(0, Math.min(99, Math.round(+promo.max || 0))), every: Math.max(1, Math.min(720, Math.round(+promo.every || 24))) } : { on: false } };
  if (id) { const p = P.plans.find(x => x.id === id); if (!p) throw fail('الباقة غير موجودة'); Object.assign(p, rec); } else P.plans.push({ id: uid(), ...rec });
  // linked with the cards: what the plan covers becomes "needs a subscription" (people who already have the plan are not affected)
  P.autoLocks = P.autoLocks || [];
  for (const k of (lockKeys || [])) { if (!P.locks.includes(k)) { P.locks.push(k); P.autoLocks.push(k); } }
  DB.commit();
}
export function deletePlan(id) {
  const P = need(); if (P.subs.some(s => s.planId === id && s.until > Date.now())) throw fail('توجد اشتراكات فعّالة على هذه الباقة');
  P.plans = P.plans.filter(p => p.id !== id);
  // cards this plan had locked automatically open again, unless another plan still covers them
  const covered = new Set(P.plans.flatMap(p => p.all ? ['*'] : p.cards)); const keep = P.plans.some(p => p.all);
  P.autoLocks = (P.autoLocks || []).filter(k => { if (keep || covered.has(k)) return true; P.locks = P.locks.filter(x => x !== k); return false; });
  DB.commit();
}
export function planLockPreview(keys) { const P = need(); return (keys || []).filter(k => !P.locks.includes(k)); }
/* adds a subscription: a renewal starts when the current one ends, so no day is lost */
function addSub(P, serviceId, plan, o = {}) {
  const now = Date.now(), cur = P.subs.filter(s => s.serviceId === serviceId && s.planId === plan.id && s.until > now).sort((a, b) => b.until - a.until)[0];
  const start = cur ? cur.until : now;
  const until = o.months ? addMonths(start, o.months) : o.days ? start + o.days * 864e5 : planUntil(plan, start);
  P.subs.push({ id: uid(), serviceId, planId: plan.id, planName: plan.name, grantedAt: now, start, until });
}
export function grant(serviceId, planId, months, days) {
  const P = need(), plan = P.plans.find(p => p.id === planId); if (!plan) throw fail('اختر باقة');
  addSub(P, serviceId, plan, { months: Math.round(+months || 0), days: Math.round(+days || 0) }); DB.commit();
}
export function revoke(subId) { const P = need(); P.subs = P.subs.filter(s => s.id !== subId); DB.commit(); }

/* cards: subscription (locks) and maintenance (maint) are two independent switches; price is per card */
export function setCardSub(key, on) { const P = need(); P.locks = P.locks.filter(k => k !== key); if (on) P.locks.push(key); DB.commit(); }
export function setCardMaint(key, on) { const P = need(); P.maint = P.maint.filter(k => k !== key); if (on) P.maint.push(key); DB.commit(); }
export function setCardPrice(key, price, period) { const P = need(); P.cardPrices = P.cardPrices || {}; const v = String(price || '').trim().slice(0, 30); if (!v) delete P.cardPrices[key]; else P.cardPrices[key] = { price: v, period: String(period || '').trim().slice(0, 20) }; DB.commit(); }

/* ads */
export async function saveAd({ id, title, text, kind, src, file, skippable, skipAfter, duration, active, maxViews, planId }, onProgress = () => {}) {
  const P = need(); const old = id && P.ads.find(x => x.id === id);
  if (!src && !file && !(old && (old.src || old.mediaId))) throw fail('اختر صورة أو فيديو أو صوتاً للإعلان');
  let mediaId = old ? old.mediaId : undefined, s2 = old ? old.src : '';
  let srcPath = old ? old.srcPath : undefined;
  if (file && Fl.available()) {
    // shared storage: every user's device can play it (the local-only copy never reached other phones)
    try { const r = await Fl.upload('ads', file, onProgress, undefined, 'ads'); if (srcPath) Fl.remove(srcPath, 'ads').catch(() => {}); if (mediaId) Media.del(mediaId); mediaId = undefined; srcPath = r.path; s2 = Fl.publicUrl('ads', r.path); }
    catch (e) { throw fail(e.message || 'تعذر رفع الملف'); }
  } else if (file) { if (file.size > Media.MAX_BYTES) throw fail('الملف أكبر من 1 جيجا'); try { if (mediaId) await Media.del(mediaId); mediaId = await Media.put(file); s2 = ''; } catch (e) { throw fail('تعذر حفظ الملف: ' + (e.message || 'المساحة غير كافية')); } }
  else if (src) { s2 = src; }
  const rec = { srcPath, title: String(title || '').trim().slice(0, 60), text: String(text || '').trim().slice(0, 120), kind, src: s2, mediaId, skippable: !!skippable, skipAfter: Math.max(0, Math.min(600, +skipAfter || 0)), duration: +duration > 0 ? Math.max(3, Math.min(600, +duration)) : (kind === 'image' ? 8 : 0), planId: planId || '', active: !!active, maxViews: Math.max(0, Math.min(99, Math.round(+maxViews || 0))) };
  let a; if (old) { Object.assign(old, rec); a = old; } else { a = { id: uid(), createdAt: Date.now(), ...rec }; P.ads.push(a); }
  if (rec.active) P.ads.forEach(x => { if (x !== a) x.active = false; });
  DB.commit();
}
export function toggleAd(id) { const P = need(); const a = P.ads.find(x => x.id === id); if (!a) return; const on = !a.active; P.ads.forEach(x => { x.active = false; }); a.active = on; DB.commit(); }
export function deleteAd(id) { const P = need(); const a = P.ads.find(x => x.id === id); if (a && a.mediaId) Media.del(a.mediaId); if (a && a.srcPath) Fl.remove(a.srcPath, 'ads').catch(() => {}); P.ads = P.ads.filter(a => a.id !== id); DB.commit(); }
export const listAds = () => clone(need().ads);

/* contacts */
export function saveContacts({ whatsapp, phones, socials }) {
  const P = need(); const ok = x => /^\+?\d[\d\s-]{6,16}$/.test(String(x).trim());
  if (whatsapp && !ok(whatsapp)) throw fail('رقم الواتساب غير صحيح');
  const list = (phones || []).filter(p => p.number).map(p => { if (!ok(p.number)) throw fail('رقم غير صحيح: ' + p.number); return { label: String(p.label || '').trim().slice(0, 30), number: String(p.number).trim() }; });
  const soc = (socials || []).filter(x => String(x.url || '').trim()).map(x => { const u = String(x.url).trim(); if (!/^https?:\/\//i.test(u)) throw fail('الرابط لازم يبدأ بـ https://'); return { kind: x.kind, url: u.slice(0, 300) }; });
  P.contacts = { whatsapp: String(whatsapp || '').trim(), phones: list, socials: soc }; DB.commit();
}

/* messages */
const oops = e => window.dispatchEvent(new CustomEvent('cloud-error', { detail: e && e.message }));
export const listThreads = () => clone(need().threads.sort((a, b) => (b.messages.at(-1) || {}).at - (a.messages.at(-1) || {}).at));
export function reply(threadId, text) {
  const P = need(), t = P.threads.find(x => x.id === threadId); if (!t) throw fail('المحادثة غير موجودة');
  const s = String(text || '').trim().slice(0, 1000); if (s.length < 2) throw fail('اكتب الرد');
  t.messages.push({ from: 'dev', text: s, at: Date.now() }); t.unreadUser++; DB.commit();
  if (Cloud.enabled()) Cloud.sendMsg(t.userId, true, s).catch(oops);
}
export function readThread(threadId) { const t = need().threads.find(x => x.id === threadId); if (t && t.unreadDev) { t.unreadDev = 0; DB.commit(); if (Cloud.enabled()) Cloud.markMsgsRead(t.userId, false).catch(oops); } }
export function broadcast(text, target = 'all') { const P = need(); const s = String(text || '').trim().slice(0, 500); if (s.length < 3) throw fail('اكتب نص الإعلان'); P.broadcasts.push({ id: uid(), text: s, target, at: Date.now() }); DB.commit(); }
export const listBroadcasts = () => clone(need().broadcasts.sort((a, b) => b.at - a.at));
export function deleteBroadcast(id) { const P = need(); P.broadcasts = P.broadcasts.filter(b => b.id !== id); DB.commit(); }

export function sendToUser(userId, text) {
  const P = need(), d = DB.get(), u = d.users.find(x => x.id === userId); if (!u) throw fail('المستخدم غير موجود');
  const t = String(text || '').trim().slice(0, 1000); if (t.length < 2) throw fail('اكتب الرسالة');
  let th = P.threads.find(x => x.userId === userId);
  if (!th) { th = { id: uid(), userId, userName: u.name, phone: u.phone, messages: [], unreadDev: 0, unreadUser: 0 }; P.threads.push(th); }
  th.messages.push({ from: 'dev', text: t, at: Date.now() }); th.unreadUser++; DB.commit();
  if (Cloud.enabled()) Cloud.sendMsg(userId, true, t).catch(oops);
  return th.id;
}
export function saveSettings({ aiFree, siteMaint, siteMsg }) {
  const P = need(); const n = Math.round(+aiFree); if (!(n >= 0 && n <= 100)) throw fail('عدد الرسائل المجانية من 0 إلى 100');
  P.aiFree = n; P.site = { maint: !!siteMaint, msg: String(siteMsg || '').trim().slice(0, 160) }; DB.commit();
}
export const getSettings = () => { const P = need(); return { aiFree: P.aiFree, site: clone(P.site), update: clone(P.update) }; };
export function publishUpdate({ version, title, notes }) {
  const P = need(); const v = String(version || '').trim().slice(0, 12); if (!v) throw fail('اكتب رقم الإصدار');
  const list = String(notes || '').split('\n').map(x => x.trim()).filter(Boolean).slice(0, 8).map(x => x.slice(0, 100));
  P.update = { version: v, title: String(title || '').trim().slice(0, 50) || 'تحديث جديد', notes: list, at: Date.now() }; DB.commit();
  try { localStorage.setItem('aripsalin.upd' + DB.NSX, v); } catch { /* the publisher does not see his own update */ }
}
export function clearUpdate() { const P = need(); P.update = null; DB.commit(); }
export async function changeMyPassword(oldPw, newPw, confirm) {
  need(); const d = DB.get(), u = d.users.find(x => x.phone === DEV_PHONE_REF()); if (!u) throw fail('الحساب غير موجود');
  if (!(await checkPass(u.pass, oldPw))) throw fail('كلمة المرور الحالية غير صحيحة');
  if (String(newPw).length < 8) throw fail('كلمة المرور الجديدة 8 أحرف على الأقل'); if (newPw !== confirm) throw fail('كلمتا المرور غير متطابقتين');
  u.pass = await makePass(newPw); DB.commit();
}
export function renameMe(name) { need(); const d = DB.get(), u = d.users.find(x => x.phone === DEV_PHONE_REF()); const n = String(name || '').trim(); if (n.length < 3) throw fail('اكتب الاسم'); u.name = n.slice(0, 60); DB.commit(); }

/* ---- seasonal themes ---- */
export const listThemes = () => clone(need().themes);
export function saveTheme({ id, key, name, on, pieces, greeting, from, to }) {
  const P = need(); const rec = { key, name: String(name || '').trim().slice(0, 40), on: !!on, pieces: pieces || {}, greeting: String(greeting || '').trim().slice(0, 80), from: from || '', to: to || '' };
  if (!rec.key) throw fail('اختر المناسبة'); if (!rec.name) throw fail('اكتب اسم الثيم');
  if (rec.from && rec.to && rec.to < rec.from) throw fail('تاريخ النهاية قبل البداية');
  const old = id && P.themes.find(x => x.id === id); if (old) Object.assign(old, rec); else P.themes.push({ id: uid(), createdAt: Date.now(), ...rec });
  DB.commit();
}
export const toggleTheme = id => { const t = need().themes.find(x => x.id === id); if (t) { t.on = !t.on; DB.commit(); } };
export function deleteTheme(id) { const P = need(); P.themes = P.themes.filter(x => x.id !== id); DB.commit(); }

/* ---- notification sounds + service-day reminder ---- */
export async function saveSounds({ message, reminder, msgFile, remFile }) {
  const P = need(); const T = ['chime', 'bell', 'soft', 'alert', 'cross', 'none'];
  const cur = P.sounds || {}; const up = async (f, old) => { if (!f) return old || ''; if (!/^audio\//.test(f.type)) throw fail('الملف لازم يكون صوتاً (MP3 أو WAV)'); if (f.size > 1024 * 1024) throw fail('الصوت أكبر من 1 ميجا'); if (!Fl.available()) throw fail('الرفع غير متاح الآن'); const r = await Fl.upload('snd', f, () => {}, undefined, 'ads'); return Fl.publicUrl('ads', r.path); };
  const time = /^([01]\d|2[0-3]):[0-5]\d$/.test(reminder.time) ? reminder.time : '08:00';
  P.sounds = { message: { tone: T.includes(message.tone) ? message.tone : 'chime', url: message.clearUrl ? '' : await up(msgFile, (cur.message || {}).url) },
    reminder: { on: !!reminder.on, tone: T.includes(reminder.tone) ? reminder.tone : 'bell', url: reminder.clearUrl ? '' : await up(remFile, (cur.reminder || {}).url), time, text: String(reminder.text || '').trim().slice(0, 120) || 'النهاردة يوم الخدمة، ما تنساش تاخد الغياب' } };
  DB.commit();
}

/* ---- background library ---- */
export const listBackgrounds = () => clone(need().backgrounds || []);
export async function saveBackground({ id, name, cat, kind, c1, c2, angle, anim, file, on, items = [] }, onProgress = () => {}) {
  const P = need(); P.backgrounds = P.backgrounds || [];
  const old = id && P.backgrounds.find(x => x.id === id);
  const nm = String(name || '').trim().slice(0, 40); if (!nm) throw fail('اكتب اسم الخلفية');
  if (!['solid', 'gradient', 'image'].includes(kind)) throw fail('اختر نوع الخلفية');
  const col = x => /^#[0-9a-f]{6}$/i.test(x || '') ? x : '#1a2a4a';
  let src = old ? old.src : '', srcPath = old ? old.srcPath : undefined;
  if (kind === 'image') {
    if (file) {
      if (!/^image\/(png|jpe?g|webp|gif)$/.test(file.type)) throw fail('الصورة لازم تكون PNG أو JPG أو WebP');
      if (file.size > 4 * 1024 * 1024) throw fail('الصورة أكبر من 4 ميجا');
      if (!Fl.available()) throw fail('الرفع غير متاح الآن (يلزم الاتصال بالسيرفر)');
      try { const r = await Fl.upload('bg', file, onProgress, undefined, 'ads'); if (srcPath) Fl.remove(srcPath, 'ads').catch(() => {}); srcPath = r.path; src = Fl.publicUrl('ads', r.path); } catch (e) { throw fail(e.message || 'تعذر رفع الصورة'); }
    }
    if (!src) throw fail('اختر صورة للخلفية');
  }
  const outItems = [];
  for (const it of (items || []).slice(0, 12)) {
    const o = { id: String(it.id || uid()).slice(0, 40), kind: it.kind === 'image' ? 'image' : 'emoji', x: Math.max(0, Math.min(1, +it.x || .5)), y: Math.max(0, Math.min(1, +it.y || .5)), size: Math.max(.04, Math.min(.9, +it.size || .2)), src: String(it.src || '') };
    if (o.kind === 'image') {
      if (it.file) {
        if (!/^image\/(png|jpe?g|webp|gif)$/.test(it.file.type)) throw fail('صورة العنصر لازم تكون PNG أو JPG أو WebP');
        if (it.file.size > 2 * 1024 * 1024) throw fail('صورة العنصر أكبر من 2 ميجا');
        if (!Fl.available()) throw fail('الرفع غير متاح الآن (يلزم الاتصال)');
        const r = await Fl.upload('bg', it.file, onProgress, undefined, 'ads'); o.src = Fl.publicUrl('ads', r.path);
      }
      if (!/^https:\/\//.test(o.src)) continue;
    } else { o.src = o.src.slice(0, 8); if (!o.src) continue; }
    outItems.push(o);
  }
  const rec = { items: outItems, name: nm, cat: ['colors', 'feasts', 'church', 'nature', 'motion'].includes(cat) ? cat : 'colors', kind, c1: col(c1), c2: col(c2), angle: Math.max(0, Math.min(360, Math.round(+angle || 160))), anim: ['none', 'drift', 'snow', 'stars', 'bubbles', 'crosses', 'sparkle', 'petals'].includes(anim) ? anim : 'none', src: kind === 'image' ? src : '', srcPath: kind === 'image' ? srcPath : undefined, on: !!on };
  if (old) Object.assign(old, rec); else P.backgrounds.push({ id: uid(), createdAt: Date.now(), ...rec });
  DB.commit();
}
export const toggleBackground = id => { const b = (need().backgrounds || []).find(x => x.id === id); if (b) { b.on = !b.on; DB.commit(); } };
export function deleteBackground(id) { const P = need(); const b = (P.backgrounds || []).find(x => x.id === id); if (b && b.srcPath) Fl.remove(b.srcPath, 'ads').catch(() => {}); P.backgrounds = (P.backgrounds || []).filter(x => x.id !== id); DB.commit(); }

/* ---- maintenance window: expected duration, reminder before it ends, extend, end ---- */
const UNIT = { m: 60000, h: 3600000, d: 86400000 };
export function setMaintWin({ amount, unit, remind, note }) {
  const P = need(), n = +amount; if (!(n > 0 && n <= 999)) throw fail('اكتب مدة الصيانة المتوقعة');
  const r = Math.max(0, Math.min(1440, Math.round(+remind || 0)));
  P.maintWin = { until: Date.now() + n * (UNIT[unit] || UNIT.h), remind: r, note: String(note || '').trim().slice(0, 120), startedAt: Date.now() }; DB.commit();
}
export function extendMaint(mins) { const P = need(); if (!P.maintWin) throw fail('لا توجد مدة محددة'); P.maintWin.until = Math.max(P.maintWin.until, Date.now()) + (+mins) * 60000; DB.commit(); }
export function endMaint() { const P = need(); P.maint = []; P.site.maint = false; P.maintWin = null; DB.commit(); }
export function maintState() { const P = need(), on = P.maint.length > 0 || P.site.maint; const w = P.maintWin; const left = w ? w.until - Date.now() : null; return { on, cards: P.maint.slice(), site: P.site.maint, win: w ? clone(w) : null, left, over: w ? left <= 0 : false, soon: !!(w && left > 0 && w.remind && left <= w.remind * 60000) }; }

export function saveSplash({ style, logo, tagline, verse }) { const P = need(); P.splash = { style: ['cine', 'simple', 'none'].includes(style) ? style : 'cine', logo: logo || '', tagline: String(tagline || '').trim().slice(0, 40), verse: String(verse || '').trim().slice(0, 120) }; DB.commit(); }
export function saveAbout({ title, text }) { const P = need(); P.about = { title: String(title || '').trim().slice(0, 40), text: String(text || '').trim().slice(0, 800) }; DB.commit(); }
export function setMaint(key, on) { const P = need(); P.maint = P.maint.filter(k => k !== key); if (on) P.maint.push(key); DB.commit(); }
export function setCardHidden(key, hide) { const P = need(); P.hiddenCards = (P.hiddenCards || []).filter(k => k !== key); if (hide) P.hiddenCards.push(key); DB.commit(); }

/* ---- church applications and visit slots ---- */
export function listApps() { need(); const V = Ap.visits(); return clone(Ap.apps()).map(a => ({ ...a, booking: V.bookings.find(b => b.appId === a.id) || null })).sort((a, b) => b.createdAt - a.createdAt); }
export function setAppStatus(id, status, note) { need(); const a = Ap.apps().find(x => x.id === id); if (!a || !Ap.STATUS[status]) throw fail('طلب غير موجود'); a.status = status; a.note = String(note || '').trim().slice(0, 300); DB.commit(); }
export function deleteApp(id) { need(); const V = Ap.visits(); V.bookings = V.bookings.filter(b => b.appId !== id); const d = DB.get(); d.applications = Ap.apps().filter(a => a.id !== id); DB.commit(); }
export const getVisits = () => clone(need() && Ap.visits());
export function saveVisits({ days, months, years, window: w }) {
  need(); const V = Ap.visits(), t = x => /^([01]\d|2[0-3]):[0-5]\d$/.test(x);
  if (!w || !t(w.from) || !t(w.to) || w.from >= w.to) throw fail('اختر ساعة بداية قبل ساعة النهاية');
  if (![30, 45, 60, 90, 120].includes(+w.step)) throw fail('مدة الموعد غير صحيحة');
  V.window = { from: w.from, to: w.to, step: +w.step };
  V.open = { days: [...new Set(days || [])].sort(), months: [...new Set(months || [])].sort(), years: [...new Set(years || [])] }; DB.commit();
}
export function cancelBookingDev(id) { need(); const V = Ap.visits(), b = V.bookings.find(x => x.id === id); if (!b) return; V.bookings = V.bookings.filter(x => x.id !== id); const a = Ap.apps().find(x => x.id === b.appId); DB.commit(); }

/* ---- payments ---- */
export function listPayReqs() { const P = need(); return clone(P.payReqs || []).sort((a, b) => (a.status === 'pending' ? 0 : 1) - (b.status === 'pending' ? 0 : 1) || b.createdAt - a.createdAt); }
export function decidePay(id, approve, note) {
  const P = need(), r = (P.payReqs || []).find(x => x.id === id); if (!r) throw fail('الطلب غير موجود');
  if (r.status !== 'pending') throw fail('تم البت في هذا الطلب من قبل');
  if (approve) { const plan = P.plans.find(p => p.id === r.planId); if (!plan) throw fail('الباقة لم تعد موجودة، أضفها أو اختر غيرها'); addSub(P, r.serviceId, plan); }
  r.status = approve ? 'approved' : 'rejected'; r.note = String(note || '').trim().slice(0, 200); r.decidedAt = Date.now(); DB.commit();
}
export function savePayInfo({ wallet, instapay, bank }) {
  const P = need(), t = (v, n) => String(v || '').trim().slice(0, n);
  P.payInfo = {
    wallet: { on: !!wallet.on, number: t(wallet.number, 20), name: t(wallet.name, 60), companies: Object.keys(wallet.companies || {}).filter(k => wallet.companies[k]) },
    instapay: { on: !!instapay.on, handle: t(instapay.handle, 60), name: t(instapay.name, 60) },
    bank: { on: !!bank.on, bank: t(bank.bank, 60), account: t(bank.account, 40), name: t(bank.name, 60) }
  }; DB.commit();
}

/* ---- member ID card templates ---- */
import { merge as mergeTpl } from '../core/idtpl.js';
export const listIdTemplates = () => allIdTemplates();
export async function saveIdTemplate(t, file, onProgress = () => {}) {
  const P = need(); if (!Array.isArray(P.idTemplates) || !P.idTemplates.length) P.idTemplates = allIdTemplates();
  const nm = String(t.name || '').trim().slice(0, 30); if (!nm) throw fail('اكتب اسم القالب');
  const rec = mergeTpl({ ...t, name: nm });
  const col = x => /^#[0-9a-f]{6}$/i.test(x || '');
  for (const k of ['c1', 'c2', 'panel', 'ink', 'head', 'accent']) if (!col(rec[k])) throw fail('لون غير صحيح');
  for (const k of Object.keys(rec.els)) { const e = rec.els[k]; e.x = Math.max(.04, Math.min(.96, +e.x || .5)); e.y = Math.max(.04, Math.min(.96, +e.y || .5)); e.s = Math.max(.5, Math.min(1.6, +e.s || 1)); }
  if (file) {
    if (!/^image\/(png|jpe?g|webp)$/.test(file.type)) throw fail('الصورة لازم تكون PNG أو JPG أو WebP');
    if (file.size > 3 * 1024 * 1024) throw fail('الصورة أكبر من 3 ميجا');
    if (!Fl.available()) throw fail('الرفع غير متاح الآن (يلزم الاتصال)');
    const r = await Fl.upload('idbg', file, onProgress, undefined, 'ads'); rec.bgImg = Fl.publicUrl('ads', r.path);
  }
  const i = P.idTemplates.findIndex(x => x.id === rec.id);
  if (i >= 0) P.idTemplates[i] = rec; else { rec.id = uid(); P.idTemplates.push(rec); }
  DB.commit(); return rec.id;
}
export function toggleIdTemplate(id) { const P = need(); if (!Array.isArray(P.idTemplates) || !P.idTemplates.length) P.idTemplates = allIdTemplates(); const t = P.idTemplates.find(x => x.id === id); if (!t) return; if (t.on !== false && P.idTemplates.filter(x => x.on !== false).length < 2) throw fail('لازم يفضل قالب واحد مفعّل على الأقل'); t.on = t.on === false; DB.commit(); }
export function deleteIdTemplate(id) { const P = need(); if (!Array.isArray(P.idTemplates) || !P.idTemplates.length) P.idTemplates = allIdTemplates(); if (P.idTemplates.length < 2) throw fail('لازم يفضل قالب واحد على الأقل'); P.idTemplates = P.idTemplates.filter(x => x.id !== id); if (!P.idTemplates.some(x => x.on !== false)) P.idTemplates[0].on = true; DB.commit(); }
