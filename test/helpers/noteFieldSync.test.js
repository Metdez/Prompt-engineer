const test = require("node:test");
const assert = require("node:assert/strict");
const { createDb } = require("./harness/db.js");
require("./harness/browserGlobals.js");
const { TEAM_SPACE } = require("./harness/teamSpace.js");
const {
  buildNoteCreatePayload,
  buildNoteUpdatePayload,
  isCloudNoteNewer,
} = require("../../src/helpers/cloudSyncGuards.js");
const { noteAwaitsCloudResolution } = require("../../src/helpers/noteFieldSync.js");

const INITIAL = {
  id: "cloud-note",
  client_note_id: "client-note",
  title: "Meeting",
  content: "Personal notes\n\nRemove this section",
  enhanced_content: "Summary\n\nRemove this section",
  enhancement_prompt: "Summarize",
  enhancement_template_id: "template",
  enhanced_at_content_hash: "hash",
  transcript: "Original transcript",
  note_type: "meeting",
  folder_id: null,
  workspace_id: TEAM_SPACE.workspace_id,
  space_id: TEAM_SPACE.id,
  user_id: "user-harness",
  created_at: "2026-01-01T00:00:00.000Z",
  updated_at: "2026-01-01T00:00:00.000Z",
  revision: 7,
  content_state: null,
  enhanced_content_state: null,
};

// Private notes stay on the device (D2), so the field protocol runs end to end
// on a teamspace's note: the device joins it on first use, and INITIAL is its.
const SUMMARY_KEYS = ["enhancement_prompt", "enhancement_template_id", "enhanced_at_content_hash"];

test("explicit server clears replace stored text while an empty transcript remains protected", (t) => {
  const db = createDb(t);
  if (!db) return;
  const original = db.upsertNoteFromCloud(INITIAL, null);
  db.upsertNoteFromCloud(
    {
      ...INITIAL,
      revision: 8,
      content: "",
      enhanced_content: null,
      content_state: "clear",
      enhanced_content_state: "clear",
      transcript: null,
    },
    null
  );
  reopen(db);
  const reopened = db.getNote(original.id);
  assert.equal(reopened.content, "");
  assert.equal(reopened.enhanced_content, null);
  assert.equal(reopened.enhancement_prompt, null);
  // The template is the note's choice and survives a summary clear.
  assert.equal(reopened.enhancement_template_id, INITIAL.enhancement_template_id);
  assert.equal(reopened.transcript, INITIAL.transcript);
});

function reopen(db) {
  const filename = db.db.name;
  db.db.close();
  db.db = new (require("better-sqlite3"))(filename);
}

test("against an API without revisions, a clear with a timestamp base pushes as a blank and settles", (t) => {
  const db = createDb(t);
  if (!db) return;
  const { revision: _revision, ...legacy } = INITIAL;
  const row = db.upsertNoteFromCloud(legacy, null);
  db.updateNote(row.id, { clear_fields: ["content", "enhanced_content"] });
  const pending = db.getNote(row.id);
  // A server that keeps revisions would store this legacy blank as unknown
  // intent, not a clear, so there the clear waits for a revision.
  assert.equal(noteAwaitsCloudResolution(pending, true), true);
  assert.equal(noteAwaitsCloudResolution(pending, false), false);
  const payload = buildNoteUpdatePayload(pending, null);
  assert.equal(payload.base_revision, undefined);
  assert.equal(payload.base_updated_at, INITIAL.updated_at);
  assert.equal(payload.content, "");
  assert.equal(payload.enhanced_content, "");
  // A pre-protocol API answers without a revision; the ack still settles.
  assert.equal(
    db.markNoteSyncedIfUnchanged(row.id, pending, INITIAL.id, INITIAL.updated_at).outcome,
    "synced"
  );
  assert.equal(db.getNote(row.id).content_sync_operation, null);
});

test("an unconfirmed local blank is never pushed as a clear", (t) => {
  const db = createDb(t);
  if (!db) return;
  const row = db.upsertNoteFromCloud(INITIAL, null);
  db.updateNote(row.id, { content: "", enhanced_content: null, title: "Renamed" });
  const payload = buildNoteUpdatePayload(db.getNote(row.id), null);
  assert.equal("content" in JSON.parse(JSON.stringify(payload)), false);
  assert.equal("enhanced_content" in JSON.parse(JSON.stringify(payload)), false);
  assert.deepEqual(payload.field_updates, {});
});

test("rejects unsupported/contradictory clears; another cloud row or account is skipped, not thrown", (t) => {
  const db = createDb(t);
  if (!db) return;
  const row = db.upsertNoteFromCloud(INITIAL, null);
  assert.equal(db.updateNote(row.id, { clear_fields: ["transcript"] }).success, false);
  assert.equal(
    db.updateNote(row.id, { content: "Keep me", clear_fields: ["content"] }).success,
    false
  );
  assert.equal(db.getNote(row.id).transcript, INITIAL.transcript);
  const skipped = db.upsertNoteFromCloud({ ...INITIAL, id: "other-cloud", content: "Other" }, null);
  assert.equal(skipped, null);
  assert.equal(db.getNote(row.id).content, INITIAL.content);
  db.updateNote(row.id, { cloud_id: null, client_note_id: "forked-identity" });
  assert.equal(db.getNote(row.id).cloud_revision, null);
  assert.equal(
    db.markNoteSyncedIfUnchanged(row.id, row, INITIAL.id, INITIAL.updated_at, INITIAL.user_id, 8)
      .outcome,
    "identity-changed"
  );
});

test("an API without revisions still applies pulls and settles pushes", (t) => {
  const db = createDb(t);
  if (!db) return;
  const row = db.upsertNoteFromCloud(INITIAL, null);
  const { revision: _revision, ...legacy } = INITIAL;
  db.upsertNoteFromCloud(
    { ...legacy, title: "Edited after rollback", updated_at: "2026-02-01T00:00:00.000Z" },
    null
  );
  assert.equal(db.getNote(row.id).title, "Edited after rollback");
  assert.equal(db.getNote(row.id).cloud_revision, null);
  assert.equal(isCloudNoteNewer({ updated_at: "2099-01-01T00:00:00Z" }, db.getNote(row.id)), true);
  db.updateNote(row.id, { title: "Local" });
  const snapshot = db.getNote(row.id);
  db.db.prepare("UPDATE notes SET cloud_revision = 9 WHERE id = ?").run(row.id);
  assert.equal(
    db.markNoteSyncedIfUnchanged(row.id, snapshot, INITIAL.id, INITIAL.updated_at).outcome,
    "pending",
    "the snapshot no longer matches the row's revision"
  );
  const current = db.getNote(row.id);
  assert.equal(
    db.markNoteSyncedIfUnchanged(row.id, current, INITIAL.id, INITIAL.updated_at).outcome,
    "synced"
  );
  assert.equal(db.getNote(row.id).cloud_revision, null);
});

test("creating a note with typed text settles in one request; a clear still follows", (t) => {
  const db = createDb(t);
  if (!db) return;
  for (const [edit, expected] of [
    [{ content: "Typed offline" }, "synced"],
    [{ clear_fields: ["content"] }, "pending"],
  ]) {
    const note = db.saveNote("Offline", "Draft").note;
    db.updateNote(note.id, edit);
    const snapshot = db.getNote(note.id);
    const ack = db.acknowledgeNoteCreate(
      note.id,
      snapshot,
      `cloud-${note.id}`,
      INITIAL.updated_at,
      null,
      { cloudRevision: 0 }
    );
    assert.equal(ack.outcome, expected);
    const after = db.getNote(note.id);
    assert.equal(after.content_sync_operation, expected === "synced" ? null : "clear");
  }
});

test("revisions order same-timestamp pulls and outrank clock skew", () => {
  const local = { cloud_revision: 8, updated_at: INITIAL.updated_at };
  assert.equal(isCloudNoteNewer({ ...INITIAL, revision: 9 }, local), true);
  assert.equal(
    isCloudNoteNewer({ ...INITIAL, revision: 7, updated_at: "2099-01-01T00:00:00Z" }, local),
    false
  );
});

test("Keep merges per field: local edits stay, untouched fields take the cloud's set or clear", (t) => {
  const db = createDb(t);
  if (!db) return;
  const row = db.upsertNoteFromCloud(INITIAL, null);
  db.updateNote(row.id, { title: "Local rename" });
  // A revision adopted at a pull grants no edit.
  db.setNoteCloudBase(row.id, INITIAL.updated_at, 8);
  assert.deepEqual(buildNoteUpdatePayload(db.getNote(row.id), null).field_updates, {});
  db.updateNote(row.id, { content: "Edited locally" });
  const cloudNote = {
    ...INITIAL,
    revision: 9,
    content: "Edited elsewhere",
    enhanced_content: "Rewritten elsewhere",
    enhancement_prompt: "Other prompt",
    enhanced_at_content_hash: "other-hash",
    enhancement_template_id: "other-template",
    enhanced_content_state: "set",
  };
  const { note } = db.setNoteCloudBase(row.id, INITIAL.updated_at, 9, {
    keepLocal: true,
    cloudNote,
  });
  assert.equal(note.content, "Edited locally");
  for (const key of [
    "enhanced_content",
    "enhancement_prompt",
    "enhanced_at_content_hash",
    "enhancement_template_id",
  ])
    assert.equal(note[key], cloudNote[key]);
  assert.equal(note.title, "Local rename");
  assert.deepEqual(buildNoteUpdatePayload(note, null).field_updates, { content: "set" });
  assert.equal(db.setNoteCloudBase(row.id, INITIAL.updated_at, 8).success, false);
  assert.equal(db.getNote(row.id).cloud_revision, 9);
});

test("Keep takes another device's clear of a field this device never edited", (t) => {
  const db = createDb(t);
  if (!db) return;
  const row = db.upsertNoteFromCloud(INITIAL, null);
  db.updateNote(row.id, { content: "Edited locally" });
  const result = db.setNoteCloudBase(row.id, INITIAL.updated_at, 8, {
    keepLocal: true,
    cloudNote: {
      ...INITIAL,
      revision: 8,
      content: "",
      content_state: "clear",
      enhanced_content: null,
      enhanced_content_state: "clear",
    },
  });
  assert.equal(result.note.content, "Edited locally");
  assert.equal(result.note.enhanced_content, null);
  assert.equal(result.note.enhancement_prompt, null);
  assert.equal(result.note.enhanced_at_content_hash, null);
  assert.equal(result.note.enhancement_template_id, INITIAL.enhancement_template_id);
  assert.deepEqual(buildNoteUpdatePayload(result.note, null).field_updates, { content: "set" });
});

test("Keep never treats an unmarked cloud blank as a clear and never re-pushes untouched text", (t) => {
  const db = createDb(t);
  if (!db) return;
  const row = db.upsertNoteFromCloud(INITIAL, null);
  db.updateNote(row.id, { title: "Local rename" });
  const { note } = db.setNoteCloudBase(row.id, INITIAL.updated_at, 9, {
    keepLocal: true,
    cloudNote: { ...INITIAL, revision: 9, content: "", enhanced_content: null },
  });
  assert.equal(note.content, INITIAL.content);
  assert.equal(note.enhanced_content, INITIAL.enhanced_content);
  assert.deepEqual(buildNoteUpdatePayload(note, null).field_updates, {});
});

function rejectCreate(db, row, { cloudUpdatedAt = INITIAL.updated_at } = {}) {
  db.updateNote(row.id, { cloud_id: null, cloud_updated_at: cloudUpdatedAt, content: "Offline" });
  const snapshot = db.getNote(row.id);
  db.acknowledgeNoteCreate(row.id, snapshot, INITIAL.id, cloudUpdatedAt, null, {
    settleIfUnchanged: false,
    writeRejected: true,
  });
  return db.getNote(row.id);
}

test("an ack never overwrites a blank or summary metadata typed while the push was in flight", (t) => {
  const db = createDb(t);
  if (!db) return;
  const row = db.upsertNoteFromCloud(INITIAL, null);
  db.updateNote(row.id, { title: "Renamed" });
  const snapshot = db.getNote(row.id);
  db.updateNote(row.id, { content: "" });
  db.updateNote(row.id, { enhancement_prompt: "Typed prompt" });
  db.markNoteSyncedIfUnchanged(row.id, snapshot, INITIAL.id, INITIAL.updated_at, null, 8, {
    ...INITIAL,
    revision: 8,
  });
  assert.equal(db.getNote(row.id).content, "");
  assert.equal(db.getNote(row.id).enhancement_prompt, "Typed prompt");
  assert.notEqual(db.getNote(row.id).sync_status, "synced");
});

test("an in-flight ack adopts only fields untouched since the push", (t) => {
  const db = createDb(t);
  if (!db) return;
  const row = db.upsertNoteFromCloud(INITIAL, null);
  db.updateNote(row.id, { title: "Renamed" });
  const snapshot = db.getNote(row.id);
  db.updateNote(row.id, { content: "Typed after the push" });
  const result = db.markNoteSyncedIfUnchanged(
    row.id,
    snapshot,
    INITIAL.id,
    "2026-01-01T00:00:01.000Z",
    INITIAL.user_id,
    8,
    {
      ...INITIAL,
      revision: 8,
      content: "",
      content_state: "clear",
      enhanced_content: "Server summary",
      enhanced_content_state: "set",
      enhancement_prompt: "Server prompt",
    }
  );
  assert.equal(result.outcome, "pending");
  const note = db.getNote(row.id);
  assert.equal(note.content, "Typed after the push");
  assert.equal(note.content_sync_operation, "set");
  assert.equal(note.enhanced_content, "Server summary");
  assert.equal(note.enhancement_prompt, "Server prompt");
  assert.equal(note.enhanced_content_sync_operation, null);
  assert.equal(result.note.enhanced_content, "Server summary");
});

test("Refresh of a rejected create un-parks it", (t) => {
  const db = createDb(t);
  if (!db) return;
  const parked = rejectCreate(db, db.upsertNoteFromCloud(INITIAL, null));
  assert.equal(parked.cloud_create_rejected, 1);
  db.upsertNoteFromCloud({ ...INITIAL, revision: 12 }, null);
  assert.equal(db.getNote(parked.id).cloud_create_rejected, 0);
  assert.equal(noteAwaitsCloudResolution(db.getNote(parked.id), true), false);
});

test("a pull never applies another account's row", (t) => {
  const db = createDb(t);
  if (!db) return;
  db.setActiveAccountId("account-a");
  const row = db.upsertNoteFromCloud(INITIAL, null);
  db.setActiveAccountId("account-b");
  db.upsertNoteFromCloud({ ...INITIAL, revision: 8, title: "Other account" }, null);
  const stored = db.db.prepare("SELECT * FROM notes WHERE id = ?").get(row.id);
  assert.equal(stored.title, INITIAL.title);
  assert.equal(stored.account_id, "account-a");
});

test("only a changed text field, or changed summary metadata, becomes a set", (t) => {
  const db = createDb(t);
  if (!db) return;
  const row = db.upsertNoteFromCloud(INITIAL, null);
  db.updateNote(row.id, {
    title: "Renamed",
    content: INITIAL.content,
    enhanced_content: INITIAL.enhanced_content,
  });
  assert.deepEqual(buildNoteUpdatePayload(db.getNote(row.id), null).field_updates, {});
  db.updateNote(row.id, { enhancement_prompt: "New prompt" });
  assert.deepEqual(buildNoteUpdatePayload(db.getNote(row.id), null).field_updates, {
    enhanced_content: "set",
  });
});

test("a local summary clear drops its prompt and hash but keeps the template", (t) => {
  const db = createDb(t);
  if (!db) return;
  const row = db.upsertNoteFromCloud(INITIAL, null);
  const { note } = db.updateNote(row.id, { clear_fields: ["enhanced_content"] });
  assert.equal(note.enhancement_prompt, null);
  assert.equal(note.enhanced_at_content_hash, null);
  assert.equal(note.enhancement_template_id, INITIAL.enhancement_template_id);
});

test("create payloads never carry a revision base or field operations", (t) => {
  const db = createDb(t);
  if (!db) return;
  const row = db.upsertNoteFromCloud(INITIAL, null);
  db.updateNote(row.id, { content: "Edited" });
  const payload = buildNoteCreatePayload(db.getNote(row.id), null);
  assert.equal("base_revision" in payload, false);
  assert.equal("field_updates" in payload, false);
  assert.equal(payload.content, "Edited");
  // A create carries the whole note, whatever revision a fork left behind.
  assert.equal(payload.enhanced_content, INITIAL.enhanced_content);
  for (const key of SUMMARY_KEYS) assert.equal(payload[key], INITIAL[key], key);
});

test("rejected creates never settle or take the response's base, at either ack", (t) => {
  const db = createDb(t);
  if (!db) return;
  const row = db.upsertNoteFromCloud(INITIAL, null);
  db.updateNote(row.id, { cloud_id: null, content: "Offline" });
  const snapshot = db.getNote(row.id);
  // Even a caller that asks to settle cannot settle a refused write.
  const ack = db.acknowledgeNoteCreate(row.id, snapshot, INITIAL.id, INITIAL.updated_at, null, {
    writeRejected: true,
  });
  assert.equal(ack.outcome, "pending");
  const parked = db.getNote(row.id);
  assert.equal(parked.cloud_create_rejected, 1);
  const patchAck = db.markNoteSyncedIfUnchanged(
    row.id,
    parked,
    INITIAL.id,
    "2026-01-09T00:00:00.000Z",
    INITIAL.user_id,
    12,
    { ...INITIAL, revision: 12, content: "Newer elsewhere" }
  );
  assert.equal(patchAck.outcome, "pending");
  const after = db.getNote(row.id);
  assert.equal(after.cloud_create_rejected, 1);
  assert.equal(after.cloud_revision, null);
  assert.equal(after.cloud_updated_at, INITIAL.updated_at);
  assert.equal(after.content, "Offline");
});

test("an upsert older than the acknowledged revision is ignored", (t) => {
  const db = createDb(t);
  if (!db) return;
  const row = db.upsertNoteFromCloud(INITIAL, null);
  db.upsertNoteFromCloud(
    { ...INITIAL, revision: 6, title: "Stale", updated_at: "2099-01-01T00:00:00.000Z" },
    null
  );
  assert.equal(db.getNote(row.id).title, INITIAL.title);
  assert.equal(db.getNote(row.id).cloud_revision, INITIAL.revision);
});

// --- Local text is the user's (F1), clears wait for a revision (F2), and
// opless text never travels on a revision-aware write (F3). ---

const DatabaseManager = require("../../src/helpers/database.js");
const SYNC_OPERATION_COLUMNS = ["content_sync_operation", "enhanced_content_sync_operation"];

// The database as a release without sync operations left it; reopening runs
// the upgrade.
function downgradeToReleasedSchema(db) {
  for (const column of SYNC_OPERATION_COLUMNS)
    db.db.exec(`ALTER TABLE notes DROP COLUMN ${column}`);
}
function upgrade(db) {
  db.db.close();
  db.initDatabase();
}
const operations = (note) => SYNC_OPERATION_COLUMNS.map((column) => note[column] ?? null);

test("every local writer records the text it writes as a set", (t) => {
  const db = createDb(t);
  if (!db) return;
  const typed = db.saveNote("Typed", "Typed body").note;
  assert.deepEqual(operations(typed), ["set", null]);
  assert.deepEqual(operations(db.saveNote("Meeting", "", "meeting").note), [null, null]);
  const { noteIds } = db.importNotes([
    { clientNoteId: "import-typed", title: "Imported", content: "Imported body" },
    { clientNoteId: "import-blank", title: "Blank", content: "   " },
  ]);
  assert.deepEqual(
    noteIds.map((id) => operations(db.getNote(id))),
    [
      ["set", null],
      [null, null],
    ]
  );
  const pulled = db.upsertNoteFromCloud(INITIAL, null);
  db.updateNote(pulled.id, { content: "Edited" });
  assert.deepEqual(operations(db.getNote(pulled.id)), ["set", null]);
  const assisted = db.upsertNoteFromCloud(
    { ...INITIAL, id: "cloud-assisted", client_note_id: "client-assisted" },
    null
  );
  const result = db.updateNote(
    assisted.id,
    { enhanced_content: "Rewritten summary" },
    { undoable: true, expected: db.getNote(assisted.id) }
  );
  assert.equal(result.success, true);
  assert.deepEqual(operations(db.getNote(assisted.id)), [null, "set"]);
});

test("a create ack resets the operations a rejected create keeps; creates never send them", (t) => {
  const db = createDb(t);
  if (!db) return;
  const settled = db.saveNote("Settled", "Typed body").note;
  assert.equal(
    db.acknowledgeNoteCreate(settled.id, settled, "cloud-settled", INITIAL.updated_at, null, {
      cloudRevision: 0,
    }).outcome,
    "synced"
  );
  assert.deepEqual(operations(db.getNote(settled.id)), [null, null]);
  const rejected = db.saveNote("Rejected", "A offline text").note;
  const payload = buildNoteCreatePayload(rejected, null);
  assert.equal("field_updates" in payload, false);
  assert.equal("base_revision" in payload, false);
  assert.equal(payload.content, "A offline text");
  db.acknowledgeNoteCreate(rejected.id, rejected, "cloud-rejected", INITIAL.updated_at, null, {
    writeRejected: true,
  });
  assert.deepEqual(operations(db.getNote(rejected.id)), ["set", null]);
});

// S6c: the create was written, the server row changed, and the retry was
// refused. Keep must deliver the text this device created, not take the
// server's copy of a field it "never edited".

test("the upgrade marks unsynced text from a release as a set, once", (t) => {
  const db = createDb(t);
  if (!db) return;
  // Reopening attributes cloud-backed rows to the account that pulled them.
  db.setActiveAccountId(INITIAL.user_id);
  const synced = db.upsertNoteFromCloud(INITIAL, null);
  const edited = db.upsertNoteFromCloud(
    { ...INITIAL, id: "cloud-edited", client_note_id: "client-edited" },
    null
  );
  const blanked = db.upsertNoteFromCloud(
    { ...INITIAL, id: "cloud-blanked", client_note_id: "client-blanked" },
    null
  );
  const fresh = db.saveNote("Never synced", "Offline body").note;
  downgradeToReleasedSchema(db);
  // What a release wrote: an edit, a blank, a new note; no operations.
  db.db
    .prepare("UPDATE notes SET content = ?, sync_status = 'pending' WHERE id = ?")
    .run("Offline edit", edited.id);
  db.db
    .prepare(
      "UPDATE notes SET content = '', enhanced_content = NULL, sync_status = 'error' WHERE id = ?"
    )
    .run(blanked.id);
  upgrade(db);
  assert.deepEqual(operations(db.getNote(synced.id)), [null, null]);
  assert.deepEqual(operations(db.getNote(edited.id)), ["set", "set"]);
  assert.deepEqual(
    operations(db.getNote(blanked.id)),
    [null, null],
    "a release's blank is no clear"
  );
  assert.deepEqual(operations(db.getNote(fresh.id)), ["set", null]);
  db.db
    .prepare(
      "UPDATE notes SET content_sync_operation = NULL, enhanced_content_sync_operation = NULL"
    )
    .run();
  upgrade(db);
  assert.deepEqual(operations(db.getNote(edited.id)), [null, null], "runs only once");
});

test("a database from before sync status marks all its text as a set", (t) => {
  const db = createDb(t);
  if (!db) return;
  const Database = db.db.constructor;
  const bare = new Database(":memory:");
  t.after(() => bare.close());
  bare.exec(`
    CREATE TABLE notes (id INTEGER PRIMARY KEY, content TEXT, enhanced_content TEXT,
      content_sync_operation TEXT, enhanced_content_sync_operation TEXT);
    INSERT INTO notes (content, enhanced_content) VALUES ('Body', NULL), ('', 'Summary');
  `);
  DatabaseManager.prototype._markUnsyncedNoteTextAsSet.call({ db: bare });
  assert.deepEqual(
    bare
      .prepare("SELECT content_sync_operation, enhanced_content_sync_operation FROM notes")
      .all()
      .map(Object.values),
    [
      ["set", null],
      [null, "set"],
    ]
  );
});

// U3: an offline edit made on a release, then the upgrade, then a conflict.

// U1: the server stores a desktop's legacy blank as unknown intent, so a clear
// pushed without a revision would never reach other devices.

// N3: this device kept its text over a blank another client never marked as a
// clear. Sending that text back would overwrite newer text written elsewhere.

// U2b: an ack applies a clear made elsewhere while the editor's title save
// waits. The save then writes only the title, so the clear stays.

test("a conflict is stale once the note's base covers the cloud copy it recorded", async () => {
  const { isStaleNoteConflict } = await import("../../src/helpers/noteFieldSync.js");
  const local = { cloud_id: "cloud-1", cloud_revision: 4 };
  // This device's own write, acknowledged since: the base already holds it.
  assert.equal(isStaleNoteConflict(local, { id: "cloud-1", revision: 4 }), true);
  assert.equal(isStaleNoteConflict(local, { id: "cloud-1", revision: 3 }), true);
  // Someone else's newer write is still a conflict.
  assert.equal(isStaleNoteConflict(local, { id: "cloud-1", revision: 5 }), false);
  // Without revisions on both sides there is no proof either way.
  assert.equal(
    isStaleNoteConflict({ ...local, cloud_revision: null }, { id: "cloud-1", revision: 1 }),
    false
  );
  assert.equal(isStaleNoteConflict(local, { id: "cloud-1" }), false);
  // Another cloud row, or a create that hasn't settled, is never matched.
  assert.equal(isStaleNoteConflict(local, { id: "cloud-2", revision: 1 }), false);
  assert.equal(
    isStaleNoteConflict({ ...local, cloud_create_rejected: 1 }, { id: "cloud-1", revision: 1 }),
    false
  );
  assert.equal(
    isStaleNoteConflict({ ...local, cloud_create_pending: "{}" }, { id: "cloud-1", revision: 1 }),
    false
  );
});
