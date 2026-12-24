/**
 * The drawn sizes that a highlight reads and no frame reports: the width and
 * the height of each highlight label, the place of the canvas selection's
 * name tag, and the areas of the marks of the selection and of the hover
 * outline, which every highlight's scrim leaves clear. A label's size is the
 * size at which it last drew, else the guess of the label rule. The drawn
 * marks are read at each render, so they follow each pan and zoom with the
 * highlight. After each commit the drawn labels give their sizes and the
 * canvas its marks; a size or a mark that differs from the render's asks for
 * one more render, which comes before the page paints. A layer that does not
 * render with the canvas selection, such as a host's highlight, also reads
 * the marks again after a change of the shell's page while it watches.
 */

import { useEffect, useLayoutEffect, useReducer, useRef } from "react";
import type { RefObject } from "react";

import {
  canvasHoverMarkAreas,
  canvasSelectionMarkAreas,
  canvasSelectionNameTag,
} from "@mokly/ui/canvas-selection";
import { labelLayerBoxes } from "@mokly/ui/highlight-label";

import {
  LABEL_GUESS,
  type Area,
  type LabelSize,
} from "./highlight_label_places.js";
import { useShellRoot } from "./root_context.js";

/** Lengths that differ by less than this are the same length. */
const TOLERANCE = 0.25;

/** The name tag of a drawn selection, in the drawn pixels of a layer. */
export function nameTagArea(
  selection: Element | null | undefined,
  layer: Element | null | undefined,
): Area | undefined {
  const tag = selection && canvasSelectionNameTag(selection);
  if (!tag || !layer) return undefined;
  const origin = layer.getBoundingClientRect();
  return {
    left: tag.left - origin.left,
    top: tag.top - origin.top,
    right: tag.right - origin.left,
    bottom: tag.bottom - origin.top,
  };
}

function sameArea(a: Area | undefined, b: Area | undefined): boolean {
  if (!a || !b) return a === b;
  return (
    Math.abs(a.left - b.left) < TOLERANCE &&
    Math.abs(a.top - b.top) < TOLERANCE &&
    Math.abs(a.right - b.right) < TOLERANCE &&
    Math.abs(a.bottom - b.bottom) < TOLERANCE
  );
}

function sameSize(a: LabelSize, b: LabelSize): boolean {
  return (
    Math.abs(a.width - b.width) < TOLERANCE &&
    Math.abs(a.height - b.height) < TOLERANCE
  );
}

/** The marks that the canvas draws over its frames, as a highlight reads them. */
export interface DrawnMarks {
  /** The selection's name tag in the drawn pixels of the layer, if it shows. */
  nameTag: Area | undefined;
  /**
   * The areas of the marks of the selection and of the hover outline, in CSS
   * pixels from the viewport.
   */
  marks: readonly Area[];
}

function readMarks(
  selection: Element | null | undefined,
  hover: Element | null | undefined,
  layer: Element | null | undefined,
): DrawnMarks {
  return {
    nameTag: nameTagArea(selection, layer),
    marks: [
      ...(selection ? canvasSelectionMarkAreas(selection) : []),
      ...(hover ? canvasHoverMarkAreas(hover) : []),
    ],
  };
}

function sameMarks(a: DrawnMarks, b: DrawnMarks): boolean {
  return (
    sameArea(a.nameTag, b.nameTag) &&
    a.marks.length === b.marks.length &&
    a.marks.every((mark, index) => sameArea(mark, b.marks[index]))
  );
}

/**
 * Read the drawn canvas selection and the shell's hover outline at each
 * render, and again after each commit and, while `watch`, after each change
 * of the shell's page, where `changed` also tells whether the page differs
 * from the render. A reading that differs asks for one more render.
 */
function useDrawnMarks({
  changed,
  layer,
  selection,
  watch,
}: {
  changed: () => boolean;
  /** The layer of the labels, from whose corner the name tag is placed. */
  layer: RefObject<Element | null>;
  /** The drawn canvas selection. */
  selection: RefObject<Element | null> | undefined;
  watch: boolean;
}): DrawnMarks {
  const [, update] = useReducer((count: number) => count + 1, 0);
  const elements = useShellRoot()?.elements;
  const root = elements?.root;
  const read = () =>
    readMarks(
      selection?.current,
      elements?.hoverOutline.current,
      layer.current,
    );
  const drawn = read();
  const used = useRef(drawn);
  used.current = drawn;
  const differs = () => {
    const moved = !sameMarks(read(), used.current);
    return changed() || moved;
  };
  const latest = useRef(differs);
  latest.current = differs;

  useLayoutEffect(() => {
    if (latest.current()) update();
  });

  useEffect(() => {
    const element = root?.current;
    if (!watch || !element) return;
    let frame: number | undefined;
    const observer = new MutationObserver(() => {
      frame ??= requestAnimationFrame(() => {
        frame = undefined;
        if (latest.current()) update();
      });
    });
    observer.observe(element, {
      attributes: true,
      characterData: true,
      childList: true,
      subtree: true,
    });
    return () => {
      observer.disconnect();
      if (frame !== undefined) cancelAnimationFrame(frame);
    };
  }, [root, watch]);

  return drawn;
}

export interface LabelMeasures extends DrawnMarks {
  /** The drawn size of a label with the text. */
  size(text: string): LabelSize;
  /** Record the labels that the render draws, each by its label key. */
  record(labels: readonly { id: string; text: string }[]): void;
}

export function useLabelMeasures({
  layer,
  selection,
  watch = false,
}: {
  /** The layer of the labels, whose labels carry their ids as label keys. */
  layer: RefObject<Element | null>;
  /** The drawn canvas selection. */
  selection: RefObject<Element | null> | undefined;
  /** Whether each change of the shell's page measures again. */
  watch?: boolean;
}): LabelMeasures {
  const sizes = useRef(new Map<string, LabelSize>());
  const drawn = useRef(new Map<string, string>());
  // Keep the size of each drawn label, and tell whether one changed.
  const measured = (): boolean => {
    let differs = false;
    const element = layer.current;
    for (const { box, labelKey } of element ? labelLayerBoxes(element) : []) {
      const text =
        labelKey === undefined ? undefined : drawn.current.get(labelKey);
      const known = text === undefined ? undefined : sizes.current.get(text);
      if (text === undefined || (known !== undefined && sameSize(known, box)))
        continue;
      sizes.current.set(text, { width: box.width, height: box.height });
      differs = true;
    }
    return differs;
  };
  const marks = useDrawnMarks({
    changed: measured,
    layer,
    selection,
    watch,
  });
  return {
    ...marks,
    size: (text) => sizes.current.get(text) ?? LABEL_GUESS,
    record: (labels) => {
      drawn.current = new Map(labels.map(({ id, text }) => [id, text]));
    },
  };
}
