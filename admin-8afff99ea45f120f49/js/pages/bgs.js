// Background library for users: search, categories, interactive animated preview, apply.
import { $, $$, esc } from '../core/util.js';
import { icon } from '../core/icons.js';
import { sheet, closeSheet, toast, applyPrefs } from '../core/ui.js';
import * as Auth from '../data/auth.js';
import * as Pl from '../data/platform.js';
import { CATS, ANIMS, cssFor, swatchCss, mountFx } from '../core/bgfx.js';

export function register(reg, go) {
  reg('acc-bgs', { access: 'service', back: true, backTo: 'acc-theme', title: 'مكتبة الخلفيات',
    mount(v) {
      let q = '', cat = 'all';
      const cur = () => Auth.validate().user.prefs.bg;
      const draw = () => {
        const all = Pl.listBackgrounds();
        const list = all.filter(b => (cat === 'all' || b.cat === cat) && (!q || (b.name + ' ' + (b.cat || '')).includes(q)));
        const used = new Set(all.map(b => b.cat));
        v.innerHTML = `<div class="col narrow" style="gap:14px">
          <div class="inp bgs-search">${icon('search', 18)}<input id="bq" type="search" placeholder="ابحث عن خلفية أو ثيم" value="${esc(q)}" autocomplete="off"></div>
          <div class="chips">${CATS.filter(([k]) => k === 'all' || used.has(k)).map(([k, t]) => `<button class="chipb ${cat === k ? 'on' : ''}" data-c="${k}">${t}</button>`).join('')}</div>
          ${list.length ? `<div class="bgs-grid">${list.map(b => `<button class="bgs-t ${cur() === 'lib:' + b.id ? 'on' : ''}" data-id="${b.id}"><span class="bgs-sw" style="background:${swatchCss(b)};background-size:cover">${b.anim && b.anim !== 'none' ? `<i class="bgs-live">${icon('sparkle', 12)}</i>` : ''}</span><b>${esc(b.name)}</b><small>${esc((CATS.find(c => c[0] === b.cat) || [0, ''])[1])}${b.anim && b.anim !== 'none' ? ' • ' + esc((ANIMS.find(a => a[0] === b.anim) || [0, ''])[1]) : ''}</small></button>`).join('')}</div>`
            : `<div class="empty">${icon('palette', 30)}<b>${all.length ? 'لا توجد نتائج' : 'لم تُضَف خلفيات بعد'}</b><span>${all.length ? 'جرّب كلمة أخرى.' : 'ستظهر هنا الخلفيات والثيمات التي تضيفها الإدارة.'}</span></div>`}
          ${String(cur() || '').startsWith('lib:') ? `<button class="btn glass block" data-off>إزالة الخلفية الحالية</button>` : ''}</div>`;
        const qi = $('#bq', v); qi.oninput = () => { q = qi.value.trim(); const pos = qi.selectionStart; draw(); const n = $('#bq', v); n.focus(); n.setSelectionRange(pos, pos); };
        $$('[data-c]', v).forEach(b => b.onclick = () => { cat = b.dataset.c; draw(); });
        $$('[data-id]', v).forEach(b => b.onclick = () => preview(Pl.getBackground(b.dataset.id)));
        const off = $('[data-off]', v); if (off) off.onclick = () => { applyPrefs(Auth.setPrefs({ bg: 'none' })); draw(); };
      };
      const preview = b => {
        if (!b) return;
        const s = sheet(`<div class="col" style="gap:12px"><h3 style="margin:0">${esc(b.name)}</h3>
          <div class="bgs-phone" id="bgph" style="background:${cssFor(b).replace(' fixed', '')};background-size:cover">
            <div class="bgs-mock"><div class="bgs-bar"><i></i><b></b></div><div class="bgs-card"></div><div class="bgs-card short"></div></div>
            ${b.anim && b.anim !== 'none' ? '<span class="bgs-hint">حرّك صباعك داخل الشاشة</span>' : ''}</div>
          <div class="row" style="gap:8px"><button class="btn grow" data-ap>${icon('check', 18)} تطبيق</button><button class="btn glass" data-x>إغلاق</button></div></div>`);
        const ph = s.el.querySelector('#bgph'); const fx = mountFx(ph, b, { interactive: true, max: 70, fps: 40 });
        const done = () => { fx.destroy(); closeSheet(); };
        s.el.querySelector('[data-x]').onclick = done;
        s.el.querySelector('[data-ap]').onclick = () => { applyPrefs(Auth.setPrefs({ bg: 'lib:' + b.id })); toast('تم تطبيق الخلفية', 'ok'); done(); draw(); };
      };
      draw();
    }
  });
}
