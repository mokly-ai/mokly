/**
 * The Selection section's parts for a selected element. The head's chip
 * names the element's holding component with its instance id, such as
 * `Action · primary`, and selects that instance, or names the entry when the
 * element belongs to the entry, as a picture of the chip. The list gives the
 * element's tag, its `id` and its classes when it has them, and its size; the
 * box model and the source line follow. The section shows no path and no
 * children, because the Layers tree above it shows them.
 */

import { CanvasIcon } from "../icons/canvas-icons.js";

import { BoxModel, type BoxModelSizes } from "./box-model.js";
import {
  SelectionChip,
  SelectionRow,
  SelectionValue,
  SourceLine,
  selectionSizeText,
  type SelectionSize,
} from "./selection-parts.js";

/**
 * What holds a selected element: the innermost component instance that holds
 * it on the page, also for slot content, or the entry for an element outside
 * every component.
 */
export type ElementHolder =
  | {
      kind: "instance";
      /** The instance's id, such as `primary`. */
      id: string;
      /** The title of the instance's component, such as `Action`. */
      title: string;
    }
  | {
      kind: "entry";
      /** The entry's title, such as `Welcome`. */
      title: string;
    };

/**
 * Where the source has an element: its own line, in the file of the element's
 * writer; for an element without its own line, the line where its holding
 * component is used; or, for an element without its own line that belongs to
 * the entry, the entry's source file.
 */
export type ElementSource =
  | { kind: "element"; path: string; line: number }
  | { kind: "use"; path: string; line: number }
  | { kind: "entry"; path: string };

/** A selected element, as the Selection section shows it. */
export interface SelectedElement {
  kind: "element";
  /** The padding and the content size, when the frame measured them. */
  boxModel?: BoxModelSizes | undefined;
  /** The element's authored classes, in their order. */
  classes: readonly string[];
  /** The label of the frame where the reader selected the element. */
  frame: string;
  holder: ElementHolder;
  /** The element's authored `id` attribute, if it has one. */
  idAttribute?: string | undefined;
  /** The element's size, when the frame measured it. */
  size?: SelectionSize | undefined;
  source?: ElementSource | undefined;
  /** The element's tag, such as `a`. */
  tag: string;
}

/**
 * The chip of the element's holder. With `onSelect`, the chip of a holding
 * component is a button that selects that instance. The entry is selected by
 * clearing the selection, so its chip is always a picture.
 */
export function ElementHolderChip({
  holder,
  onSelect,
}: {
  holder: ElementHolder;
  onSelect?: (() => void) | undefined;
}) {
  if (holder.kind === "entry")
    return (
      <SelectionChip>
        <CanvasIcon name="screen" size={12} />
        {holder.title}
      </SelectionChip>
    );
  return (
    <SelectionChip onSelect={onSelect}>
      <CanvasIcon name="component" size={12} />
      {`${holder.title} · ${holder.id}`}
    </SelectionChip>
  );
}

/**
 * The element's source line: its own line, or the line where its holding
 * component is used, after the component's name, or the entry's file.
 */
function ElementSourceLine({
  holder,
  source,
}: {
  holder: ElementHolder;
  source: ElementSource;
}) {
  const path =
    source.kind === "entry" ? source.path : `${source.path}:${source.line}`;
  const use = source.kind === "use";
  return (
    <SourceLine glyph={use ? "component" : "document"}>
      {use && holder.kind === "instance" ? (
        <span className="mbk-inspect-source-owner mbk-reset">
          {holder.title} at{" "}
        </span>
      ) : null}
      {path}
    </SourceLine>
  );
}

export function SelectedElementBody({
  selection,
}: {
  selection: SelectedElement;
}) {
  const { boxModel, classes, holder, idAttribute, size, source, tag } =
    selection;
  return (
    <>
      <dl className="mbk-inspect-props mbk-reset">
        <SelectionRow label="Tag" mark="data-element-tag">
          <SelectionValue>{tag}</SelectionValue>
        </SelectionRow>
        {idAttribute === undefined ? null : (
          <SelectionRow label="id" mark="data-element-id">
            <SelectionValue>{idAttribute}</SelectionValue>
          </SelectionRow>
        )}
        {classes.length === 0 ? null : (
          <SelectionRow label="Classes" mark="data-element-classes">
            <SelectionValue>{classes.join(" ")}</SelectionValue>
          </SelectionRow>
        )}
        {size === undefined ? null : (
          <SelectionRow label="Size" mark="data-selection-size">
            <SelectionValue>{selectionSizeText(size)}</SelectionValue>
          </SelectionRow>
        )}
      </dl>
      {boxModel === undefined ? null : <BoxModel sizes={boxModel} />}
      {source === undefined ? null : (
        <ElementSourceLine holder={holder} source={source} />
      )}
    </>
  );
}
