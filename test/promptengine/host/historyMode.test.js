// PE-SEAM S6: history keeps the decided mode next to the raw transcript ("Copy original").
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const Module = require("node:module");

let userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), "pe-history-mode-"));
const originalLoad = Module._load;
Module._load = function patchedLoad(request, parent, isMain) {
  if (request === "electron") {
    return { app: { getPath: () => userDataDir, getAppPath: () => process.cwd(), isReady: () => false } };
  }
  return originalLoad.call(this, request, parent, isMain);
};
process.env.NODE_ENV = "test";

const DatabaseManager = require("../../../src/helpers/database.js");
const { skipOrFail } = require("../../helpers/harness/db.js");

function createDb(t) {
  userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), "pe-history-mode-"));
  try {
    return new DatabaseManager();
  } catch (error) {
    skipOrFail(t, error);
    return null;
  }
}

test("a dictation saved with a mode keeps it and its raw transcript", (t) => {
  const db = createDb(t);
  if (!db) return;
  const { id } = db.saveTranscription("Fix the bug. Plan first.", "fix the bug", { mode: "plan_first", via: "snippet" });
  const row = db.getTranscriptionById(id);
  assert.equal(row.mode, "plan_first");
  assert.equal(row.via, "snippet");
  assert.equal(row.raw_text, "fix the bug");
});

test("without a mode (Prompt Engine off) the column stays null", (t) => {
  const db = createDb(t);
  if (!db) return;
  const { id } = db.saveTranscription("plain text");
  assert.equal(db.getTranscriptionById(id).mode, null);
  assert.equal(db.getTranscriptionById(id).via, null);
});

test("reopening an existing database adds the column only once", (t) => {
  const first = createDb(t);
  if (!first) return;
  first.saveTranscription("one", null, { mode: "swarm" });
  const again = new DatabaseManager();
  const rows = again.getTranscriptions();
  assert.equal(rows.length, 1);
  assert.equal(rows[0].mode, "swarm");
});

test("an unknown via from the renderer is not stored", (t) => {
  const db = createDb(t);
  if (!db) return;
  const { id } = db.saveTranscription("x", "x", { mode: "swarm", via: "<script>" });
  assert.equal(db.getTranscriptionById(id).via, null);
});
