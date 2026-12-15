/**
 * The box of a canvas frame: the frame's document, the veil that a dimmed
 * frame lays over it, what lies over the document at the frame's size, and
 * the line of a missing or failed document.
 */

import type { ReactNode } from "react";

import {
  FrameFailure,
  FrameOutdated,
  FrameUnavailable,
  type FrameRetry,
} from "../preview-frame/preview-frame.js";

/**
 * The frame's box, which clips what it holds to the frame's size. The veil
 * lies over the document and under the overlay and the line.
 */
export function FrameBox({
  children,
  error,
  held,
  outdated,
  overlay,
  retry,
}: {
  children: ReactNode;
  error: boolean;
  held: boolean;
  outdated: boolean;
  overlay: ReactNode;
  retry: FrameRetry | undefined;
}) {
  const unavailable = children === undefined || children === null;
  return (
    <div
      className="mbk-canvas-frame-clip mbk-reset"
      // The canvas reads the mark: a press here moves nothing alone.
      data-canvas-held={held ? "" : undefined}
    >
      <div className="mbk-canvas-frame-document mbk-reset">{children}</div>
      {/* The veil of a dimmed frame takes no input, so a press reaches the
          document under it. */}
      <div aria-hidden="true" className="mbk-canvas-frame-veil mbk-reset" />
      {overlay}
      {unavailable || error || outdated ? (
        <div className="mbk-canvas-frame-note mbk-reset">
          {unavailable ? <FrameUnavailable /> : null}
          {error ? <FrameFailure retry={retry} /> : null}
          {outdated ? <FrameOutdated /> : null}
        </div>
      ) : null}
    </div>
  );
}
