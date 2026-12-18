import type { Viewport } from "@mokly/mokly";

import type { DrawnThread } from "../../../fixtures/comments";
import {
  cardsThread,
  headingThread,
  heroThread,
  openThreads,
  screenThread,
} from "../../../fixtures/comments";

import { threadPath } from "./comments-destinations";
import { OpenThreadPage } from "./comments-thread-page";

/**
 * The threads of Home open in the panel, one for each row of the list: on
 * a component instance, on an element and on the whole screen, a resolved
 * thread, and a thread whose first comment was deleted.
 */

/**
 * Maya's thread on the hero's button, an instance in the phone view: the
 * stage moves to that frame, and the pin draws selected. Cal's own reply
 * carries Edit and Delete; the others carry none.
 */
export function CommentsThreadScreen({ viewport }: { viewport: Viewport }) {
  return (
    <OpenThreadPage
      viewport={viewport}
      screen={threadPath}
      thread={heroThread}
      pins={openThreads}
    />
  );
}

/** Alex's thread on the heading, an element of the desktop view. */
export function CommentsElementThreadScreen({
  viewport,
}: {
  viewport: Viewport;
}) {
  return (
    <OpenThreadPage
      viewport={viewport}
      screen={threadPath + "/element"}
      thread={headingThread}
      pins={openThreads}
    />
  );
}

/** Sam's thread on the whole screen, which has no pin, so Fit stays. */
export function CommentsScreenThreadScreen({
  viewport,
}: {
  viewport: Viewport;
}) {
  return (
    <OpenThreadPage
      viewport={viewport}
      screen={threadPath + "/screen"}
      thread={screenThread}
      pins={openThreads}
    />
  );
}

/** The resolved thread on the first card, with Reopen in Resolve's place. */
export function CommentsResolvedThreadScreen({
  viewport,
}: {
  viewport: Viewport;
}) {
  return (
    <OpenThreadPage
      viewport={viewport}
      screen={threadPath + "/resolved"}
      thread={cardsThread}
      pins={[cardsThread]}
    />
  );
}

/**
 * Maya deleted her first comment after Sam and Cal answered it, so its
 * place stays as one muted line, and the row names Sam as the starter.
 */
const answeredThread: DrawnThread = {
  ...heroThread,
  comments: [{ deleted: true }, ...heroThread.comments.slice(1)],
};

/** The hero's thread with Maya's first comment deleted. */
export function CommentsDeletedThreadScreen({
  viewport,
}: {
  viewport: Viewport;
}) {
  return (
    <OpenThreadPage
      viewport={viewport}
      screen={threadPath + "/deleted"}
      thread={answeredThread}
      pins={[answeredThread, headingThread]}
    />
  );
}
