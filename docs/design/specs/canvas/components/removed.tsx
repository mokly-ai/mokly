import { defineScreen } from "@mokly/mokly";

import {
  artboardStates,
  type ArtboardViewport,
} from "../../parts/artboards.js";
import { VIEW_OUTCOMES, frameOutcomes } from "../parts/frame_outcomes.js";
import { useChosenFrame } from "../parts/picked_frames.js";
import { VariantSetArtboard } from "../parts/set_stage.js";
import { CanvasShell } from "../parts/shell.js";
import { CanvasStage } from "../parts/stage.js";

import {
  EXPLORER_KEYS,
  REMOVED_COMPACT,
  REMOVED_FIT,
  removalChanges,
} from "./parts/branch.js";
import { RemovedBrowse } from "./parts/browse.js";
import { COMPACT_FRAME, RemovedChanges } from "./parts/changes.js";
import { ConsumerArtboard } from "./parts/consumer.js";
import { EXPLORER_PAGES as E } from "./parts/destinations.js";
import { RemovedInspect } from "./parts/inspect_states.js";
import { explorerChangesMetadata, explorerState } from "./parts/metadata.js";
import {
  PAIR_FITS,
  compactFrames,
  removedSetFrames,
  removedSideFrames,
} from "./parts/sketches.js";

/**
 * The removed Compact on the removal branch, opened from the Changes filter:
 * its parent's variant set, its own example and its current variants, with
 * the Compact row after them, whose frames hold the missing current version,
 * and its Light frame selected; on a phone, its frame of the appearance's
 * scheme alone. Inspect keeps Compact's saved props and its usage. Browse
 * names Compact with its Removed status and checks it in Variants, which a
 * phone shows in the open Browse sheet.
 */
function RemovedSet({
  tab,
  viewport,
}: {
  tab: "browse" | "inspect";
  viewport: ArtboardViewport;
}) {
  const frames = removedSetFrames();
  const frame = useChosenFrame(frames, "compact", viewport);
  const browse = tab === "browse";
  return (
    <VariantSetArtboard
      catalogue={removalChanges(EXPLORER_KEYS.compact, tab)}
      design={browse ? E.explorerRemovedBrowse : E.explorerRemoved}
      entry={REMOVED_COMPACT}
      fit={REMOVED_FIT}
      frames={frames}
      panel={browse ? <RemovedBrowse /> : <RemovedInspect frame={frame} />}
      selection={{ frame }}
      sheet={browse ? "panel" : undefined}
      tab={tab}
      viewport={viewport}
    />
  );
}

/**
 * Compact's comparison on its Changes tab: its missing current side makes
 * the comparison fall back to Side by side, which shows Compact · Light's
 * version before beside the explicit message of its missing current
 * version, at full size. Only Compact's frames compare, so the stage holds
 * their pairs, and the compact frame picker picks the other pair in place.
 * A removed variant compares the frames of its own views, which the compact
 * pick does not narrow, so the comparison details list the outcome of both.
 * In Changes the canvas draws no selection. On a phone, the compared pair.
 */
function RemovedComparison({ viewport }: { viewport: ArtboardViewport }) {
  const outcomes = frameOutcomes(
    compactFrames(),
    VIEW_OUTCOMES.variantRemoved,
    { viewport },
  );
  return (
    <CanvasShell
      catalogue={removalChanges(EXPLORER_KEYS.compact, "changes")}
      compactZoom={PAIR_FITS.compact.phone}
      design={E.explorerRemovedChanges}
      entry={REMOVED_COMPACT}
      panel={<RemovedChanges outcomes={outcomes} />}
      tab="changes"
      viewport={viewport}
      zoom={PAIR_FITS.compact.zoom}
    >
      <CanvasStage
        compare="side-by-side"
        entry={REMOVED_COMPACT}
        frames={removedSideFrames()}
        pickable={compactFrames()}
        picked={COMPACT_FRAME}
        zoom={PAIR_FITS.compact.zoom}
      />
    </CanvasShell>
  );
}

export const canvasExplorerRemovedScreen = defineScreen({
  ...explorerChangesMetadata,
  relatedDocs: [
    ...explorerChangesMetadata.relatedDocs,
    "docs/protocol/mokly-removed-previews.md",
  ],
  description:
    "A removed saved variant: the Action's Compact, which the branch removed, stays on its parent's variant set after the current variants. It has no current version, so each of its frames says so, and Inspect's Layers tree names that its view cannot be inspected, while Props keeps its saved props read-only. Its Usage keeps Farewell, a former consumer that the branch also removed, which opens its previous version.",
  ...artboardStates(
    {
      state: "inspect",
      title: "Removed variant",
      desktop: <RemovedSet tab="inspect" viewport="desktop" />,
      mobile: <RemovedSet tab="inspect" viewport="mobile" />,
    },
    [
      explorerState(
        "browse",
        "Removed variant on Browse",
        "The removed Compact on Browse: its frame stays selected, the head names Compact with its Removed status, and Variants checks Compact · Removed after the current variants. On a phone, the Browse sheet is open.",
        (viewport) => <RemovedSet tab="browse" viewport={viewport} />,
      ),
      explorerState(
        "changes",
        "Side by side",
        "Compact's comparison: a removed component variant stays eligible for comparison with a missing current side, so the rail names both versions, every compare mode is offered, and the comparison falls back to Side by side. Compact's version before stands beside the message of its missing current version, and the comparison details say that the branch removed it.",
        (viewport) => <RemovedComparison viewport={viewport} />,
      ),
      explorerState(
        "consumer",
        "Removed consumer",
        "Farewell, a former consumer that Compact's affected list keeps, in its Removed state: the previous version of its Light views, where it rendered the Action, behind its Removed status. Browse keeps its record, Highlight components is unavailable, and its panel has no Inspect tab.",
        (viewport) => <ConsumerArtboard tab="browse" viewport={viewport} />,
      ),
      explorerState(
        "consumer-changes",
        "Removed consumer's changes",
        "Farewell's Changes tab: the first of the branch's two changes, with the version before alone and the comparison details, and no compare mode. On a phone, the panel sheet is open.",
        (viewport) => <ConsumerArtboard tab="changes" viewport={viewport} />,
      ),
    ],
  ),
  slug: "removed",
  rationale:
    "A removed variant is its own Removed entry and leaves its parent unmarked, so the set keeps its row in its place. Removing a saved variant changes no current consumer's render, so Usage lists the Action's consumers, and its affected list keeps only the removed Farewell, which links to its Removed state.",
  title: "Removed variant",
});
