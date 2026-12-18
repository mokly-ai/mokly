import type { ReactNode } from "react";

import type { Viewport } from "@mokly/mokly";

import { commentCopy } from "../../../fixtures/comment-copy";
import { footerThread, guessedThread } from "../../../fixtures/comment-places";
import { bannerThread, heroThread } from "../../../fixtures/comments";
import { CommentGlyph } from "../comment-icons";
import { Action } from "../page-parts";

import { NewComposer } from "./comments-composer";
import { newPath, placePath, viewerPath } from "./comments-destinations";
import { ListBody, ThreadList } from "./comments-list";
import { CommentsPage } from "./comments-page";
import { ListHead } from "./comments-panel";
import { OpenThreadPage } from "./comments-thread-page";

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

/** The line under an open thread's heading that says where its part is. */
function PlaceLine({
  guess = false,
  children,
}: {
  guess?: boolean;
  children: ReactNode;
}) {
  return (
    <div className={"fo-comments-place" + (guess ? " fo-comment-guess" : "")}>
      {guess && <CommentGlyph name="guess" size={14} />}
      {children}
    </div>
  );
}

/** The list, whose rows say where this publication has each thread. */
export function CommentsPlaceScreen({ viewport }: { viewport: Viewport }) {
  return (
    <CommentsPage
      viewport={viewport}
      screen={placePath}
      head={<ListHead />}
      body={
        <ListBody filter="open">
          <ThreadList threads={placeThreads} links={placeLinks} />
        </ListBody>
      }
      foot={<NewComposer pickTo={newPath + "/pick"} />}
      pins={placeThreads}
    />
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
      place={
        <PlaceLine guess>
          <span>{commentCopy.guessLine}</span>
        </PlaceLine>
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
      place={
        <PlaceLine>
          <span>{commentCopy.away}</span>
          <Action
            instance="comments-view-original"
            label={commentCopy.viewOriginal}
            icon="history"
            tone="secondary"
            size="sm"
            to={originalPath}
          />
        </PlaceLine>
      }
    />
  );
}

/**
 * The footer's thread: its first publication has expired, so the line says
 * so in View original's place. The thread keeps its replies and its
 * Resolve.
 */
export function CommentsExpiredScreen({ viewport }: { viewport: Viewport }) {
  return (
    <OpenThreadPage
      viewport={viewport}
      screen={placePath + "/expired"}
      thread={footerThread}
      pins={placeThreads}
      place={
        <PlaceLine>
          <span>{commentCopy.away}</span>
          <span>{commentCopy.expired}</span>
        </PlaceLine>
      }
    />
  );
}
