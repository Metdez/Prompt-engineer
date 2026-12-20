import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { GESTURE_DEFAULTS } from '../../../src/promptengine/gestures/index.ts';
import { createHoldTracker } from '../../../src/promptengine/gestures/tracker.ts';

// feed [t, id|null] pairs, return [t, emitted id|null, onset] per step
function run(seq: [number, string | null][]) {
  const step = createHoldTracker(GESTURE_DEFAULTS);
  return seq.map(([t, id]) => {
    const o = step(t, id ? { id, score: 0.8 } : null);
    return [t, o?.id ?? null, o?.onset ?? false] as const;
  });
}
const every = (from: number, to: number, dt: number, id: string | null) => {
  const out: [number, string | null][] = [];
  for (let t = from; t <= to; t += dt) out.push([t, id]);
  return out;
};

describe('hold tracker (GEST-07)', () => {
  it('emits only after the per-gesture hold, by time not frame count', () => {
    const r = run(every(0, 700, 100, 'Victory')); // Victory holds 400 ms
    assert.deepEqual(r.filter((x) => x[1]).map((x) => x[0]), [400, 500, 600, 700]);
    const slow = run([[0, 'Victory'], [130, 'Victory'], [260, 'Victory'], [390, 'Victory'], [400, 'Victory']]);
    assert.equal(slow[3][1], null);
    assert.equal(slow[4][1], 'Victory');
  });

  it('open palm needs 800 ms, thumbs down 600 ms', () => {
    assert.equal(run(every(0, 700, 100, 'Open_Palm')).at(-1)![1], null);
    assert.equal(run(every(0, 800, 100, 'Open_Palm')).at(-1)![1], 'Open_Palm');
    assert.equal(run(every(0, 500, 100, 'Thumb_Down')).at(-1)![1], null);
    assert.equal(run(every(0, 600, 100, 'Thumb_Down')).at(-1)![1], 'Thumb_Down');
  });

  it('onset is true once per hold', () => {
    const r = run(every(0, 1000, 100, 'Victory'));
    assert.deepEqual(r.filter((x) => x[2]).map((x) => x[0]), [400]);
  });

  it('a gap under 320 ms keeps the hold; a longer gap restarts it', () => {
    const kept = run([[0, 'Victory'], [100, 'Victory'], [400, 'Victory']]);
    assert.equal(kept.at(-1)![1], 'Victory');
    const reset = run([[0, 'Victory'], [100, 'Victory'], [450, 'Victory'], [600, 'Victory'], [850, 'Victory']]);
    assert.equal(reset[3][1], null);
    assert.equal(reset[4][1], 'Victory'); // 400 ms after the restart at 450
  });

  it('confirms when hands are checked only every ~250 ms, as under CPU load', () => {
    // Measured hand-tick gaps from the real pipeline on a fake camera: 235-282 ms.
    const ts = [0, 137, 380, 618, 900, 1142];
    const v = run(ts.map((t) => [t, 'Victory'] as [number, string]));
    assert.equal(v.find((x) => x[1] === 'Victory')?.[0], 618); // 400 ms hold
    const l = run(ts.map((t) => [t, 'gesture:l'] as [number, string]));
    assert.equal(l.find((x) => x[1] === 'gesture:l')?.[0], 618); // 500 ms hold
    assert.ok(v.slice(3).every((x) => x[1] === 'Victory'), 'stays emitted between slow ticks');
  });

  it('stays emitted through a short drop, released after 350 ms', () => {
    const r = run([...every(0, 400, 100, 'Victory'), [500, null], [600, null], [700, null], [760, null]]);
    assert.deepEqual(r.slice(-4).map((x) => x[1]), ['Victory', 'Victory', 'Victory', null]);
    const back = run([...every(0, 400, 100, 'Victory'), [500, null], [600, 'Victory']]);
    assert.deepEqual(back.slice(-2).map((x) => [x[1], x[2]]), [['Victory', false], ['Victory', false]]);
  });

  it('switching gesture needs the new gesture its own full hold', () => {
    const r = run([...every(0, 400, 100, 'Victory'), ...every(500, 1000, 100, 'gesture:l')]);
    const byT = Object.fromEntries(r.map((x) => [x[0], x[1]]));
    assert.equal(byT[700], 'Victory'); // still inside exit hysteresis
    assert.equal(byT[800], null);
    assert.equal(byT[900], null);
    assert.equal(byT[1000], 'gesture:l'); // 500 ms after 500
  });

  it('a pose passed through briefly never fires', () => {
    const r = run([...every(0, 300, 100, 'Victory'), ...every(400, 800, 100, null)]);
    assert.ok(r.every((x) => x[1] === null));
  });
});
