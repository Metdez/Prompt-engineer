const test = require("node:test");
const assert = require("node:assert/strict");
const { createDb } = require("./harness/db.js");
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
