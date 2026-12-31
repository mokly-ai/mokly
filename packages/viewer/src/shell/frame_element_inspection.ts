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
  type FrameElementRead,
} from "./frame_element_targets.js";
import type { ShellInspectionEnd } from "./frame_inspection_types.js";
import {
  captureFrame,
  currentFrameCapture,
  frameIsShown,
  type ShellFrameCapture,
} from "./frame_instances.js";
import type { FrameLayers } from "./frame_layers.js";
import type {
  ShellFrameRegistry,
  ShellFrameSession,
} from "./frame_registry.js";
import { readElementRef } from "./host_targets.js";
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
 * The frames of a highlight whose list changed or reset after their match,
 * so that they match again. A frame whose latest list failed rejects with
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

/** Match descriptions in a frame's latest list, and measure each match. */
async function measureFrame(
  registry: ShellFrameRegistry,
  session: ShellFrameSession,
  descriptions: readonly ElementRef[],
  current: () => boolean,
  limit: number | undefined,
): Promise<FrameElementHighlight> {
  const matched = await matchLatestFrameElements(
    registry,
    session,
    descriptions,
    true,
    current,
    limit,
  );
  return {
    session,
    elements: new Set(matched.elements),
    layers: matched.state.layers,
    boundaries: matched.boundaries,
  };
}

/**
 * Bring the match of each frame to that frame's latest list, and give the
 * frames to `use` in the same task as the last check. A frame whose list
 * changed or reset matches again, alone, and a frame whose list stayed
 * current keeps its match. Without a stale frame, `use` gets `frames` itself.
 */
async function latestFrames<T>(
  registry: ShellFrameRegistry,
  scope: readonly ShellFrameSession[],
  references: readonly ElementRef[],
  frames: readonly FrameElementHighlight[],
  current: () => boolean,
  limit: number | undefined,
  captures: readonly ShellFrameCapture[],
  use: (frames: readonly FrameElementHighlight[]) => T,
): Promise<T> {
  let latest = frames;
  for (;;) {
    if (
      !current() ||
      captures.some((capture) => !currentFrameCapture(registry, capture))
    )
      throw new ObsoleteInspection();
    for (const reference of references)
      exactElementFrame(scope.filter(frameIsShown), reference);
    const stale = staleFrames(registry, latest);
    if (!stale.length) return use(latest);
    const again = await Promise.all(
      stale.map((session) =>
        measureFrame(
          registry,
          session,
          references.filter((reference) =>
            matchesFrameElement(session, reference),
          ),
          current,
          limit,
        ),
      ),
    );
    latest = latest.map(
      (frame) =>
        again.find(({ session }) => session === frame.session) ?? frame,
    );
  }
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
  const frames = await Promise.all(
    [...requested].map(([session, descriptions]) =>
      measureFrame(registry, session, descriptions, current, limit),
    ),
  );
  return latestFrames(
    registry,
    scope,
    references,
    frames,
    current,
    limit,
    captures,
    (latest) => latest,
  );
}

/**
 * The publication step of an element highlight, through which a host's
 * call, the new match after a list, and the restore after new usage publish.
 * It matches again only the frames whose list changed or reset since
 * `frames`, keeps the match of each frame whose list stayed current, and
 * calls `publish` in the same task as its last check, so each published
 * match comes from its frame's latest list. Without a stale frame, `publish`
 * gets `frames` itself. A frame whose latest list failed rejects with
 * `unavailable`.
 */
export function publishElementHighlight(
  registry: ShellFrameRegistry,
  scope: readonly ShellFrameSession[],
  references: readonly ElementRef[],
  frames: readonly FrameElementHighlight[],
  current: () => boolean,
  publish: (frames: readonly FrameElementHighlight[]) => void,
  limit?: number,
): Promise<void> {
  return latestFrames(
    registry,
    scope,
    references,
    frames,
    current,
    limit,
    frames.map(({ session }) => captureFrame(session)),
    publish,
  );
}

/**
 * Scroll the element of a description into view in the frame of its scope.
 * A frame that answers the scroll with `missing-instance`, because its page
 * replaced the element, matches again in its next list. When that list
 * fails, the call rejects with `unavailable`, also when the same failure ends
 * the pick or the highlight beside the call.
 */
export async function scrollToFrameElement(
  registry: ShellFrameRegistry,
  scope: readonly ShellFrameSession[],
  reference: ElementRef,
): Promise<void> {
  const target = readElementRef(reference);
  if (!target) throw new FrameError("missing-instance");
  const session = exactElementFrame(scope, target);
  const capture = captureFrame(session);
  const { inspection } = registry;
  const ended = (end: ShellInspectionEnd) =>
    end.kind === "lost" &&
    end.lost.includes(session) &&
    currentFrameCapture(registry, capture)
      ? new FrameError("unavailable")
      : undefined;
  for (let read: FrameElementRead = "prepare"; ; read = "latest") {
    const { state, element } = await inspection.runCurrent(async (current) => {
      const matched = await matchLatestFrameElements(
        registry,
        session,
        [target],
        false,
        current,
        NEXT_LIST_LIMIT,
        read,
      );
      if (!currentFrameCapture(registry, capture))
        throw new ObsoleteInspection();
      if (!frameIsShown(session) || !matchesFrameElement(session, target))
        throw new FrameError("missing-instance");
      return { state: matched.state, element: matched.elements[0]! };
    }, ended);
    try {
      // The fence runs inside the request, so a pick that a frame error
      // ends still lets the call reject with that error.
      await requestListedElements(registry, session, () =>
        inspection.runCurrent(async () => {
          await state.mounted.scrollToElement(element);
          if (!currentFrameCapture(registry, capture))
            throw new ObsoleteInspection();
        }, ended),
      );
      return;
    } catch (error) {
      if (!(error instanceof StaleElementList)) throw error;
    }
    const listed = await inspection.runCurrent(
      (current) =>
        nextFrameList(registry, session, state, current, NEXT_LIST_LIMIT),
      ended,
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
