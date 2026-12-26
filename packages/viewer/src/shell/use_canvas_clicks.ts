/**
 * The clicks of the canvas's frames on the canvas selection.
 * `canvasClickSelection` decides each click from the shown tab, the
 * inspection's claim when the click arrived, which an earlier listener of
 * the click can end, and the frame's listed layers: only Inspect selects,
 * the innermost component under the pointer decides, a later click selects
 * the element under the pointer only when that component holds it, else the
 * selection stays, and a click outside every component selects its element
 * once the frame's first list settled with layers. While Highlight components is on, a
 * click selects components only. A host pick takes the click in every tab.
 * A click that follows a link selects nothing: the navigation of that click
 * takes the selection back. That is each click on a mount without the
 * Inspect state, and on every mount a modified or a middle click on a marked
 * link, which the Inspect state does not stop.
 */

import { useEffect, type Dispatch, type RefObject } from "react";

import { canvasClickSelection } from "./canvas_click_selection.js";
import type { CanvasMode } from "./canvas_modes.js";
import type {
  CanvasSelectionAction,
  CanvasSelectionState,
} from "./canvas_selection.js";
import { sessionFrame } from "./canvas_selection_frames.js";
import { sessionListedElements } from "./frame_element_details.js";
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
    return registry.subscribeEvents((session, event, arrival) => {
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
      if (!frame) return;
      const selected = canvasClickSelection({
        claim: arrival.claim,
        element: event.element,
        frame,
        key: event.key,
        layers: sessionListedElements(registry, session)?.layers,
        mode: mode(),
        ranges: readyFrameRanges(session),
        selected: state.selected,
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
  }, [dispatch, registry]);
}
