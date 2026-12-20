// SYNTHETIC hand model for tests only: a jointed hand projected orthographically. Not camera data.
// Hand frame: x across the palm (thumb side negative for a LEFT hand), y along the fingers, z out of the palm toward the camera.
// That is MediaPipe's un-mirrored convention: a right palm to the camera shows its thumb on the image's right.
import type { HandObservation, Landmark } from '../../../src/promptengine/gestures/index.ts';

type V3 = [number, number, number];

export interface Pose {
  thumb: { angle: number; curl: number }; // angle from the finger axis toward the thumb side, degrees
  curls: [number, number, number, number]; // index, middle, ring, pinky: 0 straight, 1 fully curled
  splay?: [number, number, number, number]; // degrees, positive toward the pinky side
  pinch?: boolean; // thumb tip on index tip (OK sign)
}

export interface Place {
  wrist: [number, number]; // image position of the wrist (may be outside 0..1)
  scale: number; // wrist to middle knuckle in frame heights
  roll?: number; // degrees, counter-clockwise on screen
  yaw?: number; // degrees about the finger axis; 180 shows the back of the hand
  pitch?: number; // degrees; positive tips the fingers toward the camera
  left?: boolean;
  aspect?: number;
}

const MCP: [number, number][] = [[-0.3, 0.95], [0, 1], [0.25, 0.92], [0.45, 0.82]];
const SEG = [[0.42, 0.26, 0.2], [0.47, 0.3, 0.22], [0.43, 0.28, 0.2], [0.33, 0.2, 0.18]];
const SPLAY: [number, number, number, number] = [-8, 0, 7, 15];
const BEND = [80, 100, 70];
const THUMB_SEG = [0.33, 0.28, 0.24];
const THUMB_BEND = [40, 70, 60];
const rad = (d: number) => (d * Math.PI) / 180;
const add = (a: V3, b: V3, k = 1): V3 => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];

export function mulberry32(seed: number) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function makeHand(pose: Pose, place: Place, rnd: () => number = () => 0.5, noise = 0): Landmark[] {
  const pts: V3[] = new Array(21);
  pts[0] = [0, 0, 0];
  const splay = pose.splay ?? SPLAY;
  for (let f = 0; f < 4; f++) {
    let p: V3 = [MCP[f][0], MCP[f][1], 0];
    pts[5 + 4 * f] = p;
    let a = 0;
    for (let k = 0; k < 3; k++) {
      a += pose.curls[f] * BEND[k];
      const s = rad(splay[f]);
      p = add(p, [Math.sin(s) * Math.cos(rad(a)), Math.cos(s) * Math.cos(rad(a)), Math.sin(rad(a))], SEG[f][k]);
      pts[6 + 4 * f + k] = p;
    }
  }
  let p: V3 = [-0.22, 0.28, 0];
  pts[1] = p;
  let phi = pose.thumb.angle;
  for (let k = 0; k < 3; k++) {
    phi -= pose.thumb.curl * THUMB_BEND[k];
    p = add(p, [-Math.sin(rad(phi)), Math.cos(rad(phi)), Math.sin(rad(pose.thumb.curl * 30))], THUMB_SEG[k]);
    pts[2 + k] = p;
  }
  if (pose.pinch) {
    pts[4] = add(pts[8], [-0.03, 0, 0.02]);
    pts[3] = add(add(pts[2], pts[4]).map((v) => v / 2) as V3, [-0.08, 0, 0]);
  }

  const aspect = place.aspect ?? 4 / 3;
  const [cy, sy] = [Math.cos(rad(place.yaw ?? 0)), Math.sin(rad(place.yaw ?? 0))];
  const [cp, sp] = [Math.cos(rad(place.pitch ?? 0)), Math.sin(rad(place.pitch ?? 0))];
  const [cr, sr] = [Math.cos(rad(place.roll ?? 0)), Math.sin(rad(place.roll ?? 0))];
  const gauss = () => (rnd() + rnd() + rnd() - 1.5) * 2 * noise;
  return pts.map(([x0, y0, z0]) => {
    if (!place.left) x0 = -x0;
    const x1 = x0 * cy + z0 * sy, z1 = -x0 * sy + z0 * cy; // yaw
    const y2 = y0 * cp - z1 * sp, z2 = y0 * sp + z1 * cp; // pitch
    const x3 = x1 * cr - y2 * sr, y3 = x1 * sr + y2 * cr; // roll
    return {
      x: place.wrist[0] + (place.scale * x3) / aspect + gauss() / aspect,
      y: place.wrist[1] - place.scale * y3 + gauss(),
      z: -place.scale * z2,
    };
  });
}

export const POSES = {
  victory: { thumb: { angle: 50, curl: 1 }, curls: [0, 0, 1, 1], splay: [-14, 10, 7, 15] },
  victoryNarrow: { thumb: { angle: 50, curl: 1 }, curls: [0, 0, 1, 1], splay: [-3, 2, 7, 15] },
  l: { thumb: { angle: 90, curl: 0 }, curls: [0, 1, 1, 1] },
  ok: { thumb: { angle: 40, curl: 0 }, curls: [0.55, 0, 0, 0], pinch: true },
  palm: { thumb: { angle: 50, curl: 0 }, curls: [0, 0, 0, 0] },
  thumb: { thumb: { angle: 90, curl: 0 }, curls: [1, 1, 1, 1] }, // roll 90 = up, -90 = down (right hand)
  callMe: { thumb: { angle: 70, curl: 0 }, curls: [1, 1, 1, 0] },
  fist: { thumb: { angle: 50, curl: 1 }, curls: [1, 1, 1, 1] },
  pointingUp: { thumb: { angle: 50, curl: 1 }, curls: [0, 1, 1, 1] },
  pointingThumbBeside: { thumb: { angle: 12, curl: 0 }, curls: [0, 1, 1, 1] },
  iLoveYou: { thumb: { angle: 70, curl: 0 }, curls: [0, 1, 1, 0] },
  three: { thumb: { angle: 50, curl: 1 }, curls: [0, 0, 0, 1] },
} satisfies Record<string, Pose>;

// Owner-like placement: large hand, wrist below the bottom edge, fingers mid-frame.
export const OWNER: Place = { wrist: [0.55, 1.05], scale: 0.25 };

export function observe(lm: Landmark[], opts: { left?: boolean; label?: string | null; score?: number; aspect?: number } = {}): HandObservation {
  return {
    landmarks: lm,
    handedness: opts.left ? 'Left' : 'Right',
    canned: opts.label ? { label: opts.label, score: opts.score ?? 0.9 } : null,
    aspect: opts.aspect ?? 4 / 3,
  };
}

// ----- sessions (what the fixtures hold) -----

export interface FixtureHand { lm: number[]; h: 'L' | 'R'; c: string | null; cs: number }
export interface Session {
  schema: 1;
  kind: 'gesture-session';
  synthetic: true;
  label: string;
  expect: string | null; // confirmed id expected, null = nothing may confirm
  aspect: number;
  frames: { t: number; hands: FixtureHand[] }[];
}

interface SessionSpec {
  label: string;
  expect: string | null;
  pose: Pose | ((t: number, rnd: () => number) => Pose);
  place: Place | ((t: number) => Place);
  canned: string | null;
  durationMs?: number;
  drop?: number[]; // frame indexes with no hand
  noise?: number;
}

function session(spec: SessionSpec, seed: number): Session {
  const rnd = mulberry32(seed);
  const frames: Session['frames'] = [];
  const aspect = (typeof spec.place === 'function' ? spec.place(0) : spec.place).aspect ?? 4 / 3;
  for (let i = 0, t = 0; t <= (spec.durationMs ?? 1600); i++, t += 66 + Math.round((rnd() - 0.5) * 12)) {
    if (spec.drop?.includes(i)) {
      frames.push({ t, hands: [] });
      continue;
    }
    const pose = typeof spec.pose === 'function' ? spec.pose(t, rnd) : spec.pose;
    const place = typeof spec.place === 'function' ? spec.place(t) : spec.place;
    const lm = makeHand(pose, place, rnd, spec.noise ?? 0.004);
    frames.push({
      t,
      hands: [{
        lm: lm.flatMap((l) => [l.x, l.y, l.z ?? 0].map((v) => Math.round(v * 1e4) / 1e4)),
        h: place.left ? 'L' : 'R',
        c: spec.canned,
        cs: spec.canned ? 0.85 : 0,
      }],
    });
  }
  return { schema: 1, kind: 'gesture-session', synthetic: true, label: spec.label, expect: spec.expect, aspect, frames };
}

const swing = (base: Place, amp: number, hz: number) => (t: number): Place => ({
  ...base,
  wrist: [base.wrist[0] + amp * Math.sin((2 * Math.PI * hz * t) / 1000), base.wrist[1] + (amp / 2) * Math.cos((2 * Math.PI * hz * t) / 1000)],
});

export const SESSION_SPECS: SessionSpec[] = [
  { label: 'victory', expect: 'Victory', pose: POSES.victory, place: OWNER, canned: 'Victory' },
  { label: 'victory_narrow_labelled_pointing', expect: 'Victory', pose: POSES.victoryNarrow, place: OWNER, canned: 'Pointing_Up' },
  { label: 'victory_left_no_label', expect: 'Victory', pose: POSES.victory, place: { ...OWNER, left: true, wrist: [0.4, 1.05] }, canned: null },
  { label: 'l', expect: 'gesture:l', pose: POSES.l, place: OWNER, canned: 'None' },
  { label: 'l_rolled_wide_frame', expect: 'gesture:l', pose: POSES.l, place: { ...OWNER, wrist: [0.55, 0.95], roll: 25, aspect: 16 / 10 }, canned: null },
  { label: 'l_left', expect: 'gesture:l', pose: POSES.l, place: { ...OWNER, left: true, wrist: [0.45, 1.05] }, canned: 'None' },
  { label: 'ok', expect: 'gesture:ok', pose: POSES.ok, place: OWNER, canned: 'None' },
  { label: 'ok_left', expect: 'gesture:ok', pose: POSES.ok, place: { ...OWNER, left: true, roll: -15 }, canned: null },
  { label: 'thumb_up', expect: 'Thumb_Up', pose: POSES.thumb, place: { wrist: [0.5, 0.7], scale: 0.22, roll: 90 }, canned: 'Thumb_Up' },
  { label: 'thumb_up_left', expect: 'Thumb_Up', pose: POSES.thumb, place: { wrist: [0.5, 0.7], scale: 0.22, roll: -90, left: true }, canned: null },
  { label: 'thumb_down', expect: 'Thumb_Down', pose: POSES.thumb, place: { wrist: [0.5, 0.35], scale: 0.22, roll: -90 }, canned: 'Thumb_Down' },
  { label: 'open_palm', expect: 'Open_Palm', pose: POSES.palm, place: { wrist: [0.5, 0.95], scale: 0.25 }, canned: 'Open_Palm', drop: [6, 12] },
  { label: 'open_palm_left', expect: 'Open_Palm', pose: POSES.palm, place: { wrist: [0.5, 0.95], scale: 0.25, left: true }, canned: null },
  { label: 'call_me', expect: 'gesture:call_me', pose: POSES.callMe, place: { ...OWNER, wrist: [0.55, 0.95] }, canned: 'None' },
  { label: 'call_me_left_rolled', expect: 'gesture:call_me', pose: POSES.callMe, place: { ...OWNER, wrist: [0.45, 0.85], left: true, roll: 20 }, canned: 'ILoveYou' },
  // negatives
  { label: 'rest', expect: null, pose: POSES.palm, place: { wrist: [0.45, 1.0], scale: 0.2, pitch: 60, yaw: 180 }, canned: 'Open_Palm' },
  {
    label: 'typing', expect: null, canned: 'None',
    pose: (_t, rnd) => ({ thumb: { angle: 40, curl: 0.5 }, curls: [0.3 + rnd() * 0.3, 0.3 + rnd() * 0.3, 0.3 + rnd() * 0.3, 0.3 + rnd() * 0.3] }),
    place: (t) => ({ wrist: [0.5 + 0.01 * Math.sin(t / 50), 1.02], scale: 0.18, pitch: 50, yaw: 180 }),
  },
  { label: 'talking', expect: null, pose: POSES.palm, place: swing({ wrist: [0.5, 0.85], scale: 0.22 }, 0.08, 1.5), canned: 'Open_Palm' },
  { label: 'talking_victory_shape', expect: null, pose: POSES.victory, place: swing(OWNER, 0.08, 1.5), canned: 'Victory' },
  { label: 'fist', expect: null, pose: POSES.fist, place: OWNER, canned: 'Closed_Fist' },
  { label: 'pointing_up', expect: null, pose: POSES.pointingUp, place: OWNER, canned: 'Pointing_Up' },
  { label: 'pointing_up_thumb_beside', expect: null, pose: POSES.pointingThumbBeside, place: OWNER, canned: 'Pointing_Up' },
  { label: 'ilove_you', expect: null, pose: POSES.iLoveYou, place: OWNER, canned: 'ILoveYou' },
  { label: 'palm_back_to_camera', expect: null, pose: POSES.palm, place: { wrist: [0.5, 0.95], scale: 0.25, yaw: 180 }, canned: 'Open_Palm' },
  { label: 'palm_low_in_frame', expect: null, pose: POSES.palm, place: { wrist: [0.5, 1.25], scale: 0.25 }, canned: 'Open_Palm' },
  { label: 'victory_too_brief', expect: null, pose: (t) => (t < 300 ? POSES.victory : POSES.fist), place: OWNER, canned: null },
];

export const buildSessions = () => SESSION_SPECS.map((s, i) => session(s, 1000 + i));

// Replay helper: fixture hands back into recogniser input.
export function toObservations(s: Session, frame: Session['frames'][number]): HandObservation[] {
  return frame.hands.map((h) => {
    const landmarks: Landmark[] = [];
    for (let i = 0; i < h.lm.length; i += 3) landmarks.push({ x: h.lm[i], y: h.lm[i + 1], z: h.lm[i + 2] });
    return { landmarks, handedness: h.h === 'L' ? 'Left' : 'Right', canned: h.c ? { label: h.c, score: h.cs } : null, aspect: s.aspect };
  });
}
