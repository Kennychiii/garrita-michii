// Efectos de sonido generados con WebAudio (sin archivos).
let ctx = null;
let muted = (() => { try { return localStorage.getItem('gm_muted') === '1'; } catch { return false; } })();
const ac = () => (ctx ||= new (window.AudioContext || window.webkitAudioContext)());
function tone(freq, dur, { type = 'sine', vol = .12, delay = 0, slide = 0 } = {}) {
  if (muted) return;
  try {
    const a = ac(), o = a.createOscillator(), g = a.createGain(), t = a.currentTime + delay;
    o.type = type; o.frequency.setValueAtTime(freq, t);
    if (slide) o.frequency.linearRampToValueAtTime(freq + slide, t + dur);
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.0001, t + dur);
    o.connect(g).connect(a.destination); o.start(t); o.stop(t + dur + .02);
  } catch {}
}
export const sound = {
  get muted() { return muted; },
  toggle() { muted = !muted; try { localStorage.setItem('gm_muted', muted ? '1' : '0'); } catch {} return muted; },
  coin() { tone(988, .08, { type: 'square', vol: .06 }); tone(1319, .25, { type: 'square', vol: .06, delay: .08 }); },
  move() { tone(220, .05, { type: 'triangle', vol: .03 }); },
  claw() { tone(180, .5, { type: 'sawtooth', vol: .025, slide: -60 }); },
  fail() { tone(392, .15, { vol: .08 }); tone(330, .3, { vol: .08, delay: .15 }); },
  win() { [523, 659, 784, 1047].forEach((f, i) => tone(f, .25, { type: 'triangle', vol: .09, delay: i * .1 })); },
  legend() { [523, 659, 784, 988, 1175, 1319].forEach((f, i) => tone(f, .35, { type: 'triangle', vol: .08, delay: i * .12 })); },
};
