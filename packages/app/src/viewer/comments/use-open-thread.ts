import { useEffect, useRef } from "react";

import { asApiError } from "../../api/errors";
import type { listScreenThreads, Thread } from "../../data/comments";
import type { Resource } from "../../data/use-resource";

import type { ThreadAddress } from "./address";

/** What the open thread of the address needs of the viewer. */
export interface OpenThreadInput {
  address: ThreadAddress;
  /** Whether the API refused this reader the comments. */
  refused: boolean;
  /**
   * The threads of the shown screen, or, while the stage shows no screen,
   * every thread of the publication; nothing while no watch runs.
   */
  list: Resource<readonly Thread[]> | undefined;
  /** The project and the publication, whose threads the address can name. */
  scope: { projectId: string; publicationId: string } | undefined;
  /** The screen that the stage shows. */
  screen: string | undefined;
  /** The screen that shows a thread. */
  home: (thread: Thread) => string;
  /** Show another screen, and keep the `thread` key. */
  selectScreen: (screen: string) => void;
  /** Read the list of the shown screen again. */
  refresh: () => void;
  /** The read of a publication's threads, which a test replaces. */
  read: typeof listScreenThreads;
}

/** The answers that say that the reader has no such threads. */
const gone: readonly string[] = ["not-found", "scope-missing"];

/** How far the search for a thread that the screen's list lacks came. */
interface Search {
  id: string;
  /** The publication whose threads the search reads. */
  publicationId: string;
  /** The list that did not hold the thread when the search went on. */
  past: OpenThreadInput["list"];
  /** The read of the publication runs, or the next list decides. */
  step: "reading" | "deciding";
}

/**
 * The thread that the address opens, from the list of the shown screen. A
 * thread that it does not hold can be on another screen, so the list of the
 * whole publication then says whether the publication has it. That list alone
 * selects a screen, so an address outside the scope moves nothing. The `thread`
 * key goes with a correction when no list holds the thread, or when the reader
 * has no comments here. A read that fails for another reason runs again with
 * the next list. Once the thread showed open, a change of the screen or a
 * delete of the thread closes it, so the address never takes the reader back.
 */
export function useOpenThread(input: OpenThreadInput): Thread | undefined {
  const { address, refused, list, scope, screen } = input;
  const id = address.thread;
  const ready = list?.status === "ready";
  const found =
    id !== undefined && ready
      ? list.value.find((thread) => thread.id === id)
      : undefined;
  // Without a screen the panel shows no thread, so its screen comes first.
  const held = screen === undefined ? undefined : found;
  const latest = useRef(input);
  latest.current = input;
  /** The thread that showed open. */
  const opened = useRef<string>(undefined);
  const search = useRef<Search>(undefined);
  const { drop } = address;

  useEffect(() => {
    if (address.corrected) drop();
  }, [address.corrected, drop]);

  // A search ends with its viewer, whose address its answer would correct.
  useEffect(
    () => () => {
      search.current = undefined;
    },
    [],
  );

  useEffect(() => {
    const running = search.current;
    if (running?.id !== id || running?.publicationId !== scope?.publicationId)
      search.current = undefined;
    if (id === undefined || held !== undefined) {
      opened.current = held?.id;
      search.current = undefined;
      return;
    }
    if (refused) {
      drop();
      return;
    }
    if (!ready || scope === undefined) return;
    const { projectId, publicationId } = scope;
    const show = (thread: Thread | undefined) => {
      const now = latest.current;
      if (thread === undefined) {
        now.address.drop();
        return;
      }
      search.current = { id, publicationId, past: now.list, step: "deciding" };
      const home = now.home(thread);
      if (home === now.screen) now.refresh();
      else now.selectScreen(home);
    };
    if (opened.current === id) {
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
    const mine: Search = { id, publicationId, past: list, step: "reading" };
    search.current = mine;
    latest.current
      .read(projectId, publicationId, undefined)
      .then((threads) => {
        if (search.current !== mine) return;
        show(threads.find((thread) => thread.id === id));
      })
      .catch((caught: unknown) => {
        if (search.current !== mine) return;
        search.current = undefined;
        const reason = asApiError(caught)?.reason;
        if (reason !== undefined && gone.includes(reason))
          latest.current.address.drop();
      });
  }, [id, held, found, list, ready, refused, scope, screen, drop]);

  return held;
}
