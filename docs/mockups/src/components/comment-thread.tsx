import { Body, Label } from "@firna/ui/typography";

import { ResponsiveMenu } from "../entries/layout/responsive-menu.mockup";
import { Avatar } from "../entries/status/avatar.mockup";
import { Badge } from "../entries/status/badge.mockup";
import { commentCopy, commentMenuName } from "../fixtures/comment-copy";

import { componentInput, componentMetadata } from "./metadata";

/** The entries of a comment's menu: Edit and Delete, or Delete alone. */
const menuEntries = {
  "edit-delete": [
    { id: "edit", label: commentCopy.edit },
    { id: "delete", label: commentCopy.delete, danger: true },
  ],
  delete: [{ id: "delete", label: commentCopy.delete, danger: true }],
} as const;

/** One comment's author: their colour where the thread gives one. */
function CommentFace({
  index,
  initials,
  color,
}: {
  index: number;
  initials: string;
  color: string | undefined;
}) {
  if (color === undefined)
    return (
      <Avatar
        moklyInstance={"comment-avatar-" + String(index)}
        label={initials}
        tone="soft"
        size={24}
        decorative
      />
    );
  return (
    <span
      className="fo-canvas-avatar fo-comment-avatar fo-comment-comment"
      data-person-color={color}
      aria-hidden="true"
    >
      {initials}
    </span>
  );
}

/**
 * One conversation about a screen or a part of it: each comment in the
 * order it was written, with its author's avatar, name and age, and its
 * text under the name. A comment with no text was deleted while replies
 * answer it, so it keeps its place as one muted line without its author or
 * its time. A comment that the reader may change carries the quiet three-dot
 * menu, with Edit and Delete, or with Delete alone. As a card, the thread
 * starts with its status pill, and its own action, such as Resolve, stands
 * beside the pill in the `actions` slot. `flat` draws the conversation alone,
 * where the surface that holds it, such as the Comments tab, draws the
 * state and the action, and its names and texts take that surface's type. The `editor` slot takes the place of the text of
 * the comment that the reader edits or deletes. The reply composer stays
 * outside the thread, where its screen puts it.
 */
export const commentThreadInput = componentInput({
  ...componentMetadata(
    "Comment thread",
    "A screen decision and the conversation behind it.",
  ),
  propSchema: {
    type: "object",
    additionalProperties: false,
    required: ["resolved", "comments"],
    properties: {
      resolved: { type: "boolean" },
      /** The conversation alone, without the card and its head. */
      flat: { type: "boolean" },
      comments: {
        type: "array",
        items: {
          type: "object",
          additionalProperties: false,
          properties: {
            author: { type: "string" },
            initials: { type: "string" },
            /** The author's people colour, such as `blue`. */
            color: { type: "string" },
            /** The short age, such as `2h`. */
            time: { type: "string" },
            /** The whole time, which the age's tooltip gives. */
            whole: { type: "string" },
            /** The time as an ISO 8601 instant, for the `time` element. */
            at: { type: "string" },
            /** The comment's text. Without it, the comment was deleted. */
            text: { type: "string" },
            /** What the reader may do to it, which its menu offers. */
            actions: { enum: ["edit-delete", "delete"] },
            /** Its menu shows open. */
            menuOpen: { type: "boolean" },
            /** The `editor` slot stands in place of its text. */
            editing: { type: "boolean" },
          },
        },
      },
    },
  },
  props: {
    resolved: false,
    comments: [
      {
        author: "Sam",
        initials: "SA",
        time: "2h",
        text: "Could we make the next step clearer?",
      },
    ],
  },
  slots: ["actions", "editor"],
  controls: { resolved: { kind: "boolean" }, flat: { kind: "boolean" } },
  render: ({ resolved, flat, comments, actions, editor }) => (
    <article
      className={
        "comment-thread" + (flat === true ? " comment-thread-flat" : "")
      }
      aria-label="Comment thread"
    >
      {flat !== true && (
        <div className="comment-thread-head">
          <div className="thread-status-layout">
            <Badge
              moklyInstance="thread-status"
              dot
              label={resolved ? commentCopy.resolved : commentCopy.open}
              tone={resolved ? "success" : "neutral"}
            />
          </div>
          {actions}
        </div>
      )}
      <ol className="comment-list">
        {comments.map((comment, index) =>
          comment.text === undefined ? (
            <li key={index} className="comment comment-deleted">
              {commentCopy.deleted}
            </li>
          ) : (
            <li key={index} className="comment">
              <CommentFace
                index={index}
                initials={comment.initials ?? ""}
                color={comment.color}
              />
              <div className="comment-body">
                <div className="comment-heading">
                  {flat === true ? (
                    <span className="comment-author">{comment.author}</span>
                  ) : (
                    <Label>{comment.author}</Label>
                  )}
                  {comment.time !== undefined && (
                    <time
                      className="comment-time"
                      {...(comment.at === undefined
                        ? {}
                        : { dateTime: comment.at })}
                      {...(comment.whole === undefined
                        ? {}
                        : { title: comment.whole })}
                    >
                      {comment.time}
                    </time>
                  )}
                  {comment.actions !== undefined &&
                    comment.editing !== true && (
                      <span className="comment-menu">
                        <ResponsiveMenu
                          moklyInstance={"comment-menu-" + String(index)}
                          accessibilityLabel={commentMenuName(
                            comment.author ?? "",
                          )}
                          title={comment.author ?? ""}
                          entries={menuEntries[comment.actions]}
                          {...(comment.menuOpen === true ? { open: true } : {})}
                        />
                      </span>
                    )}
                </div>
                {comment.editing === true ? (
                  editor
                ) : (
                  <div className="comment-text">
                    {flat === true ? comment.text : <Body>{comment.text}</Body>}
                  </div>
                )}
              </div>
            </li>
          ),
        )}
      </ol>
    </article>
  ),
  variants: [
    {
      slug: "open",
      title: "Open",
      props: {
        resolved: false,
        comments: [
          {
            author: "Sam",
            initials: "SA",
            time: "2h",
            text: "Could we make the next step clearer?",
          },
        ],
      },
    },
    {
      slug: "resolved",
      title: "Resolved",
      props: {
        resolved: true,
        comments: [
          {
            author: "Sam",
            initials: "SA",
            time: "2h",
            text: "The next step reads clearly.",
          },
          {
            author: "Alex",
            initials: "AL",
            time: "1h",
            text: "Ready for review.",
          },
        ],
      },
    },
    {
      slug: "own",
      title: "The reader's own reply",
      props: {
        resolved: false,
        comments: [
          {
            author: "Sam",
            initials: "SA",
            time: "2h",
            text: "Could we make the next step clearer?",
            actions: "delete",
          },
          {
            author: "Cal",
            initials: "CA",
            time: "25m",
            text: "I moved it beside the title.",
            actions: "edit-delete",
          },
        ],
      },
    },
    {
      slug: "deleted",
      title: "A deleted comment with a reply",
      props: {
        resolved: false,
        comments: [
          {},
          {
            author: "Alex",
            initials: "AL",
            time: "1h",
            text: "It reads clearly now.",
          },
        ],
      },
    },
  ],
});
