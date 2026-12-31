import type { ArtboardViewport } from "../../../parts/artboards.js";
import { CANVAS_PAGES as C } from "../../parts/destinations.js";
import { CANVAS_ENTRIES } from "../../parts/entries.js";
import { WelcomeBrowse } from "../../parts/inspect_welcome.js";
import { CanvasShell } from "../../parts/shell.js";
import { FITS, WELCOME_VIEW, welcomeFrames } from "../../parts/sketches.js";
import { CanvasStage } from "../../parts/stage.js";

/**
 * Welcome on Browse after its live screens did not start. The catalogue,
 * the section with its zoom pill and the dock's Fit, and Browse stand as on
 * the overview. Each frame keeps its static page, clear and open to input,
 * and holds the note of a live screen that did not start at its bottom.
 * Its Try again starts the live screen again, which shows Welcome as the
 * overview does. On a phone, the picked frame holds the same note, and no
 * sheet is open.
 */
export function LiveFailedStage({ viewport }: { viewport: ArtboardViewport }) {
  const entry = CANVAS_ENTRIES.welcome;
  return (
    <CanvasShell
      catalogue={{ filter: "all", activeKey: "welcome" }}
      compactZoom={FITS.phone}
      design={C.loadingEntryLiveFailed}
      entry={entry}
      panel={<WelcomeBrowse />}
      tab="browse"
      viewport={viewport}
      zoom={FITS.welcome}
    >
      <CanvasStage
        entry={entry}
        frames={welcomeFrames().map((frame) => ({
          ...frame,
          liveFailed: C.overview,
        }))}
        view={WELCOME_VIEW}
        zoom={FITS.welcome}
      />
    </CanvasShell>
  );
}
