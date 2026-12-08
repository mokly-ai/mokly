/**
 * The parts that each selected kind of the Selection section shares: the
 * chip at the section's head, a row of its list, a value as code, and the
 * quiet source line under the box model.
 */

import type { ReactNode } from "react";

import type { DataAttribute } from "../data-attribute/data-attribute.js";
import { CanvasIcon, type CanvasIconName } from "../icons/canvas-icons.js";
import { MetadataRow } from "../metadata-row/metadata-row.js";

/** A size in whole CSS pixels. */
export interface SelectionSize {
  width: number;
  height: number;
}

/** A size as the selection shows it, such as `112 × 30`. */
export function selectionSizeText({ height, width }: SelectionSize): string {
  return `${width} × ${height}`;
}

/**
 * The chip at the head of the section: a button that selects what it
 * names, a link, or a picture of the chip.
 */
export function SelectionChip({
  children,
  href,
  onSelect,
}: {
  children: ReactNode;
  href?: string | undefined;
  onSelect?: (() => void) | undefined;
}) {
  if (onSelect !== undefined)
    return (
      <button
        className="mbk-inspect-chip mbk-reset"
        onClick={onSelect}
        type="button"
      >
        {children}
      </button>
    );
  return href === undefined ? (
    <span className="mbk-inspect-chip mbk-reset">{children}</span>
  ) : (
    <a className="mbk-inspect-chip mbk-reset" href={href}>
      {children}
    </a>
  );
}

/** One row of the section's list: a name, and a value as code or as text. */
export function SelectionRow({
  children,
  label,
  mark,
}: {
  children: ReactNode;
  label: string;
  mark?: DataAttribute | undefined;
}) {
  return (
    <MetadataRow label={label} mark={mark} presentation="props">
      {children}
    </MetadataRow>
  );
}

/** A value of a row as code, such as a prop's value or a size. */
export function SelectionValue({ children }: { children: ReactNode }) {
  return <code className="mbk-inspect-value mbk-reset">{children}</code>;
}

/** The quiet line that says where the source has the selection. */
export function SourceLine({
  children,
  glyph,
}: {
  children: ReactNode;
  glyph: CanvasIconName;
}) {
  return (
    <p className="mbk-inspect-source mbk-reset">
      <CanvasIcon name={glyph} size={13} />
      <span className="mbk-reset">{children}</span>
    </p>
  );
}
