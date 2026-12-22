import type { ReactNode } from "react";

import type { Viewport } from "@mokly/mokly";
import { TextButton } from "@mokly/ui/text-button";

import { commentCopy } from "../../../fixtures/comment-copy";
import type { DrawnThread } from "../../../fixtures/comments";

import { ReadOnlyLine, ReplyComposer } from "./comments-composer";
import { mergedPath } from "./comments-destinations";
import { CommentsPage } from "./comments-page";
import { commentsStage, viewShown } from "./comments-places";
import type { CommentsStage } from "./comments-places";
import { partAway } from "./comments-part";
import { PlaceNote, ThreadHead, ThreadTop } from "./comments-tab";
import { ThreadView } from "./comments-thread";
import type { OwnChange } from "./comments-thread";

// status: "ahead" (comments)

/**
 * The note of a thread on a part whose view the stage hides: This view is
 * hidden., with Show it, which shows the view and moves the stage to the
 * part's frame. A thread on the screen or on an absent part has no view.
 */
function hiddenNote(thread: DrawnThread, stage: CommentsStage): ReactNode {
  if (partAway(thread) || viewShown(stage, thread.part)) return undefined;
  return (
    <PlaceNote>
      <span>{commentCopy.hiddenView}</span>
      <TextButton>{commentCopy.showView}</TextButton>
    </PlaceNote>
  );
}

/**
 * One thread open in the Comments tab, in the list's place: its line with
 * the way back and Resolve, its head, its comments, and the reply composer
 * at the foot, or the line of a pull request that takes no new comments in
 * its place. The stage moves to the frame of the thread's part, where the
 * stage shows it, and its pin draws selected among the pins of the list it
 * came from. Where the stage hides the part's view, the note says so.
 */
export function OpenThreadPage({
  viewport,
  screen,
  thread,
  pins,
  change,
  note,
  reply,
  readOnly,
  lifecycleTo,
  stage = commentsStage(viewport),
}: {
  viewport: Viewport;
  screen: string;
  thread: DrawnThread;
  /** The threads of the list that the thread came from, with their pins. */
  pins: readonly DrawnThread[];
  change?: OwnChange;
  /**
   * The note under the thread's heading that says where its part is, which
   * is the hidden view's by default.
   */
  note?: ReactNode;
  /** The reply composer, when it is not the one at rest. */
  reply?: ReactNode;
  /** The pull request's thread, which takes no new comments. */
  readOnly?: "merged" | "closed";
  /** The drawing that Resolve or Reopen leads to. */
  lifecycleTo?: string;
  stage?: CommentsStage;
}) {
  const shownNote = note ?? hiddenNote(thread, stage);
  return (
    <CommentsPage
      viewport={viewport}
      screen={screen}
      stage={stage}
      kind="thread"
      top={
        <ThreadTop
          thread={thread}
          readOnly={readOnly !== undefined}
          {...(readOnly === undefined ? {} : { backTo: mergedPath })}
          {...(lifecycleTo === undefined ? {} : { lifecycleTo })}
        />
      }
      body={
        <>
          <ThreadHead
            thread={thread}
            stage={stage}
            {...(shownNote === undefined ? {} : { note: shownNote })}
          />
          <ThreadView
            thread={thread}
            readOnly={readOnly !== undefined}
            {...(change === undefined ? {} : { change })}
          />
        </>
      }
      foot={
        readOnly !== undefined ? (
          <ReadOnlyLine state={readOnly} />
        ) : (
          (reply ?? <ReplyComposer />)
        )
      }
      pins={pins}
      selected={thread}
      pullRequest={readOnly !== undefined}
    />
  );
}
