import assert from "node:assert/strict";
import { test } from "node:test";

import {
  readingSize,
  sectionExtent,
} from "../src/canvas-section/canvas-section.js";
import { fixedLayout, fixedView } from "../src/canvas-section/fixed-layout.js";
import { zoomToBox } from "../src/canvas-stage/canvas-view-box.js";
import {
  fitView,
  panView,
  stepZoom,
  wheelZoom,
  zoomAbout,
  type CanvasView,
} from "../src/canvas-stage/canvas-view.js";

/** A screen's four frames: Desktop beside Mobile, Light above Dark. */
const SCREEN = sectionExtent(
  "screen",
  [
    { column: 0, row: 0, width: 1280, height: 800 },
    { column: 1, row: 0, width: 390, height: 844 },
    { column: 0, row: 1, width: 1280, height: 800 },
    { column: 1, row: 1, width: 390, height: 844 },
  ],
  { width: 0, height: 0 },
);

/** The stage between floating panels at 1440 × 900: 860 × 804 at x 260. */
const STAGE = { left: 260, top: 0, width: 860, height: 804 };

function near(actual: number, expected: number, label: string): void {
  assert.ok(
    Math.abs(actual - expected) < 1e-6,
    `${label}: ${actual} is not ${expected}`,
  );
}

test("Fit takes the largest zoom at which the frames, the padding and the gaps fit, and centres the section", () => {
  const view = fitView(SCREEN, STAGE);
  // Rows: 64 + 844z + 48 + 844z + 22 fit 804 less two 16px margins.
  near(view.zoom, 638 / 1688, "zoom");
  // The section is 88 + 1670z wide and 134 + 1688z tall.
  near(view.x, 260 + (860 - (88 + (1670 * 638) / 1688)) / 2, "x");
  near(view.y, 16, "y");
  assert.equal(view.placedBy, "fit");
});

test("Fit stops at 100%, and a reading frame fills the stage's height up to a 760px width", () => {
  const stage = { left: 0, top: 0, width: 1200, height: 800 };
  const reading = readingSize(stage);
  assert.deepEqual(reading, { width: 760, height: 682 });
  const view = fitView(
    sectionExtent("document", [{ column: 0, row: 0 }], reading),
    stage,
  );
  assert.deepEqual(view, { placedBy: "fit", x: 198, y: 16, zoom: 1 });
  const small = fitView(
    sectionExtent(
      "component",
      [{ column: 0, row: 0, width: 200, height: 100 }],
      reading,
    ),
    stage,
  );
  assert.equal(small.zoom, 1);
});

test("the compact layout fits one frame with only its label's room, at the stage's top", () => {
  // A phone's stage: 390 wide, 668 tall below the entry bar and above the dock.
  const stage = { left: 0, top: 52, width: 390, height: 668 };
  const mobile = sectionExtent(
    "screen",
    [{ column: 0, row: 0, width: 390, height: 844 }],
    { width: 0, height: 0 },
    true,
  );
  const view = fitView(mobile, stage, "start");
  // Rows: 22 + 844z fit 668 less two 16px margins.
  near(view.zoom, 614 / 844, "zoom");
  near(view.x, (390 - (390 * 614) / 844) / 2, "x");
  near(view.y, 52 + 16, "y");
  // A frame that needs less room keeps 100% and still stands at the top.
  const small = fitView(
    sectionExtent(
      "component",
      [{ column: 0, row: 0, width: 148, height: 86 }],
      { width: 0, height: 0 },
      true,
    ),
    stage,
    "start",
  );
  assert.deepEqual(small, { placedBy: "fit", x: 121, y: 68, zoom: 1 });
  // A compact reading frame takes the stage's width less Fit's margins.
  assert.deepEqual(readingSize(stage, true), { width: 358, height: 614 });
});

test("a section of pairs keeps a narrow gap between its columns in each layout, and its row gap", () => {
  const cells = [0, 1].flatMap((row) =>
    [0, 1].map((column) => ({ column, row, width: 390, height: 844 })),
  );
  const size = { width: 0, height: 0 };
  for (const [compact, row] of [
    [false, 48],
    [true, 34],
  ] as const) {
    const { columns, rows } = sectionExtent(
      "screen",
      cells,
      size,
      compact,
      true,
    );
    assert.deepEqual([columns[2], rows[2]], [{ fixed: 14 }, { fixed: row }]);
  }
});

test("a fixed reading frame wraps its text at 100% on a stage too narrow for a free one", () => {
  const stage = { left: 0, top: 0, width: 194, height: 180 };
  const cells = [{ column: 0, row: 0 }];
  const free = sectionExtent("document", cells, readingSize(stage));
  assert.ok(fitView(free, stage).zoom < 0.6);
  const layout = fixedLayout(stage);
  assert.deepEqual(layout.reading, { width: 194, height: 100 });
  assert.equal(fixedView(layout, stage, "centre").zoom, 1);
});

test("Fit keeps 8% on a stage too small for the section and shows its top left", () => {
  const view = fitView(SCREEN, { left: 10, top: 20, width: 200, height: 200 });
  assert.deepEqual(view, { placedBy: "fit", x: 26, y: 36, zoom: 0.08 });
});

test("a hidden frame takes no room in the section, so Fit leaves it out", () => {
  assert.deepEqual(
    sectionExtent(
      "screen",
      [
        { column: 0, row: 0, width: 1280, height: 800, hidden: true },
        { column: 0, row: 0, width: 390, height: 844 },
      ],
      { width: 0, height: 0 },
    ),
    {
      columns: [{ fixed: 22 }, { scaled: 390 }, { fixed: 22 }],
      rows: [{ fixed: 64 }, { scaled: 844 }, { fixed: 22 }],
    },
  );
});

test("a use case's section keeps its step frames in one row, with room above it for the steps' descriptions", () => {
  assert.deepEqual(
    sectionExtent(
      "use-case",
      [
        { column: 0, row: 0, width: 1280, height: 800 },
        { column: 1, row: 0, width: 1280, height: 800 },
      ],
      { width: 0, height: 0 },
    ),
    {
      columns: [
        { fixed: 22 },
        { scaled: 1280 },
        { fixed: 44 },
        { scaled: 1280 },
        { fixed: 22 },
      ],
      rows: [{ fixed: 92 }, { scaled: 800 }, { fixed: 22 }],
    },
  );
});

test("a use case's steps stand apart as blocks, whose columns stand closer together, with room above for each step's head", () => {
  const cells = [0, 1].flatMap((step) => [
    { column: step * 2, row: 0, width: 1280, height: 800 },
    { column: step * 2 + 1, row: 0, width: 390, height: 844 },
  ]);
  assert.deepEqual(
    sectionExtent(
      "use-case",
      cells,
      { width: 0, height: 0 },
      false,
      false,
      undefined,
      [0, 2],
    ),
    {
      columns: [
        { fixed: 22 },
        { scaled: 1280 },
        { fixed: 16 },
        { scaled: 390 },
        { fixed: 44 },
        { scaled: 1280 },
        { fixed: 16 },
        { scaled: 390 },
        { fixed: 22 },
      ],
      rows: [{ fixed: 116 }, { scaled: 844 }, { fixed: 22 }],
    },
  );
});

test("Zoom in and Zoom out step by 1.25 and 0.8 between 8% and 400%", () => {
  const view: CanvasView = { placedBy: "fit", x: 0, y: 0, zoom: 0.5 };
  const larger = stepZoom(view, SCREEN, STAGE, "in");
  near(larger.zoom, 0.625, "in");
  assert.equal(larger.placedBy, "reader");
  near(stepZoom(view, SCREEN, STAGE, "out").zoom, 0.4, "out");
  const top = { ...view, zoom: 3.5 };
  assert.equal(stepZoom(top, SCREEN, STAGE, "in").zoom, 4);
  const bottom = { ...view, zoom: 0.09 };
  assert.equal(stepZoom(bottom, SCREEN, STAGE, "out").zoom, 0.08);
});

test("a zoom about a point keeps the section's point under it, in a frame and in the head", () => {
  const view: CanvasView = { placedBy: "reader", x: 100, y: 50, zoom: 0.5 };
  // 100px into the Mobile frame: 22 + 640 + 44 + 100 from the left edge,
  // and 30px down, in the head's padding.
  const point = { x: 906, y: 80 };
  const next = zoomAbout(view, SCREEN, 1, point);
  assert.deepEqual(next, { placedBy: "reader", x: -640, y: 50, zoom: 1 });
  // Back at 100%: 22 + 1280 + 44 + 200 puts the same point under 906.
  assert.equal(next.x + 22 + 1280 + 44 + 200, 906);
});

test("a zoom to a box fits the box to the stage less Fit's margins and centres it, above 100% and up to 400%", () => {
  const view: CanvasView = { placedBy: "fit", x: 100, y: 50, zoom: 0.5 };
  // The Light Mobile frame, drawn at 100 + 22 + 640 + 44 and 50 + 64. Its
  // 844px height limits it: (804 - 32) / 844. The stage's centre is 690, 402.
  const mobile = { left: 806, top: 114, width: 195, height: 422 };
  const fitted = zoomToBox(view, SCREEN, STAGE, mobile);
  near(fitted.zoom, 772 / 844, "frame zoom");
  near(fitted.x, 690 - 66 - (1475 * 772) / 844, "frame x");
  near(fitted.y, 402 - 64 - 386, "frame y");
  assert.equal(fitted.placedBy, "reader");
  // A 400 × 300 element 100px and 200px into the Light Desktop frame: its
  // width limits it to 828 / 400, above 100%.
  const element = { left: 172, top: 214, width: 200, height: 150 };
  const large = zoomToBox(view, SCREEN, STAGE, element);
  near(large.zoom, 2.07, "element zoom");
  near(large.x, 690 - 22 - 300 * 2.07, "element x");
  near(large.y, 402 - 64 - 350 * 2.07, "element y");
  // A 40 × 20 element stops at 400%.
  const small = { left: 172, top: 214, width: 20, height: 10 };
  assert.deepEqual(zoomToBox(view, SCREEN, STAGE, small), {
    placedBy: "reader",
    x: 690 - 22 - 120 * 4,
    y: 402 - 64 - 210 * 4,
    zoom: 4,
  });
  // An empty box keeps the view.
  const empty = { left: 172, top: 214, width: 0, height: 10 };
  assert.equal(zoomToBox(view, SCREEN, STAGE, empty), view);
});

test("the wheel zooms by e to the power of minus 0.008 for each pixel", () => {
  near(wheelZoom(1, -100), Math.exp(0.8), "in");
  near(wheelZoom(0.5, 125), 0.5 * Math.exp(-1), "out");
});

test("a host's move ends the fit as the host's, keeps the reader's view the reader's, and the reader's move takes the host's view back", () => {
  const fitted: CanvasView = { placedBy: "fit", x: 10, y: 20, zoom: 0.5 };
  const hosted = panView(fitted, 0, -60, "host");
  assert.deepEqual(hosted, {
    placedBy: "host",
    x: 10,
    y: -40,
    zoom: 0.5,
  });
  assert.deepEqual(panView(hosted, 0, 30, "host"), {
    placedBy: "host",
    x: 10,
    y: -10,
    zoom: 0.5,
  });
  assert.deepEqual(panView(hosted, 5, 0, "reader"), {
    placedBy: "reader",
    x: 15,
    y: -40,
    zoom: 0.5,
  });
  const read: CanvasView = { placedBy: "reader", x: 10, y: 20, zoom: 0.5 };
  assert.deepEqual(panView(read, 0, -60, "host"), {
    placedBy: "reader",
    x: 10,
    y: -40,
    zoom: 0.5,
  });
});
