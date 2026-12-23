import type { ReactNode } from "react";

import { Badge } from "../../../entries/status/badge.mockup";
import { commentCopy } from "../../../fixtures/comment-copy";
import type { DrawnThread } from "../../../fixtures/comments";
import { Action } from "../page-parts";

import { commentsPath } from "./comments-destinations";
import { PartLine } from "./comments-part";
import type { CommentsStage } from "./comments-places";

// status: "ahead" (comments)

/**
 * The Comments tab's column, in the host slot of the right panel's
 * Comments tab, before Agent, and in the panel's sheet on a phone: what
 * stands at its top, the list's filter or the open thread's line, then its
 * body, which scrolls, and its foot, which holds the composer or the line
 * in its place. Its look is `viewer-canvas-comments-panel.css`, which
 * `viewer.css` imports, so the app draws the tab from the same rules.
 */
export function CommentsColumn({
  top,
  children,
  foot,
  kind,
}: {
  top: ReactNode;
  children: ReactNode;
  foot?: ReactNode;
  /** The list, whose rows reach the column's edges, or an open thread. */
  kind: "list" | "thread";
}) {
  return (
    <div className="fo-comments-tab" data-kind={kind}>
      <div className="fo-comments-top">{top}</div>
      <div className="fo-comments-body">{children}</div>
      {foot !== undefined && <div className="fo-comments-foot">{foot}</div>}
    </div>
  );
}

/**
 * Resolve on an open thread and Reopen on a resolved one, each leading to
 * the drawing of the thread in the other state, where one exists.
 */
function LifecycleAction({ resolved, to }: { resolved: boolean; to?: string }) {
  return (
    <Action
      instance="comments-lifecycle"
      label={resolved ? commentCopy.reopen : commentCopy.resolve}
      {...(resolved ? {} : { icon: "resolve" as const })}
      tone="secondary"
      size="sm"
      singleLine
      {...(to === undefined ? {} : { to })}
    />
  );
}

/**
 * The open thread's line: the way back to the list, named Comments, and at
 * its end the thread's state where it is resolved, so the state reads
 * without the button, then Resolve or Reopen. A read-only thread draws no
 * Resolve and no Reopen.
 */
export function ThreadTop({
  thread,
  backTo = commentsPath,
  readOnly = false,
  lifecycleTo,
}: {
  thread: DrawnThread;
  /** The list that the way back leads to. */
  backTo?: string;
  readOnly?: boolean;
  /** The drawing that Resolve or Reopen leads to. */
  lifecycleTo?: string;
}) {
  return (
    <div className="fo-comments-line">
      <Action
        instance="comments-back"
        label={commentCopy.title}
        icon="back"
        tone="quiet"
        size="sm"
        singleLine
        to={backTo}
      />
      <span className="fo-comments-line-end">
        {thread.resolved && (
          <span className="fo-comments-badge">
            <Badge
              moklyInstance="comments-thread-state"
              dot
              label={commentCopy.resolved}
              tone="success"
            />
          </span>
        )}
        {!readOnly && (
          <LifecycleAction
            resolved={thread.resolved}
            {...(lifecycleTo === undefined ? {} : { to: lifecycleTo })}
          />
        )}
      </span>
    </div>
  );
}

/**
 * The open thread's head: what it is on, as the thread's heading, with its
 * view, and under it the note that says where the shown publication or the
 * stage has the part, where one applies.
 */
export function ThreadHead({
  thread,
  stage,
  note,
}: {
  thread: DrawnThread;
  stage: CommentsStage;
  note?: ReactNode;
}) {
  return (
    <div className="fo-comments-head">
      <PartLine thread={thread} stage={stage} heading />
      {note}
    </div>
  );
}

/** A note under the thread's heading, such as This part may have moved. */
export function PlaceNote({ children }: { children: ReactNode }) {
  return <div className="fo-comments-note">{children}</div>;
}
