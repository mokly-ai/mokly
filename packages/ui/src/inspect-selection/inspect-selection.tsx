/**
 * The Selection section of Inspect: what the reader selected in the Layers
 * tree or on the canvas. With nothing selected it says how to select. With a
 * selection, a strip above the head holds the Detail and Props icon tabs
 * and, at the right end, the label of the selection's frame. The head's chip
 * names a selected instance's component and opens the component's page, or
 * names the holder of a selected element, which `inspect-element.tsx` draws,
 * or the page or the component of a selected frame. Detail holds the
 * selection's own facts: its size, its box model, the components on a
 * selected frame, and its source file. Props holds the props of a selected
 * instance, as its owner supplies them, with the slots that it fills, or what
 * the host gives in their place, such as the edit form of the entry or of the
 * instance. A frame has no props of its own without it. A plain element has no props, so its Props tab is off and Detail shows. The
 * host keeps the chosen tab, so it stays from one selection to the next, and
 * both bodies stay mounted, so a form keeps its state while Detail shows.
 *
 * While the element details of the selection's frame load, a plain note
 * says so directly below the head in each of these states, so above the
 * hint with nothing selected. On a frame without element details, a plain
 * note says so below a selected instance's head; an element selection never
 * stands on such a frame. Neither note is a live region, because the host
 * announces the element details elsewhere.
 */

import { useId, type ReactNode, type Ref } from "react";

import {
  ELEMENT_DETAILS_LINES,
  type ElementDetailsStatus,
} from "../element-details/element-details.js";
import { IconTabs, type IconTabItem } from "../icon-tabs/icon-tabs.js";
import { CanvasIcon } from "../icons/canvas-icons.js";
import { InspectHint, InspectSection } from "../inspect-panel/inspect-panel.js";

import {
  ElementHolderChip,
  SelectedElementBody,
  type SelectedElement,
} from "./inspect-element.js";
import { FrameDetail, type SelectedFrame } from "./inspect-frame.js";
import {
  InstanceDetail,
  InstanceProps,
  type SelectedInstance,
} from "./inspect-instance.js";
import { SelectionChip, SelectionFrameName } from "./selection-parts.js";

export type { ElementDetailsStatus } from "../element-details/element-details.js";
export { BoxModel, boxModelWords, type BoxModelSizes } from "./box-model.js";
export type {
  ElementHolder,
  ElementSource,
  SelectedElement,
} from "./inspect-element.js";
export type { SelectedFrame } from "./inspect-frame.js";
export type { SelectedInstance } from "./inspect-instance.js";
export { selectionSizeText, type SelectionSize } from "./selection-parts.js";

/** A tab of the section: the selection's facts, or its props. */
export type SelectionTab = "detail" | "props";

/** What the canvas holds selected, if anything. */
export type InspectSelectionState =
  { kind: "none" } | SelectedElement | SelectedFrame | SelectedInstance;

/**
 * The note that a state shows for the element details: the loading note in
 * every state, and the unavailable note with an instance selected.
 */
function elementDetailsNote(
  status: ElementDetailsStatus | undefined,
  selection: InspectSelectionState,
): string | undefined {
  if (status === "loading") return ELEMENT_DETAILS_LINES.loading;
  if (status === "unavailable" && selection.kind === "instance")
    return ELEMENT_DETAILS_LINES.unavailable;
  return undefined;
}

/** What a selected state draws: its head's chip, and the body of each tab. */
interface SelectedParts {
  detail: ReactNode;
  heading: ReactNode;
  /** The body of Props, or none for a selection that has no props. */
  props: ReactNode;
}

function selectedParts(
  selection: Exclude<InspectSelectionState, { kind: "none" }>,
  props: ReactNode,
  onSelectHolder: (() => void) | undefined,
): SelectedParts {
  if (selection.kind === "frame")
    return {
      detail: <FrameDetail selection={selection} />,
      heading: (
        <SelectionChip>
          <CanvasIcon name={selection.entry.kind} size={12} />
          {selection.entry.title}
        </SelectionChip>
      ),
      props,
    };
  if (selection.kind === "element")
    return {
      detail: <SelectedElementBody selection={selection} />,
      heading: (
        <ElementHolderChip
          holder={selection.holder}
          onSelect={onSelectHolder}
        />
      ),
      props: undefined,
    };
  return {
    detail: <InstanceDetail selection={selection} />,
    heading: (
      <SelectionChip href={selection.component.href}>
        <CanvasIcon name="component" size={12} />
        {selection.component.title}
      </SelectionChip>
    ),
    props: props ?? <InstanceProps selection={selection} />,
  };
}

/** The Detail and Props tabs, where Props is off without props. */
export function selectionTabs(
  hasProps: boolean,
): readonly IconTabItem<SelectionTab>[] {
  return [
    { icon: "info", id: "detail", label: "Detail" },
    { disabled: !hasProps, icon: "sliders", id: "props", label: "Props" },
  ];
}

export function InspectSelection({
  elementDetails,
  hint = "Click an element on a frame, or select a row in Layers.",
  onSelectHolder,
  onTab,
  props,
  sectionRef,
  selection,
  tab = "detail",
}: {
  /**
   * Why the element details of the selection's frame are not ready, while
   * they are not: they load, or the frame has none.
   */
  elementDetails?: ElementDetailsStatus | undefined;
  /**
   * What Props holds for the selected frame or instance, such as the edit
   * form of the page, of the variant, or of the component. Without it, Props
   * is off for a frame and lists the supplied props of an instance to read.
   */
  props?: ReactNode;
  /** The line while nothing is selected. */
  hint?: string | undefined;
  /**
   * Receives a press on the chip of a selected element's holding component,
   * which selects that instance. Without it, the chip is a picture.
   */
  onSelectHolder?: (() => void) | undefined;
  /** Receives the tab that the reader chooses. */
  onTab?: ((tab: SelectionTab) => void) | undefined;
  /** Receives the section, which the host scrolls into view. */
  sectionRef?: Ref<HTMLElement> | undefined;
  selection: InspectSelectionState;
  /** The chosen tab; a selection without props shows Detail all the same. */
  tab?: SelectionTab | undefined;
}) {
  const id = useId();
  const line = elementDetailsNote(elementDetails, selection);
  const note =
    line === undefined ? null : (
      <p className="mbk-inspect-hint mbk-inspect-note mbk-reset">{line}</p>
    );
  if (selection.kind === "none")
    return (
      <InspectSection
        label="Selection"
        name="selection"
        sectionRef={sectionRef}
      >
        {note}
        <InspectHint>{hint}</InspectHint>
      </InspectSection>
    );
  const parts = selectedParts(selection, props, onSelectHolder);
  const hasProps = parts.props !== undefined && parts.props !== null;
  const shown = hasProps ? tab : "detail";
  const tabId = (name: SelectionTab) => `${id}-${name}-tab`;
  const panelId = (name: SelectionTab) => `${id}-${name}`;
  const panel = (name: SelectionTab, body: ReactNode) => (
    <div
      aria-labelledby={tabId(name)}
      className="mbk-inspect-tab-body mbk-reset"
      data-selection-tab={name}
      hidden={shown !== name}
      id={panelId(name)}
      role="tabpanel"
    >
      {body}
    </div>
  );
  return (
    <InspectSection
      heading={parts.heading}
      label="Selection"
      name="selection"
      sectionRef={sectionRef}
      strip={
        <>
          <IconTabs
            label="Selection"
            onSelect={onTab}
            panelId={panelId}
            selected={shown}
            tabId={tabId}
            tabs={selectionTabs(hasProps)}
          />
          <SelectionFrameName frame={selection.frame} />
        </>
      }
    >
      {note}
      {panel("detail", parts.detail)}
      {panel("props", parts.props)}
    </InspectSection>
  );
}
