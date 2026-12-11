import type { ElementBoundary } from "@mokly/frame";
import { FrameError } from "@mokly/frame/internal";

import type { ElementRef } from "../host/types.js";

import { matchFrameElements } from "./frame_element_descriptions.js";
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
  /** The layers that the frame's descriptions matched. */
  layers: FrameLayers;
  boundaries: readonly ElementBoundary[];
}

/**
 * Match every description of a highlight in the listed layers of the frame
 * that shows its scope, and measure each matched element.
 */
export async function measureElementHighlight(
  registry: ShellFrameRegistry,
  scope: readonly ShellFrameSession[],
  references: readonly ElementRef[],
  current: () => boolean,
): Promise<readonly FrameElementHighlight[]> {
  const requested = new Map<ShellFrameSession, ElementRef[]>();
  for (const reference of references) {
    const session = exactElementFrame(scope, reference);
    const descriptions = requested.get(session) ?? [];
    descriptions.push(reference);
    requested.set(session, descriptions);
  }
  const captures = [...requested.keys()].map(captureFrame);
  const targets = await Promise.all(
    [...requested].map(async ([session, descriptions]) => {
      const state = await prepareFrameElements(registry, session, current);
      const matched = await matchFrameElements(
        registry,
        session,
        state,
        descriptions,
        true,
      );
      const elements = new Set(matched.elements);
      const boundaries = matched.boundaries.filter(({ element }) =>
        elements.has(element),
      );
      return { session, elements, layers: state.layers, boundaries };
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

/** Scroll the element of a description into view in the frame of its scope. */
export async function scrollToFrameElement(
  registry: ShellFrameRegistry,
  scope: readonly ShellFrameSession[],
  reference: ElementRef,
): Promise<void> {
  const target = { ...reference };
  const session = exactElementFrame(scope, target);
  const capture = captureFrame(session);
  const targets = () =>
    frameIsShown(session) && matchesFrameElement(session, target);
  const element = await registry.inspection.runCurrent(async (current) => {
    const state = await prepareFrameElements(registry, session, current);
    if (!targets()) throw new FrameError("missing-instance");
    const { elements } = await matchFrameElements(
      registry,
      session,
      state,
      [target],
      false,
    );
    if (!currentFrameCapture(registry, capture)) throw new ObsoleteInspection();
    return elements[0]!;
  });
  await scrollSessionToElement(registry, session, element, targets);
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
