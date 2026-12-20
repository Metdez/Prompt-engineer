import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { execFileSync } from "node:child_process";

// S2/S3 boundary: with no instruction the cleanup system prompt is byte-identical to upstream's.
describe("PE-SEAM S3: cleanup system prompt", () => {
  // Upstream modules are not strict-clean, so keep them out of this project's typecheck.
  const upstream = (path: string): Promise<any> => import(path);
  const load = async () => {
    const { BaseReasoningService } = await upstream(
      "../../../src/services/BaseReasoningService.ts"
    );
    const { getCleanupSystemPrompt } = await upstream("../../../src/config/prompts.ts");
    class Probe extends BaseReasoningService {
      prompt(config: object) {
        return (this as any).getSystemPrompt(null, config);
      }
    }
    return { probe: new Probe() as any, getCleanupSystemPrompt };
  };

  it("is unchanged for a missing, null or empty instruction", async () => {
    const { probe, getCleanupSystemPrompt } = await load();
    for (const language of ["en", "fr"]) {
      const upstreamPrompt = getCleanupSystemPrompt(null, [], language, "en");
      assert.ok(upstreamPrompt.length > 0);
      for (const modeInstruction of [undefined, null, ""]) {
        assert.equal(
          probe.prompt({ inferenceScope: "dictationCleanup", language, modeInstruction }),
          upstreamPrompt
        );
      }
    }
  });

  it("appends an instruction after a blank line", async () => {
    const { probe, getCleanupSystemPrompt } = await load();
    const upstreamPrompt = getCleanupSystemPrompt(null, [], "en", "en");
    assert.equal(
      probe.prompt({ language: "en", modeInstruction: "Plan first." }),
      `${upstreamPrompt}\n\nPlan first.`
    );
  });
});

// Upstream code may import only the facade (and contract types) from src/promptengine.
const PE_IMPORT = /(?:from\s*|require\(\s*|import\(\s*)["']([^"']*promptengine\/[^"']*)["']/g;
const ALLOWED = /promptengine\/(host|contracts)(\.ts|\.js)?$/;
// Named exceptions by exact "file: specifier", each listed in FORK-DIFFS.md; never a whole directory.
const EXCEPTIONS = new Set([
  // Main process cannot use the renderer facade.
  "src/helpers/windowManager.js: ../promptengine/hotkeys/reducer",
  "main.js: ./src/promptengine/main/privacy.js",
  // UI mount entry points (PE-SEAM UI2-UI4).
  "src/App.jsx: ./promptengine/ui/overlay",
  "src/hooks/useAudioRecording.js: ../promptengine/ui/overlay",
  "src/components/SettingsPage.tsx: ../promptengine/ui/PromptEngineSettings",
  "src/components/ui/TranscriptionItem.tsx: ../../promptengine/ui/HistoryMode",
  "src/components/OnboardingFlow.tsx: ../promptengine/ui/CameraStep",
]);

export function badPromptEngineImports(source: string): string[] {
  return [...source.matchAll(PE_IMPORT)].map((m) => m[1]).filter((spec) => !ALLOWED.test(spec));
}

describe("upstream import boundary", () => {
  it("the checker flags a deep import and allows host/contracts", () => {
    assert.deepEqual(
      badPromptEngineImports(
        'import { a } from "../promptengine/host";\nimport type { K } from "../promptengine/contracts.ts";\nconst e = require("../promptengine/engine/index.ts");'
      ),
      ["../promptengine/engine/index.ts"]
    );
  });

  it("no upstream file imports a Prompt Engine internal", () => {
    // Upstream files = files present in the import commit (our own later scripts and tools are not upstream).
    const imported = execFileSync("git", ["ls-tree", "-r", "--name-only", "7525d6b"], {
      encoding: "utf8",
      maxBuffer: 1 << 26,
    });
    const files = imported
      .split("\n")
      .filter(
        (f) => /\.(js|jsx|ts|tsx|cjs|mjs)$/.test(f) && !f.startsWith("test/") && existsSync(f)
      );
    assert.ok(files.length > 100);
    const offenders = files.flatMap((f) =>
      badPromptEngineImports(readFileSync(f, "utf8")).map((spec) => `${f}: ${spec}`)
    );
    assert.deepEqual(
      offenders.filter((o) => !EXCEPTIONS.has(o)),
      []
    );
  });
});
