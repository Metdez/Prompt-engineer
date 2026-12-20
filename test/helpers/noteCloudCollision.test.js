const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { createDb } = require("./harness/db.js");
const { createNoteFilesSync } = require("../../src/helpers/noteFilesSync.js");
const { formatMd } = require("../../src/helpers/transcriptFormatter.js");
require("./harness/browserGlobals.js");

const PRIVATE_NOTE = {
  id: "cloud-a",
  client_note_id: "client-note",
  title: "Account A private note",
  content: "Account A private draft",
  note_type: "personal",
  folder_id: null,
  space_id: null,
  user_id: "account-a",
  created_at: "2026-01-01T00:00:00.000Z",
  updated_at: "2026-01-01T00:00:00.000Z",
  revision: 1,
};

const collisions = [
  { name: "another account", accountId: "account-b", cloudId: "cloud-a" },
  { name: "another cloud identity", accountId: "account-a", cloudId: "cloud-b" },
  { name: "another account and cloud identity", accountId: "account-b", cloudId: "cloud-b" },
];

function collidingCloudNote({ accountId, cloudId }) {
  return {
    ...PRIVATE_NOTE,
    id: cloudId,
    user_id: accountId,
    content: "Incoming collision text",
    updated_at: "2026-01-02T00:00:00.000Z",
    revision: 2,
  };
}

function seedPrivateNote(db, accountId) {
  db.setActiveAccountId("account-a");
  const row = db.upsertNoteFromCloud(PRIVATE_NOTE, null);
  db.setActiveAccountId(accountId);
  return row;
}

for (const collision of collisions) {
  test(`a client-ID collision with ${collision.name} returns no note`, (t) => {
    const db = createDb(t);
    if (!db) return;
    const row = seedPrivateNote(db, collision.accountId);

    assert.equal(
      db.getNote(row.id)?.id ?? null,
      collision.accountId === "account-a" ? row.id : null
    );
    assert.equal(
      db.getNoteByClientId(row.client_note_id)?.id ?? null,
      collision.accountId === "account-a" ? row.id : null
    );
    const result = db.upsertNoteFromCloud(collidingCloudNote(collision), null);

    assert.deepEqual(db.db.prepare("SELECT * FROM notes WHERE id = ?").get(row.id), row);
    assert.equal(result, null);
  });
}

test("cloud pulls still adopt an unattributed note and move it between private and team spaces", (t) => {
  const db = createDb(t);
  if (!db) return;
  const original = db.saveNote("Signed-out note", "Original local text").note;
  assert.equal(original.account_id, null);
  assert.equal(original.cloud_id, null);
  db.setActiveAccountId("account-a");
  const cloudNote = { ...PRIVATE_NOTE, client_note_id: original.client_note_id };
  const adopted = db.upsertNoteFromCloud(cloudNote, null);
  assert.equal(adopted.id, original.id);
  assert.equal(adopted.account_id, "account-a");
  assert.equal(adopted.cloud_id, "cloud-a");
  assert.equal(adopted.content, "Account A private draft");

  const team = db.upsertSpaceFromCloud({ id: "cloud-team", name: "Team" });
  const teamNote = db.upsertNoteFromCloud(
    { ...cloudNote, space_id: "cloud-team", content: "Team copy", revision: 2 },
    null,
    team.id
  );
  assert.equal(teamNote.id, original.id);
  assert.equal(teamNote.space_id, team.id);
  assert.equal(teamNote.account_id, null);
  assert.equal(db.getNote(original.id).content, "Team copy");
  db.setActiveAccountId("account-b");
  assert.equal(db.getNote(original.id), null);
  db.setActiveAccountId("account-a");

  const privateNote = db.upsertNoteFromCloud(
    { ...cloudNote, content: "Private again", revision: 3 },
    null,
    db.getPrivateSpaceId()
  );
  assert.equal(privateNote.id, original.id);
  assert.equal(privateNote.space_id, db.getPrivateSpaceId());
  assert.equal(privateNote.account_id, "account-a");
  assert.equal(db.getNote(original.id).content, "Private again");
  db.setActiveAccountId("account-b");
  assert.equal(db.getNote(original.id), null);
});

test("startup cloud-note merging retains speaker names for safe legacy transcript cleanup", async (t) => {
  let reopened;
  t.after(() => reopened?.db.close());
  const db = createDb(t);
  if (!db) return;
  db.setActiveAccountId("account-a");
  const copies = Array.from({ length: 3 }, () => db.saveNote("Same", "Body", "personal").note);
  const segments = [{ speaker: "speaker_0", text: "Hello", timestamp: 0 }];
  const mappings = { speaker_0: "Ada" };
  for (const note of copies) {
    db.db
      .prepare("UPDATE notes SET cloud_id = ?, sync_status = 'synced', transcript = ? WHERE id = ?")
      .run("shared-cloud-note", JSON.stringify(segments), note.id);
    assert.equal(db.setSpeakerMapping(note.id, "speaker_0", null, "Ada").success, true);
  }
  const [, unchanged, edited] = copies.map((note) => db.getNote(note.id));
  assert.equal(unchanged.account_id, "account-a");
  const basePath = fs.mkdtempSync(path.join(os.tmpdir(), "openwhispr-startup-note-files-"));
  t.after(() => fs.rmSync(basePath, { recursive: true, force: true }));
  const legacyDir = path.join(basePath, "Personal");
  fs.mkdirSync(legacyDir);
  const unchangedPath = path.join(legacyDir, `${unchanged.id}-same-transcript.md`);
  const editedPath = path.join(legacyDir, `${edited.id}-same-transcript.md`);
  const editedContents = `${formatMd(edited, segments, mappings)}\nMy added meeting notes.\n`;
  fs.writeFileSync(unchangedPath, formatMd(unchanged, segments, mappings));
  fs.writeFileSync(editedPath, editedContents);

  db.db.close();
  reopened = new db.constructor();
  assert.equal(reopened.activeAccountId, null);
  assert.equal(reopened.getNote(copies[0].id), null);
  assert.deepEqual(reopened.getSpeakerMappings(copies[0].id), []);
  const snapshots = reopened.mergedNotes.splice(0);
  assert.deepEqual(snapshots.map((note) => note.id).sort(), [unchanged.id, edited.id]);
  reopened.setActiveAccountId("account-a");
  const noteFiles = createNoteFilesSync({
    getDatabase: () => reopened,
    getSpeakerMappings: (noteId) =>
      Object.fromEntries(
        reopened.getSpeakerMappings(noteId).map((row) => [row.speaker_id, row.display_name])
      ),
  });
  t.after(() => noteFiles.disable());
  await noteFiles.enable(basePath, { skipRebuild: true });
  for (const note of snapshots) noteFiles.deleteNote(note.id, note, note.speakerMappings);
  await noteFiles.flush();

  assert.deepEqual(
    {
      mappings: snapshots.map((note) => note.speakerMappings),
      legacyFiles: fs.readdirSync(legacyDir).sort(),
      editedContents: fs.readFileSync(
        path.join(legacyDir, `edited-${edited.id}-same-transcript.md`),
        "utf8"
      ),
    },
    {
      mappings: [mappings, mappings],
      legacyFiles: [`edited-${edited.id}-same-transcript.md`],
      editedContents,
    }
  );
});
