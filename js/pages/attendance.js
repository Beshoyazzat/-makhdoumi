// Attendance (manual, by name, by code, by camera barcode) and recitation.
import { $, $$, esc, initial, today, fmtDate } from '../core/util.js';
import { icon } from '../core/icons.js';
import { toast, sheet, closeSheet, guard, empty } from '../core/ui.js';
import * as Auth from '../data/auth.js';
import * as P from '../data/people.js';
import * as A from '../data/attendance.js';
import { localPref } from '../data/db.js';

let day = today(), q = '', cls = '', showExc = true;
const av = m => `<span class="avatar">${m.photo ? `<img src="${m.photo}" alt="">` : initial(m.name)}</span>`;
const timeOf = t => new Date(t).toLocaleTimeString('ar-EG-u-nu-latn', { hour: 'numeric', minute: '2-digit' });

let actx;
function beep(ok = true) {
  try {
    if (!Auth.validate().user.prefs.scanSound) return;
    actx = actx || new (window.AudioContext || window.webkitAudioContext)();
    const t0 = actx.currentTime;
    const tone = (f, at, dur, type, vol) => { const o = actx.createOscillator(), g = actx.createGain(); o.connect(g); g.connect(actx.destination); o.type = type; o.frequency.value = f; g.gain.setValueAtTime(vol, t0 + at); g.gain.exponentialRampToValueAtTime(.001, t0 + at + dur); o.start(t0 + at); o.stop(t0 + at + dur + .02); };
    if (ok) { tone(880, 0, .12, 'sine', .2); tone(1320, .1, .16, 'sine', .2); }
    else { tone(220, 0, .22, 'sawtooth', .16); tone(150, .24, .34, 'sawtooth', .16); if (navigator.vibrate) navigator.vibrate([120, 60, 120]); }
  } catch { /* audio unavailable */ }
}

function header(v, ctx, sub) {
  return `<div class="card sum"><div class="row sb"><div><small>التاريخ</small><div class="datepick"><input id="day" type="date" value="${day}" max="${today()}" aria-label="التاريخ"></div></div><div class="pct" id="pct"></div></div>
    <div class="pbar" aria-hidden="true"><i id="pbar"></i></div><div class="tiles" id="counts"></div></div>
    <div class="toolbar"><div class="inp">${icon('search', 18)}<input id="q" type="search" placeholder="ابحث بالاسم أو الكود" value="${esc(q)}" aria-label="بحث"></div></div><div class="chips" id="chips"></div>`;
}
const tiles = (a, b, c, la, lb, lc) => `<div class="tile g"><b>${a}</b><small>${la}</small></div><div class="tile r"><b>${b}</b><small>${lb}</small></div><div class="tile"><b>${c}</b><small>${lc}</small></div>`;
function setSummary(v, done, total, la, lb) {
  const pc = total ? Math.round(done / total * 100) : 0;
  $('#counts', v).innerHTML = tiles(done, Math.max(0, total - done), total, la, lb, 'الإجمالي');
  $('#pct', v).innerHTML = `<b>${pc}%</b><small>${la}</small>`; $('#pbar', v).style.width = pc + '%';
}
function chips(v, sid, redraw) {
  const classes = P.listClasses(sid);
  $('#chips', v).innerHTML = [['', 'الكل'], ...classes.map(c => [c.id, c.name]), ...(showExc ? [['none', 'استثناء']] : [])].map(([k, t]) => `<button class="chipb ${cls === k ? 'on' : ''}" data-c="${k}">${esc(t)}</button>`).join('');
  $$('[data-c]', v).forEach(b => b.onclick = () => { cls = b.dataset.c; chips(v, sid, redraw); redraw(); });
}

export function register(reg, go) {
  /* ---------------- attendance ---------------- */
  reg('attendance', {
    access: 'service', perm: 'attendance', feature: 'attendance', title: 'الحضور', back: true, backTo: 'home',
    mount(v, ctx) {
      const sid = ctx.service.id; showExc = !ctx.scoped;
      v.innerHTML = header(v, ctx) + `<form class="codebar" id="cf"><div class="inp">${icon('scan', 18)}<input id="code" inputmode="numeric" autocomplete="off" placeholder="اكتب كود المخدوم" aria-label="كود المخدوم"></div><button class="btn" type="submit">تسجيل</button><button class="ibtn" type="button" id="cam" aria-label="مسح الباركود بالكاميرا">${icon('camera', 18)}</button></form><div id="res"></div>`;
      const draw = () => {
        const info = A.dayInfo(sid, day), canOpen = ctx.role === 'owner' || ctx.role === 'supervisor';
        $('#cf', v).style.display = info.counted ? '' : 'none'; $('#chips', v).style.display = info.counted ? '' : 'none';
        if (!info.counted) {
          $('#counts', v).innerHTML = ''; $('#pct', v).innerHTML = '<b>—</b><small>لا يُحسب</small>'; $('#pbar', v).style.width = '0';
          $('#res', v).innerHTML = `<div class="card col center" style="align-items:center;text-align:center;gap:10px;border:1.5px dashed var(--line)"><span class="qic" style="background:var(--g-gray)">${icon('lock', 28)}</span><h3 style="margin:0">يوم ${info.weekday} ليس يوم خدمة</h3><p style="margin:0;color:var(--muted);line-height:1.8">لن يُحسب غياب لأحد في هذا اليوم ولن يدخل في الإحصائيات. التسجيل مقفول.</p>${canOpen ? `<button class="btn" data-open>${icon('check', 16)} فتح استثناء لهذا اليوم</button>` : '<small style="color:var(--muted)">فتح الاستثناء لمسؤول الخدمة وأمينها.</small>'}</div>`;
          const o = $('[data-open]', v); if (o) o.onclick = () => { try { A.openException(sid, day); toast('تم فتح الاستثناء', 'ok'); } catch (e) { toast(e.message, 'bad'); } draw(); };
          return;
        }
        const rec = A.dayRecords(sid, day);
        const all = P.listMembers(sid, { q, classId: cls }), total = P.listMembers(sid).length, present = Object.keys(rec).length;
        setSummary(v, present, total, 'حاضر', 'غائب');
        $('#res', v).innerHTML = all.length ? `<div class="list">${all.map(m => { const r = rec[m.id]; return `<button class="mrow att ${r ? 'on' : ''}" data-m="${m.id}" aria-pressed="${!!r}">${av(m)}<span class="nm">${esc(m.name)}<small>${esc(m.className || 'استثناء')} • ${m.code}${r ? ' • ' + timeOf(r.at) : ''}</small></span><span class="tick">${icon(r ? 'check' : 'plus', 18)}</span></button>`; }).join('')}</div>`
          : (total ? empty('لا نتائج مطابقة', 'جرّب كلمة أخرى أو اختر «الكل».', 'search') : empty('لا يوجد مخدومون بعد', 'أضف مخدومين أولاً من صفحة المخدومين.', 'users'));
        if (info.exception && !info.scheduled) { $('#res', v).insertAdjacentHTML('afterbegin', `<div class="freebar" style="margin-bottom:10px;display:flex;gap:8px;align-items:center;justify-content:space-between"><span>${icon('info', 14)} يوم استثنائي: لا يُحسب غياب ولا يدخل في الإحصائيات</span>${canOpen && !Object.keys(rec).length ? '<button class="chipb" data-close>إلغاء الاستثناء</button>' : ''}</div>`); const c = $('[data-close]', v); if (c) c.onclick = () => { try { A.closeException(sid, day); } catch (e) { toast(e.message, 'bad'); } draw(); }; }
        $$('[data-m]', v).forEach(b => b.onclick = () => {
          try { if (rec[b.dataset.m]) A.unmark(sid, day, b.dataset.m); else { const m = A.markPresent(sid, day, b.dataset.m, 'manual'); beep(); toast('تم تسجيل حضور ' + m.name, 'ok'); } } catch (e) { toast(e.message, 'bad'); }
          draw();
        });
      };
      $('#day', v).onchange = e => { day = e.target.value || today(); draw(); };
      $('#q', v).oninput = e => { q = e.target.value; draw(); };
      $('#cf', v).onsubmit = e => { e.preventDefault(); const i = $('#code', v);
        try { const m = A.markByCode(sid, day, i.value); beep(); toast('تم تسجيل حضور ' + m.name, 'ok'); i.value = ''; }
        catch (er) { beep(false); toast(er.message, er.duplicate ? 'warn' : 'bad'); i.select(); } draw(); };
      $('#cam', v).onclick = () => scan(sid, draw);
      chips(v, sid, draw); draw();
    }
  });

  function scan(sid, onChange) {
    if (localPref.get('cam_ok', '') === '1') return openCam(sid, onChange);
    const s = sheet(`<div class="col" style="align-items:center;text-align:center;gap:12px"><span class="qic" style="background:var(--g-green)">${icon('camera', 28)}</span><h3 style="margin:0">السماح بفتح الكاميرا؟</h3><p class="sub">تُستخدم الكاميرا لقراءة كود QR الخاص بالمخدوم وتسجيل حضوره فقط. لا يتم حفظ أي صورة.</p>
      <button class="btn block" data-allow>${icon('check', 18)} سماح وفتح الكاميرا</button><button class="btn glass block" data-deny>رفض</button></div>`);
    $('[data-allow]', s.el).onclick = () => { localPref.set('cam_ok', '1'); closeSheet(); openCam(sid, onChange); };
    $('[data-deny]', s.el).onclick = () => { closeSheet(); toast('تم رفض الكاميرا. تقدر تسجل الحضور بالكود أو بالاسم.', 'warn'); };
  }
  function openCam(sid, onChange) {
    let stream = null, raf = 0, stopped = false, last = '', lastAt = 0, torchOn = false;
    const stop = () => { stopped = true; cancelAnimationFrame(raf); if (stream) stream.getTracks().forEach(t => t.stop()); stream = null; };
    const s = sheet(`<h3>مسح كود المخدوم</h3><div class="scan" id="scanbox"><video id="vid" playsinline muted></video><div class="scan-line"></div></div><div class="scan-res" id="sres" aria-live="polite"></div><p class="sub" id="smsg" style="margin-top:8px;text-align:center">جارٍ تشغيل الكاميرا…</p><div class="row" style="gap:8px;margin-top:10px"><button class="btn glass grow" data-torch hidden>${icon('sun', 16)} الفلاش</button><button class="btn glass grow" data-x>إغلاق</button></div>`, { onClose: () => { stop(); onChange(); } });
    $('[data-x]', s.el).onclick = closeSheet;
    const msg = (t, bad) => { const m = $('#smsg', s.el); if (m) { m.textContent = t; m.style.color = bad ? 'var(--red)' : 'var(--muted)'; } };
    const flash = (ok, text) => { const b = $('#scanbox', s.el), r = $('#sres', s.el); if (!b) return; b.classList.remove('ok', 'bad'); void b.offsetWidth; b.classList.add(ok ? 'ok' : 'bad'); r.className = 'scan-res ' + (ok ? 'ok' : 'bad'); r.innerHTML = `${icon(ok ? 'check' : 'x', 18)}<span>${esc(text)}</span>`; };
    const handle = raw => {
      const code = String(raw || '').trim(); if (!code || (code === last && Date.now() - lastAt < 2500)) return; last = code; lastAt = Date.now();
      try { const m = A.markByCode(sid, day, code); beep(); if (navigator.vibrate) navigator.vibrate(60); flash(true, 'تم تسجيل حضور ' + m.name); }
      catch (er) { beep(false); if (navigator.vibrate) navigator.vibrate([80, 60, 80]); flash(false, er.message); }
    };
    (async () => {
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) return msg('الكاميرا غير متاحة هنا. افتح الموقع من متصفح الموبايل.', true);
      try { stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 }, frameRate: { ideal: 30 } }, audio: false }); }
      catch { localPref.set('cam_ok', ''); return msg('لم يتم السماح بالكاميرا. فعّل الإذن من إعدادات المتصفح ثم أعد المحاولة.', true); }
      const vid = $('#vid', s.el); if (!vid) return stop(); vid.srcObject = stream; await vid.play().catch(() => 0);
      const track = stream.getVideoTracks()[0], caps = (track.getCapabilities && track.getCapabilities()) || {};
      try { if (caps.focusMode && caps.focusMode.includes('continuous')) await track.applyConstraints({ advanced: [{ focusMode: 'continuous' }] }); } catch { /* optional */ }
      const tb = $('[data-torch]', s.el); if (caps.torch && tb) { tb.hidden = false; tb.onclick = async () => { torchOn = !torchOn; try { await track.applyConstraints({ advanced: [{ torch: torchOn }] }); } catch { torchOn = false; } }; }
      // native detector when the browser has it (fast), otherwise the jsQR decoder is loaded once
      let native = null, jsqr = null, cv = null, cx = null;
      if ('BarcodeDetector' in window) { try { native = new BarcodeDetector({ formats: ['qr_code', 'code_128'] }); } catch { native = null; } }
      if (!native) { try { jsqr = (await import('https://cdn.jsdelivr.net/npm/jsqr@1.4.0/+esm')).default; cv = document.createElement('canvas'); cx = cv.getContext('2d', { willReadFrequently: true }); } catch { return msg('تعذر تحميل قارئ الكود. اكتب الكود يدوياً أو جرّب Chrome.', true); } }
      msg('وجّه الكاميرا نحو كود QR الخاص بالمخدوم'); let busy = false, tAt = 0;
      const loop = async now => {
        if (stopped) return; raf = requestAnimationFrame(loop);
        if (busy || now - tAt < 90 || vid.readyState < 2) return; tAt = now; busy = true;
        try {
          if (native) { const r = await native.detect(vid); if (r.length) handle(r[0].rawValue); }
          else { const w = Math.min(640, vid.videoWidth), h = Math.round(w * vid.videoHeight / vid.videoWidth); cv.width = w; cv.height = h; cx.drawImage(vid, 0, 0, w, h); const q = jsqr(cx.getImageData(0, 0, w, h).data, w, h, { inversionAttempts: 'dontInvert' }); if (q) handle(q.data); }
        } catch { /* frame not ready */ }
        busy = false;
      };
      raf = requestAnimationFrame(loop);
    })();
  }

  /* ---------------- recitation ---------------- */
  reg('recitation', {
    access: 'service', perm: 'recitation', feature: 'recitation', title: 'التسميع', back: true, backTo: 'home',
    mount(v, ctx) {
      const sid = ctx.service.id; showExc = !ctx.scoped;
      v.innerHTML = header(v, ctx) + `<div id="res"></div>`;
      const draw = () => {
        const rec = A.recitationDay(sid, day), all = P.listMembers(sid, { q, classId: cls }), total = P.listMembers(sid).length;
        const done = Object.values(rec).filter(r => r.result !== 'none').length;
        setSummary(v, done, total, 'سمّع', 'لم يسمّع');
        const badge = r => r ? `<span class="tag-pill ${r.result === 'excellent' || r.result === 'good' ? 'green' : r.result === 'review' ? 'orange' : 'red'}">${A.RESULTS[r.result]}</span>` : `<span class="tick">${icon('plus', 18)}</span>`;
        $('#res', v).innerHTML = all.length ? `<div class="list">${all.map(m => { const r = rec[m.id]; return `<button class="mrow" data-m="${m.id}">${av(m)}<span class="nm">${esc(m.name)}<small>${r && r.item ? esc(r.item) : esc(m.className || 'استثناء')}</small></span>${badge(r)}</button>`; }).join('')}</div>`
          : (total ? empty('لا نتائج مطابقة', 'جرّب كلمة أخرى.', 'search') : empty('لا يوجد مخدومون بعد', 'أضف مخدومين أولاً.', 'users'));
        $$('[data-m]', v).forEach(b => b.onclick = () => edit(all.find(x => x.id === b.dataset.m), rec[b.dataset.m]));
      };
      const edit = (m, r) => {
        let result = r ? r.result : '';
        const s = sheet(`<h3>${esc(m.name)}</h3><form class="form" novalidate>
          <div class="fld"><label for="it">ما تم تسميعه</label><div class="inp">${icon('book', 18)}<input id="it" name="what" value="${esc(r ? r.item : '')}" placeholder="مثال: مزمور 23"></div></div>
          <div class="fld"><label>النتيجة</label><div class="chips">${Object.entries(A.RESULTS).map(([k, t]) => `<button type="button" class="chipb ${result === k ? 'on' : ''}" data-r="${k}">${t}</button>`).join('')}</div></div>
          <div class="fld"><label for="nt">ملاحظة (اختياري)</label><div class="inp"><textarea id="nt" name="note" style="min-height:56px">${esc(r ? r.note : '')}</textarea></div></div>
          <button class="btn block" type="submit">حفظ</button>${r ? `<button type="button" class="btn danger block" data-clr>مسح التسجيل</button>` : ''}</form>`);
        $$('[data-r]', s.el).forEach(b => b.onclick = () => { result = b.dataset.r; $$('[data-r]', s.el).forEach(x => x.classList.toggle('on', x === b)); });
        $('form', s.el).onsubmit = e => { e.preventDefault(); guard($('form .btn[type=submit]', s.el), async () => { A.saveRecitation(sid, day, m.id, { item: e.target.elements.what.value, result, note: e.target.elements.note.value }); closeSheet(); toast('تم حفظ التسميع', 'ok'); draw(); }); };
        const c = $('[data-clr]', s.el); if (c) c.onclick = () => { A.clearRecitation(sid, day, m.id); closeSheet(); draw(); };
      };
      $('#day', v).onchange = e => { day = e.target.value || today(); draw(); };
      $('#q', v).oninput = e => { q = e.target.value; draw(); };
      chips(v, sid, draw); draw();
    }
  });
}
