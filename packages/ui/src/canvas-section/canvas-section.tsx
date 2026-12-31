/**
 * The selected entry on the canvas: a section that holds its frames in a
 * grid, with a head at its top left. A screen's, a document's or a use case's
 * section is a box with a faint fill and a hairline ring; a component's
 * section, its variant set, is a dashed outline. The head names the entry:
 * its title in a dark tag, a `Component` kind tag for a component, the path
 * chip that copies the entry's path, its change status, the host's
 * `statusEnd` content, and a quiet label, such as `Showing previous version`.
 * In the compact layout's form the section draws no box and no head, because
 * the entry bar names the entry. A section can hold its columns in groups,
 * such as the steps of a use case that shows several views, each under its
 * own head.
 */

import type { CSSProperties, ReactNode, Ref } from "react";

import { StatusEnd } from "../embedded-layout/host-slot.js";
import { CanvasIcon } from "../icons/icons.js";

import {
  sectionSpacing,
  type CanvasCell,
  type CanvasPadding,
  type CanvasSectionKind,
  type CanvasSize,
} from "./section-layout.js";

export {
  READING_MAX_WIDTH,
  readingSize,
  sectionExtent,
  sectionPadding,
  type CanvasCell,
  type CanvasPadding,
  type CanvasSectionKind,
  type CanvasSize,
} from "./section-layout.js";

/** One frame of a section: its cell, its nominal size, and the frame itself. */
export interface CanvasSectionFrame extends CanvasCell {
  /** Names the frame among the section's frames. */
  key: string;
  /** The frame, such as a `CanvasFrame` that holds the view's document. */
  node: ReactNode;
}

/**
 * Columns of a section that belong together, such as the views of one step,
 * under one head.
 */
export interface CanvasSectionGroup {
  /** The group's first column, from 0. */
  column: number;
  /** The head, which stands above the labels of the group's first row. */
  head: ReactNode;
  /** Names the group among the section's groups. */
  key: string;
  /** The number of the group's columns. */
  span: number;
}

/**
 * A cell's place in the grid, the `indent` that parts its group from the
 * group before it, and the reading size of a reading frame.
 */
function cellStyle(
  frame: CanvasSectionFrame,
  reading: CanvasSize | undefined,
  indent: number,
): CSSProperties {
  return {
    gridColumn: frame.column + 1,
    gridRow: frame.row + 1,
    ...(indent ? { marginLeft: indent } : {}),
    ...(reading
      ? {
          "--mbk-canvas-frame-height": reading.height,
          "--mbk-canvas-frame-width": reading.width,
        }
      : {}),
  } as CSSProperties;
}

/**
 * The path chip of the head: it copies the path without navigating, or, in
 * a static depiction, is a picture of itself.
 */
function PathChip({
  interactive,
  onCopyPath,
  path,
}: {
  interactive: boolean;
  onCopyPath: ((path: string) => void) | undefined;
  path: string;
}) {
  return interactive ? (
    <button
      aria-label={`Copy path ${path}`}
      className="mbk-canvas-path-chip mbk-reset"
      data-copy-path={path}
      onClick={() => onCopyPath?.(path)}
      type="button"
    >
      {path}
    </button>
  ) : (
    <span className="mbk-canvas-path-chip mbk-reset" data-copy-path={path}>
      {path}
    </span>
  );
}

export function CanvasSection({
  compact = false,
  frames,
  groups,
  interactive = true,
  kind,
  onCopyPath,
  padding: drawn,
  pairs = false,
  path,
  quietLabel,
  reading,
  slot,
  slotRef,
  status,
  title,
}: {
  /**
   * Whether the section takes the compact layout's form: no box, no
   * outline and no head, because the entry bar names the entry, and only
   * the room of the frames' labels around its frames.
   */
  compact?: boolean;
  frames: readonly CanvasSectionFrame[];
  /**
   * The groups of the section's columns, in column order. Without them, the
   * columns stand apart evenly.
   */
  groups?: readonly CanvasSectionGroup[] | undefined;
  /**
   * Whether the path chip is a button, as it is by default. A static
   * depiction that runs no script sets `false`.
   */
  interactive?: boolean;
  kind: CanvasSectionKind;
  /** Receives the path when the reader presses the path chip. */
  onCopyPath?: ((path: string) => void) | undefined;
  /**
   * The padding of a fixed document's section, which the canvas sets from its
   * stage. Without it, the section takes the padding of its kind.
   */
  padding?: CanvasPadding | undefined;
  /**
   * Whether the frames are Before and Current pairs, as in Side by side,
   * whose columns stand closer together.
   */
  pairs?: boolean;
  /** The entry's path as written, which the path chip shows. */
  path: string;
  /**
   * A quiet label after the status, which says what the section shows, such
   * as `Showing previous version` for a removed entry.
   */
  quietLabel?: string | undefined;
  /**
   * The nominal size of a document's reading frame, which the canvas sets
   * from its stage, so the document reflows to the room on the stage.
   */
  reading?: CanvasSize | undefined;
  /**
   * The host's content after the status, in the `statusEnd` container, such
   * as a tag that says the screens are live. An absent slot draws nothing.
   */
  slot?: ReactNode;
  /** Receives the slot's container, so the shell can tell host content apart. */
  slotRef?: Ref<HTMLDivElement> | undefined;
  /** The entry's change status, such as a `ChangeStatus`. */
  status?: ReactNode;
  title: string;
}) {
  const spacing = sectionSpacing(kind, compact, pairs, groups !== undefined);
  const { gaps } = spacing;
  const padding = drawn ?? spacing.padding;
  const indent = (column: number) =>
    column > 0 && groups?.some((group) => group.column === column)
      ? gaps.group
      : 0;
  return (
    <section
      className="mbk-canvas-section mbk-reset"
      data-canvas-section={kind}
      data-canvas-compact={compact ? "" : undefined}
      style={{
        padding: `${padding.top}px ${padding.right}px ${padding.bottom}px ${padding.left}px`,
      }}
    >
      {compact ? null : (
        <div className="mbk-canvas-section-head mbk-reset">
          <span className="mbk-canvas-title-tag mbk-reset">{title}</span>
          {kind === "component" ? (
            <span className="mbk-canvas-kind-tag mbk-reset">
              <CanvasIcon name="component" size={13} />
              Component
            </span>
          ) : null}
          <PathChip
            interactive={interactive}
            onCopyPath={onCopyPath}
            path={path}
          />
          {status}
          <StatusEnd content={slot} slotRef={slotRef} />
          {quietLabel ? (
            <span className="mbk-canvas-quiet-label mbk-reset">
              {quietLabel}
            </span>
          ) : null}
        </div>
      )}
      <div
        className="mbk-canvas-frames mbk-reset"
        style={{ columnGap: gaps.column, rowGap: gaps.row }}
      >
        {groups?.map((group) => (
          <div
            className="mbk-canvas-group-head mbk-reset"
            key={group.key}
            style={{
              gridColumn: `${group.column + 1} / span ${group.span}`,
              left: indent(group.column),
            }}
          >
            {group.head}
          </div>
        ))}
        {frames.map((frame) => (
          <div
            className="mbk-canvas-cell mbk-reset"
            hidden={frame.hidden === true}
            key={frame.key}
            style={cellStyle(
              frame,
              kind === "document" ? reading : undefined,
              indent(frame.column),
            )}
          >
            {frame.node}
          </div>
        ))}
      </div>
    </section>
  );
}
