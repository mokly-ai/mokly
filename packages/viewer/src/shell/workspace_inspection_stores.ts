/** The frame registry's stores that the workspace's highlight renders from. */

import { useCallback, useSyncExternalStore } from "react";

import type { ShellFrameRegistry } from "./frame_registry.js";

/**
 * The revision of `heard`'s frames, and the ids of its inspection's active
 * claim and of the claim that a newer operation keeps, or 0. Each change
 * renders the caller again. An entry without views hears no registry, so all
 * stay 0 and nothing renders it.
 */
export function useInspectionStores(heard: ShellFrameRegistry | undefined): {
  activeInspection: number;
  keptInspection: number;
  revision: number;
} {
  const subscribe = useCallback(
    (listener: () => void) => heard?.subscribe(listener) ?? (() => {}),
    [heard],
  );
  const snapshot = useCallback(() => heard?.snapshot() ?? 0, [heard]);
  const revision = useSyncExternalStore(subscribe, snapshot, () => 0);
  const subscribeInspection = useCallback(
    (listener: () => void) =>
      heard?.inspection.subscribe(listener) ?? (() => {}),
    [heard],
  );
  const inspectionSnapshot = useCallback(
    () => heard?.inspection.getSnapshot().active?.id ?? 0,
    [heard],
  );
  const activeInspection = useSyncExternalStore(
    subscribeInspection,
    inspectionSnapshot,
    () => 0,
  );
  const keptSnapshot = useCallback(
    () => heard?.inspection.getSnapshot().kept?.id ?? 0,
    [heard],
  );
  const keptInspection = useSyncExternalStore(
    subscribeInspection,
    keptSnapshot,
    () => 0,
  );
  return { activeInspection, keptInspection, revision };
}
