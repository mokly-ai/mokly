import { defineScreen } from "@mokly/mokly";

import {
  artboardStates,
  type ArtboardViewport,
} from "../../parts/artboards.js";
import { COMPARISON_VIEW } from "../parts/changes_sketches.js";
import { VIEW_OUTCOMES, frameOutcomes } from "../parts/frame_outcomes.js";
import { canvasDesignMetadata } from "../parts/metadata.js";
import { useOpeningFrame } from "../parts/picked_frames.js";
import { CanvasShell } from "../parts/shell.js";
import { FITS } from "../parts/sketches.js";
import { CanvasStage } from "../parts/stage.js";

import {
  INVOICE,
  INVOICE_FIT,
  invoiceFrames,
  invoiceOverlayFrames,
} from "./parts/invoice.js";
import { INVOICE_MODES, type InvoiceMode } from "./parts/invoice_changes.js";
import { InvoiceBrowse } from "./parts/invoice_inspect.js";

/**
 * Invoice, which the canonical branch moved under Account with edits, on
 * Browse with its Light frames, with the catalogue in the Changes filter and
 * `Invoice · Moved` selected. Its edits have a version before and a current
 * version, so its Changes section offers the compare modes. Overlay compares
 * every frame with the version at its previous path, and its comparison
 * details list the outcome of each compared frame: both Light frames on a
 * desktop, and on a phone the one frame that it shows. Current shows the
 * current version. On a phone, Overlay shows the one frame, and Current
 * opens the panel sheet.
 */
function Moved({
  mode,
  viewport,
}: {
  mode: InvoiceMode;
  viewport: ArtboardViewport;
}) {
  const overlay = mode === "overlay";
  const picked = useOpeningFrame(invoiceFrames());
  const outcomes = overlay
    ? frameOutcomes(invoiceFrames(), VIEW_OUTCOMES.screenChanged, {
        picked,
        viewport,
      })
    : undefined;
  return (
    <CanvasShell
      catalogue={{ filter: "changes", activeKey: "invoice" }}
      compactZoom={FITS.phone}
      design={INVOICE_MODES[mode]}
      entry={INVOICE}
      panel={<InvoiceBrowse mode={mode} outcomes={outcomes} />}
      sheet={overlay ? undefined : "panel"}
      tab="browse"
      viewport={viewport}
      zoom={INVOICE_FIT}
    >
      <CanvasStage
        compare={mode}
        entry={INVOICE}
        frames={overlay ? invoiceOverlayFrames() : invoiceFrames()}
        view={overlay ? COMPARISON_VIEW : undefined}
        zoom={INVOICE_FIT}
      />
    </CanvasShell>
  );
}

export const canvasMovedScreen = defineScreen({
  ...canvasDesignMetadata,
  description:
    "Invoice, which the branch moved under Account with edits: its Changes row reads Moved, and Overlay, chosen in the Changes section of Browse, compares its Light frames with the version at its previous path. On a phone, the one frame shows the overlay. Its variant and the document beside it move with it, each with one Changes row at its new place.",
  ...artboardStates(
    {
      state: "overlay",
      title: "Overlay",
      desktop: <Moved mode="overlay" viewport="desktop" />,
      mobile: <Moved mode="overlay" viewport="mobile" />,
    },
    [
      {
        colorSchemes: canvasDesignMetadata.colorSchemes,
        description:
          "The moved Invoice in Current: its Details add the Moved from row with its previous path, and the Changes section below them offers the compare modes. On a phone, the panel sheet is open.",
        desktop: <Moved mode="current" viewport="desktop" />,
        mobile: <Moved mode="current" viewport="mobile" />,
        slug: "current",
        title: "Current",
      },
    ],
  ),
  slug: "moved",
  title: "Moved entry",
});
