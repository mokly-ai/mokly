import type { CSSProperties } from "react";

import { mockLink } from "@mokly/mokly";

import { CanvasSelection } from "../../../../../../packages/ui/src/canvas-selection/canvas-selection.js";
import type { DesignDestination } from "../../parts/destinations.js";
import { personColorIndex } from "../schemas.js";

import { CanvasGlyph } from "./glyphs.js";
import type { SelectionProps } from "./selection.js";

/**
 * The handles of each kind: an instance's or an element's corners and sides,
 * a frame's corners.
 */
const HANDLES = {
  instance: ["nw", "n", "ne", "e", "se", "s", "sw", "w"],
  element: ["nw", "n", "ne", "e", "se", "s", "sw", "w"],
  frame: ["nw", "ne", "se", "sw"],
} as const;

/** The name tag's glyph: an element's tag, or else a component. */
function NameGlyph({ kind }: { kind: SelectionProps["kind"] }) {
  return (
    <CanvasGlyph
      name={kind === "element" ? "element" : "component"}
      size={11}
    />
  );
}

/**
 * What the next click selects while the pointer rests over it: a thin signal
 * outline with no handles, no size and no redline, and its name in a soft
 * tag. The tag opens the artboard that shows the click's outcome, or else is
 * a picture of itself.
 */
function HoverView({
  kind,
  name,
  to,
}: {
  kind: SelectionProps["kind"];
  name: string;
  to: DesignDestination | undefined;
}) {
  const tag = (
    <>
      <NameGlyph kind={kind} />
      {name}
    </>
  );
  return (
    <div className="cv-sel" data-cv-hover="">
      {to === undefined ? (
        <span className="cv-sel-name">{tag}</span>
      ) : (
        <a className="cv-sel-name" href={mockLink(to)}>
          {tag}
        </a>
      )}
    </div>
  );
}

/**
 * The selection on a frame: a signal outline with square handles and the
 * selection's size in a tag below the centre. An instance or an element has
 * eight handles, its name in a tag above the top-left corner, and, where it
 * is large enough to read, a redline that measures its left padding from
 * inside the border to the content, with the value in a tag outside the box.
 * An instance's tag names its component; an element's names its tag and its
 * first class. A selected frame has a handle at each corner, and its own
 * label names it, so it draws no name tag and no redline. The selection fills
 * the box that its caller places, and its marks keep their size at every
 * zoom; the redline's length follows the frame's scale.
 *
 * With a person, it is another person's selection, which the shipped
 * selection of other readers draws: an outline in their colour 3px outside
 * the element, clear of the reader's own selection of the same element, and
 * their name in a tag of their colour over the top-right corner, with no
 * handles, size or redline. Its tag is one of the frame's fixed-size tags.
 */
export function SelectionView({
  border = 0,
  color = "blue",
  destination,
  height,
  hover = false,
  kind = "instance",
  name,
  padding,
  person,
  width,
}: SelectionProps) {
  if (hover) return <HoverView kind={kind} name={name} to={destination} />;
  if (person !== undefined)
    return (
      <CanvasSelection
        kind={kind}
        name={name}
        people={[
          { color: personColorIndex(color), kind: "person", name: person },
        ]}
      />
    );
  const frame = kind === "frame";
  const redline:
    | (CSSProperties & Record<`--cv-sel-${"border" | "pad"}`, number>)
    | undefined =
    frame || padding === undefined
      ? undefined
      : { "--cv-sel-border": border, "--cv-sel-pad": padding };
  return (
    <div
      aria-label={`${name} selected, ${width} by ${height}`}
      className="cv-sel"
      role="img"
    >
      {HANDLES[kind].map((at) => (
        <span className="cv-sel-handle" data-at={at} key={at} />
      ))}
      {frame ? null : (
        <span className="cv-sel-name">
          <NameGlyph kind={kind} />
          {name}
        </span>
      )}
      <span className="cv-sel-size">
        {width} × {height}
      </span>
      {redline === undefined ? null : (
        <span className="cv-sel-pad" style={redline}>
          <b>{padding}</b>
        </span>
      )}
    </div>
  );
}
