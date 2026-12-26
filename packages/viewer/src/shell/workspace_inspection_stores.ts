/** The frame registry's stores that the workspace's highlight renders from. */

import { useCallback, useSyncExternalStore } from "react";

import type { ShellFrameRegistry } from "./frame_registry.js";

/**
 * The revision of `registry`'s frames and the id of its inspection's active
 * claim, or 0. Only `heard` renders the caller again at a change, so an
 * entry without views gives none. The values are always the current ones,
 * because the release of an earlier highlight compares its claim with them.
 */
export function useInspectionStores(
  registry: ShellFrameRegistry | undefined,
  heard: ShellFrameRegistry | undefined,
): { activeInspection: number; revision: number } {
  const subscribe = useCallback(
    (listener: () => void) => heard?.subscribe(listener) ?? (() => {}),
    [heard],
  );
  const snapshot = useCallback(() => registry?.snapshot() ?? 0, [registry]);
  const revision = useSyncExternalStore(subscribe, snapshot, () => 0);
  const subscribeInspection = useCallback(
    (listener: () => void) =>
      heard?.inspection.subscribe(listener) ?? (() => {}),
    [heard],
  );
  const inspectionSnapshot = useCallback(
    () => registry?.inspection.getSnapshot().active?.id ?? 0,
    [registry],
  );
  const activeInspection = useSyncExternalStore(
    subscribeInspection,
    inspectionSnapshot,
    () => 0,
  );
  return { activeInspection, revision };
}
