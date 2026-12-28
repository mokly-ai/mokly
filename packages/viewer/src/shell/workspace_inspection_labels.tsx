/** React masks and labels for registry-backed workspace highlights. */

import type { Ref } from "react";

import type { InstanceBoundary } from "@mokly/frame";
import { canvasTagsShown } from "@mokly/ui/canvas-stage";
import { HighlightLabel, LabelLayer } from "@mokly/ui/highlight-label";
import { HighlightMask } from "@mokly/ui/highlight-mask";

import { visibleFrameBox } from "./component_geometry.js";
import { frameInspectionMask } from "./frame_inspection_mask.js";
import type { ShellFrameSession } from "./frame_registry.js";
import {
  frameDrawing,
  highlightedInstances,
  labelArea,
  LABEL_GUESS,
  overlaps,
  placeLabel,
  type Area,
  type LabelSize,
} from "./highlight_label_places.js";
import type { InspectedEntry } from "./workspace_data.js";

export interface WorkspaceHighlightLabel {
  /** The range id of the copy whose box places the label. */
  copy: string;
  id: string;
  key: string;
  left: number;
  /** The frame whose highlight the label names. */
  session: ShellFrameSession;
  text: string;
  top: number;
}

/** A frame of the highlight: its boundary list and the keys of its depth. */
export interface MeasuredHighlightFrame {
  boundaries: readonly InstanceBoundary[];
  keys: readonly string[];
  session: ShellFrameSession;
}

/** The drawn sizes of the labels, and what makes a label give way. */
export interface WorkspaceLabelRules {
  /** The drawn size of a label with the text. */
  size?: ((text: string) => LabelSize) | undefined;
  /**
   * The instance that Inspect draws selected, on its frame, with its chosen
   * copy: the label of that copy draws no chip, above its box or below it.
   */
  selected?:
    { copy: string; key: string; session: ShellFrameSession } | undefined;
  /** The drawn area of the selection's name tag: a label under it draws no chip. */
  nameTag?: Area | undefined;
}

/**
 * Translate authenticated inner-frame boxes into outer viewport labels, at
 * the places of the label rule in `highlight_label_places.ts`. A frame drawn
 * below the canvas's tag zoom draws no label, under the one rule for the
 * fixed-size tags on a frame: its highlight's outlines stay. A label whose
 * copy's first box lies outside the frame's shown part draws nothing, and a
 * label keeps to the right of the window's left edge. A label also draws no
 * chip where it gives way to the selection's name tag under `rules`.
 */
export function workspaceHighlightLabels(
  data: Pick<InspectedEntry, "components">,
  measured: readonly MeasuredHighlightFrame[],
  rules: WorkspaceLabelRules = {},
): readonly WorkspaceHighlightLabel[] {
  return measured.flatMap(({ boundaries, keys, session }) => {
    const usage = session.usage;
    const visible = visibleFrameBox(session.element);
    const drawing = frameDrawing(session.element);
    if (!session.identity.viewport || usage.status !== "ready") return [];
    if (!visible || !drawing || !canvasTagsShown(drawing.scaleX)) return [];
    const instances = highlightedInstances(drawing, boundaries, keys);
    return instances.flatMap((highlighted) => {
      const { key } = highlighted;
      const instance = usage.instances.find((item) => item.key === key);
      if (!instance) return [];
      const component = data.components.find(
        (item) => item.path === instance.componentId,
      );
      const text = `${component?.title ?? "Component"} · ${instance.id}`;
      const size = rules.size?.(text) ?? LABEL_GUESS;
      const place = placeLabel(highlighted, instances, size);
      if (!place) return [];
      const { first } = place;
      if (
        first.right <= visible.left ||
        first.bottom <= visible.top ||
        first.left >= visible.right ||
        first.top >= visible.bottom
      )
        return [];
      const left = Math.max(0, place.left);
      const selected = rules.selected;
      if (
        (selected?.session === session &&
          selected.key === key &&
          selected.copy === place.copy) ||
        (rules.nameTag &&
          overlaps(rules.nameTag, labelArea({ left, top: place.top }, size)))
      )
        return [];
      const id = JSON.stringify([session.generation, key]);
      return [
        { copy: place.copy, id, key, left, session, text, top: place.top },
      ];
    });
  });
}

/**
 * Keep label buttons declarative while their positions come from frame
 * geometry. Without `onSelect`, each label only draws, and the pointer passes
 * through it to the page. Each label carries its id, so its drawn size can
 * be measured. The layer carries the mark of the selection whose depth its
 * labels show, which the sheet pan reads. Each mask leaves the marks of the
 * canvas selection and of the hover outline clear of its scrim.
 */
export function WorkspaceInspectionOverlay({
  clear,
  depth,
  labels,
  layerRef,
  measured,
  onSelect,
}: {
  /**
   * The areas of the marks of the selection and of the hover outline, in CSS
   * pixels from the viewport.
   */
  clear?: readonly Area[] | undefined;
  /** The mark of the selection whose depth the labels show, if any. */
  depth?: string | undefined;
  labels: readonly WorkspaceHighlightLabel[];
  /** Receives the layer that holds the labels. */
  layerRef?: Ref<HTMLDivElement> | undefined;
  measured: readonly MeasuredHighlightFrame[];
  onSelect?: ((label: WorkspaceHighlightLabel) => void) | undefined;
}) {
  const masks = measured.flatMap(({ session, boundaries, keys }) => {
    const mask = frameInspectionMask(
      session,
      boundaries,
      keys,
      undefined,
      clear,
    );
    return mask ? [mask] : [];
  });
  if (!labels.length && !masks.length) return null;
  return (
    <>
      <LabelLayer depth={depth} placement="viewport" ref={layerRef}>
        {labels.map((label) => (
          <HighlightLabel
            instanceKey={label.key}
            key={label.id}
            labelKey={label.id}
            left={label.left}
            {...(onSelect
              ? { onSelect: () => onSelect(label) }
              : { interactive: false, pointerEvents: "none" as const })}
            text={label.text}
            top={label.top}
          />
        ))}
      </LabelLayer>
      {masks.map(({ generation, ...mask }) => (
        <HighlightMask key={generation} {...mask} />
      ))}
    </>
  );
}
