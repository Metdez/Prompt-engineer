// Default mode instructions and library snippets (PRMT-04, PRMT-08). Each text is both the
// hidden instruction given to the rewrite model and the fixed fallback appended in code.
// Wording is original, paraphrased from the cited practice (see 06-RESEARCH.md "Mode wording").
import type { SnippetOverrides } from "../contracts.ts";

export interface SnippetDefault {
  kind: "mode" | "library";
  label: string;
  text: string;
  sources: string[];
}

const CONFIRM = "Check with me before anything destructive or irreversible.";

export const SNIPPET_DEFAULTS: Record<string, SnippetDefault> = {
  swarm: {
    kind: "mode",
    label: "Swarm",
    text: `Don't stop to ask me questions; make sensible assumptions and list them at the end. Split this into independent parts and run them in parallel with separate sub-agents, each with its own goal and what to report back, using web search where it helps. ${CONFIRM}`,
    sources: [
      "https://github.com/obra/superpowers/blob/main/skills/dispatching-parallel-agents/SKILL.md",
      "https://github.com/obra/superpowers/blob/main/skills/subagent-driven-development/SKILL.md",
      "https://www.anthropic.com/engineering/multi-agent-research-system",
    ],
  },
  research_first: {
    kind: "mode",
    label: "Research first",
    text: "Before building anything, search the web and GitHub for how well-known, well-maintained projects solve this, preferring primary sources. Compare two or three options with their trade-offs, recommend one, and wait for my go-ahead before changing anything.",
    sources: [
      "https://github.com/garrytan/gstack/blob/main/ETHOS.md",
      "https://github.com/mattpocock/skills/blob/main/skills/engineering/research/SKILL.md",
      "https://docs.anthropic.com/en/docs/build-with-claude/prompt-engineering/claude-4-best-practices",
    ],
  },
  keep_going: {
    kind: "mode",
    label: "Keep going",
    text: `Carry on in the current direction without re-explaining or summarising what's done, and don't pause to ask whether to continue. Make small judgement calls yourself and note them in a line. ${CONFIRM}`,
    sources: [
      "https://github.com/obra/superpowers/blob/main/skills/subagent-driven-development/SKILL.md",
      "https://github.com/mattpocock/skills/blob/main/skills/productivity/handoff/SKILL.md",
      "https://docs.anthropic.com/en/docs/build-with-claude/prompt-engineering/claude-4-best-practices",
    ],
  },
  plan_first: {
    kind: "mode",
    label: "Plan first",
    text: "Don't write or change any code yet. Read what's relevant, then give me a short numbered plan: the steps, the files each touches and the main risk. Stop there and wait for my go-ahead.",
    sources: [
      "https://github.com/obra/superpowers/blob/main/skills/writing-plans/SKILL.md",
      "https://github.com/mattpocock/skills/blob/main/skills/engineering/wayfinder/SKILL.md",
      "https://www.anthropic.com/engineering/claude-code-best-practices",
    ],
  },
  grill_me: {
    kind: "mode",
    label: "Grill me",
    text: "Before doing anything, interview me about this. List every open question you can ask now, numbered, each with your recommended answer worded so a plain yes accepts it. Look up anything you can find yourself instead of asking. Then wait for my answers and change nothing.",
    sources: [
      "https://github.com/mattpocock/skills/blob/main/skills/productivity/grilling/SKILL.md",
    ],
  },
  review_it: {
    kind: "mode",
    label: "Review it",
    text: "Review this critically as if someone else wrote it. List the bugs, risks, edge cases and missing tests, most serious first, with the file and line for each. Change nothing until I've seen the list.",
    sources: [
      "https://github.com/obra/superpowers/blob/main/skills/requesting-code-review/SKILL.md",
      "https://github.com/mattpocock/skills/blob/main/skills/engineering/code-review/SKILL.md",
    ],
  },
  prove_it: {
    kind: "library",
    label: "Prove it",
    text: `Don't call it done until you've run the tests, build or app and read the output. Show me the command and what it printed. If something fails, find the root cause before changing anything, and if you can't run it, say so rather than claiming it works. ${CONFIRM}`,
    sources: [
      "https://github.com/obra/superpowers/blob/main/skills/verification-before-completion/SKILL.md",
      "https://github.com/obra/superpowers/blob/main/skills/systematic-debugging/SKILL.md",
    ],
  },
  test_first: {
    kind: "library",
    label: "Test first",
    text: `Work test-first: write one failing test for the behaviour I described and show it failing, then write only enough code to pass it, and repeat one small slice at a time. Test through the public interface. ${CONFIRM}`,
    sources: [
      "https://github.com/obra/superpowers/blob/main/skills/test-driven-development/SKILL.md",
      "https://github.com/mattpocock/skills/blob/main/skills/engineering/tdd/SKILL.md",
    ],
  },
  simplify: {
    kind: "library",
    label: "Simplify",
    text: "Make the smallest change that fully solves this. Reuse what already exists, add nothing I didn't ask for, and touch only the files you must. Check with me before deleting or overwriting anything.",
    sources: [
      "https://github.com/DietrichGebert/ponytail",
      "https://github.com/multica-ai/andrej-karpathy-skills (no licence: paraphrased only)",
    ],
  },
  diagnose_first: {
    kind: "library",
    label: "Diagnose first",
    text: `Don't guess at causes yet. First build a quick, repeatable check that fails on exactly this problem, then find the cause, fix it and keep the check as a regression test. If you can't reproduce it, say what you need. ${CONFIRM}`,
    sources: [
      "https://github.com/mattpocock/skills/blob/main/skills/engineering/diagnosing-bugs/SKILL.md",
      "https://github.com/obra/superpowers/blob/main/skills/systematic-debugging/SKILL.md",
    ],
  },
  careful: {
    kind: "library",
    label: "Careful",
    text: "Go carefully: touch only the files this needs, say what you're about to change before you change it, and don't delete, overwrite, force-push or migrate anything without asking me first. In a plain chat, list the risks before giving any commands.",
    sources: ["https://github.com/garrytan/gstack/blob/main/careful/SKILL.md"],
  },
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
