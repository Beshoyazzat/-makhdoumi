// Supabase connection: real accounts, applications, visit bookings and the developer's platform settings.
// The app keeps its fast local cache (data/db.js); this module pulls the server state into it and pushes changes out.
// Security lives in the database (row level security), never here. Only the public (publishable) key is used.
import * as DB from './db.js';
import { CLOUD, DEV, setDevPhone } from '../config.js';

const URL = 'https://pvzriqtlrycclfpbtcyh.supabase.co';
const KEY = 'sb_publishable_rSoz_xh4vkQ-jVTuzECHaQ_VhObt_76';
const SDK = 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.45.4/+esm';
// Settings the developer controls and every user reads.
export const PUBLIC_KEYS = ['plans', 'locks', 'maint', 'ads', 'contacts', 'aiFree', 'update', 'themes', 'maintWin', 'hiddenCards', 'site', 'splash', 'about'];

let lastSig = '', sb = null, ready = false, pulling = false, pushing = false, snap = null, listeners = new Set();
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

export async function pull(fromPush) {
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
    snap = take();
    DB.commit(true);
    const sig = j([d.users.map(u => [u.id, u.name, u.banned]), d.applications, v.bookings, set]);
    if (sig !== lastSig) { lastSig = sig; listeners.forEach(f => { try { f(); } catch (e) { /* ignore */ } }); }
    return true;
  } catch (e) { return false; } finally { pulling = false; }
}

/* ---------- push: local changes -> server ---------- */
function take() {
  const d = DB.get(), P = d.platform || {}, v = P.visits || { open: { days: [], months: [], years: [] }, window: {}, bookings: [] };
  return {
    apps: Object.fromEntries((d.applications || []).map(a => [a.id, j([a.status, a.note || '', !!a.noVisit, !!a.seenApproved, a.church, a.address, a.fathers, a.services, a.stage, a.notes])])),
    books: Object.fromEntries((v.bookings || []).filter(b => !b.other).map(b => [b.id, j([b.appId, b.date, b.time, b.phone])])),
    set: Object.fromEntries(PUBLIC_KEYS.map(k => [k, j(P[k] === undefined ? null : P[k])]).concat([['visits', j({ open: v.open, window: v.window })]])),
    users: Object.fromEntries((d.users || []).map(u => [u.id, j([u.name, !!u.banned])]))
  };
}
export async function push() {
  if (!sb || !snap) return;
  if (pulling) { setTimeout(push, 300); return; }
  if (pushing) { pushing = 'again'; return; }
  pushing = true;
  try {
    const au = await sessionUser(); if (!au) return;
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
    if (!tasks.length) return;
    const res = await Promise.all(tasks);
    const bad = res.find(r => r && r.error);
    if (bad) { window.dispatchEvent(new CustomEvent('cloud-error', { detail: bad.error.message })); }
    await pull(true); // always end from the server's truth
  } catch (e) { window.dispatchEvent(new CustomEvent('cloud-error', { detail: String(e && e.message) })); }
  finally { const again = pushing === 'again'; pushing = false; if (again) push(); }
}
let timer = null;
export function startPolling() {
  if (!sb || timer) return;
  timer = setInterval(() => { if (!document.hidden) pull(); }, 20000);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) pull(); });
}
