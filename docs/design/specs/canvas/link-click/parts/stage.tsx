import type { ReactNode } from "react";

import type { ArtboardViewport } from "../../../parts/artboards.js";
import type { DepictedView } from "../../../parts/depicted_view.js";
import type { PendingDetails } from "../../loading/parts/details.js";
import { DetailsStage } from "../../loading/parts/stage_state.js";
import { detailsFrames } from "../../parts/changes_sketches.js";
import type { CanvasDestination } from "../../parts/destinations.js";
import { CANVAS_ENTRIES } from "../../parts/entries.js";
import { screenFrames, type CanvasFrameSpec } from "../../parts/frames.js";
import type { PanelTab } from "../../parts/panel.js";
import { CanvasShell, type CanvasSheet } from "../../parts/shell.js";
import { FITS } from "../../parts/sketches.js";
import { CanvasStage } from "../../parts/stage.js";

/** How far Details' frames are when the artboard shows them. */
export type FramesPaint = "blank" | "painted";

/**
 * Details' four frames: blank, as each mounts before its document paints,
 * with the surface of its scheme, its ring, its label, and its size tag; or
 * painted with Details' sketch.
 */
export function linkClickFrames(paint: FramesPaint): CanvasFrameSpec[] {
  return paint === "painted" ? detailsFrames() : screenFrames(() => null);
}

/**
 * Details' depicted view while its route details load or failed: the view's
 * usage comes with the details, so the shell cannot highlight it yet, and
 * the frames draw no highlight regions and no labels.
 */
const PENDING_VIEW: DepictedView = { highlight: "loading" };

/** The catalogue in All, with Details' row active, as the link selects it. */
const CATALOGUE = { filter: "all", activeKey: "details" } as const;

/**
 * Details right after the click on Welcome's link, with its four frames on
 * the stage at the fit of Details' own Browse, and the body of the selected
 * tab. Details' depicted view waits for the details, so no frame draws a
 * highlight. On a phone, the compact entry bar names Details and
 * picks its opening frame, the dock holds Fit, and only the sheet that the
 * state names is open.
 */
export function FramesArtboard({
  design,
  notice,
  paint,
  panel,
  sheet,
  tab,
  viewport,
}: {
  design: CanvasDestination;
  /** A line after Details' title and status on the canvas, if any. */
  notice?: ReactNode;
  paint: FramesPaint;
  panel: ReactNode;
  sheet?: CanvasSheet | undefined;
  tab: PanelTab;
  viewport: ArtboardViewport;
}) {
  const entry = CANVAS_ENTRIES.details;
  return (
    <CanvasShell
      catalogue={CATALOGUE}
      compactZoom={FITS.phone}
      design={design}
      entry={entry}
      panel={panel}
      sheet={sheet}
      tab={tab}
      viewport={viewport}
      zoom={FITS.welcome}
    >
      <CanvasStage
        entry={entry}
        frames={linkClickFrames(paint)}
        notice={notice}
        view={PENDING_VIEW}
        zoom={FITS.welcome}
      />
    </CanvasShell>
  );
}

/**
 * Details right after the click, with the shipped state of its route
 * details on the stage in place of the frames: `Loading preview…`, or after
 * a failed load the title that names the screen with Try again. The canvas
 * holds no section, so the desktop has no zoom pill and the dock no Fit. On
 * a phone, no sheet opens, so the compact entry bar names Details with its
 * frame picker above the stage's card.
 */
export function CardArtboard({
  design,
  details,
  panel,
  viewport,
}: {
  design: CanvasDestination;
  details: PendingDetails;
  panel: ReactNode;
  viewport: ArtboardViewport;
}) {
  const entry = CANVAS_ENTRIES.details;
  return (
    <CanvasShell
      catalogue={CATALOGUE}
      design={design}
      entry={entry}
      panel={panel}
      tab="browse"
      viewport={viewport}
    >
      <DetailsStage details={details} entry={entry} frames={detailsFrames()} />
    </CanvasShell>
  );
}
