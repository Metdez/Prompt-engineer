const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const ROOT = path.join(__dirname, "../../..");
const { CATALOG_APP_VERSION } = require("../../../src/models/catalogAppVersion.js");
const { acceptCatalog } = require("../../../src/models/registrySchema.cjs");
const { bundledRegistryData } = require("../../../src/models/registryData.js");

const visible = (appVersion) => acceptCatalog(bundledRegistryData, bundledRegistryData, appVersion);

test("the app is versioned on its own, starting at 0.1.0", () => {
  assert.equal(require("../../../package.json").version, "0.1.0");
});

test("the catalogue compares against the upstream base version", () => {
  assert.equal(CATALOG_APP_VERSION, "1.12.7");
});

test("at the base version every bundled catalogue model stays visible", () => {
  assert.deepEqual(visible(CATALOG_APP_VERSION), visible("999.0.0"));
});

test("comparing against 0.1.0 would hide catalogue models (why the constant exists)", () => {
  assert.notDeepEqual(visible("0.1.0"), visible("999.0.0"));
});

test("main.js gives the catalogue the base version, not the app version", () => {
  const main = fs.readFileSync(path.join(ROOT, "main.js"), "utf8");
  assert.match(main, /appVersion: CATALOG_APP_VERSION,/);
  assert.match(main, /withInstalledModels\(snapshot\.data, CATALOG_APP_VERSION\)/);
});
