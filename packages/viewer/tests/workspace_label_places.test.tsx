import assert from "node:assert/strict";
import { test, type TestContext } from "node:test";

import type { InstanceBoundary } from "@mokly/frame";

import type { ShellFrameSession } from "../src/shell/frame_registry.js";
import {
  workspaceHighlightLabels,
  type WorkspaceLabelRules,
} from "../src/shell/workspace_inspection_labels.js";

import { registerDom } from "./canvas_frame_fixture.js";
import { workspace } from "./canvas_workspace_fixture.js";
import {
  drawnFrame,
  frameSession,
  NAVIGATION,
  pageBoundaries,
  PRIMARY,
  SECONDARY,
  TOOLBAR,
} from "./label_places_fixture.js";
import { inst, instance, ranges, readyUsage } from "./layers_fixture.js";

const DATA = workspace("components/action", true);
const NESTED = [PRIMARY, SECONDARY];
const OUTERMOST = [NAVIGATION, TOOLBAR];

/** The labels of the frames, each as its key and its place. */
function places(
  frames: readonly {
    boundaries?: readonly InstanceBoundary[];
    keys: readonly string[];
    session: ShellFrameSession;
  }[],
  rules?: WorkspaceLabelRules,
) {
  const measured = frames.map(({ boundaries, keys, session }) => ({
    boundaries: boundaries ?? pageBoundaries(),
    keys,
    session,
  }));
  return workspaceHighlightLabels(DATA, measured, rules).map(
    ({ key, left, top }) => ({ key, left, top }),
  );
}

/** A phone frame of Welcome at a place of the viewport and a scale. */
function phone(
  t: TestContext,
  place: { left: number; scale: number; top: number },
): ShellFrameSession {
  return frameSession(drawnFrame(t, place));
}

test("a label's place ends 3px above its box at the label's drawn height, and the label moves 3px below its box where a stacked neighbour covers that place at the canvas's zoom", (t) => {
  registerDom(t);
  // At 100% the Actions stand 6px apart, closer than a label's 19px, so the
  // second Action's label moves below the second Action.
  assert.deepEqual(
    places([
      { keys: NESTED, session: phone(t, { left: 100, scale: 1, top: 0 }) },
    ]),
    [
      { key: PRIMARY, left: 132, top: 158 },
      { key: SECONDARY, left: 132, top: 241 },
    ],
  );
  // At 400% they stand 24px apart, and the label keeps its 19px, so both
  // labels stand above their boxes: y 120 to 224, and y 248 to 352.
  const zoomed = [
    { keys: NESTED, session: phone(t, { left: -50, scale: 4, top: -600 }) },
  ];
  assert.deepEqual(places(zoomed), [
    { key: PRIMARY, left: 78, top: 98 },
    { key: SECONDARY, left: 78, top: 226 },
  ]);
  // A label that draws 24px high, as under a host rule with more padding,
  // stands 27px above its box. The second Action's place, y 221 to 245, then
  // covers the first Action's box, which ends at y 224, so that label moves
  // below the second Action.
  assert.deepEqual(
    places(zoomed, { size: () => ({ width: 90, height: 24 }) }),
    [
      { key: PRIMARY, left: 78, top: 93 },
      { key: SECONDARY, left: 78, top: 355 },
    ],
  );
});

test("no clamp holds a label at the top edge of the window, and a label keeps to the right of its left edge", (t) => {
  registerDom(t);
  // The Navigation's box starts 10px below the window's top, so its label
  // stands 12px above the window, beyond the edge.
  assert.deepEqual(
    places([
      { keys: OUTERMOST, session: phone(t, { left: -40, scale: 1, top: -30 }) },
    ]),
    [
      { key: NAVIGATION, left: 0, top: -12 },
      { key: TOOLBAR, left: 0, top: 68 },
    ],
  );
});

const [CARD, BADGE] = ["5", "6"].map((digit) => digit.repeat(64)) as [
  string,
  string,
];

/**
 * A Card whose box covers the place above the Badge's second copy. The
 * Badge's first copy shows no box, its second copy two boxes, and its third
 * copy one box further down.
 */
const COPIES = readyUsage({
  instances: [
    instance(CARD, "components/card", "card"),
    instance(BADGE, "components/action", "badge"),
  ],
  ranges: ranges([inst(CARD)], [inst(BADGE)], [inst(BADGE)], [inst(BADGE)]),
});
const COPY_BOXES: InstanceBoundary[] = [
  {
    key: CARD,
    ranges: [{ id: "r-0", boxes: [{ x: 20, y: 270, width: 200, height: 26 }] }],
  },
  {
    key: BADGE,
    ranges: [
      { id: "r-1", boxes: [] },
      {
        id: "r-2",
        boxes: [
          { x: 40, y: 300, width: 60, height: 20 },
          { x: 40, y: 324, width: 80, height: 20 },
        ],
      },
      { id: "r-3", boxes: [{ x: 40, y: 500, width: 60, height: 20 }] },
    ],
  },
];

test("the label of a key whose first copy shows no box takes its place above and below from the boxes of the copy that places it", (t) => {
  registerDom(t);
  const session = frameSession(
    drawnFrame(t, { left: 100, scale: 1, top: 0 }),
    COPIES,
  );
  const labels = workspaceHighlightLabels(DATA, [
    { boundaries: COPY_BOXES, keys: [CARD, BADGE], session },
  ]);
  // The Badge's label moves 3px below the two boxes of its second copy, not
  // below its third copy.
  assert.deepEqual(
    labels.map(({ copy, key, left, top }) => ({ copy, key, left, top })),
    [
      { copy: "r-0", key: CARD, left: 120, top: 248 },
      { copy: "r-2", key: BADGE, left: 140, top: 347 },
    ],
  );
});

test("in Inspect the label of the selected copy gives way to its name tag above its box and below it, on the selection's frame only", (t) => {
  registerDom(t);
  const session = phone(t, { left: 100, scale: 1, top: 0 });
  const other = frameSession(
    drawnFrame(t, { left: 600, scale: 1, top: 0 }),
    undefined,
    2,
  );
  const frames = [
    { keys: NESTED, session },
    { keys: NESTED, session: other },
  ];
  const otherLabels = [
    { key: PRIMARY, left: 632, top: 158 },
    { key: SECONDARY, left: 632, top: 241 },
  ];
  // The first Action's label stood above its box.
  assert.deepEqual(
    places(frames, { selected: { copy: "r-2", key: PRIMARY, session } }),
    [{ key: SECONDARY, left: 132, top: 241 }, ...otherLabels],
  );
  // The second Action's label had moved below its box.
  assert.deepEqual(
    places(frames, { selected: { copy: "r-3", key: SECONDARY, session } }),
    [{ key: PRIMARY, left: 132, top: 158 }, ...otherLabels],
  );
});

test("the label of an instance with copies gives way only when the reader selected the copy that it marks", (t) => {
  registerDom(t);
  const session = frameSession(
    drawnFrame(t, { left: 100, scale: 1, top: 0 }),
    COPIES,
  );
  const frames = [{ boundaries: COPY_BOXES, keys: [CARD, BADGE], session }];
  const card = { key: CARD, left: 120, top: 248 };
  assert.deepEqual(
    places(frames, { selected: { copy: "r-3", key: BADGE, session } }),
    [card, { key: BADGE, left: 140, top: 347 }],
  );
  assert.deepEqual(
    places(frames, { selected: { copy: "r-2", key: BADGE, session } }),
    [card],
  );
});

test("a label draws no chip where the name tag of a selection covers it at its own place, above its box or below it", (t) => {
  registerDom(t);
  const frames = [
    { keys: NESTED, session: phone(t, { left: 100, scale: 1, top: 0 }) },
  ];
  const size = () => ({ width: 90, height: 19 });
  // The name tag of an element selected at the first Action's top-left
  // corner covers that Action's label, which stands at y 158 to 177.
  assert.deepEqual(
    places(frames, {
      nameTag: { left: 131, top: 154, right: 214, bottom: 174 },
      size,
    }),
    [{ key: SECONDARY, left: 132, top: 241 }],
  );
  // A name tag that only touches the label leaves it.
  assert.deepEqual(
    places(frames, {
      nameTag: { left: 131, top: 138, right: 214, bottom: 158 },
      size,
    }),
    [
      { key: PRIMARY, left: 132, top: 158 },
      { key: SECONDARY, left: 132, top: 241 },
    ],
  );
  // The moved label of the second Action stands at y 241 to 260.
  assert.deepEqual(
    places(frames, {
      nameTag: { left: 200, top: 236, right: 280, bottom: 256 },
      size,
    }),
    [{ key: PRIMARY, left: 132, top: 158 }],
  );
  // A label that draws 24px high stands at y 153 to 177 above the first
  // Action, and at y 241 to 265 below the second, where a name tag at y 262
  // to 282 covers only the part below a 19px label.
  assert.deepEqual(
    places(frames, {
      nameTag: { left: 200, top: 262, right: 280, bottom: 282 },
      size: () => ({ width: 90, height: 24 }),
    }),
    [{ key: PRIMARY, left: 132, top: 153 }],
  );
});
