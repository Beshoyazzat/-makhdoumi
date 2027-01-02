// Plans UI shown to users: green plan cards, and the sheet opened when a locked card is tapped.
import { esc } from './util.js';
import { icon } from './icons.js';
import { sheet, closeSheet } from './ui.js';
import * as Svc from '../data/services.js';
import * as Pl from '../data/platform.js';
import { CARDS } from './cards.js';

const names = p => p.all ? 'كل الميزات' : p.cards.map(k => (CARDS.find(c => c.key === k) || { title: k }).title).join('، ');
export function planCards(plans, { serviceName = '', current = '' } = {}) {
  if (!plans.length) return '<p class="sub">لم تُضَف باقات بعد.</p>';
  const c = Pl.getContacts();
  return `<div class="plans">${plans.map(p => {
    const msg = `السلام عليكم، أريد الاشتراك في باقة «${p.name}»${serviceName ? ' لخدمة ' + serviceName : ''}.`;
    return `<article class="plan ${p.badge ? 'hot' : ''}">
      <header class="plan-h"><span class="plan-ic">${icon('gem', 20)}</span><h4>${esc(p.name)}</h4>${p.badge ? `<span class="plan-badge">${esc(p.badge)}</span>` : ''}</header>
      <div class="plan-p">${p.price ? `<b>${esc(p.price)}</b>` : '<b>بدون سعر</b>'}${p.oldPrice ? `<s>${esc(p.oldPrice)}</s>` : ''}<small>${Pl.planLen(p) ? 'لمدة ' + Pl.planLen(p) : ''}</small></div>
      ${p.desc ? `<p class="plan-d">${esc(p.desc)}</p>` : ''}
      <div class="plan-f">${p.all ? `<span>${icon('check', 12)} كل الميزات</span>` : p.cards.map(k => `<span>${icon('check', 12)} ${esc((CARDS.find(x => x.key === k) || { title: k }).title)}</span>`).join('')}</div>
      ${c.whatsapp ? `<a class="plan-btn" target="_blank" rel="noopener" href="${Pl.waLink(c.whatsapp, msg)}">${icon('msg', 16)} اشترك في هذه الباقة</a>` : ''}
    </article>`; }).join('')}</div>`;
}
export function paywall(key, serviceName = '') {
  const k = CARDS.find(c => c.key === key), plans = Pl.listPlans().filter(p => p.all || p.cards.includes(key)), c = Pl.getContacts(), cp = Pl.cardPrice(key);
  const title = k ? k.title : 'ميزة مدفوعة'; const cs = Svc.currentService(), ex = cs ? Pl.expiredFor(key, cs.id) : null;
  const msg = `السلام عليكم، أريد الاشتراك في كارت «${title}»${serviceName ? ' لخدمة ' + serviceName : ''}${cp ? ' بسعر ' + cp.price + (cp.period ? ' (' + cp.period + ')' : '') : ''}.`;
  const s = sheet(`<div class="pw">
    <div class="pw-top"><span class="pw-lock">${icon('lock', 26)}</span><h3>${esc(title)}</h3><p>${ex ? 'انتهى اشتراكك (' + esc(ex.planName) + ') بتاريخ ' + new Date(ex.until).toLocaleDateString('ar-EG-u-nu-latn') + '. محتاج تجدّد الاشتراك لإعادة فتح هذه الميزة.' : 'هذه الميزة متاحة للمشتركين فقط.'}</p>${cp ? `<div class="plan-p" style="justify-content:center"><b>${esc(cp.price)}</b><small>${esc(cp.period || '')}</small></div>` : ''}</div>
    ${c.whatsapp ? `<a class="plan-btn" target="_blank" rel="noopener" href="${Pl.waLink(c.whatsapp, msg)}">${icon('msg', 16)} ${ex ? 'جدّد عبر واتساب' : 'اشترك عبر واتساب'}</a>` : '<p class="hint" style="text-align:center">رقم الاشتراك لم يُضَف بعد.</p>'}
    ${plans.length ? `<h4 style="margin:14px 0 6px">باقات تشمل هذا الكارت</h4>${planCards(plans, { serviceName })}` : ''}
    <button class="btn glass block" data-ok>إغلاق</button></div>`);
  s.el.querySelector('[data-ok]').onclick = closeSheet;
}
