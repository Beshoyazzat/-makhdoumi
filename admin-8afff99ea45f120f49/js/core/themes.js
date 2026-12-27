// Seasonal decorations laid over the screens (never block taps). The developer picks the occasion and which pieces show.
import * as Pl from '../data/platform.js';

export const TEMPLATES = {
  christmas: { name: 'عيد الميلاد المجيد', greeting: 'ميلاد مجيد وكل سنة وإنتم طيبين', pieces: { snow: 'الثلج المتساقط', lights: 'أضواء الزينة', santa: 'بابا نويل', tree: 'شجرة الميلاد', star: 'نجمة بيت لحم', greeting: 'عبارة التهنئة' } },
  easter: { name: 'عيد القيامة المجيد', greeting: 'المسيح قام. بالحقيقة قام', pieces: { curtains: 'ستارة سوداء من الجانبين', cross: 'صليب منير', rays: 'أشعة النور', greeting: 'عبارة التهنئة' } },
};
export const defaultPieces = key => Object.fromEntries(Object.keys(TEMPLATES[key].pieces).map(k => [k, true]));

const rnd = (a, b) => a + Math.random() * (b - a);
const BULBS = ['#ff4d4d', '#ffd24d', '#4dd2ff', '#6bff8a', '#ff8ad8'];
function build(t) {
  const on = k => t.pieces && t.pieces[k];
  let h = '';
  if (t.key === 'christmas') {
    if (on('snow')) h += `<div class="fx-snow">${Array.from({ length: 24 }, () => `<i style="left:${rnd(0, 100).toFixed(1)}%;font-size:${rnd(8, 18).toFixed(0)}px;animation-duration:${rnd(7, 15).toFixed(1)}s;animation-delay:-${rnd(0, 14).toFixed(1)}s;--dx:${rnd(-30, 30).toFixed(0)}px">❄</i>`).join('')}</div>`;
    if (on('lights')) h += `<div class="fx-lights"><svg viewBox="0 0 400 40" preserveAspectRatio="none" aria-hidden="true"><path d="M0,6 Q50,30 100,10 T200,10 T300,10 T400,8" fill="none" stroke="#2b2b2b" stroke-width="1.5"/></svg>${Array.from({ length: 12 }, (_, i) => `<b style="left:${(i + .5) * 8.33}%;top:${[16, 24, 12, 22, 14, 24, 12, 22, 14, 24, 12, 20][i]}px;background:${BULBS[i % 5]};animation-delay:${(i % 5) * .35}s;color:${BULBS[i % 5]}"></b>`).join('')}</div>`;
    if (on('star')) h += `<div class="fx-star"><span>✦</span></div>`;
    if (on('santa')) h += `<div class="fx-santa"><span>🎅</span><small>🎁</small></div>`;
    if (on('tree')) h += `<div class="fx-tree"><span>🎄</span></div>`;
  } else if (t.key === 'easter') {
    if (on('rays')) h += `<div class="fx-rays"></div>`;
    if (on('curtains')) { const d = '<svg viewBox="0 0 100 300" preserveAspectRatio="none" aria-hidden="true"><defs><linearGradient id="cg" x1="0" x2="1"><stop offset="0" stop-color="#000"/><stop offset=".5" stop-color="#1a1a1f"/><stop offset="1" stop-color="#050505"/></linearGradient></defs><path d="M0,0 H100 C98,70 58,95 68,160 C78,215 36,255 0,300 Z" fill="url(#cg)"/><path d="M20,0 C24,80 12,140 8,220 M45,0 C50,70 34,130 40,200 M70,0 C76,50 60,100 64,150" stroke="#2c2c34" stroke-width="1.2" fill="none"/></svg>'; h += `<div class="fx-curt l">${d}</div><div class="fx-curt r">${d}</div>`; }
    if (on('cross')) h += `<div class="fx-cross"><span>✝</span></div>`;
  }
  if (on('greeting') && t.greeting) h += `<div class="fx-greet ${t.key}"><span>${String(t.greeting).replace(/[<>&]/g, '')}</span></div>`;
  return h;
}

let sig = '';
export function mountFx(themes) {
  const s = JSON.stringify(themes.map(t => [t.id, t.key, t.pieces, t.greeting]));
  if (s === sig && document.getElementById('fx')) return; sig = s;
  let el = document.getElementById('fx'); if (el) el.remove();
  if (!themes.length) return;
  el = document.createElement('div'); el.id = 'fx'; el.setAttribute('aria-hidden', 'true');
  el.innerHTML = themes.map(t => `<div class="fx-theme fx-${t.key}">${build(t)}</div>`).join('');
  document.body.appendChild(el);
  setTimeout(() => el.querySelectorAll('.fx-greet').forEach(g => g.classList.add('gone')), 6500);
}
export function applyThemes() {
  try {
    if (document.documentElement.classList.contains('devmode')) { const e = document.getElementById('fx'); if (e && !e.dataset.pv) { e.remove(); sig = ''; } return; }
    const list = Pl.activeThemes().map(t => ({ ...t, pieces: t.pieces || defaultPieces(t.key) }));
    const e = document.getElementById('fx'); if (e && e.dataset.pv) return;
    mountFx(list);
  } catch { /* themes are optional */ }
}
// Developer preview: show a theme for a few seconds over any page
export function previewTheme(t) {
  const e = document.getElementById('fx'); if (e) e.remove(); sig = '';
  const el = document.createElement('div'); el.id = 'fx'; el.dataset.pv = '1'; el.setAttribute('aria-hidden', 'true');
  el.innerHTML = `<div class="fx-theme fx-${t.key}">${build({ ...t, pieces: t.pieces || defaultPieces(t.key) })}</div>`; document.body.appendChild(el);
  setTimeout(() => { el.remove(); sig = ''; }, 9000);
}
