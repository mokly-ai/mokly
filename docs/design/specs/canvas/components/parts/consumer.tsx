import type { ArtboardViewport } from "../../../parts/artboards.js";
import { PreviousArtboard } from "../../outcomes/parts/removed_artboard.js";
import { REMOVED_SCREEN_RECORDS } from "../../outcomes/parts/removed_entries.js";
import { RemovedScreenBrowse } from "../../outcomes/parts/removed_panel.js";
import { farewellFrames } from "../../outcomes/parts/removed_sketches.js";
import { FITS } from "../../parts/sketches.js";

import { EXPLORER_KEYS, removalChanges } from "./branch.js";
import { EXPLORER_PAGES as E } from "./destinations.js";
import { CompactAction } from "./sketches.js";

const { farewell } = REMOVED_SCREEN_RECORDS;

/**
 * Farewell, which the removal branch removed with the Compact variant, as
 * its Removed state: the previous version of its two Light views, where it
 * rendered the Action with Compact's props. Compact's affected list opens it
 * on Browse, which keeps Farewell's record and has no Changes section,
 * because a removed screen has no current version to compare. It is the first
 * of the branch's two changes, whose Next change opens Compact. A phone shows
 * the one frame.
 */
export function ConsumerArtboard({ viewport }: { viewport: ArtboardViewport }) {
  return (
    <PreviousArtboard
      catalogue={removalChanges(EXPLORER_KEYS.farewell)}
      compactZoom={FITS.phone}
      design={E.explorerConsumer}
      frames={farewellFrames(<CompactAction />)}
      panel={
        <RemovedScreenBrowse
          frames={{ count: 2, lightOnly: true }}
          record={farewell}
        />
      }
      record={farewell}
      tab="browse"
      viewport={viewport}
      zoom={FITS.profile}
    />
  );
}
