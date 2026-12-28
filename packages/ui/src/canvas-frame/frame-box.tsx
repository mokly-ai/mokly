/**
 * The box of a canvas frame: the frame's document, the veil that a dimmed
 * or late frame lays over it, what lies over the document at the frame's
 * size, and the line of a missing, failed, or late document.
 */

import { Children, isValidElement, type ReactNode } from "react";

import {
  FrameFailure,
  FrameOutdated,
  FrameUnavailable,
  type FrameRetry,
} from "../preview-frame/preview-frame.js";

/** Whether a child is a `PreviewIframe` that loads a standby. */
function isStandby(child: ReturnType<typeof Children.toArray>[number]) {
  return (
    isValidElement<{ standby?: boolean }>(child) && child.props.standby === true
  );
}

/**
 * The frame's box, which clips what it holds to the frame's size. A
 * standby, a page that the frame may show next, is not the frame's
 * document: an opaque surface in the frame's scheme lies over it and under
 * every shown document, and a frame that holds only a standby has no
 * document. The veil
 * lies over the document and under the overlay and the line. A late frame's
 * note is a picture of the stage's one status, so assistive technology does
 * not read it.
 */
export function FrameBox({
  children,
  error,
  held,
  late,
  loading,
  outdated,
  overlay,
  retry,
}: {
  children: ReactNode;
  error: boolean;
  held: boolean;
  late: boolean;
  loading: boolean;
  outdated: boolean;
  overlay: ReactNode;
  retry: FrameRetry | undefined;
}) {
  // Empty slots, such as a frame's picture and page when it has neither,
  // count as no document.
  const items = Children.toArray(children);
  const standby = items.some(isStandby);
  const unavailable =
    !loading && items.filter((child) => !isStandby(child)).length === 0;
  return (
    <div
      className="mbk-canvas-frame-clip mbk-reset"
      // The canvas reads the mark: a press here moves nothing alone.
      data-canvas-held={held ? "" : undefined}
    >
      <div className="mbk-canvas-frame-document mbk-reset">
        {standby ? (
          <div
            aria-hidden="true"
            className="mbk-canvas-frame-cover mbk-reset"
          />
        ) : null}
        {children}
      </div>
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
      {late ? (
        <div aria-hidden="true" className="mbk-canvas-frame-note mbk-reset">
          <p className="mbk-canvas-frame-late mbk-reset">Loading…</p>
        </div>
      ) : null}
    </div>
  );
}
