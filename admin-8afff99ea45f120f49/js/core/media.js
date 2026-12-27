// Large files (ad videos up to 1 GB) live in IndexedDB, not in the data store. Replaced by cloud storage with Supabase.
import { uid } from './util.js';
export const MAX_BYTES = 1024 * 1024 * 1024;
const open = () => new Promise((res, rej) => { const r = indexedDB.open('aripsalin-media', 1); r.onupgradeneeded = () => r.result.createObjectStore('m'); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
const run = async (mode, f) => { const db = await open(); return new Promise((res, rej) => { const tx = db.transaction('m', mode); const rq = f(tx.objectStore('m')); tx.oncomplete = () => res(rq && rq.result); tx.onerror = () => rej(tx.error); tx.onabort = () => rej(tx.error || new Error('تعذر الحفظ، المساحة غير كافية')); }); };
export async function put(blob) { const id = uid(); await run('readwrite', s => s.put(blob, id)); return id; }
export const del = id => run('readwrite', s => s.delete(id)).catch(() => 0);
const cache = new Map();
export async function url(id) { if (cache.has(id)) return cache.get(id); const b = await run('readonly', s => s.get(id)); if (!b) return ''; const u = URL.createObjectURL(b); cache.set(id, u); return u; }
