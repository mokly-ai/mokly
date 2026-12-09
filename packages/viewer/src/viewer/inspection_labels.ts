/**
 * The labels of the viewer's inspection layer, for a host's instance
 * highlight and a host's pick, at the places of the label rule in
 * `highlight_label_places.ts`, in the drawn pixels of the layer. The layer
 * keeps no edge clamp and no test of the frame's shown part. A label draws
 * no chip where the canvas selection's name tag covers it at its own place.
 * The selected instance keeps its label otherwise, because only Highlight
 * components gives the selected copy's label to the name tag.
 */

import type { Box } from "@mokly/frame";

import type {
  ShellFrameRegistry,
  ShellFrameSession,
} from "../shell/frame_registry.js";
import {
  frameDrawing,
  highlightedInstances,
  labelArea,
  LABEL_MIN_WIDTH,
  overlaps,
  placeLabel,
  type Area,
} from "../shell/highlight_label_places.js";

/** The component records whose titles label inspected instances. */
export interface InspectionTitles {
  components: readonly { path: string; title: string }[];
}

export interface InspectionLabel {
  /** Every box of the instance, which a press of the label passes on. */
  boxes: readonly Box[];
  id: string;
  key: string;
  left: number;
  session: ShellFrameSession;
  text: string;
  top: number;
}

/** The drawn widths of the labels, and the name tag that they give way to. */
export interface InspectionLabelRules {
  /** The drawn width of a label with the text. */
  width?: ((text: string) => number) | undefined;
  /** The drawn area of the selection's name tag in the layer. */
  nameTag?: Area | undefined;
}

/** The labels of the instances that each measured frame highlights. */
export function inspectionLabels(
  model: InspectionTitles,
  layer: Element,
  measured: readonly {
    keys: readonly string[];
    session: ShellFrameSession;
  }[],
  registry: ShellFrameRegistry,
  rules: InspectionLabelRules = {},
): readonly InspectionLabel[] {
  const origin = layer.getBoundingClientRect();
  return measured.flatMap(({ keys, session }) => {
    const result = registry.geometry.snapshot(session).result;
    const usage = session.usage;
    const drawing = frameDrawing(session.element, origin);
    if (result?.kind !== "ready" || usage.status !== "ready" || !drawing)
      return [];
    const instances = highlightedInstances(drawing, result.boundaries, keys);
    return instances.flatMap((highlighted) => {
      const { key } = highlighted;
      const instance = usage.instances.find((item) => item.key === key);
      if (!instance) return [];
      const component = model.components.find(
        (item) => item.path === instance.componentId,
      );
      const text = `${component?.title ?? "Component"} · ${instance.id}`;
      const width = rules.width?.(text) ?? LABEL_MIN_WIDTH;
      const place = placeLabel(highlighted, instances, width);
      if (
        !place ||
        (rules.nameTag && overlaps(rules.nameTag, labelArea(place, width)))
      )
        return [];
      const boundary = result.boundaries.find((item) => item.key === key);
      return [
        {
          boxes: boundary?.ranges.flatMap(({ boxes }) => boxes) ?? [],
          id: JSON.stringify([session.generation, key]),
          key,
          left: place.left,
          session,
          text,
          top: place.top,
        },
      ];
    });
  });
}
