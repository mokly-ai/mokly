import type { ReactNode } from "react";

import type { ArtboardViewport } from "../../../parts/artboards.js";
import type { CanvasDestination } from "../../parts/destinations.js";
import { CANVAS_ENTRIES } from "../../parts/entries.js";
import { MOBILE_LIGHT, type CanvasInstance } from "../../parts/instances.js";
import { CanvasShell, type CanvasSheet } from "../../parts/shell.js";
import { FITS, WELCOME_VIEW, welcomeFrames } from "../../parts/sketches.js";
import { CanvasStage } from "../../parts/stage.js";

/**
 * Welcome at 100% on Inspect, panned onto Mobile · Light, where the element
 * states select: the canvas draws the selection of an instance, and what
 * else lies over that frame, and lights its label, and the Inspect that the
 * caller gives opens its details at the Selection section. On a phone, the
 * one frame draws the same marks, with the pill above the dock, or with the
 * panel sheet that the caller opens.
 */
export function WelcomeElementStage({
  design,
  expanded,
  overlay,
  panel,
  pill,
  selection,
  sheet,
  viewport,
}: {
  design: CanvasDestination;
  /** The open sheet takes its expanded height. */
  expanded?: boolean | undefined;
  /**
   * What else lies over Mobile · Light, such as an element's selection or
   * the outline under the pointer.
   */
  overlay?: ReactNode;
  /** Inspect with the selection. */
  panel: ReactNode;
  /** The pill above the dock, which a phone shows while no sheet is open. */
  pill?: ReactNode;
  /** The instance whose selection Mobile · Light draws, if any. */
  selection?: CanvasInstance | undefined;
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
        selection={selection}
        view={WELCOME_VIEW}
        zoom={100}
      />
    </CanvasShell>
  );
}
