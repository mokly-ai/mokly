/**
 * The cells of the compare on the canvas: Side by side gives each compared
 * frame a Before and a Current column in the place of its live frame, and a
 * compared frame whose row could not be loaded draws the failure in its
 * place, whose Try again requests that row again.
 */

import assert from "node:assert/strict";
import { test } from "node:test";

import { GlobalRegistrator } from "@happy-dom/global-registrator";
import { act, render } from "@testing-library/react";

import type { StageFrame } from "../src/shell/canvas_stage_geometry.js";
import {
  comparisonSectionFrames,
  type ComparedFrameState,
} from "../src/shell/comparison_cells.js";
import { createComparisonScrollSync } from "../src/shell/comparison_scroll_sync.js";
import type { ComparedFrame } from "../src/shell/comparison_selection.js";
import { entryWording } from "../src/shell/entry_wording.js";

import { OUTLINE } from "./comparison_lifecycle_harness.js";
import { unregisterDom } from "./dom_teardown.js";

const KEY = `${OUTLINE}:light`;

/** The Light frame of a row whose comparison request failed. */
const FAILED: ComparedFrame = {
  componentsOnly: false,
  documents: {},
  entry: OUTLINE,
  key: KEY,
  lightOnly: false,
  styleOnly: false,
  view: {
    colorScheme: "light",
    ignoredIds: [],
    state: "changed",
    viewport: "desktop",
  },
};

test("Try again on a failed row's frame requests that row again", async (t) => {
  GlobalRegistrator.register();
  t.after(unregisterDom);
  const retried: unknown[] = [];
  const cells = comparisonSectionFrames(
    {
      frames: [
        {
          cell: {
            column: 0,
            kind: "component",
            label: "Outline · Light",
            name: "Outline · Light",
            row: 0,
            scheme: "light",
            size: { height: 800, width: 1280 },
          },
          frame: FAILED,
          state: {
            message: "The comparison is unavailable.",
            status: "failed",
          },
        },
      ],
      mode: "overlay",
      onSplit: () => undefined,
      retry: (entry) => retried.push(entry),
      split: 50,
      sync: () => createComparisonScrollSync(),
      wording: entryWording("component"),
    },
    [
      {
        column: 0,
        frame: {
          screenPath: OUTLINE,
          viewport: "desktop",
          colorScheme: "light",
        },
        height: 800,
        key: KEY,
        node: null,
        row: 0,
        width: 1280,
      },
    ],
  );
  const failed = cells.find((cell) => !cell.hidden);
  const view = render(<>{failed?.node}</>);
  try {
    await act(async () =>
      view.getByRole("button", { name: "Try again" }).click(),
    );
    assert.deepEqual(retried, [OUTLINE]);
  } finally {
    view.unmount();
  }
});

/** A live frame at its place on the canvas, by its key. */
function live(
  key: string,
  column: number,
  row: number,
  hidden = false,
): StageFrame {
  return {
    column,
    frame: { screenPath: OUTLINE, viewport: "desktop", colorScheme: "light" },
    height: 800,
    hidden,
    key,
    node: null,
    row,
    width: 1280,
  };
}

/** Side by side's shown cells as `key@column,row`, with the compared states. */
function sideCells(
  states: Readonly<Record<string, ComparedFrameState>>,
  frames: readonly StageFrame[],
): string[] {
  return comparisonSectionFrames(
    {
      frames: Object.entries(states).map(([key, state]) => ({
        cell: {
          column: 0,
          kind: "component",
          label: key,
          name: key,
          row: 0,
          scheme: "light",
          size: { height: 800, width: 1280 },
        },
        frame: { ...FAILED, key },
        state,
      })),
      mode: "side",
      onSplit: () => undefined,
      retry: () => undefined,
      split: 50,
      sync: () => createComparisonScrollSync(),
      wording: entryWording("component"),
    },
    frames,
  )
    .filter((cell) => !cell.hidden)
    .map(({ column, key, row }) => `${key}@${column},${row}`);
}

const READY: ComparedFrameState = { status: "ready" };
const FAILURE: ComparedFrameState = {
  message: "The comparison is unavailable.",
  status: "failed",
};

test("Side by side places every compared frame's Before and Current next to each other in its live frame's row", () => {
  assert.deepEqual(
    sideCells({ a: READY, b: READY, c: READY, d: READY }, [
      live("a", 0, 0),
      live("b", 1, 0),
      live("c", 0, 1),
      live("d", 1, 1),
    ]),
    [
      "compare:a:before@0,0",
      "compare:a:after@1,0",
      "compare:b:before@2,0",
      "compare:b:after@3,0",
      "compare:c:before@0,1",
      "compare:c:after@1,1",
      "compare:d:before@2,1",
      "compare:d:after@3,1",
    ],
  );
});

test("in Side by side a frame without a pair stands in the Current column of its column, and a column without a pair stays one column", () => {
  assert.deepEqual(
    sideCells({ changed: READY, failed: FAILURE }, [
      live("same", 0, 0),
      live("same-dark", 1, 0),
      live("changed", 0, 1),
      live("changed-dark", 1, 1),
      live("failed", 0, 2),
      live("filtered", 1, 2, true),
    ]),
    [
      "same@1,0",
      "same-dark@2,0",
      "compare:changed:before@0,1",
      "compare:changed:after@1,1",
      "changed-dark@2,1",
      "compare:failed@1,2",
    ],
  );
});
