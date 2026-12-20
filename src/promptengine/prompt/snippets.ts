// Default mode instructions and library snippets (PRMT-04, PRMT-08). Each preset pastes popular
// open-source skills verbatim (originals.ts: pinned, hash-checked), plus at most one short
// adaptation sentence that fits the skill to the mode; the adaptation is ordinary normalized text.
import type { OwnModeId, SkillId, SnippetOverrides } from "../contracts.ts";
import { ORIGINALS as O, permalink, verbatim, type SkillOriginal } from "./originals.ts";

export interface SnippetDefault {
  kind: "mode" | "library";
  label: string;
  text: string;
  sources: string[];
  /** The verbatim files, in paste order. */
  files: SkillOriginal[];
  /** One short sentence fitting the skill to this preset, or none. */
  adaptation?: string;
}

function preset(kind: SnippetDefault["kind"], label: string, files: SkillOriginal[], adaptation?: string): SnippetDefault {
  return { kind, label, files, adaptation, text: verbatim(files, adaptation), sources: files.map(permalink) };
}

export const SNIPPET_DEFAULTS: Record<string, SnippetDefault> = {
  swarm: preset(
    "mode",
    "Swarm",
    [O.dispatchingParallelAgents],
    "Don't stop to ask me questions; make sensible assumptions and list them at the end. Use web search where it helps."
  ),
  research_first: preset(
    "mode",
    "Research first",
    [O.research],
    "Include how well-known projects on the web and GitHub solve this, and compare two or three options with their trade-offs and a recommendation."
  ),
  keep_going: preset(
    "mode",
    "Keep going",
    [O.plowAhead],
    "Carry on in the current direction without re-explaining or summarising what's already done."
  ),
  plan_first: preset("mode", "Plan first", [O.writingPlans]),
  grill_me: preset("mode", "Grill me", [O.grilling]),
  review_it: preset(
    "mode",
    "Review it",
    [O.codeReview],
    "If I didn't name a fixed point, use the merge-base with the default branch plus any uncommitted changes."
  ),
  prove_it: preset("library", "Prove it", [O.verificationBeforeCompletion]),
  test_first: preset("library", "Test first", [O.tdd, O.tddTests, O.tddMocking]),
  simplify: preset("library", "Simplify", [O.ponytail]),
  diagnose_first: preset("library", "Diagnose first", [O.diagnosingBugs, O.diagnosingBugsHitl]),
  careful: preset(
    "library",
    "Careful",
    [O.careful],
    "No hook runs here, so do its check yourself: before any command matching the patterns above, stop and ask me, as the hook would."
  ),
};

/** The text for a mode or library snippet id: the user's override, else the default; null if unknown. */
export function snippetFor(id: string | null, overrides: SnippetOverrides = {}): string | null {
  if (!id) return null;
  const own = Object.hasOwn(overrides, id) ? overrides[id].trim() : "";
  return own || (Object.hasOwn(SNIPPET_DEFAULTS, id) ? SNIPPET_DEFAULTS[id].text : null);
}

/** Sparse overrides: an edit equal to the default, or blank, is not stored. */
export function setSnippet(
  overrides: SnippetOverrides,
  id: string,
  text: string
): SnippetOverrides {
  const trimmed = text.trim();
  if (!trimmed || trimmed === SNIPPET_DEFAULTS[id]?.text) return resetSnippet(overrides, id);
  return { ...overrides, [id]: trimmed };
}

export function resetSnippet(overrides: SnippetOverrides, id: string): SnippetOverrides {
  const { [id]: _dropped, ...rest } = overrides;
  return rest;
}

/** Lower-case latin slug of a typed name, at most 32 characters; "" when the name has no latin letters or digits. */
export const slugify = (name: string) =>
  name
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, "_")
    .replace(/^[_-]+|[_-]+$/g, "")
    .slice(0, 32);

export const isSkill = (id: string): id is SkillId => id.startsWith("skill:");

/** A fresh `<prefix>:<slug>` id, the names map with it added, and its text in `snippets`. Never overwrites. */
function addOwn(prefix: "skill" | "mode", names: Record<string, string> = {}, snippets: SnippetOverrides = {}, name: string, text: string, now: number) {
  const base = `${prefix}:${slugify(name) || `${prefix[0]}${now.toString(36)}`}`;
  const taken = (id: string) => Object.hasOwn(names, id) || Object.hasOwn(snippets, id);
  let id = base;
  for (let n = 2; taken(id); n++) id = `${base}_${n}`;
  return { id, names: { ...names, [id]: name.trim() }, snippets: { ...snippets, [id]: text.trim() } };
}

/** Adds the user's own skill: its name goes in `skills`, its text in `snippets`, so the paste path needs no change. */
export function addSkill(
  s: { skills?: Record<string, string>; snippets?: SnippetOverrides },
  name: string,
  text: string,
  now = Date.now()
): { id: SkillId; skills: Record<SkillId, string>; snippets: SnippetOverrides } {
  const r = addOwn("skill", s.skills, s.snippets, name, text, now);
  return { id: r.id as SkillId, skills: r.names, snippets: r.snippets };
}

/** Adds a mode of the user's own: name in `modes`, text in `snippets`. It is picked by a gesture mapped to it. */
export function addMode(
  s: { modes?: Record<string, string>; snippets?: SnippetOverrides },
  name: string,
  text: string,
  now = Date.now()
): { id: OwnModeId; modes: Record<OwnModeId, string>; snippets: SnippetOverrides } {
  const r = addOwn("mode", s.modes, s.snippets, name, text, now);
  return { id: r.id as OwnModeId, modes: r.names, snippets: r.snippets };
}
