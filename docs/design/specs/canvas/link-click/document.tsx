import { defineScreen } from "@mokly/mokly";

import { useRenderedAppearance } from "../../parts/appearance.js";
import {
  artboardStates,
  type ArtboardViewport,
} from "../../parts/artboards.js";
import type { PendingDetails } from "../loading/parts/details.js";
import { entryLoadingMetadata } from "../loading/parts/metadata.js";
import { CANVAS_ENTRIES } from "../parts/entries.js";
import { PaymentTermsBrowse } from "../parts/inspect_entries.js";
import { CanvasShell } from "../parts/shell.js";
import { FITS, paymentTermsFrames } from "../parts/sketches.js";
import { CanvasStage } from "../parts/stage.js";

import { LINK_CLICK_PAGES as L } from "./parts/destinations.js";
import type { FramesPaint } from "./parts/stage.js";

/** Payment terms' route details while they load, from the open on. */
const LOADING: PendingDetails = { status: "loading" };

/**
 * Payment terms right after it opens, while its route details load: its
 * reading frame mounts from the catalogue index in the rendered appearance,
 * blank until its document paints, or painted. Browse holds the head alone,
 * whose title and Details rows show at once while the description waits.
 * On a phone, no sheet opens, and the compact entry bar names the document,
 * which has no frame picker.
 */
function ReadingFrame({
  paint,
  viewport,
}: {
  paint: FramesPaint;
  viewport: ArtboardViewport;
}) {
  const entry = CANVAS_ENTRIES.paymentTerms;
  const frames = paymentTermsFrames(useRenderedAppearance());
  return (
    <CanvasShell
      catalogue={{ filter: "all", activeKey: "payment-terms" }}
      compactZoom={FITS.document}
      design={
        paint === "painted" ? L.linkClickDocumentPainted : L.linkClickDocument
      }
      entry={entry}
      panel={<PaymentTermsBrowse details={LOADING} />}
      tab="browse"
      viewport={viewport}
      zoom={FITS.document}
    >
      <CanvasStage
        entry={entry}
        frames={
          paint === "painted"
            ? frames
            : frames.map((frame) => ({ ...frame, content: null }))
        }
        zoom={FITS.document}
      />
    </CanvasShell>
  );
}

export const linkClickDocumentScreen = defineScreen({
  ...entryLoadingMetadata,
  description:
    "Decision 1, option A (chosen). Payment terms, a Markdown document, right after it opens: its reading frame mounts at once in the rendered appearance, blank until its document paints, while the route details load. Browse holds the head alone: the title and the Details rows show at once, and Loading description… stands in place of the description. The zoom pill shows the reading frame at full size. On a phone, no sheet opens, the entry bar names the document with no frame picker, and the dock holds Fit. Today's shell shows design/canvas/stage/document/loading instead.",
  ...artboardStates(
    {
      state: "blank",
      title: "1A · Reading frame at the click",
      desktop: <ReadingFrame paint="blank" viewport="desktop" />,
      mobile: <ReadingFrame paint="blank" viewport="mobile" />,
    },
    [
      {
        colorSchemes: entryLoadingMetadata.colorSchemes,
        description:
          "Decision 1, option A (chosen). The reading frame shows Payment terms, while the route details still load: Browse's head still shows Loading description….",
        desktop: <ReadingFrame paint="painted" viewport="desktop" />,
        mobile: <ReadingFrame paint="painted" viewport="mobile" />,
        slug: "painted",
        title: "1A · Reading frame painted, details loading",
      },
    ],
  ),
  slug: "document",
  title: "1A · Reading frame at the click",
});
