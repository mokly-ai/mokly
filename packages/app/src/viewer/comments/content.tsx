import type { ReactNode } from "react";

import type {
  createThread,
  replyToThread,
  Thread,
  ThreadAnchor,
} from "../../data/comments";
import type { ThreadWatchRead } from "../../data/use-thread-watch";

import type { Commands } from "./commands";
import { NewComposer, ReplyComposer } from "./composer";
import type { ComposerWrite } from "./composer";
import type { CommentsTabProps } from "./tab";
import { CommentsTab } from "./tab";
import { ReadOnlyLine } from "./thread";
import { useThreadWrites } from "./thread-writes";
import type { ThreadCalls } from "./thread-writes";

/** The drafts of the shown screen: one for each target, by its key. */
export interface Drafts {
  text: (target: string) => string;
  set: (target: string, text: string) => void;
  /** Whether a draft of the shown screen holds text that is not sent. */
  unsent: boolean;
  clear: () => void;
}

/** The key of the draft of a new thread. */
export const newThreadDraft = "new";

/** The writes of the tab, which a test replaces. */
export interface CommentCalls extends ThreadCalls {
  createThread: typeof createThread;
  replyToThread: typeof replyToThread;
}

/** The composer of a new thread, as the viewer gives it. */
export interface NewThreadInput {
  /** The field's words: Comment on the screen, or Add a comment. */
  name: string;
  /** Where the new thread starts, at the moment of the post. */
  anchor: () => ThreadAnchor;
  choice?: ReactNode;
  pick?: ReactNode;
  /** Hears the thread that the server made. */
  onPosted?: (thread: Thread) => void;
}

export interface CommentsContentProps extends Omit<
  CommentsTabProps,
  "foot" | "open"
> {
  projectId: string;
  watch: Pick<ThreadWatchRead, "put" | "putComment" | "refreshThread">;
  /** The open thread, with its way back and its note. */
  open: { thread: Thread; onBack: () => void; note?: ReactNode } | undefined;
  drafts: Drafts;
  /** The composers' writes, which outlive the composer that sent them. */
  commands: Commands;
  /** The line of a pull request that takes no new comments, for the list. */
  readOnly: "merged" | "closed" | null;
  /** Whether the reader can start a thread, from `canComment`. */
  canComment: boolean;
  newThread: NewThreadInput;
  /** What stands above the composer, such as the question before a discard. */
  above?: ReactNode;
  calls: CommentCalls;
}

/** What one composer writes to its target, from the target's draft. */
function composerWrite(
  { drafts, commands }: CommentsContentProps,
  target: string,
  command: (text: string) => {
    request: unknown;
    work: (key: string) => Promise<unknown>;
  },
): ComposerWrite {
  const text = drafts.text(target);
  return {
    text,
    onText: (next) => {
      if (next.trim().length === 0) commands.clearError(target);
      drafts.set(target, next);
    },
    write: commands.write(target, text.trim().length > 0),
    send: () =>
      commands.send(target, {
        ...command(text),
        done: () => drafts.set(target, ""),
      }),
  };
}

/** The writes of the open thread and its reply composer. */
function OpenThreadContent(
  props: CommentsContentProps & {
    open: NonNullable<CommentsContentProps["open"]>;
  },
) {
  const { open, drafts, watch, calls, above } = props;
  const { thread } = open;
  const writes = useThreadWrites({ thread, watch, drafts, calls });
  const foot =
    thread.readOnly !== null ? (
      <ReadOnlyLine above={above} state={thread.readOnly} />
    ) : thread.canReply ? (
      <ReplyComposer
        above={above}
        composer={composerWrite(props, thread.id, (body) => ({
          request: body,
          work: async (key) => {
            const made = await calls.replyToThread(thread.id, { body }, key);
            await watch.putComment(thread.id, made);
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
function ListContent(props: CommentsContentProps) {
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
        composer={composerWrite(props, newThreadDraft, (body) => {
          const request = { anchor: newThread.anchor(), body };
          return {
            request,
            work: async (key) => {
              const made = await calls.createThread(
                props.projectId,
                request,
                key,
              );
              watch.put(made);
              newThread.onPosted?.(made);
            },
          };
        })}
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
 * keeps the draft.
 */
export function CommentsContent(props: CommentsContentProps) {
  const { open } = props;
  return open === undefined ? (
    <ListContent {...props} />
  ) : (
    <OpenThreadContent key={open.thread.id} {...props} open={open} />
  );
}
