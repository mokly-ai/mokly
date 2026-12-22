import type { Viewport } from "@mokly/mokly";

import { heroThread, openThreads } from "../../../fixtures/comments";

import { ReplyComposer } from "./comments-composer";
import { ownPath, refusedPath } from "./comments-destinations";
import { OpenThreadPage } from "./comments-thread-page";

// status: "ahead" (comments)

/**
 * Cal's changes to his own reply on the hero's thread, and the writes of a
 * reply: the edit, the question before a delete, a version conflict on
 * Save, his reply's open menu, a reply that Mokly refused, and a reply while
 * it posts.
 */

/** The reply that Cal writes on the hero's thread. */
const replyText = "Full width ships with the next publication.";

/** Cal edits his reply: its text in the field, with Cancel and Save. */
export function CommentsEditScreen({ viewport }: { viewport: Viewport }) {
  return (
    <OpenThreadPage
      viewport={viewport}
      screen={ownPath}
      thread={heroThread}
      pins={openThreads}
      change={{ kind: "edit" }}
    />
  );
}

/** Delete asks first, in place, under the text that goes. */
export function CommentsDeleteScreen({ viewport }: { viewport: Viewport }) {
  return (
    <OpenThreadPage
      viewport={viewport}
      screen={ownPath + "/delete"}
      thread={heroThread}
      pins={openThreads}
      change={{ kind: "delete" }}
    />
  );
}

/**
 * The thread changed while Cal edited: the app read it again, kept his
 * text in the field, and says so above Save.
 */
export function CommentsConflictScreen({ viewport }: { viewport: Viewport }) {
  return (
    <OpenThreadPage
      viewport={viewport}
      screen={ownPath + "/conflict"}
      thread={heroThread}
      pins={openThreads}
      change={{ kind: "edit", conflict: true }}
    />
  );
}

/** Cal opened the menu of his own reply: Edit, and Delete. */
export function CommentsMenuScreen({ viewport }: { viewport: Viewport }) {
  return (
    <OpenThreadPage
      viewport={viewport}
      screen={ownPath + "/menu"}
      thread={heroThread}
      pins={openThreads}
      change={{ kind: "menu" }}
    />
  );
}

/** Mokly refused Cal's reply: the field keeps it, over Try again. */
export function CommentsReplyRefusedScreen({
  viewport,
}: {
  viewport: Viewport;
}) {
  return (
    <OpenThreadPage
      viewport={viewport}
      screen={refusedPath}
      thread={heroThread}
      pins={openThreads}
      reply={<ReplyComposer text={replyText} write="refused" />}
    />
  );
}

/** Cal's reply posts: the field keeps it, disabled, and Reply works. */
export function CommentsReplySendingScreen({
  viewport,
}: {
  viewport: Viewport;
}) {
  return (
    <OpenThreadPage
      viewport={viewport}
      screen={refusedPath + "/sending"}
      thread={heroThread}
      pins={openThreads}
      reply={<ReplyComposer text={replyText} write="sending" />}
    />
  );
}
