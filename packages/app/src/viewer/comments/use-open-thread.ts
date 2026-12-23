import { useEffect, useRef } from "react";

import { asApiError } from "../../api/errors";
import { getThread } from "../../data/comments";
import type { Thread } from "../../data/comments";
import type { Resource } from "../../data/use-resource";

import type { ThreadAddress } from "./address";

/** What the open thread of the address needs of the viewer. */
export interface OpenThreadInput {
  address: ThreadAddress;
  /** The threads of the shown screen, while a watch runs. */
  list: Resource<readonly Thread[]> | undefined;
  /** The branch of the shown publication, the scope of its threads. */
  branch: string | undefined;
  /** The screen that the stage shows. */
  screen: string | undefined;
  /** Show another screen, and keep the `thread` key. */
  selectScreen: (screen: string) => void;
  /** Take a thread that the list does not hold yet. */
  put: (thread: Thread) => void;
  /** The read of one thread, which a test replaces. */
  read?: (threadId: string) => Promise<Thread>;
}

/**
 * The thread that the address opens, from the list of the shown screen. A
 * thread that the list does not hold is read once. When it is on another
 * screen, the viewer first shows that screen. When the reader cannot read it,
 * or it is outside the scope of the shown publication, the `thread` key goes
 * with a correction. Once the thread showed open on its screen, a change of
 * the screen closes it, so the address never takes the reader back.
 */
export function useOpenThread(input: OpenThreadInput): Thread | undefined {
  const { address, list, branch, screen, selectScreen, put } = input;
  const read = input.read ?? getThread;
  const id = address.thread;
  const held =
    id !== undefined && list?.status === "ready"
      ? list.value.find((thread) => thread.id === id)
      : undefined;
  /** Where the thread showed open: its ID and the screen of that time. */
  const placed = useRef<{ id: string; screen: string | undefined }>(undefined);
  /** The thread whose read runs or ran, so each is read once. */
  const reading = useRef<string>(undefined);
  const { drop } = address;

  useEffect(() => {
    if (address.corrected) drop();
  }, [address.corrected, drop]);

  useEffect(() => {
    if (held !== undefined) placed.current = { id: held.id, screen };
  }, [held, screen]);

  const settled = list !== undefined && list.status !== "loading";
  const missing = id !== undefined && held === undefined && settled;
  useEffect(() => {
    if (!missing || id === undefined || branch === undefined) return;
    if (placed.current?.id === id) {
      if (placed.current.screen !== screen) drop();
      return;
    }
    if (reading.current === id) return;
    reading.current = id;
    read(id).then(
      (thread) => {
        if (reading.current !== id) return;
        if (thread.branch !== branch) drop();
        else if (thread.anchor.screenPath !== screen)
          selectScreen(thread.anchor.screenPath);
        else put(thread);
      },
      (caught: unknown) => {
        if (reading.current !== id) return;
        if (asApiError(caught) !== undefined) drop();
      },
    );
  }, [missing, id, branch, screen, drop, selectScreen, put, read]);

  useEffect(() => {
    if (id === undefined) reading.current = undefined;
  }, [id]);

  return held;
}
