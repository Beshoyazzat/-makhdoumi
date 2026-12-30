// Settings sections: personal account, service (data, statistics, management), other settings.
import { $, $$, esc, fmtDate, today } from '../core/util.js';
import { icon } from '../core/icons.js';
import * as Svc from '../data/services.js';
import * as P from '../data/people.js';
import * as C from '../data/comms.js';
import * as DB from '../data/db.js';
import * as Pl from '../data/platform.js';

const tile = (ic, color, t, sm, to) => `<button class="nv-tile" data-go="${to}"><span class="ico ${color}">${icon(ic, 21)}</span><b>${t}</b>${sm ? `<small>${sm}</small>` : ''}</button>`;
const inf = (ic, label, val) => `<div class="info"><span class="ic-chip">${icon(ic, 18)}</span><div><small>${label}</small><b>${val}</b></div></div>`;
const card = (t, ic, color, body, wide) => `<section class="card nv-card ${wide ? 'nv-wide' : ''}"><h2><span class="ico ${color}">${icon(ic, 18)}</span> ${t}</h2>${body}</section>`;
const day = ms => ms ? fmtDate(new Date(ms).toISOString().slice(0, 10)) : '—';

export function register(reg, go) {
  const bind = v => $$('[data-go]', v).forEach(b => b.onclick = () => go(b.dataset.go));
  const sub = { access: 'auth', back: true, backTo: 'account' };

  reg('set-account', { ...sub, title: 'الحساب الشخصي',
    mount(v, ctx) {
      const u = ctx.user;
      v.innerHTML = `<div class="nv-page"><div class="nv-grid2">
        ${card('بيانات الحساب', 'user', 'violet', `<div class="nv-info">${inf('user', 'الاسم', esc(u.name))}${inf('phone', 'رقم الهاتف', `<span dir="ltr">${esc(u.phone)}</span>`)}${inf('mail', 'البريد الإلكتروني', u.email ? `<span dir="ltr">${esc(u.email)}</span>` : 'غير مضاف')}${inf('clock', 'تاريخ إنشاء الحساب', day(u.createdAt))}</div>`)}
        ${card('إدارة الحساب', 'gear', 'orange', `<div class="nv-tiles">${tile('edit', 'violet', 'تعديل البيانات', 'الاسم والصورة والهاتف والبريد', 'acc-profile')}${tile('lock', 'violet', 'كلمة المرور', 'تغيير كلمة المرور', 'acc-password')}${tile('phone', 'green', 'الأجهزة', 'الجلسات النشطة', 'acc-devices')}</div>`)}</div></div>`;
      bind(v);
    }
  });

  reg('set-service', { ...sub, access: 'service', title: 'الخدمة',
    mount(v, ctx) {
      const s = ctx.service, sid = s.id, mgr = Svc.canManageTeam(sid);
      let team = [], members = [], classes = [], avg = null, days = 0, rec = 0, last = '';
      try { team = Svc.team(sid); } catch {} try { members = P.listMembers(sid); classes = P.listClasses(sid); } catch {}
      try { const r = C.attendanceReport(sid, { from: C.firstAttendanceDate(sid), to: today() }); avg = r.avg; days = r.days; } catch {}
      try { rec = DB.get().recitation.filter(r => r.serviceId === sid).length; last = DB.get().attendance.filter(a => a.serviceId === sid).map(a => a.date).sort().pop() || ''; } catch {}
      const heads = team.filter(t => ['owner', 'supervisor'].includes(t.role)).map(t => `${esc(t.name)} (${Svc.ROLES[t.role]})`).join('<br>') || '—';
      const stat = (ic, c, n, t) => `<div class="nv-stat ${c}"><span class="ico ${c}">${icon(ic, 20)}</span><b>${n}</b><small>${t}</small></div>`;
      v.innerHTML = `<div class="nv-page"><div class="nv-grid2">
        ${card('بيانات الخدمة', 'church', 'green', `<div class="nv-info two">${inf('church', 'اسم الخدمة', esc(s.name))}${inf('pin', 'اسم الكنيسة', esc(s.church))}${inf('cap', 'المرحلة', esc(s.stage || '—'))}${inf('clock', 'أيام الخدمة', esc((s.days || []).join('، ') || '—'))}${inf('shield', 'المسؤولون', heads)}${inf('cake', 'تاريخ إنشاء الخدمة', day(s.createdAt))}</div>${mgr ? `<button class="btn glass block" data-go="settings">${icon('edit', 18)} تعديل بيانات الخدمة</button>` : ''}`)}
        ${card('إحصائيات الخدمة', 'chart', 'violet', `<div class="nv-stats">${stat('users', 'violet', members.length, 'المخدومون')}${stat('user', 'green', team.length, 'الخدام')}${stat('cap', 'sky', classes.length, 'الفصول')}${stat('usercheck', 'green', avg == null ? '—' : avg + '%', 'متوسط الحضور')}${stat('book', 'pink', rec, 'مرات التسميع')}${stat('clock', 'violet', days, 'أيام الخدمة المسجلة')}</div><p class="sub">${last ? 'آخر نشاط حضور: ' + fmtDate(last) : 'لم يبدأ تسجيل الحضور بعد'}</p>`)}
        ${card('إدارة الخدمة', 'sliders', 'orange', `<div class="nv-tiles">${tile('cap', 'violet', 'إدارة الفصول', '', 'classes')}${tile('user', 'green', 'إدارة الخدام', '', 'servants')}${tile('users', 'orange', 'إدارة المخدومين', '', 'members')}${mgr ? tile('shield', 'violet', 'صلاحيات المستخدمين', '', 'servant-settings') : ''}${tile('wallet', 'green', 'إعدادات فلوس خدمتي', '', 'wallet-settings')}${tile('lock', 'orange', 'كلمة مرور فلوس خدمتي', '', 'wallet-settings')}</div>`, true)}</div></div>`;
      bind(v);
    }
  });

  reg('set-other', { ...sub, title: 'إعدادات أخرى',
    mount(v, ctx) {
      const s = ctx.service, hasSub = s && Pl.activeSubs(s.id).length;
      v.innerHTML = `<div class="nv-page">${card('إعدادات أخرى', 'sliders', 'gray', `<div class="nv-tiles">${tile('bell', 'orange', 'الإشعارات', 'الصوت والتنبيهات', 'acc-notif')}${tile('gem', 'violet', 'الاشتراكات', hasSub ? 'اشتراك فعّال' : 'الباقات والمزايا', 'acc-subs')}${tile('msg', 'orange', 'مساعدة وملاحظات', 'أرسل فكرة أو مشكلة', 'acc-help')}${tile('bot', 'green', 'رفيقي', 'المرشد الروحي', 'companion')}</div>`, true)}</div>`;
      bind(v);
    }
  });
}
