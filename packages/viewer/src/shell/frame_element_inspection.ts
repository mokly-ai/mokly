import type { ElementBoundary } from "@mokly/frame";
import { FrameError } from "@mokly/frame/internal";
import type { ElementMapV1 } from "@mokly/model";

import type { ElementRef } from "../host/types.js";

import {
  exactElementFrame,
  matchesFrameElement,
  prepareFrameElements,
  requireElementNumbers,
} from "./frame_element_targets.js";
import {
  captureFrame,
  currentFrameCapture,
  frameIsShown,
} from "./frame_instances.js";
import type {
  ShellFrameRegistry,
  ShellFrameSession,
} from "./frame_registry.js";
import { ObsoleteInspection } from "./inspection_work.js";

export interface FrameElementHighlight {
  session: ShellFrameSession;
  numbers: ReadonlySet<number>;
  map: ElementMapV1;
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
    const numbers = requested.get(session) ?? new Set();
    numbers.add(reference.element);
    requested.set(session, numbers);
  }
  const captures = [...requested.keys()].map(captureFrame);
  const targets = await Promise.all(
    [...requested].map(async ([session, numbers]) => {
      const { mounted, map } = await prepareFrameElements(
        registry,
        session,
        current,
      );
      const list = [...numbers];
      requireElementNumbers(map, list);
      const boundaries = await registry.elements.inspect(
        session,
        "element",
        () => mounted.listElementBoundaries(list),
      );
      return { session, numbers, map, boundaries };
    }),
  );
  if (
    !current() ||
    captures.some((capture) => !currentFrameCapture(registry, capture))
  )
    throw new ObsoleteInspection();
  for (const reference of references)
    exactElementFrame(scope.filter(frameIsShown), reference);
  for (const { session } of targets) {
    const state = registry.elements.getState(session);
    if (state.kind === "unavailable" && state.reason === "check")
      throw new FrameError("invalid-boundary");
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
 * Scroll one session's page to a numbered element after the frame's runtime
 * check passes, while `targets` still holds after the check.
 */
export async function scrollSessionToElement(
  registry: ShellFrameRegistry,
  session: ShellFrameSession,
  element: number,
  targets: () => boolean = () => true,
): Promise<void> {
  const capture = captureFrame(session);
  const { mounted, map } = await registry.inspection.runCurrent((current) =>
    prepareFrameElements(registry, session, current),
  );
  if (!currentFrameCapture(registry, capture)) throw new ObsoleteInspection();
  if (!targets()) throw new FrameError("missing-instance");
  requireElementNumbers(map, [element]);
  await registry.elements.inspect(session, "element", () =>
    registry.inspection.runCurrent(async () => {
      await mounted.scrollToElement(element);
      if (!currentFrameCapture(registry, capture))
        throw new ObsoleteInspection();
    }),
  );
}
