/** The end of a public inspection that its frames or its claim leave. */

import { useLayoutEffect } from "react";
import type { MutableRefObject } from "react";

import { lostElements } from "../shell/frame_element_targets.js";
import type {
  ShellFrameRegistry,
  ShellFrameSession,
} from "../shell/frame_registry.js";

import type { ViewerElementPick } from "./host_bridge_element_pick.js";
import type { ViewerInspectionGeometryOwnership } from "./inspection_geometry_ownership.js";
import type { ViewerInspectionPresentation } from "./inspection_layer.js";
import type { Picking } from "./picking.js";

interface DepartedFramesInput {
  geometry: ViewerInspectionGeometryOwnership;
  picking: Picking;
  presentation: MutableRefObject<ViewerInspectionPresentation | undefined>;
  publish(presentation: ViewerInspectionPresentation | undefined): void;
  registry: ShellFrameRegistry | undefined;
}

/**
 * When a frame of an instance pick leaves the registry, end the pick once
 * with `navigation`. When a frame of an instance highlight leaves, clear the
 * highlight in every frame, and release only its own claim, so that a newer
 * owner and a host call that still waits go on. An element pick and an
 * element highlight find a frame that left themselves.
 */
export function useDepartedFrames({
  geometry,
  picking,
  presentation,
  publish,
  registry,
}: DepartedFramesInput): void {
  useLayoutEffect(() => {
    if (!registry) return;
    let subscribed = true;
    let known = registry.values();
    const unsubscribe = registry.subscribe(() => {
      const sessions = registry.values();
      const departed = known.some(
        (session) => !sessions.includes(session) && geometry.owns(session),
      );
      known = sessions;
      const shown = presentation.current;
      if (!departed || !shown || shown.kind === "elements") return;
      // A change of the source also removes the frames, and it ends a pick
      // with its own reason in this run.
      queueMicrotask(() => {
        if (!subscribed || presentation.current !== shown) return;
        if (shown.kind === "pick") return picking.end({ reason: "navigation" });
        dropHighlight({ geometry, presentation, publish, registry });
      });
    });
    return () => {
      subscribed = false;
      unsubscribe();
    };
  }, [geometry, picking, presentation, publish, registry]);
}

/**
 * Drop the masks and the labels of the host's highlight once Highlight
 * components took its claim for good, so that only one highlight draws. The
 * bridge's own operations publish what they show themselves.
 */
export function useReplacedHighlight({
  geometry,
  publish,
  registry,
}: Pick<DepartedFramesInput, "geometry" | "publish" | "registry">): void {
  useLayoutEffect(() => {
    if (!registry) return;
    const { inspection } = registry;
    let workspace = false;
    return inspection.subscribe(() => {
      const { active } = inspection.getSnapshot();
      const ended = workspace && !active;
      workspace = active?.kind === "workspace";
      if (ended || workspace) geometry.giveBack(publish);
    });
  }, [geometry, publish, registry]);
}

/**
 * Clear the shown highlight in every frame. A newer owner of the inspection
 * keeps its claim, and a host call that waits goes on.
 */
export function dropHighlight({
  geometry,
  presentation,
  publish,
  registry,
}: Pick<DepartedFramesInput, "geometry" | "presentation" | "publish"> & {
  registry: ShellFrameRegistry;
}): void {
  const { inspection } = registry;
  const shown = presentation.current;
  const end =
    shown?.kind === "elements"
      ? lostElements(
          registry,
          shown.frames.map(({ session }) => session),
        )
      : undefined;
  const replaced = geometry.replaced();
  geometry.release(end);
  publish(undefined);
  // A restore that failed cleared the frames itself.
  if (!replaced && inspection.getSnapshot().active) void inspection.clear(end);
}

/**
 * End an active pick of either target once with `navigation` when a usage
 * update replaces one of its frames, for an adapter without `updateUsage`.
 * The end comes in the run of the update, before a restart or a restore on
 * the frame that leaves. A host call that still waits goes on.
 */
export function endReplacedPick(
  changedSessions: readonly ShellFrameSession[],
  {
    elementPick,
    geometry,
    picking,
  }: Pick<DepartedFramesInput, "geometry" | "picking"> & {
    elementPick: ViewerElementPick;
  },
): void {
  if (!picking.active) return;
  const owner = picking.target === "element" ? elementPick : geometry;
  if (
    changedSessions.some((session) => session.replacing && owner.owns(session))
  )
    picking.end({ reason: "navigation" });
}
