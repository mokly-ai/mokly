import type { ReactNode } from "react";

import type { Viewport } from "@mokly/mokly";

import { draftText, pickedPart } from "../../../fixtures/comment-places";
import { openThreads } from "../../../fixtures/comments";

import { DiscardQuestion, NewComposer } from "./comments-composer";
import { newPath, threadPath } from "./comments-destinations";
import { ThreadList } from "./comments-list";
import { ListPage, openLinks } from "./comments-list-screens";
import { commentsStage } from "./comments-places";

// status: "ahead" (comments)

/**
 * The start of a thread, in the order Cal takes it: a comment on the whole
 * screen, the pick of a part, the composer on the picked part, the comment
 * while it posts, and the question when he leaves the screen with a draft.
 * The list of the open threads stays above the composer throughout.
 */

/** One drawing of the list with a composer of its own at the foot. */
function NewThreadPage({
  viewport,
  screen,
  composer,
  picking,
  draft = false,
}: {
  viewport: Viewport;
  screen: string;
  composer: ReactNode;
  picking?: string;
  /** Whether the draft's pin marks the picked part. */
  draft?: boolean;
}) {
  const stage = commentsStage(viewport);
  return (
    <ListPage
      viewport={viewport}
      screen={screen}
      stage={stage}
      pins={openThreads}
      foot={composer}
      {...(picking === undefined ? {} : { picking })}
      {...(draft ? { draft: pickedPart(viewport).instance } : {})}
    >
      <ThreadList threads={openThreads} stage={stage} links={openLinks} />
    </ListPage>
  );
}

/** Cal writes a comment on the whole screen, which needs no pick. */
export function CommentsNewScreen({ viewport }: { viewport: Viewport }) {
  return (
    <NewThreadPage
      viewport={viewport}
      screen={newPath}
      composer={
        <NewComposer
          text="Could Home link to the changelog?"
          pickTo={newPath + "/pick"}
          postTo={threadPath + "/screen"}
        />
      }
    />
  );
}

/**
 * Pick a part runs: Pick a part draws pressed, and the prompt in the bar's
 * centre says what to do, with Cancel. A phone's sheet closes, so the stage
 * shows to pick, with the pins over it.
 */
export function CommentsPickScreen({ viewport }: { viewport: Viewport }) {
  return (
    <NewThreadPage
      viewport={viewport}
      screen={newPath + "/pick"}
      composer={<NewComposer picking pickTo={newPath} />}
      picking={newPath}
    />
  );
}

/**
 * Cal picked the first card's heading: "Comment on" offers the screen, the
 * card and the heading, with the card chosen, and the draft's pin marks it.
 */
export function CommentsPartScreen({ viewport }: { viewport: Viewport }) {
  return (
    <NewThreadPage
      viewport={viewport}
      screen={newPath + "/part"}
      composer={
        <NewComposer
          text={draftText}
          target={pickedPart(viewport)}
          pickTo={newPath + "/pick"}
          postTo={newPath + "/posting"}
        />
      }
      draft
    />
  );
}

/** Post comment posts: the field keeps the text, disabled, and it works. */
export function CommentsPostingScreen({ viewport }: { viewport: Viewport }) {
  return (
    <NewThreadPage
      viewport={viewport}
      screen={newPath + "/posting"}
      composer={
        <NewComposer
          text={draftText}
          target={pickedPart(viewport)}
          write="sending"
        />
      }
      draft
    />
  );
}

/**
 * Cal chose another screen while his draft on the card was not sent: the
 * tab asks first, over the composer, which keeps the draft.
 */
export function CommentsDiscardScreen({ viewport }: { viewport: Viewport }) {
  return (
    <NewThreadPage
      viewport={viewport}
      screen={newPath + "/discard"}
      composer={
        <NewComposer
          text={draftText}
          target={pickedPart(viewport)}
          above={<DiscardQuestion />}
        />
      }
      draft
    />
  );
}
