import type { ReactNode } from "react";

import { TextButton } from "@mokly/ui/text-button";

import { Action } from "../../components/action";
import { CommentGlyph } from "../../components/comment-icons";
import type { Thread } from "../../data/comments";
import { publicationPath } from "../../navigation/paths";

import { commentCopy } from "./copy";
import type { ThreadPlace } from "./parts";
import { PlaceNote } from "./thread";

/** The origin publication of a thread, at its screen and view. */
export function originalHref(
  project: { workspaceSlug: string; slug: string },
  thread: Thread,
): string {
  const { anchor } = thread;
  const query = new URLSearchParams({
    catalogueScreen: anchor.screenPath,
    viewport: anchor.viewport,
    scheme: anchor.colorScheme,
  });
  return (
    publicationPath(project.workspaceSlug, project.slug, anchor.publicationId) +
    "?" +
    query.toString()
  );
}

/**
 * The note under an open thread's heading that says where the shown
 * publication or the stage has its part: that the part may have moved, that
 * it is not in this publication, with View original, that the original
 * publication expired, or that the stage hides its view, with Show it. A
 * place that the viewer does not know gives no note.
 */
export function placeNote(input: {
  thread: Thread;
  place: ThreadPlace;
  onViewOriginal: () => void;
  onShowView: () => void;
}): ReactNode {
  switch (input.place) {
    case "guess":
      return (
        <PlaceNote>
          <CommentGlyph name="guess" size={14} />
          <span>{commentCopy.guessLine}</span>
        </PlaceNote>
      );
    case "away":
      return (
        <PlaceNote>
          <span>{commentCopy.away}</span>
          <Action
            label={commentCopy.viewOriginal}
            icon="history"
            tone="secondary"
            size="sm"
            singleLine
            onPress={input.onViewOriginal}
          />
        </PlaceNote>
      );
    case "expired":
      return (
        <PlaceNote>
          <span>{commentCopy.expired}</span>
        </PlaceNote>
      );
    case "hidden":
      return (
        <PlaceNote>
          <span>{commentCopy.hiddenView}</span>
          <TextButton onClick={input.onShowView}>
            {commentCopy.showView}
          </TextButton>
        </PlaceNote>
      );
    default:
      return undefined;
  }
}
