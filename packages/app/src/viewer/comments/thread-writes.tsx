import { useCallback, useState } from "react";
import type { ReactNode } from "react";

import { asApiError } from "../../api/errors";
import { Action } from "../../components/action";
import { MessageField } from "../../components/message-field";
import { writeFailure } from "../../components/write-failure";
import {
  deleteComment,
  editComment,
  setThreadState,
} from "../../data/comments";
import type { Comment, Thread } from "../../data/comments";
import type { ThreadWatchRead } from "../../data/use-thread-watch";
import { useWrite } from "../../settings/write";
import type { Write } from "../../settings/write";

import type { Drafts } from "./content";
import { commentCopy } from "./copy";
import type { CommentChanges } from "./thread";

/** The writes of an open thread, which a test replaces. */
export interface ThreadCalls {
  setThreadState: typeof setThreadState;
  editComment: typeof editComment;
  deleteComment: typeof deleteComment;
}

const apiCalls: ThreadCalls = { setThreadState, editComment, deleteComment };

/** Whether a write failed because the thread changed since its last read. */
function conflicted(caught: unknown): boolean {
  return asApiError(caught)?.reason === "version-conflict";
}

/** The comment's version as the thread now holds it. */
function versionOf(thread: Thread, commentId: string): number | undefined {
  return thread.comments.find((comment) => comment.id === commentId)?.version;
}

/**
 * The edit of the reader's own comment: its text in the field named Edit
 * comment, then Cancel and Save. After a version conflict, the thread was
 * read again and the field kept the reader's text; the write failure says so
 * above Save.
 */
function EditField(props: {
  text: string;
  onText: (next: string) => void;
  conflict: boolean;
  write: Write;
  onCancel: () => void;
  onSave: () => void;
}) {
  const { write } = props;
  const save = (
    <Action
      label={commentCopy.save}
      tone="primary"
      size="sm"
      write={write}
      operation={commentCopy.savingHeard}
      onPress={props.onSave}
    />
  );
  return (
    <div className="fo-comments-edit">
      <div className="fo-comments-box">
        <MessageField
          name={commentCopy.editField}
          value={props.text}
          onChange={props.onText}
          rows={2}
          disabled={write.working}
        />
      </div>
      <div className="fo-comments-edit-foot">
        <Action
          label={commentCopy.cancel}
          tone="quiet"
          size="sm"
          onPress={props.onCancel}
        />
        {props.conflict
          ? writeFailure(commentCopy.conflict, write.error, save)
          : write.around(save)}
      </div>
    </div>
  );
}

/** The question before a delete, under the comment's text, which stays. */
function DeleteQuestion(props: {
  text: string;
  write: Write;
  onCancel: () => void;
  onDelete: () => void;
}) {
  return (
    <div className="fo-comments-delete">
      <div className="comment-text">{props.text}</div>
      <div className="fo-comments-ask">
        <p className="fo-comments-question">{commentCopy.deleteQuestion}</p>
        <div className="fo-comments-edit-foot">
          <Action
            label={commentCopy.cancel}
            tone="quiet"
            size="sm"
            onPress={props.onCancel}
          />
          {props.write.around(
            <Action
              label={commentCopy.delete}
              tone="danger"
              size="sm"
              write={props.write}
              operation={commentCopy.deletingHeard}
              onPress={props.onDelete}
            />,
          )}
        </div>
      </div>
    </div>
  );
}

/** The key of the draft of a comment's edit. */
function editDraft(commentId: string): string {
  return "edit:" + commentId;
}

type Change =
  | { kind: "edit"; comment: Comment; conflict: boolean }
  | { kind: "delete"; comment: Comment };

/**
 * The writes of one open thread: Resolve and Reopen, the edit and the delete
 * of a comment. On `version-conflict` the thread is read again. An edit keeps
 * the reader's text and says so; a resolve, a reopen or a delete shows the
 * thread as it now is and does not write again. A changed text of an edit is a
 * draft like the composers' text, so the edit is there again when the reader
 * comes back to the thread, and the reader is asked before it goes.
 */
export function useThreadWrites(input: {
  thread: Thread;
  watch: Pick<ThreadWatchRead, "put" | "putComment" | "refreshThread">;
  drafts: Pick<Drafts, "text" | "set">;
  calls?: ThreadCalls;
}): { lifecycle: ReactNode; changes: CommentChanges } {
  const { thread, watch, drafts, calls = apiCalls } = input;
  const [change, setChange] = useState<Change | undefined>(() => {
    const comment = thread.comments.find(
      ({ id }) => drafts.text(editDraft(id)) !== "",
    );
    return comment && { kind: "edit", comment, conflict: false };
  });
  const end = useCallback(() => setChange(undefined), []);
  /** Whether the reader emptied the edit's field, which leaves no draft. */
  const [emptied, setEmptied] = useState(false);
  const lifecycle = useWrite(() => undefined, true);
  const edit = useWrite(end, true);
  const remove = useWrite(end, true);
  const { refreshThread } = watch;
  const readAgain = useCallback(
    (caught: unknown) => {
      if (conflicted(caught)) void refreshThread(thread.id);
    },
    [refreshThread, thread.id],
  );

  const resolved = thread.state === "resolved";
  const changeState = () =>
    void lifecycle.run(async () => {
      try {
        const next = await calls.setThreadState(thread.id, {
          state: resolved ? "open" : "resolved",
          version: thread.version,
        });
        watch.put(next);
      } catch (caught) {
        readAgain(caught);
        if (!conflicted(caught)) throw caught;
      }
    });
  const save = (comment: Comment, text: string) =>
    void edit.run(async () => {
      try {
        const saved = await calls.editComment(comment.id, {
          body: text,
          version: versionOf(thread, comment.id) ?? comment.version,
        });
        drafts.set(editDraft(comment.id), "");
        await watch.putComment(thread.id, saved);
      } catch (caught) {
        if (conflicted(caught))
          setChange({ kind: "edit", comment, conflict: true });
        readAgain(caught);
        throw caught;
      }
    });
  const erase = (comment: Comment) =>
    void remove.run(async () => {
      try {
        await calls.deleteComment(comment.id, {
          version: versionOf(thread, comment.id) ?? comment.version,
        });
        await refreshThread(thread.id);
      } catch (caught) {
        readAgain(caught);
        if (!conflicted(caught)) throw caught;
        end();
      }
    });

  let editor: ReactNode = undefined;
  if (change?.kind === "edit") {
    const { comment, conflict } = change;
    const draft = editDraft(comment.id);
    const text = emptied ? "" : drafts.text(draft) || comment.body;
    editor = (
      <EditField
        text={text}
        onText={(next) => {
          setEmptied(next === "");
          drafts.set(draft, next === comment.body ? "" : next);
        }}
        conflict={conflict}
        write={edit}
        onCancel={() => {
          drafts.set(draft, "");
          end();
        }}
        onSave={() => save(comment, text)}
      />
    );
  }
  if (change?.kind === "delete")
    editor = (
      <DeleteQuestion
        text={change.comment.body}
        write={remove}
        onCancel={end}
        onDelete={() => erase(change.comment)}
      />
    );
  const readOnly = thread.readOnly !== null;
  return {
    lifecycle:
      thread.canResolve && !readOnly
        ? lifecycle.around(
            <Action
              label={resolved ? commentCopy.reopen : commentCopy.resolve}
              {...(resolved ? {} : { icon: "resolve" as const })}
              tone="secondary"
              size="sm"
              singleLine
              write={lifecycle}
              operation={
                resolved
                  ? commentCopy.reopeningHeard
                  : commentCopy.resolvingHeard
              }
              onPress={changeState}
            />,
          )
        : undefined,
    changes: {
      changing: change?.comment.id,
      editor,
      onEdit: (comment) => {
        edit.clearError();
        setEmptied(false);
        setChange({ kind: "edit", comment, conflict: false });
      },
      onDelete: (comment) => {
        remove.clearError();
        setChange({ kind: "delete", comment });
      },
      readOnly,
    },
  };
}
