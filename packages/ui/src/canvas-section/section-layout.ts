/**
 * The lengths of a section on the canvas: its padding, the gaps between its
 * frames and the size of a reading frame. The section applies them as inline
 * styles and the canvas computes Fit from the same values, so the drawing
 * and the arithmetic cannot drift apart.
 */

import {
  FIT_MARGIN,
  type CanvasExtent,
  type CanvasTrack,
} from "../canvas-stage/canvas-view.js";

/**
 * What a section holds: a screen's frames, a variant set, a reading frame, or
 * a use case's step frames.
 */
export type CanvasSectionKind =
  "component" | "document" | "screen" | "use-case";

/** A frame's nominal size in CSS pixels. */
export interface CanvasSize {
  height: number;
  width: number;
}

/** A frame's cell in the section's grid, from 0, and its nominal size. */
export interface CanvasCell {
  column: number;
  /** A reading frame has no size of its own: it takes the reading size. */
  height?: number | undefined;
  /**
   * Whether the frame is out of the section: its cell stays, so its document
   * stays loaded, but it takes no room and Fit leaves it out.
   */
  hidden?: boolean | undefined;
  row: number;
  width?: number | undefined;
}

/**
 * The section's padding: the head stands in the top padding, and each
 * frame's label in the padding or the gap above the frame.
 */
const SECTION_PADDING = {
  bottom: 22,
  left: 22,
  right: 22,
  top: 64,
} as const;

/** A section's padding on each side, in CSS pixels. */
export type CanvasPadding = Readonly<
  Record<"bottom" | "left" | "right" | "top", number>
>;

/**
 * The padding of each kind of section. A use case's section leaves more room
 * at its top, for each step's description between its label and its frame.
 */
export function sectionPadding(kind: CanvasSectionKind): CanvasPadding {
  return kind === "use-case"
    ? { ...SECTION_PADDING, top: 92 }
    : SECTION_PADDING;
}

/**
 * The top padding of a section whose columns stand in groups: each group's
 * head stands between the section's head and the labels of its frames.
 */
const GROUPS_TOP = 116;

/** The gaps between the columns and the rows of each kind of section. */
const SECTION_GAPS: Readonly<
  Record<CanvasSectionKind, { column: number; row: number }>
> = {
  component: { column: 40, row: 64 },
  document: { column: 0, row: 0 },
  screen: { column: 44, row: 48 },
  "use-case": { column: 44, row: 48 },
};

/**
 * The padding of a section in the compact layout, which draws no box and no
 * head: only the room of the frames' labels above them.
 */
const COMPACT_PADDING = {
  bottom: 0,
  left: 0,
  right: 0,
  top: 22,
} as const;

/**
 * The compact padding of each kind of section. A use case's step frame
 * keeps the room of its taller label and of its description above it.
 */
function compactPadding(kind: CanvasSectionKind): CanvasPadding {
  return kind === "use-case"
    ? { ...COMPACT_PADDING, top: 52 }
    : COMPACT_PADDING;
}

/** The gaps of a section in the compact layout, such as a whole variant set. */
const COMPACT_GAPS: Readonly<
  Record<CanvasSectionKind, { column: number; row: number }>
> = {
  component: { column: 16, row: 34 },
  document: { column: 0, row: 0 },
  screen: { column: 16, row: 34 },
  "use-case": { column: 16, row: 34 },
};

/**
 * The gap between the columns of a section that holds Before and Current
 * pairs, which has twice the columns: narrow, so the frames stay readable.
 */
const PAIRS_COLUMN_GAP = 14;

/**
 * The gap between the columns of one group, which stand closer together than
 * the groups, so each group reads as one block.
 */
const GROUP_COLUMN_GAP = 16;

/**
 * The padding and the gaps of a section, in its layout's form, with the
 * narrow column gap while it holds `pairs`. While its columns stand in
 * groups, the column gap is the one inside a group, `group` is the length
 * that a group's start adds to it, and the top padding holds the groups'
 * heads.
 */
export function sectionSpacing(
  kind: CanvasSectionKind,
  compact: boolean,
  pairs = false,
  grouped = false,
): {
  gaps: { column: number; group: number; row: number };
  padding: CanvasPadding;
} {
  const gaps = (compact ? COMPACT_GAPS : SECTION_GAPS)[kind];
  const padding = compact ? compactPadding(kind) : sectionPadding(kind);
  if (grouped)
    return {
      gaps: {
        column: GROUP_COLUMN_GAP,
        group: gaps.column - GROUP_COLUMN_GAP,
        row: gaps.row,
      },
      padding: { ...padding, top: GROUPS_TOP },
    };
  return {
    gaps: {
      column: pairs ? PAIRS_COLUMN_GAP : gaps.column,
      group: 0,
      row: gaps.row,
    },
    padding,
  };
}

/** The widest reading frame, a comfortable measure for a document. */
export const READING_MAX_WIDTH = 760;

/** The smallest reading frame, so a tiny stage still shows some document. */
export const READING_MIN = { height: 160, width: 240 } as const;

/**
 * The nominal size of a reading frame on a stage: the stage's room less
 * Fit's margins and the section's padding, up to the widest reading frame,
 * so a fitted reading frame shows its document at 100%. In the compact
 * layout the frame takes the canvas's width. A fixed document takes its size
 * from `fixed-layout.ts` instead.
 */
export function readingSize(stage: CanvasSize, compact = false): CanvasSize {
  const { padding } = sectionSpacing("document", compact);
  const width = stage.width - 2 * FIT_MARGIN - padding.left - padding.right;
  const height = stage.height - 2 * FIT_MARGIN - padding.top - padding.bottom;
  return {
    height: Math.max(READING_MIN.height, Math.floor(height)),
    width: Math.min(
      READING_MAX_WIDTH,
      Math.max(READING_MIN.width, Math.floor(width)),
    ),
  };
}

/** The largest value at each index, from 0 to the largest index. */
function trackSizes(
  cells: readonly { index: number; size: number }[],
): number[] {
  const sizes: number[] = [];
  for (const { index, size } of cells)
    sizes[index] = Math.max(sizes[index] ?? 0, size);
  return Array.from(sizes, (size) => size ?? 0);
}

/**
 * One axis: the padding, the frames' lengths and the gap before each of them
 * but the first.
 */
function axis(
  start: number,
  sizes: readonly number[],
  gap: (index: number) => number,
  end: number,
): CanvasTrack[] {
  const tracks: CanvasTrack[] = [{ fixed: start }];
  sizes.forEach((size, index) => {
    if (index > 0) tracks.push({ fixed: gap(index) });
    tracks.push({ scaled: size });
  });
  tracks.push({ fixed: end });
  return tracks;
}

/**
 * A section's tracks: each column as wide as its widest shown frame and each
 * row as tall as its tallest, as the section's grid lays them out, with the
 * padding and the gaps that keep their size at every zoom. A fixed document
 * gives the padding that its layout draws. `groups` holds the first column of
 * each group of a section whose columns stand in groups.
 */
export function sectionExtent(
  kind: CanvasSectionKind,
  cells: readonly CanvasCell[],
  reading: CanvasSize,
  compact = false,
  pairs = false,
  drawn?: CanvasPadding,
  groups?: readonly number[],
): CanvasExtent {
  const sized = cells
    .filter((cell) => !cell.hidden)
    .map((cell) => ({
      column: cell.column,
      height: kind === "document" ? reading.height : (cell.height ?? 0),
      row: cell.row,
      width: kind === "document" ? reading.width : (cell.width ?? 0),
    }));
  const spacing = sectionSpacing(kind, compact, pairs, groups !== undefined);
  const { gaps } = spacing;
  const padding = drawn ?? spacing.padding;
  return {
    columns: axis(
      padding.left,
      trackSizes(
        sized.map(({ column, width }) => ({ index: column, size: width })),
      ),
      (column) => gaps.column + (groups?.includes(column) ? gaps.group : 0),
      padding.right,
    ),
    rows: axis(
      padding.top,
      trackSizes(
        sized.map(({ height, row }) => ({ index: row, size: height })),
      ),
      () => gaps.row,
      padding.bottom,
    ),
  };
}
