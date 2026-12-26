import { defineScreen } from "@mokly/mokly";

import {
  artboardStates,
  type ArtboardViewport,
} from "../../parts/artboards.js";
import { VIEW_OUTCOMES, frameOutcomes } from "../parts/frame_outcomes.js";
import { canvasDesignMetadata } from "../parts/metadata.js";
import { useChosenFrame } from "../parts/picked_frames.js";
import { actionSetFrames } from "../parts/set_sketches.js";
import { VariantSetArtboard } from "../parts/set_stage.js";
import { CanvasShell } from "../parts/shell.js";
import { SET_FITS } from "../parts/sketches.js";
import { CanvasStage } from "../parts/stage.js";

import {
  CHANGED_DEFAULT,
  EXPLORER_KEYS,
  actionBranchChanges,
} from "./parts/branch.js";
import { DefaultBrowse } from "./parts/browse.js";
import {
  DEFAULT_FRAME,
  DEFAULT_MODES,
  type DefaultMode,
} from "./parts/changes.js";
import { EXPLORER_PAGES as E } from "./parts/destinations.js";
import { DefaultInspect } from "./parts/inspect_default.js";
import { explorerState } from "./parts/metadata.js";
import {
  PAIR_FITS,
  actionCompareFrames,
  actionSideFrames,
} from "./parts/sketches.js";

/**
 * The Action's saved variant Default on Browse of the Action branch: the Action's variant set, its own example and its saved variants,
 * in the shown mode, which Overlay and Difference apply to every frame, and
 * the catalogue in the Changes filter with Default selected. Every row of
 * the set changed, so a comparison's details list the outcome of every
 * frame. Current shows Default's Light frame selected, and on a phone its
 * frame of the appearance's scheme below the open panel sheet. A comparison
 * draws no selection, and on a phone it shows the whole set.
 */
function DefaultCompare({
  mode,
  viewport,
}: {
  mode: Exclude<DefaultMode, "side-by-side">;
  viewport: ArtboardViewport;
}) {
  const current = mode === "current";
  const frames = actionSetFrames();
  const frame = useChosenFrame(frames, "default", viewport);
  const outcomes = current
    ? undefined
    : frameOutcomes(frames, VIEW_OUTCOMES.variantChanged, {
        viewport,
      });
  return (
    <VariantSetArtboard
      catalogue={actionBranchChanges(EXPLORER_KEYS.default)}
      compare={mode}
      design={DEFAULT_MODES[mode]}
      entry={CHANGED_DEFAULT}
      fit={SET_FITS.action}
      frames={current ? frames : actionCompareFrames(mode)}
      panel={<DefaultBrowse comparison={{ mode, outcomes }} />}
      selection={current ? { frame } : undefined}
      sheet={current ? "panel" : undefined}
      tab="browse"
      viewport={viewport}
    />
  );
}

/**
 * Default on Browse in Side by side: its Light frame's version before
 * beside its current version, at the set's fitted zoom, where the pair fits
 * at full size. The stage holds every frame's pair, and the compact frame
 * picker picks another pair in place. Every frame of the set compares, so
 * the comparison details list the outcome of each on a desktop, and of the
 * compared pair's frame on a phone. A comparison draws no selection. On a
 * phone, the compared pair.
 */
function DefaultSideBySide({ viewport }: { viewport: ArtboardViewport }) {
  const outcomes = frameOutcomes(
    actionSetFrames(),
    VIEW_OUTCOMES.variantChanged,
    { picked: DEFAULT_FRAME, viewport },
  );
  return (
    <CanvasShell
      catalogue={actionBranchChanges(EXPLORER_KEYS.default)}
      compactZoom={PAIR_FITS.default.phone}
      design={E.explorerCompareSide}
      entry={CHANGED_DEFAULT}
      panel={<DefaultBrowse comparison={{ mode: "side-by-side", outcomes }} />}
      tab="browse"
      viewport={viewport}
      zoom={PAIR_FITS.default.zoom}
    >
      <CanvasStage
        compare="side-by-side"
        entry={CHANGED_DEFAULT}
        frames={actionSideFrames()}
        pickable={actionSetFrames()}
        picked={DEFAULT_FRAME}
        zoom={PAIR_FITS.default.zoom}
      />
    </CanvasShell>
  );
}

/**
 * Default on Inspect while Overlay stays chosen for a return to Browse:
 * the canvas shows the current frames, with no compare, its Light frame is
 * selected, and on a phone its frame of the appearance's scheme. On a phone,
 * the selected frame with the Inspect sheet open.
 */
function OverlayInspect({ viewport }: { viewport: ArtboardViewport }) {
  const frames = actionSetFrames();
  const frame = useChosenFrame(frames, "default", viewport);
  return (
    <VariantSetArtboard
      catalogue={actionBranchChanges(EXPLORER_KEYS.default)}
      design={E.explorerCompareProps}
      entry={CHANGED_DEFAULT}
      fit={SET_FITS.action}
      frames={frames}
      panel={<DefaultInspect frame={frame} frames={frames} tab="props" />}
      selection={{ frame }}
      sheet="panel"
      tab="inspect"
      viewport={viewport}
    />
  );
}

export const canvasExplorerCompareScreen = defineScreen({
  ...canvasDesignMetadata,
  description:
    "A changed component compares on its variant set: the Action's Default variant on Browse, where Overlay, chosen in its Changes section, holds both versions in every frame of the set. The section below the head holds the compare modes and the comparison details with the saved variant, and the change stepper on the canvas reads Change 2 of 4.",
  ...artboardStates(
    {
      state: "overlay",
      title: "Overlay",
      desktop: <DefaultCompare mode="overlay" viewport="desktop" />,
      mobile: <DefaultCompare mode="overlay" viewport="mobile" />,
    },
    [
      explorerState(
        "current",
        "Current",
        "Default on Browse in Current: the set shows its current version, as Inspect does, with Default's Light frame selected. On a phone, the panel sheet is open.",
        (viewport) => <DefaultCompare mode="current" viewport={viewport} />,
      ),
      explorerState(
        "side-by-side",
        "Side by side",
        "Side by side on the set: Default · Light's version before stands beside its current version, at the same frame size, and a chip names each frame of the set by its variant and scheme. On a phone, the frame picker picks the pair.",
        (viewport) => <DefaultSideBySide viewport={viewport} />,
      ),
      explorerState(
        "difference",
        "Difference",
        "Difference on every frame of the set: what the two versions share turns dark, so only the button's corners and padding stand out.",
        (viewport) => <DefaultCompare mode="difference" viewport={viewport} />,
      ),
      explorerState(
        "props",
        "Inspect during Overlay",
        "Inspect while Overlay stays chosen for a return to Browse: the canvas shows the current frames, Default's Light frame is selected, and on a phone its frame of the appearance's scheme. Highlight components reads as in Current. On a phone, the Inspect sheet is open.",
        (viewport) => <OverlayInspect viewport={viewport} />,
      ),
    ],
  ),
  slug: "compare",
  title: "Compare a component",
});
