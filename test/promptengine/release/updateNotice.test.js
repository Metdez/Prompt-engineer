const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");

const { runUpdateNotice, RELEASES_URL } = require("../../../src/helpers/updateNotice.js");

const PAGE = "https://github.com/Metdez/Prompt-engineer/releases/tag/";
const release = (tag, extra = {}) => ({
  tag_name: tag,
  html_url: PAGE + tag,
  draft: false,
  ...extra,
});

function harness(t, { consent, answer = true, releases = [], ok = true } = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "update-notice-"));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const consentPath = path.join(dir, "update-check.json");
  if (consent) fs.writeFileSync(consentPath, JSON.stringify({ consent }));
  const calls = { asked: 0, fetched: [], notified: [] };
  const deps = {
    consentPath,
    currentVersion: "0.1.0",
    ask: async () => {
      calls.asked += 1;
      return answer;
    },
    fetch: async (url) => {
      calls.fetched.push(url);
      return { ok, json: async () => releases };
    },
    notify: (found) => calls.notified.push(found),
  };
  const stored = () => JSON.parse(fs.readFileSync(consentPath, "utf8")).consent;
  return { deps, calls, stored };
}

test("first run asks once; 'no' is stored and no request is ever made", async (t) => {
  const { deps, calls, stored } = harness(t, { answer: false });
  assert.equal(await runUpdateNotice(deps), null);
  assert.equal(await runUpdateNotice(deps), null);
  assert.equal(calls.asked, 1);
  assert.deepEqual(calls.fetched, []);
  assert.equal(stored(), "no");
});

test("'yes' is stored, then each run reads only this repo's releases list", async (t) => {
  const { deps, calls, stored } = harness(t, { answer: true });
  await runUpdateNotice(deps);
  await runUpdateNotice(deps);
  assert.equal(calls.asked, 1);
  assert.equal(stored(), "yes");
  assert.deepEqual(calls.fetched, [RELEASES_URL, RELEASES_URL]);
  assert.equal(
    RELEASES_URL,
    "https://api.github.com/repos/Metdez/Prompt-engineer/releases?per_page=10"
  );
});

test("a newer pre-release is announced with its page; drafts and junk tags are ignored", async (t) => {
  const { deps, calls } = harness(t, {
    consent: "yes",
    releases: [
      release("v0.3.0", { draft: true }),
      release("nightly"),
      release("v0.2.0-beta.1", { prerelease: true }),
      release("v0.1.1"),
      release("v0.1.0"),
    ],
  });
  const found = await runUpdateNotice(deps);
  assert.deepEqual(found, { version: "0.2.0-beta.1", url: PAGE + "v0.2.0-beta.1" });
  assert.deepEqual(calls.notified, [found]);
});

test("no notice when the newest release is not newer", async (t) => {
  const { deps, calls } = harness(t, {
    consent: "yes",
    releases: [release("v0.1.0"), release("v0.0.9")],
  });
  assert.equal(await runUpdateNotice(deps), null);
  assert.deepEqual(calls.notified, []);
});

test("a release whose page is outside this repo is never opened", async (t) => {
  const { deps, calls } = harness(t, {
    consent: "yes",
    releases: [release("v9.0.0", { html_url: "https://evil.example/download" })],
  });
  assert.equal(await runUpdateNotice(deps), null);
  assert.deepEqual(calls.notified, []);
});

test("a failed or offline request is quiet", async (t) => {
  const { deps, calls } = harness(t, { consent: "yes", ok: false });
  assert.equal(await runUpdateNotice(deps), null);
  deps.fetch = async () => {
    throw new Error("offline");
  };
  assert.equal(await runUpdateNotice(deps), null);
  assert.deepEqual(calls.notified, []);
});
