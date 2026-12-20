// Pure, time-based aggregators. Every duration is in ms from `t`, never a frame count,
// so 10 Hz and 15 Hz timelines give the same answer. None of these see sensitivity.

export interface Agg {
  raw: number;
  tStart: number;
  tEnd: number;
}

/** Nearest-rank quantile (lower index), p in [0,1]. */
export function quantile(xs: number[], p: number): number {
  const s = [...xs].sort((a, b) => a - b);
  return s[Math.floor(p * (s.length - 1))];
}

/**
 * The highest value held for about `holdMs`: the largest q-quantile over any window that spans
 * at least 3/4 of `holdMs`. A one-frame spike or a flicker cannot count.
 */
export function sustainedPeak(ts: number[], xs: number[], holdMs: number, q: number): Agg | null {
  let best: Agg | null = null;
  for (let i = 0, j = 0; i < ts.length; i++) {
    while (ts[i] - ts[j] > holdMs) j++;
    if (ts[i] - ts[j] < holdMs * 0.75) continue;
    const v = quantile(xs.slice(j, i + 1), q);
    if (!best || v > best.raw) best = { raw: v, tStart: ts[j], tEnd: ts[i] };
  }
  return best;
}

/**
 * Nod amplitude in degrees: detrend pitch with a centred moving average, find zigzag extrema with a
 * fixed reversal gate, and return the largest A such that three consecutive half-swings, each
 * minMs..maxMs long and together within spanMs, all swing at least A.
 */
export function nodAmplitude(
  ts: number[], xs: number[],
  o: { gate: number; minMs: number; maxMs: number; spanMs: number; detrendMs: number },
): Agg | null {
  const d = xs.map((x, i) => {
    let sum = 0, n = 0;
    for (let j = 0; j < xs.length; j++) if (Math.abs(ts[j] - ts[i]) <= o.detrendMs / 2) { sum += xs[j]; n++; }
    return x - sum / n;
  });
  const ext: number[] = []; // indexes of extrema
  let dir = 0, c = 0, hi = 0, lo = 0;
  for (let i = 1; i < d.length; i++) {
    if (dir === 0) {
      if (d[i] > d[hi]) hi = i;
      if (d[i] < d[lo]) lo = i;
      if (d[hi] - d[lo] >= o.gate) { ext.push(Math.min(hi, lo)); dir = hi > lo ? 1 : -1; c = Math.max(hi, lo); }
    } else if (dir * (d[i] - d[c]) > 0) c = i;
    else if (dir * (d[c] - d[i]) >= o.gate) { ext.push(c); dir = -dir; c = i; }
  }
  if (dir !== 0) ext.push(c);
  let best: Agg | null = null;
  const ok = (k: number) => { const ms = ts[ext[k + 1]] - ts[ext[k]]; return ms >= o.minMs && ms <= o.maxMs; };
  for (let k = 0; k + 3 < ext.length; k++) {
    if (!ok(k) || !ok(k + 1) || !ok(k + 2) || ts[ext[k + 3]] - ts[ext[k]] > o.spanMs) continue;
    const a = Math.min(...[0, 1, 2].map((m) => Math.abs(d[ext[k + m + 1]] - d[ext[k + m]])));
    if (!best || a > best.raw) best = { raw: a, tStart: ts[ext[k]], tEnd: ts[ext[k + 3]] };
  }
  return best;
}

/**
 * Longest silence in seconds strictly between the first and last speaking frame (xs: 1 = speaking).
 * Speech blips shorter than bridgeMs inside the recording are treated as silence.
 */
export function longestPause(ts: number[], xs: number[], bridgeMs: number): Agg | null {
  const runs: { s: number; e: number }[] = [];
  for (let i = 0; i < ts.length; i++) {
    if (!xs[i]) continue;
    if (i > 0 && xs[i - 1] && runs.length) runs[runs.length - 1].e = ts[i];
    else runs.push({ s: ts[i], e: ts[i] });
  }
  const kept = runs.filter((r, i) => i === 0 || i === runs.length - 1 || r.e - r.s >= bridgeMs);
  let best: Agg | null = null;
  for (let i = 1; i < kept.length; i++) {
    const gap = kept[i].s - kept[i - 1].e;
    if (!best || gap / 1000 > best.raw) best = { raw: gap / 1000, tStart: kept[i - 1].e, tEnd: kept[i].s };
  }
  return best;
}

/** Longest span (ms) of `ok` frames, gaps up to bridgeMs bridged. null when never ok. */
export function heldSpan(ts: number[], ok: boolean[], bridgeMs: number): Agg | null {
  let best: Agg | null = null, start = 0, last = -Infinity;
  for (let i = 0; i < ts.length; i++) {
    if (!ok[i]) continue;
    if (ts[i] - last > bridgeMs) start = ts[i];
    last = ts[i];
    if (!best || last - start > best.raw) best = { raw: last - start, tStart: start, tEnd: last };
  }
  return best;
}
