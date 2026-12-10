/**
 * What Inspect's Selection section says of a selected element, under the
 * "Selection" rules of the
 * [inspector design](../../../../docs/protocol/mokly-component-inspector-design.md#selection).
 * The owner is the element's holding component, as a component row of the
 * Layers tree names it, also for slot content, or the entry when no instance
 * holds the element. The source is the element's own line, else the line
 * where its holding component is used, which the section writes after the
 * owner's title, else, for an element of the entry, the entry's file without
 * a line. A holding component whose use records no source gives no source.
 * The element's own fields, its tag, `id`, classes, and source, take the
 * names and the types of the Selection section, which shows them as they
 * are.
 */

import type { CatalogueUsage, ElementMapV1 } from "@mokly/model";
import type {
  ElementSource,
  SelectedElement,
} from "@mokly/ui/inspect-selection";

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

/**
 * The details of a selected element: its owner, and its own fields as the
 * Selection section takes them, without the keys of an `id` or a source that
 * it lacks.
 */
export type SelectedElementDetails = Pick<
  SelectedElement,
  "classes" | "idAttribute" | "source" | "tag"
> & { owner: SelectedElementOwner };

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
  const owner: SelectedElementOwner = holder
    ? {
        kind: "component",
        key: holder.key,
        copy: holder.id,
        title: record
          ? (titles.get(record.componentId) ?? record.componentId)
          : "",
        instanceId: record?.id ?? "",
      }
    : { kind: "entry", title: entry.title };
  const own = elementLine(map, element);
  const use = record?.source;
  const source: ElementSource | undefined = own
    ? { kind: "element", ...own }
    : holder
      ? use && { kind: "use", path: use.path, line: use.line }
      : entry.source === undefined
        ? undefined
        : { kind: "entry", path: entry.source };
  const id = elementId(map, element);
  return {
    owner,
    tag: elementTag(map, element),
    ...(id === undefined ? {} : { idAttribute: id }),
    classes: elementClasses(map, element),
    ...(source === undefined ? {} : { source }),
  };
}
