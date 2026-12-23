/**
 * The Layers model of one frame's page: the head's states, the counts of its
 * components, and the tree's rows, from the frame's usage and its element
 * state. The model gives states, not copy; a container draws them.
 * - The head's usage waits while the usage is pending and is unavailable
 *   while it is unavailable.
 * - A ready usage counts the instance records and their distinct components,
 *   so an instance with several copies counts once.
 * - While the usage is ready, the element-details line of
 *   `frame_element_details.ts` is loading until the frame has its listed
 *   layers, unavailable when the frame has no element details, and absent
 *   when it has them. Inspect's Selection section takes the same line.
 * - While the usage is ready, the tree has an element row for each layer, a
 *   component row for each instance range, and a slot row for each slot
 *   range when the frame has element details, and its component rows alone
 *   without them.
 * - A frame without a mounted session waits while its plan holds a page,
 *   which its mount reads next, and is unavailable while it holds none, such
 *   as a screen's frame of a viewport or a scheme without a view.
 * The head and the rows take the records of `@mokly/ui/layers-tree`, which
 * draws them.
 */

import type {
  CatalogueUsage,
  ComponentInstanceRecord,
  ComponentSlotRecord,
} from "@mokly/model";
import type { LayersTreeHead } from "@mokly/ui/layers-tree";

import type { CanvasFramePlan } from "./canvas_frames.js";
import { frameSessions } from "./canvas_selection_frames.js";
import { elementDetailsLine, listedElements } from "./frame_element_details.js";
import {
  FRAME_USAGE_UNAVAILABLE,
  type FrameElementState,
} from "./frame_element_session.js";
import { frameUsageState } from "./frame_instances.js";
import type { FrameLayers } from "./frame_layers.js";
import type {
  ShellFrameRegistry,
  ShellFrameSession,
} from "./frame_registry.js";
import { elementLinks } from "./layers_element_links.js";
import { componentLinks, type LayersLinks } from "./layers_links.js";

type ReadyUsage = Extract<CatalogueUsage, { status: "ready" }>;

export interface LayersInput {
  /**
   * The frame's usage: `unavailable` for a usage that the viewer cannot
   * inspect and for a frame that holds no page.
   */
  usage: CatalogueUsage;
  elements: FrameElementState;
  /** The title of the frame's entry, which names a slot's entry writer. */
  entryTitle: string;
  /** The title of each component, by its path. */
  titles: ReadonlyMap<string, string>;
}

/** The rows of a frame's tree, and what their names read. */
export interface LayersTreeModel {
  links: LayersLinks;
  /** The listed layers, while the frame has element details. */
  layers: FrameLayers | undefined;
  usage: ReadyUsage;
  entryTitle: string;
  titles: ReadonlyMap<string, string>;
  instances: ReadonlyMap<string, ComponentInstanceRecord>;
  slots: ReadonlyMap<string, ComponentSlotRecord>;
}

export interface LayersModel {
  head: LayersTreeHead;
  /** The frame's instances and their components, while the usage is ready. */
  components: { instances: number; components: number } | undefined;
  /** The tree, while the usage is ready. */
  tree: LayersTreeModel | undefined;
}

export function layersModel({
  elements,
  entryTitle,
  titles,
  usage,
}: LayersInput): LayersModel {
  if (usage.status !== "ready")
    return {
      head: {
        usage: usage.status === "pending" ? "waiting" : "unavailable",
        elementDetails: undefined,
      },
      components: undefined,
      tree: undefined,
    };
  // Layers of usage that names other regions wait for a list of this usage.
  const layers = listedElements(usage, elements)?.layers;
  return {
    head: {
      usage: undefined,
      elementDetails: elementDetailsLine(usage, elements),
    },
    components: {
      instances: usage.instances.length,
      components: new Set(usage.instances.map(({ componentId }) => componentId))
        .size,
    },
    tree: {
      links: layers
        ? elementLinks(layers, usage.ranges)
        : componentLinks(usage.ranges),
      layers,
      usage,
      entryTitle,
      titles,
      instances: new Map(usage.instances.map((record) => [record.key, record])),
      slots: new Map(usage.slots.map((record) => [record.key, record])),
    },
  };
}

/**
 * Whether a frame's tree holds a row, without the cost of its model: a
 * listed layer, or an instance of its ready usage.
 */
export function layersHold({
  elements,
  usage,
}: Pick<LayersInput, "elements" | "usage">): boolean {
  if (usage.status !== "ready") return false;
  if (usage.instances.length > 0) return true;
  return (listedElements(usage, elements)?.layers.layers.length ?? 0) > 0;
}

/** The model's inputs of a frame, and the session they came from. */
export interface FrameLayersSources extends Pick<
  LayersInput,
  "elements" | "usage"
> {
  session: ShellFrameSession | undefined;
}

/**
 * The model's inputs of a mounted session: its usage as the guard of
 * `frameUsageState` gives it, and its element state.
 */
export function sessionLayersSources(
  registry: ShellFrameRegistry,
  session: ShellFrameSession,
): Pick<LayersInput, "elements" | "usage"> {
  return {
    usage: frameUsageState(session),
    elements: registry.elements.getState(session),
  };
}

// Constants, so that a caller can keep the identity of unchanged sources.
const PENDING: CatalogueUsage = { status: "pending" };
const UNAVAILABLE: CatalogueUsage = { status: "unavailable" };

/**
 * The model's inputs of a canvas frame: those of its newest mounted session,
 * else pending usage while the plan holds a page and unavailable usage while
 * it holds none, with no element details. No frame, such as on a canvas that
 * draws none, holds no page. `sessions` are the frames' newest sessions, for
 * a caller that reads several frames.
 */
export function frameLayersSources(
  registry: ShellFrameRegistry | undefined,
  frame: CanvasFramePlan | undefined,
  sessions = registry && frame && frameSessions(registry.values(), [frame]),
): FrameLayersSources {
  const session = frame && sessions?.get(frame.key);
  if (registry && session)
    return { session, ...sessionLayersSources(registry, session) };
  return {
    session,
    usage: frame?.view ? PENDING : UNAVAILABLE,
    elements: FRAME_USAGE_UNAVAILABLE,
  };
}
