import type { Viewport } from "@mokly/mokly";

import { heroThread, openThreads } from "../../../fixtures/comments";

import { ReadOnlyLine } from "./comments-composer";
import { mergedPath } from "./comments-destinations";
import { ThreadList } from "./comments-list";
import { ListPage } from "./comments-list-screens";
import { commentsStage } from "./comments-places";
import { OpenThreadPage } from "./comments-thread-page";

// status: "ahead" (comments)

/**
 * The comments of pull request #1 once it takes no new comments, after it
 * merged or closed: the threads stay on it, read-only. The list draws the
 * line of the pull request's state in the composer's place, so there is no
 * new thread and no pick, and an open thread draws no Resolve, no Reply and
 * no Edit, with Delete alone in each comment's menu.
 */

/** The list of a pull request that takes no new comments. */
function ReadOnlyList({
  viewport,
  screen,
  state,
}: {
  viewport: Viewport;
  screen: string;
  state: "merged" | "closed";
}) {
  const stage = commentsStage(viewport);
  return (
    <ListPage
      viewport={viewport}
      screen={screen}
      stage={stage}
      pins={openThreads}
      foot={<ReadOnlyLine state={state} />}
      pullRequest
    >
      <ThreadList
        threads={openThreads}
        stage={stage}
        links={{ hero: mergedPath + "/thread" }}
      />
    </ListPage>
  );
}

/** The merged pull request's list, with the merged line. */
export function CommentsMergedScreen({ viewport }: { viewport: Viewport }) {
  return (
    <ReadOnlyList viewport={viewport} screen={mergedPath} state="merged" />
  );
}

/** The pull request closed without a merge: the closed line. */
export function CommentsClosedPullScreen({ viewport }: { viewport: Viewport }) {
  return (
    <ReadOnlyList
      viewport={viewport}
      screen={mergedPath + "/closed"}
      state="closed"
    />
  );
}

/** The hero's thread on the merged pull request, read-only. */
export function CommentsMergedThreadScreen({
  viewport,
}: {
  viewport: Viewport;
}) {
  return (
    <OpenThreadPage
      viewport={viewport}
      screen={mergedPath + "/thread"}
      thread={heroThread}
      pins={openThreads}
      readOnly="merged"
    />
  );
}
