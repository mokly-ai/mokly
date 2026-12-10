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
 * Inspect, so its panel shows Browse, and it moved under Account on the
 * canonical branch, so its panel also has Changes.
 */
function Document({ viewport }: { viewport: ArtboardViewport }) {
  const entry = CANVAS_ENTRIES.paymentTerms;
  return (
    <CanvasShell
      catalogue={{ filter: "all", activeKey: "payment-terms" }}
      compactZoom={FITS.document}
      design={CANVAS_PAGES.document}
      entry={entry}
      panel={<PaymentTermsBrowse />}
      tab="browse"
      viewport={viewport}
      zoom={FITS.document}
    >
      <CanvasStage
        entry={entry}
        frames={paymentTermsFrames(useRenderedAppearance())}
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
      compactZoom={FITS.document}
      design={CANVAS_PAGES.documentLightOnly}
      entry={LIGHT_ONLY_TERMS}
      panel={<LightOnlyTermsBrowse />}
      tab="browse"
      viewport={viewport}
      zoom={FITS.document}
    >
      <CanvasStage
        entry={LIGHT_ONLY_TERMS}
        frames={lightOnlyTermsFrames(useRenderedAppearance() === "dark")}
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
 * Payment terms while the route's details load, or after their load failed:
 * the canvas holds the shipped state in place of the reading frame, so it
 * holds no section to zoom or fit, and the compact entry bar names the
 * document, which has no frame picker. Browse holds the head alone: its
 * title and Details rows show at once, and the description's place holds
 * the state of the details. On a phone, the Browse sheet is open, so the
 * stage's state shows above it.
 */
function PendingDocument({
  details,
  viewport,
}: {
  details: PendingDetails;
  viewport: ArtboardViewport;
}) {
  const entry = CANVAS_ENTRIES.paymentTerms;
  return (
    <CanvasShell
      catalogue={{ filter: "all", activeKey: "payment-terms" }}
      design={
        details.status === "failed"
          ? CANVAS_PAGES.documentFailed
          : CANVAS_PAGES.documentLoading
      }
      entry={entry}
      panel={<PaymentTermsBrowse details={details} />}
      sheet="panel"
      tab="browse"
      viewport={viewport}
    >
      <DetailsStage details={details} entry={entry} frames={[]} />
    </CanvasShell>
  );
}

export const canvasDocumentScreen = defineScreen({
  ...canvasDesignMetadata,
  description:
    "A Markdown document opens as one reading frame in the catalogue's own type, instead of four device frames, and its right panel shows Browse with no Inspect tab. On a phone, the frame takes the canvas width and the text reflows.",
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
        rationale:
          "A reader who chose Dark should not take a light page for a missing dark style, so the frame that falls back says so in its own label.",
        slug: "light-only",
        title: "Light only",
      },
      {
        colorSchemes: canvasDesignMetadata.colorSchemes,
        description:
          "Payment terms while its detail loads: the canvas holds Loading preview… in place of the reading frame, with no zoom controls. Browse's head shows the title and the Details rows at once, and Loading description… where the description stands. On a phone, the Browse sheet is open.",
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
