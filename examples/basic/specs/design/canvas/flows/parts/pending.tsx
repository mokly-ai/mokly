import type { ArtboardViewport } from "../../../parts/artboards.js";
import type { PendingDetails } from "../../loading/parts/details.js";
import { DetailsCard, StageState } from "../../loading/parts/stage_state.js";
import { CANVAS_ENTRIES } from "../../parts/entries.js";
import { CanvasShell } from "../../parts/shell.js";

import { FLOW_PAGES as F } from "./destinations.js";
import { UseCaseBrowse } from "./inspect.js";
import { UseCaseEntryBar } from "./stage.js";
import { TOUR_STEPS } from "./steps.js";

/**
 * The route's details of the Example tour while they load, or after their
 * load failed, where Try again shows them loading again.
 */
export const PENDING_TOUR = {
  loading: { status: "loading" },
  failed: { status: "failed", retry: F.useCaseLoading },
} as const satisfies Record<PendingDetails["status"], PendingDetails>;

/**
 * The Example tour, selected from All, while the route's details load, or
 * after their load failed: the use case's own detail and the detail of each
 * step screen. The canvas holds the shipped state in place of the section,
 * so neither the zoom pill nor the dock's Fit shows, and the compact entry
 * bar names the tour and picks its first step. Browse shows the head's
 * title, status, and Details rows at once, with the state of the details in
 * place of the description, then the Frames filter, which chooses Desktop,
 * or Mobile on a phone, and Light. A use case has no Inspect tab. On a
 * phone, the Browse sheet is open, so the stage's state shows above it.
 */
export function PendingUseCase({
  details,
  viewport,
}: {
  details: PendingDetails;
  viewport: ArtboardViewport;
}) {
  const entry = CANVAS_ENTRIES.tour;
  return (
    <CanvasShell
      catalogue={{ filter: "all", activeKey: "example/tour" }}
      design={details.status === "failed" ? F.useCaseFailed : F.useCaseLoading}
      entry={entry}
      panel={
        <UseCaseBrowse
          chosen={{ viewport, scheme: "light" }}
          details={details}
        />
      }
      sheet="panel"
      tab="browse"
      viewport={viewport}
    >
      <UseCaseEntryBar entry={entry} picked={1} steps={TOUR_STEPS} />
      <StageState state={details.status}>
        <DetailsCard details={details} kind={entry.kind} />
      </StageState>
    </CanvasShell>
  );
}
