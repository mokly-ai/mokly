import assert from "node:assert/strict";
import { test } from "node:test";

import { sheetPanDistance } from "../src/shell/canvas_sheet_pan.js";

// At 390 x 844 the entry bar ends at y 100, and the compact sheet starts at
// y 334.5, so the marks may end at y 326.5 and the strip holds 226.5px.
const PHONE = { barBottom: 100, sheetTop: 334.5 };

test("marks that fit and end under the sheet move up the least distance, to 8px above it", () => {
  assert.equal(
    sheetPanDistance({
      ...PHONE,
      marks: { anchor: 385.5, top: 385.5, bottom: 488.5 },
    }),
    -162,
  );
});

test("the canvas moves whole pixels: up past the least distance, and down to at most a pixel below the bar", () => {
  assert.equal(
    sheetPanDistance({
      ...PHONE,
      marks: { anchor: 385.75, top: 385.75, bottom: 488.75 },
    }),
    -163,
  );
  assert.equal(
    sheetPanDistance({
      ...PHONE,
      marks: { anchor: 60.25, top: 60.25, bottom: 180.25 },
    }),
    40,
  );
  assert.equal(
    sheetPanDistance({
      ...PHONE,
      marks: { anchor: 237.75, top: 230, bottom: 550 },
    }),
    -137,
  );
});

test("marks that already stand between the bar and 8px above the sheet keep the canvas still", () => {
  assert.equal(
    sheetPanDistance({
      ...PHONE,
      marks: { anchor: 112, top: 112, bottom: 326.5 },
    }),
    0,
  );
});

test("marks that fit and stand under the entry bar move down until their top meets the bar", () => {
  assert.equal(
    sheetPanDistance({
      ...PHONE,
      marks: { anchor: 64, top: 60, bottom: 180 },
    }),
    40,
  );
});

test("marks that fill the strip exactly fit, and move the least distance, not to their own top", () => {
  assert.equal(
    sheetPanDistance({
      ...PHONE,
      marks: { anchor: 120, top: 110, bottom: 336.5 },
    }),
    -10,
  );
});

test("marks taller than the strip move until their own top meets the bar, whatever a higher label does", () => {
  assert.equal(
    sheetPanDistance({
      ...PHONE,
      marks: { anchor: 237.5, top: 230, bottom: 550 },
    }),
    -137,
  );
  assert.equal(
    sheetPanDistance({
      ...PHONE,
      marks: { anchor: 80, top: 80, bottom: 400 },
    }),
    20,
  );
});

test("marks that the fit tolerance lets fit, or keeps clear of the bar and the gap, move as the rule says", () => {
  // 0.04px taller than the strip: they fit, and take the least pan.
  assert.equal(
    sheetPanDistance({
      ...PHONE,
      marks: { anchor: 386, top: 386, bottom: 612.54 },
    }),
    -287,
  );
  // A top 0.04px above the bar stands at the bar.
  assert.equal(
    sheetPanDistance({
      ...PHONE,
      marks: { anchor: 99.96, top: 99.96, bottom: 200 },
    }),
    0,
  );
  // A bottom 0.04px into the gap stands 8px above the sheet.
  assert.equal(
    sheetPanDistance({
      ...PHONE,
      marks: { anchor: 200, top: 200, bottom: 326.54 },
    }),
    0,
  );
});
