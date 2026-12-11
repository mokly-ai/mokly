import type { ElementBoundary } from "@mokly/frame";
import { FrameError } from "@mokly/frame/internal";

import type { ElementRef } from "../host/types.js";

import {
  exactElementFrame,
  matchesFrameElement,
  prepareFrameElements,
  requireElements,
} from "./frame_element_targets.js";
import {
  captureFrame,
  currentFrameCapture,
  frameIsShown,
} from "./frame_instances.js";
import type { FrameLayers } from "./frame_layers.js";
import type {
  ShellFrameRegistry,
  ShellFrameSession,
} from "./frame_registry.js";
import { ObsoleteInspection } from "./inspection_work.js";

export interface FrameElementHighlight {
  session: ShellFrameSession;
  /** The session ids of the frame's highlighted elements. */
  elements: ReadonlySet<number>;
  layers: FrameLayers;
  boundaries: readonly ElementBoundary[];
}

export async function measureElementHighlight(
  registry: ShellFrameRegistry,
  scope: readonly ShellFrameSession[],
  references: readonly ElementRef[],
  current: () => boolean,
): Promise<readonly FrameElementHighlight[]> {
  const requested = new Map<ShellFrameSession, Set<number>>();
  for (const reference of references) {
    const session = exactElementFrame(scope, reference);
    const elements = requested.get(session) ?? new Set();
    elements.add(reference.element);
    requested.set(session, elements);
  }
  const captures = [...requested.keys()].map(captureFrame);
  const targets = await Promise.all(
    [...requested].map(async ([session, elements]) => {
      const { mounted, layers } = await prepareFrameElements(
        registry,
        session,
        current,
      );
      const list = [...elements];
      requireElements(layers, list);
      const boundaries = await registry.elements.inspect(session, () =>
        mounted.listElementBoundaries(list),
      );
      return { session, elements, layers, boundaries };
    }),
  );
  if (
    !current() ||
    captures.some((capture) => !currentFrameCapture(registry, capture))
  )
    throw new ObsoleteInspection();
  for (const reference of references)
    exactElementFrame(scope.filter(frameIsShown), reference);
  // A list that settled during the measurement decides the highlight.
  for (const { session, elements } of targets) {
    const state = registry.elements.getState(session);
    if (state.kind !== "ready") throw new FrameError("unavailable");
    requireElements(state.layers, [...elements]);
  }
  return targets;
}

export async function scrollToFrameElement(
  registry: ShellFrameRegistry,
  scope: readonly ShellFrameSession[],
  reference: ElementRef,
): Promise<void> {
  const target = { ...reference };
  const session = exactElementFrame(scope, target);
  await scrollSessionToElement(
    registry,
    session,
    target.element,
    () => frameIsShown(session) && matchesFrameElement(session, target),
  );
}

/**
 * Scroll one session's page to an element, by its session id, once the
 * frame has listed layers that hold it, while `targets` still holds.
 */
export async function scrollSessionToElement(
  registry: ShellFrameRegistry,
  session: ShellFrameSession,
  element: number,
  targets: () => boolean = () => true,
): Promise<void> {
  const capture = captureFrame(session);
  const { mounted, layers } = await registry.inspection.runCurrent((current) =>
    prepareFrameElements(registry, session, current),
  );
  if (!currentFrameCapture(registry, capture)) throw new ObsoleteInspection();
  if (!targets()) throw new FrameError("missing-instance");
  requireElements(layers, [element]);
  await registry.elements.inspect(session, () =>
    registry.inspection.runCurrent(async () => {
      await mounted.scrollToElement(element);
      if (!currentFrameCapture(registry, capture))
        throw new ObsoleteInspection();
    }),
  );
}
