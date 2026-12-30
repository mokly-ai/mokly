import { Action } from "../../components/action";
import { Choice } from "../../components/controls";
import {
  createCommentThread,
  deleteComment,
  editComment,
  replyToCommentThread,
  setCommentThreadState,
} from "../../data/comments";
import type { CommentThreadAnchor } from "../../data/comments";

import type { CommentCalls, NewThreadInput } from "./content";
import { commentCopy, screenField } from "./copy";
import { partName } from "./parts";
import type { CommentPick, PickChoice } from "./pick";

/** The writes of the Comments tab against the API. */
export const apiCalls: CommentCalls = {
  createCommentThread,
  replyToCommentThread,
  setCommentThreadState,
  editComment,
  deleteComment,
};

/**
 * The composer of a new thread, from the pick of a part. Without a pick the
 * field says "Comment on" with the title of the screen, and the thread starts
 * on the screen. After a pick, "Comment on" chooses the part, and the field
 * says "Add a comment". Where the viewer gives no pick, as on a document
 * entry, the composer offers no Pick a part.
 */
export function newThreadParts(input: {
  pick: CommentPick;
  pickable: boolean;
  screenTitle: string;
  screenAnchor: () => CommentThreadAnchor;
}): NewThreadInput {
  const { pick } = input;
  const { picked } = pick;
  const options: { label: string; value: PickChoice }[] =
    picked === undefined
      ? []
      : [
          { label: commentCopy.screen, value: "screen" },
          ...(picked.instance === undefined
            ? []
            : [
                {
                  label: partName(picked.instance.part),
                  value: "instance" as const,
                },
              ]),
          { label: partName(picked.element.part), value: "element" },
        ];
  return {
    name:
      picked === undefined
        ? screenField(input.screenTitle)
        : commentCopy.partField,
    part: pick.anchor,
    screenAnchor: input.screenAnchor,
    waiting: pick.pending,
    choice:
      picked === undefined ? undefined : (
        <Choice
          label={commentCopy.on}
          field
          compact
          value={pick.choice}
          options={options}
          onChange={pick.choose}
        />
      ),
    pick: input.pickable ? (
      <Action
        label={commentCopy.pick}
        icon="pick"
        tone="quiet"
        size="sm"
        singleLine
        pressed={pick.picking}
        onPress={pick.picking ? pick.cancel : pick.start}
      />
    ) : undefined,
    onPosted: pick.clear,
  };
}
