/**
 * The descriptions that a host keeps of a frame's elements, under the
 * [element references contract](../../../../docs/protocol/mokly-element-references.md):
 * the viewer makes one at a hover, a click, or a pick, and finds the element
 * of one for a highlight or a scroll.
 */

import type { ElementBoundary } from "@mokly/frame";
import { FrameError } from "@mokly/frame/internal";

import type { ElementRef } from "../host/types.js";

import {
  describeLayer,
  ownerTops,
  placeInOwner,
} from "./element_description.js";
import { planElementMatch } from "./element_match.js";
import type { FrameElementState } from "./frame_element_session.js";
import type {
  ShellFrameRegistry,
  ShellFrameSession,
} from "./frame_registry.js";

type ListedState = Extract<FrameElementState, { kind: "ready" }>;

/** The most session ids of one measurement request of the frame. */
const MAX_REQUEST = 1024;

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

/** Send a request that names listed session ids, with a stale list marked. */
export async function requestListedElements<T>(
  registry: ShellFrameRegistry,
  session: ShellFrameSession,
  request: () => Promise<T>,
): Promise<T> {
  try {
    return await registry.elements.inspect(session, request);
  } catch (error) {
    const code =
      typeof error === "object" && error !== null && "code" in error
        ? error.code
        : undefined;
    throw code === "missing-instance" ? new StaleElementList() : error;
  }
}

/**
 * The description of the element with a session id in a frame's layers, or
 * null when the frame holds no layers with it. The layer fields come from
 * the layers that the frame holds at the call, the moment of the event, and
 * the position from a measurement of the element and its owner's top
 * elements. A measurement that fails gives no position.
 */
export function describeFrameElement(
  registry: ShellFrameRegistry,
  session: ShellFrameSession,
  element: number | undefined,
): Promise<ElementRef> | null {
  const state = registry.elements.getState(session);
  const { entryPath, stepIndex, viewport, colorScheme } = session.identity;
  if (element === undefined || state.kind !== "ready") return null;
  const layer = describeLayer(state.layers, state.usage.ranges, element);
  if (!layer || !viewport || !colorScheme) return null;
  const reference = {
    screenPath: entryPath,
    ...(stepIndex === undefined ? {} : { stepIndex }),
    viewport,
    colorScheme,
    ...layer,
  };
  const tops = ownerTops(state.layers, element);
  return measurePlace(registry, session, state, element, tops).then(
    (position) => ({ ...reference, position }),
  );
}

async function measurePlace(
  registry: ShellFrameRegistry,
  session: ShellFrameSession,
  { mounted }: ListedState,
  element: number,
  tops: readonly number[],
): Promise<ElementRef["position"]> {
  const elements = [...new Set([element, ...tops])];
  if (elements.length > MAX_REQUEST) return null;
  try {
    const boundaries = await registry.elements.inspect(session, () =>
      mounted.listElementBoundaries(elements),
    );
    const boxes = new Map(boundaries.map((entry) => [entry.element, entry]));
    return placeInOwner(
      boxes.get(element)?.boxes ?? [],
      tops.flatMap((top) => boxes.get(top)?.boxes ?? []),
    );
  } catch {
    return null;
  }
}

/**
 * The element of each description in a frame's listed layers, by its
 * session id. One request measures the candidates and the owner's top
 * elements of each guess that positions decide, and, with `measured`, every
 * matched element too. A description that matches no element rejects with
 * `missing-instance`, and a frame that answers the request with
 * `missing-instance` rejects with `StaleElementList`.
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
  const plans = descriptions.map((description) =>
    planElementMatch(description, layers, usage.ranges),
  );
  const wanted = new Set<number>();
  for (const plan of plans) {
    if (plan.kind === "unavailable") throw new FrameError("missing-instance");
    if (plan.kind === "measure")
      for (const element of plan.elements) wanted.add(element);
    else if (measured) wanted.add(plan.element);
  }
  const boundaries = wanted.size
    ? await requestListedElements(registry, session, () =>
        mounted.listElementBoundaries([...wanted]),
      )
    : [];
  const boxes = new Map(boundaries.map((entry) => [entry.element, entry]));
  const elements = plans.map((plan) => {
    const result =
      plan.kind === "measure"
        ? plan.decide((element) => boxes.get(element)?.boxes)
        : plan;
    if (result.kind === "unavailable") throw new FrameError("missing-instance");
    return result.element;
  });
  return { elements, boundaries };
}
