// GEST-05: gestures are numbers only. Fails if any image or video lands next to the fixtures or the gesture code.
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

const root = join(__dirname, '../../..');
const DIRS = [__dirname, join(root, 'src/promptengine/gestures')];
const MEDIA = /\.(png|jpe?g|gif|webp|bmp|heic|heif|tiff?|avif|svg|mp4|mov|webm|avi|mkv|y4m)$/i;

const walk = (d: string): string[] => readdirSync(d).flatMap((f) => (statSync(join(d, f)).isDirectory() ? walk(join(d, f)) : [join(d, f)]));

describe('privacy', () => {
  it('no image or video file in the gesture code or fixtures', () => {
    assert.deepEqual(DIRS.flatMap(walk).filter((f) => MEDIA.test(f)), []);
  });

  it('fixtures hold numbers and short labels only', () => {
    for (const f of walk(join(__dirname, 'fixtures'))) {
      assert.ok(f.endsWith('.json'), f);
      JSON.parse(readFileSync(f, 'utf8'), (_k, v) => {
        if (typeof v === 'string') assert.ok(v.length <= 64 && !/^data:|base64/i.test(v), `${f}: ${v.slice(0, 40)}`);
        return v;
      });
    }
  });

  it('gesture code never exports pixels', () => {
    for (const f of walk(join(root, 'src/promptengine/gestures'))) {
      assert.doesNotMatch(readFileSync(f, 'utf8'), /toDataURL|toBlob|MediaRecorder|captureStream|getImageData/, f);
    }
  });
});
