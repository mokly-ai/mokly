import type { ElementBoundary } from "@mokly/frame";
import { FrameError } from "@mokly/frame/internal";

import type { ElementRef } from "../host/types.js";

import {
  requestListedElements,
  StaleElementList,
} from "./frame_element_descriptions.js";
import {
  matchLatestFrameElements,
  NEXT_LIST_LIMIT,
  nextFrameList,
} from "./frame_element_latest.js";
import { listFailed } from "./frame_element_session.js";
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
 * The frames of a highlight whose list changed after their match, so that
 * they match again. A frame whose latest list failed rejects with
 * `unavailable`.
 */
function staleFrames(
  registry: ShellFrameRegistry,
  frames: readonly FrameElementHighlight[],
): ShellFrameSession[] {
  const stale: ShellFrameSession[] = [];
  for (const { session, layers } of frames) {
    const state = registry.elements.getState(session);
    if (listFailed(state)) throw new FrameError("unavailable");
    if (state.kind !== "ready" || state.layers !== layers) stale.push(session);
  }
  return stale;
}

/**
 * Match every description of a highlight in the latest list of the frame
 * that shows its scope, and measure each matched element. A frame whose
 * match turns stale matches again, and the highlight settles only when the
 * match of each frame comes from that frame's latest list. `limit` bounds
 * each wait for a frame's next list.
 */
export async function measureElementHighlight(
  registry: ShellFrameRegistry,
  scope: readonly ShellFrameSession[],
  references: readonly ElementRef[],
  current: () => boolean,
  limit?: number,
): Promise<readonly FrameElementHighlight[]> {
  const requested = new Map<ShellFrameSession, ElementRef[]>();
  for (const reference of references) {
    const session = exactElementFrame(scope, reference);
    const descriptions = requested.get(session) ?? [];
    descriptions.push(reference);
    requested.set(session, descriptions);
  }
  const captures = [...requested.keys()].map(captureFrame);
  const measure = async (
    session: ShellFrameSession,
  ): Promise<FrameElementHighlight> => {
    const matched = await matchLatestFrameElements(
      registry,
      session,
      requested.get(session)!,
      true,
      current,
      limit,
    );
    const elements = new Set(matched.elements);
    const boundaries = matched.boundaries.filter(({ element }) =>
      elements.has(element),
    );
    return { session, elements, layers: matched.state.layers, boundaries };
  };
  let frames = await Promise.all([...requested.keys()].map(measure));
  for (;;) {
    if (
      !current() ||
      captures.some((capture) => !currentFrameCapture(registry, capture))
    )
      throw new ObsoleteInspection();
    for (const reference of references)
      exactElementFrame(scope.filter(frameIsShown), reference);
    const stale = staleFrames(registry, frames);
    if (!stale.length) return frames;
    const again = await Promise.all(stale.map(measure));
    frames = frames.map(
      (frame) =>
        again.find(({ session }) => session === frame.session) ?? frame,
    );
  }
}

/**
 * Scroll the element of a description into view in the frame of its scope.
 * A frame that answers the scroll with `missing-instance`, because its page
 * replaced the element, matches again in its next list.
 */
export async function scrollToFrameElement(
  registry: ShellFrameRegistry,
  scope: readonly ShellFrameSession[],
  reference: ElementRef,
): Promise<void> {
  const target = { ...reference };
  const session = exactElementFrame(scope, target);
  const capture = captureFrame(session);
  const { inspection } = registry;
  for (;;) {
    const { state, element } = await inspection.runCurrent(async (current) => {
      const matched = await matchLatestFrameElements(
        registry,
        session,
        [target],
        false,
        current,
        NEXT_LIST_LIMIT,
      );
      if (!currentFrameCapture(registry, capture))
        throw new ObsoleteInspection();
      if (!frameIsShown(session) || !matchesFrameElement(session, target))
        throw new FrameError("missing-instance");
      return { state: matched.state, element: matched.elements[0]! };
    });
    try {
      // The fence runs inside the request, so a pick that a frame error
      // ends still lets the call reject with that error.
      await requestListedElements(registry, session, () =>
        inspection.runCurrent(async () => {
          await state.mounted.scrollToElement(element);
          if (!currentFrameCapture(registry, capture))
            throw new ObsoleteInspection();
        }),
      );
      return;
    } catch (error) {
      if (!(error instanceof StaleElementList)) throw error;
    }
    const listed = await inspection.runCurrent((current) =>
      nextFrameList(registry, session, state, current, NEXT_LIST_LIMIT),
    );
    if (!listed) throw new FrameError("missing-instance");
  }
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
