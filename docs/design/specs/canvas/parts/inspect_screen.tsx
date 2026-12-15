import type { ReactNode } from "react";

import { DesignInstances } from "../../library/composition.js";

import type { CanvasDestination } from "./destinations.js";
import type { ElementDetailsStatus } from "./element_details.js";
import type { CanvasElement } from "./elements.js";
import { InspectFold, InspectSelection } from "./inspect.js";
import { InspectElementSelected } from "./inspect_element.js";
import { ScreenUsage } from "./inspect_folds.js";
import {
  InspectBody,
  InspectLayers,
  layerAt,
  screenPickerFrames,
} from "./inspect_layers.js";
import { InspectSelected } from "./inspect_selection.js";
import type { InstanceRecords, SelectionFrame } from "./instances.js";
import type { LayerNode, LayersStatus } from "./layers.js";

/** A folded section of Inspect, by its name. */
type InspectFoldName = "props" | "usage";

/** The state of a screen's Inspect that an artboard depicts. */
export interface ScreenInspectState<Id extends string> {
  /** The artboard that renders this Inspect. */
  design?: CanvasDestination | undefined;
  /** The instance that the reader selected on a frame; none by default. */
  selected?: Id | undefined;
  /** The element that the reader selected on a frame, in place of an instance. */
  element?: CanvasElement | undefined;
  /**
   * The frames whose page the Layers tree lists while nothing is selected:
   * the first shown frame, or a phone's picker frames, of which the head
   * names the picked one.
   */
  frames?: readonly SelectionFrame[] | undefined;
  /**
   * Why the element details of the listed frame are not ready, if they are
   * not: they load while the viewer lists its layers, or the selected
   * instance's frame gives none.
   */
  elementDetails?: ElementDetailsStatus | undefined;
  /**
   * The view's usage records are not ready: the tree waits for them, or
   * names that the view cannot be inspected.
   */
  records?: Extract<LayersStatus, "unavailable" | "waiting"> | undefined;
  /** The row of the Layers tree under the pointer. */
  hover?: LayerNode | undefined;
  /** The rows of the Layers tree that the reader opened. */
  openRows?: readonly LayerNode[] | undefined;
  /** The rows of the Layers tree that open another artboard than their own. */
  rowLinks?: ReadonlyMap<LayerNode, CanvasDestination> | undefined;
  /** The share of Inspect's height where the reader dragged the separator. */
  share?: number | undefined;
  /** The folded sections that start unfolded. */
  open?: readonly InspectFoldName[] | undefined;
  /** The section that the details open scrolled to. */
  initial?: InspectFoldName | "selection" | undefined;
}

/** What a screen's Inspect shows of the screen itself. */
interface ScreenInspectSubject<Id extends string> {
  /** The Props section's body, with its field count where it has fields. */
  props: { count?: number | undefined; body: ReactNode };
  /** The registered instances that the screen renders. */
  instances: InstanceRecords<Id>;
  /** The screen's Layers tree, the same on each of its frames. */
  layers: readonly LayerNode[];
  /** The Usage section's body; a screen has no recorded consumer. */
  usage?: ReactNode;
}

/**
 * The Selection section of a screen's Inspect: the selected element, the
 * selected instance, or the hint while nothing is selected. A selected
 * instance on a frame whose element details load or are not available
 * carries the line that says so, and so does the hint while they load.
 */
function SelectionSection<Id extends string>({
  element,
  elementDetails,
  initial,
  instances,
  selected,
}: Pick<
  ScreenInspectState<Id>,
  "element" | "elementDetails" | "initial" | "selected"
> &
  Pick<ScreenInspectSubject<Id>, "instances">) {
  if (element !== undefined)
    return (
      <InspectElementSelected
        element={element}
        initial={initial === "selection"}
      />
    );
  if (selected === undefined)
    return <InspectSelection loading={elementDetails === "loading"} />;
  return (
    <InspectSelected
      elementDetails={elementDetails}
      initial={initial === "selection"}
      instance={instances[selected]}
    />
  );
}

/**
 * Inspect for a depicted screen: the Layers tree of the frame that holds the
 * selection, else of the shown frame, with the selection's path open; then
 * the Selection section with the selected instance or element, and the
 * folded sections that hold its props and its usage. With a selection, it
 * also holds a copy of itself with the selection cleared, as the product
 * clears it once the compact frame picker shows another frame: the Layers
 * tree of the picked frame at its default depth, and the Selection hint.
 * The compact form shows that copy while the picker shows another frame
 * than the selection's, and the wide canvas never shows it. Every frame
 * first shows in Inspect when Inspect opens, so while the element details
 * load, they load in that copy too, while a frame without element details
 * is the selection's frame alone.
 */
export function ScreenInspect<Id extends string>(
  state: ScreenInspectState<Id> & ScreenInspectSubject<Id>,
) {
  const instance =
    state.selected === undefined ? undefined : state.instances[state.selected];
  const selected = instance?.frame ?? state.element?.frame;
  if (selected === undefined) return <ScreenInspectBody {...state} />;
  return (
    <>
      <div
        className="cv-ins-copy"
        data-cv-copy="selection"
        data-cv-selection-frame={selected.id}
      >
        <ScreenInspectBody {...state} />
      </div>
      <DesignInstances name="cleared">
        <div className="cv-ins-copy" data-cv-copy="cleared">
          <ScreenInspectBody
            elementDetails={
              state.elementDetails === "loading" ? "loading" : undefined
            }
            frames={screenPickerFrames()}
            instances={state.instances}
            layers={state.layers}
            props={state.props}
            records={state.records}
            usage={state.usage}
          />
        </div>
      </DesignInstances>
    </>
  );
}

/**
 * The status of a tree whose usage is ready: element rows, or component rows
 * alone while the element details load or where the frame gives none.
 */
function detailsStatus({
  elementDetails,
}: Pick<ScreenInspectState<string>, "elementDetails">): LayersStatus {
  switch (elementDetails) {
    case undefined:
      return "elements";
    case "loading":
      return "loading";
    case "unavailable":
      return "components";
  }
}

/** One copy of a screen's Inspect, as the state that it depicts gives it. */
function ScreenInspectBody<Id extends string>(
  state: ScreenInspectState<Id> & ScreenInspectSubject<Id>,
) {
  const { design, element, initial, instances, layers, open = [] } = state;
  const instance =
    state.selected === undefined ? undefined : instances[state.selected];
  const selected = instance?.frame ?? element?.frame;
  const frames = selected === undefined ? state.frames : [selected];
  if (frames === undefined)
    throw new Error("Inspect lists the frame that holds the selection.");
  const status: LayersStatus = state.records ?? detailsStatus(state);
  return (
    <InspectBody
      layers={
        <InspectLayers
          frames={frames}
          nodes={layers}
          share={state.share}
          status={status}
          view={{
            selected: layerAt(layers, instance?.page ?? element?.page),
            hover: state.hover,
            open: state.openRows,
            links: state.rowLinks,
            design,
          }}
        />
      }
    >
      <SelectionSection
        element={element}
        elementDetails={state.elementDetails}
        initial={initial}
        instances={instances}
        selected={state.selected}
      />
      <InspectFold
        count={state.props.count}
        initial={initial === "props"}
        name="props"
        open={open.includes("props")}
        title="Props"
      >
        {state.props.body}
      </InspectFold>
      <InspectFold
        initial={initial === "usage"}
        name="usage"
        open={open.includes("usage")}
        title="Usage"
      >
        {state.usage === undefined ? <ScreenUsage /> : state.usage}
      </InspectFold>
    </InspectBody>
  );
}
