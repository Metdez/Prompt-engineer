const fs = require("fs");
const os = require("os");
const path = require("path");
const { getSafeTempDir, getPrivateTempDirs, verifyPrivateDir } = require("./safeTempDir");

// Recordings that older builds staged straight in a shared temp directory, readable
// by other accounts, and that a crash could leave behind. The names are exactly the
// ones those builds wrote, so nothing else in the shared directory matches.
const LEGACY_AUDIO_FILES = [
  /^ow-audio-\d+-[0-9a-f]{8}\.webm$/,
  /^whisper-input-\d+\.webm$/,
  /^whisper-output-\d+\.wav$/,
  /^parakeet-input-\d+\.webm$/,
  /^parakeet-\d+\.wav$/,
  /^ow-reencode-\d+-\d+-\d+\.(?:input|wav)$/,
];
// Chunk folders: older builds' `ow-chunks-<time>-<hex>`, and this build's mkdtemp ones.
// mkdtemp folders are only ever made in a private directory, so a shared temp
// directory's `ow-chunks-XXXXXX` is someone's own folder, never ours.
const LEGACY_CHUNK_DIR = /^ow-chunks-\d+-[0-9a-f]{8}$/;
const MKDTEMP_CHUNK_DIR = /^ow-chunks-[a-zA-Z0-9]{6}$/;

// Startup sweep for orphans left by crashes or windows closed mid-recording;
// live files are protected by the age cutoff.
function sweepStaleTempArtifacts(maxAgeMs = 24 * 60 * 60 * 1000) {
  const cutoff = Date.now() - maxAgeMs;
  // Discover existing roots, including fallback folders from earlier runs, without
  // creating a directory at startup. Older builds staged directly in systemTemp.
  const systemTemp = os.tmpdir();
  const posix = process.platform !== "win32";
  const dirs = posix
    ? [systemTemp, ...getPrivateTempDirs(systemTemp)]
    : new Set([systemTemp, getSafeTempDir()]);
  for (const dir of dirs) {
    // On Windows, voice drafts stay in user TEMP even when native tools stage elsewhere.
    const sweepDrafts = posix || dir === systemTemp;
    // The system temp directory itself may be this user's alone (macOS).
    const privateDir = posix && (dir !== systemTemp || verifyPrivateDir(dir));
    try {
      for (const f of fs.readdirSync(dir)) {
        const chunkDir =
          posix && (LEGACY_CHUNK_DIR.test(f) || (privateDir && MKDTEMP_CHUNK_DIR.test(f)));
        if (
          !chunkDir &&
          !f.startsWith("ow-url-") &&
          !f.startsWith("ow-diarize-") &&
          !/^ow-upload-\d+-[0-9a-f]{8}\.mp3$/.test(f) &&
          !(sweepDrafts && /^ow-voice-draft-\d+-[0-9a-f]{8}\.webm$/.test(f)) &&
          !(posix && LEGACY_AUDIO_FILES.some((pattern) => pattern.test(f)))
        )
          continue;
        const p = path.join(dir, f);
        try {
          const stat = fs.lstatSync(p);
          if (posix && stat.uid !== process.getuid()) continue;
          if (chunkDir) {
            if (stat.isDirectory() && newestMtime(p) < cutoff) {
              fs.rmSync(p, { recursive: true, force: true });
            }
            continue;
          }
          if (stat.isFile() && stat.mtimeMs < cutoff) fs.unlinkSync(p);
        } catch {}
      }
    } catch {}
  }
}

// The latest change anywhere in a folder, without following links.
function newestMtime(target) {
  const stat = fs.lstatSync(target);
  if (!stat.isDirectory()) return stat.mtimeMs;
  let newest = stat.mtimeMs;
  for (const entry of fs.readdirSync(target)) {
    newest = Math.max(newest, newestMtime(path.join(target, entry)));
  }
  return newest;
}

module.exports = { sweepStaleTempArtifacts };
