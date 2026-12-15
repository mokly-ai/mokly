/**
 * The labels of the viewer's inspection layer, for a host's instance
 * highlight, a host's pick, and a host's element highlight, at the places of
 * the label rule in `highlight_label_places.ts`, in the drawn pixels of the
 * layer. The layer keeps no edge clamp and no test of the frame's shown part.
 * A label draws no chip where the canvas selection's name tag covers it at its
 * own place. The selected instance keeps its label otherwise, because only
 * Highlight components gives the selected copy's label to the name tag. An
 * element's label stands among no other labels, so it keeps its place above
 * its element's first box and never moves below.
 */

import type { Box, ElementBoundary } from "@mokly/frame";

import { layerName, layerOf, type FrameLayers } from "../shell/frame_layers.js";
import type {
  ShellFrameRegistry,
  ShellFrameSession,
} from "../shell/frame_registry.js";
import {
  drawnArea,
  frameDrawing,
  highlightedInstances,
  labelArea,
  LABEL_GUESS,
  overlaps,
  placeLabel,
  type Area,
  type HighlightedInstance,
  type LabelPlace,
  type LabelSize,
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

/** The drawn sizes of the labels, and the name tag that they give way to. */
export interface InspectionLabelRules {
  /** The drawn size of a label with the text. */
  size?: ((text: string) => LabelSize) | undefined;
  /** The drawn area of the selection's name tag in the layer. */
  nameTag?: Area | undefined;
}

/**
 * The place of the label with the text of one highlighted entry among the
 * highlighted entries of its frame: none while no copy of the entry shows a
 * box, and none where the selection's name tag covers the label there.
 */
function hostLabelPlace(
  entry: HighlightedInstance,
  frame: readonly HighlightedInstance[],
  text: string,
  rules: InspectionLabelRules,
): LabelPlace | undefined {
  const size = rules.size?.(text) ?? LABEL_GUESS;
  const place = placeLabel(entry, frame, size);
  if (!place) return undefined;
  if (rules.nameTag && overlaps(rules.nameTag, labelArea(place, size)))
    return undefined;
  return place;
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
      const place = hostLabelPlace(highlighted, instances, text, rules);
      if (!place) return [];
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

/** One frame of a host's element highlight, with the boxes that it draws. */
export interface MeasuredElementFrame {
  boundaries: readonly ElementBoundary[];
  layers: FrameLayers;
  session: ShellFrameSession;
}

/** A label of a host's element highlight, which names its element. */
export interface ElementLabel {
  id: string;
  left: number;
  text: string;
  top: number;
}

/**
 * The labels of the elements that each measured frame highlights, each named
 * by its tag and first class, in a layer whose top-left corner stands at
 * `origin`. Each element is an entry with one range of its boxes.
 */
export function elementLabels(
  origin: Pick<DOMRect, "left" | "top">,
  measured: readonly MeasuredElementFrame[],
  rules: InspectionLabelRules = {},
): readonly ElementLabel[] {
  return measured.flatMap(({ boundaries, layers, session }) => {
    const drawing = frameDrawing(session.element, origin);
    if (!drawing) return [];
    return boundaries.flatMap(({ boxes, element }) => {
      const layer = layerOf(layers, element);
      if (!layer) return [];
      const id = JSON.stringify([session.generation, element]);
      const areas = boxes.map((box) => drawnArea(drawing, box));
      const text = layerName(layer);
      const place = hostLabelPlace(
        { key: id, ranges: [{ id, areas }] },
        [],
        text,
        rules,
      );
      return place ? [{ id, left: place.left, text, top: place.top }] : [];
    });
  });
}
