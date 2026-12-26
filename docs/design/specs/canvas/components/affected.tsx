import type { ComponentProps } from "react";

import { defineScreen } from "@mokly/mokly";

import {
  artboardStates,
  type ArtboardViewport,
} from "../../parts/artboards.js";
import { COMPARED_FRAMES, ScreenBrowse } from "../parts/browse_screen.js";
import type { CatalogueView } from "../parts/catalogue.js";
import {
  COMPARISON_VIEW,
  type CompareFrame,
} from "../parts/changes_sketches.js";
import type { CanvasDestination } from "../parts/destinations.js";
import { CANVAS_ENTRIES, type CanvasEntry } from "../parts/entries.js";
import { VIEW_OUTCOMES, frameOutcomes } from "../parts/frame_outcomes.js";
import type { CanvasFrameSpec } from "../parts/frames.js";
import { DETAILS_VARIANTS } from "../parts/inspect_details.js";
import type { InspectVariant } from "../parts/inspect_variants.js";
import { WELCOME_VARIANTS } from "../parts/inspect_welcome.js";
import { canvasDesignMetadata } from "../parts/metadata.js";
import { CanvasShell, type CanvasSheet } from "../parts/shell.js";
import { FITS } from "../parts/sketches.js";
import { CanvasStage } from "../parts/stage.js";

import {
  AFFECTED_ENTRIES,
  DIRECT_CHANGES,
  actionBranchAll,
} from "./parts/branch.js";
import {
  ScreenSideChanges,
  affectedDetails,
  useAffectedFrame,
} from "./parts/changes.js";
import { EXPLORER_PAGES as E } from "./parts/destinations.js";
import { directDetails, directFrames } from "./parts/direct.js";
import { explorerState } from "./parts/metadata.js";
import {
  affectedFrames,
  screenFramePicks,
  type AffectedScreen,
} from "./parts/sketches.js";

/** The artboard of each affected screen. */
const AFFECTED_PAGES = {
  welcome: E.explorerAffected,
  details: E.explorerAffectedDetails,
} as const satisfies Record<AffectedScreen, string>;

/** The variants that Browse lists of each screen. */
const SCREEN_VARIANTS = {
  welcome: WELCOME_VARIANTS,
  details: DETAILS_VARIANTS,
} as const satisfies Record<AffectedScreen, readonly InspectVariant[]>;

/**
 * A screen on Browse in Side by side, which compares the frame that the
 * artboard shows: Desktop · Light on a desktop, and on a phone the frame that
 * the phone opens on, where the stage shows the compared frame's pair. The
 * Changes section below its head holds the compare modes and the comparison
 * details. A comparison cannot be highlighted.
 */
function SideBySideScreen({
  catalogue,
  design,
  details,
  entry,
  frame,
  frames,
  initial,
  screen,
  sheet,
  viewport,
}: {
  catalogue: CatalogueView;
  design: CanvasDestination;
  /** What the comparison details say. */
  details: ComponentProps<typeof ScreenSideChanges>["details"];
  entry: CanvasEntry;
  frame: CompareFrame;
  frames: readonly CanvasFrameSpec[];
  /** The panel opens scrolled to the Changes section. */
  initial?: boolean | undefined;
  screen: AffectedScreen;
  /** The sheet that a phone shows open; none by default. */
  sheet?: CanvasSheet | undefined;
  viewport: ArtboardViewport;
}) {
  return (
    <CanvasShell
      catalogue={catalogue}
      compactZoom={FITS.phoneSide}
      design={design}
      entry={entry}
      panel={
        <ScreenBrowse
          changes={
            <ScreenSideChanges
              design={design}
              details={details}
              frame={frame}
              initial={initial}
            />
          }
          entry={entry}
          frames={COMPARED_FRAMES}
          subject={screen}
          variants={SCREEN_VARIANTS[screen]}
        />
      }
      sheet={sheet}
      tab="browse"
      viewport={viewport}
      zoom={FITS.sideBySide}
    >
      <CanvasStage
        compare="side-by-side"
        entry={entry}
        frames={frames}
        pickable={screenFramePicks()}
        picked={frame}
        view={COMPARISON_VIEW}
        zoom={FITS.sideBySide}
      />
    </CanvasShell>
  );
}

/**
 * A screen that the changed Action affects, opened from the Action's Used by:
 * unmodified and outside Changes, so the catalogue in All selects it, yet
 * its Changes section compares it in Side by side, where only its Actions
 * differ. Each compared frame renders the Action, so its outcome reads that
 * the components that the screen uses changed. It has no change stepper. On a
 * phone, the compared frame's pair.
 */
function Affected({
  screen,
  viewport,
}: {
  screen: AffectedScreen;
  viewport: ArtboardViewport;
}) {
  const design = AFFECTED_PAGES[screen];
  const frame = useAffectedFrame(viewport);
  const outcomes = frameOutcomes(
    screenFramePicks(),
    VIEW_OUTCOMES.screenComponents,
    { picked: frame, viewport },
  );
  return (
    <SideBySideScreen
      catalogue={actionBranchAll(screen)}
      design={design}
      entry={AFFECTED_ENTRIES[screen]}
      frame={frame}
      details={affectedDetails(outcomes)}
      frames={affectedFrames(screen)}
      screen={screen}
      viewport={viewport}
    />
  );
}

/**
 * Welcome on the direct-change branch, where it also changed the label that
 * it gives its own Action: the catalogue in the Changes filter keeps
 * Welcome's own row and selects it, and its Changes section compares it in
 * Side by side, where its own Action differs in its label and every Action in
 * its corners and padding. The panel opens at the section, whose comparison
 * details are open, and a phone shows the panel sheet open.
 */
function DirectChange({ viewport }: { viewport: ArtboardViewport }) {
  const frame = useAffectedFrame(viewport);
  const outcomes = frameOutcomes(
    screenFramePicks(),
    VIEW_OUTCOMES.screenChanged,
    { picked: frame, viewport },
  );
  return (
    <SideBySideScreen
      catalogue={DIRECT_CHANGES}
      design={E.explorerAffectedDirect}
      entry={CANVAS_ENTRIES.welcome}
      frame={frame}
      details={directDetails(outcomes)}
      frames={directFrames()}
      initial
      screen="welcome"
      sheet="panel"
      viewport={viewport}
    />
  );
}

export const canvasExplorerAffectedScreen = defineScreen({
  ...canvasDesignMetadata,
  description:
    "A screen that a changed component affects: Welcome, opened from the Action's Affected screens, compares in Side by side in the Changes section of its Browse. It stays unmodified and outside the Changes filter, so it has no change stepper. Its comparison details name the changed Action.",
  ...artboardStates(
    {
      state: "welcome",
      title: "Welcome",
      desktop: <Affected screen="welcome" viewport="desktop" />,
      mobile: <Affected screen="welcome" viewport="mobile" />,
    },
    [
      explorerState(
        "details",
        "Details",
        "Details, the other screen that renders the changed Action, opened from the same list in Side by side.",
        (viewport) => <Affected screen="details" viewport={viewport} />,
      ),
      {
        ...explorerState(
          "direct",
          "Own prop change",
          "Welcome on a branch where the Action changed and Welcome also changed the label that it gives its own Action, from Continue to View details. Welcome keeps its own Changes row beside the Action and its three saved variants, five in all, and the change stepper reads Change 1 of 5. Its Changes section compares Desktop · Light in Side by side. Its comparison details, drawn open, read its two reasons, name its Action instance in each view with the props Before and Current, and link the changed Action. On a phone, the panel sheet opens at the Changes section.",
          (viewport) => <DirectChange viewport={viewport} />,
        ),
      },
    ],
  ),
  slug: "affected",
  title: "Affected screen",
});
