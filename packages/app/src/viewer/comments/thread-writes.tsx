import { useCallback, useEffect, useState } from "react";
import type { ReactNode, RefObject } from "react";

import { asApiError } from "../../api/errors";
import { Action } from "../../components/action";
import {
  deleteComment,
  editComment,
  setCommentThreadState,
} from "../../data/comments";
import type { Comment, CommentThread } from "../../data/comments";
import type { ThreadWatchRead } from "../../data/use-comment-thread-watch";
import { useWrite } from "../../settings/write";

import { DeleteQuestion, EditField } from "./change-fields";
import { commentCopy } from "./copy";
import { changedEdit, editOf } from "./drafts";
import type { Drafts } from "./drafts";
import { useFocusHandoff } from "./focus";
import type { CommentChanges } from "./thread";

/** The writes of an open thread, which a test replaces. */
export interface ThreadCalls {
  setCommentThreadState: typeof setCommentThreadState;
  editComment: typeof editComment;
  deleteComment: typeof deleteComment;
}

const apiCalls: ThreadCalls = {
  setCommentThreadState,
  editComment,
  deleteComment,
};

/** Whether a write failed because the thread changed since its last read. */
function conflicted(caught: unknown): boolean {
  return asApiError(caught)?.reason === "version-conflict";
}

type Change =
  { kind: "edit"; comment: Comment } | { kind: "delete"; comment: Comment };

/** Whether the comment of an open edit was deleted, which ends the edit. */
function editGone(thread: CommentThread, change: Change | undefined): boolean {
  if (change?.kind !== "edit") return false;
  const known = thread.comments.find(({ id }) => id === change.comment.id);
  return known === undefined || known.deleted;
}

/**
 * The writes of one open thread: Resolve and Reopen, the edit and the delete
 * of a comment. An edit and a delete send the version of the comment that the
 * reader saw when they started, so a newer text is a conflict. On
 * `version-conflict` the thread is read again. An edit then keeps the reader's
 * text and says so, also when the reader leaves the thread and comes back, and
 * a second Save changes the text that the read gave. A
 * resolve, a reopen or a delete shows the thread as it now is and does not
 * write again. A changed edit is a draft like the composers' text, so the edit
 * is there again when the reader comes back to the thread, and the reader is
 * asked before it goes.
 */
export function useThreadWrites(input: {
  thread: CommentThread;
  watch: Pick<ThreadWatchRead, "put" | "startComment" | "refreshThread">;
  drafts: Pick<Drafts, "edit" | "setEdit">;
  calls?: ThreadCalls;
  /** The tab's column, whose controls take a focus that a press lost. */
  column: RefObject<HTMLElement | null>;
}): { lifecycle: ReactNode; changes: CommentChanges } {
  const { thread, watch, drafts, calls = apiCalls } = input;
  const [change, setChange] = useState<Change | undefined>(() => {
    const comment = thread.comments.find(({ id }) =>
      changedEdit(drafts.edit(id)),
    );
    return comment && { kind: "edit", comment };
  });
  const changing = change?.comment.id;
  const focusOn = useFocusHandoff(
    changing === undefined ? "" : change?.kind + changing,
    input.column,
  );
  const end = useCallback(() => {
    focusOn(
      `[data-comment="${changing}"] .comment-menu button`,
      ".fo-comments-line button",
    );
    setChange(undefined);
  }, [focusOn, changing]);
  const draft =
    change?.kind === "edit"
      ? (drafts.edit(change.comment.id) ?? editOf(change.comment))
      : undefined;
  const lifecycle = useWrite(() => undefined, true);
  const edit = useWrite(end, (draft?.text.trim().length ?? 0) > 0);
  const remove = useWrite(end, true);

  const { setEdit } = drafts;
  const gone = editGone(thread, change);
  useEffect(() => {
    if (!gone || changing === undefined) return;
    setEdit(changing, undefined);
    setChange(undefined);
  }, [gone, changing, setEdit]);

  const resolved = thread.state === "resolved";
  const changeState = () =>
    void lifecycle.run(async () => {
      try {
        const next = await calls.setCommentThreadState(thread.id, {
          state: resolved ? "open" : "resolved",
          version: thread.version,
        });
        watch.put(next);
      } catch (caught) {
        if (!conflicted(caught)) throw caught;
        await watch.refreshThread(thread.id);
      }
    });
  const save = (comment: Comment, sent: NonNullable<typeof draft>) =>
    void edit.run(async () => {
      const take = watch.startComment(thread.id);
      try {
        const saved = await calls.editComment(comment.id, {
          body: sent.text,
          version: sent.version,
        });
        drafts.setEdit(comment.id, undefined);
        void take(saved);
      } catch (caught) {
        if (conflicted(caught)) {
          const now = await watch.refreshThread(thread.id);
          const known = now?.comments.find(({ id }) => id === comment.id);
          if (known?.deleted !== true)
            drafts.setEdit(comment.id, {
              ...(known === undefined ? sent : editOf(known)),
              text: sent.text,
              conflict: true,
            });
        }
        throw caught;
      }
    });
  const erase = (comment: Comment) =>
    void remove.run(async () => {
      try {
        await calls.deleteComment(comment.id, { version: comment.version });
      } catch (caught) {
        if (!conflicted(caught)) throw caught;
      }
      await watch.refreshThread(thread.id);
    });

  let editor: ReactNode = undefined;
  if (change?.kind === "edit" && draft !== undefined) {
    const { comment } = change;
    editor = (
      <EditField
        text={draft.text}
        onText={(text) => drafts.setEdit(comment.id, { ...draft, text })}
        conflict={draft.conflict === true}
        write={edit}
        onCancel={() => {
          drafts.setEdit(comment.id, undefined);
          end();
        }}
        onSave={() => save(comment, draft)}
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
      changing,
      editor,
      onEdit: (comment) => {
        edit.clearError();
        focusOn(".fo-comments-edit textarea");
        if (!changedEdit(drafts.edit(comment.id)))
          drafts.setEdit(comment.id, editOf(comment));
        setChange({ kind: "edit", comment });
      },
      onDelete: (comment) => {
        remove.clearError();
        focusOn(".fo-comments-delete button");
        setChange({ kind: "delete", comment });
      },
      readOnly,
    },
  };
}
