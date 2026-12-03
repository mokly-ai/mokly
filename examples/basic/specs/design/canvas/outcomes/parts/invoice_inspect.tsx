import { mockLink } from "@mokly/mokly";

import {
  MetadataChips,
  MetadataCode,
  MetadataLink,
} from "../../../../../../../packages/ui/src/metadata-row/metadata-row.js";
import { NoPropsPanel } from "../../../components/controls/parts/limits.js";
import type { FramesFilterProps } from "../../../library/inspector/frames-filter.js";
import { MetaRow } from "../../../parts/metadata_row.js";
import { SUBJECTS } from "../../../parts/subjects.js";
import { CANVAS_PAGES } from "../../parts/destinations.js";
import type { CanvasElement } from "../../parts/elements.js";
import { CANVAS_ENTRIES } from "../../parts/entries.js";
import {
  InspectFold,
  InspectFrames,
  InspectHead,
  InspectRationale,
  WrappingPath,
} from "../../parts/inspect.js";
import { InspectElementSelected } from "../../parts/inspect_element.js";
import { ScreenUsage } from "../../parts/inspect_folds.js";
import {
  InspectBody,
  InspectLayers,
  layerAt,
} from "../../parts/inspect_layers.js";
import { InspectVariants } from "../../parts/inspect_variants.js";
import { INVOICE_LAYERS } from "../../parts/layer_screens.js";

import { INVOICE } from "./invoice.js";

/**
 * Invoice's Frames filter: it renders in Light only, so the Dark toggle
 * reads Light only, and it renders no registered component, so Highlight
 * components is unavailable.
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
 * from, its one scheme, and the related Payment terms document, which opens
 * its reading frame. Invoice declares no tags.
 */
function InvoiceRows() {
  const subject = SUBJECTS.invoice;
  return (
    <>
      {subject.previousPath ? (
        <MetaRow name="moved-from" label="Moved from">
          <MetadataCode>
            <WrappingPath path={subject.previousPath} />
          </MetadataCode>
        </MetaRow>
      ) : null}
      <MetaRow name="schemes" label="Schemes">
        {subject.schemes}
      </MetaRow>
      <MetaRow name="related-docs" label="Related docs">
        <MetadataChips>
          <MetadataLink href={mockLink(CANVAS_PAGES.document)}>
            {CANVAS_ENTRIES.paymentTerms.title}
          </MetadataLink>
        </MetadataChips>
      </MetaRow>
    </>
  );
}

/**
 * Browse for the moved Invoice: its head with the Moved from row, its
 * rationale, its Overdue variant, and its two Light frames.
 */
export function InvoiceBrowse() {
  const subject = SUBJECTS.invoice;
  return (
    <>
      <InspectHead
        description={subject.description}
        entry={INVOICE}
        rows={<InvoiceRows />}
        source={subject.source}
      />
      <InspectRationale noun="screen" text={subject.rationale} />
      <InspectVariants
        variants={[{ label: "Invoice", current: true }, { label: "Overdue" }]}
      />
      <InspectFrames count={2} filter={LIGHT_ONLY_FRAMES} />
    </>
  );
}

/**
 * Inspect for the moved Invoice with an element selected: the Layers tree of
 * the frame that holds it, whose rows are elements alone, as Invoice renders
 * no registered component; the Selection section with the element; and the
 * folded sections of a screen with no props.
 */
export function InvoiceInspect({ element }: { element: CanvasElement }) {
  return (
    <InspectBody
      layers={
        <InspectLayers
          frames={[element.frame]}
          nodes={INVOICE_LAYERS.nodes}
          view={{ selected: layerAt(INVOICE_LAYERS.nodes, element.page) }}
        />
      }
    >
      <InspectElementSelected element={element} initial />
      <InspectFold name="props" title="Props">
        <NoPropsPanel />
      </InspectFold>
      <InspectFold name="usage" title="Usage">
        <ScreenUsage />
      </InspectFold>
    </InspectBody>
  );
}
