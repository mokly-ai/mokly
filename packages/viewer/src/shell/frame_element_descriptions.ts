/**
 * The descriptions that a host keeps of a frame's elements, under the
 * [element references contract](../../../../docs/protocol/mokly-element-references.md):
 * the viewer makes one at a hover, a click, or a pick, and finds the element
 * of one for a highlight or a scroll.
 */

import type { ElementBoundary } from "@mokly/frame";
import { FrameError } from "@mokly/frame/internal";

import type { ElementRef } from "../host/types.js";

import { describeLayer } from "./element_description.js";
import { matchElement } from "./element_match.js";
import type { FrameElementState } from "./frame_element_session.js";
import type {
  ShellFrameRegistry,
  ShellFrameSession,
} from "./frame_registry.js";

type ListedState = Extract<FrameElementState, { kind: "ready" }>;

/**
 * A frame's `missing-instance` answer to a request that names only session
 * ids of its latest list: the page removed a listed element, so the list is
 * stale, and the frame's `layers` event lists the layers again.
 */
export class StaleElementList extends FrameError {
  constructor() {
    super("missing-instance");
  }
}

/**
 * Send a request that names listed session ids, with a stale list marked.
 * `held` tells whether the caller still waits for the answer.
 */
export async function requestListedElements<T>(
  registry: ShellFrameRegistry,
  session: ShellFrameSession,
  request: () => Promise<T>,
  held?: () => boolean,
): Promise<T> {
  try {
    return await registry.elements.inspect(session, request, { held });
  } catch (error) {
    const code =
      typeof error === "object" && error !== null && "code" in error
        ? error.code
        : undefined;
    throw code === "missing-instance" ? new StaleElementList() : error;
  }
}

/**
 * Describe an element by session id from the frame's layers at the event.
 * Return null if the frame cannot name the element.
 */
export function describeFrameElement(
  registry: ShellFrameRegistry,
  session: ShellFrameSession,
  element: number | undefined,
): ElementRef | null {
  const state = registry.elements.getState(session);
  const { entryPath, stepIndex, viewport, colorScheme } = session.identity;
  if (element === undefined || state.kind !== "ready") return null;
  const layer = describeLayer(state.layers, state.usage.ranges, element);
  if (!layer || !viewport || !colorScheme) return null;
  return {
    screenPath: entryPath,
    ...(stepIndex === undefined ? {} : { stepIndex }),
    viewport,
    colorScheme,
    ...layer,
  };
}

/**
 * Find the session id of each described element in the frame's listed
 * layers. With `measured`, request the boxes of the matches in one call.
 * A description without a match rejects with `missing-instance`. A frame
 * that answers the request with `missing-instance` gives `StaleElementList`.
 */
export async function matchFrameElements(
  registry: ShellFrameRegistry,
  session: ShellFrameSession,
  { layers, mounted, usage }: ListedState,
  descriptions: readonly ElementRef[],
  measured: boolean,
): Promise<{
  elements: readonly number[];
  boundaries: readonly ElementBoundary[];
}> {
  const elements = descriptions.map((description) => {
    const match = matchElement(description, layers, usage.ranges);
    if (match.kind === "unavailable") throw new FrameError("missing-instance");
    return match.element;
  });
  const boundaries =
    measured && elements.length
      ? await requestListedElements(registry, session, () =>
          mounted.listElementBoundaries([...new Set(elements)]),
        )
      : [];
  return { elements, boundaries };
}
