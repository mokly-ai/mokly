/**
 * The frames that a compare can draw, and the comparison facts of each row
 * that they show. A screen's and a variant set's frames are the shown frames
 * of the canvas, which the Frames filter and the compact layout choose. A
 * removed component or variant has no live frames, so its compare draws the
 * frames of its own views: each view of its desktop viewport, of the schemes
 * that the Frames filter shows, Light then Dark, as a variant set's row draws
 * them.
 */

import type { ComparedEntry } from "../review/types.js";

import type { CanvasFramePlan } from "./canvas_frames.js";
import { viewportFrameLabel } from "./canvas_frames.js";
import type { ComparedFramePlan, ComparedRow } from "./comparison_selection.js";
import { shownSchemes, type FramesChoice } from "./frames_filter.js";
import { publicComparedEntry } from "./public_compared.js";
import type { WorkspaceData } from "./workspace_data.js";

/** A frame that a compare can draw, with its place and its names. */
export interface ComparisonFramePlan extends ComparedFramePlan {
  column: number;
  kind: CanvasFramePlan["kind"];
  /** The frame's label as the canvas shows it, such as `welcome · Mobile · Light`. */
  label: string;
  /** The frame's own name, such as `Mobile · Light` or `Default · Light`. */
  name: string;
  row: number;
}

const SCHEMES = { dark: "Dark", light: "Light" } as const;

/**
 * The shown frames of the canvas as frames that a compare can draw, in their
 * order. A screen frame's own name is its viewport and scheme, which the
 * compact layout leads with the entry's slug in its label.
 */
export function comparisonFramePlans(
  frames: readonly CanvasFramePlan[],
): ComparisonFramePlan[] {
  return frames
    .filter((frame) => !frame.hidden)
    .map((frame) => ({
      column: frame.column,
      entry: { path: frame.entry.path },
      key: frame.key,
      kind: frame.kind,
      label: frame.label,
      name:
        frame.kind === "component"
          ? frame.label
          : viewportFrameLabel(frame.viewport, frame.scheme),
      row: frame.row,
      scheme: frame.scheme,
      viewport: frame.viewport,
    }));
}

/**
 * The frames of a removed component or variant, which has no live frames:
 * one for each desktop view of its comparison, of the schemes that the
 * Frames filter shows, Light then Dark, as a variant set's row draws them,
 * named by the entry's title and the view's scheme. An entry without a dark
 * view keeps its Light frame, as the filter's disabled Dark toggle does.
 */
export function removedComparisonPlans(
  compared: ComparedEntry | undefined,
  entry: { path: string; title: string },
  choice: FramesChoice,
): ComparisonFramePlan[] {
  if (!compared) return [];
  const captured = (scheme: "dark" | "light") =>
    compared.views.some(
      (view) => view.viewport === "desktop" && view.colorScheme === scheme,
    );
  const shown = shownSchemes(choice, captured("dark"));
  return shown.filter(captured).map((scheme) => ({
    column: shown.indexOf(scheme),
    entry: { path: entry.path },
    key: `${entry.path}:${scheme}`,
    kind: "component" as const,
    label: `${entry.title} · ${SCHEMES[scheme]}`,
    name: `${entry.title} · ${SCHEMES[scheme]}`,
    row: 0,
    scheme,
    viewport: "desktop" as const,
  }));
}

/**
 * Find each row's comparison facts by entry id. A sibling supplies its
 * projected views and the base path from its held detail. `usingChanged` gives
 * the axes keys of a row's views that use a changed component.
 */
export function comparedRows(
  data: Pick<WorkspaceData, "compared" | "variants">,
  routed: string,
  usingChanged: (entry: string) => ReadonlySet<string> = () => new Set(),
): (entry: string) => ComparedRow | undefined {
  return (entry) => {
    if (entry === routed)
      return data.compared
        ? { compared: data.compared, usingChanged: usingChanged(entry) }
        : undefined;
    const row = data.variants.find((variant) => variant.value.path === entry);
    const compared = row
      ? publicComparedEntry(row.value, undefined, row.basePath)
      : undefined;
    return compared
      ? { compared, usingChanged: usingChanged(entry) }
      : undefined;
  };
}
