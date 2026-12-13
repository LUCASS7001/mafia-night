// All sound is synthesized with WebAudio: no audio files, no licensing.
let ctx = null, master = null, ambient = null, ambientName = null;
let enabled = localStorage.getItem('mn-sound') !== 'off';
let voiceOn = localStorage.getItem('mn-voice') !== 'off';

function ensure() {
  if (!ctx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = enabled ? 0.8 : 0;
    master.connect(ctx.destination);
  }
  if (ctx.state === 'suspended') ctx.resume();
  return ctx;
}

export function unlock() { ensure(); }
export const soundOn = () => enabled;
export const voiceEnabled = () => voiceOn;
export function setSound(on) {
  enabled = on; localStorage.setItem('mn-sound', on ? 'on' : 'off');
  if (master) master.gain.setTargetAtTime(on ? 0.8 : 0, ctx.currentTime, 0.1);
}
export function setVoice(on) {
  voiceOn = on; localStorage.setItem('mn-voice', on ? 'on' : 'off');
  if (!on) speechSynthesis?.cancel();
}

function noiseBuffer(seconds = 2, brown = false) {
  const len = ctx.sampleRate * seconds, buf = ctx.createBuffer(1, len, ctx.sampleRate), d = buf.getChannelData(0);
  let last = 0;
  for (let i = 0; i < len; i++) {
    const w = Math.random() * 2 - 1;
    if (brown) { last = (last + 0.02 * w) / 1.02; d[i] = last * 3.5; } else d[i] = w;
  }
  return buf;
}

function env(gainNode, t, a, peak, decay) {
  gainNode.gain.setValueAtTime(0.0001, t);
  gainNode.gain.exponentialRampToValueAtTime(peak, t + a);
  gainNode.gain.exponentialRampToValueAtTime(0.0001, t + a + decay);
}

function tone(freq, { type = 'sine', at = 0, a = 0.01, peak = 0.3, decay = 0.4, dest = master, detune = 0 } = {}) {
  const t = ctx.currentTime + at, o = ctx.createOscillator(), g = ctx.createGain();
  o.type = type; o.frequency.value = freq; o.detune.value = detune;
  env(g, t, a, peak, decay);
  o.connect(g).connect(dest);
  o.start(t); o.stop(t + a + decay + 0.05);
  return o;
}

export function sfx(name) {
  if (!enabled || !ensure()) return;
  const t = ctx.currentTime;
  switch (name) {
    case 'click': tone(880, { type: 'triangle', peak: 0.08, decay: 0.08 }); break;
    case 'select': tone(520, { type: 'triangle', peak: 0.12, decay: 0.12 }); tone(780, { type: 'sine', at: 0.05, peak: 0.08, decay: 0.15 }); break;
    case 'join': tone(660, { peak: 0.1, decay: 0.15 }); tone(990, { at: 0.08, peak: 0.08, decay: 0.2 }); break;
    case 'tick': tone(1400, { type: 'square', peak: 0.03, decay: 0.03 }); break;
    case 'flip': {
      const src = ctx.createBufferSource(); src.buffer = noiseBuffer(0.6);
      const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.Q.value = 2;
      f.frequency.setValueAtTime(400, t); f.frequency.exponentialRampToValueAtTime(4000, t + 0.35);
      const g = ctx.createGain(); env(g, t, 0.05, 0.25, 0.4);
      src.connect(f).connect(g).connect(master); src.start(t); src.stop(t + 0.6);
      tone(220, { at: 0.3, type: 'sine', peak: 0.2, decay: 1.2 }); tone(330, { at: 0.3, peak: 0.12, decay: 1.4 });
      break;
    }
    case 'death': {
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.type = 'sine'; o.frequency.setValueAtTime(110, t); o.frequency.exponentialRampToValueAtTime(32, t + 1.6);
      env(g, t, 0.01, 0.7, 1.8); o.connect(g).connect(master); o.start(t); o.stop(t + 2);
      const src = ctx.createBufferSource(); src.buffer = noiseBuffer(2, true);
      const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 600;
      const g2 = ctx.createGain(); env(g2, t, 0.005, 0.6, 1.2);
      src.connect(lp).connect(g2).connect(master); src.start(t); src.stop(t + 2);
      [146.8, 155.6, 220].forEach((f, i) => tone(f, { type: 'sawtooth', at: 0.15, a: 0.4, peak: 0.04, decay: 2.4, detune: i * 6 }));
      break;
    }
    case 'bell': [523.3, 1046.5, 1568, 2093, 2637].forEach((f, i) => tone(f * 0.75, { at: 0, a: 0.005, peak: 0.18 / (i + 1), decay: 2.5 - i * 0.3 })); break;
    case 'night': [196, 233.1, 293.7].forEach((f, i) => tone(f / 2, { type: 'triangle', at: i * 0.18, a: 0.3, peak: 0.12, decay: 2.2 })); break;
    case 'vote': [392, 392, 523.3].forEach((f, i) => tone(f, { type: 'square', at: i * 0.14, peak: 0.05, decay: 0.12 })); break;
    case 'win': [523.3, 659.3, 784, 1046.5].forEach((f, i) => { tone(f, { type: 'triangle', at: i * 0.15, peak: 0.16, decay: 1.4 }); tone(f / 2, { at: i * 0.15, peak: 0.08, decay: 1.6 }); }); break;
    case 'lose': [392, 349.2, 311.1, 261.6].forEach((f, i) => tone(f, { type: 'sawtooth', at: i * 0.25, a: 0.05, peak: 0.06, decay: 1.2 })); break;
    case 'alert': tone(740, { type: 'square', peak: 0.06, decay: 0.1 }); tone(740, { type: 'square', at: 0.16, peak: 0.06, decay: 0.1 }); break;
  }
}

// Looping atmosphere per phase.
export function setAmbient(name) {
  if (name === ambientName) return;
  ambientName = name;
  if (!ensure()) return;
  if (ambient) { const old = ambient; old.gain.gain.setTargetAtTime(0.0001, ctx.currentTime, 0.8); setTimeout(() => old.stop(), 3500); ambient = null; }
  if (!name) return;
  const out = ctx.createGain(); out.gain.value = 0.0001; out.connect(master);
  const nodes = [], timers = [];
  const t = ctx.currentTime;
  if (name === 'night' || name === 'lobby') {
    const src = ctx.createBufferSource(); src.buffer = noiseBuffer(4, true); src.loop = true;
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = name === 'night' ? 380 : 260;
    const lfo = ctx.createOscillator(), lfoG = ctx.createGain(); lfo.frequency.value = 0.07; lfoG.gain.value = 140;
    lfo.connect(lfoG).connect(lp.frequency);
    const g = ctx.createGain(); g.gain.value = 0.35;
    src.connect(lp).connect(g).connect(out); src.start(); lfo.start(); nodes.push(src, lfo);
    const drone = [55, 82.4]; if (name === 'lobby') drone.push(130.8);
    drone.forEach((f, i) => { const o = ctx.createOscillator(), og = ctx.createGain(); o.type = 'sine'; o.frequency.value = f; o.detune.value = i * 4; og.gain.value = 0.06; o.connect(og).connect(out); o.start(); nodes.push(o); });
    if (name === 'night') {
      const chirp = () => {
        if (!ambient || ambient.out !== out) return;
        const at = ctx.currentTime;
        for (let k = 0; k < 3; k++) tone(4200 + Math.random() * 300, { at: k * 0.07, a: 0.005, peak: 0.012, decay: 0.04, dest: out });
        timers.push(setTimeout(chirp, 900 + Math.random() * 2600));
      };
      timers.push(setTimeout(chirp, 1500));
    }
  } else if (name === 'day') {
    [130.8, 196, 246.9, 329.6].forEach((f, i) => {
      const o = ctx.createOscillator(), og = ctx.createGain(); o.type = 'triangle'; o.frequency.value = f; o.detune.value = (i % 2 ? 5 : -5);
      og.gain.value = 0.03; const l = ctx.createOscillator(), lg = ctx.createGain(); l.frequency.value = 0.1 + i * 0.03; lg.gain.value = 0.015;
      l.connect(lg).connect(og.gain); o.connect(og).connect(out); o.start(); l.start(); nodes.push(o, l);
    });
  } else if (name === 'tense') {
    [73.4, 77.8].forEach(f => { const o = ctx.createOscillator(), og = ctx.createGain(); o.type = 'sawtooth'; o.frequency.value = f; og.gain.value = 0.025; const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 300; o.connect(lp).connect(og).connect(out); o.start(); nodes.push(o); });
    const pulse = () => { if (!ambient || ambient.out !== out) return; tone(55, { a: 0.01, peak: 0.25, decay: 0.3, dest: out }); tone(55, { at: 0.25, a: 0.01, peak: 0.18, decay: 0.3, dest: out }); timers.push(setTimeout(pulse, 1300)); };
    timers.push(setTimeout(pulse, 600));
  }
  out.gain.setTargetAtTime(1, t, 1.2);
  ambient = { out, gain: out, stop: () => { nodes.forEach(n => { try { n.stop(); } catch {} }); timers.forEach(clearTimeout); out.disconnect(); } };
}

// Narrator using the browser's speech synthesis.
let voices = [];
const loadVoices = () => { voices = speechSynthesis.getVoices(); };
if ('speechSynthesis' in window) { loadVoices(); speechSynthesis.onvoiceschanged = loadVoices; }

export function speak(text, lang) {
  if (!voiceOn || !('speechSynthesis' in window) || !text) return;
  const prefix = lang === 'ar' ? 'ar' : 'en';
  const voice = voices.find(v => v.lang.toLowerCase().startsWith(prefix) && /male|maged|tarik|hamed|naayf|daniel|guy|george/i.test(v.name)) || voices.find(v => v.lang.toLowerCase().startsWith(prefix));
  if (!voice && prefix === 'ar') return; // avoid an English voice mangling Arabic
  speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(text);
  if (voice) u.voice = voice;
  u.lang = voice?.lang || (prefix === 'ar' ? 'ar-SA' : 'en-US');
  u.rate = 0.92; u.pitch = 0.75; u.volume = 1;
  speechSynthesis.speak(u);
}
