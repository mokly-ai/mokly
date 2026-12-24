/**
 * The Layers tree of the frames that the canvas shows, at the top of
 * Inspect: the head with the label, the count of the frames, and the line of
 * the current frame's state, then a row for each frame with its layers under
 * an open one, in a region of their own that scrolls both ways, so a deep
 * row keeps its whole name, and under them the separator that splits
 * Inspect's height between the tree and the details. Rows indent 12px for
 * each level from an 8px root inset, with one faint guide for each ancestor
 * level, and their hover and selected fills span the region's scroll width.
 * The host builds the rows as plain records, lists only the rows under open
 * rows, and receives each press, disclosure, hover, and share through
 * callbacks. In a static depiction that runs no script, the rows are links
 * or pictures of themselves, and the separator is a picture of its grip.
 */

import { useRef, type CSSProperties, type ReactNode } from "react";

import { usePanelRoom } from "../floating-panel/panel-room.js";

import { LayersHead } from "./layers-head.js";
import {
  STARTING_SHARE,
  type LayersSeparator,
  type LayersTreeHead,
  type LayersTreeRow,
} from "./layers-records.js";
import {
  LayersRowsTree,
  StaticLayersRows,
  type LayersRowActions,
} from "./layers-rows.js";
import { LayersSeparatorHandle } from "./layers-separator.js";

export { InspectSplit } from "./inspect-split.js";
export {
  STARTING_SHARE,
  type LayersDisclosure,
  type LayersFrameGlyph,
  type LayersSeparator,
  type LayersTreeHead,
  type LayersTreeLayer,
  type LayersTreeRow,
  type LayersUsageStatus,
} from "./layers-records.js";
export type { LayersRowActions } from "./layers-rows.js";

/**
 * What the split's stylesheet reads: the share, and the whole split where a
 * fitted panel holds it. The share is a CSS percentage of the split, or in a
 * fitted panel, whose split follows its content, a length of its room.
 */
type ShareStyle = CSSProperties &
  Record<"--mbk-layers-share", string> &
  Partial<Record<"--mbk-layers-room", string>>;

export function LayersTree({
  count,
  head,
  interactive = true,
  onDisclosure,
  onHover,
  onSelect,
  rows,
  separator,
}: LayersRowActions & {
  /**
   * The count of the frames that the tree lists, such as `4 frames`.
   */
  count: ReactNode;
  head: LayersTreeHead;
  /**
   * Whether the rows form a tree widget and the separator is a control, as
   * they are by default. A static depiction that runs no script sets
   * `false`, which draws the rows as a list of links or pictures and the
   * separator as a picture of its grip.
   */
  interactive?: boolean;
  /** The shown rows: each frame's row, and an open one's layers under it. */
  rows: readonly LayersTreeRow[];
  /**
   * The separator under the tree, where the tree stands in `InspectSplit`.
   * The phone's Inspect sheet draws none, and the split's stylesheet hides
   * it below the layout breakpoint.
   */
  separator?: LayersSeparator | undefined;
}) {
  const tree = useRef<HTMLElement>(null);
  const headRef = useRef<HTMLDivElement>(null);
  const { room } = usePanelRoom();
  const share = separator?.share ?? STARTING_SHARE;
  // The tree always writes its share, the host's or the starting share, so
  // the stylesheet holds no copy of the starting share.
  const style: ShareStyle =
    room === undefined
      ? { "--mbk-layers-share": `${share * 100}%` }
      : {
          "--mbk-layers-room": `${room}px`,
          "--mbk-layers-share": `${share * room}px`,
        };
  return (
    <section
      aria-label="Layers"
      className="mbk-layers mbk-reset"
      data-layers-fit={separator?.share === undefined ? "" : undefined}
      ref={tree}
      style={style}
    >
      <LayersHead count={count} head={head} headRef={headRef} />
      {rows.length === 0 ? null : interactive ? (
        <LayersRowsTree
          actions={{ onDisclosure, onHover, onSelect }}
          rows={rows}
        />
      ) : (
        <StaticLayersRows rows={rows} />
      )}
      {separator === undefined ? null : (
        <LayersSeparatorHandle
          headRef={headRef}
          interactive={interactive}
          separator={separator}
          treeRef={tree}
        />
      )}
    </section>
  );
}
