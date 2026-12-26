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
import { canonicalRemoved } from "./parts/removed_branches.js";
import { REMOVED_SCREEN_RECORDS as R } from "./parts/removed_entries.js";
import { RemovedScreenBrowse } from "./parts/removed_panel.js";
import {
  MissingView,
  farewellFrames,
  surveyFrames,
  timelineFrames,
} from "./parts/removed_sketches.js";

/**
 * A removed screen's views are Light only, so its section holds the Light
 * row alone, Desktop beside Mobile, which fits at the zoom of Profile's.
 */
const LIGHT_ROW = { count: 2, lightOnly: true } as const;

/**
 * Farewell, which the canonical branch removed, selected from the Changes
 * filter on Browse: its previous version on its two Light frames, and the
 * record of the branch point. The change stepper gives its place among the
 * branch's changes. A phone shows the one frame, with the stepper above the
 * dock.
 */
function Farewell({ viewport }: { viewport: ArtboardViewport }) {
  return (
    <PreviousArtboard
      catalogue={canonicalRemoved(R.farewell)}
      compactZoom={FITS.phone}
      design={O.removed}
      frames={farewellFrames()}
      panel={<RemovedScreenBrowse frames={LIGHT_ROW} record={R.farewell} />}
      record={R.farewell}
      tab="browse"
      viewport={viewport}
      zoom={FITS.profile}
    />
  );
}

/**
 * The Survey, a screen taller than its frames: each frame shows its top,
 * and the document scrolls inside the frame, as its scrollbar's thumb shows.
 */
function Survey({ viewport }: { viewport: ArtboardViewport }) {
  return (
    <PreviousArtboard
      catalogue={canonicalRemoved(R.survey)}
      compactZoom={FITS.phone}
      design={O.removedLong}
      frames={surveyFrames()}
      panel={<RemovedScreenBrowse frames={LIGHT_ROW} record={R.survey} />}
      record={R.survey}
      tab="browse"
      viewport={viewport}
      zoom={FITS.profile}
    />
  );
}

/**
 * Invite while its previous version loads, and Archive after its request
 * failed. The previous version of a screen comes from the removed entry's
 * detail, the historical file that also carries the description, so the
 * stage and the head wait and fail together. The change stepper shows in
 * both. No artboard shows Archive loading again, so each Try again is a
 * picture. The compact frame picker lists the views that the catalogue index
 * names. On a phone, the failed state opens the panel sheet, and the loading
 * state shows the stepper above the dock.
 */
function Pending({
  failed,
  viewport,
}: {
  failed: boolean;
  viewport: ArtboardViewport;
}) {
  const record = failed ? R.archive : R.invite;
  const status = failed ? "failed" : "loading";
  return (
    <PendingArtboard
      catalogue={canonicalRemoved(record)}
      design={failed ? O.removedUnavailable : O.removedLoading}
      frames={screenFrames(() => null, ["light"])}
      panel={
        <RemovedScreenBrowse
          details={{ status }}
          frames={LIGHT_ROW}
          record={record}
        />
      }
      record={record}
      sheet={failed ? "panel" : undefined}
      status={status}
      tab="browse"
      viewport={viewport}
    />
  );
}

/**
 * Timeline, which was only ever drawn at desktop width, on Browse: its
 * Desktop · Light frame, and in the place of its Mobile · Light frame the
 * note that no previous mobile version was captured. The note's second
 * sentence names Desktop, so it shows only while no Desktop frame shows:
 * once the Frames filter hides Desktop, and on a phone, which shows one
 * frame.
 */
function NoView({ viewport }: { viewport: ArtboardViewport }) {
  return (
    <PreviousArtboard
      catalogue={canonicalRemoved(R.timeline)}
      compactZoom={FITS.phone}
      design={O.removedNoView}
      frames={timelineFrames()}
      overlays={{ "mobile-light": <MissingView viewport="mobile" /> }}
      panel={<RemovedScreenBrowse frames={LIGHT_ROW} record={R.timeline} />}
      record={R.timeline}
      tab="browse"
      viewport={viewport}
      zoom={FITS.profile}
    />
  );
}

export const canvasRemovedScreen = defineScreen({
  ...canvasDesignMetadata,
  description:
    "Farewell, which the branch removed, opens as a section of its historical views: one frame for each view, with the Removed status and Showing previous version in the section head. Browse keeps the record of the branch point: its description, path, source and folders. It has no current version, so Browse has no Changes section, Highlight components is unavailable, and its panel has no Inspect tab. The change stepper on the canvas gives its place among the branch's changes.",
  ...artboardStates(
    {
      state: "browse",
      title: "Browse",
      desktop: <Farewell viewport="desktop" />,
      mobile: <Farewell viewport="mobile" />,
    },
    [
      removedState(
        "long",
        "Long screen",
        "The Survey, a screen taller than its frames, scrolls inside each frame instead of being cropped to it.",
        (viewport) => <Survey viewport={viewport} />,
      ),
      removedState(
        "loading",
        "Loading",
        "Invite while its previous version loads: the canvas holds the status line in place of the section, so neither the zoom pill nor the dock's Fit shows, while the change stepper does. Browse shows the record of the branch point that the catalogue index gives at once, and Loading description… where the description stands.",
        (viewport) => <Pending failed={false} viewport={viewport} />,
      ),
      removedState(
        "unavailable",
        "Unavailable",
        "Archive after its previous version could not be loaded: the canvas says so, the head reads Description couldn’t be loaded., and each Try again loads the previous version again. Current output never stands in for the missing history. On a phone, the panel sheet is open.",
        (viewport) => <Pending failed viewport={viewport} />,
      ),
      removedState(
        "no-view",
        "No mobile view",
        "Timeline was only ever drawn at desktop width, so the place of its mobile frame holds the note. Its second sentence shows only while no Desktop frame shows, as on a phone or with Desktop hidden.",
        (viewport) => <NoView viewport={viewport} />,
      ),
    ],
  ),
  slug: "removed",
  title: "Removed screen",
});
