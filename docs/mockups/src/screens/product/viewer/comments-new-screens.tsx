import type { Viewport } from "@mokly/mokly";

import { draftText, pickedPart } from "../../../fixtures/comment-places";
import { openThreads } from "../../../fixtures/comments";

import { NewComposer } from "./comments-composer";
import { newPath, threadPath } from "./comments-destinations";
import { ListBody, ThreadList } from "./comments-list";
import { openLinks } from "./comments-list-screens";
import { CommentsPage } from "./comments-page";
import { ListHead } from "./comments-panel";

/**
 * The start of a thread, in the order Cal takes it: a comment on the whole
 * screen, the pick of a part, the composer on the picked part, and the
 * comment while it posts. The list of the open threads stays above the
 * composer throughout.
 */

/** The list above each composer, with its rows. */
const list = (
  <ListBody filter="open">
    <ThreadList threads={openThreads} links={openLinks} />
  </ListBody>
);

/** Cal writes a comment on the whole screen, which needs no pick. */
export function CommentsNewScreen({ viewport }: { viewport: Viewport }) {
  return (
    <CommentsPage
      viewport={viewport}
      screen={newPath}
      head={<ListHead />}
      body={list}
      foot={
        <NewComposer
          text="Could Home link to the changelog?"
          pickTo={newPath + "/pick"}
          commentTo={threadPath + "/screen"}
        />
      }
      pins={openThreads}
    />
  );
}

/**
 * Pick a part runs: the prompt at the top of the stage says what to do,
 * with Cancel. A phone's panel steps aside, so the stage shows to pick.
 */
export function CommentsPickScreen({ viewport }: { viewport: Viewport }) {
  return (
    <CommentsPage
      viewport={viewport}
      screen={newPath + "/pick"}
      head={<ListHead />}
      body={list}
      foot={<NewComposer picking pickTo={newPath} />}
      pins={openThreads}
      picking={{ cancelTo: newPath }}
    />
  );
}

/**
 * Cal picked the first card's heading: "Comment on" offers the screen, the
 * card and the heading, with the card chosen, and the draft's pin marks it.
 */
export function CommentsPartScreen({ viewport }: { viewport: Viewport }) {
  return (
    <CommentsPage
      viewport={viewport}
      screen={newPath + "/part"}
      head={<ListHead />}
      body={list}
      foot={
        <NewComposer
          text={draftText}
          target={pickedPart}
          pickTo={newPath + "/pick"}
          commentTo={newPath + "/posting"}
        />
      }
      pins={openThreads}
      draft={pickedPart.instance}
    />
  );
}

/** Comment posts: the field keeps the text, disabled, and Comment works. */
export function CommentsPostingScreen({ viewport }: { viewport: Viewport }) {
  return (
    <CommentsPage
      viewport={viewport}
      screen={newPath + "/posting"}
      head={<ListHead />}
      body={list}
      foot={<NewComposer text={draftText} target={pickedPart} posting />}
      pins={openThreads}
      draft={pickedPart.instance}
    />
  );
}
