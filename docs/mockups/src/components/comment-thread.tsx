import { Body, Label } from "@firna/ui/typography";

import { Avatar } from "../entries/design/avatar.mockup";
import { Badge } from "../entries/design/badge.mockup";
import { Button } from "../entries/design/button.mockup";
import { commentCopy } from "../fixtures/comment-copy";

import { componentInput, componentMetadata } from "./metadata";

/**
 * One conversation about a screen or a part of it: its status pill, then
 * each comment in the order it was written, with its author's avatar, name
 * and age. A comment with no text was deleted while replies answer it, so it
 * keeps its place as one muted line without its author or its text. The
 * reader's own comment carries Edit and Delete. The thread's own action,
 * such as Resolve, stands beside the pill in the `actions` slot, and the
 * `editor` slot takes the place of the text of the comment that the reader
 * edits or deletes, such as the edit field or the delete question. The
 * reply composer stays outside the thread, where its screen puts it.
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
      comments: {
        type: "array",
        items: {
          type: "object",
          additionalProperties: false,
          properties: {
            author: { type: "string" },
            initials: { type: "string" },
            /** The short age, such as `2h`. */
            time: { type: "string" },
            /** The whole time, which the age's tooltip gives. */
            whole: { type: "string" },
            /** The time as an ISO 8601 instant, for the `time` element. */
            at: { type: "string" },
            /** The comment's text. Without it, the comment was deleted. */
            text: { type: "string" },
            /** The reader wrote it, so it carries Edit and Delete. */
            own: { type: "boolean" },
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
  controls: { resolved: { kind: "boolean" } },
  render: ({ resolved, comments, actions, editor }) => (
    <article className="comment-thread" aria-label="Comment thread">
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
      <ol className="comment-list">
        {comments.map((comment, index) =>
          comment.text === undefined ? (
            <li key={index} className="comment comment-deleted">
              {commentCopy.deleted}
            </li>
          ) : (
            <li key={index} className="comment">
              <div className="comment-heading">
                <Avatar
                  moklyInstance={"comment-avatar-" + String(index)}
                  label={comment.initials ?? ""}
                  tone="soft"
                  size={24}
                  decorative
                />
                <Label>{comment.author}</Label>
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
              </div>
              {comment.editing === true ? (
                editor
              ) : (
                <div className="comment-text">
                  <Body>{comment.text}</Body>
                </div>
              )}
              {comment.own === true && comment.editing !== true && (
                <div className="comment-actions">
                  <Button
                    moklyInstance={"comment-edit-" + String(index)}
                    label={commentCopy.edit}
                    tone="quiet"
                    size="sm"
                  />
                  <Button
                    moklyInstance={"comment-delete-" + String(index)}
                    label={commentCopy.delete}
                    tone="quiet"
                    size="sm"
                  />
                </div>
              )}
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
          },
          {
            author: "Cal",
            initials: "CA",
            time: "25m",
            text: "I moved it beside the title.",
            own: true,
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
