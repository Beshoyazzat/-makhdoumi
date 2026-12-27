// Temporary local data store. Every page talks to data/auth.js and data/services.js only,
// so at the end only these files are replaced with Supabase calls.
import { safeStore, uid } from '../core/util.js';
import { DEV } from '../config.js';

const store = safeStore('localStorage');
// Developer preview runs on a separate demo store so no real account is touched.
export const DEMO = (() => { try { return !!(DEV && sessionStorage.getItem('dev_preview')); } catch (e) { return false; } })();
const NS = DEMO ? '.demo' : '';
export const NSX = NS;
const KEY = 'aripsalin.v1' + NS;
export const persistent = (() => { try { localStorage.setItem('__p', '1'); localStorage.removeItem('__p'); return true; } catch (e) { return false; } })();

const fresh = () => ({
  v: 1, users: [], services: [], memberships: [], sessions: [],
  members: [], classes: [], invitations: [], curriculum: [], followups: [], distributions: [], messages: [], archives: [], chats: [], attendance: [], recitation: [], servantAtt: [], feedback: [],
  otp: null, attempts: {}
});
let db;
try { db = Object.assign(fresh(), JSON.parse(store.getItem(KEY) || '{}')); } catch (e) { db = fresh(); }
const listeners = new Set();

export const get = () => db;
export function commit() {
  try { store.setItem(KEY, JSON.stringify(db)); } catch (e) { /* storage full or blocked: data stays in memory */ }
  listeners.forEach(f => f());
}
export const onChange = f => { listeners.add(f); return () => listeners.delete(f); };

export function deviceId() {
  let id = store.getItem('aripsalin.device');
  if (!id) { id = uid(); store.setItem('aripsalin.device', id); }
  return id;
}
export const sessionStore = { get: () => store.getItem('aripsalin.session' + NS), set: v => store.setItem('aripsalin.session' + NS, v), del: () => store.removeItem('aripsalin.session' + NS) };
export const localPref = {
  get: (k, d) => { const v = store.getItem('aripsalin.pref.' + k); return v == null ? d : v; },
  set: (k, v) => store.setItem('aripsalin.pref.' + k, v)
};
