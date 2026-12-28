/**
 * The canvas of a screen's or a component's workspace: its frames, the name
 * that fits the canvas again, the toggles of the Frames filter, and the
 * compact layout's frame picker. The Frames filter chooses a screen's shown
 * viewports, which its viewport toggles take from the selection's viewport,
 * and its shown schemes, and a variant set's shown schemes. In the compact
 * layout the canvas shows the picked frame alone, and the picker lists the
 * frames of both viewports in the shown schemes: a screen's pick sets the
 * selection's viewport and scheme, and a variant set's pick selects its
 * frame and opens its row's entry in its scheme, as one selection change.
 * The frames carry no edit's views: the shown frames name the edit's
 * contexts, and the workspace adds their renders.
 */

import { useMemo } from "react";

import type { EntryBarPicker } from "@mokly/ui/entry-bar";

import type { ViewerSelection } from "../host/types.js";

import {
  compactFrames,
  pickedScreenFrame,
  pickerFrames,
} from "./canvas_compact.js";
import {
  hasDarkView,
  workspaceFrames,
  type CanvasFramePlan,
} from "./canvas_frames.js";
import { useCanvasLayout } from "./canvas_layout.js";
import type { CanvasSelected } from "./canvas_selection.js";
import {
  canvasShownAxes,
  framesChoice,
  type FramesChoice,
  type FramesSchemes,
} from "./frames_filter.js";
import { useShellStore, type ShellStore } from "./store_context.js";
import type { WorkspaceData } from "./workspace_data.js";

/** What the workspace's canvas shows. */
export interface WorkspaceCanvasFrames {
  /** The toggles of the Frames filter. */
  choice: FramesChoice;
  /** Names the shown frames; a new name fits the canvas again. */
  fitKey: string;
  frames: readonly CanvasFramePlan[];
  /** Whether a frame of the entry has a dark view. */
  hasDark: boolean;
  /** The compact layout's frame picker, while one frame stands for the entry. */
  picker: EntryBarPicker | undefined;
  /** The number of frames that the Frames filter shows. */
  shownCount: number;
}

/**
 * Pick a frame: a screen frame names the selection's viewport and scheme,
 * and a variant set's frame names the scheme and opens its row's entry.
 * Each pick is one selection change, so a controlled host hears one
 * proposal.
 */
export function pickFrame(
  store: ShellStore,
  frame: CanvasFramePlan,
  routedPath: string,
): void {
  if (frame.kind !== "component") {
    store.select({ colorScheme: frame.scheme, viewport: frame.viewport });
    return;
  }
  if (frame.variantPath && frame.variantPath !== routedPath)
    store.openEntry(frame.variantPath, { colorScheme: frame.scheme });
  else store.select({ colorScheme: frame.scheme });
}

/** What decides which frames of an entry the canvas shows. */
export interface CanvasFramesInput {
  /** The scheme toggles of the Frames filter. */
  frames: FramesSchemes;
  selection: Pick<ViewerSelection, "colorScheme" | "viewport">;
  /** Whether the canvas is wide, not the compact layout. */
  wide: boolean;
}

/**
 * The frames of an entry on the canvas, each shown or hidden, with the
 * toggles of the Frames filter, whether the entry has a dark view at all,
 * and the compact layout's picked frame. A variant set's pick is the
 * workspace's `selectedFrame`. The canvas and the standby both read this
 * one calculation, so a standby loads only a frame that the canvas shows.
 */
export function canvasFrames(
  data: Pick<WorkspaceData, "entry" | "variants">,
  input: CanvasFramesInput,
  selectedFrame?: string,
) {
  const choice = framesChoice(input.frames, input.selection.viewport);
  const set = data.entry.kind === "component";
  const hasDark = hasDarkView(
    set ? data.variants.map(({ value }) => value) : [data.entry],
  );
  const shown = canvasShownAxes(choice, { hasDark, set, wide: input.wide });
  const all = workspaceFrames(data, shown);
  const picked = input.wide
    ? undefined
    : set
      ? all.find((frame) => frame.key === selectedFrame && !frame.hidden)?.key
      : pickedScreenFrame(all, input.selection);
  const frames = input.wide ? all : compactFrames(all, picked);
  return { all, choice, frames, hasDark, picked, shown };
}

export function useWorkspaceCanvas(
  data: WorkspaceData,
  selected: CanvasSelected | undefined,
  onPick: (frame: CanvasFramePlan) => void,
): WorkspaceCanvasFrames {
  const store = useShellStore();
  const wide = useCanvasLayout();
  const { colorScheme, viewport } = store.state.selection;
  const schemes = store.state.frames;
  const entry = data.entry;
  // The workspace merges each new detail into its data in place, so the
  // frames follow the entry and the set's rows, whose views carry the usage.
  const { all, choice, frames, hasDark, picked, shown } = useMemo(
    () =>
      canvasFrames(
        data,
        { frames: schemes, selection: { colorScheme, viewport }, wide },
        selected?.frame,
      ),
    [
      colorScheme,
      data,
      data.entry,
      data.variants,
      schemes,
      selected?.frame,
      viewport,
      wide,
    ],
  );
  const shownKey = `${shown.viewports.join(",")}/${shown.schemes.join(",")}`;
  const shownCount = all.filter((frame) => !frame.hidden).length;
  const owner =
    entry.kind === "screen" ? entry.path : (data.component?.path ?? entry.path);
  if (wide)
    return {
      choice,
      fitKey: `${owner}:${shownKey}`,
      frames,
      hasDark,
      picker: undefined,
      shownCount,
    };
  return {
    choice,
    fitKey: `${owner}:${picked ?? "set"}`,
    frames,
    hasDark,
    picker:
      picked === undefined
        ? undefined
        : {
            frames: pickerFrames(all),
            onChange: (key) => {
              const frame = all.find((plan) => plan.key === key);
              if (frame) onPick(frame);
            },
            value: picked,
          },
    shownCount,
  };
}
