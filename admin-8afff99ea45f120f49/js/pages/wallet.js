// «فلوس خدمتي»: unlock with its own password, balance, deposit / withdraw, searchable ledger, settings.
import { $, $$, esc, today } from '../core/util.js';
import { icon } from '../core/icons.js';
import { field, bindForm, guard, toast, sheet, closeSheet } from '../core/ui.js';
import { localPref } from '../data/db.js';
import * as W from '../data/wallet.js';

let session = null; // { sid, pass } — kept in memory only, dropped when leaving the wallet pages
window.addEventListener('hashchange', () => { if (!/^#(wallet|wallet-settings)$/.test(location.hash)) session = null; });
const money = n => Number(n).toLocaleString('ar-EG-u-nu-latn', { minimumFractionDigits: 0, maximumFractionDigits: 2 });
const when = t => new Date(t).toLocaleString('ar-EG-u-nu-latn', { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' });
const ymd = t => { const d = new Date(t); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
const notice = (t, ic = 'lock') => `<div class="card nv-card" style="text-align:center"><span class="ico violet" style="margin:0 auto 8px">${icon(ic, 22)}</span><p>${t}</p></div>`;

export function register(reg, go) {
  reg('wallet', {
    access: 'service', title: 'فلوس خدمتي', back: true, backTo: 'home',
    async mount(v, ctx) {
      const sid = ctx.service.id;
      if (!W.available()) { v.innerHTML = `<div class="nv-page">${notice('«فلوس خدمتي» تحتاج اتصالاً بالإنترنت لحماية الأموال وتسجيلها. افتح الموقع الأساسي.', 'wallet')}</div>`; return; }
      v.innerHTML = '<div class="nv-page"><div class="skeleton" style="height:180px;border-radius:24px"></div></div>';
      let st; try { st = await W.status(sid); } catch (e) { v.innerHTML = `<div class="nv-page">${notice(esc(e.message))}</div>`; return; }
      if (!st.view && st.dep) return depositOnly(v, sid);
      if (!st.view) { v.innerHTML = `<div class="nv-page">${notice('ليست لديك صلاحية دخول «فلوس خدمتي». اطلب من مسؤول الخدمة أو أمينها منحك الصلاحية.')}</div>`; return; }
      if (!st.hasPassword) {
        if (!st.manage) { v.innerHTML = `<div class="nv-page">${notice('لم يتم إعداد كلمة مرور «فلوس خدمتي» بعد. اطلب من مسؤول الخدمة إعدادها.')}</div>`; return; }
        return setup(v, sid, ctx);
      }
      if (session && session.sid === sid) return main(v, ctx, st); // already unlocked in this visit
      unlock(v, ctx, st);
    }
  });

  function setup(v, sid, ctx) {
    v.innerHTML = `<div class="nv-page"><section class="card nv-card"><h2><span class="ico violet">${icon('lock', 18)}</span> إعداد كلمة مرور فلوس خدمتي</h2>
      <p class="sub">هذه كلمة مرور مستقلة عن كلمة مرور حسابك. بدونها لا يستطيع أحد فتح الأموال أو تنفيذ عمليات.</p>
      <form class="form" novalidate>${field({ label: 'كلمة المرور الجديدة', name: 'p1', type: 'password', ic: 'lock', ac: 'new-password', hint: '6 أحرف على الأقل' })}${field({ label: 'تأكيد كلمة المرور', name: 'p2', type: 'password', ic: 'lock', ac: 'new-password' })}
      <button class="btn block" type="submit">حفظ وفتح فلوس خدمتي</button></form></section></div>`;
    const f = $('form', v); bindForm(f);
    f.onsubmit = e => { e.preventDefault(); const el = f.elements; guard($('.btn', f), async () => {
      if (el.p1.value !== el.p2.value) return toast('كلمتا المرور غير متطابقتين', 'bad');
      try { await W.setPassword(sid, '', el.p1.value); session = { sid, pass: el.p1.value }; toast('تم إعداد كلمة المرور', 'ok'); go('wallet'); } catch (er) { toast(er.message, 'bad'); }
    }); };
  }

  function unlock(v, ctx, st) {
    const sid = ctx.service.id;
    v.innerHTML = `<div class="nv-page"><section class="card nv-card wl-lock"><span class="wl-ic">${icon('wallet', 30)}</span><h2 style="justify-content:center">فلوس خدمتي</h2>
      <p class="sub">اكتب كلمة مرور فلوس خدمتي للدخول</p><form class="form" novalidate>${field({ label: 'كلمة المرور', name: 'pw', type: 'password', ic: 'lock', ac: 'off' })}<button class="btn block" type="submit">دخول</button></form></section></div>`;
    const f = $('form', v); bindForm(f);
    f.onsubmit = e => { e.preventDefault(); guard($('.btn', f), async () => {
      try { const d = await W.open(sid, f.elements.pw.value); session = { sid, pass: f.elements.pw.value }; main(v, ctx, st, d); } catch (er) { toast(er.message, 'bad'); }
    }); };
  }

  async function main(v, ctx, st, first) {
    const sid = ctx.service.id; let d = first;
    if (!d) { try { d = await W.open(sid, session.pass); } catch (er) { session = null; toast(er.message, 'bad'); return go('wallet'); } }
    const F = { kind: '', q: '', from: '', to: '' };
    const hidden = () => localPref.get('wallet_hide', '0') === '1';
    const amt = n => hidden() ? '••••••' : money(n);
    const draw = () => {
      const rows = d.ledger.filter(r => (!F.kind || r.kind === F.kind) && (!F.q || (r.person + ' ' + r.note).includes(F.q.trim())) && (!F.from || ymd(r.at) >= F.from) && (!F.to || ymd(r.at) <= F.to));
      v.innerHTML = `<div class="nv-page wl">
        <section class="wl-hero"><div class="wl-top"><small>الرصيد الحالي</small><button class="wl-eye" data-eye aria-label="إخفاء أو إظهار المبالغ">${icon(hidden() ? 'eyeoff' : 'eye', 20)}</button></div>
          <div class="wl-bal"><b>${amt(d.balance)}</b><span>جنيه</span></div>
          <div class="wl-sums"><div><small>إجمالي الإيداعات</small><b class="g">${amt(d.deposits)}</b></div><div><small>إجمالي السحوبات</small><b class="r">${amt(d.withdrawals)}</b></div></div>
          ${d.tx ? `<div class="wl-act"><button class="btn green" data-dep>${icon('plus', 18)} إيداع</button><button class="btn danger" data-wd>${icon('down', 18)} سحب</button></div>` : ''}</section>
        ${d.manage ? `<button class="btn glass block" data-set>${icon('gear', 18)} إعدادات فلوس خدمتي</button>` : ''}
        <section class="card nv-card"><h2><span class="ico violet">${icon('clock', 18)}</span> سجل العمليات</h2>
          <div class="chips">${[['', 'الكل'], ['deposit', 'إيداع'], ['withdraw', 'سحب']].map(([k, t]) => `<button class="chipb ${F.kind === k ? 'on' : ''}" data-k="${k}">${t}</button>`).join('')}</div>
          <div class="fld" style="margin-top:10px"><div class="inp">${icon('search', 18)}<input id="wq" value="${esc(F.q)}" placeholder="ابحث بالاسم أو الملاحظات" autocomplete="off"></div></div>
          <div class="trio"><div class="fld"><label for="wf">من تاريخ</label><div class="inp"><input id="wf" type="date" value="${F.from}"></div></div><div class="fld"><label for="wt">إلى تاريخ</label><div class="inp"><input id="wt" type="date" value="${F.to}"></div></div></div>
          ${rows.length ? `<div class="wl-list">${rows.map(r => `<div class="wl-row ${r.kind}"><span class="wl-k">${icon(r.kind === 'deposit' ? 'plus' : 'down', 16)}</span><div class="wl-m"><b>${r.kind === 'deposit' ? 'إيداع' : 'سحب'} ${amt(r.amount)} جنيه — بواسطة ${esc(r.person)}</b><small>${when(r.at)}</small>${r.note ? `<small>${esc(r.note)}</small>` : ''}</div><div class="wl-b"><small>الرصيد بعدها</small><b>${amt(r.balance)}</b></div></div>`).join('')}</div>` : `<p class="sub" style="text-align:center">${d.ledger.length ? 'لا توجد عمليات مطابقة' : 'لا توجد عمليات بعد'}</p>`}</section></div>`;
      $('[data-eye]', v).onclick = () => { localPref.set('wallet_hide', hidden() ? '0' : '1'); draw(); };
      $$('[data-k]', v).forEach(b => b.onclick = () => { F.kind = b.dataset.k; draw(); });
      const q = $('#wq', v); q.oninput = () => { F.q = q.value; const p = q.selectionStart; draw(); const n = $('#wq', v); n.focus(); n.setSelectionRange(p, p); };
      $('#wf', v).onchange = e => { F.from = e.target.value; draw(); }; $('#wt', v).onchange = e => { F.to = e.target.value; draw(); };
      const dep = $('[data-dep]', v), wd = $('[data-wd]', v), set = $('[data-set]', v);
      if (dep) dep.onclick = () => txSheet('deposit'); if (wd) wd.onclick = () => txSheet('withdraw'); if (set) set.onclick = () => go('wallet-settings');
    };
    const txSheet = kind => {
      const dep = kind === 'deposit', now = new Date().toLocaleString('ar-EG-u-nu-latn', { dateStyle: 'full', timeStyle: 'short' });
      const s = sheet(`<h3>${dep ? 'إيداع' : 'سحب'} مبلغ</h3><form class="form" novalidate>
        ${field({ label: 'المبلغ (جنيه)', name: 'amount', ic: 'wallet', mode: 'decimal', ltr: true, ph: '0' })}
        ${field({ label: dep ? 'اسم الشخص الذي أودع' : 'اسم الشخص الذي استلم المبلغ', name: 'person', ic: 'user' })}
        ${field({ label: dep ? 'ملاحظات (اختياري)' : 'سبب السحب أو ملاحظات', name: 'note', ic: 'edit' })}
        <p class="sub">التاريخ والوقت يُسجَّلان تلقائياً: ${now}</p>
        <button class="btn ${dep ? 'green' : 'danger'} block" type="submit">${dep ? 'تأكيد الإيداع' : 'تأكيد السحب'}</button></form>`);
      const f = $('form', s.el); f.onsubmit = e => { e.preventDefault(); const el = f.elements; guard($('.btn', f), async () => {
        const a = Number(String(el.amount.value).replace(/[٠-٩]/g, c => '٠١٢٣٤٥٦٧٨٩'.indexOf(c)).replace(',', '.'));
        if (!(a > 0)) return toast('اكتب مبلغاً صحيحاً', 'bad');
        if (!dep && a > d.balance) return toast('الرصيد غير كافٍ لإتمام السحب', 'bad');
        try { const r = await W.tx(sid, session.pass, kind, a, el.person.value, el.note.value); d.balance = r.balance; d.ledger.unshift(r.entry); if (dep) d.deposits += a; else d.withdrawals += a; closeSheet(); toast(dep ? 'تم الإيداع' : 'تم السحب', 'ok'); draw(); }
        catch (er) { if (['wrong_password', 'locked'].includes(er.code)) { session = null; closeSheet(); go('wallet'); } toast(er.message, 'bad'); }
      }); };
    };
    draw();
  }

  const depositOnly = (v, sid) => {
    const now = new Date().toLocaleString('ar-EG-u-nu-latn', { dateStyle: 'full', timeStyle: 'short' });
    v.innerHTML = `<div class="nv-page"><section class="card nv-card"><h2><span class="ico green">${icon('plus', 18)}</span> إضافة مبلغ لفلوس خدمتي</h2><p class="sub">يمكنك إضافة مبلغ فقط. الرصيد وباقي الحركات تظهر لمسؤول الخدمة.</p>
      <form class="form" novalidate>${field({ label: 'المبلغ (جنيه)', name: 'amount', ic: 'wallet', mode: 'decimal', ltr: true, ph: '0' })}${field({ label: 'اسم الشخص الذي أودع', name: 'person', ic: 'user' })}${field({ label: 'ملاحظات (اختياري)', name: 'note', ic: 'edit' })}
      <p class="sub">التاريخ والوقت يُسجَّلان تلقائياً: ${now}</p><button class="btn green block" type="submit">تأكيد الإضافة</button></form></section></div>`;
    const f = $('form', v); f.onsubmit = e => { e.preventDefault(); const el = f.elements; guard($('.btn', f), async () => {
      const a = Number(String(el.amount.value).replace(/[٠-٩]/g, c => '٠١٢٣٤٥٦٧٨٩'.indexOf(c)).replace(',', '.'));
      if (!(a > 0)) return toast('اكتب مبلغاً صحيحاً', 'bad');
      try { await W.tx(sid, '', 'deposit', a, el.person.value, el.note.value); f.reset(); toast('تمت إضافة المبلغ', 'ok'); } catch (er) { toast(er.message, 'bad'); }
    }); };
  };

  reg('wallet-settings', {
    access: 'service', title: 'إعدادات فلوس خدمتي', back: true, backTo: 'wallet',
    async mount(v, ctx) {
      const sid = ctx.service.id;
      let st; try { st = await W.status(sid); } catch (e) { v.innerHTML = `<div class="nv-page">${notice(esc(e.message))}</div>`; return; }
      if (!st.manage) { v.innerHTML = `<div class="nv-page">${notice('هذه الإعدادات لمسؤول الخدمة وأمينها فقط.')}</div>`; return; }
      let list = []; try { list = (await W.perms(sid)).list; } catch (e) { toast(e.message, 'bad'); }
      const roleName = { assistant: 'أمين مساعد', servant: 'خادم' };
      const LV = [['none', 'بدون'], ['add', 'إضافة فقط'], ['view', 'عرض'], ['full', 'إيداع وسحب']]; const lvl = m => m.tx ? 'full' : m.view ? 'view' : m.dep ? 'add' : 'none';
      v.innerHTML = `<div class="nv-page"><section class="card nv-card"><h2><span class="ico violet">${icon('lock', 18)}</span> ${st.hasPassword ? 'تغيير كلمة المرور' : 'إعداد كلمة المرور'}</h2>
        <form class="form" id="pwf" novalidate>${st.hasPassword ? field({ label: 'كلمة المرور الحالية', name: 'old', type: 'password', ic: 'lock', ac: 'off' }) : ''}${field({ label: 'كلمة المرور الجديدة', name: 'p1', type: 'password', ic: 'lock', ac: 'new-password' })}${field({ label: 'تأكيد كلمة المرور الجديدة', name: 'p2', type: 'password', ic: 'lock', ac: 'new-password' })}<button class="btn block" type="submit">حفظ</button></form></section>
        <section class="card nv-card"><h2><span class="ico violet">${icon('users', 18)}</span> من يستطيع الدخول والتنفيذ؟</h2>
          <p class="sub">مسؤول الخدمة وأمينها لهما كل الصلاحيات. «إضافة فقط»: يضيف مبلغاً من غير ما يرى الرصيد أو الحركات. «عرض»: يرى فقط. «إيداع وسحب»: يرى وينفّذ.</p>
          ${list.length ? `<div class="list">${list.map(m => `<div class="mrow"><span class="nm">${esc(m.name)}<small>${roleName[m.role] || m.role}</small></span><span class="row" style="gap:6px;flex-wrap:wrap">${LV.map(([k, t]) => `<button class="chipb ${lvl(m) === k ? 'on' : ''}" data-lv="${m.userId}:${k}">${t}</button>`).join('')}</span></div>`).join('')}</div>` : '<p class="sub">لا يوجد أعضاء آخرون في الخدمة.</p>'}</section></div>`;
      const f = $('#pwf', v); bindForm(f);
      f.onsubmit = e => { e.preventDefault(); const el = f.elements; guard($('.btn', f), async () => {
        if (el.p1.value !== el.p2.value) return toast('كلمتا المرور غير متطابقتين', 'bad');
        try { await W.setPassword(sid, el.old ? el.old.value : '', el.p1.value); session = null; toast('تم حفظ كلمة المرور', 'ok'); go('wallet'); } catch (er) { toast(er.message, 'bad'); }
      }); };
      $$('[data-lv]', v).forEach(b => b.onclick = async () => { const [uid, k] = b.dataset.lv.split(':'); const m = list.find(x => x.userId === uid);
        try { await W.setPerm(sid, uid, k === 'view' || k === 'full', k === 'full', k === 'add'); m.view = k === 'view' || k === 'full'; m.tx = k === 'full'; m.dep = k === 'add'; toast('تم الحفظ', 'ok'); $$(`[data-lv^="${uid}:"]`, v).forEach(x => x.classList.toggle('on', x === b)); } catch (er) { toast(er.message, 'bad'); } });
    }
  });
}
