function isLoopback(url) {
  return ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname.toLowerCase());
}

function normalizeAuthPrefix(basePath) {
  if (typeof basePath !== "string") return null;
  const trimmed = basePath.replace(/\/+$/, "");
  return trimmed.startsWith("/") && trimmed.length > 1 ? `${trimmed}/` : null;
}

function desktopSignInTokenPath(basePath) {
  if (typeof basePath !== "string") return "/api/desktop-signin/token";
  const trimmed = basePath.replace(/\/+$/, "").replace(/\/api\/auth$/, "");
  if (!trimmed.startsWith("/") || trimmed.length <= 1) return "/api/desktop-signin/token";
  return `${trimmed}/api/desktop-signin/token`;
}

function devicePolicyNetworkAllowed(snapshot, target, controlOrigins = [], authBasePath = null) {
  let url;
  try {
    url = new URL(target);
  } catch {
    return false;
  }
  if (!["http:", "https:", "ws:", "wss:"].includes(url.protocol) || isLoopback(url)) return true;
  if (!snapshot.deviceReady || snapshot.code === "DEVICE_POLICY_INVALID" || snapshot.localOnly)
    return false;
  // A device policy that can't be met yet (sign-in required, or no workspace
  // verdict) leaves only the control plane. A workspace's own policy is the
  // product gates' to apply, and a verdict still loading stops nothing.
  if (snapshot.status === "error" && snapshot.deviceManaged) {
    const configuredAuthPrefix = normalizeAuthPrefix(authBasePath);
    const signInTokenPath = desktopSignInTokenPath(authBasePath);
    return (
      controlOrigins.includes(url.origin) &&
      (url.pathname.startsWith("/api/auth/") ||
        (configuredAuthPrefix !== null && url.pathname.startsWith(configuredAuthPrefix)) ||
        url.pathname === "/api/desktop-signin/token" ||
        url.pathname === signInTokenPath ||
        url.pathname === "/api/check-user" ||
        url.pathname === "/api/workspace-policy")
    );
  }
  return true;
}

// Hosts a user-started model or binary download needs: Hugging Face and its CDN,
// GitHub release assets. shortcut: allowed whenever the asset session asks, not only
// while a download runs; tighten if a non-download caller ever uses that session.
const DOWNLOAD_HOST =
  /^((.+\.)?huggingface\.co|(.+\.)?hf\.co|github\.com|(objects|release-assets)\.githubusercontent\.com)$/;

function downloadAllowed(target) {
  let url;
  try {
    url = new URL(target);
  } catch {
    return false;
  }
  if (isLoopback(url)) return true;
  if (url.protocol !== "https:") return false;
  if (url.hostname === "api.github.com")
    return /^\/repos\/[^/]+\/[^/]+\/releases\//.test(url.pathname);
  return DOWNLOAD_HOST.test(url.hostname);
}

function installManagedNetworkGuard({ app, session, isAllowed }) {
  const assetSession = require("./downloadUtils").getAssetDownloadSession();
  const sessions = new Set();
  // The ask-once update notice (updateNotice.js) may make exactly one request, after a yes.
  const { RELEASES_URL } = require("./updateNotice");
  const noticeSession = session.fromPartition("update-notice", { cache: false });
  const noticeAllowed = (url) => url === RELEASES_URL;
  const guard = (target) => {
    const allowed =
      target === assetSession ? downloadAllowed : target === noticeSession ? noticeAllowed : isAllowed;
    sessions.add(target);
    const filter = { urls: ["http://*/*", "https://*/*", "ws://*/*", "wss://*/*"] };
    target.webRequest.onBeforeRequest(filter, (details, callback) =>
      callback({ cancel: !allowed(details.url) })
    );
    target.webRequest.onHeadersReceived(filter, (details, callback) =>
      callback({ cancel: !allowed(details.url) })
    );
  };
  guard(session.defaultSession);
  // Created before the listener below, so guarded here.
  guard(assetSession);
  guard(session.fromPartition("electron-updater", { cache: false }));
  guard(noticeSession);
  app.on("session-created", guard);
  return () => {
    app.removeListener("session-created", guard);
    for (const target of sessions) {
      target.webRequest.onBeforeRequest(null);
      target.webRequest.onHeadersReceived(null);
    }
  };
}

module.exports = { devicePolicyNetworkAllowed, installManagedNetworkGuard };
