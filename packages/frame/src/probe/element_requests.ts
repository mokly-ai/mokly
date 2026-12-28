import type { ElementBoundary } from "../frame_adapter.js";
import type { PageDocument, PageElement } from "../page_types.js";

import { boxListBudget, checkBoxEntry } from "./box_budget.js";
import { measureBoxModel, scrollFirstBox } from "./element_geometry.js";
import { elementGeometry } from "./geometry.js";
import { rectsOf } from "./reference_boxes.js";

/**
 * The measurements of the elements that `find` resolves by session id: the
 * boundaries of a list, the box model of one element, and a scroll to one.
 * `find` throws `missing-instance` for an element it does not hold.
 */
export const elementRequests = (
  doc: PageDocument,
  find: (element: number) => PageElement,
) => ({
  list(requested: readonly number[]): readonly ElementBoundary[] {
    if (requested.length > 1024) throw "limit";
    const sorted = [...new Set(requested)].sort((a, b) => a - b);
    if (sorted.length === 0) return [];
    const nodes = sorted.map(find);
    const boxesFor = elementGeometry(doc);
    const addBoxes = boxListBudget();
    return nodes.map((node, index) => {
      const boxes = boxesFor(node);
      checkBoxEntry(boxes.length);
      addBoxes(boxes.length);
      return { element: sorted[index]!, boxes };
    });
  },
  boxModel: (element: number) => measureBoxModel(find(element)),
  scroll(element: number): void {
    const node = find(element);
    scrollFirstBox(doc, () => rectsOf(node)[0], node);
  },
});
