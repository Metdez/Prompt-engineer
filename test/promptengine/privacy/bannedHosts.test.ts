// FORK-02 static gate: no shipped file names an upstream cloud host. Upstream code the
// strip deletes later reaches such hosts only through ENDPOINTS_MODULE, exempt by exact path.
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const ROOT = fileURLToPath(new URL("../../../", import.meta.url));
const ENDPOINTS_MODULE = "src/helpers/upstreamEndpoints.js";
const ALLOWED_PATHS = new Set([ENDPOINTS_MODULE]);

const SHIPPED =
  /^(main\.js|preload\.js|package\.json|electron-builder[^/]*\.json|src\/.+|resources\/.+)$/;
const TEXT = /\.(c?js|mjs|tsx?|jsx|json|html|css|plist|nsh|ya?ml)$/;
const URL_HOST = String.raw`(?:https?|wss?):\/\/(?:[a-z0-9-]+\.)*`;

const BANNED: Array<[string, RegExp]> = [
  [
    "OpenWhispr cloud, auth and API",
    new RegExp(URL_HOST + String.raw`(?:openwhispr\.com|gizmovoice\.ai)\b`, "i"),
  ],
  [
    "upstream model registry",
    new RegExp(URL_HOST + String.raw`raw\.githubusercontent\.com\b`, "i"),
  ],
  [
    "upstream updater feed",
    /github\.com\/(?:repos\/)?OpenWhispr\/openwhispr(?![\w-])|["']?owner["']?\s*:\s*["']OpenWhispr["']/i,
  ],
  [
    "analytics",
    new RegExp(
      URL_HOST +
        String.raw`(?:posthog\.com|sentry\.io|segment\.(?:io|com)|mixpanel\.com|amplitude\.com|google-analytics\.com|googletagmanager\.com|plausible\.io)\b`,
      "i"
    ),
  ],
];

function shippedFiles(): string[] {
  const out = execFileSync("git", ["ls-files", "--cached", "--others", "--exclude-standard"], {
    cwd: ROOT,
    encoding: "utf8",
    maxBuffer: 64 * 1024 * 1024,
  });
  return out.split("\n").filter((file) => SHIPPED.test(file) && TEXT.test(file));
}

function findBanned(text: string): string[] {
  return BANNED.filter(([, pattern]) => pattern.test(text)).map(([name]) => name);
}

test("the banned patterns catch each upstream host form", () => {
  assert.deepEqual(findBanned('const AUTH_URL = "https://auth.openwhispr.com";'), [
    "OpenWhispr cloud, auth and API",
  ]);
  assert.deepEqual(findBanned('fetch("wss://orukeet.gizmovoice.ai/v1")'), [
    "OpenWhispr cloud, auth and API",
  ]);
  assert.deepEqual(
    findBanned(
      '"https://raw.githubusercontent.com/OpenWhispr/openwhispr/model-registry-published/v2/manifest.json"'
    ),
    ["upstream model registry"]
  );
  assert.deepEqual(
    findBanned('setFeedURL({ provider: "github", owner: "OpenWhispr", repo: "openwhispr" })'),
    ["upstream updater feed"]
  );
  assert.deepEqual(findBanned('"https://us.i.posthog.com/capture"'), ["analytics"]);
  // Not hosts the app contacts: an email address, a Hugging Face model repo id, our own repo.
  assert.deepEqual(findBanned('"support@openwhispr.com"'), []);
  assert.deepEqual(findBanned('"hfRepo": "OpenWhispr/openwhispr-text-edit-2b-GGUF"'), []);
  assert.deepEqual(findBanned('"https://github.com/Metdez/Prompt-engineer"'), []);
});

test("no shipped file outside the allow-list names a banned host", () => {
  const files = shippedFiles();
  assert.ok(files.includes("main.js") && files.includes(ENDPOINTS_MODULE), "file list looks wrong");
  const hits = files
    .filter((file) => !ALLOWED_PATHS.has(file))
    .flatMap((file) =>
      findBanned(readFileSync(ROOT + file, "utf8")).map((name) => `${file}: ${name}`)
    );
  assert.deepEqual(hits, []);
});

test("under local-only every upstream endpoint is the loopback discard port", async () => {
  const endpoints: Record<string, unknown> = await import(
    ("../../../" + ENDPOINTS_MODULE) as string
  );
  assert.equal(endpoints.LOCAL_ONLY, true);
  const urls = Object.entries(endpoints)
    .filter(([name]) => name !== "LOCAL_ONLY")
    .flatMap(([, value]) =>
      typeof value === "string" ? [value] : (JSON.stringify(value).match(/[a-z]+:\/\/[^"]+/g) ?? [])
    );
  assert.ok(urls.length >= 10, "endpoints module lost its exports");
  for (const url of urls) assert.ok(url.startsWith("http://127.0.0.1:9"), url);
});
