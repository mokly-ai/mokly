import type { ReactNode } from "react";

import type { ArtboardViewport } from "../../../parts/artboards.js";
import type { DepictedView } from "../../../parts/depicted_view.js";
import type { CanvasDestination } from "../../parts/destinations.js";
import { CANVAS_ENTRIES } from "../../parts/entries.js";
import { MOBILE_LIGHT, type SketchBox } from "../../parts/instances.js";
import { useOpeningFrame } from "../../parts/picked_frames.js";
import { StagePointer } from "../../parts/selection.js";
import { CanvasShell, type CanvasSheet } from "../../parts/shell.js";
import { FITS, WELCOME_VIEW, welcomeFrames } from "../../parts/sketches.js";
import { CanvasStage } from "../../parts/stage.js";

/**
 * Welcome at 100% on Browse, panned onto Mobile · Light. With the reader's
 * pointer on a link, a desktop draws the hand over that frame, and a phone
 * the tap over the frame that its compact form opens on, the Mobile frame of
 * the artboard's scheme; the canvas draws no outline and no tag, so no
 * label lights. With a selection kept from Inspect, nothing lies over the
 * frames, the frame that holds the selection, Mobile · Light, stays the
 * active frame, so the other frames dim, and a phone shows that frame, with
 * no pill above the dock. On a phone, the sheet that the caller
 * opens.
 */
export function WelcomeBrowseStage({
  design,
  panel,
  pointer,
  sheet,
  view = WELCOME_VIEW,
  viewport,
}: {
  design: CanvasDestination;
  /** Browse for Welcome. */
  panel: ReactNode;
  /** The box of the link under the pointer; else a selection stays kept. */
  pointer?: SketchBox | undefined;
  /** The sheet that a phone shows open. */
  sheet?: CanvasSheet | undefined;
  /** Welcome's depicted view, with Highlight components on or off. */
  view?: DepictedView | undefined;
  viewport: ArtboardViewport;
}) {
  const entry = CANVAS_ENTRIES.welcome;
  const frames = welcomeFrames();
  const opening = useOpeningFrame(frames);
  const compact = viewport === "mobile";
  const picked = pointer === undefined ? MOBILE_LIGHT.id : opening;
  return (
    <CanvasShell
      catalogue={{ filter: "all", activeKey: "welcome" }}
      compactZoom={FITS.phone}
      design={design}
      entry={entry}
      panel={panel}
      sheet={sheet}
      tab="browse"
      viewport={viewport}
      zoom={100}
    >
      <CanvasStage
        active={pointer === undefined ? MOBILE_LIGHT.id : undefined}
        entry={entry}
        frames={frames}
        overlays={
          pointer === undefined
            ? undefined
            : {
                [compact ? picked : MOBILE_LIGHT.id]: (
                  <StagePointer
                    box={pointer}
                    kind={compact ? "touch" : "mouse"}
                  />
                ),
              }
        }
        pan="end"
        picked={picked}
        view={view}
        zoom={100}
      />
    </CanvasShell>
  );
}
