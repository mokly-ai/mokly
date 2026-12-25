import type { InstanceBoundary, InstanceBoxModel } from "../frame_adapter.js";

import { boxListBudget, checkBoxEntry } from "./box_budget.js";
import { edges } from "./edges.js";
import { measureBoxModel, scrollFirstBox } from "./element_geometry.js";
import { geometry, hasText, nodeRects, rangeNodes } from "./geometry.js";
import { metadataKeys, type ProbeMetadata } from "./metadata.js";
import { documentRanges } from "./ranges.js";

export const inspectionError = (error: unknown) =>
  error === "limit" || error === "missing-instance" || error === "unavailable"
    ? error
    : "invalid-boundary";

export const inspection = (
  doc: Document,
  metadata: ProbeMetadata,
  onRangeError?: () => void,
) => {
  const keys = metadataKeys(metadata);
  const readRanges = () => {
    try {
      return documentRanges(doc, metadata);
    } catch (error) {
      onRangeError?.();
      throw error;
    }
  };
  const requireKeys = (requested: readonly string[]) => {
    if (metadata.error) {
      onRangeError?.();
      throw metadata.error;
    }
    if (requested.some((key) => !keys.includes(key))) throw "missing-instance";
  };
  const depths: number[] = [];
  for (const [, parent] of metadata.ranges)
    depths.push(parent === null ? 0 : depths[parent]! + 1);
  const measure = () => {
    const ranges = readRanges();
    const boxesFor = geometry(doc);
    const addBoxes = boxListBudget();
    const boundaries: readonly InstanceBoundary[] = keys.map((key) => ({
      key,
      ranges: metadata.ranges.flatMap(([owner], index) => {
        if (owner !== key) return [];
        const boxes = boxesFor(ranges[index]!);
        checkBoxEntry(boxes.length);
        addBoxes(boxes.length);
        return [{ id: `r-${index}`, boxes }];
      }),
    }));
    return { ranges, boundaries };
  };
  // Hover and click reuse the last measurement or its error until geometry,
  // list, or highlight changes it. A list can take longer than a frame.
  let listed: (() => ReturnType<typeof measure>) | undefined;
  const refresh = () => {
    try {
      const measured = measure();
      listed = () => measured;
    } catch (error) {
      listed = () => {
        throw error;
      };
    }
    return listed();
  };
  const cached = () => (listed ? listed() : refresh());
  return {
    __list: () => refresh().boundaries,
    __cached: cached,
    __invalidate() {
      listed = undefined;
    },
    __ranges: readRanges,
    __hit(
      { clientX, clientY }: MouseEvent,
      target: Element | null | undefined,
      allowed?: readonly string[],
    ) {
      const { ranges, boundaries } = cached();
      let boundary: InstanceBoundary | undefined;
      let deepest = -1;
      for (const candidate of boundaries) {
        if (allowed && !allowed.includes(candidate.key)) continue;
        for (const { id, boxes } of candidate.ranges) {
          const index = Number(id.slice(2));
          const depth = depths[index]!;
          if (depth <= deepest) continue;
          const matches =
            target === undefined
              ? boxes.some(
                  ({ x, y, width, height }) =>
                    clientX >= x &&
                    clientX <= x + width &&
                    clientY >= y &&
                    clientY <= y + height,
                )
              : target !== null && ranges[index]!.comparePoint(target, 0) === 0;
          if (matches) {
            deepest = depth;
            boundary = candidate;
          }
        }
      }
      const boxes = boundary?.ranges.flatMap(({ boxes }) => boxes) ?? [];
      if (boxes.length > 64) throw "limit";
      return { key: boundary?.key ?? null, boxes };
    },
    __keys: requireKeys,
    __boxModel(key: string): InstanceBoxModel | null {
      requireKeys([key]);
      const ranges = readRanges().filter(
        (_, index) => metadata.ranges[index]![0] === key,
      );
      const range = ranges[0];
      if (ranges.length !== 1 || range!.startContainer !== range!.endContainer)
        return null;
      const nodes = [...range!.startContainer.childNodes]
        .slice(range!.startOffset, range!.endOffset)
        .filter(
          (node) =>
            node.nodeType !== 8 &&
            (node.nodeType !== 3 || hasText(node as Text)),
        );
      const element = nodes[0] as Element | undefined;
      return nodes.length === 1 && element?.nodeType === 1
        ? measureBoxModel(element)
        : null;
    },
    __scroll(key: string): void {
      requireKeys([key]);
      const range = readRanges().find(
        (range, index) =>
          metadata.ranges[index]![0] === key && range.getClientRects().length,
      );
      if (!range) return;
      // A range can end inside an element, and then it lists no box of it. So
      // the owner of the first box is the first node with an equal box.
      const box = edges(range.getClientRects()[0]!).join();
      for (const node of rangeNodes(doc, range)) {
        const own = nodeRects(doc, node)[0];
        if (!own || edges(own).join() !== box) continue;
        scrollFirstBox(doc, () => range.getClientRects()[0], node);
        return;
      }
    },
  };
};
