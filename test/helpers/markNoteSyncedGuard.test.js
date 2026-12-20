// The sync ack must not flip a note to synced when a local edit landed between
// the push snapshot and the ack: that edit would otherwise never be re-pushed.
// The guard lives in the snapshot-compare acks (acknowledgeNoteCreate for
// creates, markNoteSyncedIfUnchanged for update PATCHes).

const test = require("node:test");
const assert = require("node:assert/strict");

const { createDb } = require("./harness/db.js");
require("./harness/browserGlobals.js");

const LOCAL_EARLY = "2026-07-20 10:00:00";
const LOCAL_LATE = "2026-07-20 11:00:00";

function updateNote(db, id, fields) {
  const keys = Object.keys(fields);
  db.db
    .prepare(`UPDATE notes SET ${keys.map((k) => `${k} = ?`).join(", ")} WHERE id = ?`)
    .run(...keys.map((k) => fields[k]), id);
  return db.getNote(id);
}

test("acknowledgeNoteCreate leaves a row pending when its content changed since the push", (t) => {
  const db = createDb(t);
  if (!db) return;

  const note = db.saveNote("Title", "pushed body", "personal").note;
  updateNote(db, note.id, { updated_at: LOCAL_EARLY });
  const snapshot = db.getNote(note.id);

  // The row moves on after the snapshot was pushed: the ack must not settle it.
  updateNote(db, note.id, { content: "edited during push", updated_at: LOCAL_LATE });
  const rejected = db.acknowledgeNoteCreate(note.id, snapshot, "cloud-1");
  assert.equal(rejected.outcome, "pending", "a mismatched snapshot must not settle the row");
  let row = db.getNote(note.id);
  assert.equal(row.sync_status, "pending", "the mid-push edit stays pushable");
  assert.equal(row.cloud_id, "cloud-1", "the cloud identity is still adopted for the re-push");

  // A matching snapshot settles.
  const clean = db.saveNote("Other", "clean body", "personal").note;
  const cleanSnapshot = db.getNote(clean.id);
  const settled = db.acknowledgeNoteCreate(clean.id, cleanSnapshot, "cloud-2");
  assert.equal(settled.outcome, "synced");
  row = db.getNote(clean.id);
  assert.equal(row.sync_status, "synced");
  assert.equal(row.cloud_id, "cloud-2");
});

test("markNoteSyncedIfUnchanged leaves a row pending when its content changed since the push", (t) => {
  const db = createDb(t);
  if (!db) return;

  const note = db.saveNote("Title", "pushed body", "personal").note;
  updateNote(db, note.id, { cloud_id: "cloud-1", updated_at: LOCAL_EARLY });
  const snapshot = db.getNote(note.id);

  updateNote(db, note.id, { content: "edited during push", updated_at: LOCAL_LATE });
  const rejected = db.markNoteSyncedIfUnchanged(note.id, snapshot, "cloud-1");
  assert.equal(rejected.outcome, "pending", "a mismatched snapshot must not settle the row");
  assert.equal(db.getNote(note.id).sync_status, "pending", "the mid-push edit stays pushable");

  const fresh = db.getNote(note.id);
  const settled = db.markNoteSyncedIfUnchanged(note.id, fresh, "cloud-1");
  assert.equal(settled.outcome, "synced");
  assert.equal(db.getNote(note.id).sync_status, "synced");
});
