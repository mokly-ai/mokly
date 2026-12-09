/**
 * The pill above the dock of the compact layout, which names the selection
 * with a chevron. A selected instance shows its component, its first prop
 * and its left padding. A selected element shows its name, the word `in`
 * with its holding component or the entry, and its left padding, such as
 * `a.firna-view in Action padding 10`. A press opens the panel's sheet. The
 * pill shows below the layout breakpoint only, and the host leaves it out
 * while a sheet is open.
 */

import { Fragment } from "react";

import { CanvasIcon } from "../icons/canvas-icons.js";

/** What every pill takes. */
interface SelectionPillBase {
  /** Receives each press, which opens the panel's sheet. */
  onOpen(): void;
  /**
   * The left padding of the instance or element in whole CSS pixels, when it
   * has a box model.
   */
  padding?: number | undefined;
}

/** The pill of a selected instance. */
export interface SelectionPillInstance extends SelectionPillBase {
  kind?: "instance" | undefined;
  /** The title of the selected instance's component. */
  component: string;
  /** The instance's first supplied prop, with its value as code. */
  prop?: { name: string; value: string } | undefined;
}

/** The pill of a selected element. */
export interface SelectionPillElement extends SelectionPillBase {
  kind: "element";
  /**
   * The title of the element's holding component, also for slot content, or
   * of the entry when the element belongs to the entry.
   */
  holder: string;
  /** The element's tag and first class, such as `a.firna-view`. */
  name: string;
}

export type SelectionPillProps = SelectionPillElement | SelectionPillInstance;

/** One named value of the pill, such as a prop and its value as code. */
interface PillValue {
  name: string;
  value: string | number;
}

/** What the pill draws: the selection's glyph and name, and the values. */
interface PillParts {
  glyph: "component" | "element";
  name: string;
  values: readonly PillValue[];
}

/** The pill's name and the values after it, by the kind of selection. */
function pillParts(props: SelectionPillProps): PillParts {
  const padding: PillValue[] =
    props.padding === undefined
      ? []
      : [{ name: "padding", value: props.padding }];
  if (props.kind === "element")
    return {
      glyph: "element",
      name: props.name,
      values: [{ name: "in", value: props.holder }, ...padding],
    };
  return {
    glyph: "component",
    name: props.component,
    values: [...(props.prop === undefined ? [] : [props.prop]), ...padding],
  };
}

function Pair({ name, value }: PillValue) {
  return (
    <span className="mbk-selection-pill-pair mbk-reset">
      <span className="mbk-selection-pill-key mbk-reset">{name}</span> {value}
    </span>
  );
}

export function SelectionPill(props: SelectionPillProps) {
  const { glyph, name, values } = pillParts(props);
  // The spaces keep the parts apart in the pill's name; the flex layout
  // spaces them on screen.
  return (
    <button
      className="mbk-selection-pill mbk-reset"
      data-selection-pill=""
      onClick={props.onOpen}
      type="button"
    >
      <span className="mbk-selection-pill-name mbk-reset">
        <CanvasIcon name={glyph} size={12} />
        {name}
      </span>{" "}
      <span className="mbk-selection-pill-props mbk-reset">
        {values.map((value, index) => (
          // The values keep their places, so each place keys its value.
          <Fragment key={index}>
            {index === 0 ? null : " "}
            <Pair {...value} />
          </Fragment>
        ))}
      </span>
      <CanvasIcon name="chevron" size={14} />
    </button>
  );
}
