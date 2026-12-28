import { defineScreen } from "@mokly/mokly";

import {
  artboardStates,
  type ArtboardViewport,
} from "../../parts/artboards.js";
import type { PendingDetails } from "../loading/parts/details.js";
import type { CanvasDestination } from "../parts/destinations.js";
import type { CanvasFrameSpec } from "../parts/frames.js";
import { canvasDesignMetadata } from "../parts/metadata.js";
import { FITS } from "../parts/sketches.js";

import { OUTCOME_PAGES as O } from "./parts/destinations.js";
import { removedState } from "./parts/metadata.js";
import { PendingArtboard, PreviousArtboard } from "./parts/removed_artboard.js";
import {
  LIGHT_ONLY_CHANGES,
  handbookRemoved,
} from "./parts/removed_branches.js";
import {
  LIGHT_ONLY_RECORD,
  REMOVED_PAGE_RECORDS as P,
  type RemovedRecord,
} from "./parts/removed_entries.js";
import { RemovedDocumentBrowse } from "./parts/removed_panel.js";
import {
  fieldGuideFrames,
  handbookFrames,
  lightOnlyFrames,
} from "./parts/removed_sketches.js";

/**
 * A page that the handbook branch removed, selected from the Changes filter
 * on Browse, which holds its head alone: its previous version as one reading
 * frame, which keeps the page's light document in both appearances. On a
 * phone, the frame takes the canvas width.
 */
function Page({
  design,
  frames,
  record,
  viewport,
}: {
  design: CanvasDestination;
  frames: readonly CanvasFrameSpec[];
  record: RemovedRecord;
  viewport: ArtboardViewport;
}) {
  return (
    <PreviousArtboard
      catalogue={handbookRemoved(record)}
      compactZoom={FITS.document}
      design={design}
      frames={frames}
      panel={<RemovedDocumentBrowse record={record} />}
      record={record}
      tab="browse"
      viewport={viewport}
      zoom={FITS.document}
    />
  );
}

/**
 * Printing tips while its previous version loads, and Style notes after its
 * request failed. No artboard shows Style notes loading again, so its Try
 * again is a picture. A removed page loads its reading frame apart from its
 * detail, which has arrived in both, so the head shows its description. A
 * reading frame has no frame picker.
 */
function PendingPage({
  failed,
  viewport,
}: {
  failed: boolean;
  viewport: ArtboardViewport;
}) {
  const record = failed ? P.styleNotes : P.printingTips;
  return (
    <PendingArtboard
      catalogue={handbookRemoved(record)}
      design={failed ? O.removedDocumentUnavailable : O.removedDocumentLoading}
      frames={handbookFrames()}
      panel={<RemovedDocumentBrowse record={record} />}
      record={record}
      status={failed ? "failed" : "loading"}
      tab="browse"
      viewport={viewport}
    />
  );
}

/**
 * Payment terms' detail, the historical file that carries its description,
 * while it loads, or after its load failed, where Try again loads that file
 * alone again, which shows it loading.
 */
const PENDING_DETAIL = {
  loading: { status: "loading" },
  failed: { status: "failed", retry: O.removedDocumentDetailLoading },
} as const satisfies Record<PendingDetails["status"], PendingDetails>;

/** The artboard of each state of Payment terms on Browse. */
function lightOnlyDesign(details: PendingDetails | undefined) {
  if (details === undefined) return O.removedDocumentLightOnly;
  return details.status === "failed"
    ? O.removedDocumentDetailUnavailable
    : O.removedDocumentDetailLoading;
}

/**
 * The Payment terms document, which a branch of its own removed after the
 * catalogue enabled Dark, on Browse, which holds its head alone. Its
 * previous version has a light render only, so its reading frame keeps the
 * light version under Dark, and the head's label then says so. A removed
 * document loads its reading frame from its own preview file, apart from
 * its detail. So while the detail loads, or after its load failed, the
 * frame still shows the previous version, and only the head waits or fails.
 * On a phone, the Browse sheet is then open.
 */
function LightOnly({
  details,
  viewport,
}: {
  /** The detail while it loads or failed; it arrived by default. */
  details?: PendingDetails | undefined;
  viewport: ArtboardViewport;
}) {
  return (
    <PreviousArtboard
      catalogue={LIGHT_ONLY_CHANGES}
      compactZoom={FITS.document}
      design={lightOnlyDesign(details)}
      fixed
      frames={lightOnlyFrames()}
      lightOnly
      panel={
        <RemovedDocumentBrowse details={details} record={LIGHT_ONLY_RECORD} />
      }
      record={LIGHT_ONLY_RECORD}
      sheet={details === undefined ? undefined : "panel"}
      tab="browse"
      viewport={viewport}
      zoom={FITS.document}
    />
  );
}

export const canvasRemovedDocumentScreen = defineScreen({
  ...canvasDesignMetadata,
  description:
    "Getting started, a page of the Handbook folder that a branch removed with the folder, opens its previous version as one reading frame, with the Removed status and Showing previous version in the section head. Browse holds the page's record alone, because a removed document has no current version to compare, and the change stepper gives its place among the branch's four changes.",
  ...artboardStates(
    {
      state: "browse",
      title: "Browse",
      desktop: (
        <Page
          design={O.removedDocument}
          frames={handbookFrames()}
          record={P.gettingStarted}
          viewport="desktop"
        />
      ),
      mobile: (
        <Page
          design={O.removedDocument}
          frames={handbookFrames()}
          record={P.gettingStarted}
          viewport="mobile"
        />
      ),
    },
    [
      removedState(
        "long",
        "Long page",
        "The Field guide, a page longer than its reading frame, scrolls inside the frame and keeps its section headings.",
        (viewport) => (
          <Page
            design={O.removedDocumentLong}
            frames={fieldGuideFrames(viewport)}
            record={P.fieldGuide}
            viewport={viewport}
          />
        ),
      ),
      removedState(
        "loading",
        "Loading",
        "Printing tips while its previous version loads: the canvas holds the status line in place of the section, so neither the zoom pill nor the dock's Fit shows.",
        (viewport) => <PendingPage failed={false} viewport={viewport} />,
      ),
      removedState(
        "unavailable",
        "Unavailable",
        "Style notes after its previous version could not be loaded: the canvas says so, and Try again repeats the request.",
        (viewport) => <PendingPage failed viewport={viewport} />,
      ),
      removedState(
        "light-only",
        "Light only",
        "Payment terms, removed after the catalogue enabled Dark, has a light previous render only. Under Dark, its reading frame keeps the light version, and the section head reads Showing previous version — Light only.",
        (viewport) => <LightOnly viewport={viewport} />,
      ),
      removedState(
        "detail-loading",
        "Detail loading",
        "Payment terms on Browse while its detail loads. A removed document loads its reading frame apart from its detail, so the frame shows the previous version, as in Light only. Browse holds the head alone, which shows the title, status, path, source and folders at once, and Loading description… where the description stands. On a phone, the panel sheet is open.",
        (viewport) => (
          <LightOnly details={PENDING_DETAIL.loading} viewport={viewport} />
        ),
      ),
      removedState(
        "detail-unavailable",
        "Detail unavailable",
        "Payment terms on Browse after its detail could not be loaded. The reading frame still shows the previous version. The head reads Description couldn’t be loaded., and its Try again loads the detail alone again, which shows it loading.",
        (viewport) => (
          <LightOnly details={PENDING_DETAIL.failed} viewport={viewport} />
        ),
      ),
    ],
  ),
  slug: "removed-document",
  title: "Removed document",
});
