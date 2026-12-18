// Emberfall Duels — every sound is synthesized with WebAudio; no assets.
// A soft pentatonic pluck for cards, a thock for combat, a little harp
// arpeggio for victory and a low toll for defeat.

let ctx = null;
let muted = false;

export function setMuted(value) { muted = value; }
export function isMuted() { return muted; }

function ensure() {
  if (!ctx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
  }
  if (ctx.state === "suspended") ctx.resume();
  return ctx;
}

function tone(freq, { type = "sine", dur = 0.18, gain = 0.12, delay = 0, slide = 0 } = {}) {
  if (muted) return;
  const ac = ensure();
  if (!ac) return;
  const t0 = ac.currentTime + delay;
  const osc = ac.createOscillator();
  const amp = ac.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  if (slide) osc.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), t0 + dur);
  amp.gain.setValueAtTime(0, t0);
  amp.gain.linearRampToValueAtTime(gain, t0 + 0.012);
  amp.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(amp).connect(ac.destination);
  osc.start(t0);
  osc.stop(t0 + dur + 0.05);
}

function noise({ dur = 0.12, gain = 0.08, delay = 0, freq = 900 } = {}) {
  if (muted) return;
  const ac = ensure();
  if (!ac) return;
  const t0 = ac.currentTime + delay;
  const len = Math.max(1, Math.floor(ac.sampleRate * dur));
  const buffer = ac.createBuffer(1, len, ac.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = ac.createBufferSource();
  src.buffer = buffer;
  const filter = ac.createBiquadFilter();
  filter.type = "bandpass";
  filter.frequency.value = freq;
  const amp = ac.createGain();
  amp.gain.value = gain;
  src.connect(filter).connect(amp).connect(ac.destination);
  src.start(t0);
}

const PENTA = [523.25, 587.33, 659.25, 783.99, 880.0, 1046.5];

export function sfx(name, n = 0) {
  switch (name) {
    case "draw": noise({ dur: 0.08, gain: 0.04, freq: 2400 }); break;
    case "play": tone(PENTA[n % PENTA.length], { type: "triangle", dur: 0.22, gain: 0.1 }); noise({ dur: 0.06, gain: 0.03, freq: 1600 }); break;
    case "summon": tone(392, { type: "triangle", dur: 0.25, gain: 0.1 }); tone(587.33, { type: "triangle", dur: 0.3, gain: 0.08, delay: 0.07 }); break;
    case "attack": noise({ dur: 0.14, gain: 0.1, freq: 500 }); tone(160, { type: "square", dur: 0.12, gain: 0.05, slide: -70 }); break;
    case "hurt": tone(220, { type: "sawtooth", dur: 0.16, gain: 0.05, slide: -90 }); break;
    case "death": tone(330, { type: "triangle", dur: 0.35, gain: 0.08, slide: -220 }); noise({ dur: 0.2, gain: 0.05, freq: 700 }); break;
    case "spell": tone(880, { type: "sine", dur: 0.3, gain: 0.08, slide: 440 }); tone(1318.5, { type: "sine", dur: 0.35, gain: 0.05, delay: 0.08 }); break;
    case "heal": tone(659.25, { dur: 0.3, gain: 0.07 }); tone(987.77, { dur: 0.4, gain: 0.06, delay: 0.1 }); break;
    case "ward": tone(1174.7, { type: "triangle", dur: 0.25, gain: 0.07 }); break;
    case "turn": tone(440, { type: "triangle", dur: 0.15, gain: 0.06 }); tone(659.25, { type: "triangle", dur: 0.2, gain: 0.06, delay: 0.09 }); break;
    case "error": tone(196, { type: "square", dur: 0.14, gain: 0.04 }); break;
    case "win": [523.25, 659.25, 783.99, 1046.5, 1318.5].forEach((f, i) => tone(f, { type: "triangle", dur: 0.5, gain: 0.1, delay: i * 0.13 })); break;
    case "lose": [392, 329.63, 261.63, 196].forEach((f, i) => tone(f, { type: "triangle", dur: 0.55, gain: 0.09, delay: i * 0.18 })); break;
    case "click": tone(740, { type: "triangle", dur: 0.07, gain: 0.05 }); break;
  }
}
