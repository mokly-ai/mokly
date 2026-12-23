import type { Viewport } from "@mokly/mokly";

import { commentCopy } from "../../../fixtures/comment-copy";
import { CommentGlyph } from "../comment-icons";
import { Action } from "../page-parts";

import type { SlotBar } from "./published-bar";

// status: "ahead" (comments)

/**
 * The prompt of a running pick of a part, in the bar's centre slot, where
 * the publication pill stands at rest: the pointer, what to do, and Cancel,
 * which ends the pick. The bar stays above the stage and above a phone's
 * sheet, so neither the live stage's cover in the `stageOverlay` slot nor
 * the sheet hides the prompt, and the stage stays undimmed for the pick.
 * Each composition keeps its own instance key.
 */
export function PickPrompt({
  viewport,
  bar,
  cancelTo,
}: {
  viewport: Viewport;
  bar: SlotBar;
  /** The drawing that Cancel leads to. */
  cancelTo: string;
}) {
  return (
    <span className="fo-comments-pick">
      <CommentGlyph name="pick" size={14} />
      <span className="fo-comments-pick-text" role="status">
        {commentCopy.pickPrompt[viewport]}
      </span>
      <Action
        instance={
          bar.compact ? "comments-pick-cancel-compact" : "comments-pick-cancel"
        }
        label={commentCopy.cancel}
        tone="quiet"
        size="sm"
        singleLine
        to={cancelTo}
      />
    </span>
  );
}
