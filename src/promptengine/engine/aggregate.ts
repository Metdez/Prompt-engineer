export function quantile(sorted: number[], p: number): number | null {
  if (sorted.length === 0) return null;
  const idx = p * (sorted.length - 1);
  const lo = Math.floor(idx);
  const hi = Math.ceil(idx);
  if (lo === hi) return sorted[lo];
  return sorted[lo] + (sorted[hi] - sorted[lo]) * (idx - lo);
}

export function quantileUnsorted(xs: number[], p: number): number | null {
  if (xs.length === 0) return null;
  return quantile([...xs].sort((a, b) => a - b), p);
}

export interface SustainedPeakResult {
  raw: number;
  tStart: number;
  tEnd: number;
}

export function sustainedPeak(
  ts: number[],
  xs: number[],
  holdMs: number,
  q: number,
): SustainedPeakResult {
  let best: SustainedPeakResult | null = null;
  for (let i = 0; i < ts.length; i++) {
    const w: number[] = [];
    let j = i;
    while (j >= 0 && ts[i] - ts[j] < holdMs) {
      w.push(xs[j]);
      j--;
    }
    if (j < 0 && ts[i] - ts[0] < holdMs * 0.75) continue;
    const sorted = [...w].sort((a, b) => a - b);
    const v = quantile(sorted, q);
    if (v === null) continue;
    if (best === null || v > best.raw) {
      best = { raw: v, tStart: ts[j + 1], tEnd: ts[i] };
    }
  }
  return best ?? { raw: 0, tStart: 0, tEnd: 0 };
}

export interface NodResult {
  amplitude: number;
  tStart: number;
  tEnd: number;
}

export function nodAmplitude(
  ts: number[],
  pitch: number[],
  gateDeg = 3,
  minSwingMs = 150,
  maxSwingMs = 600,
  minCycles = 3,
  windowMs = 1500,
): NodResult {
  if (ts.length < 5) return { amplitude: 0, tStart: 0, tEnd: 0 };

  const smoothed = detrendMovingAvg(ts, pitch, 1100);
  const extrema = zigzag(ts, smoothed, gateDeg);

  const halfSwings: { amp: number; tStart: number; tEnd: number }[] = [];
  for (let i = 1; i < extrema.length; i++) {
    const dt = extrema[i].t - extrema[i - 1].t;
    if (dt >= minSwingMs && dt <= maxSwingMs) {
      halfSwings.push({
        amp: Math.abs(extrema[i].v - extrema[i - 1].v),
        tStart: extrema[i - 1].t,
        tEnd: extrema[i].t,
      });
    }
  }

  if (halfSwings.length < minCycles) return { amplitude: 0, tStart: 0, tEnd: 0 };

  let bestAmp = 0;
  let bestStart = 0;
  let bestEnd = 0;

  for (let i = 0; i <= halfSwings.length - minCycles; i++) {
    const span = halfSwings[i + minCycles - 1].tEnd - halfSwings[i].tStart;
    if (span > windowMs) continue;
    let minAmp = Infinity;
    for (let j = i; j < i + minCycles; j++) {
      minAmp = Math.min(minAmp, halfSwings[j].amp);
    }
    if (minAmp > bestAmp) {
      bestAmp = minAmp;
      bestStart = halfSwings[i].tStart;
      bestEnd = halfSwings[i + minCycles - 1].tEnd;
    }
  }

  return { amplitude: bestAmp, tStart: bestStart, tEnd: bestEnd };
}

function detrendMovingAvg(
  ts: number[],
  xs: number[],
  windowMs: number,
): number[] {
  const out: number[] = new Array(xs.length);
  const halfW = windowMs / 2;
  for (let i = 0; i < xs.length; i++) {
    let sum = 0;
    let count = 0;
    for (let j = 0; j < xs.length; j++) {
      if (Math.abs(ts[j] - ts[i]) <= halfW) {
        sum += xs[j];
        count++;
      }
    }
    out[i] = count > 0 ? xs[i] - sum / count : 0;
  }
  return out;
}

interface Extremum {
  t: number;
  v: number;
}

function zigzag(ts: number[], xs: number[], gate: number): Extremum[] {
  if (xs.length < 2) return [];
  const extrema: Extremum[] = [{ t: ts[0], v: xs[0] }];
  let dir = 0;
  let pivot = xs[0];
  let pivotT = ts[0];

  for (let i = 1; i < xs.length; i++) {
    const diff = xs[i] - pivot;
    if (dir === 0) {
      if (Math.abs(diff) >= gate) {
        dir = diff > 0 ? 1 : -1;
        pivot = xs[i];
        pivotT = ts[i];
        extrema.push({ t: pivotT, v: pivot });
      }
    } else if (dir === 1) {
      if (xs[i] > pivot) {
        pivot = xs[i];
        pivotT = ts[i];
        extrema[extrema.length - 1] = { t: pivotT, v: pivot };
      } else if (pivot - xs[i] >= gate) {
        dir = -1;
        pivot = xs[i];
        pivotT = ts[i];
        extrema.push({ t: pivotT, v: pivot });
      }
    } else {
      if (xs[i] < pivot) {
        pivot = xs[i];
        pivotT = ts[i];
        extrema[extrema.length - 1] = { t: pivotT, v: pivot };
      } else if (xs[i] - pivot >= gate) {
        dir = 1;
        pivot = xs[i];
        pivotT = ts[i];
        extrema.push({ t: pivotT, v: pivot });
      }
    }
  }
  return extrema;
}

export function longestPause(
  ts: number[],
  speaking: boolean[],
  bridgeMs = 150,
): number {
  if (ts.length < 2) return 0;

  let firstSpeech = -1;
  let lastSpeech = -1;
  for (let i = 0; i < speaking.length; i++) {
    if (speaking[i]) {
      if (firstSpeech === -1) firstSpeech = i;
      lastSpeech = i;
    }
  }
  if (firstSpeech === -1 || lastSpeech <= firstSpeech) return 0;

  let maxPause = 0;
  let pauseStart: number | null = null;

  for (let i = firstSpeech; i <= lastSpeech; i++) {
    if (!speaking[i]) {
      if (pauseStart === null) {
        pauseStart = ts[i];
      }
    } else {
      if (pauseStart !== null) {
        const gap = ts[i] - pauseStart;
        if (gap >= bridgeMs) {
          maxPause = Math.max(maxPause, gap);
        }
        pauseStart = null;
      }
    }
  }

  if (pauseStart !== null) {
    const gap = ts[lastSpeech] - pauseStart;
    if (gap >= bridgeMs) {
      maxPause = Math.max(maxPause, gap);
    }
  }

  return maxPause;
}

export function heldMs(
  ts: number[],
  ids: (string | null)[],
  scores: number[],
  id: string,
  minScore = 0.5,
  bridgeMs = 250,
): number {
  let best = 0;
  let s: number | null = null;
  let lastOk = 0;

  for (let i = 0; i < ts.length; i++) {
    if (ids[i] === id && scores[i] >= minScore) {
      if (s === null || ts[i] - lastOk > bridgeMs) {
        s = ts[i];
      }
      lastOk = ts[i];
      best = Math.max(best, lastOk - s);
    }
  }
  return best;
}
