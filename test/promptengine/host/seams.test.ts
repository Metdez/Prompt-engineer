import { describe, it, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';

// S3 boundary: the cleanup system prompt is byte-identical to upstream's.
describe('PE-SEAM S3: cleanup system prompt', () => {
  const store = new Map<string, string>();
  (globalThis as any).localStorage = {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => store.set(k, v),
  };
  after(() => delete (globalThis as any).localStorage);

  // Upstream modules are not strict-clean, so keep them out of this project's typecheck.
  const upstream = (path: string): Promise<any> => import(path);
  const load = async () => {
    const { BaseReasoningService } = await upstream('../../../src/services/BaseReasoningService.ts');
    const { getCleanupSystemPrompt } = await upstream('../../../src/config/prompts.ts');
    class Probe extends BaseReasoningService {
      prompt(config: object) {
        return (this as any).getSystemPrompt(null, config);
      }
    }
    return { probe: new Probe() as any, getCleanupSystemPrompt };
  };

  for (const enabled of ['false', 'true']) {
    it(`unchanged for every scope with promptEngineEnabled=${enabled} and no parts`, async () => {
      store.set('promptEngineEnabled', enabled);
      const { probe, getCleanupSystemPrompt } = await load();
      for (const inferenceScope of ['dictationCleanup', undefined]) {
        for (const language of ['en', 'fr']) {
          const got = probe.prompt({ inferenceScope, language });
          const upstream = getCleanupSystemPrompt(null, [], language, 'en', undefined, undefined, undefined, undefined);
          assert.equal(got, upstream);
          assert.ok(got.length > 0);
        }
      }
    });
  }
});

// Upstream code may import only the facade (and contract types) from src/promptengine.
const PE_IMPORT = /(?:from\s*|require\(\s*|import\(\s*)["']([^"']*promptengine\/[^"']*)["']/g;
const ALLOWED = /promptengine\/(host|contracts)(\.ts|\.js)?$/;

export function badPromptEngineImports(source: string): string[] {
  return [...source.matchAll(PE_IMPORT)].map((m) => m[1]).filter((spec) => !ALLOWED.test(spec));
}

describe('upstream import boundary', () => {
  it('the checker flags a deep import and allows host/contracts', () => {
    assert.deepEqual(
      badPromptEngineImports(
        'import { a } from "../promptengine/host";\nimport type { K } from "../promptengine/contracts.ts";\nconst e = require("../promptengine/engine/index.ts");',
      ),
      ['../promptengine/engine/index.ts'],
    );
  });

  it('no upstream file imports a Prompt Engine internal', () => {
    const files = execFileSync('git', ['ls-files', '*.js', '*.jsx', '*.ts', '*.tsx', '*.cjs', '*.mjs'], { encoding: 'utf8' })
      .split('\n')
      .filter((f) => f && !f.startsWith('src/promptengine/') && !f.startsWith('test/'));
    assert.ok(files.length > 100);
    const offenders = files.flatMap((f) => badPromptEngineImports(readFileSync(f, 'utf8')).map((spec) => `${f}: ${spec}`));
    assert.deepEqual(offenders, []);
  });
});
