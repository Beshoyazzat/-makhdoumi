// Standalone developer system (developer build only): own shell, header, bottom nav and pages.
import { $, $$, esc, fmtDate, fmtTime, resizeImage } from '../core/util.js';
import { icon } from '../core/icons.js';
import { field, toast, confirmSheet, sheet, closeSheet } from '../core/ui.js';
import { KINDS, socialIcon } from '../core/social.js';
import * as Ap from '../data/apply.js';
import { CARDS } from '../core/cards.js';
import { showAd } from '../core/adview.js';
import { planCards } from '../core/paywall.js';
import * as Auth from '../data/auth.js';
import * as Cloud from '../data/cloud.js';
import * as X from '../data/devadm.js';
import * as Pl from '../data/platform.js';
import { TEMPLATES, defaultPieces, previewTheme } from '../core/themes.js';
import { DEV_PHONE } from '../config.js';
import { TONES, tone as playTone, play as playSnd } from '../core/sfx.js';
import { ring, ratio, arrow, hbar } from '../core/viz.js';
import { CATS, ANIMS, cssFor, swatchCss, mountFx, mountItems } from '../core/bgfx.js';
import { drawCard, boxes, merge, ELS, FONTS, SWATCH, W, H } from '../core/idtpl.js';

const REQ = '<i class="req" aria-hidden="true">*</i>';
const NAV = [['dev', 'chart', 'الإحصائيات'], ['dev-clients', 'users', 'العملاء'], ['dev-subs', 'gem', 'الاشتراكات'], ['dev-pay', 'wallet', 'المدفوعات'], ['dev-ads', 'image', 'الإعلانات'], ['dev-maint', 'gear', 'الصيانة'], ['dev-inbox', 'msg', 'الرسائل'], ['dev-apps', 'inbox', 'الطلبات'], ['dev-visits', 'clock', 'الزيارات'], ['dev-themes', 'palette', 'الثيمات'], ['dev-site', 'link', 'الموقع'], ['dev-update', 'download', 'التحديثات'], ['dev-settings', 'sliders', 'الإعدادات']];
const TABS = [['dev-plans', 'الباقات'], ['dev-locks', 'الأقفال والصيانة'], ['dev-ai', 'رفيقي'], ['dev-ads', 'الإعلانات'], ['dev-contact', 'التواصل']];
const GB = 1024 ** 3;
let sel = null, clientTab = 'services', inboxTab = 'out', q = '';
const day = t => t ? fmtDate(new Date(t).toISOString().slice(0, 10)) : '—';
const ago = t => { if (!t) return 'لم يدخل بعد'; const m = Math.round((Date.now() - t) / 6e4); return m < 2 ? 'الآن' : m < 60 ? `منذ ${m} دقيقة` : m < 1440 ? `منذ ${Math.round(m / 60)} ساعة` : `منذ ${Math.round(m / 1440)} يوم`; };
const stat = (n, t, ic, tone = '') => `<div class="dv-stat ${tone}"><span>${icon(ic, 16)}</span><b>${n}</b><small>${t}</small></div>`;

export function register(reg, go) {
  const page = (name, def) => reg(name, {
    access: 'auth', bare: true, ...def,
    mount(v, ctx) {
      if (ctx.user.phone !== DEV_PHONE) { go('home'); return; }
      const o = X.overview(), ms = X.maintState();
      const mbanner = '';
      if (ms.over || ms.soon) { const mk = 'dv.maint.' + (ms.win ? ms.win.until : 0) + (ms.over ? '.over' : '.soon'); try { if (!sessionStorage.getItem(mk)) { sessionStorage.setItem(mk, '1'); setTimeout(() => toast(ms.over ? 'مدة الصيانة المتوقعة خلصت، مدّدها أو أنهِها من «الصيانة»' : 'الصيانة هتخلص خلال ' + Pl.fmtLeft(ms.left), 'warn'), 400); } } catch { /* ignore */ } }
      const navBtns = (cls) => NAV.map(([k, ic, t]) => `<button class="${def.nav === k ? 'on' : ''}" data-n="${k}">${icon(ic, cls ? 19 : 21)}<span>${t}</span>${k === 'dev-inbox' && o.unread ? `<i class="dv-dot">${o.unread}</i>` : ''}${k === 'dev-pay' && o.payNew ? `<i class="dv-dot">${o.payNew}</i>` : ''}</button>`).join('');
      v.innerHTML = `<div class="dv-shell">
        <aside class="dv-side" aria-label="القائمة الرئيسية"><div class="dv-brand"><span class="dv-logo"><img src="icons/logo.png" alt=""></span><div><b>مخدومي</b><small>نظام المطور</small></div></div>
          <nav class="dv-sidenav">${navBtns(true)}</nav>
          <div class="dv-sidefoot"><button class="dv-sb" data-g="dev-preview">${icon('eye', 17)}<span>معاينة المستخدم</span></button><button class="dv-sb out" data-out>${icon('out', 17)}<span>تسجيل الخروج</span></button></div></aside>
        <div class="dv-content">
          <header class="dv-hdr">${def.sub ? `<button class="dv-b" data-back aria-label="رجوع">${icon('arrowr', 18)}</button>` : `<span class="dv-logo"><img src="icons/logo.png" alt=""></span>`}
            <div class="dv-t"><b>${esc(def.title)}</b><small>نظام المطور</small></div>
            <button class="dv-pvl" data-g="dev-preview">${icon('eye', 11)} معاينة المستخدم</button></header>
          <div class="dv-top">${def.sub ? `<button class="dv-b" data-back aria-label="رجوع">${icon('arrowr', 18)}</button>` : ''}
            <div class="dv-ttl"><h1>${esc(def.title)}</h1><small>${esc(def.desc || 'نظام المطور')}</small></div>
            <form class="dv-gsearch" role="search">${icon('search', 16)}<input type="search" placeholder="ابحث عن مستخدم أو خدمة…" aria-label="بحث" value="${esc(q)}"></form>
            <button class="dv-bell" data-g="dev-inbox" aria-label="الرسائل">${icon('msg', 19)}${o.unread ? `<i class="dv-dot">${o.unread}</i>` : ''}</button></div>
          ${mbanner}<div class="dv-body" id="pane"></div></div>
        <nav class="dv-nav" aria-label="تنقل المطور">${navBtns(false)}</nav></div>`;
      $('.dv-gsearch', v).onsubmit = e => { e.preventDefault(); q = $('input', e.target).value.trim(); go('dev-clients'); };
      const lo = $('[data-out]', v); if (lo) lo.onclick = () => { Auth.logout(); location.hash = 'login'; };
      $$('[data-n]', v).forEach(b => b.onclick = () => go(b.dataset.n));
      $$('[data-g]', v).forEach(b => b.onclick = () => go(b.dataset.g));
      const bk = $('[data-back]', v); if (bk) bk.onclick = () => go(def.backTo);
      const on = $('.dv-nav .on', v); /* bottom bar */ if (on) on.scrollIntoView({ inline: 'center', block: 'nearest' });
      def.draw($('#pane', v), ctx);
    }
  });

  /* ================= secret gate (server checked) ================= */
  reg('devgate', { access: 'auth', bare: true, title: 'دخول المطور', mount(v) {
    const Cl = Cloud; const done = () => Cl.pull().then(() => go('dev'));
    const form = (state) => {
      const setup = state === 'setup';
      v.innerHTML = `<div class="dv-gate"><span class="dv-logo big">${icon('shield', 28)}</span><h1>${setup ? 'إعداد دخول المطور' : 'دخول المطور'}</h1>
        <p class="dv-hint">${setup ? 'أول مرة: اكتب القيم الثلاث بنفسك الآن. لن تُعرض مرة أخرى ولا تُرسل لأي أحد، ولا يقدر أحد استرجاعها. إن نسيتها يُعاد الإعداد من قاعدة البيانات فقط.' : 'اكتب القيم الثلاث التي أعددتها. بعد 5 محاولات خاطئة يُقفل الدخول 15 دقيقة.'}</p>
        <form class="dv-card" novalidate>
          <div class="fld"><label for="g1">الرقم السري</label><div class="inp"><input id="g1" name="a" type="password" autocomplete="off" dir="ltr"></div></div>
          <div class="fld"><label for="g2">الاسم السري</label><div class="inp"><input id="g2" name="b" type="password" autocomplete="off"></div></div>
          <div class="fld"><label for="g3">كلمة الموافقة${setup ? ' (10 أحرف على الأقل)' : ''}</label><div class="inp"><input id="g3" name="c" type="password" autocomplete="off" dir="ltr"></div></div>
          <p class="dv-hint" id="gerr" style="color:var(--red)"></p>
          <button class="dv-btn block" type="submit">${setup ? 'حفظ والدخول' : 'دخول'}</button></form>
        <button class="dv-btn ghost block" data-out>تسجيل الخروج</button></div>`;
      $('[data-out]', v).onclick = () => { Auth.logout(); go('login'); };
      $('form', v).onsubmit = async e => {
        e.preventDefault(); const f = e.target.elements, err = $('#gerr', v); err.textContent = '';
        if (setup && (f.a.value.trim().length < 6 || f.b.value.trim().length < 6 || f.c.value.trim().length < 10)) { err.textContent = 'الرقم والاسم 6 أحرف على الأقل، وكلمة الموافقة 10 أحرف على الأقل'; return; }
        const ok = setup ? await Cl.devSetup(f.a.value, f.b.value, f.c.value) : await Cl.devUnlock(f.a.value, f.b.value, f.c.value);
        if (!ok) { err.textContent = setup ? 'تعذر الحفظ' : 'البيانات غير صحيحة أو الدخول مقفل مؤقتاً'; return; }
        await Cl.isDeveloper(); await done();
      };
    };
    (async () => {
      v.innerHTML = '<p class="dv-hint" style="text-align:center;margin-top:40vh">جاري التحقق…</p>';
      const st = await Cl.devState();
      if (st === 'open') { await Cl.isDeveloper(); return done(); }
      if (st === 'none') { v.innerHTML = `<div class="dv-gate"><span class="dv-logo big">${icon('lock', 28)}</span><h1>غير مصرح</h1><p class="dv-hint">هذا الحساب ليس حساب مطور.</p><button class="dv-btn ghost block" data-out>تسجيل الخروج</button></div>`; $('[data-out]', v).onclick = () => { Auth.logout(); go('login'); }; return; }
      form(st);
    })();
  } });
  const sw = (on, attr) => `<label class="dv-sw"><input type="checkbox" ${attr} ${on ? 'checked' : ''}><i></i></label>`;

  /* ================= dashboard ================= */
  page('dev', { title: 'لوحة التحكم', desc: 'نظرة عامة على النظام وإحصائياته', nav: 'dev', draw(p) {
    const o = X.overview(), ms = X.maintState();
    const hero = (g, ic, tone, n, t, sub) => `<button class="dv-hero ${tone}" data-g="${g}"><span class="dv-hi">${icon(ic, 24)}</span><span class="dv-hn"><small>${t}</small><b>${n}</b><em>${sub}</em></span></button>`;
    const att = (g, ic, tone, n, t, sub, btn) => `<div class="dv-att ${n ? 'hot' : ''}"><span class="dv-ic ${tone}">${icon(ic, 19)}</span><span class="t">${t}<small>${sub}</small></span><b>${n}</b><button class="dv-btn sm ghost" data-g="${g}">${btn}</button></div>`;
    const pct = o.services ? Math.round(Math.min(o.subs, o.services) / o.services * 100) : 0;
    const kv = (t, n, tone = '') => `<div class="dv-kvr ${tone}"><span>${t}</span><b>${n}</b></div>`;
    p.innerHTML = `<div class="dv-herogrid">
        ${hero('dev-clients', 'users', 'blue', o.users, 'إجمالي المستخدمين', o.newUsers + ' جديد هذا الأسبوع')}
        ${hero('dev-clients', 'church', 'violet', o.services, 'الخدمات', o.members + ' مخدوم')}
        ${hero('dev-subs', 'gem', 'green', o.subs, 'الاشتراكات الفعّالة', o.expiring ? o.expiring + ' ينتهي قريباً' : o.plans + ' باقة')}
        ${hero('dev-apps', 'inbox', 'orange', o.apps, 'طلبات تقديم الكنائس', o.newApps + ' قيد المراجعة')}</div>
      <div class="dv-panel dv-attn"><h2>${icon('inbox', 18)} يحتاج انتباهك</h2>
        ${att('dev-pay', 'wallet', '', o.payNew, 'طلبات دفع', 'تحويلات تنتظر التأكيد', 'مراجعة')}
        ${att('dev-apps', 'inbox', '', o.newApps, 'طلبات المراجعة', 'طلبات تقديم تنتظر قرارك', 'عرض الطلبات')}
        ${att('dev-inbox', 'msg', '', o.unread, 'رسائل جديدة', 'رسائل من المستخدمين', 'عرض الرسائل')}
        ${att('dev-visits', 'clock', '', o.upcoming, 'زيارات قادمة', 'مواعيد محجوزة', 'المواعيد')}
        ${att('dev-subs', 'gem', '', o.expiring, 'اشتراكات تنتهي قريباً', 'تحتاج تجديداً', 'الاشتراكات')}</div>
      <div class="dv-panel"><h2>${icon('chart', 18)} ملخص النظام</h2>
        <div class="dv-ring" style="--p:${pct}"><span><b>${pct}%</b><small>خدمات مشتركة</small></span></div>
        ${kv('مستخدمون موقوفون', o.banned, o.banned ? 'bad' : '')}${kv('خدمات موقوفة', o.suspended, o.suspended ? 'bad' : '')}${kv('فصول', o.classes)}${kv('إعلانات', o.ads)}${kv('رسائل لرفيقي', o.aiUsed)}</div>
      <div class="dv-panel"><h2>${icon('users', 18)} نسب وحركة النظام</h2>
        <div class="fld"><label>المستخدمون</label>${ratio([{ v: Math.max(0, o.users - o.banned), label: 'نشط', color: '#22c55e' }, { v: o.banned, label: 'موقوف', color: '#ef4444' }])}</div>
        <div class="fld"><label>الخدمات</label>${ratio([{ v: Math.max(0, o.services - o.suspended), label: 'تعمل', color: '#3b82f6' }, { v: o.suspended, label: 'موقوفة', color: '#f59e0b' }])}</div>
        <div class="fld"><label>اشتراك الخدمات</label>${ratio([{ v: Math.min(o.subs, o.services), label: 'مشتركة', color: '#a855f7' }, { v: Math.max(0, o.services - o.subs), label: 'بدون اشتراك', color: '#64748b' }])}</div>
        <div class="dv-kvr"><span>مستخدمون جدد هذا الأسبوع</span><b>${o.users ? arrow(Math.round(o.newUsers / o.users * 100)) : '—'} ${o.newUsers}</b></div></div>
      <div class="dv-panel dv-maintp ${ms.on ? 'on' : 'ok'}"><h2>${icon('gear', 18)} حالة الصيانة</h2>
        <div class="dv-okmark">${icon(ms.on ? 'gear' : 'check', 26)}</div>
        <b>${ms.on ? (ms.site ? 'الموقع كله في الصيانة' : ms.cards.length + ' كارت في الصيانة') : 'النظام يعمل بشكل طبيعي'}</b>
        <button class="dv-btn sm ghost" data-g="dev-maint">إدارة الصيانة</button></div>
      <div class="dv-panel dv-quick"><h2>${icon('sliders', 18)} إجراءات سريعة</h2><div class="dv-qa">
        <button class="dv-btn" data-g="dev-plan">${icon('plus', 16)} باقة جديدة</button>
        <button class="dv-btn ghost" data-g="dev-inbox">${icon('msg', 16)} إرسال رسالة</button>
        <button class="dv-btn ghost" data-g="dev-ad">${icon('image', 16)} إعلان جديد</button>
        <button class="dv-btn ghost" data-g="dev-locks">${icon('lock', 16)} الكروت والأسعار</button>
        <button class="dv-btn ghost" data-g="dev-preview">${icon('eye', 16)} عرض الموقع</button></div></div>`;
    $$('[data-g]', p).forEach(b => b.onclick = () => { if (b.dataset.g === 'dev-plan' || b.dataset.g === 'dev-ad') sel = null; go(b.dataset.g); });
  } });

  /* ================= clients ================= */
  page('dev-clients', { title: 'العملاء', nav: 'dev-clients', draw(p) {
    p.innerHTML = `<div class="dv-seg"><button data-t="services">الخدمات</button><button data-t="users">المستخدمون</button></div>
      <div class="dv-search">${icon('search', 16)}<input id="sq" placeholder="بحث بالاسم أو الرقم" value="${esc(q)}" aria-label="بحث"></div><div id="lst"></div>`;
    const list = () => {
      $$('[data-t]', p).forEach(b => b.classList.toggle('on', b.dataset.t === clientTab));
      const k = q.trim().toLowerCase(), box = $('#lst', p);
      if (clientTab === 'services') {
        const sv = X.listServices().filter(s => !k || (s.name + s.church + s.owner + s.ownerPhone).toLowerCase().includes(k));
        box.innerHTML = sv.length ? `<div class="dv-group">${sv.map(s => `<button class="dv-row" data-s="${s.id}"><span class="dv-ic">${icon('church', 19)}</span><span class="t">${esc(s.name)}<small>${esc(s.church)} • ${s.members} مخدوم • ${s.team} خادم</small></span>${s.suspended ? '<em class="dv-pill red">موقوفة</em>' : s.subs.length ? '<em class="dv-pill">مشترك</em>' : ''}${icon('left', 16)}</button>`).join('')}</div>` : '<p class="dv-empty">لا توجد خدمات.</p>';
        $$('[data-s]', box).forEach(b => b.onclick = () => { sel = b.dataset.s; go('dev-service'); });
      } else {
        const us = X.listUsers().filter(u => !k || (u.name + u.phone + u.email).toLowerCase().includes(k));
        box.innerHTML = us.length ? `<div class="dv-group">${us.map(u => `<button class="dv-row" data-u="${u.id}"><span class="dv-ic">${esc(u.name.charAt(0))}</span><span class="t">${esc(u.name)}<small dir="ltr" style="text-align:start">${esc(u.phone)}</small></span>${u.banned ? '<em class="dv-pill red">موقوف</em>' : `<small>${u.owned ? 'مالك ' + u.owned + ' خدمة' : u.services ? 'خادم في ' + u.services + ' خدمة' : 'مستخدم'}</small>`}${icon('left', 16)}</button>`).join('')}</div>` : '<p class="dv-empty">لا يوجد مستخدمون.</p>';
        $$('[data-u]', box).forEach(b => b.onclick = () => { sel = b.dataset.u; go('dev-user'); });
      }
    };
    $$('[data-t]', p).forEach(b => b.onclick = () => { clientTab = b.dataset.t; list(); });
    $('#sq', p).oninput = e => { q = e.target.value; list(); };
    list();
  } });

  page('dev-service', { title: 'بيانات الخدمة', sub: true, backTo: 'dev-clients', nav: 'dev-clients', draw(p) {
    const s = X.listServices().find(x => x.id === sel); if (!s) return go('dev-clients');
    const plans = Pl.listPlans();
    p.innerHTML = `<div class="dv-card"><div class="dv-head"><span class="dv-ic big">${icon('church', 24)}</span><div><h2>${esc(s.name)}</h2><small>${esc(s.church)}</small></div>${s.suspended ? '<em class="dv-pill red">موقوفة</em>' : '<em class="dv-pill">نشطة</em>'}</div>
        <div class="dv-stats">${stat(s.members, 'مخدوم', 'cap')}${stat(s.team, 'خادم', 'users')}${stat(s.classes, 'فصل', 'book')}</div>
        <dl class="dv-kv"><dt>المرحلة</dt><dd>${esc(s.stage)}</dd><dt>أيام الخدمة</dt><dd>${esc(s.days.join('، ') || '—')}</dd><dt>سجلات الحضور</dt><dd>${s.attendance}</dd><dt>تاريخ الإنشاء</dt><dd>${day(s.createdAt)}</dd></dl></div>
      <div class="dv-card"><h2>المسؤول</h2><button class="dv-row flat" data-ow><span class="dv-ic">${esc(s.owner.charAt(0))}</span><span class="t">${esc(s.owner)}<small dir="ltr" style="text-align:start">${esc(s.ownerPhone)}</small></span>${icon('left', 16)}</button></div>
      <div class="dv-card"><h2>الاشتراكات</h2>${s.subs.length ? s.subs.map(x => `<div class="dv-line"><span>${esc(x.name)}<small>من ${day(x.start)} إلى ${day(x.until)} • باقي ${Pl.daysLeft(x.until)} يوم</small></span><button class="dv-btn red sm" data-rv="${x.id}">إلغاء</button></div>`).join('') : '<p class="dv-empty">لا اشتراك فعّال.</p>'}${s.subsOld && s.subsOld.length ? `<h3 class="dv-sub">منتهية</h3>${s.subsOld.map(x => `<div class="dv-line"><span>${esc(x.name)}<small>من ${day(x.start)} إلى ${day(x.until)} • منتهي</small></span></div>`).join('')}` : ''}
        ${plans.length ? `<form id="gf" novalidate class="dv-form"><div class="inp"><select name="p" aria-label="الباقة">${plans.map(q2 => `<option value="${q2.id}">${esc(q2.name)} (${Pl.planLen(q2)})</option>`).join('')}</select></div><button class="dv-btn block" type="submit">تفعيل اشتراك</button></form>` : '<p class="dv-hint">أنشئ باقة أولاً.</p>'}</div>
      <div class="dv-card"><h2>إجراءات</h2><button class="dv-btn ${s.suspended ? '' : 'ghost'} block" data-sus>${icon('lock', 16)} ${s.suspended ? 'إعادة تفعيل الخدمة' : 'إيقاف الخدمة'}</button><button class="dv-btn red block" data-del>${icon('trash', 16)} حذف الخدمة نهائياً</button></div>`;
    $('[data-ow]', p).onclick = () => { sel = s.ownerId; go('dev-user'); };
    $$('[data-rv]', p).forEach(b => b.onclick = () => { X.revoke(b.dataset.rv); toast('تم إلغاء الاشتراك', 'ok'); go('dev-service'); });
    const f = $('#gf', p); if (f) f.onsubmit = e => { e.preventDefault(); try { X.grant(s.id, e.target.elements.p.value); toast('تم تفعيل الاشتراك', 'ok'); go('dev-service'); } catch (er) { toast(er.message, 'bad'); } };
    $('[data-sus]', p).onclick = async () => {
      if (!await confirmSheet({ title: s.suspended ? 'إعادة تفعيل الخدمة' : 'إيقاف الخدمة', text: s.suspended ? `ستعود خدمة «${s.name}» للعمل لكل أعضائها.` : `سيُمنع كل أعضاء «${s.name}» من استخدامها حتى تعيد تفعيلها. بياناتها تبقى محفوظة.`, ok: s.suspended ? 'تفعيل' : 'إيقاف', danger: !s.suspended })) return;
      X.setSuspend(s.id, !s.suspended); toast(s.suspended ? 'تمت إعادة التفعيل' : 'تم إيقاف الخدمة', 'ok'); go('dev-service');
    };
    $('[data-del]', p).onclick = async () => {
      if (!await confirmSheet({ title: 'حذف الخدمة نهائياً', text: `ستُحذف «${s.name}» بكل مخدوميها وحضورها وسجلاتها ولا يمكن استرجاعها. هل أنت متأكد؟`, ok: 'نعم، احذف', danger: true })) return;
      if (!await confirmSheet({ title: 'تأكيد أخير', text: `سيُحذف ${s.members} مخدوم و${s.attendance} سجل حضور. لا رجعة بعد هذا.`, ok: 'حذف نهائي', danger: true })) return;
      X.deleteServiceHard(s.id); toast('تم حذف الخدمة', 'ok'); go('dev-clients');
    };
  } });

  page('dev-user', { title: 'بيانات المستخدم', sub: true, backTo: 'dev-clients', nav: 'dev-clients', draw(p) {
    const u = X.userDetail(sel); if (!u) return go('dev-clients');
    p.innerHTML = `<div class="dv-card"><div class="dv-head"><span class="dv-ic big">${esc(u.name.charAt(0))}</span><div><h2>${esc(u.name)}</h2><small dir="ltr">${esc(u.phone)}</small></div>${u.banned ? '<em class="dv-pill red">موقوف</em>' : '<em class="dv-pill">نشط</em>'}</div>
        <dl class="dv-kv"><dt>البريد</dt><dd dir="ltr" style="text-align:start">${esc(u.email || '—')}</dd><dt>تاريخ التسجيل</dt><dd>${day(u.createdAt)}</dd><dt>آخر ظهور</dt><dd>${ago(u.lastSeen)}</dd><dt>أجهزة نشطة</dt><dd>${u.devices}</dd><dt>رسائل رفيقي</dt><dd>${u.aiUsed}</dd>${u.banned ? `<dt>سبب الإيقاف</dt><dd>${esc(u.banned.reason || '—')}</dd>` : ''}</dl></div>
      <div class="dv-card"><h2>الخدمات</h2>${u.memberships.length ? u.memberships.map(m => `<button class="dv-row flat" data-sv="${m.serviceId}"><span class="dv-ic">${icon('church', 18)}</span><span class="t">${esc(m.name)}<small>${esc(m.church)} • ${{ owner: 'مسؤول', supervisor: 'أمين', assistant: 'أمين مساعد', servant: 'خادم' }[m.role] || m.role}</small></span>${icon('left', 16)}</button>`).join('') : '<p class="dv-empty">غير منضم لأي خدمة.</p>'}</div>
      <div class="dv-card"><h2>إرسال رسالة له</h2><form id="mf" class="dv-form" novalidate><div class="inp"><textarea name="t" style="min-height:64px" placeholder="اكتب رسالتك، ستصله في الرئيسية"></textarea></div><button class="dv-btn block" type="submit">إرسال</button></form>${u.thread ? '<button class="dv-btn ghost block" data-th>فتح المحادثة</button>' : ''}</div>
      <div class="dv-card"><h2>إجراءات</h2><button class="dv-btn ${u.banned ? '' : 'red'} block" data-ban>${icon('lock', 16)} ${u.banned ? 'رفع الحظر' : 'حظر الحساب'}</button></div>`;
    $$('[data-sv]', p).forEach(b => b.onclick = () => { sel = b.dataset.sv; go('dev-service'); });
    const th = $('[data-th]', p); if (th) th.onclick = () => { sel = u.thread; go('dev-thread'); };
    $('#mf', p).onsubmit = e => { e.preventDefault(); try { X.sendToUser(u.id, e.target.elements.t.value); toast('تم الإرسال', 'ok'); go('dev-user'); } catch (er) { toast(er.message, 'bad'); } };
    $('[data-ban]', p).onclick = async () => {
      if (u.phone === DEV_PHONE) return toast('لا يمكن حظر حساب المطور', 'warn');
      if (!await confirmSheet({ title: u.banned ? 'رفع الحظر' : 'حظر الحساب', text: u.banned ? `سيستطيع ${u.name} تسجيل الدخول من جديد.` : `سيُنهى دخول ${u.name} فوراً ولن يستطيع الدخول حتى ترفع الحظر.`, ok: u.banned ? 'رفع الحظر' : 'حظر', danger: !u.banned })) return;
      X.setBan(u.id, !u.banned); toast(u.banned ? 'تم رفع الحظر' : 'تم حظر الحساب', 'ok'); go('dev-user');
    };
  } });

  /* ================= plans ================= */
  page('dev-plans', { title: 'الباقات', sub: true, backTo: 'dev-subs', nav: 'dev-subs', draw(p) {
    const list = Pl.listPlans();
    p.innerHTML = `<div class="dv-bar"><span>${list.length} باقة كما تظهر للمستخدمين</span><button class="dv-btn sm" data-new>${icon('plus', 15)} باقة جديدة</button></div>
      ${list.length ? list.map(q2 => `<div class="dv-plan">${planCards([q2])}<div class="dv-planbar"><button class="dv-btn ghost sm" data-p="${q2.id}">${icon('edit', 14)} تعديل</button></div></div>`).join('') : '<p class="dv-empty">لا توجد باقات. أنشئ باقة وحدد الكروت التي تفتحها.</p>'}`;
    $('[data-new]', p).onclick = () => { sel = null; go('dev-plan'); };
    $$('[data-p]', p).forEach(b => b.onclick = () => { sel = b.dataset.p; go('dev-plan'); });
    $$('.plan-btn', p).forEach(a => a.removeAttribute('href'));
  } });
  page('dev-plan', { title: 'باقة', sub: true, backTo: 'dev-plans', nav: 'dev-subs', draw(p) {
    const q2 = sel ? Pl.listPlans().find(x => x.id === sel) : null; const cs = new Set(q2 ? q2.cards : []); let all = !!(q2 && q2.all); const pr = (q2 && q2.promo) || { on: false };
    p.innerHTML = `<form class="form dv-form" novalidate>
      ${field({ label: 'اسم الباقة' + REQ, name: 'name', value: q2 ? q2.name : '' })}
      <div class="dv-two">${field({ label: 'السعر', name: 'price', value: q2 ? q2.price : '', ph: '80 جنيه' })}${field({ label: 'السعر قبل الخصم', name: 'oldPrice', value: q2 ? q2.oldPrice : '', ph: '100 جنيه' })}</div>
      ${field({ label: 'شارة الخصم (اختياري)', name: 'badge', value: q2 ? q2.badge : '', ph: 'خصم 20%' })}
      <div class="dv-two">${field({ label: 'مدة الباقة' + REQ, name: 'dur', value: q2 ? (q2.months || q2.days || 1) : 1, ltr: true, mode: 'numeric' })}<div class="fld"><label>الوحدة</label><div class="chips"><button type="button" class="chipb ${q2 && !q2.months ? '' : 'on'}" data-u="m">شهر</button><button type="button" class="chipb ${q2 && !q2.months ? 'on' : ''}" data-u="d">يوم</button></div></div></div><p class="dv-hint" id="dhint"></p>${field({ label: 'وصف قصير', name: 'desc', value: q2 ? q2.desc : '' })}
      <div class="fld"><label>الكروت التي تفتحها الباقة</label><div class="chips"><button type="button" class="chipb ${all ? 'on' : ''}" data-all>كل الميزات</button>${CARDS.filter(c => c.key !== 'settings').map(c => `<button type="button" class="chipb ${cs.has(c.key) ? 'on' : ''}" data-c="${c.key}">${c.title}</button>`).join('')}</div></div>
      <div class="dv-card"><label class="dv-row"><span class="t">إعلان هذه الباقة للمستخدمين<small>تظهر لهم كنافذة في المنتصف: «اشترك الآن» أو «ذكّرني لاحقاً»</small></span>${sw(pr.on, 'name="pon"')}</label>
        <div id="pbox" ${pr.on ? '' : 'hidden'}>${field({ label: 'عنوان النافذة', name: 'ptitle', value: pr.title || '', ph: 'عرض خاص' })}${field({ label: 'نص قصير', name: 'ptext', value: pr.text || '' })}<div class="dv-two">${field({ label: 'أقصى مرات الظهور لكل مستخدم', name: 'pmax', value: pr.max || 0, ltr: true, mode: 'numeric', hint: '0 = حتى يشترك' })}${field({ label: 'يُذكَّر بعد (ساعة)', name: 'pevery', value: pr.every || 24, ltr: true, mode: 'numeric', hint: 'بعد «ذكّرني لاحقاً»' })}</div></div></div>
      <button class="dv-btn block" type="submit">حفظ الباقة</button>${q2 ? '<button type="button" class="dv-btn red block" data-del>حذف الباقة</button>' : ''}</form>`;
    $('[name=pon]', p).onchange = e => { $('#pbox', p).hidden = !e.target.checked; };
    let unit = q2 && !q2.months ? 'd' : 'm';
    const hint = () => { const n = Math.max(1, Math.round(+$('[name=dur]', p).value || 1)), now = Date.now(), end = unit === 'm' ? Pl.addMonths(now, n) : now + n * 864e5; $('#dhint', p).textContent = 'لو اشترك النهاردة، ينتهي اشتراكه ويُقفل في ' + new Date(end).toLocaleDateString('ar-EG-u-nu-latn', { day: 'numeric', month: 'long', year: 'numeric' }) + (unit === 'm' ? ' (نفس رقم اليوم بعد ' + n + ' شهر)' : ''); };
    $$('[data-u]', p).forEach(b => b.onclick = () => { unit = b.dataset.u; $$('[data-u]', p).forEach(x => x.classList.toggle('on', x === b)); hint(); });
    $('[name=dur]', p).oninput = hint; hint();
    $('[data-all]', p).onclick = e => { all = !all; e.currentTarget.classList.toggle('on', all); };
    $$('[data-c]', p).forEach(b => b.onclick = () => { const k = b.dataset.c; cs.has(k) ? cs.delete(k) : cs.add(k); b.classList.toggle('on'); });
    $('form', p).onsubmit = async e => { e.preventDefault(); const el = e.target.elements; const dur = Math.round(+el.dur.value || 0);
      const keys = all ? CARDS.filter(c => c.key !== 'settings').map(c => c.key) : [...cs]; let lockKeys = [];
      try {
        const nw = X.planLockPreview(keys);
        if (nw.length) { const nm = k => (CARDS.find(c => c.key === k) || { title: k }).title; if (!await confirmSheet({ title: 'ربط الباقة بالكروت', text: 'الباقة دي هتخلّي الكروت دي تحتاج اشتراك: ' + nw.map(nm).join('، ') + '. اللي عنده الباقة بيفضل زي ما هو، وغير المشتركين هيشوفوا عليها قفل.', ok: 'حفظ وربط' })) return; lockKeys = nw; }
        X.savePlan({ id: q2 && q2.id, name: el.name.value, price: el.price.value, oldPrice: el.oldPrice.value, badge: el.badge.value, months: unit === 'm' ? dur : 0, days: unit === 'd' ? dur : 0, desc: el.desc.value, cards: [...cs], all, lockKeys, promo: { on: el.pon.checked, title: el.ptitle.value, text: el.ptext.value, max: el.pmax.value, every: el.pevery.value } }); toast('تم الحفظ', 'ok'); go('dev-plans'); } catch (er) { toast(er.message, 'bad'); } };
    const d = $('[data-del]', p); if (d) d.onclick = async () => { if (!await confirmSheet({ title: 'حذف الباقة', text: 'ستُحذف الباقة نهائياً.', ok: 'حذف', danger: true })) return; try { X.deletePlan(q2.id); go('dev-plans'); } catch (er) { toast(er.message, 'bad'); } };
  } });

  /* ================= locks / maintenance ================= */
  page('dev-locks', { title: 'الكروت', sub: true, backTo: 'dev-subs', nav: 'dev-subs', draw(p) {
    const P = Pl.plat(); const hid = k => (P.hiddenCards || []).includes(k), isSub = k => P.locks.includes(k), isMt = k => P.maint.includes(k), pr = k => (P.cardPrices || {})[k] || {};
    p.innerHTML = `<div class="dv-card"><h2>التحكم في الكروت</h2><p class="dv-hint"><b>الإظهار:</b> الكارت المخفي يختفي من كل المستخدمين.<br><b>يحتاج اشتراكاً:</b> لا يفتحه إلا مشترك، وتحدد سعره، وعند الضغط على «اشتراك» يفتح واتساب برقمك برسالة جاهزة.<br><b>صيانة:</b> مفتاح مستقل، يغلق الكارت للجميع مؤقتاً.</p></div>
      <div class="dv-tiles">${CARDS.filter(c => c.key !== 'settings').map(c => `<div class="dv-tile ${hid(c.key) ? 'off' : ''}" data-t="${c.key}"><div class="top"><span class="dv-ic">${icon(c.icon, 19)}</span><b>${c.title}</b>${sw(!hid(c.key), `data-h="${c.key}"`)}</div>
        <label class="dv-row"><span class="t">يحتاج اشتراكاً</span>${sw(isSub(c.key), `data-s="${c.key}"`)}</label>
        <div class="dv-pr" data-pr="${c.key}" ${isSub(c.key) ? '' : 'hidden'}><div class="dv-two"><input class="dv-in" dir="ltr" inputmode="text" placeholder="السعر مثل 50 جنيه" value="${esc(pr(c.key).price || '')}" data-pp="${c.key}"><input class="dv-in" placeholder="المدة مثل شهرياً" value="${esc(pr(c.key).period || '')}" data-pd="${c.key}"></div><button class="dv-btn sm" data-ps="${c.key}">حفظ السعر</button></div>
        <label class="dv-row"><span class="t">صيانة<small>مغلق للجميع مؤقتاً</small></span>${sw(isMt(c.key), `data-m="${c.key}"`)}</label></div>`).join('')}</div>`;
    $$('[data-h]', p).forEach(i => i.onchange = () => { X.setCardHidden(i.dataset.h, !i.checked); $('[data-t="' + i.dataset.h + '"]', p).classList.toggle('off', !i.checked); toast(i.checked ? 'الكارت ظاهر للمستخدمين' : 'تم إخفاء الكارت', 'ok'); });
    $$('[data-s]', p).forEach(i => i.onchange = () => { X.setCardSub(i.dataset.s, i.checked); $('[data-pr="' + i.dataset.s + '"]', p).hidden = !i.checked; toast(i.checked ? 'يحتاج اشتراكاً الآن، حدد السعر' : 'أصبح مفتوحاً بدون اشتراك', 'ok'); });
    $$('[data-m]', p).forEach(i => i.onchange = () => { X.setCardMaint(i.dataset.m, i.checked); toast(i.checked ? 'وُضع في الصيانة' : 'خرج من الصيانة', 'ok'); });
    $$('[data-ps]', p).forEach(b => b.onclick = () => { const k = b.dataset.ps; X.setCardPrice(k, $('[data-pp="' + k + '"]', p).value, $('[data-pd="' + k + '"]', p).value); toast('تم حفظ السعر', 'ok'); });
  } });


  /* ================= payments ================= */
  let payFilter = 'pending';
  page('dev-pay', { title: 'المدفوعات', desc: 'طلبات الاشتراك وبيانات استلام التحويلات', nav: 'dev-pay', draw(p) {
    const all = X.listPayReqs(), list = all.filter(r => payFilter === 'all' || r.status === payFilter);
    const stl = { pending: ['orange', 'قيد المراجعة'], approved: ['green', 'مقبول'], rejected: ['red', 'مرفوض'] };
    p.innerHTML = `<div class="dv-bar"><div class="dv-tabs">${[['pending', 'قيد المراجعة'], ['approved', 'مقبولة'], ['rejected', 'مرفوضة'], ['all', 'الكل']].map(([k, t]) => `<button class="${payFilter === k ? 'on' : ''}" data-f="${k}">${t}${k === 'pending' && all.filter(r => r.status === 'pending').length ? ' (' + all.filter(r => r.status === 'pending').length + ')' : ''}</button>`).join('')}</div><button class="dv-btn sm ghost" data-info>${icon('sliders', 15)} بيانات الاستلام</button></div>
      ${list.length ? list.map(r => `<div class="dv-card dv-payc"><div class="dv-head"><span class="dv-ic">${icon('wallet', 19)}</span><div><b>${esc(r.planName)} • ${esc(r.price || 'بدون سعر')}</b><small>${esc(r.userName)} • <span dir="ltr">${esc(r.userPhone)}</span> • ${esc(r.serviceName || '')}</small></div><i class="dv-pill ${stl[r.status][0]}">${stl[r.status][1]}</i></div>
        <dl class="dv-kv"><dt>الطريقة</dt><dd>${Pl.PAY_METHODS[r.method]}${r.company ? ' - ' + Pl.PAY_COMPANIES[r.company] : ''}</dd><dt>حوّل من</dt><dd dir="ltr" style="text-align:end">${esc(r.fromNumber)}</dd><dt>اسم الحساب</dt><dd>${esc(r.holder)}</dd><dt>التاريخ</dt><dd>${day(r.createdAt)}</dd>${r.note ? `<dt>ملاحظتك</dt><dd>${esc(r.note)}</dd>` : ''}</dl>
        ${r.proof ? `<button class="dv-proof" data-pf="${r.id}"><img src="${r.proof}" alt="إثبات التحويل"><small>اضغط لتكبير الصورة</small></button>` : ''}
        ${r.status === 'pending' ? `<div class="dv-two"><button class="dv-btn green" data-ok="${r.id}">${icon('check', 16)} تفعيل الاشتراك</button><button class="dv-btn red" data-no="${r.id}">${icon('x', 16)} رفض</button></div>` : ''}</div>`).join('') : '<p class="dv-empty">لا توجد طلبات في هذا القسم.</p>'}`;
    $$('[data-f]', p).forEach(b => b.onclick = () => { payFilter = b.dataset.f; go('dev-pay'); });
    $('[data-info]', p).onclick = () => go('dev-payinfo');
    $$('[data-pf]', p).forEach(b => b.onclick = () => { const r = all.find(x => x.id === b.dataset.pf); sheet(`<div class="col" style="gap:10px"><img src="${r.proof}" alt="" style="max-width:100%;border-radius:14px"><button class="dv-btn ghost block" data-x>إغلاق</button></div>`).el.querySelector('[data-x]').onclick = closeSheet; });
    $$('[data-ok]', p).forEach(b => b.onclick = async () => { if (!await confirmSheet({ title: 'قبول الطلب', text: 'سيتم تفعيل الاشتراك للخدمة فوراً وتظهر الباقة عندها. تأكد أنك استلمت التحويل.', ok: 'تفعيل' })) return; try { X.decidePay(b.dataset.ok, true, ''); toast('تم تفعيل الاشتراك', 'ok'); go('dev-pay'); } catch (e) { toast(e.message, 'bad'); } });
    $$('[data-no]', p).forEach(b => b.onclick = () => { const s = sheet(`<h3>رفض الطلب</h3><form class="dv-form" novalidate><div class="fld"><label for="rn">سبب الرفض (يظهر للمستخدم)</label><div class="inp"><textarea id="rn" name="n" style="min-height:70px" placeholder="مثال: لم يصلنا تحويل بهذا المبلغ"></textarea></div></div><button class="dv-btn red block" type="submit">تأكيد الرفض</button></form>`); $('form', s.el).onsubmit = e => { e.preventDefault(); try { X.decidePay(b.dataset.no, false, e.target.elements.n.value); closeSheet(); toast('تم الرفض', 'ok'); go('dev-pay'); } catch (er) { toast(er.message, 'bad'); } }; });
  } });
  page('dev-payinfo', { title: 'بيانات الاستلام', desc: 'الأرقام التي يحوّل لها المستخدمون', sub: true, backTo: 'dev-pay', nav: 'dev-pay', draw(p) {
    const I = Pl.payInfo();
    p.innerHTML = `<form class="dv-form" novalidate>
      <div class="dv-card"><label class="dv-row"><span class="t">محفظة إلكترونية<small>رقم المحفظة الذي يحوّل له المستخدم</small></span>${sw(I.wallet.on, 'name="won"')}</label>${field({ label: 'رقم المحفظة', name: 'wnum', value: I.wallet.number, ltr: true, mode: 'tel' })}${field({ label: 'اسم صاحب المحفظة', name: 'wname', value: I.wallet.name })}
        <div class="fld"><label>الشركات المتاحة</label><div class="dv-chips">${Object.entries(Pl.PAY_COMPANIES).map(([k, t]) => `<label class="chipb ${I.wallet.companies.includes(k) ? 'on' : ''}"><input type="checkbox" name="c_${k}" ${I.wallet.companies.includes(k) ? 'checked' : ''} hidden>${t}</label>`).join('')}</div></div></div>
      <div class="dv-card"><label class="dv-row"><span class="t">إنستا باي<small>عنوان الدفع</small></span>${sw(I.instapay.on, 'name="ion"')}</label>${field({ label: 'عنوان إنستا باي', name: 'ih', value: I.instapay.handle, ltr: true })}${field({ label: 'اسم صاحب الحساب', name: 'iname', value: I.instapay.name })}</div>
      <div class="dv-card"><label class="dv-row"><span class="t">تحويل بنكي<small>بيانات الحساب</small></span>${sw(I.bank.on, 'name="bon"')}</label>${field({ label: 'اسم البنك', name: 'bb', value: I.bank.bank })}${field({ label: 'رقم الحساب أو IBAN', name: 'ba', value: I.bank.account, ltr: true })}${field({ label: 'اسم صاحب الحساب', name: 'bname', value: I.bank.name })}</div>
      <button class="dv-btn block" type="submit">حفظ بيانات الاستلام</button></form>`;
    $$('.chipb input', p).forEach(i => i.onchange = () => i.parentElement.classList.toggle('on', i.checked));
    $('form', p).onsubmit = e => { e.preventDefault(); const f = e.target.elements; X.savePayInfo({ wallet: { on: f.won.checked, number: f.wnum.value, name: f.wname.value, companies: Object.fromEntries(Object.keys(Pl.PAY_COMPANIES).map(k => [k, f['c_' + k].checked])) }, instapay: { on: f.ion.checked, handle: f.ih.value, name: f.iname.value }, bank: { on: f.bon.checked, bank: f.bb.value, account: f.ba.value, name: f.bname.value } }); toast('تم الحفظ', 'ok'); go('dev-pay'); };
  } });

  /* ================= ads ================= */
  page('dev-ads', { title: 'الإعلانات', nav: 'dev-ads', draw(p) {
    const list = X.listAds();
    p.innerHTML = `<div class="dv-bar"><span>يظهر إعلان واحد فعّال عند فتح التطبيق</span><button class="dv-btn sm" data-new>${icon('plus', 15)} إعلان</button></div>
      ${list.length ? `<div class="dv-group">${list.map(a => `<div class="dv-row"><span class="dv-ic">${icon('image', 19)}</span><span class="t">${esc(a.title || 'بدون عنوان')}<small>${{ image: 'صورة', video: 'فيديو', audio: 'صوت' }[a.kind]} • ${a.duration} ثانية • ${a.skippable ? 'يُتخطى' : 'بدون تخطي'} • ${a.maxViews ? a.maxViews + ' مرات لكل مستخدم' : 'كل فتح'}</small></span>${sw(a.active, `data-on="${a.id}"`)}<button class="dv-b" data-pv="${a.id}" aria-label="معاينة">${icon('eye', 16)}</button><button class="dv-b" data-ed="${a.id}" aria-label="تعديل">${icon('edit', 16)}</button></div>`).join('')}</div>` : '<p class="dv-empty">لا توجد إعلانات. أضف صورة أو فيديو أو صوتاً ليظهر بملء الشاشة.</p>'}`;
    $('[data-new]', p).onclick = () => { sel = null; go('dev-ad'); };
    $$('[data-on]', p).forEach(i => i.onchange = () => { X.toggleAd(i.dataset.on); go('dev-ads'); });
    $$('[data-pv]', p).forEach(b => b.onclick = () => showAd(list.find(x => x.id === b.dataset.pv)));
    $$('[data-ed]', p).forEach(b => b.onclick = () => { sel = b.dataset.ed; go('dev-ad'); });
  } });
  page('dev-ad', { title: 'إعلان', sub: true, backTo: 'dev-ads', nav: 'dev-ads', draw(p) {
    const a = sel ? X.listAds().find(x => x.id === sel) : null; let src = '', file = null, kind = a ? a.kind : 'image';
    p.innerHTML = `<form class="form dv-form" novalidate>
      ${field({ label: 'عنوان الإعلان (يظهر فوق الصورة وليس عليها)', name: 'title', value: a ? a.title : '' })}${field({ label: 'نص قصير (يظهر تحتها)', name: 'text', value: a ? a.text : '' })}
      <div class="fld"><label>ضع الإعلان هنا${REQ}</label>
        <div class="dv-pick"><button type="button" data-pk="image">${icon('image', 22)}<b>صورة</b><small>عادية بأي مقاس</small></button><button type="button" data-pk="video">${icon('camera', 22)}<b>فيديو</b><small>طويل أو عريض بلا قص</small></button><button type="button" data-pk="audio">${icon('bell', 22)}<b>صوت</b><small>MP3 أو غيره</small></button></div>
        <input id="af" type="file" hidden><div class="dv-prev" id="pv">${a ? 'الملف الحالي محفوظ. اختر نوعاً لاستبداله.' : 'لم تختر ملفاً بعد. حتى 1 جيجا.'}</div></div>
      <div class="dv-two">${field({ label: 'مدة الإعلان (ثانية)', name: 'duration', value: a ? (a.duration || '') : 8, ltr: true, mode: 'numeric', hint: 'للفيديو والصوت: اتركه فارغاً ليأخذ مدة الملف' })}${field({ label: 'مرات الظهور لكل مستخدم', name: 'maxViews', value: a ? a.maxViews : 0, ltr: true, mode: 'numeric', hint: '0 = كل مرة يفتح فيها' })}</div>
      <label class="dv-row"><span class="t">يمكن تخطيه</span>${sw(!a || a.skippable, 'name="skippable"')}</label>
      ${field({ label: 'يظهر زر التخطي عند الثانية', name: 'skipAfter', value: a ? a.skipAfter : 5, ltr: true, mode: 'numeric', hint: '0 = يظهر من البداية. لا يظهر شيء قبلها' })}
      <label class="dv-row"><span class="t">تفعيل الإعلان الآن</span>${sw(!a || a.active, 'name="active"')}</label>
      <button class="dv-btn block" type="submit">حفظ الإعلان</button>${a ? '<button type="button" class="dv-btn red block" data-del>حذف الإعلان</button>' : ''}</form>`;
    const ACC = { image: 'image/*', video: 'video/*', audio: 'audio/*' };
    $$('[data-pk]', p).forEach(b => b.onclick = () => { const f = $('#af', p); f.accept = ACC[b.dataset.pk]; f.value = ''; f.click(); });
    $('#af', p).onchange = async e => { const f = e.target.files[0]; if (!f) return; try {
      if (f.size > GB) { e.target.value = ''; return toast('الملف أكبر من 1 جيجا', 'bad'); }
      const pv = $('#pv', p), u = URL.createObjectURL(f);
      if (f.type.startsWith('image/')) { src = await resizeImage(f, 1600, false, .88); file = null; kind = 'image'; pv.innerHTML = `<img src="${src}" alt="">`; }
      else { file = f; src = ''; kind = f.type.startsWith('video/') ? 'video' : 'audio'; pv.innerHTML = kind === 'video' ? `<video src="${u}" controls playsinline></video>` : `<audio src="${u}" controls></audio>`; }
      pv.insertAdjacentHTML('beforeend', `<small>${({ image: 'صورة', video: 'فيديو', audio: 'صوت' })[kind]} • ${(f.size / 1048576).toFixed(1)} ميجا</small>`); } catch { toast('تعذر قراءة الملف', 'bad'); } };
    $('form', p).onsubmit = async e => { e.preventDefault(); const el = e.target.elements, btn = $('button[type=submit]', p); btn.disabled = true; try { await X.saveAd({ id: a && a.id, title: el.title.value, text: el.text.value, kind, src, file, duration: el.duration.value, maxViews: el.maxViews.value, skippable: el.skippable.checked, skipAfter: el.skipAfter.value, active: el.active.checked }, pr => { btn.textContent = 'جاري رفع الملف ' + Math.round(pr * 100) + '%'; }); toast('تم الحفظ', 'ok'); go('dev-ads'); } catch (er) { toast(er.message, 'bad'); btn.disabled = false; } };
    const d = $('[data-del]', p); if (d) d.onclick = async () => { if (!await confirmSheet({ title: 'حذف الإعلان', text: 'سيُحذف الإعلان وملفه نهائياً.', ok: 'حذف', danger: true })) return; X.deleteAd(a.id); go('dev-ads'); };
  } });

  /* ================= site: entrance, contact us, about ================= */
  page('dev-site', { title: 'الموقع', nav: 'dev-site', draw(p) {
    const c = Pl.getContacts(), sp = Pl.getSplash(), ab = Pl.getAbout();
    const b = (g, ic, t, s2) => `<button class="dv-act" data-g="${g}"><span class="dv-ic">${icon(ic, 20)}</span><b>${t}</b><small>${s2}</small></button>`;
    p.innerHTML = `<div class="dv-grid">${b('dev-splash', 'sparkle', 'الدخلة', { cine: 'سينمائية', simple: 'بسيطة', none: 'بدون' }[sp.style] + (sp.logo ? ' • بلوجو' : ' • بدون لوجو'))}${b('dev-contact', 'phone', 'تواصل معنا', `${c.phones.length + (c.whatsapp ? 1 : 0)} رقم • ${c.socials.length} رابط`)}${b('dev-about', 'info', 'عن التطبيق', ab.text ? 'مكتوب' : 'الافتراضي')}</div>`;
    $$('[data-g]', p).forEach(x => x.onclick = () => go(x.dataset.g));
  } });

  page('dev-splash', { title: 'الدخلة', sub: true, backTo: 'dev-site', nav: 'dev-site', draw(p) {
    const sp = Pl.getSplash(); let style = sp.style, logo = sp.logo;
    const paint = () => {
      p.innerHTML = `<form class="form dv-form" novalidate>
        <div class="dv-card"><h2>شكل الدخلة</h2><p class="dv-hint">تظهر أول ما يفتح المستخدم الموقع.</p><div class="dv-pick">${[['cine', 'سينمائية', 'أشعة ونجوم'], ['simple', 'بسيطة', 'لوجو واسم'], ['none', 'بدون', 'تدخل مباشرة']].map(([k, t, d]) => `<button type="button" data-st="${k}" class="${style === k ? 'on' : ''}"><b>${t}</b><small>${d}</small></button>`).join('')}</div></div>
        <div class="dv-card"><h2>اللوجو</h2><div class="dv-prev" id="lp">${logo ? `<img src="${logo}" alt="" style="max-height:120px">` : 'بدون لوجو، تظهر أيقونة التطبيق'}</div><input id="lf" type="file" accept="image/*" hidden>
          <div class="dv-two"><button type="button" class="dv-btn ghost" data-up>${icon('image', 15)} ${logo ? 'تغيير اللوجو' : 'إضافة لوجو'}</button><button type="button" class="dv-btn red" data-rm ${logo ? '' : 'disabled'}>${icon('trash', 15)} إزالة اللوجو</button></div></div>
        <div class="dv-card">${field({ label: 'العبارة تحت الاسم', name: 'tag', value: sp.tagline })}${field({ label: 'الآية أسفل الشاشة (للسينمائية)', name: 'verse', value: sp.verse })}</div>
        <button type="button" class="dv-btn ghost block" data-pv>${icon('eye', 16)} معاينة</button><button class="dv-btn block" type="submit">حفظ</button></form>`;
      $$('[data-st]', p).forEach(b => b.onclick = () => { style = b.dataset.st; $$('[data-st]', p).forEach(x => x.classList.toggle('on', x === b)); });
      $('[data-up]', p).onclick = () => $('#lf', p).click();
      $('#lf', p).onchange = async e => { const f = e.target.files[0]; if (!f) return; try { logo = await resizeImage(f, 512, false, .9); const keep = { tag: $('[name=tag]', p).value, verse: $('[name=verse]', p).value }; sp.tagline = keep.tag; sp.verse = keep.verse; paint(); } catch { toast('تعذر قراءة الصورة', 'bad'); } };
      $('[data-rm]', p).onclick = () => { sp.tagline = $('[name=tag]', p).value; sp.verse = $('[name=verse]', p).value; logo = ''; paint(); };
      $('[data-pv]', p).onclick = () => { const el = p.querySelector('form').elements; X.saveSplash({ style, logo, tagline: el.tag.value, verse: el.verse.value }); try { sessionStorage.removeItem('cine'); } catch { /* ignore */ } toast('جاري المعاينة', 'ok'); location.hash = 'splash'; };
      $('form', p).onsubmit = e => { e.preventDefault(); const el = e.target.elements; try { X.saveSplash({ style, logo, tagline: el.tag.value, verse: el.verse.value }); toast('تم الحفظ', 'ok'); } catch (er) { toast(er.message, 'bad'); } };
    };
    paint();
  } });

  page('dev-about', { title: 'عن التطبيق', sub: true, backTo: 'dev-site', nav: 'dev-site', draw(p) {
    const ab = Pl.getAbout();
    p.innerHTML = `<form class="form dv-form" novalidate><div class="dv-card"><p class="dv-hint">ما تكتبه هنا يظهر للمستخدم في «حسابي ← عن التطبيق». اتركه فارغاً لاستخدام النص الافتراضي.</p>${field({ label: 'العنوان', name: 'title', value: ab.title, ph: 'مخدومي' })}<div class="fld"><label for="at">النص</label><div class="inp"><textarea id="at" name="text" style="min-height:160px">${esc(ab.text)}</textarea></div></div></div><button class="dv-btn block" type="submit">حفظ</button></form>`;
    $('form', p).onsubmit = e => { e.preventDefault(); const el = e.target.elements; X.saveAbout({ title: el.title.value, text: el.text.value }); toast('تم الحفظ وسيظهر للمستخدمين', 'ok'); };
  } });

  page('dev-contact', { title: 'تواصل معنا', sub: true, backTo: 'dev-site', nav: 'dev-site', draw(p) {
    const c = Pl.getContacts(); const rows = c.phones.slice(), soc = c.socials.slice();
    const draw = () => {
      p.innerHTML = `<form class="form dv-form" id="cf" novalidate><div class="dv-card"><h2>رقم الاشتراك (واتساب)</h2><p class="dv-hint">الرقم الذي يحوّل عليه الناس ليفعّل لهم الاشتراك.</p>${field({ label: 'رقم واتساب', name: 'wa', value: c.whatsapp, ltr: true, mode: 'tel', ph: '01xxxxxxxxx' })}</div>
        <div class="dv-card"><h2>أرقام التواصل</h2><div class="col">${rows.map((r, i) => `<div class="row"><div class="inp grow"><input data-l="${i}" value="${esc(r.label)}" placeholder="الاسم (مثال: الدعم)"></div><div class="inp grow"><input data-n="${i}" dir="ltr" value="${esc(r.number)}" placeholder="رقم"></div><button type="button" class="dv-b" data-x="${i}" aria-label="حذف">${icon('x', 16)}</button></div>`).join('')}</div><button type="button" class="dv-btn ghost block" data-add>${icon('plus', 15)} رقم جديد</button></div>
        <div class="dv-card"><h2>الروابط (تظهر للمستخدم كلوجوهات)</h2><p class="dv-hint">اضغط على لوجو المنصة لإضافة رابطها.</p><div class="dv-logos">${Object.entries(KINDS).map(([k, t]) => `<button type="button" class="dv-lg" data-sadd="${k}" aria-label="${t}"><span class="dv-soc">${socialIcon(k)}</span><small>${t}</small></button>`).join('')}</div><div class="col">${soc.map((r, i) => `<div class="row"><span class="dv-soc" title="${KINDS[r.kind] || ''}">${socialIcon(r.kind)}</span><div class="inp grow"><input data-u="${i}" dir="ltr" value="${esc(r.url)}" placeholder="https://..."></div><button type="button" class="dv-b" data-sx="${i}" aria-label="حذف">${icon('x', 16)}</button></div>`).join('')}</div></div>
        <button class="dv-btn block" type="submit">حفظ</button></form>`;
      const sync = () => { c.whatsapp = $('#cf [name=wa]', p).value; $$('[data-l]', p).forEach(i => rows[+i.dataset.l].label = i.value); $$('[data-n]', p).forEach(i => rows[+i.dataset.n].number = i.value); $$('[data-u]', p).forEach(i => soc[+i.dataset.u].url = i.value); };
      $('[data-add]', p).onclick = () => { sync(); rows.push({ label: '', number: '' }); draw(); };
      $$('[data-sadd]', p).forEach(b => b.onclick = () => { sync(); soc.push({ kind: b.dataset.sadd, url: '' }); draw(); });
      $$('[data-x]', p).forEach(b => b.onclick = () => { sync(); rows.splice(+b.dataset.x, 1); draw(); });
      $$('[data-sx]', p).forEach(b => b.onclick = () => { sync(); soc.splice(+b.dataset.sx, 1); draw(); });
      $('#cf', p).onsubmit = e => { e.preventDefault(); sync(); try { X.saveContacts({ whatsapp: c.whatsapp, phones: rows, socials: soc }); toast('تم الحفظ وسيظهر للمستخدمين', 'ok'); } catch (er) { toast(er.message, 'bad'); } };
    };
    draw();
  } });

  /* ================= messages: a composer only, with a log behind one button ================= */
  page('dev-inbox', { title: 'الرسائل', nav: 'dev-inbox', draw(p) {
    const users = X.listUsers(), unread = X.overview().unread;
    p.innerHTML = `<div class="dv-card"><h2>رسالة جديدة</h2><p class="dv-hint">تصل باسم «مخدومي» كرسالة من الموقع، والمستخدم يقرأها فقط.</p><form id="mf" class="dv-form" novalidate>
        <div class="fld"><label for="to">إلى</label><div class="inp"><select id="to" name="to"><option value="all">كل المستخدمين</option>${users.map(u => `<option value="${u.id}">${esc(u.name)} — ${esc(u.phone)}</option>`).join('')}</select></div></div>
        <div class="fld"><label for="tx">الرسالة</label><div class="inp"><textarea id="tx" name="t" style="min-height:130px" placeholder="اكتب الرسالة هنا"></textarea></div></div>
        <button class="dv-btn block" type="submit">${icon('msg', 16)} إرسال</button></form></div>
      <button class="dv-act wide" data-log><span class="dv-ic">${icon('clock', 20)}</span><b>السجل</b><small>الرسائل المُرسَلة${unread ? ' والواردة (' + unread + ' جديد)' : ' والواردة'}</small></button>`;
    $('#mf', p).onsubmit = e => { e.preventDefault(); const el = e.target.elements; try { if (el.to.value === 'all') X.broadcast(el.t.value); else X.sendToUser(el.to.value, el.t.value); toast('وصلت الرسالة', 'ok'); go('dev-inbox'); } catch (er) { toast(er.message, 'bad'); } };
    $('[data-log]', p).onclick = () => go('dev-log');
  } });
  page('dev-log', { title: 'سجل الرسائل', sub: true, backTo: 'dev-inbox', nav: 'dev-inbox', draw(p) {
    const th = X.listThreads(), bc = X.listBroadcasts(); const unread = th.reduce((a, t) => a + t.unreadDev, 0);
    p.innerHTML = `<div class="dv-seg"><button data-t="out">المُرسَلة</button><button data-t="in">الواردة ${unread ? `<em class="dv-pill orange">${unread}</em>` : ''}</button></div><div id="bx"></div>`;
    const draw = () => {
      $$('[data-t]', p).forEach(b => b.classList.toggle('on', b.dataset.t === inboxTab));
      const bx = $('#bx', p);
      if (inboxTab !== 'in') {
        const sent = []; th.forEach(t => t.messages.filter(m => m.from === 'dev').forEach(m => sent.push({ to: t.userName, text: m.text, at: m.at })));
        bc.forEach(b => sent.push({ to: 'كل المستخدمين', text: b.text, at: b.at, id: b.id })); sent.sort((a, b2) => b2.at - a.at);
        bx.innerHTML = sent.length ? `<div class="dv-group">${sent.map((m, i) => `<button class="dv-row" data-m="${i}"><span class="dv-ic">${icon('msg', 17)}</span><span class="t">${esc(m.to)}<small>${esc(m.text.slice(0, 50))} • ${fmtTime(m.at)}</small></span>${icon('left', 16)}</button>`).join('')}</div>` : '<p class="dv-empty">لم ترسل شيئاً بعد.</p>';
        $$('[data-m]', bx).forEach(b => b.onclick = () => { const m = sent[+b.dataset.m]; const sh = sheet(`<div class="col" style="gap:10px"><h3 style="margin:0">إلى: ${esc(m.to)}</h3><small style="color:var(--muted)">${fmtTime(m.at)}</small><p style="margin:0;line-height:1.9;white-space:pre-wrap">${esc(m.text)}</p>${m.id ? '<button class="btn danger block" data-d>حذف الرسالة</button>' : ''}<button class="btn glass block" data-ok>إغلاق</button></div>`); sh.el.querySelector('[data-ok]').onclick = () => closeSheet(); const d = sh.el.querySelector('[data-d]'); if (d) d.onclick = () => { X.deleteBroadcast(m.id); closeSheet(); go('dev-log'); }; });
      } else {
        bx.innerHTML = th.length ? `<div class="dv-group">${th.map(t => `<button class="dv-row" data-th="${t.id}"><span class="dv-ic">${esc(t.userName.charAt(0))}</span><span class="t">${esc(t.userName)}<small>${esc(((t.messages.at(-1) || {}).text || '').slice(0, 44))} • ${fmtTime((t.messages.at(-1) || {}).at)}</small></span>${t.unreadDev ? `<em class="dv-pill orange">${t.unreadDev} جديد</em>` : ''}${icon('left', 16)}</button>`).join('')}</div>` : '<p class="dv-empty">لا توجد رسائل واردة بعد.</p>';
        $$('[data-th]', bx).forEach(b => b.onclick = () => { sel = b.dataset.th; go('dev-thread'); });
      }
    };
    $$('[data-t]', p).forEach(b => b.onclick = () => { inboxTab = b.dataset.t; draw(); });
    draw();
  } });
  page('dev-thread', { title: 'محادثة', sub: true, backTo: 'dev-log', nav: 'dev-inbox', draw(p) {
    X.readThread(sel); const t = X.listThreads().find(x => x.id === sel); if (!t) return go('dev-inbox');
    p.innerHTML = `<div class="dv-card"><h2>${esc(t.userName)}</h2><p class="dv-hint" dir="ltr" style="text-align:start">${esc(t.phone || '')}${t.serviceName ? ' • ' + esc(t.serviceName) : ''}</p></div>
      <div class="dv-thread">${t.messages.map(m => `<div class="dv-msg ${m.from === 'dev' ? 'me' : ''}"><div>${esc(m.text)}</div><small>${fmtTime(m.at)}</small></div>`).join('')}</div>
      <form class="dv-form" novalidate><div class="inp"><textarea name="t" style="min-height:64px" placeholder="ردك"></textarea></div><button class="dv-btn block" type="submit">إرسال الرد</button></form>`;
    $('form', p).onsubmit = e => { e.preventDefault(); try { X.reply(sel, e.target.elements.t.value); go('dev-thread'); } catch (er) { toast(er.message, 'bad'); } };
  } });

  /* ================= church applications ================= */
  page('dev-apps', { title: 'طلبات التقديم', nav: 'dev-apps', draw(p) {
    const list = X.listApps();
    p.innerHTML = list.length ? `<div class="dv-group">${list.map(a => `<button class="dv-row" data-a="${a.id}"><span class="dv-ic">${icon('church', 19)}</span><span class="t">${esc(a.church)}<small>${esc(a.userName)} • ${a.booking ? fmtDate(a.booking.date) + ' ' + Ap.fmtTime12(a.booking.time) + (Ap.statusOf(a) === 'approved' ? ' • ' + Ap.countdown(a.booking.date) : '') : 'بدون زيارة'}</small></span><em class="dv-pill ${Ap.statusOf(a) === 'rejected' ? 'red' : Ap.statusOf(a) === 'new' ? 'orange' : ''}">${Ap.STATUS[Ap.statusOf(a)]}</em>${icon('left', 16)}</button>`).join('')}</div>` : '<p class="dv-empty">لا توجد طلبات تقديم بعد.</p>';
    $$('[data-a]', p).forEach(b => b.onclick = () => { sel = b.dataset.a; go('dev-app'); });
  } });
  page('dev-app', { title: 'طلب تقديم', sub: true, backTo: 'dev-apps', nav: 'dev-apps', draw(p) {
    const a = X.listApps().find(x => x.id === sel); if (!a) return go('dev-apps');
    p.innerHTML = `<div class="dv-card"><div class="dv-head"><span class="dv-ic big">${icon('church', 24)}</span><div><h2>${esc(a.church)}</h2><small>${esc(a.userName)} • <span dir="ltr">${esc(a.userPhone)}</span></small></div><em class="dv-pill">${Ap.STATUS[Ap.statusOf(a)]}</em></div>
        <dl class="dv-kv"><dt>العنوان</dt><dd>${esc(a.address)}</dd><dt>المرحلة</dt><dd>${esc(a.stage)}</dd><dt>الآباء</dt><dd>${a.fathers.map(f => esc(f.name) + ' <span dir="ltr">' + esc(f.phone) + '</span>').join('<br>')}</dd><dt>الخدمات</dt><dd>${a.services.map(esc).join('، ')}</dd>${a.notes ? `<dt>ملاحظات</dt><dd>${esc(a.notes)}</dd>` : ''}<dt>قُدّم في</dt><dd>${day(a.createdAt)}</dd></dl></div>
      <div class="dv-card"><h2>الزيارة</h2>${a.booking ? `<div class="dv-line"><span>${fmtDate(a.booking.date)} • ${Ap.fmtTime12(a.booking.time)}${Ap.statusOf(a) === 'approved' ? ' • <b>' + Ap.countdown(a.booking.date) + '</b>' : ''}<small dir="ltr" style="text-align:start">${esc(a.booking.phone)}</small></span><button class="dv-btn red sm" data-cb="${a.booking.id}">إلغاء</button></div>` : '<p class="dv-empty">لم يحجز زيارة بعد.</p>'}</div>
      <div class="dv-card"><h2>القرار</h2><div class="inp"><textarea id="nt" style="min-height:60px" placeholder="ملاحظة تظهر للمتقدّم (اختياري)">${esc(a.note || '')}</textarea></div>
        <div class="dv-chips"><button class="dv-btn sm" data-st="approved">${icon('check', 14)} قبول</button><button class="dv-btn ghost sm" data-st="hold">تعليق</button><button class="dv-btn red sm" data-st="rejected">رفض</button><button class="dv-btn ghost sm" data-st="new">إعادة للمراجعة</button></div><p class="dv-hint">الحالة الحالية: ${Ap.STATUS[Ap.statusOf(a)]}</p><button class="dv-btn red block" data-del>${icon('trash', 16)} حذف الطلب</button></div>`;
    $$('[data-st]', p).forEach(b => b.onclick = () => { X.setAppStatus(a.id, b.dataset.st, $('#nt', p).value); toast('تم التحديث', 'ok'); go('dev-app'); });
    const cb = $('[data-cb]', p); if (cb) cb.onclick = () => { X.cancelBookingDev(cb.dataset.cb); toast('أُلغي الحجز', 'ok'); go('dev-app'); };
    $('[data-del]', p).onclick = async () => { if (!await confirmSheet({ title: 'حذف الطلب', text: 'سيُحذف الطلب وحجزه نهائياً.', ok: 'حذف', danger: true })) return; X.deleteApp(a.id); go('dev-apps'); };
  } });

  /* ================= visit slots ================= */
  page('dev-visits', { title: 'مواعيد الزيارات', nav: 'dev-visits', draw(p) {
    const V = X.getVisits(), days = new Set(V.open.days), months = new Set(V.open.months), years = new Set(V.open.years), win = { ...V.window };
    const now = new Date(), y0 = now.getFullYear(), apps = X.listApps();
    const mlist = Array.from({ length: 12 }, (_, i) => { const d = new Date(y0, now.getMonth() + i, 1); return { key: d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0'), label: d.toLocaleDateString('ar-EG', { month: 'long' }), y: d.getFullYear() }; });
    let pane = days.size ? 'day' : months.size ? 'month' : years.size ? 'year' : 'day', look = '', mon = (V.open.days[0] || '').slice(0, 7) || mlist[0].key;
    const todayK = now.toISOString().slice(0, 10);
    const draw = () => {
      const times = (() => { const m = t => +t.slice(0, 2) * 60 + +t.slice(3), f = n => String(Math.floor(n / 60)).padStart(2, '0') + ':' + String(n % 60).padStart(2, '0'), o = []; for (let x = m(win.from); x + win.step <= m(win.to); x += win.step) o.push(f(x) + '-' + f(x + win.step)); return o; })();
      const first = new Date(mon + '-01T12:00:00'), pad = (first.getDay() + 1) % 7, n = new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate();
      const cells = Array.from({ length: pad }, () => '<i></i>').concat(Array.from({ length: n }, (_, i) => { const k = mon + '-' + String(i + 1).padStart(2, '0'), c = V.bookings.filter(b => b.date === k).length; return k < todayK ? `<span class="cal-d off">${i + 1}</span>` : `<button type="button" class="cal-d ${days.has(k) ? 'on' : ''} ${k === look ? 'lk' : ''}" data-dy="${k}">${i + 1}${c ? `<em>${c}</em>` : ''}</button>`; }));
      const panes = { day: `<div class="dv-cal"><div class="cal-h">${['سبت', 'أحد', 'اثنين', 'ثلاثاء', 'أربعاء', 'خميس', 'جمعة'].map(x => `<b>${x}</b>`).join('')}</div><div class="cal-g">${cells.join('')}</div></div><small class="dv-hint">اضغط اليوم ليُفتح. اضغط مرة أخرى ليُغلق. المحجوز يظهر عليه رقمه.</small>`,
        month: `<div class="dv-chips">${mlist.map(m => `<button type="button" class="dv-btn ${months.has(m.key) ? '' : 'ghost'} sm" data-mo="${m.key}">${m.label} ${m.y}</button>`).join('')}</div>`,
        year: `<div class="dv-chips">${[y0, y0 + 1].map(y => `<button type="button" class="dv-btn ${years.has(y) ? '' : 'ghost'}" data-yr="${y}">سنة ${y} كلها</button>`).join('')}</div>` };
      const lookRows = look ? times.map(t => { const b = V.bookings.find(x => x.date === look && x.time === t), a = b && apps.find(x => x.id === b.appId); return `<div class="dv-line"><span>${Ap.fmtTime12(t)}<small>${b ? 'محجوز: ' + esc(a ? a.church : '—') : 'فاضي'}</small></span><em class="dv-pill ${b ? 'orange' : ''}">${b ? 'محجوز' : 'فاضي'}</em></div>`; }).join('') : '';
      p.innerHTML = `<div class="dv-grid" style="grid-template-columns:repeat(3,1fr)">${[['day', 'اليوم', days.size + ' يوم'], ['month', 'الشهر', months.size + ' شهر'], ['year', 'السنة', years.size ? [...years].join('، ') : 'غير مفتوحة']].map(([k, t, sub]) => `<button class="dv-act ${pane === k ? 'on' : ''}" data-pn="${k}"><b>${t}</b><small>${sub}</small></button>`).join('')}</div>
        <div class="dv-card"><h2>${{ day: 'اختر الأيام المفتوحة', month: 'اختر الشهور المفتوحة', year: 'افتح السنة كلها' }[pane]}</h2>
          ${pane === 'day' ? `<div class="dv-chips">${mlist.map(m => `<button type="button" class="dv-btn ${m.key === mon ? '' : 'ghost'} sm" data-vm="${m.key}">${m.label}</button>`).join('')}</div>` : ''}${panes[pane]}</div>
        <div class="dv-card"><h2>ساعات الزيارة في اليوم</h2><div class="dv-three"><div class="fld"><label for="vf1">من</label><div class="inp"><input id="vf1" type="time" value="${win.from}"></div></div><div class="fld"><label for="vf2">إلى</label><div class="inp"><input id="vf2" type="time" value="${win.to}"></div></div><div class="fld"><label for="vf3">مدة الموعد</label><div class="inp"><select id="vf3">${[30, 45, 60, 90, 120].map(m => `<option value="${m}" ${m === win.step ? 'selected' : ''}>${m} دقيقة</option>`).join('')}</select></div></div></div>
          <small class="dv-hint">المستخدم يختار من الساعات المتاحة فقط (${times.length} موعد في اليوم). اللي يتحجز لا يختاره غيره.</small><div class="dv-chips">${times.map(t => `<span class="dv-pill">${Ap.fmtTime12(t)}</span>`).join('')}</div></div>
        <button class="dv-btn block" data-save>حفظ</button>
        <div class="dv-card"><h2>الفاضي والمحجوز في يوم</h2><div class="inp"><input id="lk" type="date" value="${look}"></div>${look ? (lookRows || '<p class="dv-empty">لا مواعيد</p>') : '<p class="dv-hint">اختر يوماً لترى كل موعد فاضي أم محجوز.</p>'}</div>
        <div class="dv-sec"><h3>الحجوزات (${V.bookings.length})</h3>${V.bookings.length ? `<div class="dv-group">${V.bookings.slice().sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time)).map(b => { const a = apps.find(x => x.id === b.appId); return `<button class="dv-row" data-ap="${b.appId}"><span class="dv-ic">${icon('clock', 18)}</span><span class="t">${fmtDate(b.date)} • ${Ap.fmtTime12(b.time)}<small>${esc(a ? a.church : '—')} • <span dir="ltr">${esc(b.phone)}</span></small></span>${icon('left', 16)}</button>`; }).join('')}</div>` : '<p class="dv-empty">لا حجوزات بعد.</p>'}</div>`;
      const tog = (set, k) => set.has(k) ? set.delete(k) : set.add(k);
      $$('[data-pn]', p).forEach(b => b.onclick = () => { pane = b.dataset.pn; draw(); });
      $$('[data-vm]', p).forEach(b => b.onclick = () => { mon = b.dataset.vm; draw(); });
      $$('[data-dy]', p).forEach(b => b.onclick = () => { tog(days, b.dataset.dy); look = b.dataset.dy; draw(); });
      $$('[data-mo]', p).forEach(b => b.onclick = () => { tog(months, b.dataset.mo); draw(); });
      $$('[data-yr]', p).forEach(b => b.onclick = () => { tog(years, +b.dataset.yr); draw(); });
      const rd = () => { win.from = $('#vf1', p).value || win.from; win.to = $('#vf2', p).value || win.to; win.step = +$('#vf3', p).value; draw(); };
      ['#vf1', '#vf2', '#vf3'].forEach(i => $(i, p).onchange = rd);
      $('#lk', p).onchange = e => { look = e.target.value; draw(); };
      $$('[data-ap]', p).forEach(b => b.onclick = () => { sel = b.dataset.ap; go('dev-app'); });
      $('[data-save]', p).onclick = () => { try { X.saveVisits({ days: [...days], months: [...months], years: [...years], window: win }); toast('تم الحفظ وسيظهر للمستخدمين', 'ok'); } catch (er) { toast(er.message, 'bad'); } };
    };
    draw();
  } });

  /* ================= subscriptions hub (all buttons) ================= */
  page('dev-subs', { title: 'الاشتراكات', nav: 'dev-subs', draw(p) {
    const o = X.overview(), c = Pl.getContacts();
    const b = (g, ic, t, s2) => `<button class="dv-act" data-g="${g}"><span class="dv-ic">${icon(ic, 20)}</span><b>${t}</b><small>${s2}</small></button>`;
    p.innerHTML = `<div class="dv-stats">${stat(o.subs, 'اشتراك فعّال', 'gem', 'good')}${stat(o.plans, 'باقة', 'gem')}${stat(o.expiring, 'ينتهي قريباً', 'clock', o.expiring ? 'warn' : '')}</div>
      <div class="dv-grid">${b('dev-plans', 'gem', 'الباقات', `${o.plans} باقة`)}${b('dev-locks', 'grid', 'الكروت', `إظهار وإخفاء وأقفال`)}${b('dev-ai', 'bot', 'رفيقي', `${o.aiUsed} رسالة`)}</div>`;
    $$('[data-g]', p).forEach(x => x.onclick = () => go(x.dataset.g));
  } });

  /* ================= maintenance window ================= */
  page('dev-maint', { title: 'الصيانة', nav: 'dev-maint', draw(p) {
    const ms = X.maintState(), st = X.getSettings(), nm = k => (CARDS.find(c => c.key === k) || { title: k }).title;
    const status = ms.on ? `<div class="dv-head"><span class="dv-ic big red">${icon('gear', 22)}</span><div><h2>الصيانة مُفعَّلة</h2><small>${ms.site ? 'الموقع كله' : ''}${ms.site && ms.cards.length ? ' + ' : ''}${ms.cards.length ? ms.cards.map(nm).join('، ') : ''}</small></div></div>` : `<div class="dv-head"><span class="dv-ic big green">${icon('check', 22)}</span><div><h2>لا توجد صيانة الآن</h2><small>اجعل كارتاً «صيانة» من صفحة الأقفال، أو فعّل صيانة الموقع كله</small></div></div>`;
    const win = ms.win ? `<div class="dv-count ${ms.over ? 'over' : ms.soon ? 'soon' : ''}"><small>${ms.over ? 'المدة المتوقعة' : 'المتبقي من المدة المتوقعة'}</small><b>${ms.over ? 'متأخرة ' + Pl.fmtLeft(-ms.left) : Pl.fmtLeft(ms.left)}</b>${ms.win.remind ? `<small>تنبيه قبل الانتهاء بـ ${ms.win.remind} دقيقة</small>` : ''}</div>
      <div class="dv-chips"><button class="dv-btn ghost sm" data-ex="30">+ 30 دقيقة</button><button class="dv-btn ghost sm" data-ex="60">+ ساعة</button><button class="dv-btn ghost sm" data-ex="360">+ 6 ساعات</button><button class="dv-btn ghost sm" data-ex="1440">+ يوم</button></div>` : '';
    p.innerHTML = `<div class="dv-card">${status}${win}${ms.on ? '<button class="dv-btn red block" data-end>إنهاء الصيانة الآن وفتح كل شيء</button>' : ''}</div>
      <div class="dv-card"><h2>${ms.win ? 'تغيير المدة المتوقعة' : 'المدة المتوقعة'}</h2><p class="dv-hint">تظهر للمستخدمين «متوقع أن تنتهي خلال…». وسأنبهك داخل لوحة المطور قبل الانتهاء بالمدة التي تحددها، ويمكنك التمديد.</p>
        <form id="wf" class="dv-form" novalidate><div class="dv-two">${field({ label: 'المدة', name: 'amount', value: '', ltr: true, mode: 'numeric', ph: '2' })}<div class="fld"><label for="un">الوحدة</label><div class="inp"><select id="un" name="unit"><option value="m">دقيقة</option><option value="h" selected>ساعة</option><option value="d">يوم</option></select></div></div></div>
        ${field({ label: 'نبّهني قبل الانتهاء بـ (دقيقة)', name: 'remind', value: ms.win ? ms.win.remind : 15, ltr: true, mode: 'numeric' })}
        <button class="dv-btn block" type="submit">${ms.win ? 'تحديث المدة' : 'بدء العدّاد'}</button></form></div>
      <div class="dv-card"><h2>كروت تحت الصيانة</h2><p class="dv-hint">الكارت المُفعَّل يظهر للمستخدمين عليه سلاسل وقفل وكلمة «صيانة».</p><div class="dv-group flat">${CARDS.filter(c => c.key !== 'settings').map(c => `<label class="dv-row"><span class="dv-ic">${icon(c.icon, 18)}</span><span class="t">${c.title}</span>${sw(ms.cards.includes(c.key), `data-mc="${c.key}"`)}</label>`).join('')}</div></div>
      <div class="dv-card"><h2>صيانة الموقع كله</h2><p class="dv-hint">أول ما يفتح أي مستخدم الموقع تظهر له شاشة سوداء بالرسالة والعدّاد فقط.</p><form id="sf" class="dv-form" novalidate><label class="dv-row"><span class="t">منع كل المستخدمين مؤقتاً<small>بدلاً من كارت واحد</small></span>${sw(st.site.maint, 'name="sm"')}</label>${field({ label: 'رسالة تظهر لهم', name: 'msg', value: st.site.msg })}<button class="dv-btn ghost block" type="submit">حفظ</button></form></div>`;
    $$('[data-mc]', p).forEach(i => i.onchange = () => { X.setMaint(i.dataset.mc, i.checked); toast(i.checked ? 'وُضع في الصيانة' : 'تم الفتح', 'ok'); });
    $$('[data-ex]', p).forEach(b => b.onclick = () => { X.extendMaint(b.dataset.ex); toast('تم التمديد', 'ok'); go('dev-maint'); });
    const en = $('[data-end]', p); if (en) en.onclick = async () => { if (!await confirmSheet({ title: 'إنهاء الصيانة', text: 'ستُفتح كل الكروت والموقع للمستخدمين الآن.', ok: 'إنهاء' })) return; X.endMaint(); toast('انتهت الصيانة', 'ok'); go('dev-maint'); };
    $('#wf', p).onsubmit = e => { e.preventDefault(); const el = e.target.elements; try { X.setMaintWin({ amount: el.amount.value, unit: el.unit.value, remind: el.remind.value }); toast('تم ضبط المدة', 'ok'); go('dev-maint'); } catch (er) { toast(er.message, 'bad'); } };
    $('#sf', p).onsubmit = e => { e.preventDefault(); const el = e.target.elements; try { X.saveSettings({ aiFree: st.aiFree, siteMaint: el.sm.checked, siteMsg: el.msg.value }); toast('تم الحفظ', 'ok'); go('dev-maint'); } catch (er) { toast(er.message, 'bad'); } };
  } });

  /* ================= update ================= */
  page('dev-update', { title: 'التحديثات', nav: 'dev-update', draw(p) {
    const cur = X.getSettings().update;
    p.innerHTML = `${cur ? `<div class="dv-card"><h2>التحديث الحالي</h2><div class="dv-head"><span class="dv-ic big gold">${icon('download', 22)}</span><div><b>${esc(cur.title)}</b><small>الإصدار ${esc(cur.version)} • ${day(cur.at)}</small></div></div>${cur.notes.map(n => `<p class="dv-hint">• ${esc(n)}</p>`).join('')}<button class="dv-btn red block" data-clr>إيقاف إظهار التحديث</button></div>` : ''}
      <div class="dv-card"><h2>${cur ? 'نشر تحديث جديد' : 'نشر تحديث'}</h2><p class="dv-hint">يظهر للمستخدمين في منتصف الشاشة عند فتح الموقع مرة واحدة، بزر «تحديث».</p>
      <form id="uf" class="dv-form" novalidate>${field({ label: 'رقم الإصدار' + REQ, name: 'version', value: '', ltr: true, ph: '1.1' })}${field({ label: 'عنوان التحديث', name: 'title', value: '', ph: 'ميزات جديدة' })}<div class="fld"><label for="un">ما الجديد؟ (سطر لكل نقطة)</label><div class="inp"><textarea id="un" name="notes" style="min-height:90px" placeholder="شكل جديد للباقات&#10;تحسينات في الحضور"></textarea></div></div><button class="dv-btn block" type="submit">نشر التحديث</button></form></div>`;
    const c = $('[data-clr]', p); if (c) c.onclick = () => { X.clearUpdate(); toast('تم الإيقاف', 'ok'); go('dev-update'); };
    $('#uf', p).onsubmit = e => { e.preventDefault(); const el = e.target.elements; try { X.publishUpdate({ version: el.version.value, title: el.title.value, notes: el.notes.value }); toast('تم نشر التحديث', 'ok'); go('dev-update'); } catch (er) { toast(er.message, 'bad'); } };
  } });

  /* ================= preview (demo account) ================= */
  page('dev-preview', { title: 'معاينة المستخدم', nav: 'dev-preview', draw(p) {
    const plans = Pl.listPlans(); let pick = 'none';
    p.innerHTML = `<div class="dv-card"><h2>حساب وهمي</h2><p class="dv-hint">يفتح الموقع كما يراه المستخدم بحساب وخدمة تجريبية منفصلين تماماً. لا يلمس أي حساب أو خدمة حقيقية، ويُمسح عند كل معاينة جديدة.</p></div>
      <div class="dv-card"><h2>اعرض الحساب الوهمي</h2><div class="dv-group flat" id="pk">${[['none', 'بدون اشتراك', 'ترى الأقفال والإعلان والباقات'], ...plans.map(q2 => [q2.id, 'مشترك في «' + q2.name + '»', q2.all ? 'كل الميزات' : q2.cards.length + ' كروت'])].map(([id, t, s], i) => `<button type="button" class="dv-row opt ${i === 0 ? 'on' : ''}" data-o="${id}"><span class="t">${esc(t)}<small>${esc(s)}</small></span><span class="dv-radio"></span></button>`).join('')}</div>
      <button class="dv-btn block" data-go>${icon('eye', 16)} ابدأ المعاينة</button></div>`;
    $$('[data-o]', p).forEach(b => b.onclick = () => { pick = b.dataset.o; $$('[data-o]', p).forEach(x => x.classList.toggle('on', x === b)); });
    $('[data-go]', p).onclick = () => { try { sessionStorage.setItem('dev_preview', '1'); sessionStorage.setItem('dev_seed', pick); } catch { /* ignore */ } location.hash = 'home'; location.reload(); };
  } });

  /* ================= settings ================= */
  page('dev-settings', { title: 'الإعدادات', nav: 'dev-settings', draw(p, ctx) {
    const st = X.getSettings();
    p.innerHTML = `<div class="dv-card"><h2>حسابي</h2><div class="dv-head"><span class="dv-ic big gold">${icon('shield', 22)}</span><div><b>${esc(ctx.user.name)}</b><small dir="ltr">${esc(ctx.user.phone)}</small></div></div>
        <form id="nf" class="dv-form" novalidate>${field({ label: 'الاسم', name: 'name', value: ctx.user.name })}<button class="dv-btn ghost block" type="submit">حفظ الاسم</button></form></div>
      <div class="dv-card"><h2>أمان الحساب</h2><form id="pf" class="dv-form" novalidate>${field({ label: 'كلمة المرور الحالية', name: 'old', type: 'password', ltr: true })}${field({ label: 'كلمة المرور الجديدة', name: 'nw', type: 'password', ltr: true })}${field({ label: 'تأكيد كلمة المرور الجديدة', name: 'cf', type: 'password', ltr: true })}<button class="dv-btn block" type="submit">تغيير كلمة المرور</button></form><p class="dv-hint">الدخول مؤقتاً برقم المطور فقط. الرقم السري والاسم السري وكلمة الموافقة والجهاز المعتمد تُضاف في النهاية.</p></div>
      <div class="dv-card"><h2>الموقع</h2><form id="sf" class="dv-form" novalidate><label class="dv-row"><span class="t">وضع صيانة الموقع كله<small>يمنع المستخدمين مؤقتاً ويظهر لهم الرسالة</small></span>${sw(st.site.maint, 'name="sm"')}</label>${field({ label: 'رسالة الصيانة', name: 'msg', value: st.site.msg })}<button class="dv-btn block" type="submit">حفظ</button></form></div>
      <div class="dv-group"><button class="dv-row" data-g="dev-update"><span class="dv-ic">${icon('download', 19)}</span><span class="t">التحديثات<small>${st.update ? 'الإصدار ' + esc(st.update.version) : 'لا يوجد تحديث منشور'}</small></span>${icon('left', 16)}</button><button class="dv-row" data-g="dev-contact"><span class="dv-ic">${icon('phone', 19)}</span><span class="t">أرقام التواصل</span>${icon('left', 16)}</button><button class="dv-row" data-g="dev-locks"><span class="dv-ic">${icon('lock', 19)}</span><span class="t">الأقفال والصيانة</span>${icon('left', 16)}</button><button class="dv-row" data-out><span class="dv-ic red">${icon('out', 19)}</span><span class="t">تسجيل الخروج</span></button></div>`;
    $$('[data-g]', p).forEach(b => b.onclick = () => go(b.dataset.g));
    $('[data-out]', p).onclick = () => { Auth.logout(); location.hash = 'login'; };
    $('#nf', p).onsubmit = e => { e.preventDefault(); try { X.renameMe(e.target.elements.name.value); toast('تم الحفظ', 'ok'); go('dev-settings'); } catch (er) { toast(er.message, 'bad'); } };
    $('#pf', p).onsubmit = async e => { e.preventDefault(); const el = e.target.elements; try { await X.changeMyPassword(el.old.value, el.nw.value, el.cf.value); toast('تم تغيير كلمة المرور', 'ok'); e.target.reset(); } catch (er) { toast(er.message, 'bad'); } };
    $('#sf', p).onsubmit = e => { e.preventDefault(); const el = e.target.elements; try { X.saveSettings({ aiFree: st.aiFree, siteMaint: el.sm.checked, siteMsg: el.msg.value }); toast('تم الحفظ', 'ok'); } catch (er) { toast(er.message, 'bad'); } };
  } });
  /* ================= companion (inside subscriptions) ================= */
  page('dev-ai', { title: 'رفيقي', sub: true, backTo: 'dev-subs', nav: 'dev-subs', draw(p) {
    const st = X.getSettings(), us = X.listUsers().filter(u => u.aiUsed).sort((a, b) => b.aiUsed - a.aiUsed).slice(0, 8), o = X.overview();
    p.innerHTML = `<div class="dv-card"><div class="dv-head"><span class="dv-ic big green">${icon('bot', 22)}</span><div><h2>رفيقي (أبونا)</h2><small>${o.aiUsed} رسالة أُرسلت إجمالاً</small></div></div>
        <p class="dv-hint">غير المشتركين يرسلون عدداً محدداً من الرسائل المجانية، وبعدها تظهر لهم ورقة الاشتراك. المشتركون في باقة تشمل «رفيقي» بلا حد.</p>
        <form id="af" class="dv-form" novalidate>${field({ label: 'عدد الرسائل المجانية لكل مستخدم', name: 'ai', value: st.aiFree, ltr: true, mode: 'numeric', hint: '0 = بلا حد' })}<button class="dv-btn block" type="submit">حفظ</button></form></div>
      <div class="dv-card"><h2>أكثر المستخدمين استخداماً</h2>${us.length ? us.map(u => `<div class="dv-line"><span>${esc(u.name)}<small dir="ltr" style="text-align:start">${esc(u.phone)}</small></span><b>${u.aiUsed}</b></div>`).join('') : '<p class="dv-empty">لا استخدام بعد.</p>'}</div>`;
    $('#af', p).onsubmit = e => { e.preventDefault(); try { X.saveSettings({ aiFree: e.target.elements.ai.value, siteMaint: st.site.maint, siteMsg: st.site.msg }); toast('تم الحفظ', 'ok'); } catch (er) { toast(er.message, 'bad'); } };
  } });

  /* ================= more ================= */
  page('dev-more', { title: 'المزيد', nav: 'dev-more', draw(p, ctx) {
    const st = X.getSettings(), th = X.listThemes();
    const row = (g, ic, tone, t, s2) => `<button class="dv-row" data-g="${g}"><span class="dv-ic ${tone}">${icon(ic, 19)}</span><span class="t">${t}<small>${s2}</small></span>${icon('left', 16)}</button>`;
    p.innerHTML = `<div class="dv-group">${row('dev-subs', 'gem', '', 'الاشتراكات', 'الباقات والأقفال ورفيقي والتواصل')}${row('dev-maint', 'gear', '', 'الصيانة', 'مدة متوقعة وتنبيه قبل الانتهاء')}${row('dev-themes', 'palette', '', 'الثيمات', th.filter(x => x.on).length ? th.filter(x => x.on).length + ' ثيم مُفعَّل' : 'زينة الأعياد على الشاشات')}${row('dev-update', 'download', '', 'التحديثات', st.update ? 'الإصدار ' + esc(st.update.version) : 'إعلان تحديث للمستخدمين')}${row('dev-preview', 'eye', '', 'معاينة المستخدم', 'حساب وهمي منفصل')}${row('dev-settings', 'gear', '', 'الإعدادات', 'حسابي، الأمان، صيانة الموقع')}</div>
      <div class="dv-group"><button class="dv-row" data-out><span class="dv-ic red">${icon('out', 19)}</span><span class="t">تسجيل الخروج</span></button></div>`;
    $$('[data-g]', p).forEach(b => b.onclick = () => go(b.dataset.g));
    $('[data-out]', p).onclick = () => { Auth.logout(); location.hash = 'login'; };
  } });

  /* ================= themes ================= */
  page('dev-themes', { title: 'الثيمات', nav: 'dev-themes', draw(p) {
    const th = X.listThemes(); const EM = { christmas: '🎄', easter: '✝️' };
    p.innerHTML = `<button class="dv-btn block" data-bgs style="margin-bottom:12px">${icon('palette', 16)} مكتبة الخلفيات (${X.listBackgrounds().length})</button><button class="dv-btn ghost block" data-idc style="margin-bottom:12px">${icon('scan', 16)} قوالب بطاقة الهوية (${X.listIdTemplates().length})</button><button class="dv-btn ghost block" data-snd style="margin-bottom:12px">${icon('bell', 16)} أصوات الإشعارات وتذكير يوم الخدمة</button><div class="dv-card"><h2>حابب تضيف ثيم؟</h2><p class="dv-hint">اختر المناسبة، ثم أضف أو أزل القطع التي تريدها. الزينة خفيفة ولا تعطل أي زر.</p><div class="dv-tpl">${Object.entries(TEMPLATES).map(([k, t]) => `<button data-add="${k}"><span class="em">${EM[k]}</span><b>${t.name}</b></button>`).join('')}</div></div>
      <div class="dv-sec"><h3>الثيمات المضافة (${th.length})</h3>${th.length ? `<div class="dv-group">${th.map(t => `<div class="dv-row"><span class="dv-theme" style="flex:1;min-width:0"><span class="em">${EM[t.key]}</span><span class="t" style="display:flex;flex-direction:column;font-weight:600">${esc(t.name)}<small style="color:var(--muted);font-weight:400">${t.from || t.to ? (t.from || '…') + ' ← ' + (t.to || '…') : 'بدون تاريخ، يعمل ما دام مُفعَّلاً'}</small></span></span>${sw(t.on, `data-on="${t.id}"`)}<button class="dv-b" data-ed="${t.id}" aria-label="تعديل">${icon('edit', 16)}</button></div>`).join('')}</div>` : '<p class="dv-empty">لم تضف ثيماً بعد.</p>'}</div>`;
    $('[data-bgs]', p).onclick = () => go('dev-bgs');
    $('[data-idc]', p).onclick = () => go('dev-idcards');
    $('[data-snd]', p).onclick = () => go('dev-sounds');
    $$('[data-add]', p).forEach(b => b.onclick = () => { sel = 'new:' + b.dataset.add; go('dev-theme'); });
    $$('[data-on]', p).forEach(i => i.onchange = () => { X.toggleTheme(i.dataset.on); toast(i.checked ? 'تم التفعيل' : 'تم الإيقاف', 'ok'); });
    $$('[data-ed]', p).forEach(b => b.onclick = () => { sel = b.dataset.ed; go('dev-theme'); });
  } });
  /* ================= ID card templates ================= */
  let idEd = null;
  page('dev-idcards', { title: 'قوالب بطاقة الهوية', sub: true, backTo: 'dev-themes', nav: 'dev-themes', draw(p) {
    const L = X.listIdTemplates();
    p.innerHTML = `<p class="dv-hint">المستخدم يشوف القوالب المفعّلة ويختار منها. لو فعّلت قالباً واحداً فقط تبقى بطاقة موحّدة للجميع.</p><button class="dv-btn block" data-new>${icon('plus', 16)} قالب جديد</button>
      <div class="dv-group" style="margin-top:12px">${L.map(t => `<div class="dv-row"><span class="t" style="flex:1;min-width:0"><b>${esc(t.name)}</b></span><button class="dv-btn ghost sm" data-ed="${t.id}">تعديل</button>${sw(t.on !== false, `data-on="${t.id}"`)}</div>`).join('')}</div>`;
    $('[data-new]', p).onclick = () => { idEd = { ...L[0], id: '', name: 'قالب جديد' }; go('dev-idcard'); };
    $$('[data-ed]', p).forEach(b => b.onclick = () => { idEd = JSON.parse(JSON.stringify(L.find(t => t.id === b.dataset.ed))); go('dev-idcard'); });
    $$('[data-on]', p).forEach(i => i.onchange = () => { try { X.toggleIdTemplate(i.dataset.on); toast(i.checked ? 'تم التفعيل' : 'تم الإيقاف', 'ok'); } catch (e) { toast(e.message, 'bad'); i.checked = !i.checked; } });
  } });
  page('dev-idcard', { title: 'تعديل قالب البطاقة', sub: true, backTo: 'dev-idcards', nav: 'dev-themes', draw(p) {
    if (!idEd) return go('dev-idcards');
    const t = idEd, SAMPLE = { name: 'بيشوي عزت فهمي', code: '7934', photo: '' }, svc = { name: 'ثانوي', church: 'كنيسة مارجرجس بشبرا' };
    let selK = 'photo', file = null;
    const COLS = [['c1', 'لون الخلفية 1'], ['c2', 'لون الخلفية 2'], ['panel', 'لون اللوحة'], ['ink', 'لون الكتابة'], ['head', 'كتابة الهيدر'], ['accent', 'لون الإطار']];
    p.innerHTML = `<div class="dv-card"><canvas id="idp" style="width:100%;border-radius:14px;touch-action:none;display:block"></canvas><p class="dv-hint">اسحب أي عنصر على البطاقة لتحريكه. اختار العنصر من تحت لتغيير حجمه.</p>
      <div class="chips" id="els">${ELS.map(([k, n]) => `<button type="button" class="chipb ${k === selK ? 'on' : ''}" data-k="${k}">${n}</button>`).join('')}</div>
      <div class="fld"><label for="sz">حجم العنصر</label><div class="inp"><input id="sz" type="range" min="0.5" max="1.6" step="0.05" value="1"></div></div></div>
      <form class="form dv-form" novalidate><div class="dv-card"><h2>الشكل</h2>${field({ label: 'اسم القالب', name: 'nm', value: t.name })}
        ${COLS.map(([k, n]) => `<div class="fld"><label>${n}</label><div class="chips">${SWATCH.map(c => `<button type="button" class="chipb" data-c="${k}:${c}" style="background:${c};width:30px;height:30px;padding:0;border-radius:50%"></button>`).join('')}<input type="color" data-cp="${k}" value="${t[k]}" style="width:34px;height:34px;border:0;background:none"></div></div>`).join('')}
        <div class="fld"><label>الخط</label><div class="chips">${FONTS.map(([k, n]) => `<button type="button" class="chipb ${t.font === k ? 'on' : ''}" data-f="${k}">${n}</button>`).join('')}</div></div>
        <div class="fld"><label>إطار الصورة</label><div class="chips"><button type="button" class="chipb ${t.frame !== 'circle' ? 'on' : ''}" data-fr="round">مستطيل</button><button type="button" class="chipb ${t.frame === 'circle' ? 'on' : ''}" data-fr="circle">دائرة</button></div></div>
        <div class="fld"><label for="bi">صورة خلفية (اختياري)</label><div class="inp"><input id="bi" type="file" accept="image/*"></div></div>${t.bgImg ? `<label class="dv-row"><span class="t">حذف صورة الخلفية الحالية</span><input type="checkbox" name="bclr"></label>` : ''}
        </div><button class="dv-btn block" type="submit">حفظ القالب</button>${t.id ? `<button class="dv-btn danger block" type="button" data-del style="margin-top:10px">حذف القالب</button>` : ''}</form>`;
    const cv = $('#idp', p); let busy = false, again = false, bgUrl = null;
    const redraw = async () => { if (busy) { again = true; return; } busy = true; try { const tt = { ...t }; if (file) { bgUrl = bgUrl || URL.createObjectURL(file); tt.bgImg = bgUrl; } const o = await drawCard(SAMPLE, svc, 'فصل ثانوي', tt, null); cv.width = o.width; cv.height = o.height; cv.getContext('2d').drawImage(o, 0, 0);
      const g = cv.getContext('2d'), b = boxes(merge(tt))[selK]; g.setLineDash([10, 8]); g.lineWidth = 3; g.strokeStyle = '#ff3b6b'; g.strokeRect(b.x - b.w / 2 - 6, b.y - b.h / 2 - 6, b.w + 12, b.h + 12); } catch {} busy = false; if (again) { again = false; redraw(); } };
    const sync = () => { $('#sz', p).value = merge(t).els[selK].s; };
    $$('#els [data-k]', p).forEach(b => b.onclick = () => { selK = b.dataset.k; $$('#els [data-k]', p).forEach(x => x.classList.toggle('on', x === b)); sync(); redraw(); });
    $('#sz', p).oninput = e => { t.els = merge(t).els; t.els[selK].s = +e.target.value; redraw(); };
    // drag: pick the nearest element under the pointer, then move it
    let drag = null; const pt = e => { const r = cv.getBoundingClientRect(); return { x: (e.clientX - r.left) / r.width * W, y: (e.clientY - r.top) / r.height * H }; };
    cv.onpointerdown = e => { const q = pt(e), bx = boxes(merge(t)); let hit = null; for (const [k] of ELS) { const b = bx[k]; if (Math.abs(q.x - b.x) <= b.w / 2 && Math.abs(q.y - b.y) <= b.h / 2) { if (!hit || (b.w * b.h) < (bx[hit].w * bx[hit].h)) hit = k; } } if (!hit) return; selK = hit; $$('#els [data-k]', p).forEach(x => x.classList.toggle('on', x.dataset.k === hit)); sync(); t.els = merge(t).els; drag = { dx: bx[hit].x - q.x, dy: bx[hit].y - q.y }; cv.setPointerCapture(e.pointerId); redraw(); };
    cv.onpointermove = e => { if (!drag) return; const q = pt(e); t.els[selK].x = Math.max(.04, Math.min(.96, (q.x + drag.dx) / W)); t.els[selK].y = Math.max(.04, Math.min(.96, (q.y + drag.dy) / H)); redraw(); };
    cv.onpointerup = cv.onpointercancel = () => { drag = null; };
    $$('[data-c]', p).forEach(b => b.onclick = () => { const [k, c] = b.dataset.c.split(':'); t[k] = c; const i = $(`[data-cp="${k}"]`, p); i.value = c; redraw(); });
    $$('[data-cp]', p).forEach(i => i.oninput = () => { t[i.dataset.cp] = i.value; redraw(); });
    $$('[data-f]', p).forEach(b => b.onclick = () => { t.font = b.dataset.f; $$('[data-f]', p).forEach(x => x.classList.toggle('on', x === b)); redraw(); });
    $$('[data-fr]', p).forEach(b => b.onclick = () => { t.frame = b.dataset.fr; $$('[data-fr]', p).forEach(x => x.classList.toggle('on', x === b)); redraw(); });
    $('#bi', p).onchange = e => { file = e.target.files[0] || null; bgUrl = null; redraw(); };
    const f = $('form', p).elements; f.nm.oninput = () => { t.name = f.nm.value; };
    if ($('[data-del]', p)) $('[data-del]', p).onclick = () => { confirmSheet({ title: 'حذف القالب', text: 'هيتحذف القالب نهائياً. البطاقات اللي اتطبعت قبل كده ما بتتأثرش.', ok: 'حذف', danger: true }).then(ok => { if (!ok) return; try { X.deleteIdTemplate(t.id); toast('تم الحذف', 'ok'); idEd = null; go('dev-idcards'); } catch (e) { toast(e.message, 'bad'); } }); };
    $('form', p).onsubmit = async e => { e.preventDefault(); if (f.bclr && f.bclr.checked) t.bgImg = ''; try { t.name = f.nm.value; await X.saveIdTemplate(t, file); toast('تم حفظ القالب', 'ok'); idEd = null; go('dev-idcards'); } catch (er) { toast(er.message || 'تعذر الحفظ', 'bad'); } };
    redraw();
  } });

  /* ================= sounds + reminder ================= */
  page('dev-sounds', { title: 'أصوات الإشعارات', sub: true, backTo: 'dev-themes', nav: 'dev-themes', draw(p) {
    const S = Pl.getSounds(), M = S.message, R = S.reminder;
    const toneSel = (name, cur) => `<div class="fld"><label>النغمة</label><div class="chips">${TONES.map(([k, t]) => `<button type="button" class="chipb ${cur === k ? 'on' : ''}" data-t="${name}:${k}">${t}</button>`).join('')}</div></div>`;
    p.innerHTML = `<form class="form dv-form" novalidate>
      <div class="dv-card"><h2>${icon('msg', 16)} صوت الرسالة الجديدة</h2><p class="dv-hint">يُسمع عند وصول رسالة أو إعلان جديد للمستخدم. اضغط على أي نغمة لتسمعها.</p>${toneSel('m', M.tone)}
        <div class="fld"><label for="mf">أو ارفع صوتك (MP3 / WAV حتى 1 ميجا)</label><div class="inp"><input id="mf" type="file" accept="audio/*"></div></div>${M.url ? `<label class="dv-row"><span class="t">حذف الصوت المرفوع الحالي</span>${sw(false, 'name="mclr"')}</label>` : ''}</div>
      <div class="dv-card"><h2>${icon('clock', 16)} تذكير يوم الخدمة</h2><p class="dv-hint">يظهر للخدام صباح أيام خدمتهم لو لم يُسجَّل حضور بعد. يعمل والتطبيق مفتوح، والإشعار الخارجي يظهر لمن فعّل الإشعارات.</p>
        <label class="dv-row"><span class="t">تفعيل التذكير</span>${sw(R.on, 'name="ron"')}</label>
        ${field({ label: 'نص التذكير', name: 'rtext', value: R.text })}
        <div class="fld"><label for="rt">وقت التذكير</label><div class="inp"><input id="rt" type="time" name="rtime" value="${R.time}"></div></div>
        ${toneSel('r', R.tone)}
        <div class="fld"><label for="rf">أو ارفع صوتك (MP3 / WAV حتى 1 ميجا)</label><div class="inp"><input id="rf" type="file" accept="audio/*"></div></div>${R.url ? `<label class="dv-row"><span class="t">حذف الصوت المرفوع الحالي</span>${sw(false, 'name="rclr"')}</label>` : ''}
        <button type="button" class="dv-btn ghost block" data-try>${icon('eye', 16)} جرّب التذكير الآن</button></div>
      <button class="dv-btn block" type="submit">حفظ</button></form>`;
    const st = { m: M.tone, r: R.tone }; const f = $('form', p).elements;
    $$('[data-t]', p).forEach(b => b.onclick = () => { const [k, v] = b.dataset.t.split(':'); st[k] = v; $$(`[data-t^="${k}:"]`, p).forEach(x => x.classList.toggle('on', x === b)); playTone(v); });
    $('[data-try]', p).onclick = () => { playSnd({ tone: st.r, url: f.rf.files[0] ? URL.createObjectURL(f.rf.files[0]) : '' }); toast(f.rtext.value, 'warn'); };
    $('form', p).onsubmit = async e => { e.preventDefault(); try { await X.saveSounds({ message: { tone: st.m, clearUrl: f.mclr && f.mclr.checked }, reminder: { on: f.ron.checked, tone: st.r, time: f.rtime.value, text: f.rtext.value, clearUrl: f.rclr && f.rclr.checked }, msgFile: f.mf.files[0], remFile: f.rf.files[0] }); toast('تم حفظ الأصوات والتذكير', 'ok'); go('dev-sounds'); } catch (er) { toast(er.message, 'bad'); } };
  } });

  /* ================= background library ================= */
  page('dev-bgs', { title: 'مكتبة الخلفيات', sub: true, backTo: 'dev-themes', nav: 'dev-themes', draw(p) {
    const L = X.listBackgrounds();
    p.innerHTML = `<button class="dv-btn block" data-new>${icon('plus', 16)} إضافة خلفية</button>
      <div class="dv-sec"><h3>الخلفيات (${L.length})</h3>${L.length ? `<div class="dv-group">${L.map(b => `<div class="dv-row"><span class="bgs-sw" style="width:46px;height:46px;flex:none;border-radius:10px;background:${swatchCss(b)};background-size:cover"></span><span class="t" style="flex:1;min-width:0;display:flex;flex-direction:column;font-weight:600">${esc(b.name)}<small style="color:var(--muted);font-weight:400">${esc((CATS.find(c => c[0] === b.cat) || [0, ''])[1])}${b.anim !== 'none' ? ' • ' + esc((ANIMS.find(a => a[0] === b.anim) || [0, ''])[1]) : ''}</small></span>${sw(b.on, `data-on="${b.id}"`)}<button class="dv-b" data-ed="${b.id}" aria-label="تعديل">${icon('edit', 16)}</button></div>`).join('')}</div>` : '<p class="dv-empty">لم تضف خلفيات بعد. ما تضيفه هنا يظهر للمستخدمين في «مكتبة الخلفيات».</p>'}</div>`;
    $('[data-new]', p).onclick = () => { sel = 'new'; go('dev-bg'); };
    $$('[data-on]', p).forEach(i => i.onchange = () => { X.toggleBackground(i.dataset.on); toast(i.checked ? 'ظهرت للمستخدمين' : 'اختفت من المكتبة', 'ok'); });
    $$('[data-ed]', p).forEach(b => b.onclick = () => { sel = b.dataset.ed; go('dev-bg'); });
  } });
  page('dev-bg', { title: 'خلفية', sub: true, backTo: 'dev-bgs', nav: 'dev-themes', draw(p) {
    const isNew = sel === 'new'; const t = isNew ? null : X.listBackgrounds().find(x => x.id === sel); if (!isNew && !t) return go('dev-bgs');
    const st = { kind: t ? t.kind : 'gradient', anim: t ? t.anim : 'none', cat: t ? t.cat : 'colors', file: null, src: t ? t.src : '', items: t && t.items ? JSON.parse(JSON.stringify(t.items)) : [], selItem: '' };
    const BGSW = ['#0f2347', '#1d4f9e', '#0b6e4f', '#7a1f3d', '#4a2c82', '#b45309', '#111827', '#e11d48', '#0ea5e9', '#16a34a', '#f59e0b', '#ec4899', '#ffffff', '#f6efd9', '#d9b45f', '#64748b'];
    const EMO = ['🎅', '🎄', '⛄', '⭐', '✝️', '🕊️', '🐣', '🌹', '❤️', '🔔', '🌙', '☁️'];
    p.innerHTML = `<form class="form dv-form" novalidate>
      <div class="bgs-phone" id="pv" style="margin:0 auto 10px"><div class="bgs-mock"><div class="bgs-bar"><i></i><b></b></div><div class="bgs-card"></div><div class="bgs-card short"></div></div><span class="bgs-hint">معاينة تفاعلية: حرّك صباعك</span></div>
      ${field({ label: 'اسم الخلفية' + REQ, name: 'name', value: t ? t.name : '' })}
      <div class="fld"><label>التصنيف</label><div class="chips">${CATS.filter(c => c[0] !== 'all').map(([k, n]) => `<button type="button" class="chipb ${st.cat === k ? 'on' : ''}" data-cat="${k}">${n}</button>`).join('')}</div></div>
      <div class="fld"><label>النوع</label><div class="chips">${[['solid', 'لون واحد'], ['gradient', 'تدرّج'], ['image', 'صورة']].map(([k, n]) => `<button type="button" class="chipb ${st.kind === k ? 'on' : ''}" data-kind="${k}">${n}</button>`).join('')}</div></div>
      <div class="dv-two" data-colors><div class="fld"><label for="c1">اللون الأول</label><div class="inp"><input id="c1" type="color" name="c1" value="${t ? t.c1 : '#1b3f7a'}"></div></div><div class="fld" data-c2><label for="c2">اللون الثاني</label><div class="inp"><input id="c2" type="color" name="c2" value="${t ? t.c2 : '#7a1b4a'}"></div></div></div>
      <div class="fld"><label>ألوان جاهزة (اضغط لتطبيقها على اللون الأول، واضغط مطوّلاً للتاني)</label><div class="chips" data-sw>${BGSW.map(c => `<button type="button" class="chipb" data-sw1="${c}" style="background:${c};width:30px;height:30px;padding:0;border-radius:50%"></button>`).join('')}</div></div>
      <div class="dv-card"><h2>عناصر فوق الخلفية</h2><p class="dv-hint">أضف إيموجي أو صورة PNG شفافة (زي بابا نويل)، وبعدين اسحبها في المعاينة فوق لمكانها. الحجم من المزلاج.</p>
        <div class="chips">${EMO.map(e => `<button type="button" class="chipb" data-em="${e}">${e}</button>`).join('')}</div>
        <div class="fld"><label for="itf">أو صورة عنصر (PNG / WebP حتى 2 ميجا)</label><div class="inp"><input id="itf" type="file" accept="image/png,image/jpeg,image/webp"></div></div>
        <div data-isel hidden><div class="fld"><label for="isz">حجم العنصر المحدد</label><div class="inp"><input id="isz" type="range" min="0.05" max="0.8" step="0.01" value="0.2"></div></div><button type="button" class="dv-btn red block" data-idel>حذف العنصر المحدد</button></div></div>
      <div class="fld" data-img hidden><label for="bf">الصورة (PNG / JPG / WebP حتى 4 ميجا)</label><div class="inp"><input id="bf" type="file" accept="image/png,image/jpeg,image/webp"></div></div>
      <div class="fld"><label>الحركة</label><div class="chips">${ANIMS.map(([k, n]) => `<button type="button" class="chipb ${st.anim === k ? 'on' : ''}" data-an="${k}">${n}</button>`).join('')}</div></div>
      <label class="dv-row"><span class="t">إظهارها للمستخدمين</span>${sw(!t || t.on, 'name="on"')}</label>
      <div class="dv-prog" data-pg hidden></div>
      <button class="dv-btn block" type="submit">حفظ الخلفية</button>${t ? '<button type="button" class="dv-btn red block" data-del>حذف الخلفية</button>' : ''}</form>`;
    const f = $('form', p).elements; let fx = null;
    const rec = () => ({ kind: st.kind, c1: f.c1.value, c2: st.kind === 'gradient' ? f.c2.value : f.c1.value, angle: t ? t.angle : 160, anim: st.anim, src: st.src });
    let paint = () => { const b = rec(), pv = $('#pv', p); pv.style.background = cssFor(b).replace(' fixed', ''); pv.style.backgroundSize = 'cover'; if (fx) fx.destroy(); fx = mountFx(pv, b, { interactive: true, max: 70, fps: 40 }); $('[data-c2]', p).hidden = st.kind !== 'gradient'; $('[data-colors]', p).hidden = st.kind === 'image'; $('[data-img]', p).hidden = st.kind !== 'image'; };
    $$('[data-cat]', p).forEach(b => b.onclick = () => { st.cat = b.dataset.cat; $$('[data-cat]', p).forEach(x => x.classList.toggle('on', x === b)); });
    $$('[data-kind]', p).forEach(b => b.onclick = () => { st.kind = b.dataset.kind; $$('[data-kind]', p).forEach(x => x.classList.toggle('on', x === b)); paint(); });
    $$('[data-an]', p).forEach(b => b.onclick = () => { st.anim = b.dataset.an; $$('[data-an]', p).forEach(x => x.classList.toggle('on', x === b)); paint(); });
    f.c1.oninput = f.c2.oninput = paint;
    f.bf.onchange = () => { const fl = f.bf.files[0]; if (!fl) return; st.file = fl; st.src = URL.createObjectURL(fl); paint(); };
    const drawItems = () => { const pv = $('#pv', p); mountItems(pv, st.items.map(i => i.file ? { ...i, src: i.prev } : i), { editable: true }); $$('.bgi', pv).forEach(el => { el.style.outline = el.dataset.id === st.selItem ? '2px dashed #ff3b6b' : 'none'; }); const sel = st.items.find(i => i.id === st.selItem); $('[data-isel]', p).hidden = !sel; if (sel) $('#isz', p).value = sel.size; };
    const paint0 = paint; paint = () => { paint0(); drawItems(); };
    $$('[data-sw1]', p).forEach(b => { b.onclick = () => { f.c1.value = b.dataset.sw1; paint(); }; let tm; b.onpointerdown = () => { tm = setTimeout(() => { f.c2.value = b.dataset.sw1; tm = 0; paint(); toast('اتطبق على اللون التاني', 'ok'); }, 650); }; b.onpointerup = b.onpointerleave = () => clearTimeout(tm); });
    const addItem = o => { if (st.items.length >= 12) return toast('الحد الأقصى 12 عنصر', 'bad'); const it = { id: Math.random().toString(36).slice(2, 10), x: .5, y: .5, size: o.kind === 'image' ? .3 : .18, ...o }; st.items.push(it); st.selItem = it.id; drawItems(); };
    $$('[data-em]', p).forEach(b => b.onclick = () => addItem({ kind: 'emoji', src: b.dataset.em }));
    $('#itf', p).onchange = e => { const fl = e.target.files[0]; if (!fl) return; addItem({ kind: 'image', src: '', file: fl, prev: URL.createObjectURL(fl) }); e.target.value = ''; };
    $('#isz', p).oninput = e => { const it = st.items.find(i => i.id === st.selItem); if (it) { it.size = +e.target.value; drawItems(); } };
    $('[data-idel]', p).onclick = () => { st.items = st.items.filter(i => i.id !== st.selItem); st.selItem = ''; drawItems(); };
    { const pv = $('#pv', p); let dr = null;
      pv.addEventListener('pointerdown', e => { const el = e.target.closest('.bgi'); if (!el) return; st.selItem = el.dataset.id; const it = st.items.find(i => i.id === st.selItem); const r = pv.getBoundingClientRect(); dr = { it, dx: it.x - (e.clientX - r.left) / r.width, dy: it.y - (e.clientY - r.top) / r.height }; pv.setPointerCapture(e.pointerId); drawItems(); });
      pv.addEventListener('pointermove', e => { if (!dr) return; const r = pv.getBoundingClientRect(); dr.it.x = Math.max(0, Math.min(1, (e.clientX - r.left) / r.width + dr.dx)); dr.it.y = Math.max(0, Math.min(1, (e.clientY - r.top) / r.height + dr.dy)); const el = pv.querySelector(`.bgi[data-id="${dr.it.id}"]`); if (el) { el.style.left = dr.it.x * 100 + '%'; el.style.top = dr.it.y * 100 + '%'; } });
      pv.addEventListener('pointerup', () => { dr = null; }); pv.addEventListener('pointercancel', () => { dr = null; }); }
    paint();
    $('form', p).onsubmit = async e => { e.preventDefault(); const pg = $('[data-pg]', p); try { await X.saveBackground({ items: st.items, id: t && t.id, name: f.name.value, cat: st.cat, kind: st.kind, c1: f.c1.value, c2: f.c2.value, angle: t ? t.angle : 160, anim: st.anim, file: st.file, on: f.on.checked }, n => { pg.hidden = false; pg.textContent = 'جاري الرفع ' + Math.round(n * 100) + '%'; }); toast('تم الحفظ، ظهرت في مكتبة المستخدمين', 'ok'); go('dev-bgs'); } catch (er) { toast(er.message, 'bad'); } };
    const d = $('[data-del]', p); if (d) d.onclick = async () => { if (!await confirmSheet({ title: 'حذف الخلفية', text: 'ستختفي من المكتبة، ومن استخدمها ترجع له الخلفية الافتراضية.', ok: 'حذف', danger: true })) return; X.deleteBackground(t.id); go('dev-bgs'); };
  } });
  page('dev-theme', { title: 'ثيم', sub: true, backTo: 'dev-themes', nav: 'dev-themes', draw(p) {
    const isNew = String(sel).startsWith('new:'); const t = isNew ? null : X.listThemes().find(x => x.id === sel); if (!isNew && !t) return go('dev-themes');
    const key = isNew ? sel.slice(4) : t.key, tpl = TEMPLATES[key]; const pcs = { ...defaultPieces(key), ...(t ? t.pieces : {}) };
    p.innerHTML = `<form class="form dv-form" novalidate>
      ${field({ label: 'اسم الثيم' + REQ, name: 'name', value: t ? t.name : tpl.name })}
      <div class="fld"><label>القطع الظاهرة على الشاشات</label><div class="chips">${Object.entries(tpl.pieces).map(([k, n]) => `<button type="button" class="chipb ${pcs[k] ? 'on' : ''}" data-pc="${k}">${n}</button>`).join('')}</div></div>
      ${field({ label: 'عبارة التهنئة', name: 'greeting', value: t ? t.greeting : tpl.greeting })}
      <div class="dv-two"><div class="fld"><label for="tf">يبدأ في</label><div class="inp"><input id="tf" type="date" name="from" value="${t ? t.from : ''}"></div></div><div class="fld"><label for="tt">ينتهي في</label><div class="inp"><input id="tt" type="date" name="to" value="${t ? t.to : ''}"></div></div></div>
      <p class="dv-hint">التاريخ اختياري: لو تركته فارغاً يعمل الثيم ما دام مُفعَّلاً.</p>
      <label class="dv-row"><span class="t">تفعيل الثيم</span>${sw(!t || t.on, 'name="on"')}</label>
      <button type="button" class="dv-btn ghost block" data-pv>${icon('eye', 16)} معاينة على الشاشة</button>
      <button class="dv-btn block" type="submit">حفظ الثيم</button>${t ? '<button type="button" class="dv-btn red block" data-del>حذف الثيم</button>' : ''}</form>`;
    $$('[data-pc]', p).forEach(b => b.onclick = () => { pcs[b.dataset.pc] = !pcs[b.dataset.pc]; b.classList.toggle('on', pcs[b.dataset.pc]); });
    const cur = () => { const el = $('form', p).elements; return { key, pieces: { ...pcs }, greeting: el.greeting.value }; };
    $('[data-pv]', p).onclick = () => { previewTheme(cur()); toast('معاينة لمدة قصيرة', 'ok'); };
    $('form', p).onsubmit = e => { e.preventDefault(); const el = e.target.elements; try { X.saveTheme({ id: t && t.id, key, name: el.name.value, on: el.on.checked, pieces: { ...pcs }, greeting: el.greeting.value, from: el.from.value, to: el.to.value }); toast('تم حفظ الثيم', 'ok'); go('dev-themes'); } catch (er) { toast(er.message, 'bad'); } };
    const d = $('[data-del]', p); if (d) d.onclick = async () => { if (!await confirmSheet({ title: 'حذف الثيم', text: 'سيُحذف الثيم ويختفي من شاشات المستخدمين.', ok: 'حذف', danger: true })) return; X.deleteTheme(t.id); go('dev-themes'); };
  } });
}
