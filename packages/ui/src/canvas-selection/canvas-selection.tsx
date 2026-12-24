/**
 * The selection on a canvas frame, which the frame holds over its document:
 * a signal outline with square handles, and a size tag below the middle. A
 * selected instance or element has eight handles, a tag above its top-left
 * corner that names it, and, where it has a left padding, a redline that
 * measures that padding from inside the border to the content, with its
 * value in a tag outside the box. An instance's tag names its component
 * after the component glyph. An element's tag names its tag and its first
 * class, such as `div.example-toolbar-actions`, after the element glyph. A
 * selected frame has a handle at each corner, and its own label names it,
 * so it draws no name tag and no redline.
 *
 * The box is in the CSS pixels of the frame's document, and the frame's
 * scale places it, so the outline follows each pan and zoom without a
 * render. The handles and the tags keep their size at every zoom, and the
 * redline's length follows the frame's scale. The tags follow the canvas's
 * one rule for fixed-size tags on a frame, and the redline hides while the
 * padding is too narrow on screen to read. The selection lets the pointer
 * through to the frame.
 *
 * With `people`, it is the selection of other readers: an outline in the
 * colour of each person, the first 3 pixels outside the box that the
 * reader's own selection outlines and each further one 3 pixels further
 * out, and one tag at the top right that lists every name, so that the
 * reader's own selection of the same element hides none of them. It draws no
 * handle, size tag or redline. An agent's name ends with the Agent badge.
 */

import type { CSSProperties, Ref } from "react";

import { CanvasIcon } from "../icons/canvas-icons.js";
import {
  personColorStyle,
  type Person,
} from "../person-avatar/person-avatar.js";

import { selectionPlace, type CanvasSelectionBox } from "./selection-box.js";

export { CanvasHoverOutline } from "./canvas-hover-outline.js";
export type { CanvasSelectionBox } from "./selection-box.js";
export {
  canvasHoverMarkAreas,
  canvasSelectionBoxes,
  canvasSelectionMarkAreas,
  canvasSelectionNameTag,
} from "./selection-readers.js";

/**
 * The handles of each kind: an instance's or an element's corners and sides,
 * a frame's corners.
 */
const HANDLES = {
  instance: ["nw", "n", "ne", "e", "se", "s", "sw", "w"],
  element: ["nw", "n", "ne", "e", "se", "s", "sw", "w"],
  frame: ["nw", "ne", "se", "sw"],
} as const;

/** What a selection outlines: a frame, or an instance or element at its box. */
interface SelectionPlace {
  /** Where the outline stands. A frame's selection covers the whole frame. */
  box?: CanvasSelectionBox | undefined;
  kind: "element" | "frame" | "instance";
  /**
   * The instance's component, the element's tag and first class, such as
   * `a.firna-view`, or the frame's name.
   */
  name: string;
}

/** The reader's own selection, with its handles, tags and redline. */
interface ReaderSelection extends SelectionPlace {
  /** The left border of the instance or element, where the redline starts. */
  border?: number | undefined;
  /**
   * The left padding of the instance or element in whole CSS pixels, which
   * the redline measures.
   */
  padding?: number | undefined;
  people?: undefined;
  /** Receives the selection, whose marks `canvasSelectionBoxes` measures. */
  ref?: Ref<HTMLDivElement> | undefined;
  /** The size that the size tag reads, in whole CSS pixels. */
  size: { width: number; height: number };
}

/** The selection of other readers of the same element. */
interface PeopleSelection extends SelectionPlace {
  /** Each person who selected the element, innermost outline first. */
  people: readonly Person[];
}

/** The names of the people, joined as a sentence joins them. */
function peopleNames(people: readonly Person[]): string {
  const names = people.map((person) => person.name);
  const last = names.pop();
  if (last === undefined) return "";
  return names.length === 0 ? last : `${names.join(", ")} and ${last}`;
}

/**
 * The selection of other readers: an outline for each person and one tag
 * with every name. It is an image that names the people and the element.
 */
function PeopleOutline({ box, kind, name, people }: PeopleSelection) {
  const rings: CSSProperties & Record<"--mbk-selection-rings", number> = {
    ...(box === undefined ? {} : selectionPlace(box)),
    "--mbk-selection-rings": people.length,
  };
  return (
    <div
      aria-label={`${peopleNames(people)} selected ${name}`}
      className="mbk-canvas-selection mbk-reset"
      data-canvas-selection={kind}
      data-selection-box={box === undefined ? undefined : ""}
      data-selection-people=""
      role="img"
      style={rings}
    >
      {people.map((person, index) => {
        const ring: CSSProperties & Record<"--mbk-selection-ring", number> = {
          ...personColorStyle(person.color),
          "--mbk-selection-ring": index + 1,
        };
        return (
          <span
            className="mbk-canvas-selection-ring mbk-reset"
            key={index}
            style={ring}
          />
        );
      })}
      <span className="mbk-canvas-selection-people mbk-canvas-tag mbk-reset">
        {people.map((person, index) => (
          <span
            className="mbk-canvas-selection-person mbk-reset"
            key={index}
            style={personColorStyle(person.color)}
          >
            {person.name}
            {person.kind === "agent" ? (
              <span className="mbk-canvas-selection-agent mbk-reset">
                Agent
              </span>
            ) : null}
          </span>
        ))}
      </span>
    </div>
  );
}

export function CanvasSelection(selection: PeopleSelection | ReaderSelection) {
  if (selection.people !== undefined) return <PeopleOutline {...selection} />;
  const { border = 0, box, kind, name, padding, ref, size } = selection;
  const frame = kind === "frame";
  const place = box === undefined ? undefined : selectionPlace(box);
  const redline =
    frame || padding === undefined || padding <= 0
      ? undefined
      : ({
          "--mbk-selection-border": border,
          "--mbk-selection-padding": padding,
        } as CSSProperties);
  return (
    <div
      aria-label={`${name} selected, ${size.width} by ${size.height}`}
      className="mbk-canvas-selection mbk-reset"
      data-canvas-selection={kind}
      data-selection-box={box === undefined ? undefined : ""}
      ref={ref}
      role="img"
      style={place}
    >
      {HANDLES[kind].map((at) => (
        <span
          className="mbk-canvas-selection-handle mbk-reset"
          data-at={at}
          key={at}
        />
      ))}
      {frame ? null : (
        <span className="mbk-canvas-selection-name mbk-canvas-tag mbk-reset">
          <CanvasIcon
            name={kind === "element" ? "element" : "component"}
            size={11}
          />
          {name}
        </span>
      )}
      <span className="mbk-canvas-selection-size mbk-canvas-tag mbk-reset">
        {size.width} × {size.height}
      </span>
      {redline === undefined ? null : (
        <span
          className="mbk-canvas-selection-pad mbk-canvas-tag mbk-reset"
          style={redline}
        >
          <b className="mbk-reset">{padding}</b>
        </span>
      )}
    </div>
  );
}
