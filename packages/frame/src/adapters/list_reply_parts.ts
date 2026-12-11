import type { ElementBoundary, InstanceBoundary } from "../frame_adapter.js";
import type { Message, WireLayer, WirePlace } from "../probe/schema.js";
import { MAX_LAYERS } from "../probe/values.js";

import { FrameError } from "./frame_error.js";

type ListReply = Extract<
  Message,
  { type: "boundaries" | "element-boundaries" | "element-layers" }
>;
type InstancePart = {
  key: string;
  ranges: InstanceBoundary["ranges"][number][];
};

export function listReplyParts(kind: ListReply["type"]) {
  const elements: ElementBoundary[] = [];
  const instances: InstancePart[] = [];
  const layers: WireLayer[] = [];
  const places: WirePlace[] = [];
  const ids = new Set<string>();
  let total = 0;
  const invalid = (): never => {
    throw new FrameError("invalid-message");
  };
  const addBoxes = (count: number) => {
    total += count;
    if (total > 8192) invalid();
  };
  return (part: ListReply): ListReply | undefined => {
    if (part.type !== kind) invalid();
    if (part.type === "element-layers") {
      // The layers of the parts join in order, and then their places.
      if (
        part.layers.length + part.places.length === 0 ||
        layers.length + part.layers.length > MAX_LAYERS ||
        places.length + part.places.length > 4096
      )
        invalid();
      for (const layer of part.layers) layers.push(layer);
      for (const place of part.places) places.push(place);
      if (!part.more) return { ...part, layers, places };
      return;
    }
    if (part.boundaries.length === 0) invalid();
    if (part.type === "element-boundaries") {
      for (const boundary of part.boundaries) {
        if (
          elements.length >= 1024 ||
          boundary.element <= (elements.at(-1)?.element ?? -1)
        )
          invalid();
        addBoxes(boundary.boxes.length);
        elements.push(boundary);
      }
      if (!part.more) return { ...part, boundaries: elements };
    } else {
      for (const boundary of part.boundaries) {
        let previous = instances.at(-1);
        if (previous && boundary.key < previous.key) invalid();
        if (!previous || previous.key !== boundary.key) {
          if (instances.length >= 1024) invalid();
          previous = { key: boundary.key, ranges: [] };
          instances.push(previous);
        }
        for (const range of boundary.ranges) {
          if (ids.size >= 4096 || ids.has(range.id)) invalid();
          addBoxes(range.boxes.length);
          ids.add(range.id);
          previous.ranges.push(range);
        }
      }
      if (!part.more) return { ...part, boundaries: instances };
    }
  };
}
