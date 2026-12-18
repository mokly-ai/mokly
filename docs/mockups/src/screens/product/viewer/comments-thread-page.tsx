import type { ReactNode } from "react";

import type { Viewport } from "@mokly/mokly";

import { commentCopy } from "../../../fixtures/comment-copy";
import type { DrawnThread } from "../../../fixtures/comments";

import { ReplyComposer } from "./comments-composer";
import { mergedPath, pullRequestPath } from "./comments-destinations";
import { CommentsPage } from "./comments-page";
import { ThreadHead } from "./comments-panel";
import { ThreadView } from "./comments-thread";
import type { OwnChange } from "./comments-thread";

/**
 * The line in the composer's place on a merged pull request: why there is
 * no Reply and no new thread.
 */
export function ReadOnlyLine() {
  return <p className="fo-comments-read-only">{commentCopy.readOnly}</p>;
}

/**
 * One thread open in the panel: its head, the thread, and the reply
 * composer at the foot, or the read-only line on a merged pull request.
 * The stage moves to the frame of the thread's part, whose pin draws
 * selected among the pins of the list it came from.
 */
export function OpenThreadPage({
  viewport,
  screen,
  thread,
  pins,
  change,
  place,
  reply,
  pullRequest = false,
  lifecycleTo,
}: {
  viewport: Viewport;
  screen: string;
  thread: DrawnThread;
  /** The threads of the list that the thread came from, with their pins. */
  pins: readonly DrawnThread[];
  change?: OwnChange;
  /** The line under the thread's heading that says where its part is. */
  place?: ReactNode;
  /** The reply composer, when it is not the one at rest. */
  reply?: ReactNode;
  /** The merged pull request's thread, which is read-only. */
  pullRequest?: boolean;
  /** The drawing that Resolve or Reopen leads to. */
  lifecycleTo?: string;
}) {
  return (
    <CommentsPage
      viewport={viewport}
      screen={screen}
      head={
        <ThreadHead
          part={thread.part}
          {...(place === undefined ? {} : { place })}
          {...(pullRequest
            ? { backTo: mergedPath, closeTo: pullRequestPath }
            : {})}
        />
      }
      body={
        <ThreadView
          thread={thread}
          readOnly={pullRequest}
          {...(change === undefined ? {} : { change })}
          {...(lifecycleTo === undefined ? {} : { lifecycleTo })}
        />
      }
      foot={pullRequest ? <ReadOnlyLine /> : (reply ?? <ReplyComposer />)}
      pins={pins}
      selected={thread}
      pullRequest={pullRequest}
    />
  );
}
