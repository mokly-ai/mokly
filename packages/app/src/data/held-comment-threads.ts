import type { Comment, CommentThread } from "./comments";

/** The threads of one screen, as its reads and the reader's writes give them. */
export interface HeldCommentThreads {
  has: (threadId: string) => boolean;
  /** The threads in the order of the list: the newest first. */
  threads: () => readonly CommentThread[];
  /** Note the start of a list read, and take its answer when it comes. */
  startList: () => (threads: readonly CommentThread[]) => void;
  /** Note the start of a read of one thread, and take its answer. */
  startThread: () => (thread: CommentThread) => void;
  /** Take one thread that a write answered. */
  put: (thread: CommentThread) => void;
  /**
   * Note the start of a post or an edit of a comment, and take the comment
   * that answers it, before the next read of its thread.
   */
  startComment: (threadId: string) => (comment: Comment) => void;
  /** Drop a deleted thread, also from the answers that still hold it. */
  remove: (threadId: string) => void;
}

/**
 * A time as its whole seconds and the digits of its fraction. `Date` drops the
 * digits after the third, which the API gives and orders by.
 */
function instant(at: string): [number, string] {
  const [, fraction = ""] = /\.(\d+)/.exec(at) ?? [];
  return [Math.floor(Date.parse(at) / 1000), fraction.padEnd(9, "0")];
}

/** Newest first by the first comment, then by ID descending, as the API lists. */
function newestFirst(a: CommentThread, b: CommentThread): number {
  const [seconds, fraction] = instant(a.comments[0].createdAt);
  const [others, digits] = instant(b.comments[0].createdAt);
  if (seconds !== others) return others - seconds;
  if (fraction !== digits) return fraction < digits ? 1 : -1;
  return a.id < b.id ? 1 : -1;
}

/** A thread as a read or a write gave it, with what later writes confirmed. */
interface Entry {
  thread: CommentThread;
  arrived: number;
  /** The start of the read that gave the thread, or 0 for a write. */
  read: number;
  /** The comments that a write confirmed and that no later read covers. */
  confirmed: readonly { comment: Comment; at: number }[];
}

/** The thread with a comment of a known form, unless it holds a newer one. */
function withComment(thread: CommentThread, comment: Comment): CommentThread {
  const { comments } = thread;
  const place = comments.findIndex(({ id }) => id === comment.id);
  if (place >= 0 && comments[place].version >= comment.version) return thread;
  return {
    ...thread,
    comments:
      place < 0 ? [...comments, comment] : comments.with(place, comment),
  };
}

const formOf = ({ thread, confirmed }: Entry): CommentThread =>
  confirmed.reduce((form, { comment }) => withComment(form, comment), thread);

/**
 * Hold the newest known form of each thread. The answers of several reads and
 * writes can arrive in any order, so a thread never goes back to an older
 * version, a deleted thread never returns, and a thread that arrived during a
 * list read outlives the answer of that read. A comment that a write confirmed
 * stays until a read that started after the write answers, so an older read
 * never undoes the write, and a later one can take the comment away. A write
 * during which a later read answered adds no comment that the read lacks,
 * because someone else can have deleted it since.
 */
export function heldCommentThreads(): HeldCommentThreads {
  let held = new Map<string, Entry>();
  const removed = new Set<string>();
  let clock = 0;

  /** The entry of an answer whose read started at `started`. */
  function newest(
    thread: CommentThread,
    started: number,
    arrived: number,
  ): Entry {
    const known = held.get(thread.id);
    const read = Math.max(started, known?.read ?? 0);
    if (known === undefined) return { thread, arrived, read, confirmed: [] };
    if (known.thread.version > thread.version) return { ...known, arrived };
    const confirmed = known.confirmed.filter(({ at }) => at > started);
    return { thread, arrived, read, confirmed };
  }

  return {
    has: (threadId) => held.has(threadId),
    threads: () => [...held.values()].map(formOf).sort(newestFirst),
    startList() {
      const started = ++clock;
      return (threads) => {
        const next: typeof held = new Map();
        for (const [id, entry] of held)
          if (entry.arrived > started) next.set(id, entry);
        for (const thread of threads)
          if (!removed.has(thread.id))
            next.set(thread.id, newest(thread, started, started));
        held = next;
      };
    },
    startThread() {
      const started = ++clock;
      return (thread) => {
        if (!removed.has(thread.id))
          held.set(thread.id, newest(thread, started, ++clock));
      };
    },
    put(thread) {
      if (!removed.has(thread.id))
        held.set(thread.id, newest(thread, 0, ++clock));
    },
    startComment(threadId) {
      const started = ++clock;
      return (comment) => {
        const entry = held.get(threadId);
        if (entry === undefined) return;
        const known = entry.thread.comments.some(({ id }) => id === comment.id);
        if (!known && entry.read > started) return;
        const others = entry.confirmed.filter(
          ({ comment: { id, version } }) =>
            id !== comment.id || version > comment.version,
        );
        const confirmed = [...others, { comment, at: ++clock }];
        held.set(threadId, { ...entry, confirmed });
      };
    },
    remove(threadId) {
      removed.add(threadId);
      held.delete(threadId);
    },
  };
}
