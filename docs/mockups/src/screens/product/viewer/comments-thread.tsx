import { Body } from "@firna/ui/typography";
import type { ReactNode } from "react";

import { CommentThread } from "../../../entries/content/comment-thread.mockup";
import { WriteFailure } from "../../../entries/status/write-failure.mockup";
import { commentCopy } from "../../../fixtures/comment-copy";
import type { DrawnThread } from "../../../fixtures/comments";
import { commentPeople } from "../../../fixtures/comments";
import { failureReference } from "../../../fixtures/product-states";
import { Action } from "../page-parts";

import { MessageField } from "./agent-composer";

/**
 * An open thread in the comments panel: the registered `content/comment-thread`
 * with its status pill and Resolve or Reopen beside it, its comments, and
 * the reader's own comment with Edit and Delete. Cal is the reader, so his
 * comments are his own. An edit or a delete stands in place of the text of
 * the comment that it changes.
 */

/** What the reader does to their own comment in the drawing. */
export type OwnChange =
  { kind: "edit"; conflict?: boolean } | { kind: "delete" };

/** The registered thread's comments, from the drawn thread. */
function threadComments(thread: DrawnThread, change?: OwnChange) {
  return thread.comments.map((comment) => {
    if ("deleted" in comment) return {};
    const own = comment.author.name === commentPeople.cal.name;
    return {
      author: comment.author.name,
      initials: comment.author.initials,
      time: comment.time.label,
      whole: comment.time.whole,
      at: comment.time.at,
      text: comment.text,
      ...(own ? { own: true } : {}),
      ...(own && change !== undefined ? { editing: true } : {}),
    };
  });
}

/** The text of the reader's own comment, which an edit starts from. */
function ownText(thread: DrawnThread): string {
  for (const comment of thread.comments)
    if (
      !("deleted" in comment) &&
      comment.author.name === commentPeople.cal.name
    )
      return comment.text;
  return "";
}

/**
 * The edit of the reader's own comment: its text in the field, then Cancel
 * and Save. After a version conflict, the thread was read again and the
 * field kept the reader's text; the shared fragment says so above Save.
 */
function EditField({ text, conflict }: { text: string; conflict: boolean }) {
  const save = (
    <Action
      instance="comments-edit-save"
      label={commentCopy.save}
      tone="primary"
      size="sm"
    />
  );
  return (
    <div className="fo-comments-edit">
      <div className="fo-comments-box">
        <MessageField
          instance="comments-edit-field"
          labelId="mkc-comments-edit-field"
          name={commentCopy.editField}
          value={text}
          rows={2}
        />
      </div>
      <div className="fo-comments-edit-foot">
        <Action
          instance="comments-edit-cancel"
          label={commentCopy.cancel}
          tone="quiet"
          size="sm"
        />
        {conflict ? (
          <WriteFailure
            moklyInstance="comments-edit-conflict"
            cause={commentCopy.conflict}
            reference={failureReference}
            control={save}
          />
        ) : (
          save
        )}
      </div>
    </div>
  );
}

/**
 * The question before a delete: the comment's text stays, so the reader
 * sees what goes, with Cancel and Delete under the question.
 */
function DeleteQuestion({ text }: { text: string }) {
  return (
    <div className="fo-comments-delete">
      <div className="comment-text">
        <Body>{text}</Body>
      </div>
      <p className="fo-comments-question">{commentCopy.deleteQuestion}</p>
      <div className="fo-comments-edit-foot">
        <Action
          instance="comments-delete-cancel"
          label={commentCopy.cancel}
          tone="quiet"
          size="sm"
        />
        <Action
          instance="comments-delete-confirm"
          label={commentCopy.delete}
          tone="danger"
          size="sm"
        />
      </div>
    </div>
  );
}

/**
 * Resolve on an open thread and Reopen on a resolved one, each leading to
 * the drawing of the thread in the other state.
 */
function LifecycleAction({ resolved, to }: { resolved: boolean; to?: string }) {
  return (
    <Action
      instance="comments-lifecycle"
      label={resolved ? commentCopy.reopen : commentCopy.resolve}
      tone="secondary"
      size="sm"
      {...(to === undefined ? {} : { to })}
    />
  );
}

/**
 * One open thread. `readOnly` draws it without Resolve and without the
 * reader's Edit and Delete, as on a merged pull request; `lifecycleTo` is
 * the drawing that Resolve or Reopen leads to.
 */
export function ThreadView({
  thread,
  change,
  readOnly = false,
  lifecycleTo,
}: {
  thread: DrawnThread;
  change?: OwnChange;
  readOnly?: boolean;
  lifecycleTo?: string;
}) {
  const comments = threadComments(thread, change).map((comment) =>
    readOnly ? { ...comment, own: false } : comment,
  );
  let editor: ReactNode = undefined;
  if (change?.kind === "edit")
    editor = (
      <EditField text={ownText(thread)} conflict={change.conflict === true} />
    );
  if (change?.kind === "delete")
    editor = <DeleteQuestion text={ownText(thread)} />;
  return (
    <CommentThread
      moklyInstance={"comments-thread-" + thread.id}
      resolved={thread.resolved}
      comments={comments}
      {...(readOnly
        ? {}
        : {
            actions: (
              <LifecycleAction
                resolved={thread.resolved}
                {...(lifecycleTo === undefined ? {} : { to: lifecycleTo })}
              />
            ),
          })}
      {...(editor === undefined ? {} : { editor })}
    />
  );
}
