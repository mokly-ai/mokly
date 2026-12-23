/** What one row of the Layers tree draws: its indent, guides, and content. */

import type { CSSProperties } from "react";

import { CanvasIcon } from "../icons/canvas-icons.js";

import type { LayersTreeRow } from "./layers-records.js";

/** Left padding of a top (depth 0) row, in pixels. */
export const ROOT_INSET = 8;
/**
 * Horizontal distance between levels, in pixels. The guides' gradient in
 * `layers-tree.css` repeats at the same step.
 */
const INDENT_STEP = 12;

/** The x offset of a row's start, its disclosure, in the rows' region. */
export function rowStart(depth: number): number {
  return ROOT_INSET + Math.max(depth, 0) * INDENT_STEP;
}

/**
 * The inline style of a row at `depth`: its indent, and the width of its
 * guides, one 1px line for each ancestor level, which the stylesheet draws
 * from a gradient that repeats every step from the root inset.
 */
export function layerRowStyle(depth: number): CSSProperties {
  const level = Math.max(depth, 0);
  return {
    backgroundSize: `${level * INDENT_STEP}px 100%`,
    paddingLeft: `${rowStart(level)}px`,
  };
}

/** The attributes that mark a row's kind, selection, and static hover. */
export function layerRowMarks(row: LayersTreeRow) {
  return {
    "data-layer-hovered": row.hovered ? "" : undefined,
    "data-layer-kind": row.layer.kind,
    "data-layer-marked": row.marked ? "" : undefined,
  };
}

/** The quiet text after a row's name: an instance id, or a slot's writer. */
function detailOf(row: LayersTreeRow): string | undefined {
  const { layer } = row;
  if (layer.kind === "component" && layer.instanceId !== "")
    return ` · ${layer.instanceId}`;
  if (layer.kind === "slot" && layer.writer !== "")
    return ` · from ${layer.writer}`;
  return undefined;
}

/**
 * A row's disclosure, its glyph, its name, its quiet detail, and the dot of
 * edited props. The disclosure receives a press of its own, where the host
 * handles one.
 */
export function LayerRowContent({
  onDisclosure,
  row,
}: {
  /** Receives a press on the disclosure of a row that holds rows. */
  onDisclosure?: (() => void) | undefined;
  row: LayersTreeRow;
}) {
  const { layer } = row;
  const detail = detailOf(row);
  const holds = row.disclosure !== "none";
  return (
    <>
      <span
        aria-hidden="true"
        className="mbk-layer-disclosure mbk-reset"
        data-layer-disclosure={holds ? row.disclosure : undefined}
        onClick={
          holds && onDisclosure
            ? (event) => {
                event.stopPropagation();
                onDisclosure();
              }
            : undefined
        }
      >
        {holds ? <CanvasIcon name="chevron" size={12} /> : null}
      </span>
      <CanvasIcon
        name={layer.kind === "frame" ? layer.glyph : layer.kind}
        size={12}
      />
      <span className="mbk-layer-name mbk-reset">
        {layer.kind === "component" ? layer.title : layer.name}
      </span>
      {detail === undefined ? null : (
        <span className="mbk-layer-detail mbk-reset">{detail}</span>
      )}
      {row.edited ? (
        <span
          aria-label="Edited"
          className="mbk-layer-edited mbk-reset"
          role="img"
          title="Edited"
        />
      ) : null}
    </>
  );
}
