import { defineScreen } from "@mokly/mokly";

import {
  artboardStates,
  type ArtboardViewport,
} from "../../parts/artboards.js";
import { screenFrames } from "../parts/frames.js";
import type { PanelTab } from "../parts/panel.js";
import { FITS } from "../parts/sketches.js";

import { OUTCOME_PAGES as O } from "./parts/destinations.js";
import { removedMetadata, removedState } from "./parts/metadata.js";
import { PreviousArtboard } from "./parts/removed_artboard.js";
import { ONLY_STEP, VARIANT_CHANGES } from "./parts/removed_branches.js";
import { REMOVED_VARIANT_RECORD } from "./parts/removed_entries.js";
import { RemovedChanges, RemovedScreenInspect } from "./parts/removed_panel.js";
import { pendingInspectStates } from "./parts/removed_pending.js";
import { saveFailedFrames } from "./parts/removed_sketches.js";

/**
 * Welcome's variants in Inspect: the removed Save failed stays after the
 * current variants, checked. No artboard of this branch shows Welcome or
 * Empty workspace, so their rows are pictures.
 */
const VARIANTS = [
  { label: "Welcome" },
  { label: "Empty workspace" },
  {
    label: "Save failed · Removed",
    current: true,
    to: O.removedVariantInspect,
  },
] as const;

/**
 * Welcome's variants while Save failed's previous version loads or failed:
 * the same list, whose checked row is a picture too, as the rows of a
 * current entry whose detail has not arrived are.
 */
const PENDING_VARIANTS = [
  { label: "Welcome" },
  { label: "Empty workspace" },
  { label: "Save failed · Removed", current: true },
] as const;

/**
 * Welcome's saved variant Save failed, which a branch of its own removed,
 * selected from its Removed row under Welcome. It rendered in both schemes,
 * so its previous version stands as four frames, Light above Dark. A phone
 * opens the panel sheet at the artboard's tab.
 */
function SaveFailed({
  tab,
  viewport,
}: {
  tab: PanelTab;
  viewport: ArtboardViewport;
}) {
  const inspect = tab === "inspect";
  return (
    <PreviousArtboard
      catalogue={VARIANT_CHANGES}
      compactZoom={FITS.phone}
      design={inspect ? O.removedVariantInspect : O.removedVariant}
      frames={saveFailedFrames()}
      panel={
        inspect ? (
          <RemovedScreenInspect
            frames={{ count: 4, lightOnly: false }}
            record={REMOVED_VARIANT_RECORD}
            variants={VARIANTS}
          />
        ) : (
          <RemovedChanges step={ONLY_STEP} />
        )
      }
      record={REMOVED_VARIANT_RECORD}
      sheet="panel"
      tab={tab}
      viewport={viewport}
      zoom={FITS.welcome}
    />
  );
}

export const canvasRemovedVariantScreen = defineScreen({
  ...removedMetadata,
  relatedDocs: [
    ...removedMetadata.relatedDocs,
    "docs/protocol/mokly-variant-navigation.md",
  ],
  description:
    "Welcome's saved variant Save failed, which the branch removed, keeps a Removed row under its surviving parent and opens its previous version as four frames, Light above Dark. Its Changes tab offers no compare mode, and a phone opens it in the panel sheet.",
  ...artboardStates(
    {
      state: "changes",
      title: "Changes",
      desktop: <SaveFailed tab="changes" viewport="desktop" />,
      mobile: <SaveFailed tab="changes" viewport="mobile" />,
    },
    [
      removedState(
        "inspect",
        "Inspect",
        "Save failed's Inspect: Welcome's variants list it after the current ones, its Frames filter shows both schemes, and Highlight components is unavailable. On a phone, the panel sheet is open.",
        (viewport) => <SaveFailed tab="inspect" viewport={viewport} />,
      ),
      ...pendingInspectStates(
        {
          record: REMOVED_VARIANT_RECORD,
          catalogue: VARIANT_CHANGES,
          frames: () => screenFrames(() => null),
          pages: {
            loading: O.removedVariantInspectLoading,
            unavailable: O.removedVariantInspectUnavailable,
          },
          inspect: (details) => (
            <RemovedScreenInspect
              details={details}
              frames={{ count: 4, lightOnly: false }}
              record={REMOVED_VARIANT_RECORD}
              variants={PENDING_VARIANTS}
            />
          ),
        },
        {
          loading:
            "Save failed on Inspect while its previous version loads: the canvas holds the status line in place of the section. Inspect shows the record of the branch point that the catalogue index gives at once, its title, status, path, source, schemes, folders and tags, and Loading description… where the description stands. The rationale waits too. On a phone, the panel sheet is open.",
          unavailable:
            "Save failed on Inspect after its previous version could not be loaded: the canvas says so, with Retry, and the head reads Description couldn’t be loaded., with Try again. Both load the previous version again, which shows it loading.",
        },
      ),
    ],
  ),
  slug: "removed-variant",
  rationale:
    "A removed variant is its own Removed entry and leaves its parent in place, so it keeps its row under the parent that still exists and opens like a screen, as its historical frames.",
  title: "Removed screen variant",
});
