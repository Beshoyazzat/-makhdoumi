// UI helpers: toasts, bottom sheets, confirm, loading guards, field builders, personalisation.
import { $, $$, esc } from './util.js';
import { icon } from './icons.js';

export function toast(msg, kind = '') {
  const box = $('#toasts'); if (!box) return;
  const t = document.createElement('div'); t.className = 'toast ' + kind; t.textContent = msg; t.setAttribute('role', 'status');
  box.replaceChildren(t); setTimeout(() => t.remove(), 3800);
}

let openSheet = null;
export function sheet(html, { onClose } = {}) {
  closeSheet();
  const el = document.createElement('div'); el.className = 'scrim';
  el.innerHTML = `<div class="sheet" role="dialog" aria-modal="true"><div class="grab"></div>${html}</div>`;
  el.addEventListener('click', e => { if (e.target === el) closeSheet(); });
  document.body.appendChild(el);
  openSheet = { el, onClose };
  const f = el.querySelector('input,select,textarea'); if (f && !/Android|iPhone|iPad/i.test(navigator.userAgent)) f.focus();
  return { el, close: closeSheet };
}
export function closeSheet() {
  if (!openSheet) return; const s = openSheet; openSheet = null; s.el.remove(); if (s.onClose) s.onClose();
}
document.addEventListener('keydown', e => { if (e.key === 'Escape') closeSheet(); });

export function confirmSheet({ title, text, ok = 'تأكيد', danger = false }) {
  return new Promise(res => {
    let done = false; const fin = v => { if (!done) { done = true; res(v); } };
    const s = sheet(`<h3>${esc(title)}</h3><p style="margin-bottom:16px">${text}</p>
      <div class="row"><button class="btn ${danger ? 'red' : 'green'} grow" data-yes>${esc(ok)}</button><button class="btn glass grow" data-no>إلغاء</button></div>`, { onClose: () => fin(false) });
    s.el.querySelector('[data-yes]').onclick = () => { fin(true); closeSheet(); };
    s.el.querySelector('[data-no]').onclick = () => closeSheet();
  });
}
export function infoSheet(title, text, iconName = 'info') {
  sheet(`<div class="col center" style="align-items:center"><span class="ibtn" style="width:56px;height:56px">${icon(iconName, 26)}</span><h3 style="margin:0">${esc(title)}</h3><p style="color:var(--muted)">${text}</p><button class="btn block" data-ok>حسناً</button></div>`)
    .el.querySelector('[data-ok]').onclick = closeSheet;
}

/** Runs fn while the button is disabled, so a double tap cannot repeat the action. */
export async function guard(btn, fn) {
  if (btn && btn.disabled) return;
  if (btn) btn.disabled = true;
  try { return await fn(); }
  catch (e) {
    if (e && e.user) toast(e.message, 'bad'); else { console.error(e); toast('حدث خطأ غير متوقع، حاول مرة أخرى', 'bad'); }
  } finally { if (btn) btn.disabled = false; }
}

export const skeleton = (n = 3) => `<div class="col">${Array.from({ length: n }, () => '<div class="skel"></div>').join('')}</div>`;
export const empty = (title, text = '', ic = 'sparkle') => `<div class="empty">${icon(ic, 30)}<b>${esc(title)}</b>${text ? `<small>${text}</small>` : ''}</div>`;

/* ---- form builders ---- */
export function field({ label, name, type = 'text', value = '', ph = '', ltr = false, ac = 'off', hint = '', icon: ic, mode, id }) {
  const fid = id || 'f_' + name;
  const pw = type === 'password';
  return `<div class="fld"><label for="${fid}">${label}</label><div class="inp" data-box="${name}">${ic ? icon(ic, 18) : ''}<input id="${fid}" name="${name}" type="${type}" value="${esc(value)}" placeholder="${esc(ph)}" autocomplete="${ac}" ${mode ? `inputmode="${mode}"` : ''} ${ltr ? 'dir="ltr" class="ltr"' : ''}>${pw ? `<button type="button" class="eye" data-eye="${fid}" aria-label="إظهار كلمة المرور">${icon('eye', 18)}</button>` : ''}</div><span class="hint" data-hint="${name}">${hint}</span></div>`;
}
export function bindForm(form, rules = {}) {
  $$('[data-eye]', form).forEach(b => b.addEventListener('click', () => {
    const i = $('#' + b.dataset.eye, form); const show = i.type === 'password'; i.type = show ? 'text' : 'password'; b.innerHTML = icon(show ? 'eyeoff' : 'eye', 18);
  }));
  Object.entries(rules).forEach(([name, fn]) => {
    const input = form.elements[name]; if (!input) return;
    input.addEventListener('input', () => {
      const r = fn(input.value, form); const box = $(`[data-box="${name}"]`, form), hint = $(`[data-hint="${name}"]`, form);
      box.classList.remove('ok', 'bad'); hint.className = 'hint';
      if (!input.value) { hint.textContent = ''; return; }
      if (r.ok) { box.classList.add('ok'); hint.classList.add('ok'); hint.textContent = r.note || ''; }
      else { box.classList.add('bad'); hint.classList.add('bad'); hint.textContent = r.msg; }
    });
  });
}

/* ---- personalisation (theme, fonts, card/icon size, background) ---- */
export const FONTS = [
  ['Cairo', 'Cairo'], ['Tajawal', 'Tajawal'], ['Amiri', 'Amiri'], ['Reem Kufi', 'Reem Kufi'], ['Noto Kufi Arabic', 'Noto Kufi Arabic'], ['Changa', 'Changa']
];
const loaded = new Set(['Cairo']);
export function loadFont(name) {
  if (loaded.has(name)) return; loaded.add(name);
  const l = document.createElement('link'); l.rel = 'stylesheet';
  l.href = 'https://fonts.googleapis.com/css2?family=' + encodeURIComponent(name).replace(/%20/g, '+') + ':wght@400;600;700&display=swap';
  document.head.appendChild(l);
}
export const SCALES = { sm: 0.85, md: 1, lg: 1.15 };
export const SKINS = [['blue', 'أزرق سماوي', '#5b8def', '#2fb1e6'], ['violet', 'بنفسجي', '#6a5be8', '#a46cf5'], ['green', 'أخضر', '#14a673', '#18c3a8'], ['gold', 'ذهبي كنسي', '#c8921a', '#e8bb4a'], ['rose', 'وردي', '#e5489f', '#f0707a'], ['red', 'أحمر طقسي', '#c83c46', '#ee7a45']];
export const STYLES = [['glass', 'زجاجي', 'أسطح شبه شفافة بظلال ناعمة'], ['flat', 'مسطّح', 'أسطح صلبة بدون ظلال'], ['bold', 'بارز', 'ظلال وحدود أوضح']];
export const BGS = {
  none: ['بدون', 'none'],
  aurora: ['أورورا', 'linear-gradient(160deg,rgba(99,102,241,.30),rgba(34,211,238,.18))'],
  sunset: ['غروب', 'linear-gradient(160deg,rgba(244,114,182,.26),rgba(251,191,36,.20))'],
  mint: ['نعناع', 'linear-gradient(160deg,rgba(16,185,129,.26),rgba(56,189,248,.16))'],
  dusk: ['شفق', 'linear-gradient(160deg,rgba(139,92,246,.32),rgba(236,72,153,.18))'],
  ocean: ['محيط', 'linear-gradient(160deg,rgba(14,165,233,.30),rgba(79,70,229,.20))']
};
let bgLookup = () => null, bgFx = null;
export function setBgLookup(fn, fx) { bgLookup = fn; bgFx = fx; }
export function applyPrefs(p) {
  const r = document.documentElement;
  if (p.theme === 'light' || p.theme === 'dark') r.setAttribute('data-theme', p.theme); else r.removeAttribute('data-theme');
  r.setAttribute('data-skin', p.skin || 'blue'); r.setAttribute('data-style', p.style || 'glass'); r.setAttribute('data-density', p.density || 'comfy');
  r.style.setProperty('--card-scale', SCALES[p.cardScale] || 1);
  r.style.setProperty('--icon-scale', SCALES[p.iconScale] || 1);
  r.style.fontSize = ({ sm: '14px', md: '', lg: '17px', xl: '19px' })[p.fontSize] || '';
  const f = p.font || 'Cairo'; loadFont(f);
  r.style.setProperty('--font', `"${f}","Cairo","Tajawal",Tahoma,system-ui,sans-serif`);
  let bg = 'none';
  if (p.bg === 'custom' && p.bgImage) bg = `linear-gradient(rgba(10,16,32,.28),rgba(10,16,32,.28)),url("${p.bgImage}")`;
  else if (BGS[p.bg]) bg = BGS[p.bg][1];
  let lib = null;
  if (typeof p.bg === 'string' && p.bg.startsWith('lib:')) { lib = bgLookup(p.bg.slice(4)); if (lib && bgFx) bg = bgFx.cssFor(lib); }
  r.style.setProperty('--bg-img', bg);
  if (bgFx) bgFx.setAppBackground(lib);
}
export const isDark = () => { const t = document.documentElement.getAttribute('data-theme'); return t ? t === 'dark' : matchMedia('(prefers-color-scheme: dark)').matches; };
