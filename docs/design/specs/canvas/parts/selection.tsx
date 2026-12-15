import { Fragment, type CSSProperties, type ReactNode } from "react";

import { mockLink } from "@mokly/mokly";

import { CanvasGlyph } from "../../library/canvas/glyphs.js";
import { pointer } from "../../library/canvas/pointer.js";
import { selection } from "../../library/canvas/selection.js";
import { optional, useDesignInstance } from "../../library/composition.js";
import { useDesignNavigation } from "../../parts/design_navigation.js";

import type { CanvasDestination } from "./destinations.js";
import { elementName, ownerName, type CanvasElement } from "./elements.js";
import { frameSize, type CanvasFrameSpec } from "./frames.js";
import {
  instanceSize,
  type CanvasInstance,
  type SketchBox,
} from "./instances.js";

/**
 * The selection that a stage draws over one of its frames: an instance's,
 * as Inspect draws it, an element's, or the whole frame's, as choosing a
 * variant selects it.
 */
export type DrawnSelection =
  | { instance: CanvasInstance }
  | { element: CanvasElement }
  | { frame: CanvasFrameSpec };

/** The id of the frame that holds a drawn selection. */
export function drawnFrame(selection: DrawnSelection): string {
  if ("frame" in selection) return selection.frame.id;
  return "instance" in selection
    ? selection.instance.frame.id
    : selection.element.frame.id;
}

/** The box of a selection over a frame, in the sketch's pixels. */
export function SelectionPlace({
  box,
  children,
}: {
  box: SketchBox;
  children: ReactNode;
}) {
  const place: CSSProperties & Record<`--cv-sel-${string}`, number> = {
    "--cv-sel-x": box.x,
    "--cv-sel-y": box.y,
    "--cv-sel-w": box.width,
    "--cv-sel-h": box.height,
  };
  return (
    <div className="cv-sel-place" style={place}>
      {children}
    </div>
  );
}

/**
 * The selection of one instance over the frame it was picked on: the
 * registered selection, placed over the instance's box at the frame's scale.
 * The canvas is zoomed far enough for the padding to read, so the selection
 * draws its redline inside the instance's border.
 */
function StageSelection({ instance }: { instance: CanvasInstance }) {
  return (
    <SelectionPlace box={instance.box}>
      <selection.Component
        moklyInstance={useDesignInstance("selection")}
        name={instance.component}
        {...instanceSize(instance)}
        padding={instance.padding.left}
        border={instance.border.left}
      />
    </SelectionPlace>
  );
}

/**
 * The selection of one element over the frame it was picked on: the
 * registered selection's element form, whose name tag reads the element's
 * tag and first class. It draws the redline where the element has a left
 * padding.
 */
function ElementSelection({ element }: { element: CanvasElement }) {
  const padding = element.padding.left;
  return (
    <SelectionPlace box={element.box}>
      <selection.Component
        moklyInstance={useDesignInstance("selection")}
        name={elementName(element)}
        {...instanceSize(element)}
        kind="element"
        {...optional("padding", padding > 0 ? padding : undefined)}
        border={element.border.left}
      />
    </SelectionPlace>
  );
}

/**
 * The outline of what the next click selects, while the pointer rests over
 * it: the registered selection's hover form over the target's box. Its tag
 * opens the artboard that shows the click's outcome.
 */
export function HoverOutline({
  box,
  kind,
  name,
  to,
}: {
  box: SketchBox;
  kind: "element" | "instance";
  name: string;
  to?: CanvasDestination | undefined;
}) {
  return (
    <SelectionPlace box={box}>
      <selection.Component
        moklyInstance={useDesignInstance("hover")}
        name={name}
        {...instanceSize({ box })}
        kind={kind}
        hover
        {...optional("destination", to)}
      />
    </SelectionPlace>
  );
}

/**
 * The reader's pointer over a box of a frame: the registered pointer at the
 * box's centre, a mouse's hand on a desktop or a tap on a phone. Browse draws
 * no outline under it, so the pointer alone shows where it rests.
 */
export function StagePointer({
  box,
  kind,
}: {
  box: SketchBox;
  kind: "mouse" | "touch";
}) {
  return (
    <SelectionPlace box={box}>
      <pointer.Component
        moklyInstance={useDesignInstance("pointer")}
        kind={kind}
      />
    </SelectionPlace>
  );
}

/**
 * The pill above the phone's dock, which names the selection: a chip with
 * the selection's name and glyph, its other values in mono, and a chevron.
 * Like the dock's current tab, it opens the panel sheet where an artboard
 * shows the sheet with the selection, and is a picture of itself otherwise.
 * It names its frame, so the compact form hides it once the frame picker
 * shows another frame of a screen, which clears the selection.
 */
function Pill({
  frame,
  glyph,
  name,
  values,
}: {
  /** The id of the frame that holds the selection. */
  frame: string;
  glyph: "component" | "element";
  name: string;
  values: readonly { key: string; value: ReactNode }[];
}) {
  const to = useDesignNavigation().canvas?.panelSheet;
  // The spaces between the parts keep the pill's name in words; the flex
  // layout spaces them on screen.
  const content = (
    <>
      <span className="cv-pill-name">
        <CanvasGlyph name={glyph} size={12} />
        {name}
      </span>{" "}
      <span className="cv-pill-props">
        {values.map(({ key, value }, index) => (
          <Fragment key={key}>
            {index === 0 ? null : " "}
            <span>
              <i>{key}</i> {value}
            </span>
          </Fragment>
        ))}
      </span>
      <CanvasGlyph name="chevron" size={14} />
    </>
  );
  return to === undefined ? (
    <span className="cv-pill" data-cv-selection-frame={frame}>
      {content}
    </span>
  ) : (
    <a className="cv-pill" data-cv-selection-frame={frame} href={mockLink(to)}>
      {content}
    </a>
  );
}

/**
 * The pill while an instance is selected: its component, its first prop,
 * and its padding.
 */
export function SelectionPill({ instance }: { instance: CanvasInstance }) {
  const [first] = instance.props;
  return (
    <Pill
      frame={instance.frame.id}
      glyph="component"
      name={instance.component}
      values={[
        ...(first === undefined
          ? []
          : [{ key: first.name, value: first.value }]),
        { key: "padding", value: instance.padding.left },
      ]}
    />
  );
}

/**
 * The pill while an element is selected: its tag and first class, the
 * component or the screen that owns it, and its padding.
 */
export function ElementPill({ element }: { element: CanvasElement }) {
  return (
    <Pill
      frame={element.frame.id}
      glyph="element"
      name={elementName(element)}
      values={[
        { key: "in", value: ownerName(element.owner) },
        { key: "padding", value: element.padding.left },
      ]}
    />
  );
}

/**
 * The selection of a whole frame: the registered selection's frame form over
 * the frame's document, with a handle at each corner and the frame's size in
 * whole pixels.
 */
function FrameSelection({ frame }: { frame: CanvasFrameSpec }) {
  const { height, width } = frame;
  return (
    <SelectionPlace box={{ x: 0, y: 0, width, height }}>
      <selection.Component
        moklyInstance={useDesignInstance("selection")}
        name={frame.label}
        {...frameSize(frame)}
        kind="frame"
      />
    </SelectionPlace>
  );
}

/** The marks of a drawn selection, of the kind that it selects. */
export function SelectionMarks({ selection }: { selection: DrawnSelection }) {
  if ("instance" in selection)
    return <StageSelection instance={selection.instance} />;
  if ("element" in selection)
    return <ElementSelection element={selection.element} />;
  return <FrameSelection frame={selection.frame} />;
}
