import assert from "node:assert/strict";
import { test } from "node:test";

import {
  readingSize,
  sectionExtent,
} from "../src/canvas-section/canvas-section.js";
import { fixedLayout, fixedView } from "../src/canvas-section/fixed-layout.js";
import { fitView } from "../src/canvas-stage/canvas-view.js";

const CELLS = [{ column: 0, row: 0 }];

/** A stage of the given size that starts away from the canvas's corner. */
function stage(width: number, height: number) {
  return { left: 260, top: 40, width, height };
}

test("a fixed document stands where Fit places it while its stage has room", () => {
  for (const [width, height, compact] of [
    [860, 836, false],
    [1400, 836, false],
    [316, 278, false],
    [390, 668, true],
    [844, 214, true],
  ] as const) {
    const room = stage(width, height);
    const align = compact ? "start" : "centre";
    const layout = fixedLayout(room, compact);
    const reading = readingSize(room, compact);
    assert.deepEqual(layout.reading, reading);
    assert.deepEqual(
      fixedView(layout, room, align),
      fitView(sectionExtent("document", CELLS, reading, compact), room, align),
    );
  }
});

test("the margins and the padding of a fixed document give way before its frame", () => {
  // 38px of the 76px beside the frame stay, so the frame keeps its 240px.
  assert.deepEqual(fixedLayout(stage(278, 836)), {
    margin: { x: 8, y: 16 },
    padding: { top: 64, right: 11, bottom: 22, left: 11 },
    reading: { width: 240, height: 718 },
  });
  // The head and the label keep their room above a short frame.
  assert.deepEqual(fixedLayout(stage(860, 168)), {
    margin: { x: 16, y: 8 },
    padding: { top: 64, right: 22, bottom: 0, left: 22 },
    reading: { width: 760, height: 88 },
  });
});

test("a fixed document takes the whole of a narrow stage, at 100%", () => {
  const room = stage(72, 704);
  const layout = fixedLayout(room);
  assert.deepEqual(layout.reading, { width: 72, height: 586 });
  assert.deepEqual(fixedView(layout, room, "centre"), {
    placedBy: "fit",
    x: 260,
    y: 56,
    zoom: 1,
  });
});

test("the section of a fixed document stays inside the canvas at each stage that holds its head", () => {
  // The wide stage reaches 8px past the canvas at its top and its bottom.
  for (const [compact, reach] of [
    [false, 8],
    [true, 0],
  ] as const)
    for (let width = 1; width < 400; width += 7)
      for (let height = 65 + 2 * reach; height < 400; height += 7) {
        const room = stage(width, height);
        const layout = fixedLayout(room, compact);
        const { padding, reading } = layout;
        const { x, y } = fixedView(layout, room, "centre");
        const right = x + padding.left + reading.width + padding.right;
        const bottom = y + padding.top + reading.height + padding.bottom;
        assert.ok(x >= 260 && right <= 260 + width, `${width}px wide`);
        assert.ok(
          y >= 40 + reach && bottom <= 40 + height - reach,
          `${height}px high`,
        );
        assert.ok(reading.width >= Math.min(width, 240), `${width}px frame`);
      }
});
