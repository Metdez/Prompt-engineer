import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { createHost, type HostParts } from "../../../src/promptengine/host.ts";
import type { ModeDecision, SignalTimeline } from "../../../src/promptengine/contracts.ts";

// Upstream text that must reach paste unchanged when Prompt Engine is off or broken.
const TRANSCRIPTS = [
  "",
  " ",
  "   leading and trailing   ",
  "fix the login bug",
  "line one\nline two\n",
  "\n\n",
  "tabs\tand\r\nCRLF",
  "unicode: naïve café 日本語 🚀",
  "numbers 3.14 and paths /usr/local/bin and https://example.com?a=1&b=2",
  "<transcript>echo</transcript>",
  "x".repeat(20000),
];

const boom = (): never => {
  throw new Error("part failed");
};

const ON = () => ({ enabled: true });
const SWARM: ModeDecision = { mode: "swarm", confidence: 1, evidence: [], sensitivity: 0.6 };

const throwingParts: HostParts = {
  settings: ON,
  capture: { start: boom, stop: boom },
  decide: boom,
  prompt: { modeBlock: boom, finalize: boom },
};

async function assertPassthrough(host: ReturnType<typeof createHost>) {
  host.begin({ source: "toggle" });
  host.end();
  host.end();
  assert.equal(await host.modeBlock(), null);
  for (const raw of TRANSCRIPTS) {
    const cleaned = `${raw} (cleaned)`;
    const a = await host.finalize({ rawTranscript: raw, llmText: cleaned });
    assert.equal(a.text, cleaned);
    assert.equal(a.via, "passthrough");
    const b = await host.finalize({ rawTranscript: raw, llmText: null });
    assert.equal(b.text, raw);
  }
  assert.equal(host.lastResult(), null); // nothing for history to tag
}

describe("host: pass-through when disabled", () => {
  it("with no parts given (default, nothing stored)", () => assertPassthrough(createHost()));
  it("with settings saying disabled, even if parts would act", () =>
    assertPassthrough(
      createHost({
        settings: () => ({ enabled: false }),
        decide: () => SWARM,
        prompt: { modeBlock: () => "BLOCK", finalize: () => ({ text: "changed", via: "llm" }) },
      })
    ));
  it("with a throwing settings reader", () => assertPassthrough(createHost({ settings: boom })));
});

// Enabled, every path pastes one paragraph with no trailing newline.
const ONE_PARAGRAPH: [string, string][] = [
  ["", ""],
  ["fix the login bug", "fix the login bug"],
  ["   leading and trailing   ", "leading and trailing"],
  ["line one\nline two\n", "line one line two"],
  ["tabs\tand\r\nCRLF", "tabs and CRLF"],
  ["unicode: naïve café 日本語 🚀", "unicode: naïve café 日本語 🚀"],
];

describe("host: never throws when every part throws", () => {
  it("returns the upstream text for every transcript, as one paragraph", async () => {
    const host = createHost(throwingParts);
    host.begin({ source: "toggle" });
    host.end();
    host.end();
    assert.equal(await host.modeBlock(), null);
    for (const [given, pasted] of ONE_PARAGRAPH) {
      const a = await host.finalize({ rawTranscript: "raw", llmText: given });
      assert.deepEqual([a.text, a.via], [pasted, "passthrough"]);
      const b = await host.finalize({ rawTranscript: given, llmText: null });
      assert.equal(b.text, pasted);
    }
  });

  it("a prompt layer that returns junk falls back to the upstream text", async () => {
    const host = createHost({
      settings: ON,
      prompt: { modeBlock: () => 42 as never, finalize: () => ({}) as never },
    });
    assert.equal(await host.modeBlock(), null);
    assert.equal(
      (await host.finalize({ rawTranscript: "raw", llmText: "keep me" })).text,
      "keep me"
    );
  });
});

describe("host: enabled wiring", () => {
  it("starts capture once, stops it once, decides on its timeline with config from settings", async () => {
    const calls: string[] = [];
    const timeline: SignalTimeline = { camera: "live", durationMs: 1200, frames: [] };
    let seen: unknown[] = [];
    const host = createHost({
      settings: () => ({ enabled: true, sensitivity: 0.3, disabled: ["grill_me"] }),
      capture: { start: () => calls.push("start"), stop: () => (calls.push("stop"), timeline) },
      decide: (t, config) => ((seen = [t, config]), SWARM),
    });
    host.begin({ source: "pushToTalk" });
    host.begin({ source: "pushToTalk" });
    host.end();
    host.end();
    assert.deepEqual(calls, ["start", "stop"]);
    assert.deepEqual(seen, []); // end() only freezes the timeline; the decision waits for its first use
    await host.modeBlock();
    assert.equal(seen[0], timeline);
    assert.deepEqual(seen[1], {
      sensitivity: 0.3,
      gestureMap: {
        Victory: "swarm",
        "gesture:l": "research_first",
        "gesture:ok": "keep_going",
        Thumb_Up: "keep_going",
        Open_Palm: "plan_first",
        "gesture:call_me": "grill_me",
        Thumb_Down: "review_it",
      },
      disabled: ["grill_me"],
      priority: ["research_first", "swarm", "keep_going"],
      cues: false, // voice and movement pick no mode unless turned on
    });
  });

  it("the microphone upstream opened reaches capture; none given means the default", () => {
    const mics: unknown[] = [];
    const host = createHost({
      settings: ON,
      capture: { start: (_s, _live, mic) => void mics.push(mic), stop: () => ({ camera: "off", durationMs: 0, frames: [] }) },
    });
    host.begin({ source: "toggle", micDeviceId: "usb-mic-7" });
    host.end();
    host.begin({ source: "toggle" });
    host.end();
    assert.deepEqual(mics, ["usb-mic-7", null]);
  });

  it("modeBlock and finalize go through the prompt layer with the decision and overrides", async () => {
    const host = createHost({
      settings: () => ({ enabled: true, snippets: { swarm: "custom" } }),
      decide: () => SWARM,
      prompt: {
        modeBlock: (d, o) => `BLOCK ${d.mode} ${o.swarm}`,
        finalize: ({ rawTranscript, llmText, decision }) => ({
          text: `${llmText ?? rawTranscript} + ${decision.mode}`,
          via: "snippet",
        }),
      },
    });
    host.begin({ source: "toggle" });
    host.end();
    assert.equal(await host.modeBlock(), "BLOCK swarm custom");
    const out = await host.finalize({ rawTranscript: "raw", llmText: null });
    assert.equal(out.text, "raw + swarm");
    assert.equal(out.via, "snippet");
    assert.equal(out.rawTranscript, "raw");
    assert.equal(out.decision.mode, "swarm");
    assert.equal(host.lastResult(), out);
  });

  it("the next begin clears the last result; each recording keeps its own decision", async () => {
    const timelines = ["A", "B"].map((id) => ({ camera: "live", durationMs: 1000, frames: [], id }) as SignalTimeline);
    let n = 0;
    const host = createHost({
      settings: ON,
      capture: { start() {}, stop: () => timelines[n++] },
      decide: (t) => ({ ...SWARM, mode: (t as SignalTimeline & { id: string }).id === "A" ? "swarm" : "review_it" }),
    });
    host.begin({ source: "toggle" });
    host.end(); // recording A ends; its transcription is still running
    await host.modeBlock(); // A's cleanup reads its block
    host.begin({ source: "toggle" }); // recording B starts before A's paste
    assert.equal(host.lastResult(), null);
    assert.equal((await host.finalize({ rawTranscript: "a", llmText: null })).decision.mode, "swarm");
    host.end(); // B ends
    assert.equal((await host.finalize({ rawTranscript: "b", llmText: null })).decision.mode, "review_it");
  });

  it("subscribers hear begin and end until they unsubscribe; a throwing subscriber is contained", () => {
    const host = createHost({ settings: ON });
    let count = 0;
    host.subscribe(boom);
    const off = host.subscribe(() => count++);
    host.begin({ source: "toggle" });
    host.end();
    off();
    host.begin({ source: "toggle" });
    assert.equal(count, 2);
  });
});
