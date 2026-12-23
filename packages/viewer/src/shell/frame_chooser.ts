/**
 * The host's way to show a frame that the reader's choices hide. The view of
 * the shown entry registers how it shows one of its frames, with the same
 * choices that the reader makes: the toggles of the Frames filter on the wide
 * canvas, and the frame picker in the compact layout. While no such view
 * shows, a call does nothing.
 */

import { createContext, useContext, useLayoutEffect, useRef } from "react";

import type { FrameRef } from "../host/presence.js";

type ShowFrame = (frame: FrameRef) => void;

/** The one registered view of an embedded viewer. */
export class FrameChooser {
  private showing: ShowFrame | undefined;

  register(show: ShowFrame): () => void {
    this.showing = show;
    return () => {
      if (this.showing === show) this.showing = undefined;
    };
  }

  show(frame: FrameRef): void {
    this.showing?.(frame);
  }
}

export const FrameChooserContext = createContext<FrameChooser | undefined>(
  undefined,
);

/** Register how the shown entry's view shows one of its frames. */
export function useFrameChooser(show: ShowFrame): void {
  const chooser = useContext(FrameChooserContext);
  const latest = useRef(show);
  useLayoutEffect(() => {
    latest.current = show;
  });
  useLayoutEffect(
    () => chooser?.register((frame) => latest.current(frame)),
    [chooser],
  );
}
