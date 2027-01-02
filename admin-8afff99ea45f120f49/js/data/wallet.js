// «فلوس خدمتي»: every call goes to the database functions, which check role, password, balance and write the immutable ledger.
import { client } from './cloud.js';
const MSG = {
  forbidden: 'ليست لديك صلاحية لهذا الإجراء', wrong_password: 'كلمة المرور غير صحيحة', locked: 'تم إيقاف المحاولات مؤقتاً بسبب كثرة الأخطاء. حاول بعد 10 دقائق',
  no_password: 'لم يتم إعداد كلمة مرور فلوس خدمتي بعد', weak_password: 'كلمة المرور يجب أن تكون 6 أحرف على الأقل', invalid_amount: 'اكتب مبلغاً صحيحاً (حتى خانتين عشريتين)',
  invalid_person: 'اكتب اسم الشخص (حرفان على الأقل)', invalid_note: 'الملاحظات طويلة جداً', insufficient: 'الرصيد غير كافٍ لإتمام السحب', not_member: 'هذا الشخص ليس عضواً في الخدمة'
};
export const available = () => !!client();
async function call(fn, args) {
  const sb = client(); if (!sb) throw Object.assign(new Error('هذه الخدمة تحتاج اتصالاً بالإنترنت'), { user: true });
  const r = await sb.rpc(fn, args);
  if (r.error) throw Object.assign(new Error('تعذر الاتصال بالإنترنت، حاول مرة أخرى'), { user: true });
  const d = r.data || {}; if (d.error) throw Object.assign(new Error(MSG[d.error] || 'تعذر تنفيذ العملية'), { user: true, code: d.error, data: d });
  return d;
}
export const status = sid => call('wallet_status', { sid });
export const open = (sid, pass) => call('wallet_open', { sid, pass });
export const tx = (sid, pass, kind, amount, person, note) => call('wallet_tx', { sid, pass, p_kind: kind, p_amount: amount, p_person: person, p_note: note });
export const setPassword = (sid, oldPass, newPass) => call('wallet_set_password', { sid, old_pass: oldPass || null, new_pass: newPass });
export const perms = sid => call('wallet_perms_list', { sid });
export const setPerm = (sid, uid, view, txp, dep = false) => call('wallet_set_perm', { sid, uid, p_view: view, p_tx: txp, p_dep: dep });
