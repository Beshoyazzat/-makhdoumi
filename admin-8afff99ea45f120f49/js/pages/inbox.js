// Inbox (the bell): read-only messages and announcements from the app/developer to this user.
import { $, $$, esc, fmtTime } from '../core/util.js';
import { sheet } from '../core/ui.js';
import { icon } from '../core/icons.js';
import * as Pl from '../data/platform.js';

export function register(reg, go) {
  reg('inbox', { access: 'service', title: 'الرسائل', back: true, backTo: 'home',
    mount(v, ctx) {
      const items = Pl.inboxItems(ctx.service.id);
      const x = items[0];
      v.innerHTML = x ? `<div class="msgpage"><button class="mp-open" type="button">${x.title ? `<h2>${esc(x.title)}</h2>` : ''}<p class="mp-body">${esc(x.text)}</p></button><small class="mp-time">${fmtTime(x.at)} • اضغط على الرسالة لتكبيرها</small></div>` : `<div class="empty">${icon('inbox', 30)}<b>لا توجد رسائل</b><span>ستظهر هنا رسائل التطبيق عند وصولها.</span></div>`;
      const mo = v.querySelector('.mp-open'); if (mo) mo.onclick = () => sheet(`<div class="mp-big">${x.title ? `<h2>${esc(x.title)}</h2>` : ''}<p>${esc(x.text)}</p></div>`);
      // opening the inbox counts as reading
      setTimeout(() => { Pl.markThreadReadByUser(); Pl.markBroadcastsSeen(); }, 600);
    }
  });
}
