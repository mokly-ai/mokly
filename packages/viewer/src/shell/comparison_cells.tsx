/**
 * The section of the canvas while it compares. In Overlay, Difference and
 * Swipe, each compared frame takes its live frame's cell, and the live frame
 * stays mounted out of the section; a frame whose row has no comparison
 * keeps its live frame. In Side by side, each compared frame's two versions
 * stand next to each other in the place of its live frame, each in its own
 * frame, so a live column that holds a pair takes two columns.
 */

import type { CanvasFrameKind } from "@mokly/ui/canvas-frame";
import { CanvasFrame } from "@mokly/ui/canvas-frame";
import { ComparisonFailure } from "@mokly/ui/comparison-stage";

import type { FrameRef } from "../host/presence.js";

import type { CanvasFrameSize } from "./canvas_frame_size.js";
import type { StageFrame } from "./canvas_stage_geometry.js";
import type { PaneDocument } from "./comparison_frame.js";
import type { ComparisonSide } from "./comparison_scroll_owner.js";
import type { ComparisonScrollSync } from "./comparison_scroll_types.js";
import type { ComparedFrame } from "./comparison_selection.js";
import { SideComparisonFrame } from "./comparison_side.js";
import { StackedComparisonFrame } from "./comparison_stack.js";
import type { EntryWording } from "./entry_wording.js";

/** A canvas frame that compares: how its cell draws it. */
export interface ComparisonFrameCell {
  /** The frame's place in the section, from 0. */
  column: number;
  kind: Exclude<CanvasFrameKind, "document">;
  /** The frame's label as the canvas shows it, such as `welcome · Mobile · Light`. */
  label: string;
  /** The frame's own name, such as `Mobile · Light`. */
  name: string;
  /** Receives each version's measured size, for a component's frame. */
  onMeasure?:
    ((side: ComparisonSide, size: CanvasFrameSize) => void) | undefined;
  row: number;
  scheme: "dark" | "light";
  size: CanvasFrameSize;
}

/** What one compared frame shows once its row's documents are presented. */
export type ComparedFrameState =
  | { status: "ready"; after?: PaneDocument; before?: PaneDocument }
  | { status: "failed"; message: string };

/** A frame that compares, with its cell and its state. */
export interface ComparedCell {
  cell: ComparisonFrameCell;
  frame: ComparedFrame;
  state: ComparedFrameState;
}

/** What the section of a compare needs. */
export interface ComparisonSectionInput {
  /** The frames that compare, and the cell and the state of each. */
  frames: readonly ComparedCell[];
  /** The mode that the frames show: Side by side when a version is missing. */
  mode: "difference" | "overlay" | "side" | "swipe";
  /** Receives each position that Swipe's grip moves to. */
  onSplit: (position: number) => void;
  /** Try again on a row whose comparison could not be loaded, by its entry id. */
  retry: (entry: string) => void;
  split: number;
  /** The scroll controller of each compared frame, by the frame's key. */
  sync: (key: string) => ComparisonScrollSync;
  wording: Pick<EntryWording, "label">;
}

function comparisonFrameRef(frame: ComparedFrame): FrameRef {
  return {
    screenPath: frame.entry,
    viewport: frame.view.viewport,
    colorScheme: frame.view.colorScheme,
  };
}

/**
 * A compared frame whose row could not be loaded: the failure in its place,
 * whose Try again requests that row again.
 */
function failedCell(
  { cell, frame }: ComparedCell,
  message: string,
  retry: (entry: string) => void,
): StageFrame {
  return {
    column: cell.column,
    frame: comparisonFrameRef(frame),
    height: cell.size.height,
    key: `compare:${frame.key}`,
    node: (
      <CanvasFrame
        height={cell.size.height}
        kind={cell.kind}
        label={cell.label}
        place={
          <ComparisonFailure
            details={message}
            onRetry={() => retry(frame.entry)}
          />
        }
        scheme={cell.scheme}
        width={cell.size.width}
      />
    ),
    row: cell.row,
    width: cell.size.width,
  };
}

/** A compared frame's two versions next to each other, from `cell.column`. */
function sideCells(
  input: ComparisonSectionInput,
  { cell, frame }: ComparedCell,
  versions: Extract<ComparedFrameState, { status: "ready" }>,
): StageFrame[] {
  return (["before", "after"] as const).map((side, index) => ({
    column: cell.column + index,
    frame: comparisonFrameRef(frame),
    height: cell.size.height,
    key: `compare:${frame.key}:${side}`,
    node: (
      <SideComparisonFrame
        cell={cell}
        frameKey={`compare:${frame.key}`}
        document={versions[side]}
        side={side}
        sync={input.sync(`side:${frame.key}`)}
        wording={input.wording}
      />
    ),
    row: cell.row,
    width: cell.size.width,
  }));
}

/** A compared frame's stack in the cell of its live frame. */
function stackedCell(
  input: ComparisonSectionInput,
  { cell, frame }: ComparedCell,
  mode: "difference" | "overlay" | "swipe",
  versions: Extract<ComparedFrameState, { status: "ready" }>,
): StageFrame {
  const node =
    versions.before && versions.after ? (
      <StackedComparisonFrame
        after={versions.after}
        before={versions.before}
        cell={cell}
        frameKey={`compare:${frame.key}`}
        mode={mode}
        onSplit={input.onSplit}
        split={input.split}
        sync={input.sync(`stack:${frame.key}`)}
      />
    ) : null;
  return {
    column: cell.column,
    frame: comparisonFrameRef(frame),
    height: cell.size.height,
    key: `compare:${frame.key}`,
    node,
    row: cell.row,
    width: cell.size.width,
  };
}

/** The frames of one compared frame in the shown mode, or its row's failure. */
function comparedCells(
  input: ComparisonSectionInput,
  compared: ComparedCell,
): StageFrame[] {
  const { mode, retry } = input;
  const { state } = compared;
  if (state.status === "failed")
    return [failedCell(compared, state.message, retry)];
  return mode === "side"
    ? sideCells(input, compared, state)
    : [stackedCell(input, compared, mode, state)];
}

/**
 * The column of each frame in Side by side. A live column that holds a pair
 * takes two columns, Before then Current. A frame without a pair, such as a
 * row that does not compare, stands in the Current column of its live column.
 */
function sideColumns(
  compared: readonly ComparedCell[],
): (column: number, pair: boolean) => number {
  const paired = new Set(
    compared
      .filter(({ state }) => state.status === "ready")
      .map(({ cell }) => cell.column),
  );
  return (column, pair) =>
    column +
    [...paired].filter((each) => each < column).length +
    (!pair && paired.has(column) ? 1 : 0);
}

/**
 * The section's frames while the canvas compares, from its live frames. A
 * live frame stays in the list, out of the section, so its document stays
 * loaded for the return to Current. A compared frame takes the place of its
 * live frame, which the compact layout moves to the section's start.
 */
export function comparisonSectionFrames(
  input: ComparisonSectionInput,
  live: readonly StageFrame[],
): StageFrame[] {
  const places = new Map(
    live
      .filter((frame) => !frame.hidden)
      .map(({ column, key, row }) => [key, { column, row }]),
  );
  const placed = input.frames.map((compared): ComparedCell => {
    const place = places.get(compared.frame.key);
    return place
      ? { ...compared, cell: { ...compared.cell, ...place } }
      : compared;
  });
  const columnOf =
    input.mode === "side" ? sideColumns(placed) : (column: number) => column;
  const byKey = new Map(
    placed.map((each) => {
      const { cell, frame, state } = each;
      const column = columnOf(cell.column, state.status === "ready");
      return [
        frame.key,
        comparedCells(input, { ...each, cell: { ...cell, column } }),
      ];
    }),
  );
  const drawn = live.flatMap((frame) => {
    if (frame.hidden) return [frame];
    const cells = byKey.get(frame.key);
    if (!cells) return [{ ...frame, column: columnOf(frame.column, false) }];
    byKey.delete(frame.key);
    return [{ ...frame, hidden: true }, ...cells];
  });
  // A compared frame without a live frame, such as a removed entry's.
  return [...drawn, ...[...byKey.values()].flat()];
}
