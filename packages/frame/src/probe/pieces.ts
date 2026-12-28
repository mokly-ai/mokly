import { combineEdges, type Edges } from "./edges.js";

export const visible = (box: Edges) => box[2] > box[0] && box[3] > box[1];

/** The visible parts of each piece outside the cut, as up to four bands. */
export const cutPieces = (pieces: Edges[], cut: Edges): Edges[] =>
  pieces.flatMap((piece) => {
    const overlap = combineEdges(piece, cut);
    if (!visible(overlap)) return [piece];
    const [left, top, right, bottom] = piece;
    const [cutLeft, cutTop, cutRight, cutBottom] = overlap;
    const remainder: Edges[] = [
      [left, top, right, cutTop],
      [left, cutBottom, right, bottom],
      [left, cutTop, cutLeft, cutBottom],
      [cutRight, cutTop, right, cutBottom],
    ];
    return remainder.filter(visible);
  });

/** Whether the other box contains the whole box. */
export const inside = (box: Edges, other: Edges) =>
  box.every((value, axis) =>
    axis < 2 ? value >= other[axis]! : value <= other[axis]!,
  );
const area = ([left, top, right, bottom]: Edges) =>
  (right - left) * (bottom - top);

/**
 * The boxes that no other box contains, in their first order. Of equal boxes,
 * only the first stays. Larger boxes come first, so the kept list stays short.
 */
export const outermost = (boxes: readonly Edges[]): Edges[] => {
  let kept: number[] = [];
  for (const index of boxes
    .map((_, index) => index)
    .sort((a, b) => area(boxes[b]!) - area(boxes[a]!) || a - b)) {
    const box = boxes[index]!;
    if (kept.some((other) => inside(box, boxes[other]!))) continue;
    kept = kept.filter((other) => !inside(boxes[other]!, box));
    kept.push(index);
  }
  return kept.sort((a, b) => a - b).map((index) => boxes[index]!);
};
