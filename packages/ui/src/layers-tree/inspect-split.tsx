/**
 * Inspect's split: the Layers tree at the top, and under its separator the
 * details, which scroll apart from the tree. In the right panel, the split
 * is as high as its parts, up to the panel's room, and in the phone's
 * Inspect sheet it fills the sheet's body. The tree takes the height of its
 * open rows, up to one half of the room, and once the reader moved the
 * separator its share of the room, whatever the number of its open rows. In
 * the sheet, which draws no separator, the tree takes the height of its open
 * rows, up to two fifths.
 */

import type { ReactNode, Ref } from "react";

export function InspectSplit({
  children,
  detailsRef,
  layers,
}: {
  /** The details, such as an `InspectPanel` with Selection. */
  children?: ReactNode;
  /** Receives the details' scroll region. */
  detailsRef?: Ref<HTMLDivElement> | undefined;
  /** The `LayersTree`, whose separator reads the split's height. */
  layers: ReactNode;
}) {
  return (
    <div className="mbk-inspect-split mbk-reset">
      {layers}
      <div className="mbk-inspect-details mbk-reset" ref={detailsRef}>
        {children}
      </div>
    </div>
  );
}
