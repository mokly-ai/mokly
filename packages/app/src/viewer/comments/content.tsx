import type { ReactNode } from "react";

import type {
  createThread,
  replyToThread,
  Thread,
  ThreadAnchor,
} from "../../data/comments";
import type { ThreadWatchRead } from "../../data/use-thread-watch";

import { useCommand } from "./command";
import { NewComposer, ReplyComposer } from "./composer";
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
  /** The line of a pull request that takes no new comments, for the list. */
  readOnly: "merged" | "closed" | null;
  /** Whether the reader can start a thread, from `canComment`. */
  canComment: boolean;
  newThread: NewThreadInput;
  /** What stands above the composer, such as the question before a discard. */
  above?: ReactNode;
  calls: CommentCalls;
}

/** The writes of the open thread and its reply composer. */
function OpenThreadContent(
  props: CommentsContentProps & {
    open: NonNullable<CommentsContentProps["open"]>;
  },
) {
  const { open, drafts, watch, calls } = props;
  const { thread } = open;
  const writes = useThreadWrites(thread, watch, calls);
  const text = drafts.text(thread.id);
  const reply = useCommand(
    () => drafts.set(thread.id, ""),
    text.trim().length > 0,
  );
  const readOnly = thread.readOnly;
  const foot =
    readOnly !== null ? (
      <ReadOnlyLine state={readOnly} />
    ) : thread.canReply ? (
      <ReplyComposer
        above={props.above}
        composer={{
          text,
          onText: (next) => drafts.set(thread.id, next),
          write: reply.write,
          send: () =>
            reply.send(text, async (key) => {
              const made = await calls.replyToThread(
                thread.id,
                { body: text },
                key,
              );
              await watch.putComment(thread.id, made);
            }),
        }}
      />
    ) : undefined;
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
  const { drafts, watch, calls, newThread } = props;
  const text = drafts.text(newThreadDraft);
  const post = useCommand(
    () => drafts.set(newThreadDraft, ""),
    text.trim().length > 0,
  );
  const foot =
    props.readOnly !== null ? (
      <ReadOnlyLine state={props.readOnly} />
    ) : props.canComment ? (
      <NewComposer
        name={newThread.name}
        choice={newThread.choice}
        pick={newThread.pick}
        above={props.above}
        composer={{
          text,
          onText: (next) => drafts.set(newThreadDraft, next),
          write: post.write,
          send: () =>
            post.send(text, async (key) => {
              const made = await calls.createThread(
                props.projectId,
                { anchor: newThread.anchor(), body: text },
                key,
              );
              watch.put(made);
              newThread.onPosted?.(made);
            }),
        }}
      />
    ) : undefined;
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
