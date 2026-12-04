import type { CSSProperties } from "react";

import { CanvasGlyph } from "./glyphs.js";
import type { SelectionProps } from "./selection.js";

/** The handles of each kind: an instance's corners and sides, a frame's corners. */
const HANDLES = {
  instance: ["nw", "n", "ne", "e", "se", "s", "sw", "w"],
  frame: ["nw", "ne", "se", "sw"],
} as const;

/**
 * Another person's selection: an outline in their colour, 3px outside the
 * element, so that it stays clear of the reader's own selection of the same
 * element, and the person's name in a tag of their colour over the top-right
 * corner, as the site draws an agent's selection. It draws no handles, no
 * size and no redline, because only the reader edits their own selection.
 * The tag is one of the frame's fixed-size tags, so it hides with them.
 */
function RemoteSelection({
  color,
  name,
  person,
}: {
  color: NonNullable<SelectionProps["color"]>;
  name: string;
  person: string;
}) {
  return (
    <div
      aria-label={`${person} selected ${name}`}
      className="cv-sel cv-sel-remote"
      data-cv-person={color}
      role="img"
    >
      <span className="cv-sel-person">{person}</span>
    </div>
  );
}

/**
 * The selection on a frame: a signal outline with square handles and the
 * selection's size in a tag below the centre. An instance has eight handles,
 * its component's name in a tag above the top-left corner, and, where it is
 * large enough to read, a redline that measures its left padding from inside
 * the border to the content, with the value in a tag outside the box. A selected
 * frame has a handle at each corner, and its own label names it, so it draws
 * no name tag and no redline. The selection fills the box that its caller
 * places, and its marks keep their size at every zoom; the redline's length
 * follows the frame's scale.
 */
export function SelectionView({
  border = 0,
  color = "blue",
  height,
  kind = "instance",
  name,
  padding,
  person,
  width,
}: SelectionProps) {
  if (person !== undefined)
    return <RemoteSelection color={color} name={name} person={person} />;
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
          <CanvasGlyph name="component" size={11} />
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
