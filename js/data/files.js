// Large curriculum files (PDF, audio, video, documents): stored in Supabase Storage, never inside the database.
// Small files use one request; big files use the resumable (TUS) protocol in 6 MB chunks so a dropped connection continues instead of restarting.
import { client, SUPA } from './cloud.js';
import { uid } from '../core/util.js';
export const BUCKET = 'curriculum';
const CHUNK = 6 * 1024 * 1024;
export const available = () => !!client();
const safe = n => String(n || 'file').normalize('NFKD').replace(/[^\p{L}\p{N}._-]+/gu, '_').slice(-80) || 'file';
export const human = b => b >= 1073741824 ? (b / 1073741824).toFixed(2) + ' جيجا' : b >= 1048576 ? (b / 1048576).toFixed(1) + ' ميجا' : Math.max(1, Math.round(b / 1024)) + ' كيلو';
const friendly = m => /exceed|too large|maximum|413|size/i.test(String(m)) ? 'حجم الملف أكبر من الحد المسموح المسموح حالياً الحالية. ارفع الحد من إعدادات التخزين في Supabase أو قسّم الملف' : /row-level|policy|403|unauthor/i.test(String(m)) ? 'ليست لديك صلاحية رفع الملفات في هذه الخدمة' : 'تعذر رفع الملف، تأكد من الاتصال وحاول مرة أخرى';
/** Uploads `file` for a service. Resolves { path, size, mime }. onProgress(0..1). */
export async function upload(sid, file, onProgress = () => {}, signal, bucket = BUCKET) {
  const sb = client(); if (!sb) throw Object.assign(new Error('رفع الملفات يحتاج اتصالاً بالإنترنت'), { user: true });
  const path = `${sid}/${uid()}-${safe(file.name)}`, mime = file.type || 'application/octet-stream';
  const ses = (await sb.auth.getSession()).data.session; if (!ses) throw Object.assign(new Error('سجّل الدخول أولاً'), { user: true });
  try {
    if (file.size <= CHUNK) {
      const r = await sb.storage.from(bucket).upload(path, file, { contentType: mime, upsert: false }); if (r.error) throw r.error; onProgress(1);
    } else {
      const tus = await import('https://cdn.jsdelivr.net/npm/tus-js-client@4.1.0/+esm'); const Upload = tus.Upload || (tus.default && tus.default.Upload);
      await new Promise((res, rej) => {
        const u = new Upload(file, {
          endpoint: `${SUPA.URL}/storage/v1/upload/resumable`, retryDelays: [0, 2000, 5000, 10000, 20000],
          headers: { authorization: `Bearer ${ses.access_token}`, apikey: SUPA.KEY, 'x-upsert': 'false' },
          uploadDataDuringCreation: true, removeFingerprintOnSuccess: true, chunkSize: CHUNK,
          metadata: { bucketName: bucket, objectName: path, contentType: mime, cacheControl: '3600' },
          onError: rej, onProgress: (a, t) => onProgress(a / t), onSuccess: res
        });
        if (signal) signal.addEventListener('abort', () => { u.abort(true); rej(new Error('cancelled')); });
        u.findPreviousUploads().then(p => { if (p.length) u.resumeFromPreviousUpload(p[0]); u.start(); });
      });
    }
  } catch (e) { if (String(e && e.message) === 'cancelled') throw Object.assign(new Error('تم إلغاء الرفع'), { user: true }); throw Object.assign(new Error(friendly(e && (e.message || e))), { user: true }); }
  return { path, size: file.size, mime };
}
export async function url(path, download = false) {
  const sb = client(); if (!sb) throw new Error('يحتاج اتصالاً بالإنترنت');
  const r = await sb.storage.from(BUCKET).createSignedUrl(path, 3600, download ? { download: true } : undefined);
  if (r.error) throw new Error('تعذر فتح الملف'); return r.data.signedUrl;
}
export const publicUrl = (bucket, path) => { const sb = client(); return sb ? sb.storage.from(bucket).getPublicUrl(path).data.publicUrl : ''; };
export async function remove(path, bucket = BUCKET) { const sb = client(); if (sb && path) await sb.storage.from(bucket).remove([path]); }
