import type { ReactNode } from "react";

import { PlainList } from "@mokly/ui/plain-list";

import { Action } from "../../components/action";
import { StatusBadge } from "../../components/controls";
import type { Comment, CommentThread } from "../../data/comments";
import { RowMenu } from "../../settings/row-menu";

import { CommentText } from "./comment-text";
import { commentCopy, commentMenuName } from "./copy";
import { CommentAvatar, PartLine } from "./part-line";
import { commentPerson } from "./parts";
import type { ThreadPlace } from "./parts";
import { commentTime } from "./time";

/**
 * The open thread's line: the way back to the list, named Comments, and at
 * its end Resolved on a resolved thread, then Resolve or Reopen, which
 * `lifecycle` draws where the reader may change the state.
 */
export function ThreadTop({
  thread,
  onBack,
  lifecycle,
}: {
  thread: CommentThread;
  onBack: () => void;
  lifecycle?: ReactNode;
}) {
  return (
    <div className="fo-comments-line">
      <Action
        label={commentCopy.title}
        icon="back"
        tone="quiet"
        size="sm"
        singleLine
        onPress={onBack}
      />
      <span className="fo-comments-line-end">
        {thread.state === "resolved" && (
          <span className="fo-comments-badge">
            <StatusBadge dot label={commentCopy.resolved} tone="success" />
          </span>
        )}
        {lifecycle}
      </span>
    </div>
  );
}

/**
 * The open thread's head: what it is on, as the thread's heading, with its
 * view, and under it the note that says where the shown publication or the
 * stage has the part, where one applies.
 */
export function ThreadHead({
  thread,
  place,
  note,
}: {
  thread: CommentThread;
  place: ThreadPlace;
  note?: ReactNode;
}) {
  return (
    <div className="fo-comments-head">
      <PartLine thread={thread} place={place} heading />
      {note}
    </div>
  );
}

/** A note under the thread's heading, such as This part may have moved. */
export function PlaceNote({ children }: { children: ReactNode }) {
  return <div className="fo-comments-note">{children}</div>;
}

/** What the reader can do to one comment, which its menu offers. */
export interface CommentChanges {
  /** The comment whose text an edit or a delete question replaces. */
  changing: string | undefined;
  /** What stands in place of that comment's text. */
  editor: ReactNode;
  onEdit: (comment: Comment) => void;
  onDelete: (comment: Comment) => void;
  /** Whether the thread takes no Edit, as a read-only thread does. */
  readOnly: boolean;
}

/** The menu of a comment: Edit when `canEdit`, and Delete when `canDelete`. */
function CommentMenu({
  comment,
  author,
  changes,
}: {
  comment: Comment;
  author: string;
  changes: CommentChanges;
}) {
  const entries = [
    ...(comment.canEdit && !changes.readOnly
      ? [
          {
            id: "edit",
            label: commentCopy.edit,
            onPress: () => changes.onEdit(comment),
          },
        ]
      : []),
    ...(comment.canDelete
      ? [
          {
            id: "delete",
            label: commentCopy.delete,
            danger: true,
            onPress: () => changes.onDelete(comment),
          },
        ]
      : []),
  ];
  if (entries.length === 0) return null;
  return (
    <span className="comment-menu">
      <RowMenu
        label={commentMenuName(author)}
        title={author}
        entries={entries}
      />
    </span>
  );
}

/**
 * One open thread's comments, oldest first, as the registered
 * `content/comment-thread` composition draws them flat: each comment with
 * its author's avatar, name and age, and its text, and a deleted comment as
 * one muted line without its author or its time.
 */
export function ThreadComments({
  thread,
  changes,
  now,
}: {
  thread: CommentThread;
  changes: CommentChanges;
  now: number;
}) {
  return (
    <article
      className="comment-thread comment-thread-flat"
      aria-label="Conversation"
    >
      <PlainList as="ol" className="comment-list">
        {thread.comments.map((comment) => {
          if (comment.deleted)
            return (
              <li key={comment.id} className="comment comment-deleted">
                {commentCopy.deleted}
              </li>
            );
          const person = commentPerson(comment.authorId, comment.authorName);
          const time = commentTime(comment.createdAt, now);
          const changing = changes.changing === comment.id;
          return (
            <li key={comment.id} className="comment" data-comment={comment.id}>
              <CommentAvatar person={person} />
              <div className="comment-body">
                <div className="comment-heading">
                  <span className="comment-author">{person.name}</span>
                  <time
                    className="comment-time"
                    dateTime={time.at}
                    title={time.whole}
                  >
                    {time.label}
                  </time>
                  {!changing && (
                    <CommentMenu
                      comment={comment}
                      author={person.name}
                      changes={changes}
                    />
                  )}
                </div>
                {changing ? (
                  changes.editor
                ) : (
                  <CommentText>{comment.body}</CommentText>
                )}
              </div>
            </li>
          );
        })}
      </PlainList>
    </article>
  );
}

/**
 * The line in the composer's place on a pull request that takes no new
 * comments: merged, or closed without a merge. `above` stands over it, such
 * as the question before a draft that the close left is discarded.
 */
export function ReadOnlyLine({
  state,
  above,
}: {
  state: "merged" | "closed";
  above?: ReactNode;
}) {
  return (
    <>
      {above}
      <p className="fo-comments-read-only">{commentCopy[state]}</p>
    </>
  );
}
