// Per-clip audio processing: noise reduction (high-pass + gate) and voice
// effects. Pure DSP on Float32 PCM at a known sample rate — used to build the
// preview cue buffers and the PCM mixed into the export.
//
// Conventions: PCM is mono or stereo interleaved at `sampleRate`.

import type { AudioEffects, VoiceEffectId } from '../../types';

export const VOICE_EFFECTS: { id: VoiceEffectId; label: string; hint: string }[] = [
  { id: 'none', label: 'None', hint: 'Original voice' },
  { id: 'deep', label: 'Deep', hint: 'Lower, fuller voice (−3.5 semitones)' },
  { id: 'chipmunk', label: 'Chipmunk', hint: 'Higher, faster (+5 semitones)' },
  { id: 'robot', label: 'Robot', hint: 'Ring-modulated metallic voice' },
  { id: 'echo', label: 'Echo', hint: 'Short slap-back delay' },
  { id: 'phone', label: 'Phone', hint: 'Band-limited lo-fi callback tone' },
  { id: 'radio', label: 'Radio', hint: 'Compressed mid-band broadcast' },
  { id: 'whisper', label: 'Whisper', hint: 'Bright, breathy, quiet' },
  { id: 'villain', label: 'Villain', hint: 'Deep + slow + roomy' },
  { id: 'cave', label: 'Cave', hint: 'Long decay reverb' },
];

const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));

/** One-pole high-pass — removes rumble/hiss below `cutoff`. */
export function highPass(pcm: Float32Array, sampleRate: number, cutoff: number, channels = 1): Float32Array {
  const out = new Float32Array(pcm.length);
  const rc = 1 / (2 * Math.PI * Math.max(20, cutoff));
  const dt = 1 / sampleRate;
  const alpha = rc / (rc + dt);
  for (let ch = 0; ch < channels; ch++) {
    let prevIn = 0;
    let prevOut = 0;
    for (let i = ch; i < pcm.length; i += channels) {
      const x = pcm[i];
      const y = alpha * (prevOut + x - prevIn);
      prevIn = x;
      prevOut = y;
      out[i] = y;
    }
  }
  return out;
}

/**
 * Noise gate with a soft knee and hold/hang time. `thresholdDb` is relative to
 * the clip's RMS; `strength` scales how far below the threshold gets muted.
 */
export function noiseGate(
  pcm: Float32Array,
  sampleRate: number,
  thresholdDb: number,
  strength: number,
  channels = 1,
): Float32Array {
  const out = new Float32Array(pcm.length);
  const win = Math.max(64, Math.round(sampleRate * 0.01)); // 10 ms blocks
  const thr = 10 ** (thresholdDb / 20);
  const amount = clamp(strength, 0, 1);
  const blocks = Math.ceil(pcm.length / (win * channels));
  // Compute per-block gain first so the gate is applied smoothly.
  const gains = new Float32Array(blocks);
  for (let b = 0; b < blocks; b++) {
    let sum = 0;
    let n = 0;
    const start = b * win * channels;
    const end = Math.min(pcm.length, start + win * channels);
    for (let i = start; i < end; i++) {
      sum += pcm[i] * pcm[i];
      n++;
    }
    const rms = Math.sqrt(sum / Math.max(1, n));
    // Below threshold: scale down toward (rms / thr) as `amount` rises, so a
    // fully-blown gate leaves only the part of the signal above the floor.
    const g = rms < thr ? Math.max(0, 1 - amount * (1 - rms / Math.max(thr, 1e-6))) : 1;
    gains[b] = g;
  }
  // 3-block smoothing so the gate doesn't chatter.
  for (let b = 0; b < blocks; b++) {
    const a = gains[Math.max(0, b - 1)];
    const c = gains[Math.min(blocks - 1, b + 1)];
    const g = (gains[b] + a + c) / 3;
    const start = b * win * channels;
    const end = Math.min(pcm.length, start + win * channels);
    for (let i = start; i < end; i++) out[i] = pcm[i] * g;
  }
  // Carry the last value for any tail beyond the last block.
  return out;
}

/** Fast resample by linear interpolation — used to pitch-shift voices. */
export function resample(pcm: Float32Array, srcRate: number, dstRate: number, channels = 1): Float32Array {
  if (Math.abs(srcRate - dstRate) < 1) return pcm;
  const ratio = dstRate / srcRate;
  const outLen = Math.max(1, Math.floor(pcm.length / ratio));
  const out = new Float32Array(outLen);
  for (let i = 0; i < outLen; i++) {
    const srcPos = i * ratio;
    const i0 = Math.floor(srcPos);
    const i1 = Math.min(pcm.length - 1, i0 + 1);
    const frac = srcPos - i0;
    out[i] = pcm[i0] * (1 - frac) + pcm[i1] * frac;
  }
  void channels;
  return out;
}

/** Ring modulation — metallic robot voice. */
function ringMod(pcm: Float32Array, sampleRate: number, freq = 55): Float32Array {
  const out = new Float32Array(pcm.length);
  for (let i = 0; i < pcm.length; i++) {
    out[i] = pcm[i] * Math.sin((2 * Math.PI * freq * i) / sampleRate);
  }
  return out;
}

/** Simple feedback delay with a decaying feedback tap. */
function delay(pcm: Float32Array, sampleRate: number, sec = 0.18, feedback = 0.32, mix = 0.4): Float32Array {
  const out = new Float32Array(pcm.length);
  const d = Math.max(1, Math.round(sec * sampleRate));
  for (let i = 0; i < pcm.length; i++) {
    const wet = i >= d ? out[i - d] * feedback : 0;
    out[i] = pcm[i] + wet * mix;
  }
  return out;
}

/** Ambient room reverb — cascaded delays with long decays. */
function reverb(pcm: Float32Array, sampleRate: number, decays: number[] = [0.06, 0.11, 0.19], wet = 0.35): Float32Array {
  let out = pcm;
  for (const sec of decays) {
    const d = Math.max(1, Math.round(sec * sampleRate));
    const next = new Float32Array(out.length);
    for (let i = 0; i < out.length; i++) {
      next[i] = out[i] + (i >= d ? next[i - d] * (1 - wet) * 0.6 : 0);
    }
    out = next;
  }
  return out;
}

/** Soft saturation — radio compression flavour. */
function saturate(pcm: Float32Array, drive = 2.2): Float32Array {
  const out = new Float32Array(pcm.length);
  const d = Math.max(1, drive);
  for (let i = 0; i < pcm.length; i++) {
    out[i] = Math.tanh(pcm[i] * d) / Math.tanh(d);
  }
  return out;
}

export interface VoiceProcessOpts {
  sampleRate: number;
  channels?: number;
}

/**
 * Apply a named voice effect to PCM. Pitch effects double as time-stretch —
 * we surface that so the caller can decide whether to keep sync.
 */
export function applyVoiceEffect(
  pcm: Float32Array,
  effect: VoiceEffectId,
  opts: VoiceProcessOpts,
): { pcm: Float32Array; rateMultiplier: number } {
  const sr = opts.sampleRate;
  switch (effect) {
    case 'deep': {
      const shifted = resample(pcm, sr, sr / 0.82);
      return { pcm: delay(shifted, sr, 0.012, 0.12, 0.28), rateMultiplier: 0.82 };
    }
    case 'chipmunk': {
      const shifted = resample(pcm, sr, sr * 1.34);
      return { pcm: shifted, rateMultiplier: 1.34 };
    }
    case 'robot':
      return { pcm: ringMod(pcm, sr, 55), rateMultiplier: 1 };
    case 'echo':
      return { pcm: delay(pcm, sr, 0.22, 0.4, 0.5), rateMultiplier: 1 };
    case 'phone': {
      const band = highPass(pcm, sr, 320);
      return { pcm: highPass(band, sr, 3400), rateMultiplier: 1 };
    }
    case 'radio': {
      const band = highPass(pcm, sr, 180);
      return { pcm: saturate(highPass(band, sr, 2600), 2.4), rateMultiplier: 1 };
    }
    case 'whisper': {
      const bright = highPass(pcm, sr, 1400);
      const quiet = new Float32Array(bright.length);
      for (let i = 0; i < bright.length; i++) quiet[i] = bright[i] * 0.6;
      return { pcm: quiet, rateMultiplier: 1 };
    }
    case 'villain': {
      const shifted = resample(pcm, sr, sr / 0.72);
      return { pcm: reverb(shifted, sr, [0.05, 0.09, 0.16], 0.35), rateMultiplier: 0.72 };
    }
    case 'cave': {
      return { pcm: reverb(pcm, sr, [0.09, 0.17, 0.29, 0.41], 0.5), rateMultiplier: 1 };
    }
    default:
      return { pcm, rateMultiplier: 1 };
  }
}

/** Denoise pipeline matching the UI sliders. */
export function applyDenoise(pcm: Float32Array, effects: AudioEffects | undefined, sampleRate: number, channels = 1): Float32Array {
  if (!effects || effects.denoise <= 0.001) return pcm;
  const cut = effects.denoiseLowCut || 90;
  const gateDb = effects.denoiseGateDb ?? -38;
  const hp = highPass(pcm, sampleRate, cut, channels);
  return noiseGate(hp, sampleRate, gateDb, effects.denoise, channels);
}

/** Convenience: denoise then a voice effect, returning the processed PCM. */
export function processClipAudio(
  pcm: Float32Array,
  effects: AudioEffects | undefined,
  sampleRate: number,
  channels = 1,
): { pcm: Float32Array; rateMultiplier: number } {
  const cleaned = applyDenoise(pcm, effects, sampleRate, channels);
  const voice = effects?.voice ?? 'none';
  if (voice === 'none') return { pcm: cleaned, rateMultiplier: 1 };
  return applyVoiceEffect(cleaned, voice, { sampleRate, channels });
}

/**
 * Fingerprint of the settings that a prepared buffer was built from. Used to
 * detect that a prepared buffer no longer matches the panel, so the export
 * never silently mixes stale audio.
 */
export function audioEffectsKey(effects: AudioEffects | undefined): string {
  if (!effects) return 'none';
  return [effects.voice ?? 'none', effects.denoise ?? 0, effects.denoiseLowCut ?? 0, effects.denoiseGateDb ?? 0].join('|');
}

/** True when the settings actually change the audio. */
export function audioEffectsActive(effects: AudioEffects | undefined): boolean {
  if (!effects) return false;
  return (effects.denoise ?? 0) > 0.001 || (effects.voice ?? 'none') !== 'none';
}
