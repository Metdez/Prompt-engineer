// Main-process privacy helpers for signal capture, called from main.js (PE-SEAM S7).
const fs = require("fs");
const path = require("path");

// MediaPipe tasks-vision posts usage logs here on every task create/close, with no option to turn it off.
const TELEMETRY_HOST = "odml.pa.googleapis.com";

/**
 * True for a request to MediaPipe's telemetry host. Electron allows one onBeforeRequest
 * listener per session and upstream's network guard already owns it, so the guard's
 * isAllowed check calls this instead of a second listener.
 */
function isMediaPipeTelemetry(url) {
  try {
    return new URL(url).hostname === TELEMETRY_HOST;
  } catch {
    return false;
  }
}

// The MediaPipe runtime and models are served from disk under this scheme; never from a CDN.
const ASSET_SCHEME = "pe-asset";
const ASSET_TYPES = { ".js": "text/javascript", ".wasm": "application/wasm", ".task": "application/octet-stream" };

/** Must run before the app is ready. fetch and wasm streaming need a standard, secure scheme. */
function registerAssetScheme(protocol) {
  protocol.registerSchemesAsPrivileged([
    { scheme: ASSET_SCHEME, privileges: { standard: true, secure: true, supportFetchAPI: true, corsEnabled: true } },
  ]);
}

/** Serves pe-asset://mediapipe/<file> from dir (resources/mediapipe), and nothing outside it. */
function serveMediaPipeAssets(protocol, dir) {
  const root = path.resolve(dir);
  protocol.handle(ASSET_SCHEME, async (request) => {
    const url = new URL(request.url);
    const file = path.resolve(root, `.${decodeURIComponent(url.pathname)}`);
    const type = ASSET_TYPES[path.extname(file)];
    if (url.hostname !== "mediapipe" || !file.startsWith(root + path.sep) || !type) {
      return new Response(null, { status: 404 });
    }
    try {
      // Any origin: the dev server page is http://localhost and the packaged page is file://.
      const headers = { "content-type": type, "access-control-allow-origin": "*" };
      return new Response(await fs.promises.readFile(file), { headers });
    } catch {
      return new Response(null, { status: 404 });
    }
  });
}

/** True when a URL is our own page: the packaged file:// app, or the dev server origin. */
function isAppUrl(url, devServerUrl) {
  try {
    const u = new URL(url);
    if (u.protocol === "file:") return true;
    return Boolean(devServerUrl) && u.origin === new URL(devServerUrl).origin;
  } catch {
    return false;
  }
}

/**
 * Camera and mic ("media") only for our own pages. Every other permission keeps
 * Electron's default (allow) so upstream features are unchanged.
 */
function restrictMediaPermission(session, devServerUrl) {
  session.setPermissionRequestHandler((webContents, permission, callback, details) => {
    const url = details?.requestingUrl || webContents?.getURL?.() || "";
    callback(permission !== "media" || isAppUrl(url, devServerUrl));
  });
  session.setPermissionCheckHandler((webContents, permission, requestingOrigin) => {
    const url = requestingOrigin || webContents?.getURL?.() || "";
    return permission !== "media" || isAppUrl(url, devServerUrl);
  });
}

/**
 * macOS camera access: true when granted, asking once if never decided.
 * Other platforms answer when the renderer opens the camera, so this returns true there.
 */
async function requestCameraAccess(systemPreferences, platform = process.platform) {
  if (platform !== "darwin") return true;
  const status = systemPreferences.getMediaAccessStatus("camera");
  if (status === "granted") return true;
  if (status === "not-determined") return systemPreferences.askForMediaAccess("camera");
  return false; // denied or restricted: the user must change it in System Settings
}

module.exports = {
  isMediaPipeTelemetry,
  isAppUrl,
  restrictMediaPermission,
  requestCameraAccess,
  registerAssetScheme,
  serveMediaPipeAssets,
};
