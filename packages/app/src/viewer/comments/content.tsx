import { useRef } from "react";
import type { ReactNode } from "react";

import type {
  createCommentThread,
  replyToCommentThread,
  CommentThread,
  CommentThreadAnchor,
  CommentThreadReference,
} from "../../data/comments";
import type { ThreadWatchRead } from "../../data/use-comment-thread-watch";

import type { Command, Commands } from "./commands";
import { DiscardQuestion, NewComposer, ReplyComposer } from "./composer";
import type { ComposerWrite } from "./composer";
import type { AskedDiscard } from "./discard";
import type { Drafts } from "./drafts";
import { useFocusHandoff } from "./focus";
import type { CommentsTabProps } from "./tab";
import { CommentsTab } from "./tab";
import { ReadOnlyLine } from "./thread";
import { useThreadWrites } from "./thread-writes";
import type { ThreadCalls } from "./thread-writes";

/** The key of the draft of a new thread. */
export const newThreadDraft = "new";

/** The writes of the tab, which a test replaces. */
export interface CommentCalls extends ThreadCalls {
  createCommentThread: typeof createCommentThread;
  replyToCommentThread: typeof replyToCommentThread;
}

/** The composer of a new thread, as the viewer gives it. */
export interface NewThreadInput {
  /** The field's words: Comment on the screen, or Add a comment. */
  name: string;
  /** The part that the reader chose, or nothing for the whole screen. */
  part: CommentThreadAnchor | undefined;
  /** The whole screen, in the view that shows at the moment of the post. */
  screenAnchor: () => CommentThreadAnchor;
  /** Whether the post waits until the picked part is known. */
  waiting?: boolean;
  choice?: ReactNode;
  pick?: ReactNode;
  /** Hears the thread that the server made. */
  onPosted?: (thread: CommentThread) => void;
}

export interface CommentsContentProps extends Omit<
  CommentsTabProps,
  "foot" | "open" | "column"
> {
  projectId: string;
  reference: CommentThreadReference;
  watch: Pick<ThreadWatchRead, "put" | "startComment" | "refreshThread">;
  /** The open thread, with its way back and its note. */
  open:
    { thread: CommentThread; onBack: () => void; note?: ReactNode } | undefined;
  drafts: Drafts;
  /** The composers' writes, which outlive the composer that sent them. */
  commands: Commands;
  /** The line of a pull request that takes no new comments, for the list. */
  readOnly: "merged" | "closed" | null;
  /** Whether the reader can start a thread, from `canComment`. */
  canComment: boolean;
  newThread: NewThreadInput;
  /** The question before a discard, which stands above the composer. */
  asked?: AskedDiscard | undefined;
  calls: CommentCalls;
}

/** The content with the column that it draws. */
type ColumnProps = CommentsContentProps &
  Required<Pick<CommentsTabProps, "column">> & {
    /** What stands above the composer, such as the question. */
    above: ReactNode;
  };

/** The way back to the list, the first control of an open thread. */
const wayBack = ".fo-comments-line button";

/** The field of a draft, or the first control where no field stands. */
const draftFields = [
  ".fo-comments-edit textarea",
  ".fo-comments-composer textarea",
  wayBack,
  ".fo-comments-choice",
];

/** What one composer writes to its target, from the target's draft. */
function composerWrite(
  { drafts, commands }: CommentsContentProps,
  target: string,
  command: (text: string) => Pick<Command, "intent" | "work">,
  waiting = false,
): ComposerWrite {
  const text = drafts.text(target);
  return {
    text,
    onText: (next) => {
      if (next.trim().length === 0) commands.clearError(target);
      drafts.set(target, next);
    },
    write: commands.write(target, text.trim().length > 0 && !waiting),
    send: () =>
      commands.send(target, {
        ...command(text),
        done: () => drafts.set(target, ""),
      }),
  };
}

/** The writes of the open thread and its reply composer. */
function OpenThreadContent(
  props: ColumnProps & {
    open: NonNullable<CommentsContentProps["open"]>;
  },
) {
  const { open, drafts, watch, calls, above, column } = props;
  const { thread } = open;
  const writes = useThreadWrites({
    thread,
    watch,
    drafts,
    calls,
    column,
  });
  const foot =
    thread.readOnly !== null ? (
      <ReadOnlyLine above={above} state={thread.readOnly} />
    ) : thread.canReply ? (
      <ReplyComposer
        above={above}
        composer={composerWrite(props, thread.id, (body) => ({
          intent: body,
          work: async (key) => {
            const take = watch.startComment(thread.id);
            await take(
              await calls.replyToCommentThread(thread.id, { body }, key),
            );
          },
        }))}
      />
    ) : (
      above
    );
  return (
    <CommentsTab
      {...props}
      open={{ ...open, lifecycle: writes.lifecycle, changes: writes.changes }}
      foot={foot}
    />
  );
}

/** The list and the composer of a new thread. */
function ListContent(props: ColumnProps) {
  const { watch, calls, newThread, above } = props;
  const foot =
    props.readOnly !== null ? (
      <ReadOnlyLine above={above} state={props.readOnly} />
    ) : props.canComment ? (
      <NewComposer
        name={newThread.name}
        choice={newThread.choice}
        pick={newThread.pick}
        above={above}
        composer={composerWrite(
          props,
          newThreadDraft,
          (body) => {
            const { part, screenAnchor } = newThread;
            const request = {
              reference: props.reference,
              anchor: part ?? screenAnchor(),
              body,
            };
            return {
              intent: { part: part ?? null, body },
              work: async (key) => {
                const made = await calls.createCommentThread(
                  props.projectId,
                  request,
                  key,
                );
                watch.put(made);
                newThread.onPosted?.(made);
              },
            };
          },
          newThread.waiting,
        )}
      />
    ) : (
      above
    );
  return <CommentsTab {...props} open={undefined} foot={foot} />;
}

/**
 * The content of the Comments tab: the list with the composer of a new
 * thread, or the open thread with its writes and its reply composer. The
 * field clears only after the server confirms the write, and a refused write
 * keeps the draft. A row that opens its thread hands the focus to the way
 * back, and the way back hands it to the thread's row, or to the filter when
 * the list does not show the thread. Keep writing hands it to the draft.
 */
export function CommentsContent(props: CommentsContentProps) {
  const { open, row, asked } = props;
  const column = useRef<HTMLDivElement>(null);
  const keepFocus = useFocusHandoff(asked ? "asked" : "", column);
  const above = asked && (
    <DiscardQuestion
      onKeep={() => {
        keepFocus(...draftFields);
        asked.onKeep();
      }}
      onDiscard={asked.onDiscard}
    />
  );
  const focusOn = useFocusHandoff(open?.thread.id ?? "", column);
  if (open === undefined)
    return (
      <ListContent
        {...props}
        above={above}
        column={column}
        row={{
          ...row,
          open: (id) => {
            focusOn(wayBack);
            row.open(id);
          },
        }}
      />
    );
  const { id } = open.thread;
  const onBack = () => {
    focusOn(`[data-thread="${id}"]`, ".fo-comments-choice[aria-current]");
    open.onBack();
  };
  return (
    <OpenThreadContent
      key={id}
      {...props}
      above={above}
      column={column}
      open={{ ...open, onBack }}
    />
  );
}
