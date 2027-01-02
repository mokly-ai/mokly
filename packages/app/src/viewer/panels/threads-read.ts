import { useEffect, useRef } from "react";

import { asApiError } from "../../api/errors";
import { refusesThreads } from "../../data/thread-watch";
import { everyThread } from "../../data/threads";
import type { Thread } from "../../data/threads";
import { useResource } from "../../data/use-resource";
import type { Resource } from "../../data/use-resource";
import type { ProjectThreads } from "../threads/scope";

import { useKeptPaletteReads } from "./kept-reads";
import type { Refs } from "./ref-rows";
import { useRefsRead } from "./refs-read";

/** The threads for a reader who has them, beside the references. */
export interface ThreadPlace {
  threads: ProjectThreads;
  /** The default branch, which has no thread and leads the list. */
  defaultBranch: string;
  /** The ID of the thread that the viewer shows, if any. */
  shown: string | undefined;
  /** Whether an open of a reference makes or restores its thread. */
  canOpen: boolean;
}

/** Everything that the palette lists of the project's work. */
export interface PaletteWork {
  refs: Refs;
  /** The newest activity first. */
  active: readonly Thread[];
  archived: readonly Thread[];
}

/** One answer of three reads: the first failure, or a wait, or all of them. */
function together(
  refs: Resource<Refs>,
  active: Resource<readonly Thread[]>,
  archived: Resource<readonly Thread[]>,
): Resource<PaletteWork> {
  for (const read of [active, archived, refs])
    if (read.status === "error") return read;
  if (
    refs.status !== "ready" ||
    active.status !== "ready" ||
    archived.status !== "ready"
  )
    return { status: "loading" };
  // Another person can restore a thread after the read of the archived ones.
  const listed = new Set(active.value.map(({ id }) => id));
  return {
    status: "ready",
    value: {
      refs: refs.value,
      active: active.value,
      archived: archived.value.filter(({ id }) => !listed.has(id)),
    },
  };
}

const noThreads: Resource<readonly Thread[]> = { status: "ready", value: [] };

/**
 * The archived threads, for a reader with a `place`. Once they are listed, a
 * later read of the active list starts one more read of them, because a thread
 * that leaves one list can join the other. That read waits for the one that
 * runs, so a row of notices never holds the list back. When that later read
 * fails, the list stays, as the active one does, unless the reader has no
 * access to the threads any more. Every other failed read shows its failure.
 */
function useArchivedThreads(
  projectId: string,
  place: ThreadPlace | undefined,
  enabled: boolean,
) {
  const answers = useKeptPaletteReads()?.archived;
  const listReads = place?.threads.listReads;
  const readAt = useRef<number>(undefined);
  /** The list that a later read keeps when it fails. */
  const later = useRef<{ projectId: string; items: readonly Thread[] }>(
    undefined,
  );
  const active = enabled && place !== undefined;
  // A later read that a pause stops before its start must not leave its list
  // to the first read after the pause.
  useEffect(() => {
    if (!active) later.current = undefined;
  }, [active]);
  const { state, reload } = useResource(
    async (): Promise<readonly Thread[]> => {
      readAt.current = listReads;
      const held = later.current;
      later.current = undefined;
      try {
        return (await everyThread(projectId, "archived")).items;
      } catch (caught) {
        const error = asApiError(caught);
        const refused = error && (error.signedOut || refusesThreads(error));
        if (held?.projectId !== projectId || refused) throw caught;
        return held.items;
      }
    },
    "archived-threads:" + projectId,
    active,
    [],
    { kept: answers && { answers, key: projectId } },
  );
  const listed =
    active && state.status === "ready" && !state.refreshing
      ? state.value
      : undefined;
  useEffect(() => {
    if (!listed || listReads === readAt.current) return;
    later.current = { projectId, items: listed };
    reload();
  }, [listed, listReads, projectId, reload]);
  return { state, reload };
}

/**
 * The read of the project's threads and references, which the palette's
 * Threads and All share. The active threads are the viewer's own list, which
 * live notices keep. The archived ones are read with the references, because
 * a branch of an archived thread belongs to a thread too, and again after each
 * read of the active list. A reader with no `place` has the references alone.
 */
export function usePaletteWork(
  projectId: string,
  place: ThreadPlace | undefined,
  enabled: boolean,
): { state: Resource<PaletteWork>; reload: () => void } {
  const refs = useRefsRead(projectId, enabled);
  const archived = useArchivedThreads(projectId, place, enabled);
  const active = place?.threads.state ?? noThreads;
  const past = place === undefined ? noThreads : archived.state;
  return {
    state: together(refs.state, active, past),
    reload: () => {
      if (active.status === "error") place?.threads.refresh();
      if (past.status === "error") archived.reload();
      if (refs.state.status === "error") refs.reload();
    },
  };
}
