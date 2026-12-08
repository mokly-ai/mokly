import type { ReactNode } from "react";

import type {
  ArtboardVariant,
  ArtboardViewport,
} from "../../../parts/artboards.js";
import type { PendingDetails } from "../../loading/parts/details.js";
import type { CatalogueView } from "../../parts/catalogue.js";
import type { CanvasFrameSpec } from "../../parts/frames.js";

import type { OutcomeDestination } from "./destinations.js";
import { removedState } from "./metadata.js";
import { PendingArtboard } from "./removed_artboard.js";
import type { RemovedRecord } from "./removed_entries.js";

/** The two states of a removed screen's Inspect whose detail has not arrived. */
type PendingState = "loading" | "unavailable";

/**
 * A removed screen or a removed screen variant whose Inspect a state shows
 * while its previous version loads or after its request failed. A removed
 * page or document loads its reading frame apart from its detail, so its
 * states draw the loaded frame instead.
 */
export interface PendingRemoved {
  record: RemovedRecord;
  /** The catalogue in the Changes filter, where the removed entry is listed. */
  catalogue: CatalogueView;
  /** The historical frames that a screen's compact frame picker lists. */
  frames: () => readonly CanvasFrameSpec[];
  /** The artboard of each state, whose last segment is the state's slug. */
  pages: Readonly<Record<PendingState, OutcomeDestination>>;
  /** The entry's Inspect, with the state of its detail. */
  inspect: (details: PendingDetails) => ReactNode;
}

/**
 * A removed screen or variant on Inspect while its previous version loads,
 * or after its request failed. The previous version of a screen comes from
 * the removed entry's detail, the historical file that also carries the
 * description and the rationale, so the stage and the head wait and fail
 * together. The canvas holds the state in place of the section, and Inspect
 * keeps the record that the catalogue index gives while the description and
 * the rationale wait. The Try again of the stage and of the head both load
 * that file again, which shows it loading. On a phone, the panel sheet is
 * open, so the stage's state shows above it.
 */
function PendingInspect({
  details,
  removed,
  viewport,
}: {
  details: PendingDetails;
  removed: PendingRemoved;
  viewport: ArtboardViewport;
}) {
  const failed = details.status === "failed";
  return (
    <PendingArtboard
      catalogue={removed.catalogue}
      design={failed ? removed.pages.unavailable : removed.pages.loading}
      frames={removed.frames()}
      panel={removed.inspect(details)}
      record={removed.record}
      retry={failed ? details.retry : undefined}
      sheet="panel"
      status={details.status}
      tab="inspect"
      viewport={viewport}
    />
  );
}

/** The slug of a saved state: the last segment of its artboard's path. */
function slug(page: OutcomeDestination): string {
  return page.slice(page.lastIndexOf("/") + 1);
}

/**
 * The saved states of a removed screen's or variant's Inspect while its
 * previous version loads, and after its request failed, with the
 * description of each.
 */
export function pendingInspectStates(
  removed: PendingRemoved,
  descriptions: Readonly<Record<PendingState, string>>,
): ArtboardVariant[] {
  const loading: PendingDetails = { status: "loading" };
  const failed: PendingDetails = {
    status: "failed",
    retry: removed.pages.loading,
  };
  return [
    removedState(
      slug(removed.pages.loading),
      "Inspect loading",
      descriptions.loading,
      (viewport) => (
        <PendingInspect
          details={loading}
          removed={removed}
          viewport={viewport}
        />
      ),
    ),
    removedState(
      slug(removed.pages.unavailable),
      "Inspect unavailable",
      descriptions.unavailable,
      (viewport) => (
        <PendingInspect
          details={failed}
          removed={removed}
          viewport={viewport}
        />
      ),
    ),
  ];
}
