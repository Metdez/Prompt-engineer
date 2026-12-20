// Main-process privacy helpers for signal capture. Not yet called from main.js:
// the integration wires them on the dictation window's session.

// MediaPipe tasks-vision posts usage logs here on every task create/close, with no option to turn it off.
const TELEMETRY_URLS = ["*://odml.pa.googleapis.com/*"];

/**
 * Cancels every request to MediaPipe's telemetry host.
 * Electron allows one onBeforeRequest listener per session, so this must be the session's only one.
 */
function blockMediaPipeTelemetry(session) {
  session.webRequest.onBeforeRequest({ urls: TELEMETRY_URLS }, (_details, callback) => callback({ cancel: true }));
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

module.exports = { blockMediaPipeTelemetry, isAppUrl, restrictMediaPermission, requestCameraAccess };
