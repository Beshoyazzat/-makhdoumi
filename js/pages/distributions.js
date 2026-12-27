// Distributions: history, readings & altar service draws (lucky wheel or 3D names box), locked feast distributions.
import { $, $$, esc, initial, fmtDate, normAr, sleep } from '../core/util.js';
import { icon } from '../core/icons.js';
import { toast, confirmSheet, infoSheet, empty } from '../core/ui.js';
import * as G from '../data/distributions.js';

const short = n => String(n).trim().split(/\s+/).slice(0, 2).join(' ');
const TIME = t => new Date(t).toLocaleTimeString('ar-EG-u-nu-latn', { hour: 'numeric', minute: '2-digit' });
const HUES = [212, 262, 160, 38, 330, 8, 190, 95];

export function register(reg, go) {
  reg('distributions', {
    access: 'service', perm: 'viewMembers', title: 'التوزيعات', back: true, backTo: 'home',
    mount(v, ctx) {
      const sid = ctx.service.id, can = G.canDraw(sid), del = ['owner', 'supervisor'].includes(ctx.role);
      let st = null;

      /* ---------- landing: history + choices ---------- */
      const home = () => {
        st = null; const hist = G.history(sid);
        v.innerHTML = `<div class="col" style="gap:18px">
          ${can ? `<section class="sect"><h3>سحب جديد</h3><div class="dgrid"><button class="dcard" data-kind="reading"><span class="qic" style="background:var(--g-orange)">${icon('book', 26)}</span><b>قراءات القداس</b><small>البولس • الكاثوليكون • الإبركسيس • الإنجيل</small></button>
            <button class="dcard" data-kind="altar"><span class="qic" style="background:var(--g-indigo)">${icon('church', 26)}</span><b>خدمة الهيكل</b><small>اختيار عدد من الخدام</small></button></div></section>` : `<div class="notice">${icon('info', 18)}<span>السحب لمسؤول الخدمة وأمينها ومساعده. تقدر تشوف السجل.</span></div>`}
          <section class="sect"><h3>السجل السابق</h3>${hist.length ? `<div class="list">${hist.slice(0, 30).map(h => `<div class="hrow"><div class="grow"><b>${esc(h.item)}</b><small class="sub">${fmtDate(h.date)} • ${TIME(h.at)} • ${h.method === 'wheel' ? 'عجلة الحظ' : 'صندوق الأسماء'}</small><div class="names">${h.picks.map(p => `<span class="tag-pill">${esc(short(p.name))}</span>`).join('')}</div></div>${del ? `<button class="ibtn" data-del="${h.id}" aria-label="حذف">${icon('trash', 16)}</button>` : ''}</div>`).join('')}</div>` : empty('لا توجد توزيعات سابقة', can ? 'اختر نوع التوزيع من الأعلى لبدء أول سحب.' : 'ستظهر هنا النتائج المحفوظة.', 'gift')}</section>
          <section class="sect"><h3>توزيعات الأعياد <span class="tag-pill orange">قريباً</span></h3><div class="fgrid">${G.FEASTS.map(f => `<button class="fcard" data-feast="${f}" aria-disabled="true">${icon('lock', 16)}<span>${f}</span></button>`).join('')}</div></section></div>`;
        $$('[data-kind]', v).forEach(b => b.onclick = () => b.dataset.kind === 'reading' ? pickReading() : setup('altar', 'خدمة الهيكل'));
        $$('[data-feast]', v).forEach(b => b.onclick = () => infoSheet(b.dataset.feast, 'توزيعات الأعياد مقفولة حالياً وتُفتح قريباً.', 'lock'));
        $$('[data-del]', v).forEach(b => b.onclick = async () => { if (!await confirmSheet({ title: 'حذف من السجل', text: 'سيُحذف هذا السحب من السجل نهائياً.', ok: 'حذف', danger: true })) return; try { G.deleteDraw(sid, b.dataset.del); home(); } catch (e) { toast(e.message, 'bad'); } });
      };
      const pickReading = () => {
        v.innerHTML = `<div class="col"><button class="link" data-b>‹ رجوع للتوزيعات</button><h2>اختر القراءة</h2><div class="list">${G.READINGS.map(r => `<button class="item" data-r="${r}"><span class="ico orange">${icon('book', 20)}</span><span class="t">${r}</span><span class="chev">${icon('left', 18)}</span></button>`).join('')}</div></div>`;
        $('[data-b]', v).onclick = home; $$('[data-r]', v).forEach(b => b.onclick = () => setup('reading', b.dataset.r));
      };

      /* ---------- setup: pool, count, method ---------- */
      const setup = (kind, item) => {
        const all = G.candidates(sid);
        if (!all.length) { toast('أضف مخدومين أولاً', 'warn'); return home(); }
        st = { kind, item, pool: new Set(), count: 1, method: 'wheel', q: '', cls: '', preset: 5 };
        const classes = [...new Map(all.filter(m => m.classId).map(m => [m.classId, m.className])).entries()];
        const draw = () => {
          const rows = all.filter(m => (!st.cls || (st.cls === 'none' ? !m.classId : m.classId === st.cls)) && (!st.q || normAr(m.name).includes(normAr(st.q))));
          st.count = Math.max(1, Math.min(st.count, Math.max(st.pool.size, 1)));
          v.innerHTML = `<div class="col" style="gap:14px"><button class="link" data-b>‹ رجوع</button><h2>${esc(item)}</h2>
            <section class="card sect-card"><h3>1) من يدخل السحب؟ <span class="tag-pill">${st.pool.size} مختار</span></h3>
              <div class="inp">${icon('search', 18)}<input id="q" type="search" placeholder="ابحث عن اسم" value="${esc(st.q)}"></div>
              <div class="chips"><button class="chipb" data-p="all">الكل</button><button class="chipb" data-p="top">الأكثر تفاعلاً</button><button class="chipb" data-p="low">الأقل تفاعلاً</button><button class="chipb" data-p="none">مسح الاختيار</button></div>
              <div class="row"><small class="sub">عدد المختارين في «الأكثر/الأقل»:</small><div class="stepper"><button data-s="-1" aria-label="أقل">−</button><b>${st.preset}</b><button data-s="1" aria-label="أكثر">+</button></div></div>
              ${classes.length ? `<div class="chips">${[['', 'كل الفصول'], ...classes, ['none', 'استثناء']].map(([k, t]) => `<button class="chipb ${st.cls === k ? 'on' : ''}" data-c="${k}">${esc(t)}</button>`).join('')}</div>` : ''}
              <div class="pick-list">${rows.map(m => `<label class="prow"><input type="checkbox" data-m="${m.id}" ${st.pool.has(m.id) ? 'checked' : ''}><span class="avatar">${m.photo ? `<img src="${m.photo}" alt="">` : initial(m.name)}</span><span class="nm">${esc(m.name)}<small>${esc(m.className || 'استثناء')} • تفاعل ${m.score}</small></span></label>`).join('') || '<p class="sub">لا نتائج</p>'}</div></section>
            <section class="card sect-card"><h3>2) كم شخص تختار؟</h3><div class="row"><div class="stepper"><button data-n="-1" aria-label="أقل">−</button><b>${st.count}</b><button data-n="1" aria-label="أكثر">+</button></div><button class="btn glass sm" data-nall>الكل (${st.pool.size})</button></div></section>
            <section class="card sect-card"><h3>3) طريقة السحب</h3><div class="dgrid"><button class="dcard ${st.method === 'wheel' ? 'on' : ''}" data-mt="wheel"><span class="qic" style="background:var(--g-pink)">${icon('sparkle', 24)}</span><b>عجلة الحظ</b></button><button class="dcard ${st.method === 'box' ? 'on' : ''}" data-mt="box"><span class="qic" style="background:var(--g-sky)">${icon('gift', 24)}</span><b>غيرها</b><small>صندوق الأسماء ثلاثي الأبعاد</small></button></div></section>
            <button class="btn block lg" data-go ${st.pool.size ? '' : 'disabled'}>ابدأ السحب</button></div>`;
          $('[data-b]', v).onclick = home;
          $('#q', v).oninput = e => { st.q = e.target.value; const pos = e.target.selectionStart; draw(); const i = $('#q', v); i.focus(); i.setSelectionRange(pos, pos); };
          $$('[data-p]', v).forEach(b => b.onclick = () => {
            const by = [...all].sort((a, c) => c.score - a.score || a.name.localeCompare(c.name, 'ar'));
            const p = b.dataset.p; st.pool = new Set(p === 'all' ? all.map(m => m.id) : p === 'top' ? by.slice(0, st.preset).map(m => m.id) : p === 'low' ? by.slice(-st.preset).map(m => m.id) : []); draw();
          });
          $$('[data-s]', v).forEach(b => b.onclick = () => { st.preset = Math.max(1, Math.min(all.length, st.preset + +b.dataset.s)); draw(); });
          $$('[data-c]', v).forEach(b => b.onclick = () => { st.cls = b.dataset.c; draw(); });
          $$('[data-m]', v).forEach(i => i.onchange = () => { i.checked ? st.pool.add(i.dataset.m) : st.pool.delete(i.dataset.m); const sc = $('h3 .tag-pill', v); draw(); });
          $$('[data-n]', v).forEach(b => b.onclick = () => { st.count = Math.max(1, Math.min(st.pool.size || 1, st.count + +b.dataset.n)); draw(); });
          $('[data-nall]', v).onclick = () => { st.count = Math.max(1, st.pool.size); draw(); };
          $$('[data-mt]', v).forEach(b => b.onclick = () => { st.method = b.dataset.mt; draw(); });
          $('[data-go]', v).onclick = () => { if (!st.pool.size) return; run(all); };
          const sp = v.querySelector('.pick-list'); if (sp && st.scroll) sp.scrollTop = st.scroll;
        };
        draw();
      };

      /* ---------- the draw ---------- */
      const run = all => {
        const byId = Object.fromEntries(all.map(m => [m.id, m]));
        let left = [...st.pool], picks = [], busy = false;
        const total = Math.min(st.count, left.length);
        const finish = () => {
          const names = picks.map(id => byId[id].name);
          v.innerHTML = `<div class="col" style="gap:16px;align-items:stretch"><div class="result card center"><span class="qic" style="background:var(--g-green);margin-inline:auto">${icon('check', 26)}</span><h2>${esc(st.item)}</h2><p class="sub">النتيجة</p><div class="res-list">${names.map((n, i) => `<div class="res-name" style="animation-delay:${i * .15}s"><i>${i + 1}</i>${esc(n)}</div>`).join('')}</div></div>
            <button class="btn green block lg" data-save>${icon('check', 18)} حفظ في السجل</button><button class="btn glass block" data-again>إعادة السحب</button><button class="link" data-home>إلغاء والعودة</button></div>`;
          $('[data-save]', v).onclick = () => { try { G.saveDraw(sid, { kind: st.kind, item: st.item, picks, method: st.method, pool: st.pool.size }); toast('تم الحفظ في السجل', 'ok'); home(); } catch (e) { toast(e.message, 'bad'); } };
          $('[data-again]', v).onclick = () => run(all); $('[data-home]', v).onclick = home;
        };
        const shell = () => {
          v.innerHTML = `<div class="col" style="gap:14px;align-items:stretch"><div class="row sb"><button class="link" data-b>‹ رجوع للإعداد</button><span class="tag-pill" id="prog"></span></div><h2 class="center">${esc(st.item)}</h2><div id="stage"></div><div class="chips" id="got" style="justify-content:center"></div><div class="col" style="gap:8px"><button class="btn lg" id="spin"></button><button class="btn glass sm" id="rest" hidden>اسحب الباقي دفعة واحدة</button></div></div>`;
          $('[data-b]', v).onclick = () => setup(st.kind, st.item);
        };
        const upd = () => { $('#prog', v).textContent = `${picks.length} من ${total}`; $('#got', v).innerHTML = picks.map(id => `<span class="tag-pill green">${esc(short(byId[id].name))}</span>`).join(''); $('#rest', v).hidden = !(total - picks.length > 1 && picks.length >= 1); };
        const take = id => { picks.push(id); left = left.filter(x => x !== id); upd(); if (picks.length >= total) setTimeout(finish, 900); };
        const rest = () => { const r = G.shuffle(left).slice(0, total - picks.length); picks.push(...r); finish(); };
        shell();
        if (st.method === 'wheel') wheel($('#stage', v), $('#spin', v), () => left, id => byId[id].name, take, () => busy, f => { busy = f; }); else box($('#stage', v), $('#spin', v), () => left, id => byId[id].name, take, () => busy, f => { busy = f; });
        $('#rest', v).onclick = rest; upd();
      };
      home();
    }
  });
}

/* ---- lucky wheel ---- */
function wheel(stage, btn, getLeft, nameOf, take, isBusy, setBusy) {
  let R = 0;
  const build = () => {
    const ids = getLeft(), n = ids.length, a = 360 / n, r = 150;
    const pt = (deg, rad) => { const t = (deg - 90) * Math.PI / 180; return [(rad * Math.cos(t)).toFixed(2), (rad * Math.sin(t)).toFixed(2)]; };
    const fs = n <= 8 ? 15 : n <= 16 ? 11 : 8, cut = n <= 8 ? 14 : n <= 16 ? 11 : 9;
    const segs = ids.map((id, i) => { const [x1, y1] = pt(i * a, r), [x2, y2] = pt((i + 1) * a, r), c = (i + .5) * a;
      const nm = short(nameOf(id)); const label = nm.length > cut ? nm.slice(0, cut - 1) + '…' : nm;
      const path = n === 1 ? `<circle r="${r}" fill="hsl(${HUES[0]} 70% 52%)"/>` : `<path d="M0 0 L${x1} ${y1} A${r} ${r} 0 ${a > 180 ? 1 : 0} 1 ${x2} ${y2}Z" fill="hsl(${HUES[i % HUES.length]} ${i % 2 ? 62 : 72}% ${i % 2 ? 46 : 54}%)" stroke="rgba(255,255,255,.7)" stroke-width="1.5"/>`;
      const flip = c > 180, tf = flip ? `rotate(${c + 90}) translate(${-r * .93},0)` : `rotate(${c - 90}) translate(${r * .93},0)`;
      return `${path}<text transform="${tf}" text-anchor="${flip ? 'start' : 'end'}" font-size="${fs}" fill="#fff" font-weight="700" dominant-baseline="middle" style="direction:ltr;unicode-bidi:plaintext">${esc(label)}</text>`; }).join('');
    stage.innerHTML = `<div class="wheel-wrap"><div class="pointer"></div><svg viewBox="-160 -160 320 320" class="wheel" style="transform:rotate(${R}deg)" aria-label="عجلة الحظ"><circle r="157" fill="#1b2140"/>${segs}<circle r="22" fill="#fff" stroke="#1b2140" stroke-width="4"/></svg></div>`;
    return ids;
  };
  let ids = build(); btn.textContent = 'لفّ العجلة';
  btn.onclick = async () => {
    if (isBusy() || !ids.length) return; setBusy(true); btn.disabled = true;
    const i = G.randInt(ids.length), a = 360 / ids.length, c = (i + .5) * a;
    R += 360 * 6 + (((360 - c - (R % 360)) % 360) + 360) % 360;
    const w = $('.wheel', stage); w.style.transition = 'transform 4.6s cubic-bezier(.12,.62,.08,1)'; w.style.transform = `rotate(${R}deg)`;
    await sleep(4800); const won = ids[i]; take(won);
    toastWin(nameOf(won)); await sleep(1100);
    if (getLeft().length) { const w2 = $('.wheel', stage); R = R % 360; if (w2) { w2.style.transition = 'none'; } ids = build(); btn.textContent = 'لفّة جديدة'; btn.disabled = false; setBusy(false); }
  };
}
function toastWin(n) { toast('🎉 ' + n, 'ok'); }

/* ---- 3D names box ---- */
function box(stage, btn, getLeft, nameOf, take, isBusy, setBusy) {
  const paint = () => {
    const ids = getLeft().slice(0, 28);
    stage.innerHTML = `<div class="box3d"><div class="box"><div class="back"></div><div class="papers">${ids.map(() => `<i class="paper" style="left:${6 + G.randInt(78)}%;top:${28 + G.randInt(55)}%;--r:${G.randInt(80) - 40}deg;--d:${G.randInt(40) / 100}s"></i>`).join('')}</div><div class="hand" aria-hidden="true">${icon('up', 34)}</div><div class="glass"></div><div class="lid"></div></div><div class="slip" hidden><div class="slip-in"><span></span></div></div></div>`;
  };
  paint(); btn.textContent = 'لفّ الأسماء';
  btn.onclick = async () => {
    const ids = getLeft(); if (isBusy() || !ids.length) return; setBusy(true); btn.disabled = true;
    const bx = $('.box3d', stage); bx.classList.add('spinning'); await sleep(2200); bx.classList.remove('spinning');
    const won = ids[G.randInt(ids.length)], slip = $('.slip', stage); $('.slip-in span', stage).textContent = nameOf(won); slip.hidden = false; slip.classList.add('out'); await sleep(2200);
    take(won); toastWin(nameOf(won)); await sleep(1200);
    if (getLeft().length) { paint(); btn.disabled = false; btn.textContent = 'لفّة جديدة'; setBusy(false); }
  };
}
