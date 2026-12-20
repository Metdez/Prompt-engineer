import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const require = createRequire(import.meta.url);
const { isMediaPipeTelemetry, isAppUrl, restrictMediaPermission, requestCameraAccess, registerAssetScheme, serveMediaPipeAssets } =
  require('../../../../src/promptengine/main/privacy.js');

const DEV = 'http://localhost:5183';

describe('MediaPipe telemetry block', () => {
  it('flags every request to odml.pa.googleapis.com and nothing else', () => {
    assert.equal(isMediaPipeTelemetry('https://odml.pa.googleapis.com/v1/log'), true);
    assert.equal(isMediaPipeTelemetry('http://odml.pa.googleapis.com/'), true);
    assert.equal(isMediaPipeTelemetry('https://odml.pa.googleapis.com.evil.test/'), false);
    assert.equal(isMediaPipeTelemetry('https://huggingface.co/x'), false);
    assert.equal(isMediaPipeTelemetry('not a url'), false);
  });
});

describe('MediaPipe assets served from disk', () => {
  const dir = mkdtempSync(join(tmpdir(), 'pe-assets-'));
  mkdirSync(join(dir, 'wasm'));
  writeFileSync(join(dir, 'wasm', 'vision_wasm_internal.wasm'), 'W');
  writeFileSync(join(dir, 'face_landmarker.task'), 'T');
  writeFileSync(join(dir, '..', 'secret.js'), 'S');
  let handler: ((r: { url: string }) => Promise<Response>) | null = null;
  serveMediaPipeAssets({ handle: (scheme: string, h: typeof handler) => { assert.equal(scheme, 'pe-asset'); handler = h; } }, dir);
  const get = (url: string) => handler!({ url });

  it('registers one privileged scheme that fetch and wasm streaming accept', () => {
    let schemes: unknown = null;
    registerAssetScheme({ registerSchemesAsPrivileged: (s: unknown) => { schemes = s; } });
    assert.deepEqual(schemes, [{ scheme: 'pe-asset', privileges: { standard: true, secure: true, supportFetchAPI: true, corsEnabled: true } }]);
  });
  it('serves wasm as application/wasm and models as bytes', async () => {
    const wasm = await get('pe-asset://mediapipe/wasm/vision_wasm_internal.wasm');
    assert.equal(wasm.headers.get('content-type'), 'application/wasm');
    assert.equal(await wasm.text(), 'W');
    const task = await get('pe-asset://mediapipe/face_landmarker.task');
    assert.equal(task.headers.get('content-type'), 'application/octet-stream');
  });
  it('refuses anything outside the folder, other hosts, unknown types and missing files', async () => {
    for (const url of [
      'pe-asset://mediapipe/../secret.js',
      'pe-asset://mediapipe/%2e%2e/secret.js',
      'pe-asset://other/face_landmarker.task',
      'pe-asset://mediapipe/missing.task',
      'pe-asset://mediapipe/wasm',
    ]) assert.equal((await get(url)).status, 404, url);
  });
});

describe('media permission only for our own origin', () => {
  function handlers() {
    const h: { request?: Function; check?: Function } = {};
    restrictMediaPermission({ setPermissionRequestHandler: (f: Function) => { h.request = f; }, setPermissionCheckHandler: (f: Function) => { h.check = f; } }, DEV);
    const request = (permission: string, url: string) => {
      let granted: boolean | null = null;
      h.request!(null, permission, (g: boolean) => { granted = g; }, { requestingUrl: url });
      return granted;
    };
    return { request, check: (permission: string, origin: string) => h.check!(null, permission, origin) };
  }

  it('allows media for the packaged file:// page and the dev server', () => {
    const { request, check } = handlers();
    assert.equal(request('media', 'file:///Applications/Prompt%20Engine.app/Contents/Resources/app.asar/src/dist/index.html'), true);
    assert.equal(request('media', 'http://localhost:5183/?panel=1'), true);
    assert.equal(check('media', 'http://localhost:5183'), true);
  });

  it('denies media for any other origin, including look-alikes', () => {
    const { request, check } = handlers();
    assert.equal(request('media', 'https://example.com/'), false);
    assert.equal(request('media', 'http://localhost:5184/'), false);
    assert.equal(request('media', 'http://localhost:5183.evil.test/'), false);
    assert.equal(request('media', 'not a url'), false);
    assert.equal(check('media', 'https://example.com'), false);
  });

  it('leaves other permissions as upstream had them', () => {
    const { request, check } = handlers();
    assert.equal(request('notifications', 'https://example.com/'), true);
    assert.equal(check('clipboard-sanitized-write', 'https://example.com'), true);
  });

  it('without a dev server only file:// counts', () => {
    assert.equal(isAppUrl('http://localhost:5183/', null), false);
    assert.equal(isAppUrl('file:///x/index.html', null), true);
  });
});

describe('macOS camera access', () => {
  const prefs = (status: string, answer = true) => {
    const asked: string[] = [];
    return {
      asked,
      getMediaAccessStatus: () => status,
      askForMediaAccess: async (m: string) => { asked.push(m); return answer; },
    };
  };
  it('granted is true without asking', async () => {
    const p = prefs('granted');
    assert.equal(await requestCameraAccess(p, 'darwin'), true);
    assert.deepEqual(p.asked, []);
  });
  it('not-determined asks for the camera once', async () => {
    const p = prefs('not-determined', false);
    assert.equal(await requestCameraAccess(p, 'darwin'), false);
    assert.deepEqual(p.asked, ['camera']);
  });
  it('denied is false without asking', async () => {
    const p = prefs('denied');
    assert.equal(await requestCameraAccess(p, 'darwin'), false);
    assert.deepEqual(p.asked, []);
  });
  it('Windows defers to the renderer', async () => {
    assert.equal(await requestCameraAccess(prefs('denied'), 'win32'), true);
  });
});
