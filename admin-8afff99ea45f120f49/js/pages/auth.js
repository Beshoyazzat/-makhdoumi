// Splash, login (phone+password or email+OTP), sign up.
import { $, esc, vPhone, vEmail, vName, vPass, sleep } from '../core/util.js';
import { icon } from '../core/icons.js';
import { field, bindForm, guard, toast } from '../core/ui.js';
import * as Auth from '../data/auth.js';
import * as Pl from '../data/platform.js';

const brand = (sub) => { const lg = Pl.siteLogo(); return `<div class="brand"><span class="logo ${lg ? 'img' : ''}">${lg ? `<img src="${lg}" alt="">` : '<img src="icons/logo.png" alt="مخدومي">'}</span><h1>مخدومي</h1><p style="color:var(--muted)">${sub}</p></div>`; };

export function register(reg, go) {
  reg('splash', {
    access: 'public', shell: false, title: 'مخدومي',
    async mount(v) {
      document.querySelectorAll('.cine').forEach(x => x.remove()); v.innerHTML = '';
      const S = Pl.getSplash(), next = () => { if (['', '#splash'].includes(location.hash)) go(Auth.validate().user ? 'home' : 'welcome'); };
      if (S.style === 'none') return next();
      const cin = document.createElement('div'); cin.className = 'cine ' + (S.style === 'simple' ? 'simple' : '');
      const mark = S.logo ? `<span class="logo img"><img src="${S.logo}" alt=""></span>` : `<span class="logo">${'<img src="icons/logo.png" alt="مخدومي">'}</span>`;
      cin.innerHTML = S.style === 'simple' ? `<div style="position:relative">${mark}<h1>مخدومي</h1>${S.tagline ? `<p>${esc(S.tagline)}</p>` : ''}</div>` : `<div class="rays"></div><div class="stars"></div><div class="glow"></div><div style="position:relative">${mark}<h1>مخدومي</h1>${S.tagline ? `<p>${esc(S.tagline)}</p>` : ''}</div>${S.verse ? `<div class="verse">${esc(S.verse)}</div>` : ''}<button class="skip" data-skip>تخطي</button>`; document.body.appendChild(cin);
      const first = !sessionStorage.getItem('cine');
      const done = () => { try { sessionStorage.setItem('cine', '1'); } catch { /* ignore */ } cin.classList.add('out'); setTimeout(() => { cin.remove(); if (['', '#splash'].includes(location.hash)) go(Auth.validate().user ? 'home' : 'welcome'); }, 450); };
      let fin = false; const once = () => { if (!fin) { fin = true; done(); } };
      const sk = cin.querySelector('[data-skip]'); if (sk) sk.onclick = once; else cin.onclick = once;
      await sleep(S.style === 'simple' ? 1800 : first ? 3600 : 1200); once();
    }
  });

  reg('welcome', {
    access: 'public', shell: false, redirectIfAuth: true, title: 'مخدومي',
    mount(v) {
      v.innerHTML = `<section class="auth wc">${brand('إدارة خدمتك الكنسية في مكان واحد')}
        <div class="wc-cards"><button class="wc-card in" data-in><span class="wc-ic">${icon('user', 28)}</span><span class="wc-t"><b>تسجيل الدخول</b><small>لديّ حساب بالفعل</small></span>${icon('left', 18)}</button>
        <button class="wc-card up" data-up><span class="wc-ic">${icon('userplus', 28)}</span><span class="wc-t"><b>إنشاء حساب جديد</b><small>ابدأ خدمتك أو انضم لخدمة بكود دعوة</small></span>${icon('left', 18)}</button></div></section>`;
      v.querySelector('[data-in]').onclick = () => go('login'); v.querySelector('[data-up]').onclick = () => go('signup');
    }
  });

  reg('login', {
    access: 'public', shell: false, redirectIfAuth: true, title: 'تسجيل الدخول',
    mount(v) {
      let step = 'id', target = null;
      const draw = () => {
        if (step === 'id') {
          v.innerHTML = `<section class="auth">${brand('سجّل الدخول لمتابعة خدمتك')}
            <form class="card form" novalidate>${field({ label: 'رقم الهاتف أو البريد الإلكتروني', name: 'id', ltr: true, ac: 'username', ic: 'user', ph: '01xxxxxxxxx' })}
            <button class="btn block" type="submit">متابعة</button></form>
            <p class="center" style="color:var(--muted)">ليس لديك حساب؟ <button class="link" data-su>إنشاء حساب</button></p></section>`;
          $('[data-su]', v).onclick = () => go('signup');
          $('form', v).onsubmit = e => { e.preventDefault(); guard($('.btn', v), () => { target = Auth.loginIdentify(e.target.elements.id.value); if (target.kind === 'email') { target.preview = Auth.otpRequest(target.value).code; } step = target.kind; draw(); }); };
        } else if (step === 'phone') {
          v.innerHTML = `<section class="auth">${brand('أدخل كلمة المرور')}
            <form class="card form" novalidate><p dir="ltr" class="center" style="color:var(--muted)">${esc(target.value)}</p>${field({ label: 'كلمة المرور', name: 'pw', type: 'password', ac: 'current-password', ic: 'lock' })}
            <button class="btn block" type="submit">دخول</button><button type="button" class="link" data-back>تغيير الرقم</button></form></section>`;
          bindForm($('form', v));
          $('[data-back]', v).onclick = () => { step = 'id'; draw(); };
          $('form', v).onsubmit = e => { e.preventDefault(); guard($('.btn', v), async () => { await Auth.loginPassword(target.value, e.target.elements.pw.value); toast('أهلاً بك', 'ok'); go('home'); }); };
        } else {
          v.innerHTML = `<section class="auth">${brand('أدخل رمز التحقق')}
            <form class="card form" novalidate><p class="center" style="color:var(--muted)">رمز من 6 أرقام لبريدك <b dir="ltr">${esc(target.value)}</b></p>
            <div class="preview-box">معاينة محلية: لا يوجد إرسال بريد حقيقي قبل ربط Supabase. رمزك الآن: <b data-code>${target.preview}</b></div>
            ${field({ label: 'رمز التحقق', name: 'code', ltr: true, mode: 'numeric', ac: 'one-time-code', ic: 'shield', ph: '------' })}
            <button class="btn block" type="submit">تأكيد</button><button type="button" class="link" data-back>تغيير البريد</button></form></section>`;
          $('[data-back]', v).onclick = () => { step = 'id'; draw(); };
          $('form', v).onsubmit = e => { e.preventDefault(); guard($('.btn', v), async () => { Auth.otpVerify(target.value, e.target.elements.code.value); toast('أهلاً بك', 'ok'); go('home'); }); };
        }
      };
      draw();
    }
  });

  reg('signup', {
    access: 'public', shell: false, redirectIfAuth: true, title: 'حساب جديد',
    mount(v) {
      v.innerHTML = `<section class="auth">${brand('أنشئ حسابك في دقيقة')}
        <form class="card form" novalidate>
        ${field({ label: 'الاسم (ثلاثي على الأقل)', name: 'name', ac: 'name', ic: 'user' })}
        ${field({ label: 'رقم الهاتف', name: 'phone', ltr: true, mode: 'tel', ac: 'tel', ic: 'phone', ph: '01xxxxxxxxx' })}
        ${field({ label: 'البريد الإلكتروني (اختياري)', name: 'email', ltr: true, mode: 'email', ac: 'email', ic: 'mail' })}
        ${field({ label: 'كلمة المرور', name: 'password', type: 'password', ac: 'new-password', ic: 'lock', hint: '8 أحرف على الأقل بها حروف وأرقام' })}
        ${field({ label: 'تأكيد كلمة المرور', name: 'confirm', type: 'password', ac: 'new-password', ic: 'lock' })}
        <button class="btn block" type="submit">إنشاء الحساب</button></form>
        <p class="center" style="color:var(--muted)">لديك حساب؟ <button class="link" data-li>تسجيل الدخول</button></p></section>`;
      const f = $('form', v);
      bindForm(f, {
        name: x => { const r = vName(x); return r.ok ? { ok: true, note: 'الاسم مقبول' } : r; },
        phone: x => { const r = vPhone(x, true); return r.ok ? { ok: true, note: 'رقم صحيح' } : r; },
        email: x => { const r = vEmail(x, false); return r.ok ? { ok: true } : r; },
        password: x => { const r = vPass(x); return r.ok ? { ok: true, note: 'كلمة مرور جيدة' } : r; },
        confirm: (x, form) => x === form.elements.password.value ? { ok: true, note: 'متطابقتان' } : { ok: false, msg: 'غير متطابقتين' }
      });
      $('[data-li]', v).onclick = () => go('login');
      f.onsubmit = e => { e.preventDefault(); const d = Object.fromEntries(new FormData(f)); guard($('.btn', v), async () => { await Auth.signup(d); toast('تم إنشاء الحساب', 'ok'); go('new-service'); }); };
    }
  });
}
