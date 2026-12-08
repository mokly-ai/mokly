/**
 * What Inspect's Selection section says of a selected element, in the
 * viewer's terms, under the "Selection" rules of the
 * [inspector design](../../../../docs/protocol/mokly-component-inspector-design.md#selection).
 * The owner is the element's holding component, as a component row of the
 * Layers tree names it, also for slot content, or the entry when no instance
 * holds the element. The source is the element's own line, else the line
 * where its holding component is used, after the component's title, else,
 * for an element of the entry, the entry's file without a line. A holding
 * component whose use records no source gives no source.
 */

import type { CatalogueUsage, ElementMapV1 } from "@mokly/model";

import {
  elementClasses,
  elementId,
  elementLine,
  elementTag,
} from "./frame_element_targets.js";
import { elementHolder } from "./holding_component.js";

type ReadyUsage = Extract<CatalogueUsage, { status: "ready" }>;

/** What holds a selected element on its page. */
export type SelectedElementOwner =
  | {
      kind: "component";
      /** The instance key of the holding component. */
      key: string;
      /** The range id of the copy that holds the element. */
      copy: string;
      /** The title of the instance's component. */
      title: string;
      /** The instance's id, such as `primary`. */
      instanceId: string;
    }
  | { kind: "entry"; title: string };

/** Where a selected element comes from. */
export type SelectedElementSource =
  /** The element's own line, in the file of its writer. */
  | { kind: "element"; path: string; line: number }
  /** The line where its holding component, by title, is used. */
  | { kind: "use"; component: string; path: string; line: number }
  /** The entry's source file, for an element of the entry. */
  | { kind: "entry"; path: string };

export interface SelectedElementDetails {
  owner: SelectedElementOwner;
  /** The element's tag, such as `button`. */
  tag: string;
  /** The element's authored `id`, if it has one. */
  id: string | undefined;
  /** The classes of its authored `class`, in their order. */
  classes: readonly string[];
  source: SelectedElementSource | undefined;
}

/**
 * The Selection section's details of `element`, from its frame's checked map
 * and ready usage; none while the frame lacks either or the map lacks the
 * element.
 */
export function selectedElementDetails({
  element,
  entry,
  map,
  titles,
  usage,
}: {
  element: number;
  /** The frame's entry: its title, and its source file when it has one. */
  entry: { title: string; source: string | undefined };
  /** The frame's checked map, from `checkedElements`. */
  map: ElementMapV1 | undefined;
  /** The title of each component, by its path. */
  titles: ReadonlyMap<string, string>;
  usage: ReadyUsage | undefined;
}): SelectedElementDetails | undefined {
  if (!map?.rows[element] || !usage) return undefined;
  const holder = elementHolder(map, usage.ranges, element);
  const record =
    holder && usage.instances.find((candidate) => candidate.key === holder.key);
  const title = record
    ? (titles.get(record.componentId) ?? record.componentId)
    : "";
  const owner: SelectedElementOwner = holder
    ? {
        kind: "component",
        key: holder.key,
        copy: holder.id,
        title,
        instanceId: record?.id ?? "",
      }
    : { kind: "entry", title: entry.title };
  const own = elementLine(map, element);
  const use = record?.source;
  const source: SelectedElementSource | undefined = own
    ? { kind: "element", ...own }
    : holder
      ? use && { kind: "use", component: title, path: use.path, line: use.line }
      : entry.source === undefined
        ? undefined
        : { kind: "entry", path: entry.source };
  return {
    owner,
    tag: elementTag(map, element),
    id: elementId(map, element),
    classes: elementClasses(map, element),
    source,
  };
}
