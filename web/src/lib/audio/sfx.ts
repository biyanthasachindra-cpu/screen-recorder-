// Synthesized sound effects (Web Audio) — no external audio assets required.
// Works both for live preview playback and for the export audio mix.

export type SfxName =
  | 'whoosh'
  | 'swosh-in'
  | 'pop'
  | 'click'
  | 'camera-shutter'
  | 'ding'
  | 'swoosh-transition'
  | 'riser'
  | 'sub-drop'
  | 'notification'
  | 'keyboard'
  | 'airhorn'
  | 'swish'
  | 'thud'
  | 'sparkle'
  | 'riser-short'
  | 'heartbeat'
  | 'tape-stop'
  | 'cash'
  | 'boing';

export const SFX_LIBRARY: { id: SfxName; label: string; hint: string }[] = [
  { id: 'whoosh', label: 'Whoosh', hint: 'Fast motion accent' },
  { id: 'swosh-in', label: 'Swosh In', hint: 'Element entrance' },
  { id: 'pop', label: 'Pop', hint: 'Word / sticker pop' },
  { id: 'click', label: 'Click', hint: 'UI tick' },
  { id: 'camera-shutter', label: 'Camera Shutter', hint: 'Frame capture' },
  { id: 'ding', label: 'Ding', hint: 'Emphasis chime' },
  { id: 'swoosh-transition', label: 'Swoosh Transition', hint: 'Between cuts' },
  { id: 'riser', label: 'Riser', hint: 'Build-up' },
  { id: 'sub-drop', label: 'Sub Drop', hint: 'Bass impact' },
  { id: 'notification', label: 'Notification', hint: 'Pling' },
  { id: 'keyboard', label: 'Keyboard Burst', hint: 'Typing effect' },
  { id: 'airhorn', label: 'Airhorn', hint: 'Hype accent' },
  { id: 'swish', label: 'Swish', hint: 'Fast wipe / reveal' },
  { id: 'thud', label: 'Thud', hint: 'Low impact hit' },
  { id: 'sparkle', label: 'Sparkle', hint: 'Magic / glitter tail' },
  { id: 'riser-short', label: 'Short Riser', hint: 'Half-second build' },
  { id: 'heartbeat', label: 'Heartbeat', hint: 'Double thump' },
  { id: 'tape-stop', label: 'Tape Stop', hint: 'Record stop spin-down' },
  { id: 'cash', label: 'Cash', hint: 'Register cha-ching' },
  { id: 'boing', label: 'Boing', hint: 'Cartoon spring' },
];

function envGain(ctx: BaseAudioContext, when: number, peak: number, attack: number, decay: number) {
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, when);
  g.gain.exponentialRampToValueAtTime(Math.max(0.0001, peak), when + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, when + attack + decay);
  return g;
}

function noiseBuffer(ctx: BaseAudioContext, duration: number): AudioBuffer {
  const len = Math.floor(ctx.sampleRate * duration);
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
  return buf;
}

export function playSfx(
  ctx: BaseAudioContext,
  destination: AudioNode,
  name: SfxName,
  when = 0,
  gain = 0.9,
): void {
  const t = when || ctx.currentTime;
  const out = ctx.createGain();
  out.gain.value = gain;
  out.connect(destination);

  switch (name) {
    case 'whoosh':
    case 'swosh-in': {
      const src = ctx.createBufferSource();
      src.buffer = noiseBuffer(ctx, 0.45);
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.Q.value = 1.4;
      bp.frequency.setValueAtTime(220, t);
      bp.frequency.exponentialRampToValueAtTime(name === 'whoosh' ? 3800 : 1400, t + 0.18);
      bp.frequency.exponentialRampToValueAtTime(320, t + 0.42);
      const g = envGain(ctx, t, 0.9, 0.04, 0.4);
      src.connect(bp).connect(g).connect(out);
      src.start(t); src.stop(t + 0.5);
      break;
    }
    case 'swoosh-transition': {
      const src = ctx.createBufferSource();
      src.buffer = noiseBuffer(ctx, 0.6);
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(400, t);
      lp.frequency.exponentialRampToValueAtTime(5200, t + 0.25);
      lp.frequency.exponentialRampToValueAtTime(300, t + 0.55);
      const g = envGain(ctx, t, 0.8, 0.1, 0.45);
      src.connect(lp).connect(g).connect(out);
      src.start(t); src.stop(t + 0.62);
      break;
    }
    case 'pop': {
      const o = ctx.createOscillator();
      o.type = 'sine';
      o.frequency.setValueAtTime(660, t);
      o.frequency.exponentialRampToValueAtTime(220, t + 0.12);
      const g = envGain(ctx, t, 0.9, 0.005, 0.14);
      o.connect(g).connect(out);
      o.start(t); o.stop(t + 0.2);
      break;
    }
    case 'click': {
      const o = ctx.createOscillator();
      o.type = 'square';
      o.frequency.value = 1800;
      const g = envGain(ctx, t, 0.35, 0.002, 0.05);
      o.connect(g).connect(out);
      o.start(t); o.stop(t + 0.07);
      break;
    }
    case 'camera-shutter': {
      [0, 0.09].forEach((dt, idx) => {
        const o = ctx.createOscillator();
        o.type = 'square';
        o.frequency.value = idx === 0 ? 1200 : 700;
        const g = envGain(ctx, t + dt, 0.5, 0.002, 0.06);
        o.connect(g).connect(out);
        o.start(t + dt); o.stop(t + dt + 0.08);
      });
      break;
    }
    case 'ding': {
      [1318.5, 1975.5].forEach((f) => {
        const o = ctx.createOscillator();
        o.type = 'sine';
        o.frequency.value = f;
        const g = envGain(ctx, t, 0.5, 0.005, 1.1);
        o.connect(g).connect(out);
        o.start(t); o.stop(t + 1.2);
      });
      break;
    }
    case 'riser': {
      const o = ctx.createOscillator();
      o.type = 'sawtooth';
      o.frequency.setValueAtTime(110, t);
      o.frequency.exponentialRampToValueAtTime(880, t + 1.1);
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(300, t);
      lp.frequency.exponentialRampToValueAtTime(6000, t + 1.1);
      const g = envGain(ctx, t, 0.4, 0.9, 0.35);
      o.connect(lp).connect(g).connect(out);
      o.start(t); o.stop(t + 1.4);
      break;
    }
    case 'sub-drop': {
      const o = ctx.createOscillator();
      o.type = 'sine';
      o.frequency.setValueAtTime(120, t);
      o.frequency.exponentialRampToValueAtTime(38, t + 0.8);
      const g = envGain(ctx, t, 1.0, 0.01, 0.9);
      o.connect(g).connect(out);
      o.start(t); o.stop(t + 1.0);
      break;
    }
    case 'notification': {
      [987.77, 1318.51].forEach((f, i) => {
        const o = ctx.createOscillator();
        o.type = 'sine';
        o.frequency.value = f;
        const g = envGain(ctx, t + i * 0.18, 0.45, 0.005, 0.35);
        o.connect(g).connect(out);
        o.start(t + i * 0.18); o.stop(t + i * 0.18 + 0.45);
      });
      break;
    }
    case 'keyboard': {
      for (let i = 0; i < 7; i++) {
        const o = ctx.createOscillator();
        o.type = 'square';
        o.frequency.value = 900 + Math.random() * 500;
        const g = envGain(ctx, t + i * 0.055, 0.16, 0.001, 0.03);
        o.connect(g).connect(out);
        o.start(t + i * 0.055); o.stop(t + i * 0.055 + 0.05);
      }
      break;
    }
    case 'swish': {
      const src = ctx.createBufferSource();
      src.buffer = noiseBuffer(ctx, 0.3);
      const hp = ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.setValueAtTime(1800, t);
      hp.frequency.exponentialRampToValueAtTime(6000, t + 0.22);
      const g = envGain(ctx, t, 0.7, 0.02, 0.24);
      src.connect(hp).connect(g).connect(out);
      src.start(t); src.stop(t + 0.32);
      break;
    }
    case 'thud': {
      const o = ctx.createOscillator();
      o.type = 'sine';
      o.frequency.setValueAtTime(120, t);
      o.frequency.exponentialRampToValueAtTime(38, t + 0.22);
      const g = envGain(ctx, t, 0.95, 0.004, 0.3);
      o.connect(g).connect(out);
      o.start(t); o.stop(t + 0.36);
      break;
    }
    case 'sparkle': {
      [0, 0.06, 0.13, 0.21, 0.3].forEach((dt, i) => {
        const o = ctx.createOscillator();
        o.type = 'triangle';
        o.frequency.value = 1800 + i * 420;
        const g = envGain(ctx, t + dt, 0.22, 0.004, 0.18);
        o.connect(g).connect(out);
        o.start(t + dt); o.stop(t + dt + 0.22);
      });
      break;
    }
    case 'riser-short': {
      const o = ctx.createOscillator();
      o.type = 'sawtooth';
      o.frequency.setValueAtTime(180, t);
      o.frequency.exponentialRampToValueAtTime(1600, t + 0.48);
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(600, t);
      lp.frequency.exponentialRampToValueAtTime(7200, t + 0.48);
      const g = envGain(ctx, t, 0.4, 0.05, 0.46);
      o.connect(lp).connect(g).connect(out);
      o.start(t); o.stop(t + 0.55);
      break;
    }
    case 'heartbeat': {
      [0, 0.2].forEach((dt, i) => {
        const o = ctx.createOscillator();
        o.type = 'sine';
        o.frequency.setValueAtTime(90, t + dt);
        o.frequency.exponentialRampToValueAtTime(46, t + dt + 0.13);
        const g = envGain(ctx, t + dt, i === 0 ? 0.9 : 0.65, 0.006, 0.16);
        o.connect(g).connect(out);
        o.start(t + dt); o.stop(t + dt + 0.2);
      });
      break;
    }
    case 'tape-stop': {
      const src = ctx.createBufferSource();
      src.buffer = noiseBuffer(ctx, 0.75);
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(6000, t);
      lp.frequency.exponentialRampToValueAtTime(180, t + 0.7);
      const g = envGain(ctx, t, 0.55, 0.02, 0.7);
      src.connect(lp).connect(g).connect(out);
      src.start(t); src.stop(t + 0.78);
      break;
    }
    case 'cash': {
      [0, 0.11].forEach((dt, i) => {
        const o = ctx.createOscillator();
        o.type = 'square';
        o.frequency.value = i === 0 ? 2400 : 3200;
        const g = envGain(ctx, t + dt, 0.25, 0.002, 0.1);
        o.connect(g).connect(out);
        o.start(t + dt); o.stop(t + dt + 0.12);
      });
      break;
    }
    case 'boing': {
      const o = ctx.createOscillator();
      o.type = 'sine';
      o.frequency.setValueAtTime(300, t);
      o.frequency.exponentialRampToValueAtTime(900, t + 0.1);
      o.frequency.exponentialRampToValueAtTime(160, t + 0.45);
      const vib = ctx.createOscillator();
      vib.frequency.value = 18;
      const vibGain = ctx.createGain();
      vibGain.gain.value = 40;
      vib.connect(vibGain).connect(o.frequency);
      const g = envGain(ctx, t, 0.6, 0.01, 0.48);
      o.connect(g).connect(out);
      o.start(t); o.stop(t + 0.55);
      vib.start(t); vib.stop(t + 0.55);
      break;
    }
    case 'airhorn': {
      [233, 311, 466].forEach((f) => {
        const o = ctx.createOscillator();
        o.type = 'sawtooth';
        o.frequency.value = f;
        const g = envGain(ctx, t, 0.28, 0.01, 0.7);
        o.connect(g).connect(out);
        o.start(t); o.stop(t + 0.8);
      });
      break;
    }
  }
}

let sharedCtx: AudioContext | null = null;
export function getSharedAudioContext(): AudioContext {
  if (!sharedCtx) sharedCtx = new AudioContext();
  return sharedCtx;
}
