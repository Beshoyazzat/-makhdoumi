// Notification sounds: built-in synthesized tones (no files) or a custom audio file chosen by the developer.
export const TONES = [['chime', 'جرس ناعم'], ['bell', 'جرس كنيسة'], ['soft', 'نغمة هادئة'], ['alert', 'تنبيه'], ['cross', 'ثلاث نغمات'], ['none', 'بدون صوت']];
let ctx = null;
const note = (c, f, t0, dur, type = 'sine', vol = .22) => { const o = c.createOscillator(), g = c.createGain(); o.type = type; o.frequency.value = f; g.gain.setValueAtTime(0, t0); g.gain.linearRampToValueAtTime(vol, t0 + .02); g.gain.exponentialRampToValueAtTime(.0001, t0 + dur); o.connect(g); g.connect(c.destination); o.start(t0); o.stop(t0 + dur + .05); };
export function tone(key) {
  if (!key || key === 'none') return;
  try {
    ctx = ctx || new (window.AudioContext || window.webkitAudioContext)(); if (ctx.state === 'suspended') ctx.resume();
    const t = ctx.currentTime;
    if (key === 'chime') { note(ctx, 880, t, .5); note(ctx, 1318, t + .16, .7); }
    else if (key === 'bell') { [523, 784, 1046].forEach((f, i) => { note(ctx, f, t, 1.4 - i * .2, 'sine', .16); note(ctx, f * 2.01, t, .6, 'sine', .05); }); }
    else if (key === 'soft') { note(ctx, 659, t, .6, 'triangle', .14); note(ctx, 784, t + .22, .8, 'triangle', .14); }
    else if (key === 'alert') { for (let i = 0; i < 3; i++) note(ctx, 988, t + i * .22, .16, 'square', .1); }
    else if (key === 'cross') { [587, 740, 880].forEach((f, i) => note(ctx, f, t + i * .2, .5)); }
  } catch { /* audio not available */ }
}
export function play(snd) {
  if (!snd) return;
  if (snd.url && /^https:\/\//.test(snd.url)) { try { const a = new Audio(snd.url); a.volume = .9; a.play().catch(() => tone(snd.tone || 'chime')); return; } catch { /* fall through */ } }
  tone(snd.tone || 'chime');
}
