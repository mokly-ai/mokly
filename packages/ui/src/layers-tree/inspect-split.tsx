/**
 * Inspect's split: the Layers tree at the top, and under its separator the
 * details, which scroll apart from the tree. The split fills the panel's
 * body, and in the phone's Inspect sheet the sheet's body. The tree takes
 * its share of the split, whatever the number of its open rows. In the
 * sheet, which draws no separator, the tree takes the height of its open
 * rows, up to two fifths.
 */

import type { ReactNode, Ref } from "react";

export function InspectSplit({
  children,
  detailsRef,
  layers,
}: {
  /** The details: Selection, Props, and Usage, such as an `InspectPanel`. */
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
