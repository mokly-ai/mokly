import type { Viewport } from "@mokly/mokly";

import { commentCopy } from "../../../fixtures/comment-copy";
import { footerThread, guessedThread } from "../../../fixtures/comment-places";
import { bannerThread, heroThread } from "../../../fixtures/comments";
import { CommentGlyph } from "../comment-icons";
import { Action } from "../page-parts";

import { placePath, viewerPath } from "./comments-destinations";
import { ThreadList } from "./comments-list";
import { ListPage } from "./comments-list-screens";
import { commentsStage } from "./comments-places";
import { PlaceNote } from "./comments-tab";
import { OpenThreadPage } from "./comments-thread-page";

// status: "ahead" (comments)

/**
 * The threads of Home on a later publication of Cal's branch, where their
 * parts are not all where they started: one placed exactly, one placed by a
 * guess, one whose part this publication does not have, and one whose
 * first publication has expired since.
 */

/** The threads of the list, in the order of their places. */
const placeThreads = [heroThread, guessedThread, bannerThread, footerThread];

/** Each row leads to the drawing of its thread open. */
const placeLinks = {
  "heading-guess": placePath + "/guess",
  banner: placePath + "/not-here",
  footer: placePath + "/expired",
};

/**
 * View original opens the thread's first publication at its screen and
 * view: an earlier publication of the branch, with View latest in the bar.
 */
const originalPath = viewerPath + "/latest";

/** The list, whose rows say where this publication has each thread. */
export function CommentsPlaceScreen({ viewport }: { viewport: Viewport }) {
  const stage = commentsStage(viewport);
  return (
    <ListPage
      viewport={viewport}
      screen={placePath}
      stage={stage}
      pins={placeThreads}
    >
      <ThreadList threads={placeThreads} stage={stage} links={placeLinks} />
    </ListPage>
  );
}

/** The heading's thread, placed by a guess: its pin carries the mark. */
export function CommentsGuessScreen({ viewport }: { viewport: Viewport }) {
  return (
    <OpenThreadPage
      viewport={viewport}
      screen={placePath + "/guess"}
      thread={guessedThread}
      pins={placeThreads}
      note={
        <PlaceNote>
          <CommentGlyph name="guess" size={14} />
          <span>{commentCopy.guessLine}</span>
        </PlaceNote>
      }
    />
  );
}

/** The banner's thread: this publication has no banner, so no pin. */
export function CommentsNotHereScreen({ viewport }: { viewport: Viewport }) {
  return (
    <OpenThreadPage
      viewport={viewport}
      screen={placePath + "/not-here"}
      thread={bannerThread}
      pins={placeThreads}
      note={
        <PlaceNote>
          <span>{commentCopy.away}</span>
          <Action
            instance="comments-view-original"
            label={commentCopy.viewOriginal}
            icon="history"
            tone="secondary"
            size="sm"
            singleLine
            to={originalPath}
          />
        </PlaceNote>
      }
    />
  );
}

/**
 * The footer's thread: its first publication has expired, so the note says
 * so in View original's place, with no control. The thread keeps its
 * replies and its Resolve.
 */
export function CommentsExpiredScreen({ viewport }: { viewport: Viewport }) {
  return (
    <OpenThreadPage
      viewport={viewport}
      screen={placePath + "/expired"}
      thread={footerThread}
      pins={placeThreads}
      note={
        <PlaceNote>
          <span>{commentCopy.expired}</span>
        </PlaceNote>
      }
    />
  );
}
