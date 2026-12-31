/**
 * A screen's or a component's canvas in the wide layout: the frames that
 * the workspace chose, each mounted by `canvas_live_frame.tsx`, in the
 * section that names the routed entry. A component frame takes the size
 * that its document's content needs, measured after each load; a fitted
 * canvas refits to the measured frames. The workspace's canvas selection
 * reaches each frame as what lies over it, and a click on the empty canvas,
 * the canvas's Escape, or a click on a selectable frame's name reaches the
 * workspace.
 */

import { useCallback, type ReactNode } from "react";

import type { ChangeStatusValue } from "@mokly/ui/change-status";

import type { ShellCatalogueRoutedEntry } from "../catalogue/scoped_types.js";

import {
  componentFrameSize,
  DESKTOP_FRAME_SIZE,
  MOBILE_FRAME_SIZE,
  type CanvasFrameSize,
} from "./canvas_frame_size.js";
import type { CanvasFramePlan } from "./canvas_frames.js";
import { CanvasLiveFrame } from "./canvas_live_frame.js";
import { CanvasEntryStage } from "./canvas_stage.js";
import { stageFrameRef } from "./canvas_stage_geometry.js";
import type { Catalogue } from "./catalogue.js";
import { useCanvasComparison } from "./comparison_canvas_context.js";
import { useEntryOwner, useOwnedState } from "./entry_owner.js";
import { targetHead } from "./head.js";
import { useStandbyFrames } from "./standby_context.js";

/** What the workspace gives its canvas. */
export interface WorkspaceCanvas {
  /** Names the shown frames: the screen and its viewport choice, or the set. */
  fitKey: string;
  frames: readonly CanvasFramePlan[];
  /** The status beside the entry's title, as its head band shows it. */
  status?: ChangeStatusValue | undefined;
  /** Hears of a click on the empty canvas, such as to clear the selection. */
  onEmptyClick?: (() => void) | undefined;
  /**
   * Hears each Escape of the canvas, such as to step the selection up, and
   * returns whether that Escape keeps the active frame.
   */
  onEscape?: (() => boolean) | undefined;
  /** Makes each frame's name a button that selects the frame. */
  onFrameSelect?: ((plan: CanvasFramePlan) => void) | undefined;
  /** Whether the frames run live screens: the Browse tab with no compare. */
  liveScreens?: boolean | undefined;
  /** Hears of each measured size of a component frame. */
  onFrameSize?: ((key: string, size: CanvasFrameSize) => void) | undefined;
  /** What lies over a frame of a size, such as the canvas selection. */
  overlay?:
    ((plan: CanvasFramePlan, size: CanvasFrameSize) => ReactNode) | undefined;
}

function frameSize(
  plan: CanvasFramePlan,
  measured: Readonly<Record<string, CanvasFrameSize>>,
): CanvasFrameSize {
  if (plan.kind === "desktop") return DESKTOP_FRAME_SIZE;
  if (plan.kind === "mobile") return MOBILE_FRAME_SIZE;
  return measured[plan.key] ?? componentFrameSize();
}

export function CanvasWorkspaceStage({
  canvas,
  catalogue,
  entry,
  fragment,
}: {
  canvas: WorkspaceCanvas;
  catalogue: Catalogue;
  entry: Extract<ShellCatalogueRoutedEntry, { kind: "component" | "screen" }>;
  fragment?: string | undefined;
}) {
  const head = targetHead(catalogue, { kind: "entry", entry });
  // Another entry measures its own frames, as a remount did.
  const [sizes, setSizes] = useOwnedState<
    Readonly<Record<string, CanvasFrameSize>>
  >(useEntryOwner(), {});
  const reportSize = canvas.onFrameSize;
  const onSize = useCallback(
    (key: string, size: CanvasFrameSize) => {
      reportSize?.(key, size);
      setSizes((current) => {
        const known = current[key];
        return known?.width === size.width && known.height === size.height
          ? current
          : { ...current, [key]: size };
      });
    },
    [reportSize, setSizes],
  );
  const onFrameSelect = canvas.onFrameSelect;
  // A change of the shown frames, or a compare over them, ends the standby.
  const comparison = useCanvasComparison();
  useStandbyFrames(
    `${canvas.frames
      .filter((plan) => !plan.hidden)
      .map((plan) => plan.key)
      .join(",")}|${comparison ? `compare:${comparison.covered}` : "live"}`,
  );
  return (
    <CanvasEntryStage
      fitKey={canvas.fitKey}
      frames={canvas.frames.map((plan) => {
        const size = frameSize(plan, sizes);
        return {
          column: plan.column,
          current: true,
          frame: stageFrameRef(plan),
          title: plan.entry.title,
          height: size.height,
          hidden: plan.hidden,
          key: plan.key,
          node: (
            <CanvasLiveFrame
              // The route's fragment names a place in the routed entry, so
              // only that entry's frames open there, not the set's other rows.
              fragment={plan.entry.path === entry.path ? fragment : undefined}
              hasDarkFragments={catalogue.hasDarkFragments}
              liveScreens={canvas.liveScreens}
              onSelect={
                onFrameSelect === undefined
                  ? undefined
                  : () => onFrameSelect(plan)
              }
              onSize={onSize}
              overlay={canvas.overlay?.(plan, size)}
              plan={plan}
              size={size}
            />
          ),
          row: plan.row,
          width: size.width,
        };
      })}
      kind={entry.kind}
      onEmptyClick={canvas.onEmptyClick}
      onEscape={canvas.onEscape}
      path={head.path}
      status={canvas.status}
      title={head.title}
    />
  );
}
