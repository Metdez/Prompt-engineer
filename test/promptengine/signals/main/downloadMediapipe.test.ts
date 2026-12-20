import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const require = createRequire(import.meta.url);
const { verify } = require('../../../../scripts/download-mediapipe.js');
const pins = require('../../../../scripts/mediapipe-pins.json');

describe('SIG-06: MediaPipe assets are pinned', () => {
  const file = join(mkdtempSync(join(tmpdir(), 'pe-mp-')), 'x.task');
  writeFileSync(file, 'abc');
  const ABC = 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad';

  it('accepts a file that matches its sha256 pin', () => {
    verify(file, ABC);
  });
  it('rejects a mismatch', () => {
    assert.throws(() => verify(file, '0'.repeat(64)), /does not match pin/);
  });
  it('pins the package version, both wasm files and both models over https', () => {
    assert.equal(pins.package, '@mediapipe/tasks-vision@1.5.0');
    assert.deepEqual(Object.keys(pins.wasm), ['vision_wasm_internal.js', 'vision_wasm_internal.wasm']);
    for (const m of Object.values(pins.models) as { url: string; sha256: string }[]) {
      assert.match(m.url, /^https:\/\/storage\.googleapis\.com\/mediapipe-models\//);
      assert.match(m.sha256, /^[0-9a-f]{64}$/);
    }
  });
});
