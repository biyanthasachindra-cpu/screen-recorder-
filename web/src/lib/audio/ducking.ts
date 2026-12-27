// Music ducking — dip the backing track under speech.
//
// The envelope is driven by the primary caption layer's word timings (the
// same speech map the de-silence pass uses), so the music dips exactly while
// words are spoken. Schedule points are ramped smoothly (150 ms in / 250 ms
// out) so the dip sounds like a hand on the fader, not a gate clicking.

export interface DuckPoint {
  t: number; // audio-clock seconds
  v: number; // gain value
  linear: boolean; // linearRampToValueAtTime vs setValueAtTime
}

/** Pure schedule: (speech intervals, start time, base level, dip level) → gain points. */
export function duckSchedule(
  speech: Array<[number, number]>,
  startTime: number,
  baseLevel: number,
  duckLevel: number,
): DuckPoint[] {
  const out: DuckPoint[] = [];
  if (speech.length === 0 || baseLevel <= 0) return out;
  const rampIn = 0.15;
  const rampOut = 0.25;
  const duckAt = Math.max(0, baseLevel * duckLevel);
  out.push({ t: startTime, v: baseLevel, linear: false });
  for (const [s, e] of speech) {
    if (s <= 0.001) {
      out.push({ t: startTime + rampIn, v: duckAt, linear: true });
    } else {
      out.push({ t: startTime + s - rampOut / 2, v: baseLevel, linear: false });
      out.push({ t: startTime + s + rampIn, v: duckAt, linear: true });
    }
    out.push({ t: startTime + e, v: duckAt, linear: false });
    out.push({ t: startTime + e + rampOut, v: baseLevel, linear: true });
  }
  return out;
}

/** Apply a duck schedule to an AudioContext gain node. */
export function scheduleDuckAutomation(
  gain: GainNode,
  speech: Array<[number, number]>,
  startTime: number,
  baseLevel: number,
  duckLevel: number,
): void {
  for (const p of duckSchedule(speech, startTime, baseLevel, duckLevel)) {
    if (p.linear) gain.gain.linearRampToValueAtTime(p.v, p.t);
    else gain.gain.setValueAtTime(p.v, p.t);
  }
}
