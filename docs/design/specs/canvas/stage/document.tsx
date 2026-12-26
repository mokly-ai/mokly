import { defineScreen } from "@mokly/mokly";

import { useRenderedAppearance } from "../../parts/appearance.js";
import {
  artboardStates,
  type ArtboardViewport,
} from "../../parts/artboards.js";
import type { PendingDetails } from "../loading/parts/details.js";
import { DetailsStage } from "../loading/parts/stage_state.js";
import { CANVAS_PAGES } from "../parts/destinations.js";
import { CANVAS_ENTRIES } from "../parts/entries.js";
import { PaymentTermsBrowse } from "../parts/inspect_entries.js";
import { lateFrames } from "../parts/late_frames.js";
import { canvasDesignMetadata } from "../parts/metadata.js";
import { CanvasShell } from "../parts/shell.js";
import { FITS, paymentTermsFrames } from "../parts/sketches.js";
import { CanvasStage } from "../parts/stage.js";

import {
  LIGHT_ONLY_CATALOGUE,
  LIGHT_ONLY_TERMS,
  LightOnlyTermsBrowse,
  lightOnlyTermsFrames,
} from "./parts/light_only.js";

/**
 * The Payment terms document as one reading frame. A document has no
 * Inspect, so its panel shows Browse alone, which has no Changes section,
 * because a document offers no comparison. It moved under Account on the
 * canonical branch, so the Changes filter lists it, and the change stepper
 * shows. The canvas holds the document fixed, so it has no zoom pill and the dock has no Fit.
 */
function Document({ viewport }: { viewport: ArtboardViewport }) {
  const entry = CANVAS_ENTRIES.paymentTerms;
  return (
    <CanvasShell
      catalogue={{ filter: "all", activeKey: "payment-terms" }}
      design={CANVAS_PAGES.document}
      entry={entry}
      fixed
      panel={<PaymentTermsBrowse />}
      tab="browse"
      viewport={viewport}
    >
      <CanvasStage
        entry={entry}
        frames={paymentTermsFrames(useRenderedAppearance())}
        fixed
        zoom={FITS.document}
      />
    </CanvasShell>
  );
}

/**
 * Payment terms on the light-only branch, whose catalogue renders Light only
 * now: its reading frame keeps the light page in both appearances, and under
 * Dark its label names that fallback.
 */
function LightOnlyDocument({ viewport }: { viewport: ArtboardViewport }) {
  return (
    <CanvasShell
      catalogue={LIGHT_ONLY_CATALOGUE}
      design={CANVAS_PAGES.documentLightOnly}
      entry={LIGHT_ONLY_TERMS}
      fixed
      panel={<LightOnlyTermsBrowse />}
      tab="browse"
      viewport={viewport}
    >
      <CanvasStage
        entry={LIGHT_ONLY_TERMS}
        frames={lightOnlyTermsFrames(useRenderedAppearance() === "dark")}
        fixed
        zoom={FITS.document}
      />
    </CanvasShell>
  );
}

/**
 * The route's details of Payment terms while they load, or after their load
 * failed, where Try again shows them loading again.
 */
const PENDING = {
  loading: { status: "loading" },
  failed: { status: "failed", retry: CANVAS_PAGES.documentLoading },
} as const satisfies Record<PendingDetails["status"], PendingDetails>;

/**
 * Payment terms on a first page load while the route's details load, or
 * after their load failed. While they load, the canvas holds the reading
 * frame fixed, late with no earlier page. After a failure, it holds the
 * shipped failure in place of the reading frame, and the compact entry bar
 * names the document, which has no frame picker. Browse holds the head
 * alone: its title and Details rows show at once, and the description's
 * place holds the state of the details. On a phone, the Browse sheet is
 * open.
 */
function PendingDocument({
  details,
  viewport,
}: {
  details: PendingDetails;
  viewport: ArtboardViewport;
}) {
  const entry = CANVAS_ENTRIES.paymentTerms;
  const scheme = useRenderedAppearance();
  const failed = details.status === "failed";
  return (
    <CanvasShell
      catalogue={{ filter: "all", activeKey: "payment-terms" }}
      design={
        failed ? CANVAS_PAGES.documentFailed : CANVAS_PAGES.documentLoading
      }
      entry={entry}
      fixed={!failed}
      panel={<PaymentTermsBrowse details={details} />}
      sheet="panel"
      tab="browse"
      viewport={viewport}
    >
      {details.status === "failed" ? (
        <DetailsStage details={details} entry={entry} frames={[]} />
      ) : (
        <CanvasStage
          entry={entry}
          frames={lateFrames(paymentTermsFrames(scheme))}
          fixed
          zoom={FITS.document}
        />
      )}
    </CanvasShell>
  );
}

export const canvasDocumentScreen = defineScreen({
  ...canvasDesignMetadata,
  description:
    "A Markdown document opens as one reading frame in the catalogue's own type, instead of four device frames, and its right panel shows Browse with no Inspect tab. The canvas holds the frame fixed, from the top of the panels to their bottom, with no zoom controls, and the wheel scrolls the document. On a phone, the frame takes the canvas width and the text reflows.",
  ...artboardStates(
    {
      state: "document",
      title: "Document",
      desktop: <Document viewport="desktop" />,
      mobile: <Document viewport="mobile" />,
    },
    [
      {
        colorSchemes: canvasDesignMetadata.colorSchemes,
        description:
          "Payment terms on a branch whose catalogue rendered Light and Dark at the branch point and renders Light only now, and which removed the Action's Compact variant. Compact's previous version keeps its dark render, so the shell still offers Dark, while Payment terms has a light page only. Under Dark, its reading frame keeps that page, and its label reads payment-terms.md · Light only.",
        desktop: <LightOnlyDocument viewport="desktop" />,
        mobile: <LightOnlyDocument viewport="mobile" />,
        slug: "light-only",
        title: "Light only",
      },
      {
        colorSchemes: canvasDesignMetadata.colorSchemes,
        description:
          "Payment terms on a first page load while its detail loads: the canvas holds the reading frame fixed, with its label, and the frame is late with no earlier page, so it holds Loading… alone. Browse's head shows the title and the Details rows at once, and Loading description… where the description stands. On a phone, the Browse sheet is open.",
        desktop: (
          <PendingDocument details={PENDING.loading} viewport="desktop" />
        ),
        mobile: <PendingDocument details={PENDING.loading} viewport="mobile" />,
        slug: "loading",
        title: "Loading",
      },
      {
        colorSchemes: canvasDesignMetadata.colorSchemes,
        description:
          "Payment terms after its detail could not be loaded: the canvas says that the document could not be shown, and the head reads Description couldn’t be loaded. Each Try again loads the detail again, which shows the document loading.",
        desktop: (
          <PendingDocument details={PENDING.failed} viewport="desktop" />
        ),
        mobile: <PendingDocument details={PENDING.failed} viewport="mobile" />,
        slug: "failed",
        title: "Unavailable",
      },
    ],
  ),
  slug: "document",
  title: "Document",
});
