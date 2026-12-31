import type { ArtboardViewport } from "../../../parts/artboards.js";
import type { PendingDetails } from "../../loading/parts/details.js";
import { DetailsCard, StageState } from "../../loading/parts/stage_state.js";
import { CANVAS_ENTRIES } from "../../parts/entries.js";
import { CanvasShell } from "../../parts/shell.js";
import { FITS } from "../../parts/sketches.js";

import { FLOW_PAGES as F } from "./destinations.js";
import { UseCaseBrowse } from "./inspect.js";
import { TourZoom, UseCaseEntryBar, UseCaseStage } from "./stage.js";
import { tourFit, TOUR_STEPS } from "./steps.js";

/**
 * The route's details of the Example tour while they load, or after their
 * load failed, where Try again shows them loading again.
 */
export const PENDING_TOUR = {
  loading: { status: "loading" },
  failed: { status: "failed", retry: F.useCaseLoading },
} as const satisfies Record<PendingDetails["status"], PendingDetails>;

/**
 * The Example tour, selected from All on a first page load, while the
 * route's details load, or after their load failed: the use case's own
 * detail and the detail of each step screen. While they load, the canvas
 * holds the section from the catalogue index, with the zoom pill and the
 * dock's Fit, and each step frame is late with no earlier page. After a
 * failure, the canvas holds the shipped failure in place of the section,
 * with no zoom controls, and the compact entry bar names the tour and picks
 * its first step. Browse shows the head's title, status, and Details rows at
 * once, with the state of the details in place of the description, then the
 * Frames filter, which chooses Desktop, or Mobile on a phone, and Light. A
 * use case has no Inspect tab. On a phone, the Browse sheet is open.
 */
export function PendingUseCase({
  details,
  viewport,
}: {
  details: PendingDetails;
  viewport: ArtboardViewport;
}) {
  const entry = CANVAS_ENTRIES.tour;
  const chosen = { viewports: [viewport], schemes: ["light"] } as const;
  const loading = details.status === "loading";
  return (
    <CanvasShell
      catalogue={{ filter: "all", activeKey: "example/tour" }}
      compactZoom={loading ? FITS.phone : undefined}
      design={loading ? F.useCaseLoading : F.useCaseFailed}
      entry={entry}
      panel={<UseCaseBrowse chosen={chosen} details={details} />}
      sheet="panel"
      tab="browse"
      viewport={viewport}
      zoom={loading ? tourFit(chosen) : undefined}
      zoomPlace={loading ? <TourZoom chosen={chosen} /> : undefined}
    >
      {details.status === "failed" ? (
        <>
          <UseCaseEntryBar
            chosen={chosen}
            entry={entry}
            picked={1}
            steps={TOUR_STEPS}
          />
          <StageState state={details.status}>
            <DetailsCard details={details} kind={entry.kind} />
          </StageState>
        </>
      ) : (
        <UseCaseStage
          chosen={chosen}
          compact={viewport === "mobile"}
          entry={entry}
          filtered
          late
          steps={TOUR_STEPS}
        />
      )}
    </CanvasShell>
  );
}
