import { defineScreen } from "@mokly/mokly";

import {
  artboardStates,
  type ArtboardViewport,
} from "../../parts/artboards.js";
import { DetailsStage } from "../loading/parts/stage_state.js";
import { canvasDesignMetadata } from "../parts/metadata.js";
import { useChosenFrame } from "../parts/picked_frames.js";
import { actionSetFrames } from "../parts/set_sketches.js";
import { VariantSetArtboard } from "../parts/set_stage.js";
import { CanvasShell } from "../parts/shell.js";
import { SET_FITS } from "../parts/sketches.js";

import {
  CHANGED_DEFAULT,
  EXPLORER_KEYS,
  actionBranchChanges,
} from "./parts/branch.js";
import { DefaultBrowse } from "./parts/browse.js";
import { EXPLORER_PAGES as E } from "./parts/destinations.js";
import { DefaultInspect } from "./parts/inspect_default.js";
import { explorerState } from "./parts/metadata.js";
import { PENDING_DETAILS, type DefaultUsedByState } from "./parts/used_by.js";

/** The artboard that shows each state of the Action's consumers. */
const USAGE_PAGES = {
  all: E.explorerUsageAll,
  failed: E.explorerUsageFailed,
  loading: E.explorerUsageLoading,
  long: E.explorerUsageLong,
  usage: E.explorerUsage,
} as const satisfies Record<DefaultUsedByState, string>;

/**
 * The Action's saved variant Default chosen on the Action branch, on Browse:
 * its Light frame is selected, and on a phone its frame of the appearance's
 * scheme, Variants checks it, and Used by, which Browse opens scrolled to,
 * lists the Action's consumers and the screens that its change affects. One
 * family file holds the Action, its variants, and the usage: while that file
 * loads, or after its load failed, the stage holds the shipped state in place
 * of the frames, with no zoom controls, because the canvas holds no section,
 * and Used by waits or says that it could not be loaded. On a phone, the
 * panel sheet opens at its first height, below the selected frame, or,
 * while the file is pending, below the stage's state.
 */
function DefaultUsage({
  state,
  viewport,
}: {
  state: DefaultUsedByState;
  viewport: ArtboardViewport;
}) {
  const frames = actionSetFrames();
  const frame = useChosenFrame(frames, "default", viewport);
  const design = USAGE_PAGES[state];
  const catalogue = actionBranchChanges(EXPLORER_KEYS.default);
  const panel = <DefaultBrowse initial="usage" state={state} />;
  return state !== "loading" && state !== "failed" ? (
    <VariantSetArtboard
      catalogue={catalogue}
      design={design}
      entry={CHANGED_DEFAULT}
      fit={SET_FITS.action}
      frames={frames}
      panel={panel}
      selection={{ frame }}
      sheet="panel"
      tab="browse"
      viewport={viewport}
    />
  ) : (
    <CanvasShell
      catalogue={catalogue}
      design={design}
      entry={CHANGED_DEFAULT}
      panel={panel}
      sheet="panel"
      tab="browse"
      viewport={viewport}
    >
      <DetailsStage
        details={PENDING_DETAILS[state]}
        entry={CHANGED_DEFAULT}
        frames={frames}
        picked={frame.id}
      />
    </CanvasShell>
  );
}

/**
 * Default chosen on the Action branch, on Inspect: its Light frame stays
 * selected, and on a phone its frame of the appearance's scheme, and the
 * Selection section names it below the Layers tree of its page.
 */
function DefaultOnInspect({ viewport }: { viewport: ArtboardViewport }) {
  const frames = actionSetFrames();
  const frame = useChosenFrame(frames, "default", viewport);
  return (
    <VariantSetArtboard
      catalogue={actionBranchChanges(EXPLORER_KEYS.default)}
      design={E.explorerUsageInspect}
      entry={CHANGED_DEFAULT}
      fit={SET_FITS.action}
      frames={frames}
      panel={<DefaultInspect frame={frame} frames={frames} />}
      selection={{ frame }}
      sheet="panel"
      tab="inspect"
      viewport={viewport}
    />
  );
}

export const canvasExplorerUsageScreen = defineScreen({
  ...canvasDesignMetadata,
  description:
    "A changed component's consumers at the end of Browse: the Action's Default variant chosen in Current, with Used by listing the screens and the component that use the Action, and below it the screens that its change affects, each opening its own comparison. The head names Default with its Changed status, and Variants checks it. Its Changes section, above the variants, is in Current. On a phone, the panel sheet at its first height opens below the selected frame. Only the component changed, so the screens that it affects stay out of the Changes filter. A saved variant uses its parent's lists, which arrive in the same family file.",
  ...artboardStates(
    {
      state: "affected",
      title: "Affected screens",
      desktop: <DefaultUsage state="usage" viewport="desktop" />,
      mobile: <DefaultUsage state="usage" viewport="mobile" />,
    },
    [
      explorerState(
        "long",
        "Long list",
        "A component with ten consumers: Used by counts them all and shows the first five, and Show all 10 shows the rest. A consumer that uses the Action through another component reads nested.",
        (viewport) => <DefaultUsage state="long" viewport={viewport} />,
      ),
      explorerState(
        "all",
        "Long list, all shown",
        "The ten consumers after Show all 10. Show fewer returns to the first five.",
        (viewport) => <DefaultUsage state="all" viewport={viewport} />,
      ),
      explorerState(
        "loading",
        "Loading usage",
        "The family file of the Action and its variants, which holds the usage, still loads. Default's page waits for that one file, so the stage holds Loading preview… in place of the frames, and Used by reads Loading usage… with no count, list, or empty state.",
        (viewport) => <DefaultUsage state="loading" viewport={viewport} />,
      ),
      explorerState(
        "failed",
        "Usage failed to load",
        "The family file, which holds the usage, could not be loaded, so the variant page is unavailable: the stage says that the component could not be shown, and Used by reads Usage couldn’t be loaded. with no count, list, or empty state. Each Try again loads the file again, which opens Loading usage.",
        (viewport) => <DefaultUsage state="failed" viewport={viewport} />,
      ),
      explorerState(
        "inspect",
        "Changed variant on Inspect",
        "Default on Inspect: its frame stays selected, the Layers tree lists its page, and Selection names the frame. On a phone, the panel sheet is open.",
        (viewport) => <DefaultOnInspect viewport={viewport} />,
      ),
    ],
  ),
  slug: "usage",
  title: "Component usage",
});
