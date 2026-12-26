import type { ArtboardViewport } from "../../parts/artboards.js";

import {
  COMPARISON_VIEW,
  welcomeChangesFrames,
  type CompareMode,
} from "./changes_sketches.js";
import { WELCOME_MODES } from "./destinations.js";
import { CANVAS_ENTRIES } from "./entries.js";
import { VIEW_OUTCOMES, frameOutcomes } from "./frame_outcomes.js";
import { WelcomeBrowse } from "./inspect_welcome.js";
import { useOpeningFrame } from "./picked_frames.js";
import { CanvasShell } from "./shell.js";
import { FITS, WELCOME_VIEW, welcomeFrames } from "./sketches.js";
import { CanvasStage } from "./stage.js";

/**
 * Welcome on Browse in one compare mode: the catalogue in the Changes filter
 * with Welcome selected, the frames in the mode, and Browse, whose Changes
 * section shows the mode. Side by side shows each frame's two versions as a
 * pair on a desktop and, on a phone, the pair of the frame that the phone
 * opens on, at a smaller zoom. A comparison cannot be highlighted, and its links are inert; in
 * Current the page takes input. Every
 * mode other than Current loads the comparison, whose details list the
 * outcome of each compared frame: all four frames on a desktop, and on a
 * phone the one frame that it shows. On a phone, Current shows the Browse
 * sheet open, and every other mode its one frame. With an active frame,
 * after a press in its page, the other frames dim, while both versions in
 * the active frame stay clear.
 */
export function WelcomeModeArtboard({
  active,
  mode,
  viewport,
}: {
  /** The active frame, if a press made one active. */
  active?: string | undefined;
  mode: CompareMode;
  viewport: ArtboardViewport;
}) {
  const entry = CANVAS_ENTRIES.welcome;
  const design = WELCOME_MODES[mode];
  const side = mode === "side-by-side";
  const frame = useOpeningFrame(welcomeFrames());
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
      catalogue={{ filter: "changes", activeKey: "welcome" }}
      compactZoom={side ? FITS.phoneSide : FITS.phone}
      design={design}
      entry={entry}
      panel={<WelcomeBrowse comparison={{ mode, outcomes }} />}
      sheet={mode === "current" ? "panel" : undefined}
      tab="browse"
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
