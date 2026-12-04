import { mockLink } from "@mokly/mokly";

import {
  HighlightLabel,
  LabelLayer,
} from "../../../../../../packages/ui/src/highlight-label/highlight-label.js";
import {
  HighlightMask,
  type HighlightMaskPlacement,
} from "../../../../../../packages/ui/src/highlight-mask/highlight-mask.js";
import type { ArtboardViewport } from "../../parts/artboards.js";
import {
  useFrameLabels,
  useHighlightRegions,
} from "../../parts/depicted_view.js";
import { useCurrentPage } from "../../parts/design_navigation.js";

import { placeLabels } from "./label_places.js";

/** The shipped mask fills the depicted document, below the labels. */
const FILL: HighlightMaskPlacement = {
  expanded: false,
  left: 0,
  position: "absolute",
  top: 0,
};

/**
 * The shell's highlight over one viewport's depicted document: the shipped
 * mask and labels of the regions in the depicted view's record, drawn from
 * fixed boxes. The Highlight components switch reveals the layer without a
 * script. Each label stands above its instance, or below it where a box of
 * another highlighted instance of the same frame would hide it. On the frame
 * that draws an instance's selection, as Inspect draws it, the selection's
 * name tag takes the place of that instance's label, so the highlight draws
 * none for it. A label whose instance has an artboard of its selection in
 * the view of the label's frame links to it, in either switch state. The
 * other labels, and every label of a sketch that draws itself inert, such as
 * on a branch of its own, are pictures of the shell's label.
 */
export function HighlightLayer({
  inert = false,
  viewport,
}: {
  /** The sketch carries no links, so its labels carry none either. */
  inert?: boolean | undefined;
  viewport: ArtboardViewport;
}) {
  const regions = useHighlightRegions(viewport);
  const { selected, targets } = useFrameLabels();
  const current = useCurrentPage();
  if (!regions.length) return null;
  return (
    <div className="ce-highlight-layer">
      <HighlightMask
        boxes={regions.map((region) => region.box)}
        height="100%"
        placement={FILL}
        width="100%"
      />
      <div className="ce-highlight-labels">
        <LabelLayer placement="root">
          {placeLabels(regions).map(({ left, region, top }) => {
            if (region.label === selected) return null;
            const to = inert ? undefined : targets.get(region.label);
            return (
              <HighlightLabel
                key={region.label}
                left={left}
                text={region.label}
                top={top}
                {...(to === undefined
                  ? { interactive: false }
                  : { current: current(to) === "page", href: mockLink(to) })}
              />
            );
          })}
        </LabelLayer>
      </div>
    </div>
  );
}
