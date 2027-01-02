// Background library: records come from the developer (platform.backgrounds).
// cssFor(b)  -> value for --bg-img.   mountFx(host, b, opts) -> animated layer (canvas particles / css drift).
export const CATS = [['all', 'الكل'], ['colors', 'ألوان'], ['feasts', 'أعياد ومناسبات'], ['church', 'كنسي'], ['nature', 'طبيعة'], ['motion', 'حركة']];
export const ANIMS = [['none', 'بدون حركة'], ['drift', 'تدرّج متحرك'], ['snow', 'ثلج'], ['stars', 'نجوم'], ['bubbles', 'فقاعات'], ['crosses', 'صلبان'], ['sparkle', 'لمعان'], ['petals', 'بتلات']];
const hex = c => /^#[0-9a-f]{6}$/i.test(c || '') ? c : '#1a2a4a';
const safeImg = u => /^https:\/\/[^\s"'()]+$/.test(u || '') ? u : '';

export function cssFor(b) {
  if (!b) return 'none';
  if (b.kind === 'image' && safeImg(b.src)) return `linear-gradient(rgba(10,16,32,.30),rgba(10,16,32,.30)),url("${safeImg(b.src)}") center/cover fixed`;
  if (b.kind === 'gradient') return `linear-gradient(${Math.round(+b.angle || 160)}deg,${hex(b.c1)},${hex(b.c2)})`;
  return `linear-gradient(${hex(b.c1)},${hex(b.c1)})`;
}
const reduce = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

export function mountFx(host, b, { interactive = false, max = 60, fps = 30 } = {}) {
  const anim = b && b.anim || 'none';
  const wrap = document.createElement('div'); wrap.className = 'bgfx-layer'; host.appendChild(wrap);
  if (anim === 'drift') {
    wrap.style.cssText = `position:absolute;inset:0;background:linear-gradient(120deg,${hex(b.c1)},${hex(b.c2)},${hex(b.c1)});background-size:300% 300%;animation:bgdrift 14s ease-in-out infinite`;
    if (reduce()) wrap.style.animation = 'none';
  }
  const PART = ['snow', 'stars', 'bubbles', 'crosses', 'sparkle', 'petals'];
  let raf = 0, cv = null, alive = true, ptr = null;
  if (PART.includes(anim) && !reduce()) {
    cv = document.createElement('canvas'); cv.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;touch-action:none'; wrap.appendChild(cv);
    const cx = cv.getContext('2d'); let W = 0, H = 0, dpr = Math.min(2, devicePixelRatio || 1);
    const size = () => { const r = host.getBoundingClientRect(); W = Math.max(50, r.width); H = Math.max(50, r.height); cv.width = W * dpr; cv.height = H * dpr; cx.setTransform(dpr, 0, 0, dpr, 0, 0); };
    size(); const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(size) : null; if (ro) ro.observe(host);
    const n = Math.min(max, Math.round(W * H / 9000) + 14);
    const mk = (init) => ({ x: Math.random() * W, y: init ? Math.random() * H : -10, r: 1.5 + Math.random() * 3.5, v: 18 + Math.random() * 40, ph: Math.random() * 6.28, vx: 0, vy: 0, tw: Math.random() * 6.28 });
    const ps = Array.from({ length: n }, () => mk(true));
    if (anim === 'bubbles') ps.forEach(p => { p.y = H + Math.random() * H * .3; p.r = 4 + Math.random() * 10; });
    const col = { snow: '#ffffff', stars: '#ffe9a8', bubbles: '#bfe6ff', crosses: '#f0cf7a', sparkle: '#fff3c4', petals: '#ffb7c9' }[anim];
    if (interactive) {
      const pos = e => { const r = host.getBoundingClientRect(); ptr = { x: e.clientX - r.left, y: e.clientY - r.top }; };
      cv.addEventListener('pointerdown', e => { cv.setPointerCapture && cv.setPointerCapture(e.pointerId); pos(e); });
      cv.addEventListener('pointermove', pos);
      cv.addEventListener('pointerleave', () => { ptr = null; }); cv.addEventListener('pointerup', () => { ptr = null; });
    }
    let last = performance.now(), acc = 0;
    const draw = t => {
      if (!alive) return; raf = requestAnimationFrame(draw);
      if (document.hidden) { last = t; return; }
      const dt = Math.min(0.1, (t - last) / 1000); last = t; acc += dt; if (acc < 1 / fps) return; const d = acc; acc = 0;
      cx.clearRect(0, 0, W, H);
      if (ptr) { const g = cx.createRadialGradient(ptr.x, ptr.y, 0, ptr.x, ptr.y, 90); g.addColorStop(0, 'rgba(255,255,255,.28)'); g.addColorStop(1, 'rgba(255,255,255,0)'); cx.fillStyle = g; cx.fillRect(ptr.x - 90, ptr.y - 90, 180, 180); }
      cx.fillStyle = col; cx.strokeStyle = col;
      for (const p of ps) {
        const dir = anim === 'bubbles' ? -1 : 1;
        if (anim === 'stars' || anim === 'sparkle') { p.tw += d * 3; } else { p.y += dir * p.v * d + p.vy * d; p.x += Math.sin(p.ph + p.y / 60) * 14 * d + p.vx * d; }
        if (ptr) { const dx = p.x - ptr.x, dy = p.y - ptr.y, q = Math.hypot(dx, dy) || 1; if (q < 110) { const f = (110 - q) / 110 * 240; p.vx += dx / q * f * d; p.vy += dy / q * f * d; } }
        p.vx *= 0.92; p.vy *= 0.92;
        if (p.y > H + 12 || p.y < -30 || p.x < -20 || p.x > W + 20) { const np = mk(false); if (anim === 'bubbles') { np.y = H + 10; np.r = 4 + Math.random() * 10; } Object.assign(p, np); }
        if (anim === 'stars' || anim === 'sparkle') {
          const a = .25 + .75 * Math.abs(Math.sin(p.tw)); cx.globalAlpha = a; const s = p.r * (anim === 'sparkle' ? 1.4 : 1);
          if (anim === 'sparkle') { cx.beginPath(); cx.moveTo(p.x, p.y - s * 2); cx.lineTo(p.x + s * .5, p.y - s * .5); cx.lineTo(p.x + s * 2, p.y); cx.lineTo(p.x + s * .5, p.y + s * .5); cx.lineTo(p.x, p.y + s * 2); cx.lineTo(p.x - s * .5, p.y + s * .5); cx.lineTo(p.x - s * 2, p.y); cx.lineTo(p.x - s * .5, p.y - s * .5); cx.closePath(); cx.fill(); }
          else { cx.beginPath(); cx.arc(p.x, p.y, s * .7, 0, 6.28); cx.fill(); }
        } else if (anim === 'bubbles') { cx.globalAlpha = .55; cx.lineWidth = 1.5; cx.beginPath(); cx.arc(p.x, p.y, p.r, 0, 6.28); cx.stroke(); }
        else if (anim === 'crosses') { cx.globalAlpha = .6; cx.lineWidth = 2; const s = p.r * 1.6; cx.beginPath(); cx.moveTo(p.x, p.y - s); cx.lineTo(p.x, p.y + s * 1.2); cx.moveTo(p.x - s * .7, p.y - s * .2); cx.lineTo(p.x + s * .7, p.y - s * .2); cx.stroke(); }
        else if (anim === 'petals') { cx.globalAlpha = .7; cx.beginPath(); cx.ellipse(p.x, p.y, p.r * 1.5, p.r * .8, p.ph + p.y / 40, 0, 6.28); cx.fill(); }
        else { cx.globalAlpha = .85; cx.beginPath(); cx.arc(p.x, p.y, p.r, 0, 6.28); cx.fill(); }
      }
      cx.globalAlpha = 1;
    };
    raf = requestAnimationFrame(draw);
    wrap._ro = ro;
  }
  return { el: wrap, destroy() { alive = false; cancelAnimationFrame(raf); if (wrap._ro) wrap._ro.disconnect(); wrap.remove(); } };
}

/* whole-app layer behind the screens (used for the chosen library background) */
let appFx = null;
/* decorative items placed by the developer (emoji or small images), positioned as fractions of the host */
export function mountItems(host, items, { editable = false } = {}) {
  host.querySelectorAll(':scope > .bgi').forEach(n => n.remove());
  for (const it of (items || [])) {
    const el = document.createElement('div'); el.className = 'bgi'; el.dataset.id = it.id;
    el.style.cssText = `position:absolute;left:${(it.x * 100).toFixed(2)}%;top:${(it.y * 100).toFixed(2)}%;width:${(it.size * 100).toFixed(1)}%;transform:translate(-50%,-50%);pointer-events:${editable ? 'auto' : 'none'};${editable ? 'cursor:grab;touch-action:none;' : ''}line-height:1;text-align:center;user-select:none`;
    if (it.kind === 'image') { const im = document.createElement('img'); im.src = it.src; im.alt = ''; im.draggable = false; im.style.cssText = 'width:100%;height:auto;display:block'; el.appendChild(im); }
    else { el.textContent = it.src; el.style.fontSize = `${Math.max(12, it.size * (host.clientWidth || 390))}px`; el.style.width = 'auto'; }
    host.appendChild(el);
  }
}
export function setAppBackground(b) {
  if (appFx) { appFx.destroy(); appFx = null; }
  const old = document.getElementById('bgfx'); if (old) old.remove();
  const items = b && Array.isArray(b.items) ? b.items : [];
  const hasFx = b && b.anim && b.anim !== 'none';
  if (!hasFx && !items.length) return;
  const host = document.createElement('div'); host.id = 'bgfx'; host.setAttribute('aria-hidden', 'true'); document.body.appendChild(host);
  if (items.length) { mountItems(host, items); }
  if (hasFx) appFx = mountFx(host, b, { max: 36, fps: 24 });
}

/* mini preview card: static look of a background */
export const swatchCss = b => cssFor(b).replace(' fixed', '');
