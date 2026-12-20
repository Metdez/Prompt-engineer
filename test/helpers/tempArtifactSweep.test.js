const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const os = require("os");
const path = require("path");
const { sweepStaleTempArtifacts } = require("../../src/helpers/tempArtifactSweep");

// Builds before the private temp dir staged in the shared system temp dir; the sweep
// still clears this user's leftovers there, and only this user's.
test(
  "sweepStaleTempArtifacts cleans current and previous scratch folders and this user's legacy files",
  { skip: process.platform === "win32" },
  (t) => {
    const previous = process.env.TMPDIR;
    const systemTemp = fs.mkdtempSync(path.join(os.tmpdir(), "ow-sweep-test-"));
    fs.chmodSync(systemTemp, 0o1777);
    process.env.TMPDIR = systemTemp;
    t.after(() => {
      if (previous === undefined) delete process.env.TMPDIR;
      else process.env.TMPDIR = previous;
      fs.rmSync(systemTemp, { recursive: true, force: true });
    });
    const { getSafeTempDir } = require("../../src/helpers/safeTempDir");
    sweepStaleTempArtifacts();
    assert.deepEqual(fs.readdirSync(systemTemp), [], "startup needs no writable scratch folder");
    const privateTemp = getSafeTempDir();
    assert.notEqual(privateTemp, systemTemp);

    const old = (Date.now() - 3 * 24 * 60 * 60 * 1000) / 1000;
    const make = (dir, name, stale = true) => {
      const file = path.join(dir, name);
      fs.writeFileSync(file, "audio");
      if (stale) fs.utimesSync(file, old, old);
      return file;
    };
    const stalePrivate = make(privateTemp, "ow-diarize-raw-1.pcm");
    const freshPrivate = make(privateTemp, "ow-url-2.mp3", false);
    const staleLegacy = make(systemTemp, "ow-diarize-raw-3.pcm");
    const previousRun = fs.mkdtempSync(`${privateTemp}-`);
    const staleRecording = make(previousRun, "ow-diarize-raw-mic-5.pcm");
    const freshRecording = make(previousRun, "ow-diarize-raw-6.pcm", false);
    const staleDownload = make(previousRun, "ow-url-7.mp3");
    const staleDraft = make(privateTemp, "ow-voice-draft-8-abcdef12.webm");
    const staleLegacyDraft = make(systemTemp, "ow-voice-draft-9-abcdef12.webm");
    const freshDraft = make(previousRun, "ow-voice-draft-10-abcdef12.webm", false);
    const staleUpload = make(privateTemp, "ow-upload-1700000000000-abcdef12.mp3");
    const staleLegacyUpload = make(systemTemp, "ow-upload-1700000000001-abcdef12.mp3");
    const freshUpload = make(previousRun, "ow-upload-1700000000002-abcdef12.mp3", false);
    const otherUpload = make(privateTemp, "ow-upload-notes.mp3");
    const otherRecording = make(privateTemp, "ow-voice-draft-notes.webm");
    const otherFile = make(previousRun, "notes.txt");
    const unrelated = make(systemTemp, "something-else.pcm");
    const staleLink = path.join(systemTemp, "ow-url-4.mp3");
    fs.symlinkSync(make(systemTemp, "link-target"), staleLink);

    sweepStaleTempArtifacts();

    assert.equal(fs.existsSync(stalePrivate), false);
    assert.equal(fs.existsSync(freshPrivate), true);
    assert.equal(fs.existsSync(staleLegacy), false);
    assert.equal(fs.existsSync(staleRecording), false);
    assert.equal(fs.existsSync(freshRecording), true);
    assert.equal(fs.existsSync(staleDownload), false);
    assert.equal(fs.existsSync(staleDraft), false);
    assert.equal(fs.existsSync(staleLegacyDraft), false);
    assert.equal(fs.existsSync(freshDraft), true);
    assert.equal(fs.existsSync(staleUpload), false);
    assert.equal(fs.existsSync(staleLegacyUpload), false);
    assert.equal(fs.existsSync(freshUpload), true);
    assert.equal(fs.existsSync(otherUpload), true);
    assert.equal(fs.existsSync(otherRecording), true);
    assert.equal(fs.existsSync(otherFile), true);
    assert.equal(fs.existsSync(unrelated), true);
    assert.equal(fs.lstatSync(staleLink).isSymbolicLink(), true, "a link is not ours to remove");
  }
);

test(
  "sweepStaleTempArtifacts removes the recordings older builds left in shared temp",
  { skip: process.platform === "win32" },
  (t) => {
    const previous = process.env.TMPDIR;
    const systemTemp = fs.mkdtempSync(path.join(os.tmpdir(), "ow-sweep-legacy-"));
    fs.chmodSync(systemTemp, 0o1777);
    process.env.TMPDIR = systemTemp;
    t.after(() => {
      if (previous === undefined) delete process.env.TMPDIR;
      else process.env.TMPDIR = previous;
      fs.rmSync(systemTemp, { recursive: true, force: true });
    });
    const { getSafeTempDir } = require("../../src/helpers/safeTempDir");
    const privateTemp = getSafeTempDir();

    const old = (Date.now() - 3 * 24 * 60 * 60 * 1000) / 1000;
    const make = (dir, name, stale = true) => {
      const file = path.join(dir, name);
      fs.writeFileSync(file, "audio");
      if (stale) fs.utimesSync(file, old, old);
      return file;
    };
    const makeDir = (dir, name, { stale = true, freshChild = false } = {}) => {
      const folder = path.join(dir, name);
      fs.mkdirSync(folder);
      make(folder, "chunk-000.wav", !freshChild);
      if (stale) fs.utimesSync(folder, old, old);
      return folder;
    };

    const staleLegacy = [
      "ow-audio-1700000000000-abcdef12.webm",
      "whisper-input-1700000000000.webm",
      "whisper-output-1700000000000.wav",
      "parakeet-input-1700000000000.webm",
      "parakeet-1700000000000.wav",
      "ow-reencode-1700000000000-4242-3.input",
      "ow-reencode-1700000000000-4242-3.wav",
    ].map((name) => make(systemTemp, name));
    const stalePrivate = make(privateTemp, "whisper-input-1700000000001.webm");
    const freshLegacy = make(systemTemp, "parakeet-1700000000002.wav", false);
    const staleChunks = makeDir(systemTemp, "ow-chunks-1700000000000-abcdef12");
    const stalePrivateChunks = makeDir(privateTemp, "ow-chunks-Ab12Cd");
    const activeChunks = makeDir(systemTemp, "ow-chunks-1700000000003-abcdef12", {
      freshChild: true,
    });
    const lookalikes = [
      "parakeet-notes.wav",
      "whisper-input-draft.webm",
      "ow-audio-recording.webm",
      "ow-reencode-1.wav",
    ].map((name) => make(systemTemp, name));
    const chunksFile = make(systemTemp, "ow-chunks-1700000000004-abcdef12");
    const otherChunks = makeDir(systemTemp, "ow-chunks-mine");
    const sharedMkdtempLike = makeDir(systemTemp, "ow-chunks-backup");
    const linkTarget = makeDir(systemTemp, "kept-target");
    const chunksLink = path.join(systemTemp, "ow-chunks-1700000000005-abcdef12");
    fs.symlinkSync(linkTarget, chunksLink);

    sweepStaleTempArtifacts();

    for (const file of staleLegacy) assert.equal(fs.existsSync(file), false, file);
    assert.equal(fs.existsSync(stalePrivate), false);
    assert.equal(fs.existsSync(freshLegacy), true);
    assert.equal(fs.existsSync(staleChunks), false);
    assert.equal(fs.existsSync(stalePrivateChunks), false);
    assert.equal(fs.existsSync(activeChunks), true, "a folder with a recent file is kept");
    for (const file of lookalikes) assert.equal(fs.existsSync(file), true, file);
    assert.equal(fs.existsSync(chunksFile), true, "only a chunk folder is removed");
    assert.equal(fs.existsSync(otherChunks), true);
    assert.equal(
      fs.existsSync(sharedMkdtempLike),
      true,
      "a mkdtemp-shaped folder in shared temp is not ours"
    );
    assert.equal(fs.lstatSync(chunksLink).isSymbolicLink(), true, "a link is not ours to remove");
    assert.equal(fs.existsSync(path.join(linkTarget, "chunk-000.wav")), true);
  }
);

test(
  "sweepStaleTempArtifacts removes mkdtemp chunk folders when system temp is private",
  { skip: process.platform === "win32" },
  (t) => {
    const previous = process.env.TMPDIR;
    const systemTemp = fs.mkdtempSync(path.join(os.tmpdir(), "ow-sweep-private-"));
    fs.chmodSync(systemTemp, 0o700);
    process.env.TMPDIR = systemTemp;
    t.after(() => {
      if (previous === undefined) delete process.env.TMPDIR;
      else process.env.TMPDIR = previous;
      fs.rmSync(systemTemp, { recursive: true, force: true });
    });
    const old = (Date.now() - 3 * 24 * 60 * 60 * 1000) / 1000;
    const chunks = path.join(systemTemp, "ow-chunks-Ab12Cd");
    fs.mkdirSync(chunks);
    fs.utimesSync(chunks, old, old);

    sweepStaleTempArtifacts();

    assert.equal(fs.existsSync(chunks), false);
  }
);

test(
  "sweepStaleTempArtifacts leaves another account's legacy recordings alone",
  { skip: process.platform === "win32" },
  (t) => {
    const previous = process.env.TMPDIR;
    const systemTemp = fs.mkdtempSync(path.join(os.tmpdir(), "ow-sweep-owner-"));
    process.env.TMPDIR = systemTemp;
    const realGetuid = process.getuid;
    t.after(() => {
      process.getuid = realGetuid;
      if (previous === undefined) delete process.env.TMPDIR;
      else process.env.TMPDIR = previous;
      fs.rmSync(systemTemp, { recursive: true, force: true });
    });
    const old = (Date.now() - 3 * 24 * 60 * 60 * 1000) / 1000;
    const file = path.join(systemTemp, "whisper-input-1700000000000.webm");
    fs.writeFileSync(file, "audio");
    fs.utimesSync(file, old, old);
    const upload = path.join(systemTemp, "ow-upload-1700000000000-abcdef12.mp3");
    fs.writeFileSync(upload, "audio");
    fs.utimesSync(upload, old, old);
    const chunks = path.join(systemTemp, "ow-chunks-1700000000000-abcdef12");
    fs.mkdirSync(chunks);
    fs.utimesSync(chunks, old, old);

    // Seen as another account: these files are not owned by the current uid.
    const otherUid = realGetuid.call(process) + 1;
    process.getuid = () => otherUid;
    sweepStaleTempArtifacts();

    assert.equal(fs.existsSync(file), true);
    assert.equal(fs.existsSync(upload), true);
    assert.equal(fs.existsSync(chunks), true);
  }
);
