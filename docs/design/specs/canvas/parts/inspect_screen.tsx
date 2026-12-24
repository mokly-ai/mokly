import type { ReactNode } from "react";

import { DesignInstances } from "../../library/composition.js";
import { useRenderedAppearance } from "../../parts/appearance.js";

import type { CanvasDestination } from "./destinations.js";
import type { ElementDetailsStatus } from "./element_details.js";
import type { CanvasElement } from "./elements.js";
import type { CanvasFrameSpec } from "./frames.js";
import { InspectSelection } from "./inspect.js";
import { InspectElementSelected } from "./inspect_element.js";
import {
  InspectBody,
  InspectLayers,
  SCREEN_FRAMES,
  layerAt,
  type ListedFrames,
} from "./inspect_layers.js";
import {
  InspectFrameSelected,
  InspectSelected,
  type FrameSubject,
} from "./inspect_selection.js";
import type { InstanceRecords, SelectionFrame } from "./instances.js";
import type { LayerNode, LayersStatus } from "./layers.js";
import { usePanelSheet } from "./panel.js";
import type { SelectionTabsState } from "./selection_section.js";

/** The state of a screen's Inspect that an artboard depicts. */
export interface ScreenInspectState<
  Id extends string,
> extends SelectionTabsState {
  /** The artboard that renders this Inspect. */
  design?: CanvasDestination | undefined;
  /** The instance that the reader selected on a frame; none by default. */
  selected?: Id | undefined;
  /** The element that the reader selected on a frame, in place of an instance. */
  element?: CanvasElement | undefined;
  /** The frame that the reader selected, in place of anything on it. */
  frame?: CanvasFrameSpec | undefined;
  /** The frames that the Layers tree lists; a screen's four by default. */
  frames?: ListedFrames | undefined;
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
  /** The body of the Props tab of the selected instance; its record to read by default. */
  instanceProps?: ReactNode;
  /** The rows of the components whose props the reader edited. */
  edited?: readonly LayerNode[] | undefined;
  /** The rows of the Layers tree that open another artboard than their own. */
  rowLinks?: ReadonlyMap<LayerNode, CanvasDestination> | undefined;
  /** The share of Inspect's height where the reader dragged the separator. */
  share?: number | undefined;
  /** The details open scrolled to the Selection section. */
  initial?: boolean | undefined;
}

/** What a screen's Inspect shows of the screen itself. */
interface ScreenInspectSubject<Id extends string> {
  /** The screen, as the details of a selected frame name it. */
  subject: FrameSubject;
  /** The body of the Props tab of a selected frame. */
  props: ReactNode;
  /** The artboard that shows a frame of the screen selected, if any. */
  framePage?: CanvasDestination | undefined;
  /** The registered instances that the screen renders. */
  instances: InstanceRecords<Id>;
  /** The screen's Layers tree, the same on each of its frames. */
  layers: readonly LayerNode[];
}

/**
 * The Selection section of a screen's Inspect: the selected element, the
 * selected instance, the selected frame, or the hint while nothing is
 * selected. A selected
 * instance on a frame whose element details load or are not available
 * carries the line that says so, and so does the hint while they load.
 */
function ScreenSelectionSection<Id extends string>({
  element,
  elementDetails,
  frame,
  initial,
  instanceProps,
  instances,
  layers,
  otherTab,
  props,
  selected,
  subject,
  tab,
}: ScreenInspectState<Id> & ScreenInspectSubject<Id>) {
  if (element !== undefined)
    return <InspectElementSelected element={element} initial={initial} />;
  if (frame !== undefined)
    return (
      <InspectFrameSelected
        frame={frame}
        initial={initial}
        nodes={layers}
        otherTab={otherTab}
        props={props}
        subject={subject}
        tab={tab}
      />
    );
  if (selected === undefined)
    return <InspectSelection loading={elementDetails === "loading"} />;
  return (
    <InspectSelected
      elementDetails={elementDetails}
      initial={initial}
      instance={instances[selected]}
      otherTab={otherTab}
      props={instanceProps}
      tab={tab}
    />
  );
}

/**
 * The frame rows that open the artboard of a selected frame: Desktop ·
 * Light, and on a phone the frame that the compact form opens on.
 */
function useFrameLinks(page: CanvasDestination | undefined) {
  const scheme = useRenderedAppearance();
  const phone = usePanelSheet();
  if (page === undefined) return undefined;
  return { [phone ? `mobile-${scheme}` : "desktop-light"]: page };
}

/** What holds the selection of a screen's Inspect: its frame, if any. */
function selectionFrame<Id extends string>({
  element,
  frame,
  instances,
  selected,
}: ScreenInspectState<Id> & ScreenInspectSubject<Id>):
  SelectionFrame | undefined {
  if (selected !== undefined) return instances[selected].frame;
  return element?.frame ?? frame;
}

/**
 * Inspect for a depicted screen: the Layers tree of the screen's frames, open
 * on the frame that holds the selection, else on the first one, with the
 * selection's path open; then the Selection section with the selected
 * instance, element, or frame. With a selection, it also holds a copy of
 * itself with the selection cleared, as the product clears it once the
 * compact frame picker shows another frame: the Layers tree of the picked
 * frame at its default depth, and the Selection hint. The compact form shows
 * that copy while the picker shows another frame than the selection's, and
 * the wide canvas never shows it. Every frame first shows in Inspect when
 * Inspect opens, so while the element details load, they load in that copy
 * too, while a frame without element details is the selection's frame alone.
 */
export function ScreenInspect<Id extends string>(
  state: ScreenInspectState<Id> & ScreenInspectSubject<Id>,
) {
  const selected = selectionFrame(state);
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
            edited={state.edited}
            elementDetails={
              state.elementDetails === "loading" ? "loading" : undefined
            }
            framePage={state.framePage}
            frames={state.frames}
            instances={state.instances}
            layers={state.layers}
            props={state.props}
            records={state.records}
            subject={state.subject}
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
  const { design, element, frames = SCREEN_FRAMES, instances, layers } = state;
  const instance =
    state.selected === undefined ? undefined : instances[state.selected];
  const selected = selectionFrame(state);
  const frameLinks = useFrameLinks(state.framePage);
  return (
    <InspectBody
      layers={
        <InspectLayers
          alone={selected !== undefined}
          current={selected?.id}
          frameLinks={frameLinks}
          frames={selected === undefined ? frames : { frames: frames.frames }}
          nodes={layers}
          selected={state.frame !== undefined}
          share={state.share}
          status={state.records ?? detailsStatus(state)}
          view={{
            selected: layerAt(layers, instance?.page ?? element?.page),
            hover: state.hover,
            edited: state.edited,
            open: state.openRows,
            links: state.rowLinks,
            design,
          }}
        />
      }
    >
      <ScreenSelectionSection {...state} />
    </InspectBody>
  );
}
