import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { createScheduler, TICK_MS } from '../../../src/promptengine/signals/scheduler.ts';

function run(s: ReturnType<typeof createScheduler>, ms: number, cost?: { face: number; hand: number }) {
  const ran: (string | null)[] = [];
  for (let t = 0; t < ms; t += TICK_MS) {
    const task = s.next(t);
    ran.push(task);
    if (task && cost) s.report(task, cost[task]);
  }
  return ran;
}

describe('vision scheduler', () => {
  it('runs one task per tick, interleaved, at 15 Hz hand and 10 Hz face', () => {
    const ran = run(createScheduler(), 2000);
    assert.deepEqual(ran.slice(0, 5), ['hand', 'face', 'hand', 'face', 'hand']);
    assert.equal(ran.filter((r) => r === 'hand').length, 30);
    assert.equal(ran.filter((r) => r === 'face').length, 20);
  });

  it('stretches hands first when a tick overruns the budget', () => {
    const s = createScheduler();
    s.report('face', 10);
    s.report('hand', 30); // 10/100 + 30/66.7 = 0.55 > 0.4
    assert.deepEqual(s.intervals(), { hand: 125, face: 100 });
  });

  it('then stretches the face, then both', () => {
    const s = createScheduler();
    s.report('face', 30);
    s.report('hand', 40);
    assert.deepEqual(s.intervals(), { hand: 125, face: 100 });
    s.report('hand', 40);
    assert.deepEqual(s.intervals(), { hand: 125, face: 180 });
    s.report('hand', 40);
    assert.deepEqual(s.intervals(), { hand: 250, face: 250 });
  });

  it('goes back to full rate once the cost drops', () => {
    const s = createScheduler();
    s.report('face', 10);
    s.report('hand', 30);
    for (let i = 0; i < 40; i++) s.report('hand', 2);
    assert.deepEqual(s.intervals(), { hand: 1000 / 15, face: 100 });
  });

  it('at a slower stage some ticks run nothing', () => {
    const s = createScheduler();
    s.report('face', 60);
    s.report('hand', 60);
    s.report('hand', 60);
    s.report('hand', 60);
    const ran = run(s, 2000);
    assert.equal(ran.filter((r) => r === 'hand').length, 8);
    assert.equal(ran.filter((r) => r === 'face').length, 8);
    assert.ok(ran.includes(null));
  });
});
