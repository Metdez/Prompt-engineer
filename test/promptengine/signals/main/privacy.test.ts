import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { blockMediaPipeTelemetry, isAppUrl, restrictMediaPermission, requestCameraAccess } =
  require('../../../../src/promptengine/main/privacy.js');

const DEV = 'http://localhost:5183';

describe('MediaPipe telemetry block', () => {
  it('cancels every request to odml.pa.googleapis.com', () => {
    let filter: { urls: string[] } | null = null;
    let listener: ((d: unknown, cb: (r: { cancel: boolean }) => void) => void) | null = null;
    blockMediaPipeTelemetry({ webRequest: { onBeforeRequest: (f: typeof filter, l: typeof listener) => { filter = f; listener = l; } } });
    assert.deepEqual(filter, { urls: ['*://odml.pa.googleapis.com/*'] });
    let result: { cancel: boolean } | null = null;
    listener!({ url: 'https://odml.pa.googleapis.com/v1/log' }, (r) => { result = r; });
    assert.deepEqual(result, { cancel: true });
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
