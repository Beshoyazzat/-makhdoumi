// "رفيقي في الخدمة": a ChatGPT-style spiritual companion. Many conversations, text messages only.
import { $, $$, esc, fmtTime } from '../core/util.js';
import { icon } from '../core/icons.js';
import { toast, confirmSheet, empty } from '../core/ui.js';
import * as K from '../data/chats.js';
import { ask, available } from '../core/ai.js';
import * as Pl from '../data/platform.js';
import { paywall } from '../core/paywall.js';

let current = null;
const IDEAS = ['كيف أبدأ الصلاة كل يوم بانتظام؟', 'اشرح لي معنى الصوم في الكنيسة الأرثوذكسية', 'أحتاج آية تشجع خادماً تعبان في الخدمة', 'ما الفرق بين التوبة والاعتراف؟'];
const bubble = m => `<div class="msg ${m.role}"><div class="bub">${esc(m.text)}</div><small>${fmtTime(m.at)}</small></div>`;

const COMING_SOON = true;   // رفيقي: قيد التجهيز، غيّر لـ false عند التفعيل
export function register(reg, go) {
  reg('companion', {
    access: 'service', title: 'رفيقي في الخدمة', back: true, backTo: 'home',
    mount(v) {
      v.innerHTML = `<section class="card pf-hero" style="padding:26px;text-align:center"><span class="qic" style="background:rgba(255,255,255,.2);margin-inline:auto">${icon('bot', 30)}</span><h2 style="margin:10px 0 4px">رفيقي</h2><b>قيد التجهيز وسيكون متاح قريباً</b><p class="sub" style="margin-top:8px">نعمل على تجهيزه ليكون رفيقك في الخدمة.</p></section>`;
      if (COMING_SOON) return;
      if (!available()) { v.innerHTML = `<section class="card pf-hero" style="padding:22px;text-align:center"><span class="qic" style="background:rgba(255,255,255,.2);margin-inline:auto">${icon('bot', 28)}</span><h2 style="margin:8px 0 4px">أبونا</h2><p class="sub" style="margin:0">رفيقك في الخدمة قيد التجهيز، وسيكون متاحاً قريباً بإذن الله.</p></section>`; return; }
      const draw = () => {
        const list = K.listChats();
        v.innerHTML = `<section class="card pf-hero" style="padding:18px"><span class="qic" style="background:rgba(255,255,255,.2)">${icon('bot', 28)}</span><h2 style="margin:0">أبونا</h2><small style="color:#fff;opacity:.9">مرشدك الروحي في الكنيسة الأرثوذكسية. اسأل في أي وقت.</small>
          <button class="btn glass" data-new style="margin-top:6px">${icon('plus', 16)} محادثة جديدة</button></section>
          ${list.length ? `<div class="list">${list.map(c => `<div class="mrow"><button class="grow row" style="gap:12px;text-align:start;background:none;border:0;color:inherit;font:inherit;min-width:0" data-c="${c.id}"><span class="cls-ic">${icon('msg', 20)}</span><span class="nm">${esc(c.title)}<small>${esc(c.last.slice(0, 40))} • ${fmtTime(c.updatedAt)}</small></span></button><button class="ibtn" data-d="${c.id}" aria-label="حذف المحادثة">${icon('trash', 16)}</button></div>`).join('')}</div>`
            : `<div class="col"><p class="sub">ابدأ بأحد هذه الأسئلة أو اكتب سؤالك.</p><div class="ideas">${IDEAS.map(t => `<button class="chipb" data-i="${esc(t)}">${esc(t)}</button>`).join('')}</div></div>`}`;
        $('[data-new]', v).onclick = () => { current = K.newChat(); go('chat'); };
        $$('[data-c]', v).forEach(b => b.onclick = () => { current = b.dataset.c; go('chat'); });
        $$('[data-i]', v).forEach(b => b.onclick = () => { current = K.newChat(); window.__firstMsg = b.dataset.i; go('chat'); });
        $$('[data-d]', v).forEach(b => b.onclick = async () => { if (!await confirmSheet({ title: 'حذف المحادثة', text: 'ستُحذف هذه المحادثة نهائياً.', ok: 'حذف', danger: true })) return; K.deleteChat(b.dataset.d); draw(); });
      };
      draw();
    }
  });

  reg('chat', {
    access: 'service', title: 'أبونا', back: true, backTo: 'companion', notabs: true,
    mount(v, ctx) {
      const chat = current && K.getChat(current); if (!chat) return go('companion');
      v.classList.add('chatview');
      v.innerHTML = `<div class="msgs" id="msgs" aria-live="polite"></div>`;
      document.querySelectorAll('#cf').forEach(x => x.remove());
      const cf = document.createElement('form'); cf.id = 'cf'; cf.className = 'composer'; cf.innerHTML = `<textarea id="ti" rows="1" placeholder="اكتب رسالتك لأبونا" aria-label="رسالتك"></textarea><button class="send" type="submit" aria-label="إرسال">${icon('arrowr', 20)}</button>`; document.body.appendChild(cf);
      window.addEventListener('hashchange', () => cf.remove(), { once: true });
      const box = $('#msgs', v), ti = $('#ti', cf), btn = $('.send', cf); let busy = false, ctrl = null;
      const scroll = () => { window.scrollTo({ top: document.body.scrollHeight }); };
      const render = (extra = '') => { const c = K.getChat(chat.id); const fq = Pl.aiQuota(ctx.service.id); box.innerHTML = (fq.free ? `<div class="freebar">${icon('gem', 14)} ${fq.left > 0 ? `متبقي لك ${fq.left} من ${fq.limit} رسائل مجانية` : 'انتهت رسائلك المجانية، اشترك لتكمل'}</div>` : '') + (c.messages.length ? c.messages.map(bubble).join('') : `<div class="empty">${icon('bot', 30)}<b>أهلاً بيك يا حبيبي</b><span>اسأل أبونا في أي موضوع روحي أو كتابي أو طقسي.</span></div>`) + extra; scroll(); };
      const quotaSheet = () => paywall('companion', ctx.service.name);
      const send = async text => {
        if (busy) return; const t = String(text || '').trim(); if (!t) return;
        const q = Pl.aiQuota(ctx.service.id); if (q.free && q.left <= 0) return quotaSheet();
        try { K.addMessage(chat.id, 'user', t); } catch (e) { return toast(e.message, 'bad'); }
        if (q.free) Pl.aiCount();
        ti.value = ''; ti.style.height = ''; busy = true; btn.disabled = true; ctrl = new AbortController();
        render(`<div class="msg assistant"><div class="bub typing" id="live"><i></i><i></i><i></i></div></div>`);
        try {
          const hist = K.getChat(chat.id).messages.map(m => ({ role: m.role, text: m.text }));
          const ans = await ask(hist, part => { const l = $('#live', v); if (l) { l.classList.remove('typing'); l.textContent = part; scroll(); } }, ctrl.signal);
          if (ans) K.addMessage(chat.id, 'assistant', ans);
          render();
        } catch (e) { render(`<div class="msg err"><div class="bub">${esc(e.message || 'تعذر الرد الآن')}</div></div>`); }
        busy = false; btn.disabled = false; ti.focus();
      };
      cf.onsubmit = e => { e.preventDefault(); send(ti.value); };
      ti.oninput = () => { ti.style.height = 'auto'; ti.style.height = Math.min(ti.scrollHeight, 130) + 'px'; };
      ti.onkeydown = e => { if (e.key === 'Enter' && !e.shiftKey && window.matchMedia('(hover:hover)').matches) { e.preventDefault(); send(ti.value); } };
      render();
      if (window.__firstMsg) { const m = window.__firstMsg; window.__firstMsg = null; send(m); }
      return () => { if (ctrl) ctrl.abort(); };
    }
  });
}
