/**
 * The clicks of the canvas's frames on the canvas selection. In Inspect,
 * `canvasClickSelection` decides each click from the frame's checked map:
 * the innermost component under the pointer decides, a later click selects
 * the element under the pointer only when that component holds it, else the
 * selection stays, and a click outside every component selects its element
 * once the frame's runtime check passed. While Highlight components is on, a
 * click selects components only. A host pick takes the click in every tab.
 * On a mount without the Inspect state, a click that follows a link selects
 * nothing: the navigation of that click takes the selection back.
 */

import { useEffect, type Dispatch, type RefObject } from "react";

import { canvasClickSelection } from "./canvas_click_selection.js";
import { clickSelects, type CanvasMode } from "./canvas_modes.js";
import type {
  CanvasSelectionAction,
  CanvasSelectionState,
} from "./canvas_selection.js";
import { sessionFrame } from "./canvas_selection_frames.js";
import { sessionCheckedElements } from "./frame_element_details.js";
import { readyFrameRanges } from "./frame_instances.js";
import type {
  ShellFrameRegistry,
  ShellFrameSession,
} from "./frame_registry.js";

/** What a click reads of the canvas selection when it arrives. */
export interface CanvasClickInputs {
  /** The tab whose rules the canvas follows. */
  mode: () => CanvasMode;
  /** The mounted session of each frame, by the frame's key. */
  sessions: ReadonlyMap<string, ShellFrameSession>;
  state: CanvasSelectionState;
}

export function useCanvasClicks(
  registry: ShellFrameRegistry | undefined,
  latest: RefObject<CanvasClickInputs>,
  dispatch: Dispatch<CanvasSelectionAction>,
): void {
  useEffect(() => {
    if (!registry) return;
    // The selection before the latest click that selected, on its session.
    let click:
      { before: CanvasSelectionState; session: ShellFrameSession } | undefined;
    return registry.subscribeEvents((session, event) => {
      if (event.type === "navigation") {
        if (click?.session !== session) return;
        dispatch({ type: "restore", state: click.before });
        click = undefined;
        return;
      }
      if (event.type !== "click") return;
      click = undefined;
      const { mode, sessions, state } = latest.current;
      const frame = sessionFrame(sessions, session);
      const claim = registry.inspection.getSnapshot().active?.kind;
      if (!frame || !clickSelects(mode()) || claim === "pick") return;
      const selected = canvasClickSelection({
        frame,
        selected: state.selected,
        key: event.key,
        element: event.element,
        map: sessionCheckedElements(registry, session)?.map,
        ranges: readyFrameRanges(session),
        componentsOnly: claim === "workspace",
      });
      if (!selected) return;
      click = { before: state, session };
      dispatch({
        type: "select",
        generation: session.generation,
        selected,
        reveal: true,
      });
    });
  }, [registry]);
}
