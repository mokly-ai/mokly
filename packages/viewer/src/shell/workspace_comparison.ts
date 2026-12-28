/**
 * The compare of a screen's or a component's workspace on its canvas: the
 * frames that compare, the outcome line of each compared frame for the
 * comparison details, and the comparison controller.
 */

import { useMemo } from "react";

import type { ChangeStatusValue } from "@mokly/ui/change-status";

import type { HeldDetails } from "../catalogue/held_details.js";

import type { CanvasFramePlan } from "./canvas_frames.js";
import type { StandaloneComparisonHead } from "./comparison_canvas.js";
import { useComparisonEnvironment } from "./comparison_context.js";
import { rowUsingChanged } from "./comparison_eligible_frames.js";
import { comparedFrameOutcome } from "./comparison_outcome.js";
import {
  comparedRows,
  comparisonFramePlans,
  removedComparisonPlans,
  type ComparisonFramePlan,
} from "./comparison_rows.js";
import { comparedFrames, type ComparedFrame } from "./comparison_selection.js";
import { framesChoice } from "./frames_filter.js";
import { useShellStore } from "./store_context.js";
import type { ComparisonController } from "./use_comparison.js";
import type { WorkspaceData, WorkspaceVariant } from "./workspace_data.js";

/** What the canvas and the Changes section read of a workspace's compare. */
export interface WorkspaceComparison {
  /** The props of `ComparisonCanvas`, less its children. */
  canvas: {
    comparison: ComparisonController;
    entryId: string;
    entryKind: WorkspaceData["entry"]["kind"];
    frames: readonly ComparedFrame[];
    plans: ReadonlyMap<string, ComparisonFramePlan>;
    standalone?: StandaloneComparisonHead;
  };
  controller: ComparisonController;
  /** The outcome line of each compared frame, once the comparison is loaded. */
  outcomes: readonly string[];
}

export function useWorkspaceComparison({
  comparison,
  data,
  details,
  frames,
  head,
  status,
  variant,
}: {
  comparison: ComparisonController;
  data: WorkspaceData;
  /** The catalogue's held details, by `detailKey`. */
  details: HeldDetails;
  /** The workspace's frames on the canvas, from which the shown ones compare. */
  frames: readonly CanvasFramePlan[];
  head: { path: string; title: string };
  status: ChangeStatusValue | undefined;
  variant: WorkspaceVariant | undefined;
}): WorkspaceComparison {
  const { frames: schemes, selection } = useShellStore().state;
  const shown = useMemo(
    () => framesChoice(schemes, selection.viewport),
    [schemes, selection.viewport],
  );
  const entry = variant?.value ?? data.entry;
  const routed = entry.path;
  // A removed component or variant has no live frames: its compare draws
  // the frames of its own views alone, of the schemes that the Frames
  // filter shows.
  const removed = data.removed || variant?.removed === true;
  const plans = useMemo(
    () =>
      removed
        ? removedComparisonPlans(data.compared, entry, shown)
        : comparisonFramePlans(frames),
    [data.compared, entry, frames, removed, shown],
  );
  const byKey = useMemo(
    () => new Map(plans.map((plan) => [plan.key, plan])),
    [plans],
  );
  const rows = useMemo(
    () =>
      comparedRows(data, routed, (row) => rowUsingChanged(data, details, row)),
    [data, details, routed],
  );
  const generations = comparison.generations;
  const environment = useComparisonEnvironment();
  const pinnedBaseUrl =
    environment?.delivery().kind === "pinned" ? environment.baseUrl : undefined;
  const compared = useMemo(
    () =>
      generations
        ? comparedFrames(plans, generations, rows, pinnedBaseUrl)
        : [],
    [generations, pinnedBaseUrl, plans, rows],
  );
  const component = data.entry.kind === "component";
  return {
    canvas: {
      comparison,
      entryId: routed,
      entryKind: data.entry.kind,
      frames: compared,
      plans: byKey,
      ...(removed
        ? {
            standalone: {
              kind: "component",
              path: head.path,
              status,
              title: head.title,
            },
          }
        : {}),
    },
    controller: comparison,
    outcomes: comparison.presentation
      ? compared.map((frame) =>
          comparedFrameOutcome(
            frame,
            byKey.get(frame.key)?.name ?? frame.key,
            component,
          ),
        )
      : [],
  };
}
