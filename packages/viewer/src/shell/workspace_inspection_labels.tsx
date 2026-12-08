/** React masks and labels for registry-backed workspace highlights. */

import type { Ref } from "react";

import type { InstanceBoundary } from "@mokly/frame";
import { canvasTagsShown } from "@mokly/ui/canvas-stage";
import { HighlightLabel, LabelLayer } from "@mokly/ui/highlight-label";
import { HighlightMask } from "@mokly/ui/highlight-mask";

import { visibleFrameBox } from "./component_geometry.js";
import { frameInspectionMask } from "./frame_inspection_mask.js";
import type { ShellFrameSession } from "./frame_registry.js";
import type { WorkspaceData } from "./workspace_data.js";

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

/**
 * Translate authenticated inner-frame boxes into outer viewport labels. A
 * frame drawn below the canvas's tag zoom draws no label, under the one rule
 * for the fixed-size tags on a frame: its highlight's outlines stay. A label
 * stands at the first box of the first range of its key that has a box, and
 * it names that range as its copy.
 */
export function workspaceHighlightLabels(
  data: WorkspaceData,
  measured: readonly {
    boundaries: readonly InstanceBoundary[];
    keys: readonly string[];
    session: ShellFrameSession;
  }[],
): readonly WorkspaceHighlightLabel[] {
  return measured.flatMap(({ boundaries, keys, session }) => {
    const viewport = session.identity.viewport;
    const usage = session.usage;
    const frame = session.element;
    const visible = visibleFrameBox(frame);
    if (
      !viewport ||
      usage.status !== "ready" ||
      !visible ||
      !frame.offsetWidth ||
      !frame.offsetHeight
    )
      return [];
    const rectangle = frame.getBoundingClientRect();
    const scaleX = rectangle.width / frame.offsetWidth;
    const scaleY = rectangle.height / frame.offsetHeight;
    if (!canvasTagsShown(scaleX)) return [];
    return keys.flatMap((key) => {
      const boundary = boundaries.find((item) => item.key === key);
      const range = boundary?.ranges.find((item) => item.boxes.length > 0);
      const box = range?.boxes[0];
      const instance = usage.instances.find((item) => item.key === key);
      if (!range || !box || !instance) return [];
      const left = rectangle.left + (box.x + frame.clientLeft) * scaleX;
      const top = rectangle.top + (box.y + frame.clientTop) * scaleY;
      if (
        left + box.width * scaleX <= visible.left ||
        top + box.height * scaleY <= visible.top ||
        left >= visible.right ||
        top >= visible.bottom
      )
        return [];
      const component = data.components.find(
        (item) => item.path === instance.componentId,
      );
      return [
        {
          copy: range.id,
          id: JSON.stringify([session.generation, key]),
          key,
          left: Math.max(0, left),
          session,
          text: `${component?.title ?? "Component"} · ${instance.id}`,
          top: Math.max(0, top - 22),
        },
      ];
    });
  });
}

/**
 * Keep label buttons declarative while their positions come from frame
 * geometry. Without `onSelect`, each label only draws, and the pointer passes
 * through it to the page.
 */
export function WorkspaceInspectionOverlay({
  labels,
  layerRef,
  measured,
  onSelect,
}: {
  labels: readonly WorkspaceHighlightLabel[];
  /** Receives the layer that holds the labels. */
  layerRef?: Ref<HTMLDivElement> | undefined;
  measured: readonly {
    boundaries: readonly InstanceBoundary[];
    keys: readonly string[];
    session: ShellFrameSession;
  }[];
  onSelect?: ((label: WorkspaceHighlightLabel) => void) | undefined;
}) {
  const masks = measured.flatMap(({ session, boundaries, keys }) => {
    const mask = frameInspectionMask(session, boundaries, keys);
    return mask ? [mask] : [];
  });
  if (!labels.length && !masks.length) return null;
  return (
    <>
      <LabelLayer placement="viewport" ref={layerRef}>
        {labels.map((label) => (
          <HighlightLabel
            instanceKey={label.key}
            key={label.id}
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
