#!/usr/bin/env node
// Puts the MediaPipe runtime and models in resources/mediapipe/ for the installer,
// so nothing is fetched at run time. Every file is checked against scripts/mediapipe-pins.json.
//   resources/mediapipe/wasm/vision_wasm_internal.{js,wasm}   copied from node_modules, original names
//   resources/mediapipe/{face_landmarker,gesture_recognizer}.task   downloaded once
const crypto = require("crypto");
const fs = require("fs");
const path = require("path");
const { downloadFile, parseArgs } = require("./lib/download-utils");

const PINS = require("./mediapipe-pins.json");
const ROOT = path.join(__dirname, "..");
const OUT = path.join(ROOT, "resources", "mediapipe");
const WASM_SRC = path.join(ROOT, "node_modules", "@mediapipe", "tasks-vision", "wasm");

function sha256(file) {
  return crypto.createHash("sha256").update(fs.readFileSync(file)).digest("hex");
}

/** Throws unless the file's sha256 matches the pin. */
function verify(file, expected) {
  const actual = sha256(file);
  if (actual !== expected) {
    throw new Error(`${path.basename(file)} sha256 ${actual} does not match pin ${expected}`);
  }
}

async function main() {
  const { isForce } = parseArgs();
  fs.mkdirSync(path.join(OUT, "wasm"), { recursive: true });

  for (const [name, hash] of Object.entries(PINS.wasm)) {
    const dest = path.join(OUT, "wasm", name);
    verify(path.join(WASM_SRC, name), hash); // installed package must be the pinned one
    fs.copyFileSync(path.join(WASM_SRC, name), dest);
    console.log(`[mediapipe] copied ${name}`);
  }

  for (const [name, { url, sha256: hash }] of Object.entries(PINS.models)) {
    const dest = path.join(OUT, name);
    if (!isForce && fs.existsSync(dest) && sha256(dest) === hash) {
      console.log(`[mediapipe] ${name} already present`);
      continue;
    }
    const tmp = `${dest}.download`;
    try {
      await downloadFile(url, tmp);
      verify(tmp, hash); // "latest" can change upstream: fail the build rather than ship an unknown model
      fs.renameSync(tmp, dest);
      console.log(`[mediapipe] downloaded ${name}`);
    } finally {
      if (fs.existsSync(tmp)) fs.unlinkSync(tmp);
    }
  }
}

if (require.main === module) {
  main().catch((error) => {
    console.error(`[mediapipe] ${error.message}`);
    process.exitCode = 1;
  });
}

module.exports = { verify, sha256 };
