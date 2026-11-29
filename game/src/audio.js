// audio.js — synthesized sound effects for Toppleworks.
//
// No audio files: every sound is built from WebAudio oscillators and
// filtered noise, so the game ships no assets and loads nothing. The
// AudioContext is created lazily on the first user gesture (browsers block
// audio before that) and every effect is a short envelope so a busy
// collapse never turns into a wall of noise.

export function makeSoundBank() {
  let ctx = null;
  let enabled = true;
  let lastPlay = {};

  function ensure() {
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      ctx = new AC();
    }
    if (ctx.state === 'suspended') ctx.resume();
    return ctx;
  }

  function throttle(name, ms) {
    const now = performance.now();
    if (lastPlay[name] && now - lastPlay[name] < ms) return false;
    lastPlay[name] = now;
    return true;
  }

  function tone(freq, dur, type, vol, slideTo) {
    if (!enabled) return;
    const ac = ensure();
    if (!ac) return;
    const osc = ac.createOscillator();
    const gain = ac.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, ac.currentTime);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), ac.currentTime + dur);
    gain.gain.setValueAtTime(vol, ac.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ac.currentTime + dur);
    osc.connect(gain);
    gain.connect(ac.destination);
    osc.start();
    osc.stop(ac.currentTime + dur + 0.02);
  }

  function noise(dur, vol, cutoff) {
    if (!enabled) return;
    const ac = ensure();
    if (!ac) return;
    const len = Math.max(1, Math.floor(ac.sampleRate * dur));
    const buf = ac.createBuffer(1, len, ac.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = ac.createBufferSource();
    src.buffer = buf;
    const filter = ac.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = cutoff;
    const gain = ac.createGain();
    gain.gain.setValueAtTime(vol, ac.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ac.currentTime + dur);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(ac.destination);
    src.start();
  }

  return {
    setEnabled(v) { enabled = v; },
    isEnabled() { return enabled; },
    unlock() { ensure(); },
    // A wooden knock when a plank lands or two parts collide hard.
    thud(strength = 1) {
      if (!throttle('thud', 70)) return;
      noise(0.09, 0.22 * strength, 420);
      tone(110, 0.09, 'sine', 0.2 * strength, 55);
    },
    // A crack when a plank snaps.
    crack() {
      if (!throttle('crack', 120)) return;
      noise(0.12, 0.3, 2400);
      tone(320, 0.07, 'square', 0.08, 90);
    },
    // A soft boing when a ball bounces.
    boing() {
      if (!throttle('boing', 140)) return;
      tone(240, 0.14, 'sine', 0.14, 420);
    },
    // A click when a part is placed.
    place() {
      tone(520, 0.06, 'triangle', 0.16, 660);
    },
    // A rising arpeggio when a challenge is completed.
    win() {
      if (!throttle('win', 800)) return;
      [523, 659, 784, 1047].forEach((f, i) => {
        setTimeout(() => tone(f, 0.22, 'triangle', 0.2), i * 95);
      });
    },
    // A low buzz when a challenge attempt fails.
    fail() {
      tone(160, 0.35, 'sawtooth', 0.1, 70);
    },
  };
}
