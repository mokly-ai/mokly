import type { Comment, Thread } from "./comments";

/** The threads of one screen, as its reads and the reader's writes give them. */
export interface HeldThreads {
  has: (threadId: string) => boolean;
  /** The threads in the order of the list: the newest first. */
  threads: () => readonly Thread[];
  /** Note the start of a list read, and take its answer when it comes. */
  startList: () => (threads: readonly Thread[]) => void;
  /** Take one thread that a read or a write answered. */
  put: (thread: Thread) => void;
  /** Take one new or edited comment, before the next read of its thread. */
  putComment: (threadId: string, comment: Comment) => void;
  /** Drop a deleted thread, also from the answers that still hold it. */
  remove: (threadId: string) => void;
}

/** Newest first by the first comment, then by ID descending, as the API lists. */
function newestFirst(a: Thread, b: Thread): number {
  const started =
    Date.parse(b.comments[0].createdAt) - Date.parse(a.comments[0].createdAt);
  return started || (a.id < b.id ? 1 : -1);
}

/**
 * Hold the newest known form of each thread. The answers of several reads and
 * writes can arrive in any order, so a thread never goes back to an older
 * version, a deleted thread never returns, and a thread that arrived during a
 * list read outlives the answer of that read.
 */
export function heldThreads(): HeldThreads {
  let held = new Map<string, { thread: Thread; arrived: number }>();
  const removed = new Set<string>();
  let clock = 0;

  function newest(thread: Thread): Thread {
    const known = held.get(thread.id)?.thread;
    return known && known.version > thread.version ? known : thread;
  }

  return {
    has: (threadId) => held.has(threadId),
    threads: () =>
      [...held.values()].map(({ thread }) => thread).sort(newestFirst),
    startList() {
      const started = ++clock;
      return (threads) => {
        const next: typeof held = new Map();
        for (const [id, entry] of held)
          if (entry.arrived > started) next.set(id, entry);
        for (const thread of threads)
          if (!removed.has(thread.id))
            next.set(thread.id, { thread: newest(thread), arrived: started });
        held = next;
      };
    },
    put(thread) {
      if (removed.has(thread.id)) return;
      held.set(thread.id, { thread: newest(thread), arrived: ++clock });
    },
    putComment(threadId, comment) {
      const entry = held.get(threadId);
      if (!entry) return;
      const { comments } = entry.thread;
      const place = comments.findIndex(({ id }) => id === comment.id);
      if (place >= 0 && comments[place].version >= comment.version) return;
      held.set(threadId, {
        ...entry,
        thread: {
          ...entry.thread,
          comments:
            place < 0 ? [...comments, comment] : comments.with(place, comment),
        },
      });
    },
    remove(threadId) {
      removed.add(threadId);
      held.delete(threadId);
    },
  };
}
