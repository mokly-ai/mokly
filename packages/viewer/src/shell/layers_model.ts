/**
 * The Layers model of one frame's page: the head's states and the tree's
 * rows, from the frame's usage and its element state. The model gives
 * states, not copy; a container draws them.
 * - The usage line waits while the usage is pending and is unavailable while
 *   it is unavailable. A ready usage without instances is empty; otherwise
 *   the line counts the instance records and their distinct components, so
 *   an instance with several copies counts once.
 * - While the usage is ready, the element-details line is loading until the
 *   frame's map is read and checked, unavailable when the frame has no
 *   element details, and absent when it has them.
 * - While the usage is ready, the tree has an element row for each map row,
 *   a component row for each instance range, and a slot row for each slot
 *   range when the frame has element details, and its component rows alone
 *   without them.
 */

import type {
  CatalogueUsage,
  ComponentInstanceRecord,
  ComponentSlotRecord,
  ElementMapV1,
} from "@mokly/model";

import { elementMapMatchesUsage } from "../catalogue/element_map_usage.js";

import {
  FRAME_USAGE_UNAVAILABLE,
  type FrameElementState,
} from "./frame_element_session.js";
import { readyFrameUsage } from "./frame_instances.js";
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

export type LayersUsageLine =
  | { kind: "waiting" }
  | { kind: "unavailable" }
  | { kind: "empty" }
  | { kind: "count"; instances: number; components: number };

export interface LayersHead {
  usage: LayersUsageLine;
  /** The element-details line while the usage is ready, if one shows. */
  elementDetails: "loading" | "unavailable" | undefined;
}

/** The rows of a frame's tree, and what their names read. */
export interface LayersTree {
  links: LayersLinks;
  /** The checked map, while the frame has element details. */
  map: ElementMapV1 | undefined;
  usage: ReadyUsage;
  entryTitle: string;
  titles: ReadonlyMap<string, string>;
  instances: ReadonlyMap<string, ComponentInstanceRecord>;
  slots: ReadonlyMap<string, ComponentSlotRecord>;
}

export interface LayersModel {
  head: LayersHead;
  /** The tree, while the usage is ready. */
  tree: LayersTree | undefined;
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
        usage: { kind: usage.status === "pending" ? "waiting" : "unavailable" },
        elementDetails: undefined,
      },
      tree: undefined,
    };
  // A map of another usage revision waits for the read of the current one.
  const map =
    elements.kind === "ready" && elementMapMatchesUsage(elements.map, usage)
      ? elements.map
      : undefined;
  return {
    head: {
      usage: usageLine(usage),
      elementDetails: map
        ? undefined
        : elements.kind === "unavailable" || elements.kind === "unsupported"
          ? "unavailable"
          : "loading",
    },
    tree: {
      links: map
        ? elementLinks(map, usage.ranges)
        : componentLinks(usage.ranges),
      map,
      usage,
      entryTitle,
      titles,
      instances: new Map(usage.instances.map((record) => [record.key, record])),
      slots: new Map(usage.slots.map((record) => [record.key, record])),
    },
  };
}

function usageLine(usage: ReadyUsage): LayersUsageLine {
  const { instances } = usage;
  if (instances.length === 0) return { kind: "empty" };
  return {
    kind: "count",
    instances: instances.length,
    components: new Set(instances.map(({ componentId }) => componentId)).size,
  };
}

/**
 * The model's inputs of a frame's session: its usage while the viewer can
 * inspect it, and its element state. A frame without a session, or whose
 * page failed to load, holds no page. While the page loads, the usage waits
 * until the mount adopts it.
 */
export function frameLayersSources(
  registry: ShellFrameRegistry,
  session: ShellFrameSession | undefined,
): Pick<LayersInput, "elements" | "usage"> {
  if (!session || session.status === "error")
    return {
      usage: { status: "unavailable" },
      elements: FRAME_USAGE_UNAVAILABLE,
    };
  const waits =
    session.status !== "ready" || session.usage.status === "pending";
  return {
    usage: waits
      ? { status: "pending" }
      : (readyFrameUsage(session) ?? { status: "unavailable" }),
    elements: registry.elements.getState(session),
  };
}
