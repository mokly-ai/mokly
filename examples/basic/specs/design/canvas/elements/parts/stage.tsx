import type { ReactNode } from "react";

import type { ArtboardViewport } from "../../../parts/artboards.js";
import type { CanvasDestination } from "../../parts/destinations.js";
import { CANVAS_ENTRIES } from "../../parts/entries.js";
import { MOBILE_LIGHT } from "../../parts/instances.js";
import { CanvasShell, type CanvasSheet } from "../../parts/shell.js";
import { FITS, WELCOME_VIEW, welcomeFrames } from "../../parts/sketches.js";
import { CanvasStage } from "../../parts/stage.js";

/**
 * Welcome at 100% on Inspect, panned onto Mobile · Light, where the element
 * states select: the canvas draws what lies over that frame and lights its
 * label, and the Inspect that the caller gives opens its details at the
 * Selection section. On a phone, the one frame draws the same overlay, with
 * the pill above the dock, or with the panel sheet that the caller opens.
 */
export function WelcomeElementStage({
  design,
  expanded,
  overlay,
  panel,
  pill,
  sheet,
  viewport,
}: {
  design: CanvasDestination;
  /** The open sheet takes its expanded height. */
  expanded?: boolean | undefined;
  /** What lies over Mobile · Light, such as the selection. */
  overlay: ReactNode;
  /** Inspect with the selection. */
  panel: ReactNode;
  /** The pill above the dock, which a phone shows while no sheet is open. */
  pill?: ReactNode;
  /** The sheet that a phone shows open. */
  sheet?: CanvasSheet | undefined;
  viewport: ArtboardViewport;
}) {
  const entry = CANVAS_ENTRIES.welcome;
  return (
    <CanvasShell
      catalogue={{ filter: "all", activeKey: "welcome" }}
      compactZoom={FITS.phone}
      design={design}
      entry={entry}
      expanded={expanded}
      panel={panel}
      pill={pill}
      sheet={sheet}
      tab="inspect"
      viewport={viewport}
      zoom={100}
    >
      <CanvasStage
        entry={entry}
        frames={welcomeFrames()}
        overlays={{ [MOBILE_LIGHT.id]: overlay }}
        pan="end"
        picked={MOBILE_LIGHT.id}
        selected={MOBILE_LIGHT.id}
        view={WELCOME_VIEW}
        zoom={100}
      />
    </CanvasShell>
  );
}
