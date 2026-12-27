// Small shared helpers: DOM, dates, validation, hashing, images.
export const $ = (s, e) => (e || document).querySelector(s);
export const $$ = (s, e) => [...(e || document).querySelectorAll(s)];
export const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const uid = () => (crypto.randomUUID ? crypto.randomUUID() : 'i' + Date.now().toString(36) + Math.random().toString(36).slice(2, 10));
const pad = n => String(n).padStart(2, '0');
export const isoDate = d => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
export const today = () => isoDate(new Date());
export const fmtDate = s => s ? new Date(s.length === 10 ? s + 'T00:00:00' : s).toLocaleDateString('ar-EG-u-nu-latn', { day: 'numeric', month: 'long', year: 'numeric' }) : '—';
export const fmtTime = t => t ? new Date(t).toLocaleString('ar-EG-u-nu-latn', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }) : '—';
export const sleep = ms => new Promise(r => setTimeout(r, ms));
export const clone = o => (o === undefined ? undefined : JSON.parse(JSON.stringify(o)));

export const digits = s => String(s == null ? '' : s)
  .replace(/[\u0660-\u0669]/g, d => d.charCodeAt(0) - 1632)
  .replace(/[\u06F0-\u06F9]/g, d => d.charCodeAt(0) - 1776);
export const normAr = s => String(s || '').replace(/[\u064B-\u065F\u0640]/g, '').replace(/[أإآٱ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي').toLowerCase().replace(/\s+/g, ' ').trim();

/* ---- validators: each returns {ok, value, msg} ---- */
const OPS = { '010': 'فودافون', '011': 'اتصالات', '012': 'أورنج', '015': 'وي' };
export function vPhone(raw, required = true) {
  let s = digits(raw).replace(/[\s\-()]/g, '');
  if (!s) return required ? { ok: false, msg: 'اكتب رقم الموبايل' } : { ok: true, value: '' };
  if (s.startsWith('+20')) s = '0' + s.slice(3);
  else if (s.startsWith('0020')) s = '0' + s.slice(4);
  else if (/^20\d{10}$/.test(s)) s = '0' + s.slice(2);
  if (!/^\d+$/.test(s)) return { ok: false, msg: 'الرقم يحتوي على حروف أو رموز غير مسموحة' };
  if (s.length < 11) return { ok: false, msg: 'الرقم ناقص، يجب أن يكون 11 رقماً' };
  if (s.length > 11) return { ok: false, msg: 'الرقم أطول من اللازم' };
  if (!/^01[0125]/.test(s)) return { ok: false, msg: 'يجب أن يبدأ بـ 010 أو 011 أو 012 أو 015' };
  const r = s.slice(3);
  if (/^(\d)\1+$/.test(r) || /^(\d\d)\1{3}$/.test(r) || '01234567890123'.includes(r) || '98765432109876'.includes(r)) return { ok: false, msg: 'هذا الرقم يبدو غير حقيقي' };
  return { ok: true, value: s, op: OPS[s.slice(0, 3)] };
}
export function vEmail(raw, required = false) {
  const s = String(raw || '').trim().toLowerCase();
  if (!s) return required ? { ok: false, msg: 'اكتب البريد الإلكتروني' } : { ok: true, value: '' };
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(s)) return { ok: false, msg: 'البريد الإلكتروني غير صحيح' };
  return { ok: true, value: s };
}
const BAD = ['اختبار', 'تجربة', 'تست', 'مجهول', 'فلان', 'اسم', 'test'];
export function vName(raw) {
  const s = String(raw || '').replace(/\u0640/g, '').replace(/[\u064B-\u065F]/g, '').replace(/\s+/g, ' ').trim();
  if (!s) return { ok: false, msg: 'اكتب الاسم بالكامل' };
  if (!/^[\u0621-\u064A\u0671 ]+$/.test(s)) return { ok: false, msg: 'اكتب الاسم بحروف عربية فقط بدون أرقام أو رموز' };
  const w = s.split(' ');
  if (w.length < 3) return { ok: false, msg: 'اكتب الاسم ثلاثياً على الأقل' };
  if (w.length > 6) return { ok: false, msg: 'الاسم طويل جداً' };
  for (const x of w) {
    if (x.length < 2) return { ok: false, msg: 'كل جزء من الاسم حرفان على الأقل' };
    if (/(.)\1{2,}/.test(x)) return { ok: false, msg: 'يوجد حرف مكرر بشكل غير طبيعي' };
    if (BAD.includes(x)) return { ok: false, msg: 'هذا لا يبدو اسماً حقيقياً' };
  }
  return { ok: true, value: s };
}
export function vPass(p) {
  if (!p || p.length < 8) return { ok: false, msg: 'كلمة المرور 8 أحرف على الأقل' };
  if (!/\d/.test(p) || !/[^\d]/.test(p)) return { ok: false, msg: 'كلمة المرور يجب أن تجمع حروفاً وأرقاماً' };
  return { ok: true, value: p };
}
export function vText(raw, label, min = 2, max = 80) {
  const s = String(raw || '').trim().replace(/\s+/g, ' ');
  if (s.length < min) return { ok: false, msg: 'اكتب ' + label };
  if (s.length > max) return { ok: false, msg: label + ' طويل جداً' };
  return { ok: true, value: s };
}

/* ---- hashing (temporary client-side; the server does this after Supabase) ---- */
export async function hashPass(pw, salt) {
  const data = new TextEncoder().encode(salt + ':' + pw);
  if (crypto.subtle) {
    const b = await crypto.subtle.digest('SHA-256', data);
    return [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join('');
  }
  let h = 5381; for (const c of data) h = ((h << 5) + h + c) >>> 0; return 'x' + h;
}
export async function makePass(pw) { const salt = uid(); return { salt, hash: await hashPass(pw, salt) }; }
export async function checkPass(rec, pw) { return (await hashPass(pw, rec.salt)) === rec.hash; }

/* ---- images ---- */
export function resizeImage(file, size, square = true, quality = 0.85) {
  return new Promise((res, rej) => {
    if (!file || !/^image\//.test(file.type)) return rej(new Error('الملف ليس صورة'));
    const r = new FileReader();
    r.onerror = () => rej(new Error('تعذر قراءة الصورة'));
    r.onload = () => {
      const i = new Image();
      i.onerror = () => rej(new Error('الصورة غير صالحة'));
      i.onload = () => {
        const c = document.createElement('canvas'), x = c.getContext('2d');
        if (square) {
          c.width = c.height = size; const s = Math.min(i.width, i.height);
          x.drawImage(i, (i.width - s) / 2, (i.height - s) / 2, s, s, 0, 0, size, size);
        } else {
          const k = Math.min(1, size / Math.max(i.width, i.height));
          c.width = Math.round(i.width * k); c.height = Math.round(i.height * k); x.drawImage(i, 0, 0, c.width, c.height);
        }
        res(c.toDataURL('image/jpeg', quality));
      };
      i.src = r.result;
    };
    r.readAsDataURL(file);
  });
}
export function download(blob, name) {
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name;
  document.body.appendChild(a); a.click(); setTimeout(() => { a.remove(); URL.revokeObjectURL(a.href); }, 1500);
}
export const initial = n => esc(String(n || '?').trim().charAt(0));
export function safeStore(kind) {
  try { const s = window[kind]; const k = '__t'; s.setItem(k, '1'); s.removeItem(k); return s; }
  catch (e) { const m = {}; return { getItem: k => (k in m ? m[k] : null), setItem: (k, v) => { m[k] = String(v); }, removeItem: k => { delete m[k]; } }; }
}
