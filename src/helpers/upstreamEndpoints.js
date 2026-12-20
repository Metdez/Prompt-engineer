// OpenWhispr endpoints still named by upstream code that the strip deletes later.
// Prompt Engine is local-only, so every one resolves to a loopback discard port
// nothing listens on: a request fails on this machine and never reaches upstream.
// test/promptengine/privacy/bannedHosts.test.ts exempts this file by exact path.
// ESM like productHelpFallback.js, so main (require) and renderer (import) share it.
export const LOCAL_ONLY = true;
export const UNREACHABLE_ORIGIN = "http://127.0.0.1:9";

const upstream = (url) => (LOCAL_ONLY ? UNREACHABLE_ORIGIN : url);

export const AUTH_URL = upstream("https://auth.openwhispr.com");
export const API_URL = upstream("https://api.openwhispr.com");
export const ADMIN_URL = upstream("https://admin.openwhispr.com");
export const WEB_ORIGIN = upstream("https://openwhispr.com");
export const WWW_ORIGIN = upstream("https://www.openwhispr.com");
export const DOCS_ORIGIN = upstream("https://docs.openwhispr.com");
export const MCP_ORIGIN = upstream("https://mcp.openwhispr.com");
export const NOTES_ORIGIN = upstream("https://notes.openwhispr.com");
export const HOSTED_STT_ORIGINS = [
  "https://orukeet.gizmovoice.ai",
  "https://orukeet.openwhispr.com",
  "https://inference.gizmovoice.ai",
].map(upstream);
export const REGISTRY_URL = LOCAL_ONLY
  ? `${UNREACHABLE_ORIGIN}/manifest.json`
  : "https://raw.githubusercontent.com/OpenWhispr/openwhispr/model-registry-published/v2/manifest.json";
// electron-updater feed: upstream's GitHub releases unless local-only.
export const UPDATE_FEED = LOCAL_ONLY
  ? { provider: "generic", url: UNREACHABLE_ORIGIN }
  : { provider: "github", owner: "OpenWhispr", repo: "openwhispr", private: false };
