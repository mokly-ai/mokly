import type { ArtboardViewport } from "../../parts/artboards.js";

import type { CanvasDestination } from "./destinations.js";
import { CANVAS_ENTRIES } from "./entries.js";
import { WelcomeBrowse } from "./inspect_welcome.js";
import type { CanvasHint, CanvasKeys } from "./keys.js";
import { CanvasShell } from "./shell.js";
import { FITS, WELCOME_VIEW, welcomeFrames } from "./sketches.js";
import { CanvasStage } from "./stage.js";

/**
 * The canonical Canvas state: Welcome, changed on the canonical branch, as
 * four frames at one zoom, on Browse, the tab that a full page load opens,
 * with nothing selected on the canvas, and the catalogue in All. The
 * keyboard artboards draw it under a hover or under the open key sheet.
 */
export function WelcomeOverview({
  design,
  hint,
  keys,
  viewport,
}: {
  design: CanvasDestination;
  hint?: CanvasHint | undefined;
  keys?: CanvasKeys | undefined;
  viewport: ArtboardViewport;
}) {
  const entry = CANVAS_ENTRIES.welcome;
  return (
    <CanvasShell
      catalogue={{ filter: "all", activeKey: "welcome" }}
      compactZoom={FITS.phone}
      design={design}
      entry={entry}
      hint={hint}
      keys={keys}
      panel={<WelcomeBrowse />}
      tab="browse"
      viewport={viewport}
      zoom={FITS.welcome}
    >
      <CanvasStage
        entry={entry}
        frames={welcomeFrames()}
        view={WELCOME_VIEW}
        zoom={FITS.welcome}
      />
    </CanvasShell>
  );
}
