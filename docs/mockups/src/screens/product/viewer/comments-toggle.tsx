import { commentCopy } from "../../../fixtures/comment-copy";
import { Action } from "../page-parts";

import { commentsPath, viewerPath } from "./comments-destinations";
import type { SlotBar } from "./published-bar";

// status: "ahead" (comments)

/**
 * The Comments control: the speech bubble alone, the quiet registered Button
 * through `Action`, named and titled Comments, in the bar's end slot after
 * the people, before History on the full bar and before More on the compact
 * bar. It opens and closes the comments panel beside the stage, so it says
 * whether the panel shows through `aria-expanded`, and while the panel shows
 * it draws the soft fill of `viewer-canvas-comments.css`. Every ready
 * viewer drawing draws it, because every drawn reader has member access; a
 * reader without member access sees no control. Each composition keeps its
 * own instance key. In the catalogue, a press opens the drawing of the
 * list, or returns to the viewer from a comments drawing.
 */
export function CommentsToggle({
  bar,
  open,
}: {
  bar: SlotBar;
  /** Whether the comments panel shows beside the stage. */
  open: boolean;
}) {
  return (
    <span
      className={"fo-top-slot fo-top-fixed fo-comments-toggle"}
      data-open={open ? "" : undefined}
    >
      <Action
        instance={bar.compact ? "viewer-comments-compact" : "viewer-comments"}
        label={commentCopy.title}
        icon="comment"
        iconOnly
        tone="quiet"
        size="sm"
        singleLine
        expanded={open}
        to={open ? viewerPath : commentsPath}
      />
    </span>
  );
}
