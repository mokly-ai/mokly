import type { Viewport } from "@mokly/mokly";

import { commentCopy } from "../../../fixtures/comment-copy";
import { cardsThread, openThreads } from "../../../fixtures/comments";

import { NewComposer } from "./comments-composer";
import { commentsPath, newPath, threadPath } from "./comments-destinations";
import {
  EmptyList,
  FailedList,
  ListBody,
  ThreadList,
  WaitingList,
} from "./comments-list";
import { CommentsPage } from "./comments-page";
import { ListHead } from "./comments-panel";

/**
 * The comments panel open beside Cal's branch, on its list of Home's
 * threads: the list itself, and its empty, waiting, failed and resolved
 * states. The composer of a new thread waits at the foot of each.
 */

/** Each open thread's row leads to the drawing of that thread open. */
export const openLinks = {
  hero: threadPath,
  heading: threadPath + "/element",
  screen: threadPath + "/screen",
} as const;

/** The composer at the list's foot, at rest. */
const restingComposer = <NewComposer pickTo={newPath + "/pick"} />;

/**
 * The list of the open threads: Maya's thread on the hero's button and
 * Alex's on the heading, each with its pin, and Sam's on the whole screen,
 * which has none.
 */
export function CommentsScreen({ viewport }: { viewport: Viewport }) {
  return (
    <CommentsPage
      viewport={viewport}
      screen={commentsPath}
      head={<ListHead />}
      body={
        <ListBody filter="open">
          <ThreadList threads={openThreads} links={openLinks} />
        </ListBody>
      }
      foot={restingComposer}
      pins={openThreads}
    />
  );
}

/** Home has no thread yet: the list says so, over the composer. */
export function CommentsEmptyScreen({ viewport }: { viewport: Viewport }) {
  return (
    <CommentsPage
      viewport={viewport}
      screen={commentsPath + "/empty"}
      head={<ListHead />}
      body={
        <ListBody filter="open">
          <EmptyList title={commentCopy.empty} />
        </ListBody>
      }
      foot={restingComposer}
    />
  );
}

/** The list's read runs: three rows in their placeholder form. */
export function CommentsLoadingScreen({ viewport }: { viewport: Viewport }) {
  return (
    <CommentsPage
      viewport={viewport}
      screen={commentsPath + "/loading"}
      head={<ListHead />}
      body={
        <ListBody filter="open">
          <WaitingList />
        </ListBody>
      }
      foot={restingComposer}
    />
  );
}

/** The list's read failed: the cause, Try again and Mokly's reference. */
export function CommentsErrorScreen({ viewport }: { viewport: Viewport }) {
  return (
    <CommentsPage
      viewport={viewport}
      screen={commentsPath + "/error"}
      head={<ListHead />}
      body={
        <ListBody filter="open">
          <FailedList retry={commentsPath} />
        </ListBody>
      }
      foot={restingComposer}
    />
  );
}

/**
 * The Resolved filter: the thread on the first card, which Cal answered and
 * resolved, with its pin.
 */
export function CommentsResolvedScreen({ viewport }: { viewport: Viewport }) {
  return (
    <CommentsPage
      viewport={viewport}
      screen={commentsPath + "/resolved"}
      head={<ListHead />}
      body={
        <ListBody filter="resolved">
          <ThreadList
            threads={[cardsThread]}
            links={{ cards: threadPath + "/resolved" }}
          />
        </ListBody>
      }
      foot={restingComposer}
      pins={[cardsThread]}
    />
  );
}
