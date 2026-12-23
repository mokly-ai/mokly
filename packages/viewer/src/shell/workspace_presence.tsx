/**
 * The presence of a workspace's canvas selection. The selection that the
 * canvas draws in the shown tab, under the rules of `canvas_modes.ts`,
 * reaches the stage presence, which reports it to an embedded viewer's host:
 * a selected instance with its frame and its key, a selected element with
 * its frame and its description, and a selected frame alone. Each report
 * names the frame's entry and the selected component. In Inspect, the
 * selections of other readers draw over their frames.
 */

import { useContext, useEffect } from "react";
import type { ReactNode } from "react";

import type { GeneratedComponentView } from "../components/views.js";
import type { StageNames, StageSelection } from "../host/presence.js";

import type { CanvasFrameSize } from "./canvas_frame_size.js";
import type { CanvasFramePlan } from "./canvas_frames.js";
import type { CanvasSelected } from "./canvas_selection.js";
import { stageFrameRef } from "./canvas_stage_geometry.js";
import { readyFrameUsage } from "./frame_instances.js";
import { useRemoteSelections } from "./remote_presence.js";
import { remoteSelectionOverlay } from "./remote_selections.js";
import { selectedInstanceRecord } from "./selection_details.js";
import { StagePresenceContext } from "./stage_presence.js";
import type { WorkspaceCanvasSelection } from "./use_canvas_selection.js";
import type { SelectedElementView } from "./use_selected_element.js";

/** What the other readers' selections draw over a frame of a size. */
export type RemoteSelectionsOverlay = (
  frame: CanvasFramePlan,
  size: CanvasFrameSize,
) => ReactNode;

/**
 * Report the reader's selection while the canvas draws it, and give the
 * overlay of the other readers' selections while Inspect shows and they
 * select.
 */
export function useWorkspacePresence({
  drawn,
  element,
  frames,
  inspecting,
  picks,
  plan,
  previewViews,
  titles,
}: {
  /** The reader's selection that the canvas draws in the shown tab. */
  drawn: CanvasSelected | undefined;
  /** The selected element, while the frame lists it. */
  element: SelectedElementView | undefined;
  frames: readonly CanvasFramePlan[];
  inspecting: boolean;
  picks: WorkspaceCanvasSelection;
  /** The frame of the reader's selection. */
  plan: CanvasFramePlan | undefined;
  previewViews: readonly GeneratedComponentView[];
  /** The title of each component, by its path. */
  titles: ReadonlyMap<string, string>;
}): RemoteSelectionsOverlay | undefined {
  const presence = useContext(StagePresenceContext);
  useEffect(() => {
    if (!drawn || !plan || plan.hidden) {
      presence?.reportSelection(null);
      return;
    }
    const owner = element?.details.owner;
    const held =
      drawn.kind === "instance"
        ? drawn.key
        : drawn.kind === "element" && owner?.kind === "component"
          ? owner.key
          : undefined;
    const path =
      held === undefined
        ? undefined
        : (
            readyFrameUsage(picks.sessions.get(drawn.frame))?.instances.find(
              (instance) => instance.key === held,
            ) ??
            selectedInstanceRecord(
              {
                kind: "instance",
                copy: undefined,
                frame: drawn.frame,
                key: held,
              },
              frames,
              previewViews,
            )?.instance
          )?.componentId;
    const names: StageNames = {
      screen: plan.entry.title,
      ...(path === undefined
        ? {}
        : { component: { path, title: titles.get(path) ?? path } }),
    };
    const ref = drawn.kind === "element" ? element?.ref : undefined;
    const selection: StageSelection = {
      frame: stageFrameRef(plan),
      ...(drawn.kind === "instance" ? { key: drawn.key } : {}),
      ...(ref ? { element: ref } : {}),
      names,
    };
    presence?.reportSelection(selection);
  }, [drawn, element, frames, picks, plan, presence, previewViews, titles]);
  useEffect(() => () => presence?.reportSelection(null), [presence]);
  const selections = useRemoteSelections();
  if (!inspecting || selections.length === 0) return undefined;
  return (frame, size) =>
    remoteSelectionOverlay({
      nameOf: (key) => {
        const found = selectedInstanceRecord(
          { kind: "instance", copy: undefined, frame: frame.key, key },
          frames,
          previewViews,
        );
        return found
          ? (titles.get(found.instance.componentId) ??
              found.instance.componentId)
          : undefined;
      },
      plan: frame,
      selections,
      session: picks.sessions.get(frame.key),
      size,
    });
}
