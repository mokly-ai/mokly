import type { Viewport } from "@mokly/mokly";

import { commentCopy } from "../../../fixtures/comment-copy";
import { guessedThread } from "../../../fixtures/comment-places";
import {
  bannerOrigin,
  bannerThread,
  heroThread,
} from "../../../fixtures/comments";
import { historyBranch } from "../../../fixtures/commit-history";
import { CommentGlyph } from "../comment-icons";
import { Action } from "../page-parts";

import { placePath } from "./comments-destinations";
import { ThreadList } from "./comments-list";
import { ListPage } from "./comments-list-screens";
import { commentsStage } from "./comments-places";
import { PlaceNote } from "./comments-tab";
import { OpenThreadPage } from "./comments-thread-page";
import { viewerDestination } from "./viewer-destinations";

// status: "ahead" (comments)

/**
 * The threads of Home on a later publication of Cal's branch, where their
 * parts are not all where they started: one placed exactly, one placed by a
 * guess, and one whose part this publication does not have.
 */

/** The threads of the list, in the order of their places. */
const placeThreads = [heroThread, guessedThread, bannerThread];

/** Each row leads to the drawing of its thread open. */
const placeLinks = {
  "heading-guess": placePath + "/guess",
  banner: placePath + "/not-here",
};

/**
 * View original opens the banner thread's reference at the commit where the
 * thread started, on its screen and view.
 */
const originalPath = viewerDestination({
  project: historyBranch.project,
  ...bannerOrigin,
});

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
