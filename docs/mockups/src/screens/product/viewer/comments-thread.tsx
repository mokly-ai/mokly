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

// status: "ahead" (comments)

/**
 * An open thread in the Comments tab: the registered `content/comment-thread`
 * laid flat, with its comments oldest first. Cal is the reader, an owner,
 * so each comment that is not deleted carries the quiet three-dot menu: Edit
 * and Delete on his own, Delete alone on another's, and Delete alone on each
 * comment of a read-only thread. An edit or a delete stands in place of the
 * text of the comment that it changes.
 */

/** What the reader does to his own comment in the drawing. */
export type OwnChange =
  { kind: "edit"; conflict?: boolean } | { kind: "delete" } | { kind: "menu" };

/** Whether Cal wrote a comment. */
const byReader = (name: string) => name === commentPeople.cal.name;

/** The registered thread's comments, from the drawn thread. */
function threadComments(
  thread: DrawnThread,
  readOnly: boolean,
  change?: OwnChange,
) {
  return thread.comments.map((comment) => {
    if ("deleted" in comment) return {};
    const own = byReader(comment.author.name);
    const changing = own && change !== undefined && change.kind !== "menu";
    return {
      author: comment.author.name,
      initials: comment.author.initials,
      color: comment.author.color,
      time: comment.time.label,
      whole: comment.time.whole,
      at: comment.time.at,
      text: comment.text,
      actions:
        own && !readOnly ? ("edit-delete" as const) : ("delete" as const),
      ...(own && change?.kind === "menu" ? { menuOpen: true } : {}),
      ...(changing ? { editing: true } : {}),
    };
  });
}

/** The text of the reader's own comment, which an edit starts from. */
function ownText(thread: DrawnThread): string {
  for (const comment of thread.comments)
    if (!("deleted" in comment) && byReader(comment.author.name))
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
 * sees what goes, with the question and Cancel and Delete under it.
 */
function DeleteQuestion({ text }: { text: string }) {
  return (
    <div className="fo-comments-delete">
      <div className="comment-text">
        <Body>{text}</Body>
      </div>
      <div className="fo-comments-ask">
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
    </div>
  );
}

/**
 * One open thread's comments. `readOnly` leaves Delete alone in each menu,
 * as on a pull request that takes no new comments.
 */
export function ThreadView({
  thread,
  change,
  readOnly = false,
}: {
  thread: DrawnThread;
  change?: OwnChange;
  readOnly?: boolean;
}) {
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
      flat
      comments={threadComments(thread, readOnly, change)}
      {...(editor === undefined ? {} : { editor })}
    />
  );
}
