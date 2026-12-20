import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { faceFeatures, headPose } from '../../../src/promptengine/signals/face.ts';

const fixture = JSON.parse(readFileSync(new URL('./fixtures/face-result.json', import.meta.url), 'utf8'));

function landmarks(cheekL: [number, number], cheekR: [number, number]) {
  const pts = Array.from({ length: 478 }, () => ({ x: 0.5, y: 0.5 }));
  pts[234] = { x: cheekL[0], y: cheekL[1] };
  pts[454] = { x: cheekR[0], y: cheekR[1] };
  return [pts];
}

// Column-major 4x4: columns are (R col0, 0), (R col1, 0), (R col2, 0), (t, 1).
const S20 = 0.3420201433;
const C20 = 0.9396926208;
const rotX20 = [1, 0, 0, 0, 0, C20, S20, 0, 0, -S20, C20, 0, 0, 0, -60, 1];
const rotY20 = [C20, 0, -S20, 0, 0, 1, 0, 0, S20, 0, C20, 0, 0, 0, -60, 1];
const rotZ20 = [C20, S20, 0, 0, -S20, C20, 0, 0, 0, 0, 1, 0, 0, 0, -60, 1];

const close = (a: number, b: number, eps = 0.01) => assert.ok(Math.abs(a - b) < eps, `${a} != ${b}`);

describe('headPose (column-major matrix)', () => {
  it('identity is 0/0/0', () => {
    const p = headPose([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 5, 6, 7, 1]);
    close(p.pitch, 0); close(p.yaw, 0); close(p.roll, 0);
  });
  it('rotation about x reads as pitch only', () => {
    const p = headPose(rotX20);
    close(p.pitch, 20); close(p.yaw, 0); close(p.roll, 0);
  });
  it('rotation about y reads as yaw only', () => {
    const p = headPose(rotY20);
    close(p.pitch, 0); close(p.yaw, 20); close(p.roll, 0);
  });
  it('rotation about z reads as roll only', () => {
    const p = headPose(rotZ20);
    close(p.pitch, 0); close(p.yaw, 0); close(p.roll, 20);
  });
  it('the measured near-frontal matrix gives about 3.9 / 1.9 / 0.9 degrees', () => {
    const p = headPose(fixture.facialTransformationMatrixes[0].data);
    close(p.pitch, 3.865); close(p.yaw, 1.855); close(p.roll, 0.884);
  });
});

describe('faceFeatures', () => {
  it('keeps only the used blendshapes, fills missing ones with 0, ignores _neutral', () => {
    const f = faceFeatures({ ...fixture, faceLandmarks: landmarks([0.3, 0.5], [0.7, 0.5]) })!;
    assert.deepEqual(f.blendshapes, {
      browDownLeft: 0.31, browDownRight: 0.29, browInnerUp: 0.05,
      mouthSmileLeft: 0.12, mouthSmileRight: 0.1,
      mouthFrownLeft: 0, mouthFrownRight: 0,
      noseSneerLeft: 0, noseSneerRight: 0,
      eyeSquintLeft: 0, eyeSquintRight: 0,
      jawOpen: 0.42,
      eyeLookUpLeft: 0, eyeLookUpRight: 0,
    });
    close(f.faceWidth, 0.4);
    assert.equal('confidence' in f, false);
    close(f.headPose.pitch, 3.865);
  });
  it('returns null when no face was found', () => {
    assert.equal(faceFeatures({ faceLandmarks: [], faceBlendshapes: [], facialTransformationMatrixes: [] }), null);
  });
});
