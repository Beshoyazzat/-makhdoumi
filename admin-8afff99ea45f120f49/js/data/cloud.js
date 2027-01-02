// Supabase connection: real accounts, applications, visit bookings and the developer's platform settings.
// The app keeps its fast local cache (data/db.js); this module pulls the server state into it and pushes changes out.
// Security lives in the database (row level security), never here. Only the public (publishable) key is used.
import * as DB from './db.js';
import { CLOUD, DEV, setDevPhone } from '../config.js';

const URL = 'https://pvzriqtlrycclfpbtcyh.supabase.co';
const KEY = 'sb_publishable_rSoz_xh4vkQ-jVTuzECHaQ_VhObt_76';
const SDK = 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.45.4/+esm';
// Settings the developer controls and every user reads.
export const PUBLIC_KEYS = ['plans', 'locks', 'maint', 'cardPrices', 'payInfo', 'ads', 'contacts', 'aiFree', 'update', 'themes', 'backgrounds', 'sounds', 'maintWin', 'hiddenCards', 'site', 'splash', 'about', 'broadcasts', 'idTemplates'];
// Service data lives in one generic table; the database decides who may read or write each row (membership based).
const REC = ['services', 'memberships', 'members', 'classes', 'curriculum', 'followups', 'distributions', 'messages', 'archives', 'attendance', 'recitation', 'servantAtt', 'chats', 'feedback', 'subs'];
const DEV_REC = ['services', 'memberships', 'members', 'classes', 'subs'];
const colsNow = () => (DEV && devOpenFlag ? DEV_REC : REC);
const arrOf = (d, c) => c === 'subs' ? ((d.platform = d.platform || {}).subs = (d.platform.subs || [])) : (d[c] = d[c] || []);
const keyOf = (c, it) => c === 'memberships' ? it.serviceId + ':' + it.userId : it.id;
const svcOf = (c, it) => c === 'services' ? it.id : (it.serviceId || null);
let lastRec = '1970-01-01T00:00:00Z', recTick = 0;

let lastSig = '', sb = null, ready = false, pulling = false, pushing = false, snap = null, listeners = new Set();
export const SUPA = { URL, KEY };
export const enabled = () => CLOUD && !!sb;
export const client = () => sb;
export const onPulled = f => { listeners.add(f); return () => listeners.delete(f); };
export const emailOf = phone => phone + '@users.makhdoumi.app';
const j = o => JSON.stringify(o);
const net = e => Object.assign(new Error('تعذر الاتصال بالخادم، تأكد من الإنترنت وحاول مرة أخرى'), { user: true, cause: e });

export async function init() {
  if (!CLOUD || ready) return enabled();
  try {
    const m = await Promise.race([import(SDK), new Promise((_, r) => setTimeout(() => r(new Error('timeout')), 8000))]);
    sb = m.createClient(URL, KEY, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false } });
  } catch (e) { sb = null; }
  ready = true;
  if (sb) { DB.freshStart(); DB.setSyncHook(push); }
  return enabled();
}

/* ---------- accounts ---------- */
export async function signUp({ name, phone, password }) {
  let r; try { r = await fetch(URL + '/functions/v1/signup', { method: 'POST', headers: { 'Content-Type': 'application/json', apikey: KEY }, body: j({ name, phone, password }) }); } catch (e) { throw net(e); }
  const b = await r.json().catch(() => ({}));
  if (!r.ok) throw Object.assign(new Error(b.error || 'تعذر إنشاء الحساب'), { user: true });
  return signIn(phone, password);
}
export async function signIn(phone, password) {
  let r; try { r = await sb.auth.signInWithPassword({ email: emailOf(phone), password }); } catch (e) { throw net(e); }
  if (r.error) throw Object.assign(new Error(/network|fetch/i.test(r.error.message) ? 'تعذر الاتصال بالخادم' : 'رقم الهاتف أو كلمة المرور غير صحيحة'), { user: true });
  return r.data.user;
}
export async function signOut() { try { await sb.rpc('dev_lock'); } catch (e) { /* not a developer */ } devOpenFlag = false; try { await sb.auth.signOut(); } catch (e) { /* ignore */ } snap = null; }
export async function changePassword(newp) {
  const r = await sb.auth.updateUser({ password: newp }); if (r.error) throw Object.assign(new Error('تعذر تغيير كلمة المرور، حاول مرة أخرى'), { user: true });
}
export async function sessionUser() { if (!sb) return null; const r = await sb.auth.getSession(); return r.data && r.data.session ? r.data.session.user : null; }
let devOpenFlag = false;
export const devOpen = () => devOpenFlag;
export async function isDeveloper() { try { const r = await sb.rpc('is_dev'); devOpenFlag = r.data === true; return devOpenFlag; } catch (e) { return false; } }
/** none = not a developer account, setup = first run, locked = needs the 3 secrets, open = unlocked for this login. */
export async function devState() { try { const r = await sb.rpc('dev_state'); return r.error ? 'none' : r.data; } catch (e) { return 'none'; } }
export async function devSetup(a, b, c) { const r = await sb.rpc('dev_setup', { a, b, c }); return !r.error && r.data === true; }
export async function devUnlock(a, b, c) { const r = await sb.rpc('dev_unlock', { a, b, c }); return !r.error && r.data === true; }

/* ---------- pull: server -> local cache ---------- */
const toApp = (r, prof) => ({ id: r.id, userId: r.user_id, userName: prof ? prof.name : '', userPhone: prof ? prof.phone : '', church: r.church, address: r.address, fathers: r.fathers, services: r.services, stage: r.stage, notes: r.notes, status: r.status, note: r.note, noVisit: r.no_visit, seenApproved: r.seen_approved, createdAt: Date.parse(r.created_at) });
const toBooking = r => ({ id: r.id, appId: r.app_id, userId: r.user_id, date: r.day, time: r.slot, phone: r.phone, at: Date.parse(r.created_at) });

export async function pull(fromPush, full) {
  if (fromPush === 'full') { fromPush = false; full = true; }
  if (!sb || pulling || (pushing && !fromPush)) return false;
  const au = await sessionUser(); if (!au) return false;
  pulling = true;
  try {
    const d = DB.get();
    const [pr, ap, bk, st, ts] = await Promise.all([
      sb.from('profiles').select('*'), sb.from('applications').select('*'), sb.from('bookings').select('*'),
      sb.from('platform_settings').select('*'), sb.rpc('taken_slots')
    ]);
    if (pr.error || ap.error || bk.error || st.error) return false;
    const profs = Object.fromEntries(pr.data.map(p => [p.id, p]));
    if (DEV && profs[au.id] && await isDeveloper()) setDevPhone(profs[au.id].phone);
    // users: yourself for a normal user, everyone for the developer (the database decides which rows come back)
    const old = Object.fromEntries(d.users.map(u => [u.id, u]));
    d.users = pr.data.map(p => ({ ...(old[p.id] || { photo: null, prefs: {}, email: '' }), id: p.id, name: p.name, phone: p.phone, banned: p.banned, createdAt: Date.parse(p.created_at) }));
    d.applications = ap.data.map(r => toApp(r, profs[r.user_id]));
    const P = (d.platform = d.platform || {});
    const set = Object.fromEntries(st.data.map(s => [s.key, s.value]));
    PUBLIC_KEYS.forEach(k => { if (set[k] !== undefined) P[k] = set[k]; });
    const v = (P.visits = P.visits || {}); const sv = set.visits || {};
    v.open = sv.open || { days: [], months: [], years: [] }; v.window = sv.window || { from: '10:00', to: '18:00', step: 60 };
    // own bookings (dev: all) plus the day/time of everyone else's, so a taken slot can never be picked
    const mine = bk.data.map(toBooking), have = new Set(mine.map(b => b.date + '|' + b.time));
    const others = (ts.data || []).filter(t => !have.has(t.day + '|' + t.slot)).map(t => ({ id: 'x' + t.day + t.slot, appId: '', userId: '', date: t.day, time: t.slot, phone: '', at: 0, other: true }));
    v.bookings = mine.concat(others);
    const PQ_COLS = 'id,user_id,service_id,service_name,plan_id,plan_name,price,method,company,from_number,holder,status,note,created_at,decided_at';
    const loadPay = async () => { const pq = await sb.from('payment_requests').select(DEV ? '*' : PQ_COLS).order('created_at', { ascending: false });
      if (!pq.error) P.payReqs = pq.data.map(r => ({ id: r.id, userId: r.user_id, userName: (profs[r.user_id] || {}).name || '', userPhone: (profs[r.user_id] || {}).phone || '', serviceId: r.service_id, serviceName: r.service_name, planId: r.plan_id, planName: r.plan_name, price: r.price, method: r.method, company: r.company, fromNumber: r.from_number, holder: r.holder, proof: r.proof, status: r.status, note: r.note, createdAt: Date.parse(r.created_at), decidedAt: r.decided_at ? Date.parse(r.decided_at) : 0 })); };
    // the independent server reads run together instead of one after another
    const [, okR] = await Promise.all([loadPay(), pullRecords(d, full || !snap), pullMessages(d, profs, au.id), pullInvites(d)]).then(r => [r[0], r[1]]);
    snap = take();
    const sig = j([d.users.map(u => [u.id, u.name, u.banned]), d.applications, v.bookings, set, recSig(d), recTick, P.threads, d.invitations, (P.payReqs || []).map(r => [r.id, r.status, r.note])]);
    if (sig !== lastSig) { lastSig = sig; DB.commit(true); listeners.forEach(f => { try { f(); } catch (e) { /* ignore */ } }); }
    setConn(true);
    return true;
  } catch (e) { setConn(false); return false; } finally { pulling = false; }
}


/* ---------- service records (members, attendance, services, ...) ---------- */
let sigN = 0;
const recSig = d => { sigN = 0; return colsNow().map(c => { const a = arrOf(d, c); return a.length + ':' + (a.length ? a[a.length - 1].at || a[a.length - 1].createdAt || '' : ''); }).join('|'); };
async function pullRecords(d, full) {
  const cols = colsNow();
  if (full) { lastRec = '1970-01-01T00:00:00Z'; REC.forEach(c => { if (c !== 'subs') d[c] = []; }); (d.platform = d.platform || {}).subs = []; }
  let since = lastRec;
  for (;;) {
    const r = await sb.from('records').select('*').in('collection', cols).gt('updated_at', since).order('updated_at', { ascending: true }).limit(1000);
    if (r.error) return false;
    for (const row of r.data) {
      if (!cols.includes(row.collection)) continue; recTick++;
      const a = arrOf(d, row.collection); const i = a.findIndex(x => keyOf(row.collection, x) === row.id);
      if (row.deleted) { if (i >= 0) a.splice(i, 1); } else if (i >= 0) a[i] = row.data; else a.push(row.data);
    }
    if (r.data.length) lastRec = since = r.data[r.data.length - 1].updated_at;
    if (r.data.length < 1000) break;
  }
  return true;
}
const recSnap = d => Object.fromEntries(colsNow().map(c => [c, Object.fromEntries(arrOf(d, c).map(it => [keyOf(c, it), j(it)]))]));
async function pushRecords(d, nowRecs) {
  const was = snap.recs || {}, errs = [];
  for (const c of colsNow()) {
    const cur = Object.fromEntries(arrOf(d, c).map(it => [keyOf(c, it), it])), old = was[c] || {}, rows = [];
    for (const [k, it] of Object.entries(cur)) if (old[k] !== ((nowRecs[c] || {})[k])) rows.push({ collection: c, id: k, service_id: svcOf(c, it), data: it, deleted: false });
    for (const k of Object.keys(old)) if (cur[k] === undefined) { let o = {}; try { o = JSON.parse(old[k]); } catch (e) { /* ignore */ } rows.push({ collection: c, id: k, service_id: svcOf(c, o), data: {}, deleted: true }); }
    for (let i = 0; i < rows.length; i += 100) { const r = await sb.from('records').upsert(rows.slice(i, i + 100), { onConflict: 'collection,id' }); if (r.error) errs.push(r.error.message); }
  }
  return errs;
}

/* ---------- messages between a user and the developer ---------- */
async function pullMessages(d, profs, myId) {
  const r = await sb.from('dev_messages').select('*').order('created_at', { ascending: true }).limit(1000);
  if (r.error) return;
  const by = {};
  for (const m of r.data) {
    const t = by[m.thread_user] = by[m.thread_user] || { id: m.thread_user, userId: m.thread_user, userName: (profs[m.thread_user] || {}).name || '', phone: (profs[m.thread_user] || {}).phone || '', serviceName: '', messages: [], unreadDev: 0, unreadUser: 0 };
    t.messages.push({ id: m.id, from: m.from_dev ? 'dev' : 'user', text: m.body, at: Date.parse(m.created_at) });
    if (!m.from_dev) t.serviceName = m.service_name || t.serviceName;
    if (!m.read_by_other) { if (m.from_dev) t.unreadUser++; else t.unreadDev++; }
  }
  ((d.platform = d.platform || {}).threads) = Object.values(by);
}
export async function sendMsg(threadUser, fromDev, text, serviceName) {
  const r = await sb.from('dev_messages').insert({ thread_user: threadUser, from_dev: !!fromDev, body: String(text).slice(0, 1000), service_name: serviceName || '' });
  if (r.error) throw Object.assign(new Error('تعذر إرسال الرسالة، حاول مرة أخرى'), { user: true });
  await pull(true);
}
export async function markMsgsRead(threadUser, fromDev) {
  await sb.from('dev_messages').update({ read_by_other: true }).eq('thread_user', threadUser).eq('from_dev', !!fromDev).eq('read_by_other', false);
}

/* ---------- invitations: one 6-character code, valid 5 minutes ---------- */
async function pullInvites(d) {
  const r = await sb.from('invitations').select('*').order('created_at', { ascending: false }).limit(200);
  if (r.error) return;
  d.invitations = r.data.map(i => ({ id: i.code, code: i.code, serviceId: i.service_id, role: i.role, label: i.label, phone: i.phone, classId: i.class_id, createdAt: Date.parse(i.created_at), expires: Date.parse(i.expires_at), status: i.revoked ? 'revoked' : i.used_at ? 'used' : 'pending' }));
}
export async function createInvite(sid, role, label, phone, classId) {
  const r = await sb.rpc('create_invitation', { sid, p_role: role, p_label: label, p_phone: phone, p_class: classId });
  if (r.error) throw Object.assign(new Error('تعذر إنشاء الدعوة، تأكد من صلاحيتك وحاول مرة أخرى'), { user: true });
  await pull(); return r.data;
}
export async function redeemInvite(code) {
  const r = await sb.rpc('redeem_invitation', { p_code: code });
  if (r.error) throw Object.assign(new Error('تعذر الاتصال بالخادم'), { user: true });
  return r.data;
}
export async function revokeInvite(code) { await sb.rpc('revoke_invitation', { p_code: code }); await pull(); }

/* ---------- push: local changes -> server ---------- */
function take() {
  const d = DB.get(), P = d.platform || {}, v = P.visits || { open: { days: [], months: [], years: [] }, window: {}, bookings: [] };
  return {
    apps: Object.fromEntries((d.applications || []).map(a => [a.id, j([a.status, a.note || '', !!a.noVisit, !!a.seenApproved, a.church, a.address, a.fathers, a.services, a.stage, a.notes])])),
    books: Object.fromEntries((v.bookings || []).filter(b => !b.other).map(b => [b.id, j([b.appId, b.date, b.time, b.phone])])),
    set: Object.fromEntries(PUBLIC_KEYS.map(k => [k, j(P[k] === undefined ? null : P[k])]).concat([['visits', j({ open: v.open, window: v.window })]])),
    users: Object.fromEntries((d.users || []).map(u => [u.id, j([u.name, !!u.banned])])),
    pays: Object.fromEntries(((P.payReqs) || []).map(r => [r.id, j([r.status, r.note || ''])])),
    recs: recSnap(d)
  };
}
export async function push() {
  if (!sb || !snap) return;
  if (pulling) { setTimeout(push, 300); return; }
  if (pushing) { pushing = 'again'; return; }
  pushing = true;
  try {
    const au = await sessionUser(); if (!au || !snap) return;
    const d = DB.get(), now = take(), P = d.platform || {}, v = P.visits || {}, tasks = [];
    const dev = await isDeveloper();
    for (const a of d.applications || []) {
      const was = snap.apps[a.id], cur = now.apps[a.id]; if (was === cur) continue;
      const row = { church: a.church, address: a.address, fathers: a.fathers, services: a.services, stage: a.stage, notes: a.notes || '', no_visit: !!a.noVisit, seen_approved: !!a.seenApproved };
      if (dev) { row.status = a.status; row.note = a.note || ''; }
      if (was === undefined) tasks.push(sb.from('applications').insert({ id: a.id, user_id: a.userId, ...row }));
      else tasks.push(sb.from('applications').update(row).eq('id', a.id));
      if (!dev && was !== undefined && JSON.parse(was)[0] === 'rejected' && a.status === 'new') tasks.push(sb.from('applications').update({ status: 'new' }).eq('id', a.id));
    }
    for (const id of Object.keys(snap.apps)) if (now.apps[id] === undefined) tasks.push(sb.from('applications').delete().eq('id', id));
    for (const b of (v.bookings || []).filter(x => !x.other)) if (snap.books[b.id] === undefined) tasks.push(sb.from('bookings').insert({ id: b.id, app_id: b.appId, user_id: b.userId, day: b.date, slot: b.time, phone: b.phone }));
    for (const id of Object.keys(snap.books)) if (now.books[id] === undefined) tasks.push(sb.from('bookings').delete().eq('id', id));
    if (dev) for (const k of Object.keys(now.set)) if (now.set[k] !== snap.set[k]) tasks.push(sb.from('platform_settings').upsert({ key: k, value: k === 'visits' ? { open: v.open, window: v.window } : P[k] === undefined ? null : P[k], updated_at: new Date().toISOString() }));
    for (const u of d.users || []) {
      if (snap.users[u.id] === now.users[u.id] || snap.users[u.id] === undefined) continue;
      const was = JSON.parse(snap.users[u.id]); const row = { name: u.name }; if (dev && was[1] !== !!u.banned) row.banned = !!u.banned;
      tasks.push(sb.from('profiles').update(row).eq('id', u.id));
    }
    for (const r of P.payReqs || []) {
      const was = snap.pays[r.id];
      if (was === undefined) tasks.push(sb.from('payment_requests').insert({ id: r.id, user_id: r.userId, service_id: r.serviceId, service_name: r.serviceName, plan_id: r.planId, plan_name: r.planName, price: r.price, method: r.method, company: r.company || '', from_number: r.fromNumber || '', holder: r.holder || '', proof: r.proof || '' }));
      else if (dev && was !== now.pays[r.id]) tasks.push(sb.from('payment_requests').update({ status: r.status, note: r.note || '' }).eq('id', r.id));
    }
    const recErr = await pushRecords(d, now.recs);
    if (!tasks.length && j(snap.recs) === j(now.recs)) return;
    const res = await Promise.all(tasks);
    const bad = res.find(r => r && r.error) || (recErr.length && { error: { message: recErr[0] } });
    if (bad) { window.dispatchEvent(new CustomEvent('cloud-error', { detail: bad.error.message })); }
    await pull(true); // always end from the server's truth
  } catch (e) { window.dispatchEvent(new CustomEvent('cloud-error', { detail: String(e && e.message) })); }
  finally { const again = pushing === 'again'; pushing = false; if (again) push(); }
}
let conn = true;
function setConn(ok) { if (conn === ok) return; conn = ok; window.dispatchEvent(new CustomEvent('cloud-conn', { detail: ok })); }
export const connected = () => conn && (typeof navigator === 'undefined' || navigator.onLine !== false);
let timer = null;
export function startPolling() {
  if (!sb || timer) return;
  timer = setInterval(() => { if (!document.hidden && navigator.onLine !== false) pull(); }, 30000 + Math.floor(Math.random() * 10000));   // jitter: thousands of phones never hit the server at the same second
  window.addEventListener('online', () => pull());
  document.addEventListener('visibilitychange', () => { if (!document.hidden) pull(); });
}
