/**
 * What a workspace gives its Layers tree: the frames that the tree lists,
 * the selection, and what a press and a hover of a row do. A press on a
 * frame row chooses the frame. A press on a component row selects the
 * instance with the row's `select` copy and scrolls the frame's page to that
 * copy, and a press on an element row selects the element and scrolls the
 * page to it. Each press shows the selection in Selection, makes the frame
 * active through the selection, and, on a phone, requests the pan above the
 * open panel sheet, which waits for the page scroll, as each control of the
 * sheet that names a selection does. A hover outlines the component or the
 * element that a press of the row selects; a frame row and a slot row
 * outline nothing. The separator keeps the reader's split in the store.
 */

import type { LayersSeparator } from "@mokly/ui/layers-tree";

import type { CanvasFramePlan } from "./canvas_frames.js";
import type { CanvasHoverTarget } from "./canvas_hover.js";
import { scrollToCopy } from "./copy_scroll.js";
import { scrollSessionToElement } from "./frame_element_inspection.js";
import type {
  ShellFrameRegistry,
  ShellFrameSession,
} from "./frame_registry.js";
import type { EditedLayers } from "./layers_edited.js";
import type { LayersLayer } from "./layers_rows.js";
import type { SheetPanRequest } from "./sheet_pan_request.js";
import type { ShellStore } from "./store_context.js";
import type { WorkspacePicks } from "./use_canvas_selection.js";
import type { SheetPan } from "./use_sheet_pan.js";
import type { WorkspaceLayersInput } from "./workspace_layers.js";

/** What a press of a row selects on `frame`, or none for a slot row. */
function layerTarget(
  frame: string,
  layer: LayersLayer,
): CanvasHoverTarget | undefined {
  if (layer.kind === "component")
    return { kind: "instance", frame, ...layer.select };
  if (layer.kind === "element")
    return { kind: "element", frame, element: layer.element };
  return undefined;
}

/**
 * The separator of Inspect's split, at the share that the store keeps. Only
 * an interactive store moves it; otherwise it is a picture of its grip.
 */
function splitSeparator(store: ShellStore): LayersSeparator {
  const share = store.state.inspectShare;
  if (!store.interactive) return { share };
  return {
    share,
    onShare: (next) => store.setInspectShare(next),
    onShareCommit: (next) => store.persistInspectShare(next),
    onShareReset: () => store.resetInspectShare(),
  };
}

/** The scroll of a session's page that the sheet pan waits for. */
function pageScroll(
  registry: ShellFrameRegistry | undefined,
  session: ShellFrameSession | undefined,
  scroll: (
    registry: ShellFrameRegistry,
    session: ShellFrameSession,
  ) => Promise<void>,
): SheetPanRequest["scroll"] {
  if (!registry || !session) return undefined;
  // A scroll that rejects, such as for a page that a load replaced, leaves
  // the selection as it is.
  return { done: scroll(registry, session).catch(() => undefined), session };
}

export function workspaceLayersInput({
  chooseFrame,
  edited,
  frame,
  frames,
  onHover,
  picks,
  registry,
  sheetPan,
  store,
  titles,
}: {
  /** Choose the frame of a pressed frame row. */
  chooseFrame(frame: CanvasFramePlan): void;
  edited: EditedLayers;
  /** The current frame, which holds the selection, else is the first one. */
  frame: CanvasFramePlan | undefined;
  /** The frames that the canvas shows. */
  frames: readonly CanvasFramePlan[];
  /** Receives what a press of the row under the pointer selects, or none. */
  onHover(target: CanvasHoverTarget | undefined): void;
  picks: WorkspacePicks;
  registry: ShellFrameRegistry | undefined;
  sheetPan: SheetPan;
  store: ShellStore;
  titles: ReadonlyMap<string, string>;
}): WorkspaceLayersInput {
  return {
    edited,
    frame,
    frames,
    selected: picks.state.selected,
    separator: splitSeparator(store),
    titles,
    hover: (at, layer) =>
      onHover(layer ? layerTarget(at.key, layer) : undefined),
    select: (at, layer) => {
      if (!layer) {
        chooseFrame(at);
        sheetPan.request({ target: { kind: "frame", frame: at.key } });
        return;
      }
      const target = layerTarget(at.key, layer);
      if (!target) return;
      const session = picks.sessions.get(target.frame);
      if (target.kind === "instance") {
        const { copy, key } = target;
        picks.selectInstance(target.frame, key, true, copy);
        sheetPan.request({
          scroll: pageScroll(registry, session, (shell, shown) =>
            scrollToCopy(shell, shown, key, copy),
          ),
          target,
        });
        return;
      }
      const { element } = target;
      picks.selectElement(target.frame, element, true);
      sheetPan.request({
        scroll: pageScroll(registry, session, (shell, shown) =>
          scrollSessionToElement(shell, shown, element),
        ),
        target,
      });
    },
  };
}
