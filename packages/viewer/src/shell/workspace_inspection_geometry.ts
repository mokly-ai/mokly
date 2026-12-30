/** Geometry lifecycle for registry-backed workspace inspection. */

import { useEffect, useRef, useState } from "react";
import type { Dispatch, SetStateAction } from "react";

import type { ShellFrameGeometryController } from "./frame_geometry_controller.js";
import type { ShellFrameSession } from "./frame_registry.js";
import { useOptionalShellFrameRegistry } from "./frame_registry.js";
import { useShellRoot } from "./root_context.js";

interface GeometryDemand {
  readonly current: readonly ShellFrameSession[];
}

/** Identify changes that invalidate current workspace measurements. */
export function workspaceSessionSignature(
  sessions: readonly ShellFrameSession[],
): string {
  return sessions
    .map(
      (session) =>
        `${session.generation}:${session.usageRevision}:${session.status}`,
    )
    .join("|");
}

/**
 * Join workspace labels to the registry's shared geometry scheduler. Each
 * pan and zoom of the canvas refreshes the geometry, so the workspace does
 * not render again for a new measurement: the drawn labels hear it through
 * `useGeometryCycle`. Without `joined`, as in an entry without views, the
 * scheduler does not run for the workspace.
 */
export function useWorkspaceInspectionGeometry(
  workspace: HTMLElement | null | undefined,
  demand: GeometryDemand,
  setFailed: Dispatch<SetStateAction<boolean>>,
  joined = true,
): ShellFrameGeometryController | undefined {
  const elements = useShellRoot()?.elements;
  const registry = useOptionalShellFrameRegistry();
  const geometry = registry?.geometry;
  const owner = useRef({});
  useEffect(() => {
    const root = elements?.root.current;
    if (!joined || !geometry || !root) return;
    const release = geometry.acquire(owner.current, root, () => demand.current);
    if (demand.current.length)
      void geometry.refresh().catch(() => setFailed(true));
    return release;
  }, [elements, geometry, joined, workspace]);
  return geometry;
}

/**
 * Render again after each geometry measurement while `listening`, and once
 * as it starts to listen, for a measurement that came before. The frames of
 * one cycle settle apart with the same cycle number, so the hook counts the
 * measurements and does not keep that number.
 */
export function useGeometryCycle(
  geometry: Pick<ShellFrameGeometryController, "subscribe"> | undefined,
  listening: boolean,
): void {
  const [, setTick] = useState(0);
  useEffect(() => {
    if (!geometry || !listening) return;
    const tick = () => setTick((value) => value + 1);
    const unsubscribe = geometry.subscribe(tick);
    tick();
    return unsubscribe;
  }, [geometry, listening]);
}
