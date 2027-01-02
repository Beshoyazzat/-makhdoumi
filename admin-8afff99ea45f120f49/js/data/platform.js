// Platform-wide settings the developer controls: plans, locked cards, ads, contact numbers, messages.
// Users only READ these (plus send messages to the developer). Writes live in the developer build only.
import { DEFAULTS as DEFAULT_ID_TPL } from '../core/idtpl.js';
import * as DB from './db.js';
import * as Cloud from './cloud.js';
import { fail, me } from './auth.js';
import { uid, clone } from '../core/util.js';

export const plat = () => {
  const d = DB.get(); const P = (d.platform = d.platform || {});
  for (const [k, v] of Object.entries({ plans: [], locks: [], maint: [], cardPrices: {}, payReqs: [], payInfo: { wallet: { on: true, number: '', name: '', companies: ['vodafone', 'orange', 'etisalat', 'we'] }, instapay: { on: true, handle: '', name: '' }, bank: { on: true, bank: '', account: '', name: '' } }, subs: [], ads: [], contacts: { whatsapp: '', phones: [], socials: [] }, threads: [], broadcasts: [], aiFree: 3, aiUsage: {}, adViews: {}, update: null, themes: [], backgrounds: [], idTemplates: null, sounds: { message: { tone: 'chime', url: '' }, reminder: { on: true, tone: 'bell', url: '', time: '08:00', text: 'النهاردة يوم الخدمة، ما تنساش تاخد الغياب' } }, maintWin: null, hiddenCards: [], visits: { from: '', to: '', times: ['10:00', '12:00', '14:00', '16:00'], offDays: [], bookings: [] }, site: { maint: false, msg: '' }, splash: { style: 'cine', logo: '', tagline: 'راعي الخدمة', verse: '«سَبِّحُوا الرَّبَّ، لأَنَّ التَّسْبِيحَ حَسَنٌ»' }, about: { title: '', text: '' } })) if (P[k] === undefined) P[k] = v;
  return P;
};

/* ---- subscriptions ---- */
export function activeSubs(sid) {
  const now = Date.now(), P = plat();
  return P.subs.filter(s => s.serviceId === sid && s.until > now).map(s => ({ ...clone(s), plan: clone(P.plans.find(p => p.id === s.planId) || null) })).filter(s => s.plan);
}
/* ---- real durations: a monthly plan ends on the same day-number next month (local midnight), days plans end after N x 24h ---- */
export function addMonths(ts, n) { const d = new Date(ts), m = d.getMonth() + n, dim = new Date(d.getFullYear(), m + 1, 0).getDate(); return new Date(d.getFullYear(), m, Math.min(d.getDate(), dim)).getTime(); }
export const planUntil = (plan, from) => (plan.months > 0 ? addMonths(from, plan.months) : from + (plan.days || 30) * 864e5);
export const planLen = p => p.months > 0 ? (p.months === 1 ? 'شهر' : p.months === 2 ? 'شهرين' : p.months <= 10 ? p.months + ' شهور' : p.months + ' شهراً') : (p.days ? p.days + ' يوم' : '');
export const daysLeft = until => Math.max(0, Math.ceil((until - Date.now()) / 864e5));
/* every subscription of a service (including finished ones), newest end first, with its plan */
export function allSubs(sid) { const P = plat(), now = Date.now(); return P.subs.filter(s => s.serviceId === sid).map(s => { const plan = P.plans.find(p => p.id === s.planId); return { ...clone(s), start: s.start || s.grantedAt, planName: (plan && plan.name) || s.planName || 'باقة', plan: plan ? clone(plan) : null, active: s.until > now, left: daysLeft(s.until) }; }).sort((a, b) => b.until - a.until); }
/* a finished subscription that used to cover this card (so the paywall can say "renew") */
export function expiredFor(key, sid) { if (activeSubs(sid).some(s => s.plan.all || s.plan.cards.includes(key))) return null; return allSubs(sid).find(s => !s.active && s.plan && (s.plan.all || s.plan.cards.includes(key))) || null; }
/* closest ending active subscription, used for the "renew soon" reminder */
export function endingSoon(sid, days = 3) { const a = allSubs(sid).filter(s => s.active && s.left <= days).sort((x, y) => x.until - y.until)[0]; return a || null; }
export const lockSig = sid => plat().locks.filter(k => isLocked(k, sid)).sort().join(',');
export const isLocked = (key, sid) => plat().locks.includes(key) && !activeSubs(sid).some(s => s.plan.all || s.plan.cards.includes(key));
export const listPlans = () => clone(plat().plans);
export const getContacts = () => { const c = clone(plat().contacts); c.socials = c.socials || []; return c; };
export const getSplash = () => clone(plat().splash);
export const siteLogo = () => plat().splash.logo || '';
export const getAbout = () => clone(plat().about);
export const waLink = (number, text = '') => 'https://wa.me/' + String(number || '').replace(/\D/g, '').replace(/^0/, '2') + (text ? '?text=' + encodeURIComponent(text) : '');

/* ---- ads ---- */
export const nextAd = () => clone(plat().ads.find(a => a.active && a.src) || null);

/* ---- messages between a user and the developer ---- */
const mine = () => plat().threads.find(t => t.userId === me().id);
export function myThread() { const t = mine(); return t ? clone(t) : { messages: [] }; }
export function sendToDeveloper(text, serviceName = '') {
  const t = String(text || '').trim().slice(0, 1000); if (t.length < 2) throw fail('اكتب رسالتك أولاً');
  const u = me(); let th = mine();
  if (!th) { th = { id: uid(), userId: u.id, userName: u.name, phone: u.phone, messages: [], unreadDev: 0, unreadUser: 0 }; plat().threads.push(th); }
  th.userName = u.name; th.serviceName = serviceName; th.messages.push({ from: 'user', text: t, at: Date.now() }); th.unreadDev++; DB.commit();
  if (Cloud.enabled()) Cloud.sendMsg(u.id, false, t, serviceName).catch(e => window.dispatchEvent(new CustomEvent('cloud-error', { detail: e && e.message })));
}
export function markThreadReadByUser() { const t = mine(); if (t && t.unreadUser) { t.unreadUser = 0; DB.commit(); if (Cloud.enabled()) Cloud.markMsgsRead(me().id, true).catch(() => {}); } }
export const unreadFromDeveloper = () => { try { const t = mine(); const b = plat().broadcasts.length; return (t ? t.unreadUser : 0); } catch { return 0; } };
export function myBroadcasts(sid) { return clone(plat().broadcasts.filter(b => b.target === 'all' || b.target === sid).sort((a, b) => b.at - a.at)); }

/* ---- maintenance (card closed for everyone, even subscribers) ---- */
export const isHiddenCard = key => plat().hiddenCards.includes(key);
export const cardPrice = key => { const v = (plat().cardPrices || {})[key]; return v ? clone(v) : null; };
export const isMaint = key => plat().maint.includes(key);
export const siteMaint = () => clone(plat().site);

/* ---- ads: how many times each user sees the live ad ---- */
const adKey = ad => me().id + ':' + ad.id;
export function adForMe() {
  const ad = nextAd(); if (!ad) return null;
  const max = +ad.maxViews || 0; if (max && (plat().adViews[adKey(ad)] || 0) >= max) return null;
  return ad;
}
export function countAdView(ad) { const P = plat(); P.adViews[adKey(ad)] = (P.adViews[adKey(ad)] || 0) + 1; DB.commit(); }

/* ---- companion (رفيقي): free messages before a subscription is required ---- */
const aiCovered = sid => activeSubs(sid).some(s => s.plan.all || s.plan.cards.includes('companion'));
export function aiQuota(sid) {
  const P = plat(), used = P.aiUsage[me().id] || 0;
  if (aiCovered(sid)) return { free: false, left: Infinity, used, limit: 0 };
  const limit = +P.aiFree || 0; if (!limit) return { free: false, left: Infinity, used, limit: 0 };
  return { free: true, left: Math.max(0, limit - used), used, limit };
}
export function aiCount() { const P = plat(); P.aiUsage[me().id] = (P.aiUsage[me().id] || 0) + 1; DB.commit(); }

/* ---- what the user has not seen yet from the developer ---- */
export function unseenBroadcasts(sid) { const seen = +localStorage.getItem('aripsalin.bcseen.' + me().id) || 0; return myBroadcasts(sid).filter(b => b.at > seen); }
export function markBroadcastsSeen() { try { localStorage.setItem('aripsalin.bcseen.' + me().id, String(Date.now())); } catch (e) { /* ignore */ } }
export function unreadTotal(sid) { try { const t = mine(); return (t ? t.unreadUser : 0) + unseenBroadcasts(sid).length; } catch (e) { return 0; } }

/* ---- app update notice (shown once per version, centered, on open) ---- */
export function pendingUpdate() { const u = plat().update; if (!u) return null; let seen = ''; try { seen = localStorage.getItem('aripsalin.upd' + DB.NSX) || ''; } catch (e) { /* ignore */ } return seen === u.version ? null : clone(u); }
export function ackUpdate() { const u = plat().update; if (u) try { localStorage.setItem('aripsalin.upd' + DB.NSX, u.version); } catch (e) { /* ignore */ } }

/* ---- inbox: messages from the app/developer to this user (read only) ---- */
export function inboxItems(sid) {
  const t = mine(), items = [], seen = +(localStorage.getItem('aripsalin.bcseen.' + me().id) || 0);
  if (t) { const dev = t.messages.filter(m => m.from === 'dev'); const un = t.unreadUser || 0; dev.forEach((m, i) => items.push({ id: 'm' + m.at, kind: 'support', title: 'مخدومي', text: m.text, at: m.at, unread: i >= dev.length - un })); }
  myBroadcasts(sid).forEach(b => items.push({ id: 'b' + b.id, kind: 'broadcast', title: 'مخدومي', text: b.text, at: b.at, unread: b.at > seen }));
  return items.sort((a, b) => b.at - a.at);
}

export const getSounds = () => { const S = clone(plat().sounds || {}); S.message = S.message || { tone: 'chime', url: '' }; S.reminder = S.reminder || { on: true, tone: 'bell', url: '', time: '08:00', text: 'النهاردة يوم الخدمة، ما تنساش تاخد الغياب' }; return S; };

/* ---- background library (developer adds, users pick) ---- */
export const listBackgrounds = () => clone((plat().backgrounds || []).filter(b => b.on));
export const getBackground = id => { const b = (plat().backgrounds || []).find(x => x.id === id && x.on); return b ? clone(b) : null; };

/* ---- seasonal themes (decorations over the screens) ---- */
export function activeThemes() {
  const now = Date.now();
  return clone(plat().themes.filter(t => t.on && (!t.from || now >= new Date(t.from).getTime()) && (!t.to || now <= new Date(t.to).getTime() + 864e5)));
}

/* ---- expected maintenance window (set by the developer) ---- */
export function maintInfo() { const w = plat().maintWin; if (!w) return null; const left = w.until - Date.now(); return { until: w.until, note: w.note || '', left, over: left <= 0 }; }
export function fmtLeft(ms) {
  const m = Math.max(1, Math.round(ms / 6e4)); if (m < 60) return m + ' دقيقة';
  const h = Math.floor(m / 60), r = m % 60; if (h < 24) return h === 1 ? 'ساعة' + (r ? ' و' + r + ' دقيقة' : '') : h + ' ساعات' + (r ? ' و' + r + ' دقيقة' : '');
  const d = Math.floor(h / 24), hh = h % 24; return (d === 1 ? 'يوم' : d + ' أيام') + (hh ? ' و' + hh + ' ساعة' : '');
}
export const maintLine = () => { const i = maintInfo(); if (!i) return ''; return i.over ? 'تأخرت الصيانة قليلاً، نعود قريباً جداً' : 'متوقع أن تنتهي خلال ' + fmtLeft(i.left); };

/* ---- plan promotion: a plan the developer chose to advertise, shown once in a while like the update notice ---- */
const pk = id => 'aripsalin.promo.' + DB.NSX + '.' + me().id + '.' + id;
const pget = id => { try { return JSON.parse(localStorage.getItem(pk(id)) || '{}'); } catch { return {}; } };
export function pendingPromo(sid) {
  const now = Date.now();
  for (const p of plat().plans) {
    const pr = p.promo; if (!pr || !pr.on) continue;
    if (activeSubs(sid).some(s => s.plan.id === p.id || s.plan.all)) continue;
    const st = pget(p.id); if (pr.max && (st.shown || 0) >= pr.max) continue; if (st.next && now < st.next) continue;
    return clone(p);
  }
  return null;
}
export function promoSeen(p, snoozeHours) { try { const st = pget(p.id); st.shown = (st.shown || 0) + 1; st.next = Date.now() + Math.max(1, +snoozeHours || (p.promo && p.promo.every) || 24) * 36e5; localStorage.setItem(pk(p.id), JSON.stringify(st)); } catch (e) { /* ignore */ } }
export function fmtClock(ms) { const t = Math.max(0, Math.floor(ms / 1000)), d = Math.floor(t / 86400), h = Math.floor(t % 86400 / 3600), m = Math.floor(t % 3600 / 60), x = t % 60, z = n => String(n).padStart(2, '0'); return (d ? d + ' يوم ' : '') + z(h) + ':' + z(m) + ':' + z(x); }

/* ---- payments: the user sends a transfer request, the developer reviews it ---- */
export const PAY_COMPANIES = { vodafone: 'فودافون كاش', orange: 'أورانج كاش', etisalat: 'اتصالات كاش', we: 'WE Pay' };
export const PAY_METHODS = { wallet: 'محفظة إلكترونية', instapay: 'إنستا باي', bank: 'تحويل بنكي' };
export const payInfo = () => clone(plat().payInfo);
export const payMethods = () => { const i = plat().payInfo; return ['wallet', 'instapay', 'bank'].filter(k => i[k] && i[k].on); };
export const myPayReqs = () => { const u = me(); return clone(plat().payReqs.filter(r => r.userId === u.id)).sort((a, b) => b.createdAt - a.createdAt); };
export const getPayReq = id => { const r = plat().payReqs.find(x => x.id === id); return r ? clone(r) : null; };
export function submitPayment({ plan, serviceId, serviceName, method, company, fromNumber, holder, proof }) {
  const u = me(), P = plat();
  if (!plan) throw fail('اختر باقة');
  if (!['wallet', 'instapay', 'bank'].includes(method)) throw fail('اختر طريقة الدفع');
  if (method === 'wallet' && !PAY_COMPANIES[company]) throw fail('اختر شركة المحفظة');
  const num = String(fromNumber || '').trim(), hn = String(holder || '').trim();
  if (num.length < 6) throw fail('اكتب رقم التحويل أو رقم الحساب الذي حوّلت منه');
  if (hn.length < 3) throw fail('اكتب اسم صاحب الحساب');
  if (!proof) throw fail('ارفع صورة إثبات التحويل');
  if (P.payReqs.filter(r => r.userId === u.id && r.status === 'pending').length >= 3) throw fail('لديك طلبات قيد المراجعة بالفعل، انتظر الرد عليها');
  const r = { id: uid(), userId: u.id, userName: u.name, userPhone: u.phone, serviceId, serviceName, planId: plan.id, planName: plan.name, price: plan.price, method, company: method === 'wallet' ? company : '', fromNumber: num, holder: hn, proof, status: 'pending', note: '', createdAt: Date.now(), decidedAt: 0 };
  P.payReqs.push(r); DB.commit(); return clone(r);
}

/* ---- ID card templates (developer-made; null = built-in defaults) ---- */
export const allIdTemplates = () => { const l = plat().idTemplates; return clone(Array.isArray(l) && l.length ? l : DEFAULT_ID_TPL()); };
export const idTemplates = () => allIdTemplates().filter(t => t.on !== false);
