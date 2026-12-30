import { useEffect, useRef } from "react";

import { asApiError } from "../../api/errors";
import type {
  listScreenCommentThreads,
  CommentThread,
} from "../../data/comments";
import type { ThreadWatchScope } from "../../data/use-comment-thread-watch";
import type { Resource } from "../../data/use-resource";

import type { ThreadAddress } from "./address";

/** What the open thread of the address needs of the viewer. */
export interface OpenThreadInput {
  address: ThreadAddress;
  /** Whether the API refused this reader the comments. */
  refused: boolean;
  /**
   * The threads of the shown screen, or, while the stage shows no screen,
   * every thread of the reference; nothing while no watch runs.
   */
  list: Resource<readonly CommentThread[]> | undefined;
  /** The first catalogue index has not answered. Keep the address as it is. */
  pending?: boolean;
  /** The first catalogue index failed, so a thread opens under its screen. */
  failed?: boolean;
  /** The project and the reference, whose threads the address can name. */
  scope: Omit<ThreadWatchScope, "entry"> | undefined;
  /** The screen that the stage shows. */
  screen: string | undefined;
  /** The screen that shows a thread. */
  home: (thread: CommentThread) => string;
  /** Show another screen, and keep the `thread` key. */
  selectScreen: (screen: string) => void;
  /** Read the list of the shown screen again. */
  refresh: () => void;
  /** The read of a reference's threads, which a test replaces. */
  read: typeof listScreenCommentThreads;
}

/** The answers that say that the reader has no such threads. */
const gone: readonly string[] = ["not-found", "scope-missing"];

/** The thread that showed open, and where. */
interface Opened {
  thread: CommentThread;
  screen: string | undefined;
  /**
   * No index said which entry holds the thread, and the reader is still on
   * that screen.
   */
  failed: boolean;
}

/** How far the search for a thread that the screen's list lacks came. */
interface Search {
  id: string;
  /** The project and reference whose threads the search reads. */
  scopeKey: string;
  /** The list that did not hold the thread when the search went on. */
  past: OpenThreadInput["list"];
  /** The read of the reference runs, or the next list decides. */
  step: "reading" | "deciding";
}

/**
 * The thread that the address opens, from the list of the shown screen. A
 * thread that it does not hold can be on another screen, so the list of the
 * whole reference then says whether the reference has it. That list alone
 * selects a screen, so an address outside the scope moves nothing. The thread's
 * key goes with a correction when no list holds the thread, or when the reader
 * has no comments here. A read that fails for another reason runs again with
 * the next list. Once the thread showed open, a change of the screen or a
 * delete of the thread closes it, so the address never takes the reader back.
 * A thread that opened without an index is searched for again when an index
 * gives it another entry, unless the reader left that screen since then.
 */
export function useOpenThread(
  input: OpenThreadInput,
): CommentThread | undefined {
  const { address, refused, list, pending, scope, screen } = input;
  const failed = input.failed === true;
  const scopeKey = scope === undefined ? "" : JSON.stringify(scope);
  const id = address.thread;
  const ready = !pending && list?.status === "ready";
  const found =
    id !== undefined && ready
      ? list.value.find((thread) => thread.id === id)
      : undefined;
  // Without a screen the panel shows no thread, so its screen comes first.
  const held = screen === undefined ? undefined : found;
  const latest = useRef(input);
  latest.current = input;
  const opened = useRef<Opened>(undefined);
  const search = useRef<Search>(undefined);
  const { drop, rename } = address;

  useEffect(() => {
    if (pending) return;
    if (address.corrected) drop();
    else if (address.earlier) rename();
  }, [address.corrected, address.earlier, drop, pending, rename]);

  // A search ends with its viewer, whose address its answer would correct.
  useEffect(
    () => () => {
      search.current = undefined;
    },
    [],
  );

  useEffect(() => {
    const last = opened.current;
    if (last?.failed && last.thread.id === id && last.screen !== screen) {
      opened.current = { ...last, failed: false };
      search.current = undefined;
    }
    if (pending) {
      search.current = undefined;
      return;
    }
    const running = search.current;
    if (running?.id !== id || running?.scopeKey !== scopeKey)
      search.current = undefined;
    if (id === undefined || held !== undefined) {
      opened.current = held && { thread: held, screen, failed };
      search.current = undefined;
      return;
    }
    if (refused) {
      drop();
      return;
    }
    if (!ready || scope === undefined) return;
    const { projectId, reference } = scope;
    const show = (thread: CommentThread | undefined) => {
      const now = latest.current;
      if (thread === undefined) {
        now.address.drop();
        return;
      }
      search.current = { id, scopeKey, past: now.list, step: "deciding" };
      const home = now.home(thread);
      if (home === now.screen) now.refresh();
      else now.selectScreen(home);
    };
    const shown = opened.current;
    if (
      shown?.thread.id === id &&
      !(shown.failed && latest.current.home(shown.thread) !== screen)
    ) {
      drop();
      return;
    }
    if (screen === undefined) {
      if (search.current === undefined) show(found);
      return;
    }
    if (search.current?.step === "reading") return;
    if (search.current?.step === "deciding") {
      if (search.current.past !== list) drop();
      return;
    }
    const mine: Search = { id, scopeKey, past: list, step: "reading" };
    search.current = mine;
    latest.current
      .read(projectId, reference, undefined)
      .then((threads) => {
        if (search.current !== mine || latest.current.pending) return;
        show(threads.find((thread) => thread.id === id));
      })
      .catch((caught: unknown) => {
        if (search.current !== mine || latest.current.pending) return;
        search.current = undefined;
        const reason = asApiError(caught)?.reason;
        if (reason !== undefined && gone.includes(reason))
          latest.current.address.drop();
      });
  }, [
    id,
    held,
    found,
    list,
    pending,
    failed,
    ready,
    refused,
    scope,
    scopeKey,
    screen,
    drop,
  ]);

  return held;
}
