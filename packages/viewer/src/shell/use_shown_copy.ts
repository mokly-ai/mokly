/**
 * The frame's side of the chosen copy that a boundary list gives: for each
 * list request of the canvas selection, ask the frame once for its next
 * boundary list. A host's scroll that resolved on the selected instance of a
 * key with more than one range asks for one too.
 */

import { useEffect, useRef, type Dispatch } from "react";

import type {
  CanvasSelectionAction,
  CanvasSelectionState,
} from "./canvas_selection.js";
import { sessionFrame } from "./canvas_selection_frames.js";
import { shownCopy } from "./canvas_shown_copy.js";
import {
  captureFrame,
  currentFrameCapture,
  readyFrameRanges,
} from "./frame_instances.js";
import type {
  ShellFrameRegistry,
  ShellFrameSession,
} from "./frame_registry.js";
import { copiesOf } from "./instance_copies.js";

/** The copy that a session's next boundary list shows, or none on failure. */
async function listedCopy(
  registry: ShellFrameRegistry,
  session: ShellFrameSession,
  key: string,
): Promise<string | undefined> {
  const capture = captureFrame(session);
  try {
    const mounted = await session.ready;
    const boundaries = await registry.elements.inspect(
      session,
      "instance",
      () => mounted.listInstanceBoundaries(),
    );
    return currentFrameCapture(registry, capture)
      ? shownCopy(boundaries, readyFrameRanges(session), key)
      : undefined;
  } catch {
    return undefined;
  }
}

/** Give the chosen copy the copy that the frame's next boundary list shows. */
export function useShownCopy(
  registry: ShellFrameRegistry | undefined,
  sessions: ReadonlyMap<string, ShellFrameSession>,
  state: CanvasSelectionState,
  dispatch: Dispatch<CanvasSelectionAction>,
): void {
  const latest = useRef(sessions);
  latest.current = sessions;
  const request = state.listRequest;
  useEffect(() => {
    const selected = request?.selected;
    const session = selected && latest.current.get(selected.frame);
    if (!registry || !request || selected?.kind !== "instance" || !session)
      return;
    void listedCopy(registry, session, selected.key).then((copy) =>
      dispatch({ type: "listed", request, copy }),
    );
  }, [request]);
  useEffect(
    () =>
      registry?.hostScrolls.subscribe((session, key) => {
        const frame = sessionFrame(latest.current, session);
        if (frame && copiesOf(readyFrameRanges(session), key).length > 1)
          dispatch({ type: "scrolled", frame, key });
      }),
    [registry],
  );
}
