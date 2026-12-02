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
  | 'airhorn';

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
