import { MetadataCode } from "../../../../../../packages/ui/src/metadata-row/metadata-row.js";
import type { FramesFilterProps } from "../../../library/inspector/frames-filter.js";
import { MetaRow } from "../../../parts/metadata_row.js";
import { SUBJECTS } from "../../../parts/subjects.js";
import type { CanvasElement } from "../../parts/elements.js";
import {
  InspectFrames,
  InspectHead,
  WrappingPath,
} from "../../parts/inspect.js";
import { InspectElementSelected } from "../../parts/inspect_element.js";
import {
  InspectBody,
  InspectLayers,
  layerAt,
  listedFrames,
} from "../../parts/inspect_layers.js";
import { InspectVariants } from "../../parts/inspect_variants.js";
import { INVOICE_LAYERS } from "../../parts/layer_screens.js";

import { INVOICE, invoiceFrames } from "./invoice.js";
import { InvoiceChanges, type InvoiceMode } from "./invoice_changes.js";

/**
 * Invoice's Frames filter: it renders in Light only, so the Dark toggle
 * reads Light only, and it renders no registered component, so Highlight
 * components is unavailable, as it is in a comparison.
 */
const LIGHT_ONLY_FRAMES = {
  viewports: true,
  mobile: true,
  desktop: true,
  light: true,
  dark: false,
  lightOnly: true,
  highlight: false,
  unavailable: "empty",
} as const satisfies FramesFilterProps;

/**
 * Invoice's Details rows after its path and source: the path that it moved
 * from. Invoice declares no tags.
 */
function InvoiceRows() {
  const subject = SUBJECTS.invoice;
  return (
    subject.previousPath && (
      <MetaRow name="moved-from" label="Moved from">
        <MetadataCode>
          <WrappingPath path={subject.previousPath} />
        </MetadataCode>
      </MetaRow>
    )
  );
}

/**
 * Browse for the moved Invoice in one compare mode: its head with the Moved
 * from row, its Changes section, its Overdue variant, and its two Light
 * frames.
 */
export function InvoiceBrowse({
  mode,
  outcomes,
}: {
  mode: InvoiceMode;
  /** The outcome line of each compared frame, in a mode other than Current. */
  outcomes?: readonly string[] | undefined;
}) {
  const subject = SUBJECTS.invoice;
  return (
    <>
      <InspectHead
        description={subject.description}
        entry={INVOICE}
        rows={<InvoiceRows />}
        source={subject.source}
      />
      <InvoiceChanges mode={mode} outcomes={outcomes} />
      <InspectVariants
        variants={[{ label: "Invoice", current: true }, { label: "Overdue" }]}
      />
      <InspectFrames
        count={2}
        filter={{
          ...LIGHT_ONLY_FRAMES,
          unavailable: mode === "current" ? "empty" : "comparison",
        }}
      />
    </>
  );
}

/**
 * Inspect for the moved Invoice with an element selected: the Layers tree of
 * its two Light frames, open on the frame that holds the element, whose
 * rows are elements alone, as Invoice renders no registered component; and
 * the Selection section with the element.
 */
export function InvoiceInspect({ element }: { element: CanvasElement }) {
  return (
    <InspectBody
      layers={
        <InspectLayers
          alone
          current={element.frame.id}
          frames={{ frames: listedFrames(invoiceFrames()) }}
          nodes={INVOICE_LAYERS.nodes}
          view={{ selected: layerAt(INVOICE_LAYERS.nodes, element.page) }}
        />
      }
    >
      <InspectElementSelected element={element} initial />
    </InspectBody>
  );
}
