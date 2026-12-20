// Mode colours and PE text roles meet WCAG AA, computed from the token files themselves.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { MODES } from "../../../src/promptengine/contracts.ts";

const root = path.join(import.meta.dirname, "../../..");
const { tokens } = JSON.parse(
  fs.readFileSync(path.join(root, "design/tokens/colors.json"), "utf8")
);
const css = fs.readFileSync(path.join(root, "src/promptengine/ui/tokens.css"), "utf8");

// WCAG 2.x relative luminance and contrast ratio.
const lin = (c: number) => ((c /= 255) <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const lum = (hex: string) => {
  const [r, g, b] = [1, 3, 5].map((i) => lin(parseInt(hex.slice(i, i + 2), 16)));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contrast = (a: string, b: string) => {
  const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
};
const AA = 4.5;

test("the contrast maths matches known WCAG values", () => {
  assert.equal(contrast("#000000", "#ffffff"), 21);
  assert.equal(contrast("#969393", "#ffffff").toFixed(2), "3.05"); // upstream light tertiary
  assert.equal(contrast("#656565", "#ffffff").toFixed(2), "5.83");
});

test("every mode has a text and a surface token for both themes", () => {
  for (const { id } of MODES) {
    const g = `mode-${id.replaceAll("_", "-")}`;
    assert.ok(tokens[`${g}/text`]?.light && tokens[`${g}/text`]?.dark, `${g}/text`);
    assert.ok(tokens[`${g}/surface`]?.light && tokens[`${g}/surface`]?.dark, `${g}/surface`);
  }
});

test("the dark solids are the locked values", () => {
  const dark = Object.fromEntries(
    MODES.map(({ id }) => [id, tokens[`mode-${id.replaceAll("_", "-")}/text`].dark])
  );
  assert.deepEqual(dark, {
    swarm: "#f0b429",
    research_first: "#5bb8f0",
    keep_going: "#e089b8",
    plan_first: "#268beb",
    grill_me: "#ee6a1c",
    review_it: "#c4c9d4",
  });
});

test("light mode text reaches 4.5:1 on white and on its own chip", () => {
  for (const { id } of MODES) {
    const g = `mode-${id.replaceAll("_", "-")}`;
    const text = tokens[`${g}/text`].light;
    assert.ok(
      contrast(text, "#ffffff") >= AA,
      `${id} ${text} on white: ${contrast(text, "#ffffff").toFixed(2)}`
    );
    const chip = tokens[`${g}/surface`].light;
    assert.ok(
      contrast(text, chip) >= AA,
      `${id} on chip ${chip}: ${contrast(text, chip).toFixed(2)}`
    );
  }
});

test("dark mode text reaches 4.5:1 on its chip and on the overlay surface", () => {
  for (const { id } of MODES) {
    const g = `mode-${id.replaceAll("_", "-")}`;
    const text = tokens[`${g}/text`].dark;
    for (const bg of [tokens[`${g}/surface`].dark, tokens["surface/secondary"].dark]) {
      assert.ok(
        contrast(text, bg) >= AA,
        `${id} ${text} on ${bg}: ${contrast(text, bg).toFixed(2)}`
      );
    }
  }
});

test("PE text roles reach 4.5:1 on every surface of their theme", () => {
  const [light, dark] = [/\.pe-root \{([^}]*)\}/, /\.pe-root\.dark \{([^}]*)\}/].map((re) =>
    [...(css.match(re)?.[1] ?? "").matchAll(/#[0-9a-f]{6}/g)].map((m) => m[0])
  );
  assert.deepEqual(light, ["#4a4a4a", "#656565"]);
  assert.deepEqual(dark, ["#a3a3a3", "#9a9a9a"]);
  const surfaces = (mode: "light" | "dark") =>
    ["surface/primary", "surface/secondary", "surface/tertiary"].map((s) => tokens[s][mode]);
  for (const c of light)
    for (const bg of surfaces("light")) assert.ok(contrast(c, bg) >= AA, `${c} on ${bg}`);
  for (const c of dark)
    for (const bg of surfaces("dark")) assert.ok(contrast(c, bg) >= AA, `${c} on ${bg}`);
});
