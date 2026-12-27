// Inbox (the bell): read-only messages and announcements from the app/developer to this user.
import { $, $$, esc, fmtTime } from '../core/util.js';
import { icon } from '../core/icons.js';
import { sheet, closeSheet } from '../core/ui.js';
import * as Pl from '../data/platform.js';

export function register(reg, go) {
  reg('inbox', { access: 'service', title: 'الرسائل', back: true, backTo: 'home',
    mount(v, ctx) {
      const items = Pl.inboxItems(ctx.service.id);
      v.innerHTML = `<div class="col narrow" style="gap:12px">
        ${items.length ? `<div class="inbox">${items.map((x, i) => `<button class="inb ${x.unread ? 'new' : ''}" data-i="${i}"><span class="inb-ic ${x.kind}">${icon(x.kind === 'support' ? 'msg' : 'bell', 18)}</span><span class="inb-t"><b>${esc(x.title)}</b><small>${esc(x.text.slice(0, 70))}</small></span><span class="inb-m">${x.unread ? '<i class="inb-dot"></i>' : ''}<small>${fmtTime(x.at)}</small></span></button>`).join('')}</div>` : `<div class="empty">${icon('inbox', 30)}<b>لا توجد رسائل</b><span>ستظهر هنا رسائل التطبيق عند وصولها.</span></div>`}</div>`;
      $$('[data-i]', v).forEach(b => b.onclick = () => { const x = items[+b.dataset.i]; const s = sheet(`<div class="col" style="gap:10px"><span class="inb-ic ${x.kind}" style="width:46px;height:46px">${icon(x.kind === 'support' ? 'msg' : 'bell', 22)}</span><h3 style="margin:0">${esc(x.title)}</h3><small style="color:var(--muted)">${fmtTime(x.at)}</small><p style="margin:0;line-height:1.9;white-space:pre-wrap">${esc(x.text)}</p><button class="btn block" data-ok>حسناً</button></div>`); s.el.querySelector('[data-ok]').onclick = closeSheet; });
      // opening the inbox counts as reading
      setTimeout(() => { Pl.markThreadReadByUser(); Pl.markBroadcastsSeen(); }, 600);
    }
  });
}
