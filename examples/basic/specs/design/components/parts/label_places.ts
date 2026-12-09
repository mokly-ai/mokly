import type {
  HighlightBox,
  HighlightLength,
} from "../../../../../../packages/ui/src/highlight-mask/highlight-mask.js";
import type { HighlightRegion } from "../../parts/depicted_view.js";

/** The shell draws each label this far above its instance's first box. */
const LABEL_OFFSET = 22;

/** The shipped label's height: its 13px line, with 3px above and below. */
const LABEL_HEIGHT = 19;

/**
 * The gap between a label and its instance, 3px, which a label that moves
 * below its instance keeps too.
 */
const LABEL_GAP = LABEL_OFFSET - LABEL_HEIGHT;

/** The shipped label's 7px padding on each side, and its widest. */
const LABEL_PADDING = 14;
const LABEL_MAX_WIDTH = 230;

/** Half an em of the label's 11px Geist. */
const CHARACTER_WIDTH = 5.5;

/**
 * The estimated width of a label with the text. A static mockup cannot
 * measure a label, so the estimate counts each character of the text at half
 * an em of the label's 11px Geist, a little wider than the example's labels
 * measure, adds the padding, and stops at the label's widest.
 */
function labelWidth(text: string): number {
  return Math.min(
    LABEL_MAX_WIDTH,
    LABEL_PADDING + CHARACTER_WIDTH * [...text].length,
  );
}

/** The boxes of one highlighted instance, its first box first. */
type InstanceBoxes = readonly [HighlightBox, ...HighlightBox[]];

/** An area of the depicted document, in pixels from its top-left corner. */
interface Area {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

/**
 * The area of a highlighted box. A string width, such as the Toolbar's
 * `calc(100% - 40px)`, reaches the right edge. A string left, top, or height
 * leaves the area unknown.
 */
function boxArea({ height, width, x, y }: HighlightBox): Area | undefined {
  if (typeof x !== "number" || typeof y !== "number") return undefined;
  if (typeof height !== "number") return undefined;
  const right = typeof width === "number" ? x + width : Infinity;
  return { left: x, top: y, right, bottom: y + height };
}

/**
 * The areas of an instance's boxes, its first box's first, or none where a
 * box's area is unknown.
 */
function knownAreas(boxes: InstanceBoxes): [Area, ...Area[]] | undefined {
  const areas: Area[] = [];
  for (const box of boxes) {
    const area = boxArea(box);
    if (area === undefined) return undefined;
    areas.push(area);
  }
  const [first, ...rest] = areas;
  return first === undefined ? undefined : [first, ...rest];
}

/** The smallest rectangle that holds every area. */
function enclosing(areas: readonly Area[]): Area {
  return {
    left: Math.min(...areas.map((area) => area.left)),
    top: Math.min(...areas.map((area) => area.top)),
    right: Math.max(...areas.map((area) => area.right)),
    bottom: Math.max(...areas.map((area) => area.bottom)),
  };
}

/** The top of a label in its place above a box. */
function labelTop(y: HighlightLength): HighlightLength {
  return typeof y === "number"
    ? y - LABEL_OFFSET
    : `calc(${y} - ${LABEL_OFFSET}px)`;
}

function overlaps(a: Area, b: Area): boolean {
  return (
    a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom
  );
}

/**
 * The boxes of a region's instance, the first box first. A depicted region
 * marks its instance with one box, so the first box and the rectangle that
 * holds all the boxes are that box.
 */
function instanceBoxes({ box }: HighlightRegion): InstanceBoxes {
  return [box];
}

/** One region's label at its place over the depicted document. */
export interface PlacedLabel {
  region: HighlightRegion;
  left: HighlightLength;
  top: HighlightLength;
}

/**
 * The bottom edge of a placed label, in pixels from the depicted document's
 * top, or none where a string places its top.
 */
export function labelBottom({ top }: PlacedLabel): number | undefined {
  return typeof top === "number" ? top + LABEL_HEIGHT : undefined;
}

/**
 * The labels of one frame's highlighted instances at their places, in the
 * regions' order. A label stands 22px above its instance's first box, at the
 * box's left edge. Where that place, with the label's height and estimated
 * width, overlaps a box of another highlighted instance of the same frame,
 * the label moves 3px below the smallest rectangle that holds all the boxes
 * of its instance, at that rectangle's left edge. It stays there also where
 * a box below would hide it. Only the boxes of the frame's other highlighted
 * instances count: the dimmed page, the frame's edges, and a selection's
 * tags never move a label. The rule holds at every depth. A string left,
 * top, or height leaves a box's area unknown: such a box moves no label, and
 * a label of an instance with such a box stays above it.
 */
export function placeLabels(
  regions: readonly HighlightRegion[],
): PlacedLabel[] {
  const instances = regions.map((region) => ({
    region,
    boxes: instanceBoxes(region),
  }));
  return instances.map(({ boxes, region }, index) => {
    const [firstBox] = boxes;
    const above = { region, left: firstBox.x, top: labelTop(firstBox.y) };
    const areas = knownAreas(boxes);
    if (areas === undefined) return above;
    const [firstArea] = areas;
    const top = firstArea.top - LABEL_OFFSET;
    const place: Area = {
      left: firstArea.left,
      top,
      right: firstArea.left + labelWidth(region.label),
      bottom: top + LABEL_HEIGHT,
    };
    const hidden = instances.some(
      (other, at) =>
        at !== index &&
        other.boxes.some((box) => {
          const area = boxArea(box);
          return area !== undefined && overlaps(place, area);
        }),
    );
    if (!hidden) return above;
    const all = enclosing(areas);
    return { region, left: all.left, top: all.bottom + LABEL_GAP };
  });
}
