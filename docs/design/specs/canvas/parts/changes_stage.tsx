import type { ArtboardViewport } from "../../parts/artboards.js";

import { WelcomeChanges } from "./changes.js";
import {
  COMPARISON_VIEW,
  welcomeChangesFrames,
  type CompareFrame,
  type CompareMode,
} from "./changes_sketches.js";
import { CANVAS_PAGES, WELCOME_MODES } from "./destinations.js";
import { CANVAS_ENTRIES } from "./entries.js";
import { VIEW_OUTCOMES, frameOutcomes } from "./frame_outcomes.js";
import { useOpeningFrame } from "./picked_frames.js";
import { CanvasShell } from "./shell.js";
import { FITS, WELCOME_VIEW, welcomeFrames } from "./sketches.js";
import { CanvasStage } from "./stage.js";

/**
 * Welcome on the Changes tab in one compare mode: the catalogue in the
 * Changes filter with Welcome selected, the frames in the mode, and the
 * Changes body. The catalogue's rows keep the Changes tab: Details opens
 * its Changes. Side by side compares Desktop · Light on a desktop and, on a
 * phone, the frame that the phone opens on, as two frames at a smaller
 * zoom. A comparison cannot be highlighted; Current can, as in Inspect. Every
 * mode other than Current loads the comparison, whose details list the
 * outcome of each compared frame: all four frames on a desktop, and on a
 * phone the one frame that it shows. On a phone, Current shows the Changes
 * sheet open, and every other mode its one frame. With an active frame,
 * after a press in its page, the other frames dim, while both versions in
 * the active frame stay clear.
 */
export function WelcomeChangesArtboard({
  active,
  mode,
  viewport,
}: {
  /** The active frame, if a press made one active. */
  active?: CompareFrame | undefined;
  mode: CompareMode;
  viewport: ArtboardViewport;
}) {
  const entry = CANVAS_ENTRIES.welcome;
  const design = WELCOME_MODES[mode];
  const side = mode === "side-by-side";
  const opening = useOpeningFrame(welcomeFrames());
  const frame: CompareFrame =
    side && viewport === "desktop" ? "desktop-light" : opening;
  const zoom = side ? FITS.sideBySide : FITS.welcome;
  const outcomes =
    mode === "current"
      ? undefined
      : frameOutcomes(welcomeFrames(), VIEW_OUTCOMES.screenChanged, {
          picked: frame,
          viewport,
        });
  return (
    <CanvasShell
      catalogue={{
        filter: "changes",
        activeKey: "welcome",
        targets: { details: CANVAS_PAGES.addedChanges },
      }}
      compactZoom={side ? FITS.phoneSide : FITS.phone}
      design={design}
      entry={entry}
      panel={
        <WelcomeChanges
          frame={side ? frame : undefined}
          mode={mode}
          outcomes={outcomes}
        />
      }
      sheet={mode === "current" ? "panel" : undefined}
      tab="changes"
      viewport={viewport}
      zoom={zoom}
    >
      <CanvasStage
        active={active}
        compare={mode}
        entry={entry}
        frames={welcomeChangesFrames(mode)}
        pickable={side ? welcomeFrames() : undefined}
        picked={frame}
        view={mode === "current" ? WELCOME_VIEW : COMPARISON_VIEW}
        zoom={zoom}
      />
    </CanvasShell>
  );
}
