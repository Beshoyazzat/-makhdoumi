// The 16 quick-access cards. `stage` = the build stage where the target page ships.
export const CARDS = [
  { key: 'wallet', title: 'فلوس خدمتي', icon: 'wallet', grad: 'gold', feature: null, stage: 2, featured: true },
  { key: 'classes', title: 'الفصول', icon: 'cap', grad: 'violet', feature: 'classes', stage: 2 },
  { key: 'attendance', title: 'الحضور', icon: 'scan', grad: 'green', feature: 'attendance', stage: 3 },
  { key: 'recitation', title: 'التسميع', icon: 'book', grad: 'orange', feature: 'recitation', stage: 3 },
  { key: 'curriculum', title: 'المنهج', icon: 'bookmark', grad: 'sky', feature: 'curriculum', stage: 5 },
  { key: 'members', title: 'المخدومين', icon: 'users', grad: 'magenta', feature: 'members', stage: 2 },
  { key: 'add-member', title: 'إضافة مخدوم', icon: 'userplus', grad: 'red', feature: 'add_member', stage: 2 },
  { key: 'birthdays', title: 'أعياد الميلاد', icon: 'cake', grad: 'pink', feature: 'birthdays', stage: 5 },
  { key: 'stats', title: 'الإحصائيات', icon: 'chart', grad: 'sky', feature: 'stats', stage: 5 },
  { key: 'servants', title: 'الخدام والمشرفون', icon: 'users', grad: 'indigo', feature: 'servants', stage: 4 },
  { key: 'servant-att', title: 'حضور الخدام', icon: 'usercheck', grad: 'green', feature: 'servants', stage: 5 },
  { key: 'invites', title: 'الدعوات', icon: 'mail', grad: 'green', feature: 'invitations', stage: 4, team: true },
  { key: 'followup', title: 'افتقاد المخدومين', icon: 'heart', grad: 'green', feature: 'followup', stage: 5 },
  { key: 'reports', title: 'تقارير PDF', icon: 'chart', grad: 'indigo', feature: 'print_pdf', stage: 6 },
  { key: 'archive', title: 'الأرشيف', icon: 'bookmark', grad: 'gray', feature: null, stage: 6, team: true },
  { key: 'messages', title: 'رسائل الخدمة', icon: 'inbox', grad: 'orange', feature: 'notifications', stage: 6 },
  { key: 'servant-settings', title: 'إعدادات الخدام', icon: 'gear', grad: 'gray', feature: 'servants', stage: 4, team: true },
  { key: 'distributions', title: 'التوزيعات', icon: 'gift', grad: 'orange', feature: null, stage: 6 },
  { key: 'companion', title: 'رفيقي في الخدمة', icon: 'bot', grad: 'sky', feature: null, stage: 7 },
  { key: 'member-id', title: 'بطاقة ID للمخدوم', icon: 'scan', grad: 'indigo', feature: null, stage: 2, virtual: true },
  { key: 'settings', title: 'بيانات الخدمة', icon: 'sliders', grad: 'gray', feature: null, stage: 4, team: true }
];
/** Pages that already exist in this build. Cards for other pages show a clear "stage N" badge. */
export const BUILT = new Set(['wallet', 'classes', 'members', 'add-member', 'attendance', 'recitation', 'servants', 'invites', 'servant-settings', 'settings', 'birthdays', 'followup', 'stats', 'servant-att', 'curriculum', 'distributions', 'messages', 'reports', 'archive', 'companion']);
import { can, myHiddenCards } from '../data/services.js';
import { isLocked, isMaint, isHiddenCard } from '../data/platform.js';
const NEED = { classes: 'viewMembers', members: 'viewMembers', 'add-member': 'addMember', attendance: 'attendance', recitation: 'recitation', reports: 'viewMembers' };
export function visibleCards(service, role) {
  const mine = new Set(myHiddenCards(service.id));
  const hidden = new Set((service.quick && service.quick.hidden) || []);
  const order = (service.quick && service.quick.order) || [];
  const rank = k => { const i = order.indexOf(k); return i < 0 ? 1000 + CARDS.findIndex(c => c.key === k) : i; };
  return CARDS
    .filter(c => !c.virtual && !isHiddenCard(c.key) && (role === 'owner' || !c.owner) && (!c.team || ['owner', 'supervisor'].includes(role)) && !mine.has(c.key) && (!NEED[c.key] || can(service.id, NEED[c.key])) && (!c.feature || (service.features || {})[c.feature] !== false))
    .map(c => ({ ...c, off: hidden.has(c.key), locked: isLocked(c.key, service.id), maint: isMaint(c.key) }))
    .sort((a, b) => rank(a.key) - rank(b.key));
}
