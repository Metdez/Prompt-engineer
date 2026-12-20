// Confusion matrix over the SYNTHETIC fixtures. Proves the logic, not real-camera accuracy (unmeasured).
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { DEFAULT_GESTURE_MAP, type GestureTemplate } from '../../../src/promptengine/contracts.ts';
import { captureTemplate, createGestureRecognizer, NONE_ID } from '../../../src/promptengine/gestures/index.ts';
import { makeHand, mulberry32, observe, OWNER, POSES, toObservations, type Session } from './synth.ts';

const dir = join(__dirname, 'fixtures');
const sessions: Session[] = readdirSync(dir).filter((f) => f.endsWith('.json')).map((f) => JSON.parse(readFileSync(join(dir, f), 'utf8')));

function confirmed(s: Session, library: GestureTemplate[] = []) {
  const step = createGestureRecognizer({ library });
  const ids = new Set<string>();
  for (const f of s.frames) {
    const o = step(f.t, toObservations(s, f));
    if (o) ids.add(o.id);
  }
  return [...ids].sort();
}

describe('confusion matrix (synthetic fixtures)', () => {
  it('covers the seven gestures and the required negatives', () => {
    const expects = new Set(sessions.map((s) => s.expect));
    for (const id of ['Victory', 'gesture:l', 'gesture:ok', 'Thumb_Up', 'Open_Palm', 'gesture:call_me', 'Thumb_Down', null]) assert.ok(expects.has(id), String(id));
    const labels = sessions.map((s) => s.label);
    for (const neg of ['rest', 'typing', 'talking', 'fist', 'pointing_up', 'ilove_you']) assert.ok(labels.includes(neg), neg);
  });

  it('every id the recogniser emits is a key of the default gesture map', () => {
    const emitted = [...new Set(sessions.map((s) => s.expect).filter((x) => x !== null))].sort();
    assert.deepEqual(emitted, Object.keys(DEFAULT_GESTURE_MAP).sort());
  });

  it('every positive confirms exactly its gesture; every negative confirms nothing', () => {
    const rows = sessions.map((s) => ({ session: s.label, expected: s.expect ?? '-', confirmed: confirmed(s).join(',') || '-' }));
    console.table(rows);
    for (const r of rows) assert.equal(r.confirmed, r.expected, r.session);
  });

  it('GEST-02: adding a taught gesture changes no fixture result', () => {
    const rnd = mulberry32(11);
    const frames = (pose: typeof POSES.fist) => Array.from({ length: 25 }, (_, i) => ({ t: i * 66, hand: observe(makeHand(pose, { ...OWNER, roll: i * 0.4 }, rnd, 0.004)) }));
    const none = captureTemplate(frames(POSES.fist), { id: NONE_ID, label: 'rest' });
    assert.ok(none.ok);
    const three = captureTemplate(frames(POSES.three), { id: 'gesture:three', label: 'three', target: 'swarm' }, [none.template]);
    assert.ok(three.ok);
    for (const s of sessions) assert.deepEqual(confirmed(s, [none.template, three.template]), confirmed(s), s.label);
  });
});
