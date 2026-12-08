/**
 * The Selection section of Inspect: what the reader selected on the canvas.
 * With nothing selected it says how to select. A selected instance's head
 * holds a chip with its component, which opens the component's page, and
 * the label of the frame where the reader selected it; the section lists the
 * props that the instance's owner supplies, each value as code, its size, its
 * box model, the slots that it fills, and its component's source file. A
 * selected element's head holds the chip of its holding component or of the
 * entry, and `inspect-element.tsx` draws the rest. A selected frame's head
 * holds a Frame chip with the frame's size, and its rows name the variant and
 * the scheme that the frame shows.
 *
 * While the element details of the frame that Inspect lists load, a plain
 * note says so directly below the head in each of these states, so above the
 * hint with nothing selected. On a frame without element details, a plain
 * note says so below a selected instance's head; an element selection never
 * stands on such a frame. Neither note is a live region, because the host
 * announces the element details elsewhere.
 */

import type { ReactNode, Ref } from "react";

import { CanvasIcon } from "../icons/canvas-icons.js";
import { InspectHint, InspectSection } from "../inspect-panel/inspect-panel.js";
import { PropSlots } from "../props-panel/props-panel.js";

import { BoxModel, type BoxModelSizes } from "./box-model.js";
import {
  ElementHolderChip,
  SelectedElementBody,
  type SelectedElement,
} from "./inspect-element.js";
import {
  SelectionChip,
  SelectionRow,
  SelectionValue,
  SourceLine,
  selectionSizeText,
  type SelectionSize,
} from "./selection-parts.js";

export { BoxModel, boxModelWords, type BoxModelSizes } from "./box-model.js";
export type {
  ElementHolder,
  ElementSource,
  SelectedElement,
} from "./inspect-element.js";
export { selectionSizeText, type SelectionSize } from "./selection-parts.js";

/** A selected component instance, as the Selection section shows it. */
export interface SelectedInstance {
  kind: "instance";
  /** The instance's component, and the address of the component's page. */
  component: { href?: string | undefined; title: string };
  /** The label of the frame where the reader selected the instance. */
  frame: string;
  /** The padding and the content size, when the frame measured them. */
  boxModel?: BoxModelSizes | undefined;
  /** The supplied props, each with its value as text. */
  props: readonly { name: string; value: string }[];
  /** The instance's size, when the frame measured it. */
  size?: SelectionSize | undefined;
  /** The slots that the instance fills, each with who supplies it. */
  slots?: readonly string[] | undefined;
  /** The component's source file. */
  source?: string | undefined;
}

/** A selected frame of a variant set. */
export interface SelectedFrame {
  kind: "frame";
  /** The name of the scheme that the frame shows, such as `Light`. */
  scheme: string;
  size: SelectionSize;
  /** The title of the variant that the frame shows. */
  variant: string;
}

/** What the canvas holds selected, if anything. */
export type InspectSelectionState =
  { kind: "none" } | SelectedElement | SelectedFrame | SelectedInstance;

/**
 * Why the element details of the frame that Inspect lists are not ready:
 * they load, or the frame has none.
 */
export type ElementDetailsStatus = "loading" | "unavailable";

/** The note of each status of the listed frame's element details. */
const ELEMENT_DETAILS_LINES = {
  loading: "Loading element details…",
  unavailable: "Element details aren’t available for this frame.",
} as const satisfies Record<ElementDetailsStatus, string>;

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

function SelectedInstanceBody({ selection }: { selection: SelectedInstance }) {
  return (
    <>
      <dl className="mbk-inspect-props mbk-reset">
        {selection.props.map(({ name, value }) => (
          <SelectionRow key={name} label={name}>
            <SelectionValue>{value}</SelectionValue>
          </SelectionRow>
        ))}
        {selection.size === undefined ? null : (
          <SelectionRow label="Size" mark="data-selection-size">
            <SelectionValue>{selectionSizeText(selection.size)}</SelectionValue>
          </SelectionRow>
        )}
      </dl>
      {selection.boxModel === undefined ? null : (
        <BoxModel sizes={selection.boxModel} />
      )}
      <PropSlots slots={selection.slots} />
      {selection.source === undefined ? null : (
        <SourceLine glyph="document">{selection.source}</SourceLine>
      )}
    </>
  );
}

/** What a selected state draws: its head's chip and count, and its body. */
interface SelectedParts {
  body: ReactNode;
  count: string;
  heading: ReactNode;
}

function selectedParts(
  selection: Exclude<InspectSelectionState, { kind: "none" }>,
  onSelectHolder: (() => void) | undefined,
): SelectedParts {
  if (selection.kind === "frame")
    return {
      body: (
        <dl className="mbk-inspect-props mbk-reset">
          <SelectionRow label="Variant">{selection.variant}</SelectionRow>
          <SelectionRow label="Scheme">{selection.scheme}</SelectionRow>
        </dl>
      ),
      count: selectionSizeText(selection.size),
      heading: (
        <SelectionChip>
          <CanvasIcon name="frame" size={12} />
          Frame
        </SelectionChip>
      ),
    };
  if (selection.kind === "element")
    return {
      body: <SelectedElementBody selection={selection} />,
      count: selection.frame,
      heading: (
        <ElementHolderChip
          holder={selection.holder}
          onSelect={onSelectHolder}
        />
      ),
    };
  return {
    body: <SelectedInstanceBody selection={selection} />,
    count: selection.frame,
    heading: (
      <SelectionChip href={selection.component.href}>
        <CanvasIcon name="component" size={12} />
        {selection.component.title}
      </SelectionChip>
    ),
  };
}

export function InspectSelection({
  elementDetails,
  hint = "Click an element on a frame to inspect it.",
  onSelectHolder,
  sectionRef,
  selection,
}: {
  /**
   * Why the element details of the frame that Inspect lists are not ready,
   * while they are not: they load, or the frame has none.
   */
  elementDetails?: ElementDetailsStatus | undefined;
  /** The line while nothing is selected. */
  hint?: string | undefined;
  /**
   * Receives a press on the chip of a selected element's holding component,
   * which selects that instance. Without it, the chip is a picture.
   */
  onSelectHolder?: (() => void) | undefined;
  /** Receives the section, which the host scrolls into view. */
  sectionRef?: Ref<HTMLElement> | undefined;
  selection: InspectSelectionState;
}) {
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
  const { body, count, heading } = selectedParts(selection, onSelectHolder);
  return (
    <InspectSection
      count={count}
      heading={heading}
      label="Selection"
      name="selection"
      sectionRef={sectionRef}
    >
      {note}
      {body}
    </InspectSection>
  );
}
