const test = require("node:test");
const assert = require("node:assert/strict");

const {
  PE_OVERLAY_ROOM,
  WINDOW_SIZES,
  WindowPositionUtil,
  fitAssistantContentWindowToWorkArea,
  fitAssistantWindowToWorkArea,
} = require("../../src/helpers/windowConfig");

test("assistant windows retain their requested ratio size when space allows", () => {
  assert.deepEqual(
    fitAssistantWindowToWorkArea({ width: 466, height: 562 }, { width: 1440, height: 900 }),
    { width: 466, height: 562 }
  );
});

test("assistant windows cap their visible panel at 600px wide", () => {
  assert.deepEqual(
    fitAssistantWindowToWorkArea({ width: 900, height: 900 }, { width: 1600, height: 1000 }),
    { width: 624, height: 754 }
  );
});

test("assistant windows shrink proportionally to a short work area", () => {
  const size = fitAssistantWindowToWorkArea(
    { width: 624, height: 754 },
    { width: 1280, height: 700 }
  );
  assert.deepEqual(size, { width: 579, height: 700 });
});

test("content-sized panels shrink to their text while retaining the assistant width", () => {
  assert.deepEqual(fitAssistantContentWindowToWorkArea(240, { width: 1440, height: 900 }), {
    width: 466,
    height: 454, // 240 surface + 24 gutter + 190 room above it for the camera preview
  });
});

test("content-sized panels keep a usable minimum and the existing maximum height", () => {
  assert.deepEqual(fitAssistantContentWindowToWorkArea(20, { width: 1440, height: 900 }), {
    width: 466,
    height: 366, // 152 minimum surface + 24 + 190
  });
  // The window's ceiling is unchanged: the panel gives up the preview's room, the window does not grow.
  assert.deepEqual(fitAssistantContentWindowToWorkArea(900, { width: 1440, height: 900 }), {
    width: 466,
    height: 562,
  });
});

test("the camera preview always has its room above the panel, and the window stays on the display", () => {
  assert.equal(PE_OVERLAY_ROOM, 190);
  for (const workArea of [
    { width: 1440, height: 900 },
    { width: 1280, height: 600 },
    { width: 1024, height: 480 },
  ]) {
    const whole = fitAssistantWindowToWorkArea({ width: 466, height: 562 }, workArea);
    for (const surface of [20, 240, 900]) {
      const fitted = fitAssistantContentWindowToWorkArea(surface, workArea);
      assert.ok(fitted.height <= workArea.height, `fits a ${workArea.height} px display`);
      assert.ok(fitted.height <= whole.height, "never taller than the panel window was before");
      // What is left for the panel after the preview's room is at most what the panel may use (CSS max-height).
      assert.ok(fitted.height - PE_OVERLAY_ROOM >= 24 + 1, "the panel keeps a surface below the preview");
    }
  }
});

test("the pill window docked in a display corner keeps the whole preview on that display", () => {
  assert.deepEqual(WINDOW_SIZES.BASE, { width: 208, height: 264 });
  assert.equal(WINDOW_SIZES.RECORDING, WINDOW_SIZES.BASE, "no resize at a recording edge");
  for (const workArea of [
    { x: 0, y: 25, width: 1512, height: 919 }, // laptop, menu bar above
    { x: -451, y: -1440, width: 2560, height: 1440 }, // monitor above the primary display
  ]) {
    for (const dock of ["bottom-right", "bottom-left", "center"]) {
      const b = WindowPositionUtil.getMainWindowPosition({ workArea }, null, dock);
      assert.ok(b.y >= workArea.y, `${dock}: the top edge, where the preview sits, is on the display`);
      assert.ok(b.y + b.height <= workArea.y + workArea.height, `${dock}: bottom edge on the display`);
      assert.ok(b.x >= workArea.x && b.x + b.width <= workArea.x + workArea.width, `${dock}: sides on the display`);
    }
  }
});
