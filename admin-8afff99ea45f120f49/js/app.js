// App shell: router, sticky header, footer, guards, PWA hooks.
import { $, esc, initial } from './core/util.js';
import { icon } from './core/icons.js';
import * as Sfx from './core/sfx.js';
import * as Att from './data/attendance.js';
import { setBgLookup } from './core/ui.js';
import * as BgFx from './core/bgfx.js';
import { register as bgPages } from './pages/bgs.js';
import { applyPrefs, toast, infoSheet, sheet, closeSheet, skeleton, isDark } from './core/ui.js';
import * as Cloud from './data/cloud.js';
import * as Auth from './data/auth.js';
import * as Svc from './data/services.js';
import { localPref } from './data/db.js';
import * as DB from './data/db.js';
import { applyThemes } from './core/themes.js';
import { register as authPages } from './pages/auth.js';
import { register as servicePages } from './pages/service.js';
import { register as homePage } from './pages/home.js';
import { register as accountPages } from './pages/account.js';
import { register as payPages } from './pages/pay.js';
import { register as peoplePages } from './pages/people.js';
import { register as idPages } from './pages/idcard.js';
import { register as reportPages } from './pages/reports.js';
import { register as walletPages } from './pages/wallet.js';
import { register as settingsPages } from './pages/settings.js';
import { register as attPages } from './pages/attendance.js';
import { register as teamPages } from './pages/team.js';
import { register as insightPages } from './pages/insights.js';
import * as Pl from './data/platform.js';
import { planCards } from './core/paywall.js';
import { DEV, DEV_PHONE } from './config.js';
import { register as chatPages } from './pages/companion.js';
import { register as commPages } from './pages/comms.js';
import { register as inboxPage } from './pages/inbox.js';
import * as Ap from './data/apply.js';
import { register as applyPages } from './pages/apply.js';
import { register as distPages } from './pages/distributions.js';

setBgLookup(id => Pl.getBackground(id), BgFx);
const AttW = d => Att.weekdayName(d);
const routes = {};
export const reg = (name, def) => { routes[name] = def; };
export function go(name) { if (location.hash === '#' + name) render(); else location.hash = name; }
export const back = fallback => { if (history.length > 1 && document.referrer !== undefined && window.__navCount > 1) history.back(); else go(fallback || 'home'); };
export const refresh = () => render();
window.__navCount = 0;

/* install prompt (real: only appears when the browser offers it) */
let deferredInstall = null;
window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); deferredInstall = e; if (routes[current()] && current() === 'home') render(); });
window.addEventListener('appinstalled', () => { deferredInstall = null; });
export const installAvailable = () => !!deferredInstall && localPref.get('installDismissed', '') !== '1';
export async function runInstall() { if (!deferredInstall) return; deferredInstall.prompt(); await deferredInstall.userChoice.catch(() => 0); deferredInstall = null; render(); }
export const dismissInstall = () => { localPref.set('installDismissed', '1'); render(); };

const current = () => (location.hash || '').replace(/^#/, '') || '';
const footer = `<footer class="foot"><span>Designed &amp; Developed by Beshoy Ezzat</span><span>جميع الحقوق محفوظة — مخدومي © 2026</span></footer>`;

const bellN = ctx => { try { return ctx.service ? Pl.unreadTotal(ctx.service.id) : 0; } catch { return 0; } };
function header(def, ctx) {
  const lg = Pl.siteLogo(), logo = `<img src="${lg || 'icons/logo.png'}" alt="مخدومي">`;
  const multi = Svc.myServices().length > 1;
  return `<header class="hdr">
    ${def.back || ctx.name !== 'home' ? `<button class="back" data-h="back" aria-label="رجوع">${icon('arrowr', 18)}<span>رجوع</span></button>` : ''}
    <div class="title"><span class="logo">${logo}</span><h1 style="font-size:inherit">${esc(def.title || 'مخدومي')}</h1></div>
    ${multi ? `<button class="ibtn" data-h="switch" aria-label="تغيير الخدمة">${icon('church', 19)}</button>` : ''}
    <button class="ibtn" data-h="theme" aria-label="تغيير الوضع الفاتح والداكن">${icon(isDark() ? 'sun' : 'moon', 19)}</button>
    <button class="ibtn" data-h="msgs" aria-label="الرسائل والإشعارات">${icon('bell', 19)}${bellN(ctx) ? `<i class="ibadge">${bellN(ctx)}</i>` : ''}</button>
    <button class="ibtn" data-h="account" aria-label="حسابي">${icon('userc', 19)}</button>
  </header>`;
}
function bindHeader(ctx) {
  const on = (k, f) => { const b = document.querySelector(`[data-h="${k}"]`); if (b) b.onclick = f; };
  on('back', () => go(ctx.def.backTo || 'home'));
  on('theme', () => { const next = isDark() ? 'light' : 'dark'; const p = Auth.setPrefs({ theme: next }); applyPrefs(p); render(); });
  on('msgs', () => go('inbox'));
  on('account', () => go('account'));
  on('switch', () => {
    const list = Svc.myServices();
    const s = sheet(`<h3>تغيير الخدمة</h3><div class="list">${list.map(x => `<button class="item" data-id="${x.id}"><span class="ico violet">${icon('church', 20)}</span><span class="t">${esc(x.name)}<small>${esc(x.church)} • ${Svc.ROLES[x.role]}</small></span>${ctx.service && ctx.service.id === x.id ? `<span class="tag-pill green">الحالية</span>` : ''}</button>`).join('')}
      <button class="item" data-new><span class="ico green">${icon('plus', 20)}</span><span class="t">إنشاء خدمة جديدة</span></button></div>`);
    s.el.querySelectorAll('[data-id]').forEach(b => b.onclick = () => { Svc.switchService(b.dataset.id); closeSheet(); go('home'); render(); });
    s.el.querySelector('[data-new]').onclick = () => { closeSheet(); go('new-service'); };
  });
}

const TABS = [['home', 'home', 'الرئيسية'], ['classes', 'cap', 'الفصول'], ['members', 'users', 'المخدومين'], ['account', 'userc', 'حسابي']];
const tabbar = (name, sid) => `<div class="tabbar"><nav aria-label="التنقل الرئيسي">${TABS.filter(t => !['classes', 'members'].includes(t[0]) || Svc.can(sid, 'viewMembers')).map(([k, ic, t]) => `<button class="tab ${name === k || (k === 'members' && name === 'member') || (k === 'members' && name === 'add-member') || (k === 'account' && name.startsWith('acc-')) ? 'on' : ''}" data-tab="${k}" ${name === k ? 'aria-current="page"' : ''}>${icon(ic, 22)}<span>${t}</span></button>`).join('')}</nav></div>`;
let token = 0;
function blackout(app, sm, my) {
  document.querySelectorAll('.cine,.adv,.upd,.promo').forEach(x => x.remove());
  const draw = () => { const i = Pl.maintInfo(); return i ? (i.over ? 'نعود خلال لحظات' : Pl.fmtClock(i.left)) : ''; };
  app.innerHTML = `<div class="blackout" role="alert"><div class="bo"><span class="bo-ic">${icon('gear', 30)}</span><h1>الموقع تحت الصيانة</h1><p>${esc(sm.msg || 'نعمل على تحسين الموقع، نعود قريباً بإذن الله.')}</p>${Pl.maintInfo() ? `<div class="bo-time" data-bt>${draw()}</div><small>الوقت المتوقع للعودة</small>` : ''}</div></div>`;
  const tm = setInterval(() => { if (my !== token || !document.querySelector('.blackout')) return clearInterval(tm); if (!Pl.siteMaint().maint) { clearInterval(tm); return render(); } const b = document.querySelector('[data-bt]'); if (b) b.textContent = draw(); }, 1000);
}
async function render() {
  const my = ++token; const name = current();
  const v = Auth.validate(); const user = v.user;
  if (user) applyPrefs(user.prefs);
  const def = routes[name];
  const app = $('#app');
  const preview = DEV && DB.DEMO, isDevUser = DEV && !preview && user && user.phone === DEV_PHONE;
  document.querySelectorAll('.devback').forEach(x => x.remove());
  document.documentElement.classList.toggle('devmode', !!(def && def.bare));
  if (DEV && Cloud.enabled() && !preview && !DB.DEMO && user && name !== 'devgate' && !Cloud.devOpen() && !['splash', 'welcome', 'login', ''].includes(name)) return go('devgate');
  if (isDevUser && !preview && !(name || '').startsWith('dev') && !['splash', 'welcome', 'login', ''].includes(name)) return go('dev');
  if (!def) { if (!name) return go(user ? 'home' : 'login'); return go(user ? 'home' : 'login'); }
  if (def.access !== 'public' && !user) { if (v.reason) toast(v.reason, 'warn'); return go('login'); }
  if (def.access === 'public' && user && def.redirectIfAuth) return go('home');
  if (user && !preview && !isDevUser && !DB.DEMO && def.access !== 'public' && !['apply', 'join', 'start', 'apply-status', 'apply-visit', 'devgate'].includes(name) && Ap.gate()) return go(Ap.myApp() ? 'apply' : 'start');
  let service = null;
  if (user) service = Svc.currentService();
  if (def.access === 'service' && !service) return go(Svc.myServices().length ? 'choose-service' : (Ap.gate() && Ap.myApp() ? 'apply' : 'start'));
  if (service && def.access === 'service' && service.suspended) {
    document.documentElement.classList.remove('devmode');
    app.innerHTML = `<main class="view"><div class="empty">${icon('lock', 30)}<b>هذه الخدمة موقوفة</b><span>تم إيقاف الخدمة مؤقتاً. تواصل مع الدعم لإعادة تفعيلها.</span><button class="btn" id="susp">رجوع</button></div></main>`;
    $('#susp').onclick = () => { Auth.logout(); go('login'); }; return;
  }
  if (service && def.access === 'service') {
    if (Pl.isMaint(name)) { toast('هذه الميزة تحت الصيانة حالياً', 'warn'); return go('home'); }
    if (Pl.isLocked(name, service.id)) { toast('هذه الميزة تحتاج اشتراكاً', 'warn'); return go('home'); }
    if (def.feature && (service.features || {})[def.feature] === false) { toast('هذه الميزة متوقفة في إعدادات الخدمة', 'warn'); return go('home'); }
    if (def.perm && !Svc.can(service.id, def.perm)) { toast('ليست لديك صلاحية لفتح هذه الصفحة', 'warn'); return go('home'); }
    if (def.team && !Svc.canManageTeam(service.id)) { toast('لمسؤول الخدمة وأمينها فقط', 'warn'); return go('home'); }
    if (def.owner && Svc.roleOf(service.id) !== 'owner') { toast('لمسؤول الخدمة فقط', 'warn'); return go('home'); }
  }
  const ctx = { user, service, role: service ? Svc.roleOf(service.id) : null, scoped: service ? Svc.scopeOf(service.id) !== null : false, def, name };
  if (def.bare) {
    app.innerHTML = `<main id="view" class="dev-main"></main>`;
  } else if (def.shell === false) {
    app.innerHTML = `<main class="view" id="view"></main>${footer}`;
  } else {
    app.innerHTML = `${header(def, ctx)}<main class="view" id="view">${skeleton(3)}</main>${footer}`;
    bindHeader(ctx);
    if (user && service && def.access !== 'public' && !def.notabs) app.insertAdjacentHTML('beforeend', tabbar(name, service.id));
    document.querySelectorAll('[data-tab]').forEach(b => b.onclick = () => go(b.dataset.tab));
  }
  if (preview && !def.bare) { document.body.insertAdjacentHTML('beforeend', `<button class="devback">↩ خروج من المعاينة</button>`); document.querySelector('.devback').onclick = () => { sessionStorage.removeItem('dev_preview'); location.hash = 'dev'; location.reload(); }; }
  if (!def.bare && !isDevUser && (user || !DEV || preview)) { try { const sm = Pl.siteMaint(); if (sm.maint) return blackout(app, sm, my); } catch { /* ignore */ } }
  try { await def.mount($('#view'), ctx); }
  catch (e) { if (my !== token) return; console.error(e); $('#view').innerHTML = `<div class="empty">${icon('info', 28)}<b>تعذر تحميل الصفحة</b><button class="btn" id="retry">إعادة المحاولة</button></div>`; $('#retry').onclick = render; }
}

window.addEventListener('hashchange', () => { window.__navCount++; closeSheet(); render(); });
authPages(reg, go); servicePages(reg, go); homePage(reg, go); accountPages(reg, go); payPages(reg, go); peoplePages(reg, go); idPages(reg, go); reportPages(reg, go); walletPages(reg, go); settingsPages(reg, go); attPages(reg, go); teamPages(reg, go); insightPages(reg, go); distPages(reg, go); commPages(reg, go); inboxPage(reg, go); chatPages(reg, go); applyPages(reg, go); bgPages(reg, go);

if (DEV) { const m = await import('./pages/dev.js'); m.register(reg, go); if (sessionStorage.getItem('dev_seed') !== null) { await (await import('./data/demoseed.js')).run(); sessionStorage.removeItem('dev_seed'); } }

/* ---- update notice: centered modal shown once per version ---- */
function updateNotice() {
  try {
    if (document.querySelector('.adv')) return void setTimeout(updateNotice, 1200);
    const u = Pl.pendingUpdate(); if (!u || document.querySelector('.upd') || !Auth.validate().user || document.documentElement.classList.contains('devmode')) return;
    const el = document.createElement('div'); el.className = 'upd'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-label', 'تحديث');
    el.innerHTML = `<div class="upd-box"><span class="upd-ic">${icon('download', 30)}</span><small class="upd-tag">تحديث ${esc(u.version)}</small><h2>${esc(u.title || 'تحديث جديد')}</h2>${(u.notes || []).length ? `<ul>${u.notes.map(n => `<li>${icon('check', 14)}<span>${esc(n)}</span></li>`).join('')}</ul>` : ''}<button class="btn green block" data-up>تحديث</button></div>`;
    document.body.appendChild(el);
    Pl.ackUpdate();   // counted as seen the moment it appears: it never comes back for this version
    el.querySelector('[data-up]').onclick = () => { el.remove(); location.reload(); };
  } catch { /* ignore */ }
}
window.addEventListener('hashchange', () => { setTimeout(updateNotice, 300); setTimeout(promoNotice, 700); setTimeout(onboard, 1500); setTimeout(applyThemes, 150); });
setTimeout(applyThemes, 600);
setTimeout(updateNotice, 900); setTimeout(promoNotice, 1500); setTimeout(onboard, 2600);

/* ---- plan promotion: shown like the update notice, with «subscribe now» or «remind me later» ---- */
function promoNotice() {
  try {
    if (document.querySelector('.adv,.upd,.promo,.blackout') || document.documentElement.classList.contains('devmode')) return void setTimeout(promoNotice, 2500);
    const u = Auth.validate().user, sv = u && Svc.currentService(); if (!sv || (DEV && !DB.DEMO && u.phone === DEV_PHONE)) return;
    if (!['home', 'account'].includes(current())) return;
    const p = Pl.pendingPromo(sv.id); if (!p) return;
    const el = document.createElement('div'); el.className = 'promo'; el.setAttribute('role', 'dialog');
    el.innerHTML = `<div class="promo-box"><span class="upd-ic">${icon('gem', 30)}</span><h2 style="margin:0">${esc((p.promo && p.promo.title) || p.name)}</h2>${p.promo && p.promo.text ? `<p style="margin:0;color:var(--muted);line-height:1.8">${esc(p.promo.text)}</p>` : ''}<div style="width:100%">${planCards([p], { serviceName: sv.name })}</div><div class="row2"><button class="btn green" data-now>اشترك الآن</button><button class="btn glass" data-later>ذكّرني لاحقاً</button></div></div>`;
    document.body.appendChild(el);
    const close = () => { Pl.promoSeen(p, p.promo && p.promo.every); el.remove(); };
    el.querySelector('[data-later]').onclick = close;
    el.querySelector('[data-now]').onclick = () => { close(); go('acc-subs'); };
  } catch { /* ignore */ }
}

/* ---- first open: install on the home screen + turn on notifications ---- */
async function onboard() {
  try {
    if (document.documentElement.classList.contains('devmode')) return;
    if (document.querySelector('.adv,.upd,.promo,.blackout,.scrim')) return void setTimeout(onboard, 3000);
    const u = Auth.validate().user; if (!u || current() !== 'home') return;
    const standalone = matchMedia('(display-mode: standalone)').matches || navigator.standalone;
    const canNotify = 'Notification' in window && Notification.permission === 'default';
    if ((standalone || localPref.get('installDone', '') === '1') && !canNotify) return;
    const last = +localPref.get('onboardAt', 0); if (last && Date.now() - last < 3 * 864e5) return;
    localPref.set('onboardAt', Date.now());
    const ios = /iphone|ipad|ipod/i.test(navigator.userAgent);
    const s = sheet(`<div class="col" style="align-items:center;text-align:center;gap:12px"><span class="upd-ic">${icon('download', 30)}</span><h3 style="margin:0">اجعل مخدومي على شاشتك</h3><p style="color:var(--muted);margin:0;line-height:1.8">ثبّت الموقع كتطبيق ليفتح بضغطة، وفعّل الإشعارات لتصلك رسائل مخدومي على التليفون.</p>
      ${standalone ? '' : `<button class="btn block" data-inst>${icon('download', 18)} تثبيت على الشاشة</button>`}
      ${canNotify ? `<button class="btn green block" data-notif>${icon('bell', 18)} تفعيل الإشعارات</button>` : ''}
      <button class="btn glass block" data-no>ليس الآن</button></div>`);
    const q = k => s.el.querySelector(k);
    if (q('[data-inst]')) q('[data-inst]').onclick = async () => { if (deferredInstall) { await runInstall(); localPref.set('installDone', '1'); closeSheet(); } else infoSheet('تثبيت الموقع', ios ? 'اضغط زر المشاركة في المتصفح ثم «إضافة إلى الشاشة الرئيسية».' : 'من قائمة المتصفح (⋮) اختر «تثبيت التطبيق» أو «إضافة إلى الشاشة الرئيسية».'); };
    if (q('[data-notif]')) q('[data-notif]').onclick = async () => { try { const r = await Notification.requestPermission(); toast(r === 'granted' ? 'تم تفعيل الإشعارات' : 'لم يتم السماح بالإشعارات', r === 'granted' ? 'ok' : 'warn'); } catch { toast('المتصفح لا يدعم الإشعارات هنا', 'warn'); } q('[data-notif]').remove(); };
    q('[data-no]').onclick = () => closeSheet();
  } catch { /* ignore */ }
}

/* ---- sounds + service-day reminder (in-app; the page must be open) ---- */
let _lastUnread = null;
function checkSounds() {
  try {
    const u = Auth.validate().user, sv = u && Svc.currentService(); if (!u || !sv || document.documentElement.classList.contains('devmode')) return;
    const n = Pl.unreadTotal(sv.id);
    if (_lastUnread !== null && n > _lastUnread && u.prefs.sound !== false) Sfx.play(Pl.getSounds().message);
    _lastUnread = n;
  } catch { /* ignore */ }
}
function checkReminder() {
  try {
    const u = Auth.validate().user, sv = u && Svc.currentService(); if (!u || !sv || document.documentElement.classList.contains('devmode')) return;
    const R = Pl.getSounds().reminder; if (!R || !R.on || !Svc.roleOf(sv.id)) return;
    const d = new Date(), pad = n => String(n).padStart(2, '0'), day = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
    if (!(sv.days || []).includes(AttW(day))) return;
    if (`${pad(d.getHours())}:${pad(d.getMinutes())}` < (R.time || '08:00')) return;
    const key = 'remind.' + sv.id + '.' + day; if (localPref.get(key, '')) return;
    localPref.set(key, '1');
    if (Att.dayInfo(sv.id, day).records > 0) return;   // attendance already taken today
    if (u.prefs.sound !== false) Sfx.play(R);
    toast(R.text || 'اليوم يوم الخدمة، لا تنسَ تسجيل الغياب', 'warn');
    if ('Notification' in window && Notification.permission === 'granted') { try { new Notification('مخدومي', { body: R.text, icon: 'icons/logo.png' }); } catch { /* ignore */ } }
  } catch { /* ignore */ }
}
setInterval(() => { if (!document.hidden) { checkSounds(); checkReminder(); } }, 30000);
setTimeout(() => { checkSounds(); checkReminder(); }, 4000);

/* ---- subscriptions: lock the moment a plan ends, remind before it ends ---- */
let _lockSig = null;
function checkSubs() {
  try {
    const u = Auth.validate().user, sv = u && Svc.currentService(); if (!u || !sv || document.documentElement.classList.contains('devmode')) return;
    const sig = Pl.lockSig(sv.id);
    if (_lockSig !== null && sig !== _lockSig) {
      const now = sig.split(',').filter(Boolean).length, was = _lockSig.split(',').filter(Boolean).length;
      if (now > was) toast('انتهى اشتراكك، محتاج تجدّد لإعادة فتح الكروت', 'warn');
      else if (now < was) toast('تم تفعيل اشتراكك، الكروت مفتوحة الآن', 'ok');
      _lockSig = sig; render();
    }
    _lockSig = sig;
    const e = Pl.endingSoon(sv.id, 3);
    if (e) { const k = 'subrem.' + sv.id + '.' + e.id + '.' + new Date().toDateString(); if (!localPref.get(k, '')) { localPref.set(k, '1'); toast(e.left <= 0 ? 'اشتراكك ينتهي اليوم، جدّد لتستمر الكروت مفتوحة' : 'اشتراكك ينتهي بعد ' + e.left + ' يوم، جدّد قبل الانتهاء', 'warn'); } }
  } catch { /* ignore */ }
}
setInterval(() => { if (!document.hidden) checkSubs(); }, 20000);
setTimeout(checkSubs, 3500);

/* ---- boot ---- */
(async function boot() {
  try { await Cloud.init(); await Auth.restore(); Cloud.onPulled(() => { if (!document.querySelector('input:focus,textarea:focus')) render(); }); } catch { /* offline: local cache only */ }
  window.__navCount = 1;
  const v = Auth.validate();
  if (v.user) applyPrefs(v.user.prefs);
  const h = current();
  if (!h || h === 'splash') { location.replace('#splash'); }
  else render();
  if (!h || h === 'splash') render();
  if ('serviceWorker' in navigator && location.protocol.startsWith('http') && !/claudeusercontent|claude\.ai/.test(location.host)) {
    navigator.serviceWorker.register('sw.js').catch(() => { });
  }
})();

function netBar() {
  const show = () => { let b = document.getElementById('netbar'); const bad = Cloud.enabled() && !Cloud.connected(); if (!bad) { if (b) b.remove(); return; } if (b) return; b = document.createElement('div'); b.id = 'netbar'; b.setAttribute('role', 'alert'); b.innerHTML = `${icon('bell', 16)}<span>لا يوجد اتصال بالإنترنت حالياً. تأكد من الشبكة وحاول مرة أخرى.</span><button type="button">إعادة المحاولة</button>`; b.querySelector('button').onclick = () => Cloud.pull && Cloud.pull(true).then(show); document.body.appendChild(b); };
  window.addEventListener('cloud-conn', show); window.addEventListener('online', show); window.addEventListener('offline', show);
}
netBar();
let _ce = 0; window.addEventListener('cloud-error', e => { if (Date.now() - _ce < 8000) return; _ce = Date.now(); toast('تعذر الحفظ الآن، تأكد من الإنترنت وحاول مرة أخرى', 'bad'); });
