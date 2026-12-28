import { defineScreen } from "@mokly/mokly";

import {
  artboardStates,
  type ArtboardViewport,
} from "../../parts/artboards.js";
import { screenFrames } from "../parts/frames.js";
import { canvasDesignMetadata } from "../parts/metadata.js";
import { FITS } from "../parts/sketches.js";

import { OUTCOME_PAGES as O } from "./parts/destinations.js";
import { removedState } from "./parts/metadata.js";
import { PendingArtboard, PreviousArtboard } from "./parts/removed_artboard.js";
import { VARIANT_CHANGES } from "./parts/removed_branches.js";
import { REMOVED_VARIANT_RECORD } from "./parts/removed_entries.js";
import { RemovedScreenBrowse } from "./parts/removed_panel.js";
import { saveFailedFrames } from "./parts/removed_sketches.js";

/** Save failed rendered in both schemes, so its section holds four frames. */
const BOTH_SCHEMES = { count: 4, lightOnly: false } as const;

/**
 * Welcome's variants in Browse: the removed Save failed stays after the
 * current variants, checked. No artboard of this branch shows Welcome or
 * Empty workspace, so their rows are pictures.
 */
const VARIANTS = [
  { label: "Welcome" },
  { label: "Empty workspace" },
  {
    label: "Save failed · Removed",
    current: true,
    to: O.removedVariant,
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
 * selected from its Removed row under Welcome, on Browse. It rendered in both
 * schemes, so its previous version stands as four frames, Light above Dark. A
 * phone opens the panel sheet.
 */
function SaveFailed({ viewport }: { viewport: ArtboardViewport }) {
  return (
    <PreviousArtboard
      catalogue={VARIANT_CHANGES}
      compactZoom={FITS.phone}
      design={O.removedVariant}
      frames={saveFailedFrames()}
      panel={
        <RemovedScreenBrowse
          frames={BOTH_SCHEMES}
          record={REMOVED_VARIANT_RECORD}
          variants={VARIANTS}
        />
      }
      record={REMOVED_VARIANT_RECORD}
      sheet="panel"
      tab="browse"
      viewport={viewport}
      zoom={FITS.welcome}
    />
  );
}

/**
 * Save failed while its previous version loads, or after its request failed.
 * The previous version comes from the removed entry's detail, the historical
 * file that also carries the description, so the stage and the head wait and
 * fail together. The canvas holds the state in place of the section, and
 * Browse keeps the record that the catalogue index gives. Try again in the
 * stage and in the head both load that file again, which shows it loading. On
 * a phone, the panel sheet is open, so the stage's state shows above it.
 */
function PendingSaveFailed({
  failed,
  viewport,
}: {
  failed: boolean;
  viewport: ArtboardViewport;
}) {
  const retry = failed ? O.removedVariantLoading : undefined;
  return (
    <PendingArtboard
      catalogue={VARIANT_CHANGES}
      design={failed ? O.removedVariantUnavailable : O.removedVariantLoading}
      frames={screenFrames(() => null)}
      panel={
        <RemovedScreenBrowse
          details={failed ? { status: "failed", retry } : { status: "loading" }}
          frames={BOTH_SCHEMES}
          record={REMOVED_VARIANT_RECORD}
          variants={PENDING_VARIANTS}
        />
      }
      record={REMOVED_VARIANT_RECORD}
      retry={retry}
      sheet="panel"
      status={failed ? "failed" : "loading"}
      tab="browse"
      viewport={viewport}
    />
  );
}

export const canvasRemovedVariantScreen = defineScreen({
  ...canvasDesignMetadata,
  description:
    "Welcome's saved variant Save failed, which the branch removed, keeps a Removed row under its surviving parent and opens its previous version as four frames, Light above Dark. Browse lists it after Welcome's current variants, its Frames filter shows both schemes, and Highlight components is unavailable. It has no Changes section, and its panel has no Inspect tab. On a phone, the panel sheet is open.",
  ...artboardStates(
    {
      state: "browse",
      title: "Browse",
      desktop: <SaveFailed viewport="desktop" />,
      mobile: <SaveFailed viewport="mobile" />,
    },
    [
      removedState(
        "loading",
        "Loading",
        "Save failed while its previous version loads: the canvas holds the status line in place of the section. Browse shows the record of the branch point that the catalogue index gives at once, its title, status, path, source, folders and tags, and Loading description… where the description stands. On a phone, the panel sheet is open.",
        (viewport) => <PendingSaveFailed failed={false} viewport={viewport} />,
      ),
      removedState(
        "unavailable",
        "Unavailable",
        "Save failed after its previous version could not be loaded: the canvas says so, and the head reads Description couldn’t be loaded. Each Try again loads the previous version again, which shows it loading.",
        (viewport) => <PendingSaveFailed failed viewport={viewport} />,
      ),
    ],
  ),
  slug: "removed-variant",
  title: "Removed screen variant",
});
