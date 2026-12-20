// Decides which MediaPipe task runs on each loop tick. At most one task per tick,
// so face and hand interleave and one tick never pays for both.
// The loop ticks every TICK_MS (25 Hz); 15 Hz hand + 10 Hz face exactly fills it.

export type VisionTask = 'face' | 'hand';

export const TICK_MS = 40;
export const BASE_MS: Record<VisionTask, number> = { hand: 1000 / 15, face: 100 };
// Stretch hands first (they only need ~8 Hz), then face (~5-6 Hz), then both down to 4 Hz.
const STAGES: Record<VisionTask, number>[] = [
  BASE_MS,
  { hand: 125, face: 100 },
  { hand: 125, face: 180 },
  { hand: 250, face: 250 },
];
// shortcut: 40% of one core is the research target; real budgets come from the target-hardware spike.
export const MAX_LOAD = 0.4;
const EASE_LOAD = 0.2;
const EMA = 0.2;
const MAX_CREDIT = 1.5; // after a stall, catch up by at most one extra run

export interface Scheduler {
  /** The task to run now, or null. Call once per tick. */
  next(now: number): VisionTask | null;
  /** Report how long a task took, in ms. */
  report(task: VisionTask, costMs: number): void;
  intervals(): Record<VisionTask, number>;
}

export function createScheduler(): Scheduler {
  const cost: Record<VisionTask, number | null> = { face: null, hand: null };
  // Weighted round robin: each task earns dt/interval credit per tick and runs when it holds a whole one.
  const credit: Record<VisionTask, number> = { face: 1, hand: 1 };
  let lastNow: number | null = null;
  let stage = 0;

  const load = () => {
    const iv = STAGES[stage];
    return (cost.face ?? 0) / iv.face + (cost.hand ?? 0) / iv.hand;
  };

  return {
    next(now) {
      const iv = STAGES[stage];
      const dt = lastNow === null ? 0 : Math.max(0, now - lastNow);
      lastNow = now;
      credit.face = Math.min(MAX_CREDIT, credit.face + dt / iv.face);
      credit.hand = Math.min(MAX_CREDIT, credit.hand + dt / iv.hand);
      const pick: VisionTask = credit.hand >= credit.face ? 'hand' : 'face';
      if (credit[pick] < 1 - 1e-9) return null;
      credit[pick] -= 1;
      return pick;
    },
    report(task, costMs) {
      cost[task] = cost[task] === null ? costMs : cost[task]! * (1 - EMA) + costMs * EMA;
      if (load() > MAX_LOAD && stage < STAGES.length - 1) stage++;
      else if (stage > 0) {
        stage--;
        if (load() > EASE_LOAD) stage++; // only step back up to the faster stage if it has room
      }
    },
    intervals() {
      return { ...STAGES[stage] };
    },
  };
}
