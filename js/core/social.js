// Round logo buttons for the contact page (the developer only types the link; the user sees only the logo).
export const KINDS = { facebook: 'فيسبوك', instagram: 'إنستجرام', youtube: 'يوتيوب', tiktok: 'تيك توك', x: 'إكس', telegram: 'تيليجرام', whatsapp: 'واتساب', website: 'موقع' };
const bg = { facebook: '#1877f2', youtube: '#ff0000', tiktok: '#111', x: '#111', telegram: '#229ed9', whatsapp: '#25d366', website: '#5b6478' };
const W = '#fff';
const mark = {
  facebook: `<path d="M33 52V32h6l1-8h-7v-5c0-2.3.8-3.8 4-3.8H40V8.1C39.3 8 37.2 8 34.9 8 30 8 27 11 27 16.5V24h-6v8h6v20z" fill="${W}" transform="translate(5 -2) scale(.95)"/>`,
  instagram: `<rect x="17" y="17" width="26" height="26" rx="8" fill="none" stroke="${W}" stroke-width="3"/><circle cx="30" cy="30" r="6.5" fill="none" stroke="${W}" stroke-width="3"/><circle cx="37.5" cy="22.5" r="1.9" fill="${W}"/>`,
  youtube: `<path d="M24 21l16 9-16 9z" fill="${W}"/>`,
  tiktok: `<path d="M33 16v17a5.5 5.5 0 1 1-5-5.5M33 16c.6 4 3 6.5 7 7" fill="none" stroke="${W}" stroke-width="3.4" stroke-linecap="round"/>`,
  x: `<path d="M19 18l22 24M41 18L19 42" stroke="${W}" stroke-width="3.6" stroke-linecap="round"/>`,
  telegram: `<path d="M17 29.5l25-10-4 22-7-5-4 4-1-7 11-10-14 8z" fill="${W}"/>`,
  whatsapp: `<path d="M30 16a14 14 0 0 0-12 21l-2 8 8-2a14 14 0 1 0 6-27z" fill="none" stroke="${W}" stroke-width="3"/><path d="M25 24c0 6 5 11 11 11l2-3-4-2-2 2c-2-1-4-3-5-5l2-2-2-4z" fill="${W}"/>`,
  website: `<circle cx="30" cy="30" r="13" fill="none" stroke="${W}" stroke-width="3"/><path d="M17 30h26M30 17c-6 7-6 19 0 26M30 17c6 7 6 19 0 26" fill="none" stroke="${W}" stroke-width="2.5"/>`
};
export function socialIcon(kind) {
  const defs = kind === 'instagram' ? '<defs><linearGradient id="ig" x1="0" y1="1" x2="1" y2="0"><stop offset="0" stop-color="#feda75"/><stop offset=".35" stop-color="#fa7e1e"/><stop offset=".65" stop-color="#d62976"/><stop offset="1" stop-color="#4f5bd5"/></linearGradient></defs>' : '';
  return `<svg viewBox="0 0 60 60" aria-hidden="true">${defs}<rect width="60" height="60" fill="${kind === 'instagram' ? 'url(#ig)' : bg[kind] || bg.website}"/>${mark[kind] || mark.website}</svg>`;
}
export const safeUrl = u => { const s = String(u || '').trim(); return /^https?:\/\//i.test(s) ? s : ''; };
