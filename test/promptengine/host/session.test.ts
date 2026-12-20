// One dictation through the composed host: capture -> gesture hold -> decision -> finalize (model cleans, snippet appended).
// Fakes stand in for the camera, the mic and the model; nothing opens a device.
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { createHost } from "../../../src/promptengine/host.ts";
import { composeParts } from "../../../src/promptengine/compose.ts";
import { normalize, SNIPPET_DEFAULTS } from "../../../src/promptengine/prompt/index.ts";
import type { LiveState, SignalTimeline } from "../../../src/promptengine/contracts.ts";
import { fakeWorld } from "../signals/helpers/fakeMedia.ts";

const flush = () => new Promise((r) => setImmediate(r));
const fixture = (dir: string, name: string) =>
  JSON.parse(readFileSync(join(__dirname, "..", dir, "fixtures", `${name}.json`), "utf8"));

function store(values: Record<string, unknown>) {
  const data = new Map(Object.entries(values).map(([k, v]) => [k, JSON.stringify(v)]));
  return {
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => void data.set(k, v),
  };
}
const ON = { "pe.settings.v1": { version: 1, enabled: true, cameraEnabled: true, cameraAsked: true } };

const SIX = [
  ["swarm-victory", "swarm"],
  ["research-L", "research_first"],
  ["keep-ok", "keep_going"],
  ["plan-open-palm", "plan_first"],
  ["grill-call-me", "grill_me"],
  ["review-thumb-down", "review_it"],
] as const;

describe("full session: a held gesture in a recorded-style timeline picks each of the six modes", () => {
  for (const [name, mode] of SIX) {
    it(`${name} -> ${mode}`, async () => {
      const timeline: SignalTimeline = fixture("engine", name);
      const host = createHost({
        ...composeParts({ storage: store(ON) }),
        capture: { start() {}, stop: () => timeline },
      });
      host.begin({ source: "pushToTalk" });
      host.end();

      // The model only cleans (eval 2026-12); the snippet is appended in code.
      assert.equal(await host.modeBlock(), null);
      const snippet = SNIPPET_DEFAULTS[mode].text;
      const out = await host.finalize({ rawTranscript: "fix the login bug in auth dot ts", llmText: "Fix the login bug in auth.ts.\n" });
      assert.equal(out.decision.mode, mode);
      assert.equal(out.via, "llm");
      assert.equal(out.text, normalize(`Fix the login bug in auth.ts. ${snippet}`));
      assert.equal(host.lastResult(), out);
    });
  }

  it("one decision per recording: modeBlock and finalize share it", async () => {
    let calls = 0;
    const parts = composeParts({ storage: store(ON) });
    const host = createHost({
      ...parts,
      capture: { start() {}, stop: () => fixture("engine", "swarm-victory") },
      decide: (t, c) => (calls++, parts.decide(t, c)),
    });
    host.begin({ source: "toggle" });
    host.end();
    await host.modeBlock();
    await host.modeBlock();
    await host.finalize({ rawTranscript: "go", llmText: null });
    assert.equal(calls, 1);
  });

  it("mode none still pastes one paragraph with no trailing newline", async () => {
    const host = createHost({
      ...composeParts({ storage: store(ON) }),
      capture: { start() {}, stop: () => fixture("engine", "talking-neutral") },
    });
    host.begin({ source: "toggle" });
    host.end();
    assert.equal(await host.modeBlock(), null);
    const out = await host.finalize({ rawTranscript: "raw", llmText: "First line.\nSecond line.\n" });
    assert.deepEqual([out.decision.mode, out.text, out.via], ["none", "First line. Second line.", "passthrough"]);
  });

  // Loud voice, frown, fast hands and motion, but no hand sign: by default only the words are pasted.
  for (const name of ["swarm-loud-shout", "swarm-brow-down", "swarm-frame-motion", "swarm-hand-fast", "research-long-pause", "keep-nod"]) {
    it(`${name} without a hand sign pastes only the words unless voice and face cues are on`, async () => {
      const run = async (settings: Record<string, unknown>) => {
        const host = createHost({
          ...composeParts({ storage: store({ "pe.settings.v1": settings }) }),
          capture: { start() {}, stop: () => fixture("engine", name) },
        });
        host.begin({ source: "pushToTalk" });
        host.end();
        return host.finalize({ rawTranscript: "fix the login bug", llmText: "Fix the login bug." });
      };
      const plain = await run(ON["pe.settings.v1"]);
      assert.deepEqual([plain.decision.mode, plain.text], ["none", "Fix the login bug."]);
      const cued = await run({ ...ON["pe.settings.v1"], cues: true });
      assert.notEqual(cued.decision.mode, "none");
      assert.notEqual(cued.text, "Fix the login bug.");
    });
  }
});

// The real capture with fake media: MediaPipe's hand result replays a gesture fixture's landmarks.
function handReplay(name: string) {
  const s = fixture("gestures", name);
  let i = 0;
  return () => {
    const f = s.frames[i++ % s.frames.length];
    const xyz = (lm: number[]) => Array.from({ length: 21 }, (_, j) => ({ x: lm[j * 3], y: lm[j * 3 + 1], z: lm[j * 3 + 2] }));
    return {
      landmarks: f.hands.map((h: { lm: number[] }) => xyz(h.lm)),
      gestures: f.hands.map((h: { c: string | null; cs: number }) => (h.c ? [{ categoryName: h.c, score: h.cs }] : [])),
      handedness: f.hands.map((h: { h: string }) => [{ categoryName: h.h === "L" ? "Left" : "Right" }]),
    };
  };
}

async function recordWith(hand: string, storage = store(ON)) {
  const w = fakeWorld();
  const vision = await w.deps.loadVision();
  const parts = composeParts({ ...w.deps, loadVision: async () => ({ ...vision, hand: handReplay(hand) }), storage });
  const rec = { timeline: null as SignalTimeline | null };
  const stop = parts.capture.stop;
  parts.capture.stop = () => (rec.timeline = stop());
  const host = createHost(parts);
  const states: LiveState[] = [];
  host.subscribe((s) => states.push(s));
  host.begin({ source: "pushToTalk" });
  await flush();
  return { w, host, states, rec };
}

describe("composed capture: the gesture hold check feeds FrameFeatures.gesture", () => {
  const GESTURES = [
    ["victory", "Victory", "swarm"],
    ["l", "gesture:l", "research_first"],
    ["ok", "gesture:ok", "keep_going"],
    ["open_palm", "Open_Palm", "plan_first"],
    ["call_me", "gesture:call_me", "grill_me"],
    ["thumb_down", "Thumb_Down", "review_it"],
  ] as const;
  for (const [name, id, mode] of GESTURES) {
    it(`${name}: confirmed as ${id}, leads the live pill and decides ${mode}`, async () => {
      const { w, host, states, rec } = await recordWith(name);
      w.tick(80);
      host.end();
      const frames = rec.timeline!.frames;
      assert.equal(frames.length, 80);
      assert.ok(frames.some((f) => f.gesture?.id === id), "held gesture reached the frames");
      assert.ok(frames.every((f) => f.gesture === null || f.gesture.id === id));
      assert.ok(states.some((s) => s.camera === "live" && s.armed === mode), "live pill");
      const want = `gesture:${id.replace(/^gesture:/, "")}`;
      assert.ok(states.some((s) => s.armed === mode && s.detected === want), "the pill names the sign that armed it");
      assert.deepEqual(states.at(-1), { camera: "off", armed: "none" });
      const out = await host.finalize({ rawTranscript: "ship it", llmText: null });
      assert.equal(out.decision.mode, mode);
      assert.equal(out.text, normalize(`ship it. ${SNIPPET_DEFAULTS[mode].text}`));
    });
  }

  it("a pose held too briefly is never confirmed", async () => {
    const { w, host, rec } = await recordWith("victory_too_brief");
    w.tick(80);
    host.end();
    assert.equal(rec.timeline!.frames.length, 80);
    assert.ok(rec.timeline!.frames.every((f) => f.gesture === null));
  });
});

describe("composed capture: privacy and failure", () => {
  it("end() stops every track at once on a cancelled recording, with nothing pasted", async () => {
    const { w, host } = await recordWith("victory");
    w.tick(5);
    host.end();
    assert.equal(w.tracks.length, 2);
    assert.ok(w.tracks.every((t) => t.stopped));
    assert.equal(w.loopRunning, false);
    assert.equal(host.lastResult(), null);
  });

  it("the loudness meter opens the microphone upstream recorded with", async () => {
    const w = fakeWorld();
    const audio: unknown[] = [];
    const media = {
      ...w.deps.media,
      getUserMedia: async (c?: MediaStreamConstraints) => (c?.audio && audio.push(c.audio), w.deps.media.getUserMedia(c)),
    };
    const host = createHost(composeParts({ ...w.deps, media, storage: store(ON) }));
    host.begin({ source: "toggle", micDeviceId: "usb-mic-7" });
    await flush();
    host.end();
    assert.deepEqual(audio, [{ echoCancellation: false, noiseSuppression: false, autoGainControl: false, deviceId: { exact: "usb-mic-7" } }]);
  });

  it("cameraEnabled off never asks for video", async () => {
    const off = store({ "pe.settings.v1": { version: 1, enabled: true, cameraEnabled: false } });
    const { w, host } = await recordWith("victory", off);
    w.tick(10);
    host.end();
    assert.ok(w.calls.every((c) => !c.video));
  });

  it("camera on but the OS permission never asked: no video until onboarding or the switch asks", async () => {
    const unasked = store({ "pe.settings.v1": { version: 1, enabled: true, cameraEnabled: true } });
    const { w, host } = await recordWith("victory", unasked);
    w.tick(10);
    host.end();
    assert.ok(w.calls.length > 0 && w.calls.every((c) => !c.video));
  });

  it("camera lost mid-session: live state says unavailable and the transcript still pastes", async () => {
    const { w, host, states } = await recordWith("victory");
    w.tick(3);
    w.world.frameReady = false;
    w.fireTimeouts(); // no frame within the first-frame window
    w.tick(3);
    host.end();
    assert.ok(states.some((s) => s.camera === "unavailable"));
    assert.ok(w.tracks.every((t) => t.stopped));
    const out = await host.finalize({ rawTranscript: "fix it\n", llmText: null });
    assert.deepEqual([out.text, out.via], ["fix it", "passthrough"]);
  });

  it("capture and settings that throw still paste the raw transcript", async () => {
    const boom = () => {
      throw new Error("x");
    };
    const host = createHost(
      composeParts({
        media: { enumerateDevices: boom, getUserMedia: boom } as never,
        loadVision: boom as never,
        storage: { getItem: (k) => (k === "pe.settings.v1" ? JSON.stringify(ON[k]) : boom()), setItem: boom },
      })
    );
    host.begin({ source: "toggle" });
    await flush();
    host.end();
    const out = await host.finalize({ rawTranscript: "keep me", llmText: null });
    assert.deepEqual([out.text, out.decision.mode], ["keep me", "none"]);
  });

  it("disabled (nothing stored) is byte-identical to upstream and opens nothing", async () => {
    const { w, host } = await recordWith("victory", store({}));
    w.tick(5);
    host.end();
    assert.equal(w.calls.length, 0);
    assert.equal(await host.modeBlock(), null);
    for (const text of ["line one\nline two\n", "  x  ", ""]) {
      assert.equal((await host.finalize({ rawTranscript: "raw", llmText: text })).text, text);
      assert.equal((await host.finalize({ rawTranscript: text, llmText: null })).text, text);
    }
  });
});
