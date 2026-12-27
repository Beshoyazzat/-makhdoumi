// Developer preview: builds a throw-away demo account + demo service on a separate store (never touches real accounts).
import * as DB from './db.js';
import * as A from './auth.js';
import * as S from './services.js';
import * as P from './people.js';
import { uid } from '../core/util.js';

export async function run() {
  const choice = sessionStorage.getItem('dev_seed') || 'none';
  const d = DB.get();
  Object.keys(d).forEach(k => { if (Array.isArray(d[k])) d[k].length = 0; });
  d.platform = undefined; d.otp = null; d.attempts = {};
  try { localStorage.removeItem('aripsalin.upd' + DB.NSX); } catch { /* ignore */ }
  DB.sessionStore.del();
  // platform settings come from the real store (plans, locks, ads, contacts, update, free-message count)
  let real = {}; try { real = (JSON.parse(localStorage.getItem('aripsalin.v1') || '{}').platform) || {}; } catch { /* ignore */ }
  const pl = JSON.parse(JSON.stringify(real));
  Object.assign(pl, { subs: [], threads: [], aiUsage: {}, adViews: {} });
  d.platform = pl;
  await A.signup({ name: 'مستخدم تجريبي وهمي', phone: '01046281735', password: 'Demo12345x', confirm: 'Demo12345x' });
  await S.createService({ name: 'خدمة تجريبية', church: 'كنيسة تجريبية', stage: 'ثانوي', days: ['الجمعة'] });
  const sid = S.currentService().id;
  P.saveClass(sid, { name: 'فصل أولى ثانوي', servants: [{ name: 'مينا سمير جرجس', role: 'servant' }, { name: 'مارك أشرف فوزي', role: 'assistant' }] });
  const cls = P.listClasses(sid)[0];
  ['مينا سمير جرجس', 'كيرلس ماهر عادل', 'مارك أشرف فوزي', 'بيتر وليم نبيل'].forEach((n, i) => P.saveMember(sid, { name: n, phone: '0115283' + (9140 + i), parentPhone: '', address: 'شارع الكنيسة، القاهرة', classId: cls.id, birthday: '' }));
  if (choice !== 'none') { const plan = pl.plans.find(p => p.id === choice); if (plan) pl.subs.push({ id: uid(), serviceId: sid, planId: plan.id, grantedAt: Date.now(), until: Date.now() + plan.days * 864e5 }); }
  DB.commit();
}
