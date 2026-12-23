import { useEffect, useRef } from "react";

import { asApiError } from "../../api/errors";
import { getThread } from "../../data/comments";
import type { Thread } from "../../data/comments";
import type { Resource } from "../../data/use-resource";

import type { ThreadAddress } from "./address";

/** What the open thread of the address needs of the viewer. */
export interface OpenThreadInput {
  address: ThreadAddress;
  /** Whether the reader sees comments on the shown publication. */
  shown: boolean;
  /** The threads of the shown screen, while a watch runs. */
  list: Resource<readonly Thread[]> | undefined;
  /** The branch of the shown publication, the scope of its threads. */
  branch: string | undefined;
  /** The screen that the stage shows. */
  screen: string | undefined;
  /** The screen that shows a thread. */
  home: (thread: Thread) => string;
  /** Show another screen, and keep the `thread` key. */
  selectScreen: (screen: string) => void;
  /** Read the list of the shown screen again. */
  refresh: () => void;
  /** The read of one thread, which a test replaces. */
  read?: (threadId: string) => Promise<Thread>;
}

/** The answers that say that the reader has no such thread. */
const gone: readonly string[] = ["not-found", "scope-missing"];

/** How far the search for a thread that the list does not hold came. */
interface Search {
  id: string;
  /** The list that did not hold the thread when the search went on. */
  past: OpenThreadInput["list"];
  /** The read of the thread runs, or the next list decides. */
  step: "reading" | "deciding";
}

/**
 * The thread that the address opens, from the list of the shown screen. The
 * list alone says what the publication holds. A thread that it does not hold
 * is read once: when it is on another screen, the viewer first shows that
 * screen, and otherwise the list is read again. When that list does not hold
 * the thread either, or the reader cannot read it, the `thread` key goes with
 * a correction. A read that fails for another reason runs again with the next
 * list. Once the thread showed open, a change of the screen or a delete of
 * the thread closes it, so the address never takes the reader back.
 */
export function useOpenThread(input: OpenThreadInput): Thread | undefined {
  const { address, shown, list, branch, screen } = input;
  const id = address.thread;
  const ready = list?.status === "ready";
  const held =
    id !== undefined && ready
      ? list.value.find((thread) => thread.id === id)
      : undefined;
  const latest = useRef(input);
  latest.current = input;
  /** The thread that showed open. */
  const opened = useRef<string>(undefined);
  const search = useRef<Search>(undefined);
  const { drop } = address;

  useEffect(() => {
    if (address.corrected) drop();
  }, [address.corrected, drop]);

  useEffect(() => {
    if (search.current?.id !== id) search.current = undefined;
    if (id === undefined || held !== undefined) {
      opened.current = held?.id;
      search.current = undefined;
      return;
    }
    // The catalogue's home shows no screen, so it has no list to wait for.
    const searchable = ready || (shown && screen === undefined);
    if (!searchable || branch === undefined) return;
    if (opened.current === id) {
      drop();
      return;
    }
    const found = search.current;
    if (found?.step === "reading") return;
    if (found?.step === "deciding") {
      if (ready && found.past !== list) drop();
      return;
    }
    const mine: Search = { id, past: list, step: "reading" };
    search.current = mine;
    const read = latest.current.read ?? getThread;
    read(id).then(
      (thread) => {
        if (search.current !== mine) return;
        const now = latest.current;
        if (thread.branch !== now.branch) {
          now.address.drop();
          return;
        }
        search.current = { id, past: now.list, step: "deciding" };
        const home = now.home(thread);
        if (home === now.screen) now.refresh();
        else now.selectScreen(home);
      },
      (caught: unknown) => {
        if (search.current !== mine) return;
        search.current = undefined;
        const reason = asApiError(caught)?.reason;
        if (reason !== undefined && gone.includes(reason))
          latest.current.address.drop();
      },
    );
  }, [id, held, list, ready, shown, branch, screen, drop]);

  return held;
}
