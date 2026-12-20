// Prompt Engine keeps its own cache folder; a real OpenWhispr install owns ~/.cache/openwhispr.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");

const root = path.resolve(__dirname, "../..");
const read = (file) => fs.readFileSync(path.join(root, file), "utf8");
const SCRIPTS = [
  "resources/nsis/installer.nsh",
  "resources/linux/after-remove.sh",
  "scripts/complete-uninstall.sh",
  "scripts/mdm/wipe-local-data-macos.sh",
  "scripts/mdm/wipe-local-data-windows.ps1",
];

test("installer and uninstall scripts clean .cache/prompt-engine and never touch .cache/openwhispr", () => {
  for (const file of SCRIPTS) {
    const text = read(file);
    assert.match(text, /\.cache[\\/]prompt-engine/, file);
    const lines = text.split("\n").filter((l) => /\.cache[\\/]openwhispr/.test(l));
    assert.ok(lines.every((l) => /^\s*[;#]/.test(l)), `${file}: ${lines.join(" | ")}`);
  }
});
