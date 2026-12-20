import { test } from "node:test";
import assert from "node:assert/strict";
import type { ModeDecision } from "../../../src/promptengine/contracts.ts";
import { holdLeader } from "../../../src/promptengine/engine/index.ts";

const d = (mode: string, confidence: number, signal = "brow_down"): ModeDecision =>
  ({ mode, confidence, sensitivity: 0.6, evidence: mode === "none" ? [] : [{ signal, value: 1, u: 1, tStart: 0, tEnd: 1 }] });

test("first leader is taken as is", () => {
  assert.equal(holdLeader(null, d("swarm", 0.5)).mode, "swarm");
  assert.equal(holdLeader(d("none", 0), d("research_first", 0.4)).mode, "research_first");
});

test("the leader holds unless beaten by 0.2", () => {
  assert.equal(holdLeader(d("swarm", 0.5), d("research_first", 0.6)).mode, "swarm");
  assert.equal(holdLeader(d("swarm", 0.5), d("research_first", 0.7)).mode, "research_first");
  assert.equal(holdLeader(d("swarm", 0.5), d("none", 0)).mode, "swarm");
});

test("a gesture switches at once; the same mode refreshes its confidence", () => {
  assert.equal(holdLeader(d("swarm", 0.9), d("plan_first", 1, "gesture:Open_Palm")).mode, "plan_first");
  assert.equal(holdLeader(d("swarm", 0.5), d("swarm", 0.6)).confidence, 0.6);
});

test("flicker between two close scores keeps one leader", () => {
  let lead: ModeDecision | null = null;
  for (let i = 0; i < 10; i++) lead = holdLeader(lead, i % 2 ? d("swarm", 0.55) : d("research_first", 0.5));
  assert.equal(lead!.mode, "research_first");
});
