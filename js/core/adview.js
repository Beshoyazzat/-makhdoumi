// Full-screen ad (image, video or sound) controlled by the developer: title, text, length, skip button and plan.
import { esc } from './util.js';
import { icon } from './icons.js';
import * as Media from './media.js';
import * as Pl from '../data/platform.js';
import { planCards } from './paywall.js';
import { sheet, closeSheet } from './ui.js';

export async function showAd(ad, onDone) {
  document.querySelectorAll('.adv').forEach(x => x.remove());
  let src = ad.src || '';
  if (ad.mediaId) { try { src = await Media.url(ad.mediaId); } catch { src = ''; } }
  if (!src) { onDone && onDone(); return () => { }; }
  const plan = ad.planId ? Pl.listPlans().find(p => p.id === ad.planId) : null;
  const el = document.createElement('div'); el.className = 'adv adv2'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-label', 'إعلان');
  const media = ad.kind === 'video' ? `<video src="${src}" playsinline webkit-playsinline preload="auto" disablepictureinpicture></video>` : ad.kind === 'audio' ? `<div class="wave"><i></i><i></i><i></i><i></i><i></i></div><audio src="${src}" preload="auto"></audio>` : `<img src="${src}" alt="">`;
  el.innerHTML = `<div class="adtop"><span class="adtag">إعلان</span><span class="grow"></span>${ad.kind !== 'image' ? `<button class="adbtn" data-snd aria-label="الصوت" hidden>${icon('bell', 16)} <span>تشغيل الصوت</span></button>` : ''}${ad.skippable ? '<button class="adbtn skip" data-skip hidden>تخطي</button>' : ''}</div>
    <div class="adstage">
      ${ad.title ? `<div class="adhead"><h2>${esc(ad.title)}</h2></div>` : ''}
      <div class="adframe">${media}</div>
      ${ad.text ? `<p class="adtext">${esc(ad.text)}</p>` : ''}
      ${plan ? `<button class="adplan" data-plan>${icon('gem', 18)}<span><b>${esc(plan.name)}</b><small>${esc(plan.price || '')}${plan.badge ? ' • ' + esc(plan.badge) : ''}</small></span><em>اعرف المزيد</em></button>` : ''}
    </div>
    <div class="adbot"><div class="adbar"><i></i></div><small>ينتهي الإعلان خلال <b data-left>…</b> ثانية</small></div>`;
  document.body.appendChild(el);
  const bar = el.querySelector('.adbar i'), left = el.querySelector('[data-left]'), sk = el.querySelector('[data-skip]'), snd = el.querySelector('[data-snd]');
  const mv = el.querySelector('video, audio');
  const skipAt = Math.max(0, +ad.skipAfter || 0);
  let dur = +ad.duration > 0 ? +ad.duration : 0, done = false, t0 = Date.now();
  const close = () => { if (done) return; done = true; clearInterval(tm); if (mv) { try { mv.pause(); } catch { /* ignore */ } } el.classList.add('out'); setTimeout(() => { el.remove(); onDone && onDone(); }, 350); };
  if (mv) {
    const bad = () => { if (ad.kind !== 'video' || el.querySelector('.adbad')) return; const d = document.createElement('div'); d.className = 'adbad'; d.innerHTML = icon('camera', 26) + '<b>تعذّر عرض الصورة</b><small>صيغة الفيديو غير مدعومة على هذا الجهاز (مثل HEVC/MOV). يُفضّل رفعه بصيغة MP4 H.264.</small>'; el.querySelector('.adframe').appendChild(d); };
    mv.onerror = bad;
    mv.onloadedmetadata = () => { if (!dur && isFinite(mv.duration)) dur = Math.ceil(mv.duration); if (ad.kind === 'video' && !mv.videoWidth) bad(); };
    mv.onended = () => { if (!+ad.duration) close(); else { mv.currentTime = 0; mv.play().catch(() => { }); } };
    const start = () => mv.play().then(() => { t0 = Date.now(); snd.hidden = true; }).catch(() => { mv.muted = true; mv.play().catch(() => { }); snd.hidden = false; });
    snd.onclick = () => { mv.muted = false; mv.currentTime = 0; mv.play().then(() => { snd.hidden = true; }).catch(() => { }); };
    start();
  } else if (!dur) dur = 8;
  const tick = () => {
    const s = (Date.now() - t0) / 1000, total = dur || 0;
    if (total) { bar.style.width = Math.min(100, s / total * 100) + '%'; left.textContent = Math.max(0, Math.ceil(total - s)); if (s >= total) close(); } else left.textContent = '…';
    if (sk && sk.hidden && s >= skipAt) sk.hidden = false;
  };
  const tm = setInterval(tick, 200); tick();
  if (sk) sk.onclick = close;
  const pb = el.querySelector('[data-plan]');
  if (pb) pb.onclick = () => { if (mv) mv.pause(); const sh = sheet(`<div class="pw"><div class="pw-top"><span class="pw-lock">${icon('gem', 26)}</span><h3>${esc(plan.name)}</h3></div>${planCards([plan])}<button class="btn glass block" data-ok>إغلاق</button></div>`); sh.el.querySelector('[data-ok]').onclick = () => { closeSheet(); close(); }; };
  return close;
}
