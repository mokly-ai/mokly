import type { ReactNode } from "react";

import type { Viewport } from "@mokly/mokly";

import { commentCopy } from "../../../fixtures/comment-copy";
import type { DrawnThread, ThreadPart } from "../../../fixtures/comments";
import { openThreads, resolvedThreads } from "../../../fixtures/comments";

import { NewComposer } from "./comments-composer";
import {
  closedPath,
  commentsPath,
  mergedPath,
  newPath,
  resolvedPath,
  threadPath,
} from "./comments-destinations";
import {
  EmptyList,
  FailedList,
  filterCounts,
  ThreadFilterControl,
  ThreadList,
  WaitingList,
} from "./comments-list";
import type { FilterCounts, ThreadFilter } from "./comments-list";
import { CommentsPage } from "./comments-page";
import { commentsStage } from "./comments-places";
import type { CommentsStage } from "./comments-places";

// status: "ahead" (comments)

/**
 * The right panel open on the Comments tab of Cal's branch, on the list of
 * Home's threads: the list itself, and its empty, waiting, failed and
 * resolved states, and a phone's closed sheet. The composer of a new thread
 * waits at the foot of each.
 */

/** Each open thread's row and pin leads to the drawing of that thread open. */
export const openLinks = {
  hero: threadPath,
  heading: threadPath + "/element",
  screen: threadPath + "/screen",
  banner: commentsPath + "/place/not-here",
} as const;

/** The counts of Home's threads: four open and one resolved. */
export const homeCounts = filterCounts(
  openThreads.length,
  resolvedThreads.length,
);

/** The drawings of the filter's choices. */
export const filterLinks = { open: commentsPath, resolved: resolvedPath };

/** The composer at the list's foot, at rest. */
export const restingComposer = <NewComposer pickTo={newPath + "/pick"} />;

/** One drawing of the list: its filter, what it shows, and its pins. */
export function ListPage({
  viewport,
  screen,
  filter = "open",
  counts = homeCounts,
  children,
  foot = restingComposer,
  pins = [],
  stage = commentsStage(viewport),
  sheet,
  picking,
  draft,
  pullRequest = false,
  pinLinks = pullRequest ? { hero: mergedPath + "/thread" } : openLinks,
}: {
  viewport: Viewport;
  screen: string;
  filter?: ThreadFilter;
  counts?: FilterCounts | "waiting" | "unknown";
  children: ReactNode;
  foot?: ReactNode;
  pins?: readonly DrawnThread[];
  stage?: CommentsStage;
  sheet?: "open" | "closed";
  picking?: string;
  draft?: ThreadPart;
  /** Pull request #1's list, whose rows and pins lead to its threads. */
  pullRequest?: boolean;
  /** The drawing that each pin leads to, by its thread. */
  pinLinks?: Readonly<Record<string, string>>;
}) {
  return (
    <CommentsPage
      viewport={viewport}
      screen={screen}
      stage={stage}
      kind="list"
      top={
        <ThreadFilterControl
          value={filter}
          {...(counts === "unknown" ? {} : { counts })}
          {...(pullRequest ? {} : { links: filterLinks })}
        />
      }
      body={children}
      foot={foot}
      pins={pins}
      pinLinks={pinLinks}
      pullRequest={pullRequest}
      {...(sheet === undefined ? {} : { sheet })}
      {...(picking === undefined ? {} : { picking })}
      {...(draft === undefined ? {} : { draft })}
    />
  );
}

/**
 * The list of the open threads, newest first: Maya's on the hero's button
 * and Alex's on the heading, each with its pin where the stage shows its
 * view, Sam's on the whole screen, and Alex's on a banner that this
 * publication does not have, which have none.
 */
export function CommentsScreen({ viewport }: { viewport: Viewport }) {
  const stage = commentsStage(viewport);
  return (
    <ListPage
      viewport={viewport}
      screen={commentsPath}
      stage={stage}
      pins={openThreads}
    >
      <ThreadList threads={openThreads} stage={stage} links={openLinks} />
    </ListPage>
  );
}

/** Home has no thread yet: the list says so, over the composer. */
export function CommentsEmptyScreen({ viewport }: { viewport: Viewport }) {
  return (
    <ListPage
      viewport={viewport}
      screen={commentsPath + "/empty"}
      counts={filterCounts(0, 0)}
    >
      <EmptyList title={commentCopy.empty} />
    </ListPage>
  );
}

/** The list's read runs: one row and the counts in their placeholder form. */
export function CommentsLoadingScreen({ viewport }: { viewport: Viewport }) {
  return (
    <ListPage
      viewport={viewport}
      screen={commentsPath + "/loading"}
      counts="waiting"
    >
      <WaitingList />
    </ListPage>
  );
}

/** The list's read failed: the cause, Try again and Mokly's reference. */
export function CommentsErrorScreen({ viewport }: { viewport: Viewport }) {
  return (
    <ListPage
      viewport={viewport}
      screen={commentsPath + "/error"}
      counts="unknown"
    >
      <FailedList retry={commentsPath} />
    </ListPage>
  );
}

/**
 * The Resolved filter: the thread on the first card, which Cal answered and
 * resolved, with its pin.
 */
export function CommentsResolvedScreen({ viewport }: { viewport: Viewport }) {
  const stage = commentsStage(viewport);
  const links = { cards: threadPath + "/resolved" };
  return (
    <ListPage
      viewport={viewport}
      screen={resolvedPath}
      filter="resolved"
      stage={stage}
      pins={resolvedThreads}
      pinLinks={links}
    >
      <ThreadList threads={resolvedThreads} stage={stage} links={links} />
    </ListPage>
  );
}

/**
 * On a phone, Cal closed the sheet on the Comments tab: the pins stay over
 * the stage while the tab is current, and the dock names the tab. A
 * desktop keeps the tab in the right panel.
 */
export function CommentsClosedScreen({ viewport }: { viewport: Viewport }) {
  const stage = commentsStage(viewport);
  return (
    <ListPage
      viewport={viewport}
      screen={closedPath}
      stage={stage}
      pins={openThreads}
      sheet="closed"
    >
      <ThreadList threads={openThreads} stage={stage} links={openLinks} />
    </ListPage>
  );
}
