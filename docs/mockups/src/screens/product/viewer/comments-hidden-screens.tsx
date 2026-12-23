import type { Viewport } from "@mokly/mokly";

import { headingThread, openThreads } from "../../../fixtures/comments";

import { hiddenPath } from "./comments-destinations";
import { ThreadList } from "./comments-list";
import { ListPage, openLinks } from "./comments-list-screens";
import { commentsStage } from "./comments-places";
import { OpenThreadPage } from "./comments-thread-page";

// status: "ahead" (comments)

/**
 * The threads of Home while the stage hides the desktop views: on a desktop
 * the reader turned Desktop off in the Frames filter, and a phone shows one
 * mobile frame. A pin shows only on the view where its thread started, so
 * Alex's thread on the desktop heading has none, and its row marks its view
 * as hidden.
 */

/** The stage of each drawing, which hides the desktop views. */
const hiddenStage = (viewport: Viewport) => commentsStage(viewport, "desktop");

/** The list: the heading's row carries the hidden mark beside its view. */
export function CommentsHiddenScreen({ viewport }: { viewport: Viewport }) {
  const stage = hiddenStage(viewport);
  return (
    <ListPage
      viewport={viewport}
      screen={hiddenPath}
      stage={stage}
      pins={openThreads}
    >
      <ThreadList
        threads={openThreads}
        stage={stage}
        links={{ ...openLinks, heading: hiddenPath + "/thread" }}
      />
    </ListPage>
  );
}

/**
 * The heading's thread open: the stage keeps its view, and the note under
 * the heading says This view is hidden., with Show it, which shows the
 * thread's view and moves the stage to its frame.
 */
export function CommentsHiddenThreadScreen({
  viewport,
}: {
  viewport: Viewport;
}) {
  return (
    <OpenThreadPage
      viewport={viewport}
      screen={hiddenPath + "/thread"}
      stage={hiddenStage(viewport)}
      thread={headingThread}
      pins={openThreads}
    />
  );
}
