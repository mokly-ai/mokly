/**
 * What a workspace reads for an element selection and for its hover
 * outline: the titles of the catalogue's components, the selected element
 * with its name and its Selection details, the canvas's hover outline in the
 * canvas mode of the shown tab, and the press of the chip that names a
 * selected element's holding component. That press selects the copy of the
 * component that holds the element, shows it in Selection, and, on a phone,
 * pans it above the open panel sheet, as each control of the sheet that
 * names a selection does.
 */

import { useMemo } from "react";

import type { PanelTab } from "@mokly/ui/panel-tabs";

import type { CanvasFramePlan } from "./canvas_frames.js";
import type { CanvasHoverOutline } from "./canvas_hover_reader.js";
import { workspaceCanvasMode } from "./canvas_modes.js";
import type { CanvasSelected } from "./canvas_selection.js";
import type {
  ShellFrameRegistry,
  ShellFrameSession,
} from "./frame_registry.js";
import { useCanvasHover } from "./use_canvas_hover.js";
import type { WorkspaceCanvasSelection } from "./use_canvas_selection.js";
import {
  useSelectedElement,
  type SelectedElementView,
} from "./use_selected_element.js";
import type { SheetPan } from "./use_sheet_pan.js";
import type { WorkspaceData } from "./workspace_data.js";

export function useWorkspaceElement({
  data,
  picks,
  plan,
  registry,
  session,
  sourceOf,
  tab,
  wide,
}: {
  data: WorkspaceData;
  picks: WorkspaceCanvasSelection;
  /** The frame that holds the selection. */
  plan: CanvasFramePlan | undefined;
  registry: ShellFrameRegistry | undefined;
  /** The mounted session of the selection's frame. */
  session: ShellFrameSession | undefined;
  /** The source file of an entry, by its path. */
  sourceOf(path: string): string | undefined;
  tab: PanelTab;
  wide: boolean;
}): {
  element: SelectedElementView | undefined;
  hover: CanvasHoverOutline | undefined;
  /** The title of each component, by its path. */
  titles: ReadonlyMap<string, string>;
} {
  const titles = useMemo(
    () =>
      new Map(
        data.components.map((component) => [component.path, component.title]),
      ),
    [data.components],
  );
  const selected = picks.state.selected;
  // An element outside every component belongs to the frame's own entry: a
  // set's frame shows its row.
  const element = useSelectedElement({
    entry: plan && {
      title: plan.entry.title,
      source: sourceOf(plan.entry.path),
    },
    registry,
    selected,
    session,
    titles,
  });
  const hover = useCanvasHover({
    mode: workspaceCanvasMode(tab, data.removed === true),
    selected,
    sessions: picks.sessions,
    titles,
    wide,
  });
  return { element, hover, titles };
}

/**
 * The press of the chip of a selected element's holding component, or none
 * while the element belongs to the entry, whose chip is a picture.
 */
export function holderPress(
  element: SelectedElementView | undefined,
  selected: CanvasSelected | undefined,
  picks: WorkspaceCanvasSelection,
  sheetPan: SheetPan,
): (() => void) | undefined {
  const owner = element?.details.owner;
  if (owner?.kind !== "component" || selected?.kind !== "element")
    return undefined;
  const { frame } = selected;
  return () => {
    picks.selectInstance(frame, owner.key, true, owner.copy);
    // The instance holds the element in view, so no page scroll comes first.
    sheetPan.request({
      target: { kind: "instance", frame, key: owner.key, copy: owner.copy },
    });
  };
}
