import type { ReactNode } from "react";

import { commentCopy } from "../../../fixtures/comment-copy";
import type { ThreadPart } from "../../../fixtures/comments";
import { CommentGlyph } from "../comment-icons";
import { Action } from "../page-parts";

import { commentsPath, viewerPath } from "./comments-destinations";
import { partName } from "./comments-pins";

// status: "ahead" (comments)

/**
 * The comments panel in the viewer's `sidePanel` slot: a complementary
 * landmark named Comments, which the Comments control in the bar opens and
 * closes. Its head, its body, which scrolls, and its foot, which holds the
 * composer or the line in its place. A phone has no room beside the stage,
 * so its slot takes no width and its panel lies over the stage and the dock
 * under the bar. Its look is
 * `viewer-canvas-comments.css`, which `viewer.css` imports, so the app draws
 * the panel from the same rules.
 */
export function CommentsPanel({
  head,
  children,
  foot,
  phone = false,
}: {
  head: ReactNode;
  children: ReactNode;
  foot?: ReactNode;
  /** A phone's panel, which lies over the body under the bar. */
  phone?: boolean;
}) {
  return (
    <aside
      className="fo-comments-panel"
      data-phone={phone ? "" : undefined}
      id="mkc-comments-panel"
      aria-label={commentCopy.title}
    >
      <div className="fo-comments-head">{head}</div>
      <div className="fo-comments-body">{children}</div>
      {foot !== undefined && <div className="fo-comments-foot">{foot}</div>}
    </aside>
  );
}

/** Close: the close glyph alone, which closes the panel, as the control does. */
function Close({ to }: { to: string }) {
  return (
    <Action
      instance="comments-close"
      label={commentCopy.close}
      icon="close"
      iconOnly
      tone="quiet"
      size="sm"
      to={to}
    />
  );
}

/**
 * The list's head: the panel's title and Close, which leads to the viewer
 * with the panel closed, the standalone one unless `closeTo` names another.
 */
export function ListHead({ closeTo = viewerPath }: { closeTo?: string }) {
  return (
    <div className="fo-comments-bar">
      <h2 className="fo-comments-title">{commentCopy.title}</h2>
      <Close to={closeTo} />
    </div>
  );
}

/**
 * An open thread's head: the way back to the list, named Comments, and
 * Close, then what the thread is on, with its glyph, as the thread's
 * heading, and the line that says where the shown publication has it.
 */
export function ThreadHead({
  part,
  place,
  backTo = commentsPath,
  closeTo = viewerPath,
}: {
  part: ThreadPart;
  /** The line under the heading, such as This part may have moved. */
  place?: ReactNode;
  /** The list that the way back leads to. */
  backTo?: string;
  /** The viewer that Close leads to. */
  closeTo?: string;
}) {
  return (
    <>
      <div className="fo-comments-bar">
        <Action
          instance="comments-back"
          label={commentCopy.title}
          icon="back"
          tone="quiet"
          size="sm"
          to={backTo}
        />
        <Close to={closeTo} />
      </div>
      <h2 className="fo-comments-part">
        <CommentGlyph name={part.kind} />
        <span className="fo-comments-part-name">{partName(part)}</span>
      </h2>
      {place}
    </>
  );
}
