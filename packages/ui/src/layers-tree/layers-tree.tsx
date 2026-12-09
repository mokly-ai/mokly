/**
 * The Layers tree of one frame's page, at the top of Inspect: the head with
 * the label, the frame's label, and the usage and element-details lines,
 * then the shown rows in a region of their own that scrolls both ways, so a
 * deep row keeps its whole name, and under them the separator that splits
 * Inspect's height between the tree and the details. Rows indent 12px for
 * each level from an 8px root inset, with one faint guide for each ancestor
 * level, and their hover and selected fills span the region's scroll width.
 * The host builds the rows as plain records, lists only the rows under open
 * rows, and receives each press, disclosure, hover, and share through
 * callbacks. In a static depiction that runs no script, the rows are links
 * or pictures of themselves, and the separator is a picture of its grip.
 */

import { useRef, type CSSProperties, type ReactNode } from "react";

import { LayersHead } from "./layers-head.js";
import {
  usageListsRows,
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
  type LayersSeparator,
  type LayersTreeHead,
  type LayersTreeLayer,
  type LayersTreeRow,
  type LayersUsageLine,
} from "./layers-records.js";
export type { LayersRowActions } from "./layers-rows.js";

/** The share that the split's stylesheet reads, as a CSS property. */
type ShareStyle = CSSProperties & Record<"--mbk-layers-share", number>;

export function LayersTree({
  frame,
  head,
  interactive = true,
  onDisclosure,
  onHover,
  onSelect,
  rows,
  separator,
}: LayersRowActions & {
  /**
   * The label of the frame that the tree lists, such as `Mobile · Light`.
   */
  frame: ReactNode;
  head: LayersTreeHead;
  /**
   * Whether the rows form a tree widget and the separator is a control, as
   * they are by default. A static depiction that runs no script sets
   * `false`, which draws the rows as a list of links or pictures and the
   * separator as a picture of its grip.
   */
  interactive?: boolean;
  /**
   * The shown rows in page order. The tree lists them only while the usage
   * is ready.
   */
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
  const region = useRef<HTMLDivElement>(null);
  const shown = usageListsRows(head.usage) ? rows : [];
  const style: ShareStyle | undefined =
    separator?.share === undefined
      ? undefined
      : { "--mbk-layers-share": separator.share };
  return (
    <section
      aria-label="Layers"
      className="mbk-layers mbk-reset"
      ref={tree}
      style={style}
    >
      <LayersHead frame={frame} head={head} headRef={headRef} />
      {shown.length === 0 ? null : (
        <div className="mbk-layers-scroll mbk-reset" ref={region}>
          {interactive ? (
            <LayersRowsTree
              actions={{ onDisclosure, onHover, onSelect }}
              regionRef={region}
              rows={shown}
            />
          ) : (
            <StaticLayersRows rows={shown} />
          )}
        </div>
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
