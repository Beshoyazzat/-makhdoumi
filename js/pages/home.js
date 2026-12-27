// Dashboard: greeting, verse, servant attendance, stats, quick cards (4 display modes, owner edit mode).
import { $, $$, esc, initial } from '../core/util.js';
import { icon } from '../core/icons.js';
import { toast, sheet, closeSheet, guard, field } from '../core/ui.js';
import * as Auth from '../data/auth.js';
import * as Svc from '../data/services.js';
import { CARDS, BUILT, visibleCards } from '../core/cards.js';
import * as I from '../data/insights.js';
import * as Cm from '../data/comms.js';
import * as Pl from '../data/platform.js';
import { paywall } from '../core/paywall.js';
import { showAd } from '../core/adview.js';
import { localPref } from '../data/db.js';
import { installAvailable, runInstall, dismissInstall, refresh } from '../app.js';

const MODES = [['grid', 'شبكة', 'grid'], ['compact', 'مضغوط', 'sliders'], ['large', 'كبير', 'image'], ['long', 'طويل', 'list']];
const VERSE = { text: '«إِذًا يَا إِخْوَتِي الْأَحِبَّاءُ، كُونُوا رَاسِخِينَ، غَيْرَ مُتَزَعْزِعِينَ، مُكْثِرِينَ فِي عَمَلِ الرَّبِّ كُلَّ حِينٍ، عَالِمِينَ أَنَّ تَعَبَكُمْ لَيْسَ بَاطِلًا فِي الرَّبِّ»', ref: '1 كورنثوس 15: 58' };

const cp = prefs => ({ pins: [], names: {}, hidden: [], ...(prefs.cardPrefs || {}) });
const greet = () => { const h = new Date().getHours(); return h < 12 ? 'صباح الخير' : h < 18 ? 'نهارك سعيد' : 'مساء الخير'; };

const CHAINS = `<svg class="mchain" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"><g fill="none" stroke-linecap="round" vector-effect="non-scaling-stroke"><path d="M-4 -4L104 104M104 -4L-4 104" stroke="#2b2f3d" stroke-width="9" vector-effect="non-scaling-stroke"/><path d="M-4 -4L104 104M104 -4L-4 104" stroke="#aeb4c4" stroke-width="5" stroke-dasharray="7 5" vector-effect="non-scaling-stroke"/></g></svg><span class="mchain" style="display:grid;place-items:center"><span style="width:36px;height:36px;border-radius:50%;background:#2b2f3d;color:#ffd98a;display:grid;place-items:center;box-shadow:0 0 0 3px #aeb4c4">${icon('lock', 18)}</span></span>`;
const maintSheet = k => { const s = sheet(`<div class="col" style="align-items:center;text-align:center;gap:10px"><span class="qic" style="background:var(--g-gray)">${icon('gear', 28)}</span><h3 style="margin:0">${esc(k.title)} تحت الصيانة</h3><p class="sub">نعمل على تحسين هذه الميزة الآن. ستعود قريباً بإذن الله.</p>${Pl.maintLine() ? `<span class="freebar">${icon('clock', 14)} ${Pl.maintLine()}</span>` : ''}<button class="btn block" data-ok>حسناً</button></div>`); s.el.querySelector('[data-ok]').onclick = closeSheet; };

export function register(reg, go) {
  reg('home', {
    access: 'service', title: 'الرئيسية',
    mount(v, ctx) {
      let editing = false;
      let hold = false;
      const savePr = (patch) => { const pr = cp(Auth.validate().user.prefs); Auth.setPrefs({ cardPrefs: { ...pr, ...patch } }); draw(); };
      const draw = () => {
        const { user, service, role } = ctx;
        const prefs = Auth.validate().user.prefs;
        const mode = prefs.mode || 'grid';
        const sa = Svc.servantAttToday(service.id), pr = cp(prefs);
        const base = visibleCards(service, role).filter(x => editing || !x.off).map(x => ({ ...x, title: pr.names[x.key] || x.title, renamed: !!pr.names[x.key], pinned: pr.pins.includes(x.key) }));
        const hiddenMine = base.filter(x => pr.hidden.includes(x.key));
        const cards = [...base.filter(x => !pr.hidden.includes(x.key) && x.pinned), ...base.filter(x => !pr.hidden.includes(x.key) && !x.pinned)];
        const verse = prefs.verse === null ? null : (prefs.verse || VERSE);
        const isOwner = role === 'owner';
        let unread = 0; try { unread = Pl.unreadTotal(service.id); } catch { /* none */ }
        const badge = { messages: Cm.unreadCount(service.id) }; try { if (Svc.can(service.id, 'viewMembers')) { badge.followup = I.followupCount(service.id, +localPref.get('fu_days_' + service.id, '14')); badge.birthdays = I.birthdays(service.id).filter(b => b.days === 0).length; } } catch { /* no badge */ }
        v.innerHTML = `<div class="col" style="gap:14px">
          ${installAvailable() ? `<div class="banner">${icon('download', 22)}<div class="grow"><b>ثبّت التطبيق</b><br><small style="color:var(--muted)">افتحه من شاشتك الرئيسية مثل أي تطبيق</small></div><button class="btn sm" data-inst>تثبيت</button><button class="ibtn" data-instx aria-label="إخفاء">${icon('x', 16)}</button></div>` : ''}
          <div class="card hero"><span class="avatar">${user.photo ? `<img src="${user.photo}" alt="">` : initial(user.name)}</span>
            <div class="who"><small style="color:var(--muted)">${greet()}</small><b>${esc(user.name)}</b><small style="color:var(--muted)">${esc(service.name)} • ${Svc.ROLES[role]}</small></div></div>
          ${unread ? `<button class="devnote" data-dn>${icon('bell', 20)}<span class="grow"><b>لديك ${unread} ${unread > 1 ? 'رسائل جديدة' : 'رسالة جديدة'}</b><small>من مخدومي — اضغط للقراءة</small></span>${icon('left', 16)}</button>` : ''}
          ${verse ? `<div class="card verse" data-verse tabindex="0"><div>${esc(verse.text)}</div>${verse.ref ? `<small style="color:var(--muted)">${esc(verse.ref)}</small>` : ''}</div>` : `<button class="link" data-addverse style="align-self:flex-start">${icon('plus', 14)} أضف آية مفضلة</button>`}
          <div class="strip ${sa.mine ? 'done' : ''}"><span class="round">${icon(sa.mine ? 'check' : 'usercheck', 22)}</span>
            <div class="grow"><b>حضور الخدام اليوم</b><br><small style="color:var(--muted)">${sa.mine ? 'تم تسجيل حضورك' : 'سجّل حضورك الآن'}</small></div>
            <span class="cnt">${sa.present}/${sa.total}</span>
            ${sa.mine ? '' : `<button class="btn green sm" data-att>تسجيل</button>`}</div>
          <div class="row"><h3 class="grow">الوصول السريع</h3>
            <button class="ibtn" data-modes aria-label="شكل العرض">${icon('grid', 18)}</button>
            ${hiddenMine.length ? `<button class="ibtn" data-hidden aria-label="الكروت المخفية">${icon('eyeoff', 18)}</button>` : ''}
            ${isOwner ? `<button class="ibtn" data-edit aria-label="تخصيص الكروت">${icon(editing ? 'check' : 'sliders', 18)}</button>` : ''}</div>
          ${editing ? '' : `<small class="sub" style="margin-top:-6px">اضغط مطولاً على أي كارت لتثبيته أو تعديل اسمه أو إخفائه</small>`}
          ${editing ? `<div class="edit-bar">${icon('info', 18)}<small>تخصيص الخدمة كلها: ↑ ↓ للترتيب، والعين للإخفاء عن الجميع</small></div>` : ''}
          <div class="qgrid m-${mode}">${cards.map((k, i) => card(k, i, cards.length, badge)).join('')}</div></div>`;
        bind();
      };
      const card = (k, i, n, badge) => {
        const built = BUILT.has(k.key);
        const inner = `<span class="qic" style="background:var(--g-${k.grad})">${icon(k.icon, 26)}</span><span style="font-weight:700">${k.title}</span>`;
        if (editing) return `<div class="qcard editing ${k.off ? 'off' : ''}">${inner}<div class="qctl"><button data-mv="${k.key}:-1" ${i === 0 ? 'disabled' : ''} aria-label="أعلى">${icon('up', 14)}</button><button data-mv="${k.key}:1" ${i === n - 1 ? 'disabled' : ''} aria-label="أسفل">${icon('down', 14)}</button><button data-hide="${k.key}" aria-label="${k.off ? 'إظهار' : 'إخفاء'}">${icon(k.off ? 'eyeoff' : 'eye', 14)}</button></div></div>`;
        return `<button class="qcard ${k.pinned ? 'pinned' : ''} ${k.locked ? 'locked' : ''} ${k.maint ? 'maint' : ''}" data-card="${k.key}">${k.maint ? `<span class="mrib"><b>${icon('gear', 11)} صيانة</b></span>${CHAINS}` : k.locked ? `<span class="lockt">${icon('gem', 11)} اشتراك</span>` : ''}${k.pinned ? `<span class="pin">${icon('pin', 12)}</span>` : ''}${built ? '' : `<span class="tag">${k.soon ? 'قريباً' : 'مرحلة ' + k.stage}</span>`}${badge[k.key] ? `<span class="cnt">${badge[k.key]}</span>` : ''}${inner}</button>`;
      };
      const saveQuick = (order, hidden) => { try { Svc.updateQuick(ctx.service.id, { order, hidden }); ctx.service = Svc.currentService(); } catch (e) { toast(e.message, 'bad'); } };
      const bind = () => {
        const q = s => $(s, v);
        if (q('[data-dn]')) q('[data-dn]').onclick = () => go('inbox');
        if (q('[data-inst]')) q('[data-inst]').onclick = runInstall;
        if (q('[data-instx]')) q('[data-instx]').onclick = dismissInstall;
        if (q('[data-att]')) q('[data-att]').onclick = e => guard(e.currentTarget, () => { Svc.markMyAttendance(ctx.service.id); toast('تم تسجيل حضورك', 'ok'); draw(); });
        q('[data-modes]').onclick = () => {
          const cur = Auth.validate().user.prefs.mode || 'grid';
          const s = sheet(`<h3>شكل عرض الكروت</h3><div class="list">${MODES.map(([k, t, ic]) => `<button class="item" data-m="${k}"><span class="ico violet">${icon(ic, 20)}</span><span class="t">${t}</span>${cur === k ? `<span class="tag-pill green">الحالي</span>` : ''}</button>`).join('')}</div>`);
          s.el.querySelectorAll('[data-m]').forEach(b => b.onclick = () => { Auth.setPrefs({ mode: b.dataset.m }); closeSheet(); draw(); });
        };
        if (q('[data-edit]')) q('[data-edit]').onclick = () => { editing = !editing; draw(); };
        const press = (el, fn) => {
          let t = null; const cancel = () => { clearTimeout(t); t = null; };
          el.addEventListener('pointerdown', () => { cancel(); t = setTimeout(() => { hold = true; if (navigator.vibrate) navigator.vibrate(15); fn(); }, 480); });
          ['pointerup', 'pointerleave', 'pointercancel', 'pointermove'].forEach(ev => el.addEventListener(ev, cancel));
          el.addEventListener('contextmenu', e => { e.preventDefault(); });
        };
        const cardMenu = key => {
          const k = CARDS.find(x => x.key === key), pr = cp(Auth.validate().user.prefs), pinned = pr.pins.includes(key);
          const s = sheet(`<h3>${esc(pr.names[key] || k.title)}</h3><div class="list">
            <button class="item" data-a="pin"><span class="ico violet">${icon('pin', 20)}</span><span class="t">${pinned ? 'إلغاء التثبيت' : 'تثبيت في الأعلى'}</span></button>
            <button class="item" data-a="rename"><span class="ico orange">${icon('edit', 20)}</span><span class="t">تعديل الاسم</span></button>
            ${pr.names[key] ? `<button class="item" data-a="reset"><span class="ico gray">${icon('swap', 20)}</span><span class="t">إرجاع الاسم الأصلي</span></button>` : ''}
            <button class="item" data-a="hide"><span class="ico red">${icon('eyeoff', 20)}</span><span class="t">إخفاء الكارت</span></button></div>`);
          $$('[data-a]', s.el).forEach(b => b.onclick = () => {
            const a = b.dataset.a; closeSheet();
            if (a === 'pin') savePr({ pins: pinned ? pr.pins.filter(x => x !== key) : [...pr.pins, key] });
            else if (a === 'hide') { savePr({ hidden: [...pr.hidden, key] }); toast('تم الإخفاء. تقدر ترجعه من زر العين', 'ok'); }
            else if (a === 'reset') { const n = { ...pr.names }; delete n[key]; savePr({ names: n }); }
            else { const r = sheet(`<h3>تعديل اسم الكارت</h3><form class="form" novalidate>${field({ label: 'الاسم الجديد', name: 'nm', value: pr.names[key] || k.title, ic: 'edit' })}<button class="btn block" type="submit">حفظ</button></form>`);
              $('form', r.el).onsubmit = e => { e.preventDefault(); const val = e.target.elements.nm.value.trim(); if (val.length < 2 || val.length > 24) return toast('الاسم من 2 إلى 24 حرفاً', 'bad'); closeSheet(); savePr({ names: { ...pr.names, [key]: val } }); }; }
          });
        };
        $$('[data-card]', v).forEach(b => {
          press(b, () => cardMenu(b.dataset.card));
          b.onclick = () => {
            if (hold) { hold = false; return; }
            const k = CARDS.find(x => x.key === b.dataset.card);
            if (Pl.isMaint(k.key)) return maintSheet(k);
            if (Pl.isLocked(k.key, ctx.service.id)) return paywall(k.key, ctx.service.name);
            if (BUILT.has(k.key)) return go(k.key);
            sheet(`<div class="col" style="align-items:center;text-align:center"><span class="qic" style="background:var(--g-${k.grad})">${icon(k.icon, 28)}</span><h3 style="margin:0">${k.title}</h3><p style="color:var(--muted)">${k.soon || `هذه الصفحة تُبنى في المرحلة ${k.stage} من خطة العمل، ولا توجد بيانات وهمية هنا في الوقت الحالي.`}</p><button class="btn block" data-ok>حسناً</button></div>`).el.querySelector('[data-ok]').onclick = closeSheet;
          };
        });
        if (q('[data-hidden]')) q('[data-hidden]').onclick = () => {
          const pr = cp(Auth.validate().user.prefs);
          const s = sheet(`<h3>الكروت المخفية</h3><div class="list">${pr.hidden.map(key => { const k = CARDS.find(x => x.key === key); return k ? `<button class="item" data-sh="${key}"><span class="ico violet">${icon(k.icon, 20)}</span><span class="t">${esc(pr.names[key] || k.title)}</span><span class="tag-pill green">إظهار</span></button>` : ''; }).join('')}</div>`);
          $$('[data-sh]', s.el).forEach(b => b.onclick = () => { closeSheet(); savePr({ hidden: pr.hidden.filter(x => x !== b.dataset.sh) }); });
        };
        const verseMenu = () => {
          const pv = Auth.validate().user.prefs.verse, cur = pv === null ? VERSE : (pv || VERSE);
          const s = sheet(`<h3>الآية</h3><div class="list"><button class="item" data-a="edit"><span class="ico orange">${icon('edit', 20)}</span><span class="t">كتابة آية مفضلة</span></button>${pv !== undefined ? `<button class="item" data-a="reset"><span class="ico gray">${icon('swap', 20)}</span><span class="t">الرجوع للآية الافتراضية</span></button>` : ''}<button class="item" data-a="del"><span class="ico red">${icon('trash', 20)}</span><span class="t">حذف الآية من الرئيسية</span></button></div>`);
          $$('[data-a]', s.el).forEach(b => b.onclick = () => {
            const a = b.dataset.a; closeSheet();
            if (a === 'del') { Auth.setPrefs({ verse: null }); draw(); }
            else if (a === 'reset') { Auth.setPrefs({ verse: undefined }); draw(); }
            else { const r = sheet(`<h3>آيتي المفضلة</h3><form class="form" novalidate><div class="fld"><label for="vt">نص الآية</label><div class="inp"><textarea id="vt" name="t" style="min-height:96px">${esc(cur.text.replace(/^«|»$/g, ''))}</textarea></div></div>${field({ label: 'المرجع (اختياري)', name: 'r', value: cur.ref, ic: 'bookmark' })}<button class="btn block" type="submit">حفظ</button></form>`);
              $('form', r.el).onsubmit = e => { e.preventDefault(); const t = e.target.elements.t.value.trim(), rf = e.target.elements.r.value.trim(); if (t.length < 5) return toast('اكتب الآية', 'bad'); closeSheet(); Auth.setPrefs({ verse: { text: t.slice(0, 400), ref: rf.slice(0, 60) } }); draw(); }; }
          });
        };
        if (q('[data-verse]')) press(q('[data-verse]'), verseMenu);
        if (q('[data-addverse]')) q('[data-addverse]').onclick = () => { Auth.setPrefs({ verse: undefined }); draw(); };
        $$('[data-mv]', v).forEach(b => b.onclick = () => {
          const [key, d] = b.dataset.mv.split(':'); const all = visibleCards(ctx.service, ctx.role).map(x => x.key);
          const i = all.indexOf(key), j = i + Number(d); if (j < 0 || j >= all.length) return;
          [all[i], all[j]] = [all[j], all[i]];
          saveQuick(all, ctx.service.quick.hidden || []); draw();
        });
        $$('[data-hide]', v).forEach(b => b.onclick = () => {
          const key = b.dataset.hide; const h = new Set(ctx.service.quick.hidden || []);
          h.has(key) ? h.delete(key) : h.add(key);
          saveQuick(visibleCards(ctx.service, ctx.role).map(x => x.key), [...h]); draw();
        });
      };
      draw();
      try { const ad = Pl.adForMe(); if (ad && !sessionStorage.getItem('ad_' + ad.id)) { sessionStorage.setItem('ad_' + ad.id, '1'); Pl.countAdView(ad); showAd(ad); } } catch { /* no ad */ }
    }
  });
}
