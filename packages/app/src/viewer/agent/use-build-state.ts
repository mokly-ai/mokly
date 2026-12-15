import { useEffect, useState } from "react";

import { browserSchedule } from "../../data/agent-reader";
import type { HostRead } from "../catalogue-source.web";

import { readBuildFailed, watchBuildState } from "./build-state";

/**
 * Whether the tag row says Build failed: serve's build state, read through
 * the live screens' own `read` on their `origin` while both are given, which
 * is while the stage shows the live screens. The reads stop when the live
 * screens stop, and an answer for earlier live screens says nothing.
 */
export function useBuildFailed(
  origin: string | undefined,
  read: HostRead | undefined,
): boolean {
  const [answer, setAnswer] = useState<{ read: HostRead; failed: boolean }>();
  useEffect(() => {
    if (origin === undefined || read === undefined) return;
    return watchBuildState(
      (signal) => readBuildFailed(read, origin, signal),
      (failed) => setAnswer({ read, failed }),
      browserSchedule,
    );
  }, [origin, read]);
  return answer !== undefined && answer.read === read && answer.failed;
}
