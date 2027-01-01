// Small visual helpers for statistics: progress ring, trend arrow, ratio bar, horizontal bar.
const clamp = n => Math.max(0, Math.min(100, Math.round(+n || 0)));
export function ring(pct, { label = '', sub = '', color = 'var(--primary)', size = 96 } = {}) {
  const p = clamp(pct), r = 40, c = 2 * Math.PI * r;
  return `<div class="vz-ring" style="width:${size}px"><svg viewBox="0 0 100 100" role="img" aria-label="${label} ${p}%"><circle cx="50" cy="50" r="${r}" class="vz-bg"/><circle cx="50" cy="50" r="${r}" class="vz-fg" style="stroke:${color};stroke-dasharray:${(c * p / 100).toFixed(1)} ${c.toFixed(1)}" transform="rotate(-90 50 50)"/></svg><b>${p}%</b></div>${label ? `<div class="vz-cap"><b>${label}</b>${sub ? `<small>${sub}</small>` : ''}</div>` : ''}`;
}
export const ringBox = (pct, o) => `<div class="vz-box">${ring(pct, o)}</div>`;
export function arrow(delta, unit = '%') {
  if (delta == null || isNaN(delta)) return '<span class="vz-ar flat">—</span>';
  const d = Math.round(delta), cls = d > 0 ? 'up' : d < 0 ? 'down' : 'flat';
  return `<span class="vz-ar ${cls}"><svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round">${d > 0 ? '<path d="M12 19V5M5 12l7-7 7 7"/>' : d < 0 ? '<path d="M12 5v14M5 12l7 7 7-7"/>' : '<path d="M5 12h14"/>'}</svg>${Math.abs(d)}${unit}</span>`;
}
export function ratio(items) {
  const tot = items.reduce((s, i) => s + (+i.v || 0), 0) || 1;
  return `<div class="vz-ratio"><div class="vz-rb">${items.map(i => `<i style="width:${(+i.v || 0) / tot * 100}%;background:${i.color}"></i>`).join('')}</div><div class="vz-rl">${items.map(i => `<span><em style="background:${i.color}"></em>${i.label} <b>${i.v}</b> <small>${Math.round((+i.v || 0) / tot * 100)}%</small></span>`).join('')}</div></div>`;
}
export const hbar = (pct, color = 'var(--primary)') => `<div class="vz-hb"><i style="width:${clamp(pct)}%;background:${color}"></i></div>`;
