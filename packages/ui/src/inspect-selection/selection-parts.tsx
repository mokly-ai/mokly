/**
 * The parts that each selected kind of the Selection section shares: the
 * chip at the section's head, a row of its list, a value as code, and the
 * quiet source line under the box model.
 */

import type { ReactNode } from "react";

import { pathParts } from "../comparison-evidence/wrap-parts.js";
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

/** The label of the selection's frame, at the right end of the strip. */
export function SelectionFrameName({ frame }: { frame: string }) {
  return (
    <span className="mbk-inspect-count mbk-reset" data-selection-frame="">
      {frame}
    </span>
  );
}

/** The row that gives the selection's size, where it is known. */
export function SizeRow({ size }: { size: SelectionSize | undefined }) {
  return size === undefined ? null : (
    <SelectionRow label="Size" mark="data-selection-size">
      <SelectionValue>{selectionSizeText(size)}</SelectionValue>
    </SelectionRow>
  );
}

/**
 * The parts of a source path, each of which a line breaks around: each
 * folder with its slash, and the file's name with the line number when the
 * source names one, such as `src/`, `toolbar/` and `toolbar.mokly.tsx:27`.
 */
function sourcePathParts(path: string, line: number | undefined): string[] {
  const { folder, name } = pathParts(path);
  const file = line === undefined ? name : `${name}:${line}`;
  return file ? [...folder, file] : [...folder];
}

/**
 * The quiet line that says where the source has the selection: a file, or a
 * line of it, after the title of the component whose use it names. The path
 * breaks only between its parts, and inside a part only where that part
 * alone is wider than the line, so each folder and file name stays whole.
 */
export function SourceLine({
  glyph,
  line,
  owner,
  path,
}: {
  glyph: CanvasIconName;
  /** The line in the file, which follows the file's name after a colon. */
  line?: number | undefined;
  /** The title of the component that the line is a use of, such as `Action`. */
  owner?: string | undefined;
  /** The file's path, such as `src/components/toolbar/toolbar.mokly.tsx`. */
  path: string;
}) {
  return (
    <p className="mbk-inspect-source mbk-reset">
      <CanvasIcon name={glyph} size={13} />
      <span className="mbk-reset">
        {owner === undefined ? null : (
          <span className="mbk-inspect-source-owner mbk-reset">
            {owner} at{" "}
          </span>
        )}
        {sourcePathParts(path, line).map((part, index) => (
          <span className="mbk-inspect-source-part mbk-reset" key={index}>
            {part}
          </span>
        ))}
      </span>
    </p>
  );
}
