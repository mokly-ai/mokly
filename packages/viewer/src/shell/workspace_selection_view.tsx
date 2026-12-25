/**
 * What a workspace shows of its canvas selection: the selection and the
 * hover outline over their frames, the selections of other readers over
 * theirs in Inspect, a variant set's selectable frame names,
 * the empty canvas that clears it, the canvas's Escape that steps it up,
 * Inspect's Selection section with the chip that selects a selected
 * element's holding component, Inspect's Layers tree, the variant set's
 * chosen row, the Frames filter's changes, and the pill above the compact
 * layout's dock. The canvas draws, clears, and selects under the
 * rules of the shown tab or compare in `canvas_modes.ts`, and the canvas mode that the
 * views give the hover outline is the one that the workspace gives its
 * clicks and its Escape. A highlight label selects its instance and selects
 * Inspect, and in an entry without Inspect it only draws. A selection from
 * a Layers row also scrolls the frame's page to it, and the row under the
 * pointer outlines what its press selects. On a phone, a selection that a
 * control of the open panel sheet makes, such as a Layers row or the
 * holder's chip, pans above the sheet. The selection that the canvas draws
 * reaches an embedded viewer's host.
 */

import { useEffect, useMemo, useState } from "react";

import type { FramesToggleName } from "@mokly/ui/frames-filter";
import type { PanelStripTab } from "@mokly/ui/panel-tabs";
import { SelectionPill } from "@mokly/ui/selection-pill";

import type { GeneratedComponentView } from "../components/views.js";

import {
  componentFrameSize,
  DESKTOP_FRAME_SIZE,
  MOBILE_FRAME_SIZE,
  type CanvasFrameSize,
} from "./canvas_frame_size.js";
import { framesViews, type CanvasFramePlan } from "./canvas_frames.js";
import type { CanvasHoverTarget } from "./canvas_hover.js";
import {
  canvasClears,
  drawnSelection,
  frameLabelSelects,
  tabCanvasMode,
  type CanvasMode,
} from "./canvas_modes.js";
import { sessionFrame } from "./canvas_selection_frames.js";
import type { WorkspaceCanvas } from "./canvas_workspace.js";
import { useOptionalShellFrameRegistry } from "./frame_registry.js";
import type { EditedLayers } from "./layers_edited.js";
import { useShellRoot } from "./root_context.js";
import { useSelectionBoxModel } from "./selection_box_model.js";
import {
  pillDetails,
  selectedInstanceRecord,
  selectionDetails,
} from "./selection_details.js";
import { selectionOverlay } from "./selection_overlay.js";
import { useShellStore } from "./store_context.js";
import type { WorkspacePicks } from "./use_canvas_selection.js";
import { useSheetPan } from "./use_sheet_pan.js";
import type { WorkspaceData, WorkspaceVariant } from "./workspace_data.js";
import { holderPress, useWorkspaceElement } from "./workspace_element.js";
import { workspaceInspectable } from "./workspace_inspect.js";
import type { WorkspaceHighlightLabel } from "./workspace_inspection_labels.js";
import { workspaceLayersInput } from "./workspace_layers_input.js";
import { useWorkspacePresence } from "./workspace_presence.js";

/** The nominal size of a frame, by its kind and its measured size. */
function nominalSize(
  plan: CanvasFramePlan | undefined,
  measured: Readonly<Record<string, CanvasFrameSize>>,
): CanvasFrameSize {
  if (plan?.kind === "desktop") return DESKTOP_FRAME_SIZE;
  if (plan?.kind === "mobile") return MOBILE_FRAME_SIZE;
  return (plan && measured[plan.key]) ?? componentFrameSize();
}

export function useWorkspaceSelection({
  chooseFrame,
  comparing,
  data,
  edited,
  frames,
  picks,
  previewViews,
  removedRow,
  tab,
  wide,
}: {
  /** Choose a frame, by its label, its Layers row, or its variant's row. */
  chooseFrame(frame: CanvasFramePlan): void;
  /** Whether the canvas shows a compare mode, which selects nothing. */
  comparing: boolean;
  data: WorkspaceData;
  /** The frames and the components whose props the reader edited. */
  edited: EditedLayers;
  /**
   * The frames of the canvas, with the edit's renders. The hook gives them
   * back as `frames`, each marked when the canvas draws it selected.
   */
  frames: readonly CanvasFramePlan[];
  picks: WorkspacePicks;
  previewViews: readonly GeneratedComponentView[];
  /** The routed removed variant of a set, which has no frame on the canvas. */
  removedRow?: WorkspaceVariant | undefined;
  /** The right panel's shown tab, which decides what a click selects. */
  tab: PanelStripTab;
  wide: boolean;
}) {
  const store = useShellStore();
  const registry = useOptionalShellFrameRegistry();
  const [measured, setMeasured] = useState<
    Readonly<Record<string, CanvasFrameSize>>
  >({});
  // What a press of the Layers row under the pointer selects.
  const [row, setRow] = useState<CanvasHoverTarget>();
  const selected = picks.state.selected;
  const editing = edited.entry || edited.instances.size > 0;
  useEffect(() => picks.followEdits(editing), [editing]);
  // The rules of the compare or of the shown tab, where a host's tab follows
  // Inspect's.
  const shown = comparing ? "compare" : tabCanvasMode(tab, true);
  // The one canvas mode of the hover outline and of the canvas's clicks. A
  // removed entry's previous version takes no selection in any tab.
  const mode: CanvasMode = data.removed ? "compare" : shown;
  const drawn = drawnSelection(shown, selected);
  const set = data.entry.kind === "component";
  const plan = frames.find((frame) => frame.key === selected?.frame);
  const session = selected ? picks.sessions.get(selected.frame) : undefined;
  const reading = useSelectionBoxModel(registry, session, selected);
  const sourceOf = (path: string) =>
    store.catalogue.byPath.get(path)?.details.sourcePath;
  const { element, hover, titles } = useWorkspaceElement({
    data,
    mode,
    picks,
    plan,
    registry,
    row,
    session,
    sourceOf,
  });
  // A phone's canvas pans a selection that the panel sheet makes, or opens
  // over, above the sheet.
  const sheetPan = useSheetPan(drawn, reading?.box, picks.routeNamed);
  const elements = useShellRoot()?.elements;
  const record = selectedInstanceRecord(selected, frames, previewViews);
  // The selected instance's component, or the selected element's name.
  const name = record
    ? (titles.get(record.instance.componentId) ?? record.instance.componentId)
    : element?.name;
  const remote = useWorkspacePresence({
    drawn,
    element,
    frames,
    inspecting: tab === "inspect",
    picks,
    plan,
    previewViews,
    titles,
  });
  const details = selectionDetails({
    data,
    element,
    frameSize: (key) =>
      nominalSize(
        frames.find((frame) => frame.key === key),
        measured,
      ),
    plans: frames,
    reading,
    record,
    removedRow,
    selected,
    sourceOf,
  });
  // The frames that the Layers tree lists. A removed variant's page shows its
  // state in place of the set, so no frame shows there.
  const listed = useMemo(
    () => (removedRow ? [] : frames.filter((frame) => !frame.hidden)),
    [frames, removedRow],
  );
  const tree = plan ?? listed.find((frame) => frame.view !== undefined);
  const canvas: Pick<
    WorkspaceCanvas,
    "onEmptyClick" | "onEscape" | "onFrameSelect" | "onFrameSize" | "overlay"
  > = {
    onEmptyClick: canvasClears(shown, selected) ? picks.clear : undefined,
    // The canvas's Escape steps the selection up, which keeps the frame active.
    onEscape: picks.escape,
    onFrameSelect: set && frameLabelSelects(shown) ? chooseFrame : undefined,
    onFrameSize: (key, size) =>
      setMeasured((current) =>
        current[key]?.width === size.width &&
        current[key].height === size.height
          ? current
          : { ...current, [key]: size },
      ),
    overlay:
      drawn || hover || remote
        ? (frame, size) => {
            const own = selectionOverlay({
              hover,
              hoverRef: elements?.hoverOutline,
              name,
              plan: frame,
              reading,
              ref: elements?.selection,
              selected: drawn,
              size,
            });
            // Without other readers' selections, the overlay is the own one.
            if (!remote) return own;
            return (
              <>
                {own}
                {remote(frame, size)}
              </>
            );
          }
        : undefined,
  };
  const pill = pillDetails(details, reading, element);
  const drawnFrame = drawn?.frame;
  return {
    canvas,
    details,
    /** The canvas mode, which the canvas's clicks read. */
    mode,
    frames: useMemo(
      () =>
        frames.map((frame) => ({
          ...frame,
          selected: frame.key === drawnFrame,
        })),
      [drawnFrame, frames],
    ),
    layers: {
      ...workspaceLayersInput({
        chooseFrame,
        edited,
        frame: tree,
        frames: listed,
        onHover: setRow,
        picks,
        registry,
        sheetPan,
        store,
        titles,
      }),
      // The view of the current frame, which Props reads.
      view: tree
        ? framesViews(previewViews, [{ ...tree, hidden: false }])[0]
        : undefined,
    },
    pill:
      !wide &&
      shown === "inspect" &&
      pill &&
      store.state.sheet === undefined ? (
        <SelectionPill
          {...pill}
          onOpen={() => {
            store.setSheet("panel");
            picks.reveal();
          }}
        />
      ) : null,
    selectHolder: holderPress(element, selected, picks, sheetPan),
    // The selected instance shows in Selection, which Inspect holds.
    selectLabel: workspaceInspectable(data)
      ? (label: WorkspaceHighlightLabel) => {
          const frame = sessionFrame(picks.sessions, label.session);
          if (!frame) return;
          picks.selectInstance(frame, label.key, true, label.copy);
          store.setPanelTab("inspect");
        }
      : undefined,
    set: {
      chosen: plan?.variantPath,
      // A row's Light frame on the wide canvas; in the compact layout, the
      // frame of the selection's scheme, which names the picked frame.
      choose: (path: string) => {
        const scheme = wide ? "light" : store.state.selection.colorScheme;
        const row = frames.filter((frame) => frame.variantPath === path);
        const frame =
          row.find((candidate) => candidate.scheme === scheme) ??
          row.find((candidate) => candidate.scheme === "light");
        if (!frame) return;
        sheetPan.request({ target: { kind: "frame", frame: frame.key } });
        chooseFrame(frame);
      },
    },
    shown: useMemo(
      () => framesViews(previewViews, frames),
      [frames, previewViews],
    ),
    toggleFrames: (name: FramesToggleName, checked: boolean) =>
      store.toggleFrame(name, checked),
  };
}
