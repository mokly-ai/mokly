import type { ReactNode } from "react";

import type { Viewport } from "@mokly/mokly";

import { commentCopy } from "../../../fixtures/comment-copy";
import type { DrawnThread, ThreadPart } from "../../../fixtures/comments";
import { commentPeople } from "../../../fixtures/comments";
import { CommentGlyph } from "../comment-icons";
import { Action } from "../page-parts";

import { CommentsPanel } from "./comments-panel";
import { draftMarker, threadMarkers } from "./comments-pins";
import { commentsFitView, focusView, frameByKey } from "./comments-places";
import type { CommentsView } from "./published-viewer";
import { PullRequestPage } from "./pull-request-page";
import { StandalonePage } from "./standalone-page";

// status: "ahead" (comments)

/**
 * The comments drawings' viewer: the comments panel in the `sidePanel`
 * slot, the pins of the shown threads in the `markers` slot, and the view
 * the stage holds beside the panel. A phone's panel lies over the stage, so
 * a phone draws no pins; while a pick runs, its panel steps aside for the
 * stage, under the pick's prompt.
 */
export interface CommentsDrawing {
  viewport: Viewport;
  /** The drawing's own path, which the screen's marker names. */
  screen: string;
  head: ReactNode;
  body: ReactNode;
  foot?: ReactNode;
  /** The threads whose pins show: the shown filter's threads. */
  pins?: readonly DrawnThread[];
  /** The open thread, whose pin draws selected. */
  selected?: DrawnThread;
  /** The picked part of a new thread, which the draft's pin marks. */
  draft?: ThreadPart;
  /** The pick of a part runs, so its prompt covers the stage. */
  picking?: { cancelTo: string };
  /** The merged pull request's panel, in place of the standalone one. */
  pullRequest?: boolean;
}

/**
 * The view that the stage holds beside the panel: the frame of the shown
 * part, when a thread is open or a part is picked, and Fit otherwise.
 */
function stageView(part: ThreadPart | undefined) {
  if (part === undefined || part.kind === "screen") return commentsFitView();
  return focusView(frameByKey(part.frame));
}

/**
 * The pick's prompt at the top of the stage: what to do, and Cancel, which
 * ends the pick. It leaves the stage undimmed, so the reader sees each part.
 * A phone's prompt stands under the stage's tag row, which it would cover.
 */
function PickPrompt({
  viewport,
  cancelTo,
}: {
  viewport: Viewport;
  cancelTo: string;
}) {
  return (
    <div
      className="fo-comments-pick"
      data-phone={viewport === "mobile" ? "" : undefined}
    >
      <div className="fo-comments-pick-note">
        <CommentGlyph name="pick" size={14} />
        <p className="fo-comments-pick-text" role="status">
          {commentCopy.pickPrompt[viewport]}
        </p>
        <Action
          instance="comments-pick-cancel"
          label={commentCopy.cancel}
          tone="quiet"
          size="sm"
          to={cancelTo}
        />
      </div>
    </div>
  );
}

/** What one comments drawing adds to the ready viewer. */
export function commentsView(drawing: CommentsDrawing): CommentsView {
  const { viewport, picking, draft, selected } = drawing;
  const phone = viewport === "mobile";
  const prompt =
    picking === undefined ? undefined : (
      <PickPrompt viewport={viewport} cancelTo={picking.cancelTo} />
    );
  const hidePanel = phone && picking !== undefined;
  const panel = hidePanel ? undefined : (
    <CommentsPanel head={drawing.head} foot={drawing.foot} phone={phone}>
      {drawing.body}
    </CommentsPanel>
  );
  if (phone)
    return {
      ...(panel === undefined ? {} : { panel }),
      ...(prompt === undefined ? {} : { prompt }),
    };
  const placed =
    selected !== undefined &&
    (selected.place === "exact" || selected.place === "guess");
  const view = stageView(draft ?? (placed ? selected.part : undefined));
  const markers = [
    ...threadMarkers(drawing.pins ?? [], view, selected?.id),
    ...(draft === undefined
      ? []
      : draftMarker(draft, view, commentPeople.cal.initials)),
  ];
  return {
    ...(panel === undefined ? {} : { panel }),
    markers,
    view,
    ...(prompt === undefined ? {} : { prompt }),
  };
}

/** One comments drawing on Cal's branch, or on the merged pull request. */
export function CommentsPage(drawing: CommentsDrawing) {
  const comments = commentsView(drawing);
  if (drawing.pullRequest === true)
    return (
      <PullRequestPage
        state="default"
        viewport={drawing.viewport}
        screen={drawing.screen}
        comments={comments}
      />
    );
  return (
    <StandalonePage
      state="default"
      viewport={drawing.viewport}
      screen={drawing.screen}
      comments={comments}
    />
  );
}
