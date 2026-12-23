/**
 * What Inspect's Selection section and the compact layout's pill say of the
 * canvas selection: a selected instance's component, frame, supplied props
 * and slots, size, box model and source file; a selected element's holding
 * component or entry, frame, tag, `id`, classes, size, box model and source;
 * or a selected frame's page or component, label, size and source. The sizes
 * are whole CSS pixels.
 */

import type { ComponentInstanceRecord } from "@mokly/model";
import type {
  InspectSelectionState,
  SelectedElement,
} from "@mokly/ui/inspect-selection";
import type {
  SelectionPillElement,
  SelectionPillInstance,
} from "@mokly/ui/selection-pill";

import { decodeProps } from "../components/codec.js";
import type { ComponentViewRecord } from "../components/view_types.js";
import type { GeneratedComponentView } from "../components/views.js";
import { viewHref } from "../navigation/routes.js";

import type { CanvasFrameSize } from "./canvas_frame_size.js";
import {
  framesViews,
  viewportFrameLabel,
  type CanvasFramePlan,
} from "./canvas_frames.js";
import type { CanvasSelected } from "./canvas_selection.js";
import type { BoxReading } from "./frame_box_reader.js";
import type { SelectedElementView } from "./use_selected_element.js";
import type { WorkspaceData, WorkspaceVariant } from "./workspace_data.js";
import { propValues } from "./workspace_props.js";

/** The selected instance's record and its frame's usage, if they are known. */
export interface SelectedInstanceRecord {
  instance: ComponentInstanceRecord;
  plan: CanvasFramePlan;
  usage: ComponentViewRecord;
}

/**
 * The record of the selected instance on its frame, from the views that the
 * frames show, an edit's renders included.
 */
export function selectedInstanceRecord(
  selected: CanvasSelected | undefined,
  plans: readonly CanvasFramePlan[],
  views: readonly GeneratedComponentView[],
): SelectedInstanceRecord | undefined {
  if (selected?.kind !== "instance") return undefined;
  const plan = plans.find((candidate) => candidate.key === selected.frame);
  const usage = plan
    ? framesViews(views, [{ ...plan, hidden: false }])[0]?.usage
    : undefined;
  const instance = usage?.instances.find(
    (candidate) => candidate.key === selected.key,
  );
  return plan && usage && instance ? { instance, plan, usage } : undefined;
}

/** A frame's name in the Selection section, without the compact slug. */
export function frameName(plan: CanvasFramePlan): string {
  return plan.kind === "component"
    ? plan.label
    : viewportFrameLabel(plan.viewport, plan.scheme);
}

/** The size and the box model of a reading, as the Selection section shows them. */
function measuredParts(
  reading: BoxReading | undefined,
): Pick<SelectedElement, "boxModel" | "size"> {
  const sizes = reading?.sizes;
  return {
    ...(sizes
      ? {
          boxModel: {
            ...sizes.padding,
            height: sizes.contentHeight,
            width: sizes.contentWidth,
          },
        }
      : {}),
    ...(reading
      ? {
          size: {
            height: Math.round(reading.box.height),
            width: Math.round(reading.box.width),
          },
        }
      : {}),
  };
}

/**
 * What the Selection section shows of a selected element: its own fields as
 * the details give them, with its holder, its frame, and its measurements.
 */
function elementState(
  { details }: SelectedElementView,
  plan: CanvasFramePlan,
  reading: BoxReading | undefined,
): SelectedElement {
  const { owner, ...own } = details;
  return {
    kind: "element",
    ...measuredParts(reading),
    ...own,
    frame: frameName(plan),
    holder:
      owner.kind === "component"
        ? { kind: "instance", id: owner.instanceId, title: owner.title }
        : { kind: "entry", title: owner.title },
  };
}

/**
 * What the Selection section shows of a frame: the page, or the component
 * whose variant the frame shows, and the entry's source file. A removed
 * variant has no frame on the canvas, so it has no size.
 */
function frameState(
  data: WorkspaceData,
  frame: string,
  source: string | undefined,
  size?: CanvasFrameSize,
): InspectSelectionState {
  const { entry } = data;
  return {
    kind: "frame",
    entry: {
      kind: entry.kind,
      title: (data.component ?? entry).title,
    },
    frame,
    ...(size
      ? {
          size: {
            height: Math.round(size.height),
            width: Math.round(size.width),
          },
        }
      : {}),
    ...(source ? { source } : {}),
  };
}

/** The slots that an instance fills, each with who supplies it. */
export function instanceSlots(
  usage: ComponentViewRecord,
  key: string,
): readonly string[] {
  return usage.slots
    .filter((slot) => slot.instanceKey === key)
    .map(
      (slot) =>
        `${slot.name} · ${
          slot.owner.kind === "entry"
            ? "Supplied by this page"
            : "Supplied by a parent component"
        }`,
    );
}

/** What the Selection section shows. */
export function selectionDetails({
  data,
  element,
  frameSize,
  plans,
  reading,
  record,
  removedRow,
  selected,
  sourceOf,
}: {
  data: WorkspaceData;
  /** The selected element, while its frame's listed layers hold it. */
  element: SelectedElementView | undefined;
  /** The nominal size of a frame, by its key. */
  frameSize(key: string): CanvasFrameSize;
  /** The source file of a component, by its path. */
  sourceOf(path: string): string | undefined;
  plans: readonly CanvasFramePlan[];
  reading: BoxReading | undefined;
  record: SelectedInstanceRecord | undefined;
  /** The routed removed variant, whose saved props Inspect keeps. */
  removedRow: WorkspaceVariant | undefined;
  selected: CanvasSelected | undefined;
}): InspectSelectionState {
  if (selected?.kind === "frame") {
    const plan = plans.find((candidate) => candidate.key === selected.frame);
    if (!plan) return { kind: "none" };
    return frameState(
      data,
      frameName(plan),
      sourceOf(plan.entry.path),
      frameSize(plan.key),
    );
  }
  if (!selected && removedRow) {
    const { details, title } = removedRow.value;
    return frameState(data, `${title} · Removed`, details.sourcePath);
  }
  if (selected?.kind === "element") {
    const plan = plans.find((candidate) => candidate.key === selected.frame);
    return plan && element
      ? elementState(element, plan, reading)
      : { kind: "none" };
  }
  if (!record) return { kind: "none" };
  const { instance, plan, usage } = record;
  const component = data.components.find(
    (candidate) => candidate.path === instance.componentId,
  );
  const values = decodeProps(instance.props);
  const source = sourceOf(instance.componentId);
  return {
    kind: "instance",
    ...measuredParts(reading),
    component: {
      ...(component ? { href: viewHref(component.path) } : {}),
      title: component?.title ?? instance.componentId,
    },
    frame: frameName(plan),
    props: propValues(Object.keys(values), values),
    slots: instanceSlots(usage, instance.key),
    ...(source ? { source } : {}),
  };
}

/** What the compact layout's pill names, without its press. */
export type PillDetails =
  Omit<SelectionPillElement, "onOpen"> | Omit<SelectionPillInstance, "onOpen">;

/**
 * What the compact layout's pill names of a selected instance or element:
 * an instance's component and first prop, or an element's name and its
 * holder's title, and the left padding of either when it has a box model.
 */
export function pillDetails(
  details: InspectSelectionState,
  reading: BoxReading | undefined,
  element: SelectedElementView | undefined,
): PillDetails | undefined {
  const padding = reading?.sizes?.padding.left;
  const padded = padding === undefined ? {} : { padding };
  if (details.kind === "element")
    return element
      ? {
          kind: "element",
          holder: details.holder.title,
          name: element.name,
          ...padded,
        }
      : undefined;
  if (details.kind !== "instance") return undefined;
  const [first] = details.props;
  return {
    component: details.component.title,
    ...padded,
    ...(first ? { prop: first } : {}),
  };
}
