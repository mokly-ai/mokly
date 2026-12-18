import { useEffect, useRef, useState } from "react";

import type { Publication } from "../api/types";
import { getPublication, readReferenceRow } from "../data/publications";
import type { PublicationRef } from "../data/publications";
import { createRequestSequence } from "../data/request-sequence";

/** The interval between checks for a newer publication in a visible tab. */
export const latestPollIntervalMs = 60_000;

function visible(): boolean {
  if (typeof document === "undefined") return false;
  return document.visibilityState === "visible";
}

/** Read the reference's newer ready publication ID, when it has one. */
export async function readLatestPublication(
  projectId: string,
  ref: PublicationRef,
  currentId: string,
): Promise<string | undefined> {
  const row = await readReferenceRow(projectId, ref);
  const target = row?.latestPublicationId;
  return target != null && target !== currentId ? target : undefined;
}

/**
 * Check for a newer ready publication. A short address receives the full
 * publication through `onNewer`. A publication address gets its ID for the
 * View latest action. Only the newest check can apply its answer.
 *
 * The reference is passed as the two values that identify it rather than as an
 * object, so a caller rebuilding that object on every render cannot restart the
 * poll on every render.
 */
export function useLatestPublication(input: {
  projectId: string;
  currentId?: string;
  branch?: string;
  pullRequest?: number;
  enabled: boolean;
  onNewer?: (publication: Publication) => void;
}): string | undefined {
  const [latest, setLatest] = useState<string | undefined>(undefined);
  const { projectId, currentId, branch, pullRequest, enabled, onNewer } = input;
  const deliver = useRef(onNewer);
  const readsPublication = onNewer !== undefined;

  useEffect(() => {
    deliver.current = onNewer;
  }, [onNewer]);

  useEffect(() => {
    setLatest(undefined);
  }, [currentId, branch, pullRequest]);

  useEffect(() => {
    const ref: PublicationRef | undefined =
      pullRequest !== undefined
        ? { kind: "pull-request", number: pullRequest }
        : branch !== undefined
          ? { kind: "branch", name: branch }
          : undefined;
    if (!enabled || currentId === undefined || ref === undefined) return;
    const checks = createRequestSequence();
    const ask = async () => {
      if (!visible()) return;
      const mayAnswer = checks.next();
      try {
        const id = await readLatestPublication(projectId, ref, currentId);
        if (!mayAnswer()) return;
        if (!readsPublication) {
          setLatest(id);
          return;
        }
        if (id === undefined) return;
        const publication = await getPublication(projectId, id);
        if (mayAnswer()) deliver.current?.(publication);
      } catch {
        // A failed read keeps the current result for the next check.
      }
    };
    void ask();
    const timer = setInterval(ask, latestPollIntervalMs);
    document.addEventListener("visibilitychange", ask);
    return () => {
      checks.invalidate();
      clearInterval(timer);
      document.removeEventListener("visibilitychange", ask);
    };
  }, [projectId, currentId, branch, pullRequest, enabled, readsPublication]);

  return latest;
}
