import type { ReactNode } from "react";

import type { Viewport } from "@mokly/mokly";
import type { FloatingPanelSheet } from "@mokly/ui/floating-panel";

import { staticNoop } from "../../../components/static-controls";
import type { DrawnThread, ThreadPart } from "../../../fixtures/comments";
import { commentPeople } from "../../../fixtures/comments";
import { currentScreen } from "../../../fixtures/viewer-catalogue";

import { draftMarker, pinned, threadMarkers } from "./comments-pins";
import { fitStageView, focusView } from "./comments-places";
import type { CommentsStage } from "./comments-places";
import { CommentsColumn } from "./comments-tab";
import { closedSheet, RightPanel } from "./published-panel";
import type { CommentsView } from "./published-viewer-types";
import { PullRequestPage } from "./pull-request-page";
import { StandalonePage } from "./standalone-page";

// status: "ahead" (comments)

/**
 * The comments drawings' viewer: the right panel on the cloud's Comments
 * tab, a host tab between Changes and Agent, over the canvas's edge on
 * desktop and in the panel's sheet on a phone, with the pins of the shown
 * threads in the `markers` slot and the view that the stage holds. The pins
 * show while the tab is current, also while a phone's sheet is closed, as
 * it is while a pick runs, so the stage shows for the pick.
 */
export interface CommentsDrawing {
  viewport: Viewport;
  /** The drawing's own path, which the screen's marker names. */
  screen: string;
  /** The frames that the stage shows. */
  stage: CommentsStage;
  /** The list's filter, or the open thread's line. */
  top: ReactNode;
  body: ReactNode;
  foot?: ReactNode;
  kind: "list" | "thread";
  /** The threads whose pins show: the shown filter's threads. */
  pins?: readonly DrawnThread[];
  /** The drawing that each pin opens, by its thread. */
  pinLinks?: Readonly<Record<string, string>>;
  /** The open thread, whose pin draws selected. */
  selected?: DrawnThread;
  /** The picked part of a new thread, which the draft's pin marks. */
  draft?: ThreadPart;
  /** The pick of a part runs: the drawing that its Cancel leads to. */
  picking?: string;
  /** Whether a phone's sheet shows the tab or is closed. */
  sheet?: "open" | "closed";
  /** The pull request's comments, in place of the branch's. */
  pullRequest?: boolean;
}

/** A phone's sheet open on the Comments tab, at its compact height. */
const openSheet: FloatingPanelSheet = {
  expanded: false,
  onClose: staticNoop,
  onExpandedChange: staticNoop,
  open: true,
};

/**
 * The view that the stage holds: the frame of the shown part, when a thread
 * on a part that the stage places is open or a part is picked, and Fit
 * otherwise.
 */
function stageView(drawing: CommentsDrawing) {
  const { stage, draft, selected } = drawing;
  const part =
    draft ??
    (selected !== undefined && pinned(stage, selected)
      ? selected.part
      : undefined);
  if (part === undefined || part.kind === "screen") return fitStageView(stage);
  return focusView(stage, part.frame);
}

/** What one comments drawing adds to the ready viewer. */
export function commentsView(drawing: CommentsDrawing): CommentsView {
  const { viewport, stage, picking, draft, selected } = drawing;
  const closed = drawing.sheet === "closed" || picking !== undefined;
  const view = stageView(drawing);
  const panel = (
    <RightPanel
      changes={currentScreen.changed}
      shown="comments"
      sheet={viewport === "mobile" && !closed ? openSheet : closedSheet}
    >
      <CommentsColumn top={drawing.top} kind={drawing.kind} foot={drawing.foot}>
        {drawing.body}
      </CommentsColumn>
    </RightPanel>
  );
  const markers = [
    ...threadMarkers(
      stage,
      drawing.pins ?? [],
      view,
      selected?.id,
      drawing.pinLinks,
    ),
    ...(draft === undefined
      ? []
      : draftMarker(stage, draft, view, commentPeople.cal)),
  ];
  return {
    panel,
    markers,
    view,
    frames: stage.frames,
    ...(picking === undefined ? {} : { pickCancelTo: picking }),
  };
}

/** One comments drawing on Cal's branch, or on pull request #1. */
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
