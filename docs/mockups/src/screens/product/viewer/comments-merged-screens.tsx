import type { Viewport } from "@mokly/mokly";

import { heroThread, openThreads } from "../../../fixtures/comments";

import { mergedPath, pullRequestPath } from "./comments-destinations";
import { ListBody, ThreadList } from "./comments-list";
import { CommentsPage } from "./comments-page";
import { ListHead } from "./comments-panel";
import { OpenThreadPage, ReadOnlyLine } from "./comments-thread-page";

/**
 * The comments of pull request #1 after it merged: the threads stay on it,
 * read-only. The list draws no composer, and an open thread draws no
 * Resolve, no Reply, and no Edit or Delete on Cal's own reply.
 */

/** The list, with the read-only line in the composer's place. */
export function CommentsMergedScreen({ viewport }: { viewport: Viewport }) {
  return (
    <CommentsPage
      viewport={viewport}
      screen={mergedPath}
      head={<ListHead closeTo={pullRequestPath} />}
      body={
        <ListBody filter="open">
          <ThreadList
            threads={openThreads}
            links={{ hero: mergedPath + "/thread" }}
          />
        </ListBody>
      }
      foot={<ReadOnlyLine />}
      pins={openThreads}
      pullRequest
    />
  );
}

/** The hero's thread, read-only. */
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
      pullRequest
    />
  );
}
