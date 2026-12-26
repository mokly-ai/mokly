/**
 * A workspace's canvas and its canvas selection together: the selection
 * decides a variant set's picked frame in the compact layout, and the
 * canvas's frames decide what the selection follows. A routed saved
 * variant's frame is selected from the first render. In the compact layout
 * the selection's scheme names the picked frame, so a set's selected frame
 * moves to its row's frame of that scheme. On a variant set, the row of the
 * selected frame is the row that Props edits; a routed removed variant has
 * no frame on the set, so its own row is the chosen row.
 */

import { useEffect } from "react";

import { isComponentVariant } from "../catalogue/variants.js";

import type { CanvasFramePlan } from "./canvas_frames.js";
import { useCanvasLayout } from "./canvas_layout.js";
import type { CanvasMode } from "./canvas_modes.js";
import { schemeFrame } from "./canvas_selection_frames.js";
import { framePlan } from "./canvas_stage_geometry.js";
import { useFrameChooser } from "./frame_chooser.js";
import { useShellStore } from "./store_context.js";
import {
  useCanvasSelection,
  useCanvasSelectionState,
  type WorkspacePicks,
} from "./use_canvas_selection.js";
import { pickFrame, useWorkspaceCanvas } from "./workspace_canvas.js";
import type { WorkspaceData, WorkspaceVariant } from "./workspace_data.js";

export function useWorkspacePicks({
  data,
  entry,
  mode,
  owner,
}: {
  data: WorkspaceData;
  entry: WorkspaceData["entry"];
  /** The owner of the entry's state, under `entry_owner.ts`. */
  owner: string;
  /** The tab whose rules the canvas follows, asked when a click or Escape arrives. */
  mode: () => CanvasMode;
}) {
  const store = useShellStore();
  const wide = useCanvasLayout();
  const set = entry.kind === "component";
  const savedVariant = set && isComponentVariant(entry);
  const routedScheme = wide ? "light" : store.state.selection.colorScheme;
  const [picked, dispatch] = useCanvasSelectionState(
    owner,
    savedVariant
      ? { kind: "frame", frame: `${entry.path}:${routedScheme}` }
      : undefined,
  );
  // The one frame choice of the canvas and of Inspect. It selects the frame in
  // place, and in the compact layout it also picks a set's frame: the preview
  // scheme follows the frame, and the frame of another row opens that row's
  // entry, whose route then selects the frame, so a controlled host's proposal
  // stays inert until the host commits it. A compact screen shows its picked
  // frame alone, so its choice picks nothing.
  const chooseFrame = (frame: CanvasFramePlan): void => {
    const picking = !wide && frame.kind === "component";
    if (picking && frame.variantPath && frame.variantPath !== entry.path)
      selection.selectFrameOnRoute(frame.variantPath, frame.key);
    else selection.selectFrame(frame.key);
    if (picking) pickFrame(store, frame, entry.path);
  };
  // The frame picker chooses a set's frame. On a screen or a use case it shows
  // another frame and selects none.
  const onPick = (frame: CanvasFramePlan): void => {
    if (frame.kind === "component") chooseFrame(frame);
    else pickFrame(store, frame, entry.path);
  };
  const canvas = useWorkspaceCanvas(data, picked.selected, onPick);
  useFrameChooser((wanted) => {
    const frame = framePlan(canvas.frames, wanted);
    if (!frame) return;
    store.toggleFrame(frame.scheme, true);
    if (!wide) onPick(frame);
    else if (!set) store.toggleFrame(frame.viewport, true);
  });
  const selection = useCanvasSelection({
    dispatch,
    mode,
    plans: canvas.frames,
    routed: {
      compact: !wide,
      path: entry.path,
      preview: store.state.selection.colorScheme,
      savedVariant,
      scheme: routedScheme,
    },
    set,
    state: picked,
  });
  const scheme = store.state.selection.colorScheme;
  const selectedFrame =
    picked.selected?.kind === "frame" ? picked.selected.frame : undefined;
  useEffect(() => {
    if (wide || !set) return;
    const next = schemeFrame(canvas.frames, selectedFrame, scheme);
    if (next && selectedFrame)
      dispatch({ type: "follow", from: selectedFrame, frame: next });
  }, [canvas.frames, scheme, selectedFrame, set, wide]);
  const chosen = canvas.frames.find(
    (frame) => frame.key === picked.selected?.frame,
  );
  const removed = data.variants.find(
    (row) => savedVariant && row.removed && row.value.path === entry.path,
  );
  const chosenRow: WorkspaceVariant | undefined = set
    ? chosen
      ? data.variants.find((row) => row.value.path === chosen.variantPath)
      : removed
    : undefined;
  const picks: WorkspacePicks = selection;
  return { canvas, chooseFrame, chosenRow, picks, wide };
}
